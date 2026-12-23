// @ts-check
// « Voyages » on screen (task 2026-12-06-523): the trip files read from the device's store (lib/trip-store.js) into one reactive
// object, the trips of the logbook with their file, saving, the trip photos (dive media of `trip:<id>`), and the pass that keeps
// the files in line with the trips (lib/trips.js). The pass waits a little after the trips change, so that an Undo of a merge or
// an ungroup (a few seconds) finds the files as they were; the screens match a trip to its file at once, without writing.
// The trip files are Benthic+ data (task 2026-12-17-615): without Benthic+ nothing writes them, the clean-up pass included, so
// that the files a logbook already holds stay as they are until Benthic+ comes back (`tripsPlus`).
import { untrack } from 'svelte';
import { services } from './profile.svelte.js';
import { logbook, isSubscriber } from './logbook.svelte.js';
import { signalAccountData } from './account-sync-signal.js';
import { idsLookIncomplete } from './dive-id.js';
import { ownLogbookWindow } from './window-logbook.js';
import { storedDemo } from './demo.js';
import { deviceStore } from './device-store.js';
import { isRelease } from './edition.js';
import { createTripStore } from './trip-store.js';
import { assignFiles, tripMediaId, tripsOf } from './trips.js';

/** @typedef {import('./trips.js').TripFile} TripFile */
/** @typedef {import('./trips.js').LogTrip} LogTrip */

/** Whether the trips' own data (the files: dates, cover, organisation, …) may be written: Benthic+ only. */
export const tripsPlus = () => isRelease && isSubscriber();

/** What the screens read. */
export const tripsState = $state({
  ready: false,
  /** @type {TripFile[]} */
  files: [],
});

/** @type {import('./trip-store.js').TripStore|null} */
let opened = null;
/** The store of the trips, over the store and the data key of the profile. */
export function tripStore() {
  if (!opened) {
    const { store, box } = services();
    opened = createTripStore(store, box);
  }
  return opened;
}

/** Reads the files again. */
export async function loadTrips() {
  tripsState.files = await tripStore().list();
  tripsState.ready = true;
}

/** The trips of the logbook on screen, the newest first. */
export const logTrips = () => tripsOf(/** @type {any} */ (logbook.dives));

/** The file of each trip (by the core's trip id), matched now. @param {LogTrip[]} [trips] */
export const filesByTrip = (trips = logTrips()) => assignFiles(tripsState.files, trips).byTrip;

/** A trip of the logbook by the core's id, with its file. @param {number} key */
export function tripWithFile(key) {
  const trips = logTrips();
  const trip = trips.find((t) => t.key === key) ?? null;
  return { trip, file: trip ? (filesByTrip(trips).get(key) ?? null) : null };
}

/**
 * Saves a trip's Benthic fields; the screens read again and the account sync sends the change.
 * @param {{ id?: string|null, trip: LogTrip, fields: Record<string, any>, files?: { bytes: Uint8Array, mime: string, name: string }[] }} o
 */
export async function saveTrip(o) {
  if (!tripsPlus()) throw new Error('TRIPS_PLUS_ONLY');
  try {
    return await tripStore().save(o);
  } finally {
    await loadTrips();
    signalAccountData('edit');
  }
}

// ---- Keeping the files in line with the trips ----

/** Seconds after the last change of the trips before the pass runs: longer than the Undo offer. */
const SETTLE_MS = 12000;
let timer = /** @type {ReturnType<typeof setTimeout>|null} */ (null);
let lastSignature = '';

/** Whether the logbook on screen is the one the account data goes with, read in full, with every id. */
function canReconcile() {
  if (!tripsPlus() || logbook.loading || logbook.browsing || ownLogbookWindow() || storedDemo(deviceStore)) return false;
  return logbook.dives.length > 0 && !idsLookIncomplete(logbook.dives);
}

