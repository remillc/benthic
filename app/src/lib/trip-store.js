// @ts-check
// The trip files in the device's store (lib/file-store.js, the store of the equipment and the profile; task 2026-12-06-523).
// Every write is a tracked change: it reaches the `benthic` branch at the next account sync, as the equipment does, and is refused
// while the account data is read only (a Benthic+ subscription that ended). The rules are lib/trips.js.
//
// A trip's documents are sealed files of `documents/<hash>.json`, written as those of « Brevets et documents » (lib/profile.js):
// the bytes are sealed with the data key under the trip's id, and the file is named by the hash of its ciphertext. Its photos are
// a media reference file, `media/trip-<id>.json` (lib/dive-media.js), synced and sent like a dive's.

import { ReadOnlyError, newId as makeId } from './inventory.js';
import { fromBase64 } from './secret-box.js';
import { itemsOf, mediaPathOf, withItems } from './dive-media.js';
import { TRIPS_FOLDER, planReconcile, tripMediaId, tripPath, writeTrip } from './trips.js';

/** @typedef {import('./trips.js').TripFile} TripFile */
/** @typedef {import('./trips.js').TripDocument} TripDocument */
/** @typedef {import('./trips.js').LogTrip} LogTrip */

/** The largest document file, as a PDF of « Brevets et documents » (about 10 MB). */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** @param {Uint8Array} bytes @returns {Promise<string>} */
async function sha256Hex(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (bytes)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * @param {import('./file-store.js').FileStore} store
 * @param {import('./secret-box.js').SecretBox} box
 * @param {{ now?: () => Date, newId?: () => string }} [options]
 */
export function createTripStore(store, box, { now = () => new Date(), newId = makeId } = {}) {
  const stamp = () => now().toISOString().replace(/\.\d{3}Z$/, 'Z');

  /** @param {[string, unknown][]} writes @param {string[]} [removes] */
  async function commit(writes, removes = []) {
    if ((await store.read('meta/state.json'))?.readOnlyFrom) throw new ReadOnlyError();
    await store.trackedBatch({ writes, removes });
  }

  /** @returns {Promise<TripFile[]>} */
  async function list() {
    const files = await store.readAll(TRIPS_FOLDER);
    return files.filter((f) => f && typeof f.id === 'string' && Array.isArray(f.dives));
  }

  return {
    list,

    /**
     * Writes the Benthic fields of a trip: its file when it has one (`id`), else a new file listing the trip's dives. `files` are
     * new documents to seal and add; a kept document is one of `fields.documents`, and one that left the list is removed.
     * A trip with no dive yet passes `{ dives: [] }` as its trip (task 2026-12-16-610).
     * @param {{ id?: string|null, trip: { dives: LogTrip['dives'] }, fields: Record<string, any>, files?: { bytes: Uint8Array, mime: string, name: string }[] }} o
     * @returns {Promise<TripFile>}
     */
    async save({ id, trip, fields, files = [] }) {
      const existing = id ? /** @type {TripFile|null} */ (await store.read(tripPath(id))) : null;
      const tripId = existing?.id ?? id ?? newId();
      /** @type {[string, unknown][]} */
      const writes = [];
      /** @type {TripDocument[]} */
      const added = [];
      for (const f of files) {
        if (f.bytes.length > MAX_DOCUMENT_BYTES) throw new Error('DOCUMENT_TOO_LARGE');
        const sealed = await box.sealBytes(f.bytes, { id: tripId, format: 1 });
        const hash = await sha256Hex(fromBase64(sealed.ct));
        writes.push([`documents/${hash}.json`, { format: 1, enc: sealed }]);
        added.push({ hash, mime: f.mime === 'application/pdf' ? 'application/pdf' : f.mime || 'image/jpeg', size: f.bytes.length, name: f.name, sealId: tripId });
      }
      const documents = [...(Array.isArray(fields.documents) ? fields.documents : []), ...added];
      const dives = trip.dives.map((d) => d.benthicId).filter((b) => typeof b === 'string' && b !== '');
      const file = writeTrip({ existing, id: tripId, dives: /** @type {string[]} */ (dives), fields: { ...fields, documents }, now: stamp() });
      const kept = new Set((file.documents ?? []).map((d) => d.hash));
      const removes = (existing?.documents ?? []).filter((d) => !kept.has(d.hash)).map((d) => `documents/${d.hash}.json`);
      await commit([...writes, [tripPath(tripId), file]], removes);
      return file;
    },

    /**
     * Deletes a trip with no dive yet (task 2026-12-16-610): its file, its documents and its photo file. A trip with dives is
     * undone in the logbook instead (its file then goes with the clean-up pass).
     * @param {string} id
     */
    async removeEmpty(id) {
      const existing = /** @type {TripFile|null} */ (await store.read(tripPath(id)));
      if (!existing || existing.dives?.length) return;
      const removes = [tripPath(id), ...(existing.documents ?? []).map((d) => `documents/${d.hash}.json`)];
      if (await store.read(mediaPathOf(tripMediaId(id)))) removes.push(mediaPathOf(tripMediaId(id)));
      await commit([], removes);
    },

    /** One document of a trip, opened. @param {TripDocument} doc @returns {Promise<Uint8Array|null>} */
    async readDocument(doc) {
      const file = await store.read(`documents/${doc.hash}.json`);
      if (!file?.enc) return null;
      try {
        return await box.openBytes(file.enc, { id: doc.sealId, format: 1 });
      } catch {
        return null;
      }
    },

    /**
     * Brings the files in line with the trips of the logbook (lib/trips.js, `planReconcile`): the lists follow their trips, a
     * merge combines its files (the photos too), a file without a trip goes with its documents. Never while read only.
     * @param {LogTrip[]} trips every trip of the logbook, read when every dive has its Benthic id
     * @param {ReadonlySet<string>} [diveIds] the Benthic ids of every dive of the logbook (`planReconcile`: which files may go)
     * @returns {Promise<number>} the files written or removed
     */
    async reconcile(trips, diveIds) {
      if ((await store.read('meta/state.json'))?.readOnlyFrom) return 0;
      const plan = planReconcile(await list(), trips, diveIds);
      /** @type {[string, unknown][]} */
      const writes = [...plan.writes];
      const removes = [...plan.removes, ...plan.removedDocuments.map((d) => `documents/${d.hash}.json`)];
      for (const { from, to } of plan.mediaMoves) {
        const source = await store.read(mediaPathOf(tripMediaId(from)));
        if (!source) continue;
        const target = writes.find(([p]) => p === mediaPathOf(tripMediaId(to)))?.[1] ?? (await store.read(mediaPathOf(tripMediaId(to))));
        const merged = withItems(/** @type {any} */ (target), tripMediaId(to), itemsOf(source), String(source.updatedAt ?? stamp()));
        const at = writes.findIndex(([p]) => p === mediaPathOf(tripMediaId(to)));
        if (at >= 0) writes.splice(at, 1);
        writes.push([mediaPathOf(tripMediaId(to)), merged]);
        removes.push(mediaPathOf(tripMediaId(from)));
      }
      for (const path of plan.removes) {
        const id = path.slice(TRIPS_FOLDER.length, -'.json'.length);
        const media = mediaPathOf(tripMediaId(id));
        if (!plan.mediaMoves.some((m) => m.from === id) && (await store.read(media))) removes.push(media);
      }
      if (!writes.length && !removes.length) return 0;
      await store.trackedBatch({ writes, removes });
      return writes.length + removes.length;
    },
  };
}

/** @typedef {ReturnType<typeof createTripStore>} TripStore */