/** The shape of the trips: which dives each holds. */
function signature() {
  return logTrips()
    .map((t) => t.dives.map((d) => d.benthicId).join(','))
    .join('|');
}

async function reconcileNow() {
  timer = null;
  if (!canReconcile()) return;
  try {
    if (!tripsState.ready) await loadTrips();
    const diveIds = new Set(logbook.dives.map((d) => d.benthicId).filter((id) => typeof id === 'string' && id !== ''));
    if (await tripStore().reconcile(logTrips(), diveIds)) {
      await loadTrips();
      signalAccountData('edit');
    }
  } catch (e) {
    console.error('Keeping the trip files in line with the trips', e);
  }
}

/** Plans the pass after the trips changed (or the files came from another device). @param {number} [delay] */
export function scheduleTripReconcile(delay = SETTLE_MS) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(reconcileNow, delay);
}

// The trips change when the logbook is read or edited (here or by a sync of the dives).
if (typeof window !== 'undefined') {
  $effect.root(() => {
    $effect(() => {
      logbook.dives;
      // Benthic+ known later than the logbook (the account answers after the read): the pass runs then.
      tripsPlus();
      untrack(() => {
        if (!canReconcile()) return;
        const sig = signature();
        if (sig === lastSignature) return;
        // The first read of the logbook runs the pass sooner; an edit waits past its Undo.
        const delay = lastSignature ? SETTLE_MS : 3000;
        lastSignature = sig;
        scheduleTripReconcile(delay);
      });
    });
  });
}

// ---- Photos ----

/**
 * The photos a trip shows: its own (`media/trip-<id>.json`), then those of its dives in dive order; each with its thumbnail and,
 * when the device holds the original, the address of the original (the cover).
 * @param {TripFile|null} file @param {LogTrip|null} trip
 * @returns {Promise<{ hash: string, thumbSrc: string, fullSrc: string, own: boolean, item: import('./dive-media.svelte.js').DiveMediaItem }[]>}
 */
export async function tripPhotos(file, trip) {
  const { diveMediaEnabled, loadDiveMedia, mediaSrc } = await import('./dive-media.svelte.js');
  if (!diveMediaEnabled()) return [];
  const { BenthicCore } = await import('benthic-core');
  const core = /** @type {any} */ (BenthicCore);
  /** `diveId`: the Benthic id of the dive a photo belongs to (none for the trip's own photos). @type {{ hash: string, thumbSrc: string, fullSrc: string, own: boolean, diveId?: string, item: any }[]} */
  const out = [];
  const add = async (/** @type {string} */ id, /** @type {boolean} */ own) => {
    for (const item of await loadDiveMedia(id).catch(() => [])) {
      if (item.kind !== 'photo' || out.some((p) => p.hash === item.hash)) continue;
      const original = item.hasOriginal ? await core.mediaStat({ hash: item.hash }).catch(() => null) : null;
      out.push({ hash: item.hash, thumbSrc: item.thumbSrc, fullSrc: original?.exists ? mediaSrc({ hash: item.hash, path: original.path, mime: item.mime }) : item.thumbSrc, own, ...(own ? {} : { diveId: id }), item });
    }
  };
  if (file) await add(tripMediaId(file.id), true);
  for (const d of trip?.dives ?? []) if (d.benthicId) await add(d.benthicId, false);
  return out;
}

/** Whether the trip photos can be shown and added (Benthic+, as the dive photos). */
export async function tripPhotosEnabled() {
  const { diveMediaEnabled } = await import('./dive-media.svelte.js');
  return diveMediaEnabled();
}

/** Adds photos chosen on the device to a trip's own photos. @param {string} id @param {File[]} files */
export async function addTripPhotos(id, files) {
  const { addDiveMedia } = await import('./dive-media.svelte.js');
  return addDiveMedia(tripMediaId(id), files);
}

/**
 * « Supprimer la photo » in the trip's form (tasks 2026-12-22-644 and 645): the photo leaves the trip's own photos at once,
 * and the trip's cover when it was that photo. Its copies in Benthic, on every device, are deleted by `forgetTripPhoto` once
 * « Annuler » is no longer offered; `restoreTripPhoto` puts both back before that. The deletion is noted on the device at
 * once, so that it is finished at the next start if the app closes while « Annuler » shows.
 * @param {string} id the trip's file @param {string} hash
 * @returns {Promise<{ id: string, items: import('./dive-media.js').MediaItem[], cover: boolean, pending: string|null }>}
 */
export async function deleteTripPhoto(id, hash) {
  const { removeDiveMedia, noteMediaDeletion } = await import('./dive-media.svelte.js');
  const items = await removeDiveMedia(tripMediaId(id), [hash]);
  const pending = noteMediaDeletion(tripMediaId(id), items);
  const cover = await setCoverOf(id, hash, '');
  return { id, items, cover, pending };
}

/** « Annuler »: the photo back in its place among the trip's photos, and as the cover if it was. @param {Awaited<ReturnType<typeof deleteTripPhoto>>} deleted */
export async function restoreTripPhoto(deleted) {
  const { restoreDiveMedia, cancelMediaDeletion } = await import('./dive-media.svelte.js');
  await restoreDiveMedia(tripMediaId(deleted.id), deleted.items);
  cancelMediaDeletion(deleted.pending);
  if (deleted.cover && deleted.items[0]) await setCoverOf(deleted.id, '', deleted.items[0].hash);
}

/**
 * The deletion made final: the trip's file says the photo was deleted, so every device deletes Benthic's copies of it (never
 * the original in the gallery or folder). @param {Awaited<ReturnType<typeof deleteTripPhoto>>} deleted
 */
export async function forgetTripPhoto(deleted) {
  const { finishMediaDeletion } = await import('./dive-media.svelte.js');
  await finishMediaDeletion(deleted.pending);
}

/**
 * The cover of a trip's file changed from `from` to `to` when it is `from` now; whether it was.
 * @param {string} id @param {string} from @param {string} to
 */
async function setCoverOf(id, from, to) {
  const file = tripsState.files.find((f) => f.id === id);
  if (!file || (file.coverHash ?? '') !== from) return false;
  // The file's own list of dives, unchanged (only the cover moves).
  /** @type {any} */
  const dives = { dives: (file.dives ?? []).map((benthicId) => ({ benthicId })) };
  await saveTrip({ id, trip: dives, fields: { ...file, coverHash: to } });
  return true;
}

/**
 * The address of a trip's cover: its chosen photo (the original when the device holds it, else its thumbnail); '' without one.
 * @param {TripFile|null} file @param {LogTrip|null} trip
 */
export async function tripCoverSrc(file, trip) {
  if (!file?.coverHash) return '';
  const photo = (await tripPhotos(file, trip)).find((p) => p.hash === file.coverHash);
  return photo?.fullSrc ?? '';
}

/**
 * Opens one of a trip's documents in another app: the system's share sheet on a phone or tablet, the save dialog on the
 * desktop (as « Brevets et documents » does with an attached PDF).
 * @param {import('./trips.js').TripDocument} doc
 */
export async function openTripDocument(doc) {
  const bytes = await tripStore().readDocument(doc);
  if (!bytes) throw new Error('DOCUMENT_UNREADABLE');
  const { shareDocument } = await import('./document-share.js');
  const pdf = doc.mime === 'application/pdf';
  await shareDocument({ title: doc.name, images: pdf ? [] : [{ bytes }], pdfs: pdf ? [{ bytes }] : [] }, pdf ? 'pdf' : 'images');
}

// ---- Trips with no dive yet (task 2026-12-16-610; lib/trip-joins.svelte.js) ----

/** Whether the trips' files and the logbook's trips may be changed now (the clean-up pass's own rule). */
export const tripFilesWritable = () => canReconcile();
