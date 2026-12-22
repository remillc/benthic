// @ts-check
// The transfers of dive photos and videos (docs/architecture.md, 11.6; task 2026-11-23-359). No screen code and no platform
// code: `core` (the plugin's `media*` calls), `api` (signed URLs), `store` and the policy are parameters, so that node:test
// drives it with fakes and the desktop test with the real server.
//
// One run:
//  1. uploads: every object the references name (original and thumbnail) that this device holds and the server has not
//     been told about leaves, through a signed URL, streamed from its file. Objects already on the server cost nothing.
//     A full account (QUOTA_EXCEEDED) stops the uploads and is remembered; the device keeps the files.
//  2. downloads: thumbnails always (they are small: the logbook stays readable offline); originals only on Wi-Fi and as
//     the diver's choice says (all, those of the last 12 months, on demand).
// Before both (task 2026-12-22-645, « Supprimer la photo »):
//  0. the deletions this device made and could not finish (the app closed while « Annuler » showed) are finished;
//     the copies that the logbook says were deleted on any device (a tombstone with `deleted: true`, lib/dive-media.js) and
//     that nothing names any more leave this device's media folder (`purge`);
//     the objects this device deleted (`forget`) go to the server's trash (kept 90 days there,
//     benthic-server/docs/media-retention.md); one added again since stays. Only the device that deleted sends them.
// Nothing is deleted from a list read in part: every reference file must read, else the deletions wait for the next run.
// A run never throws: the server being down or the network gone leaves the work for the next run. The state of what was
// sent is the device's own (`meta/media.json`, never synced).

import { itemsOf, wantsOriginal, isHash, withDeletion, deletedObjectsOf } from './dive-media.js';

const STATE = 'meta/media.json';
/** The device's deletions not finished yet (device-store, never synced): `[{ id, path, items: [{ hash, thumb }], at }]`. */
export const PENDING_KEY = 'bc.mediaDeletions';
/** A deletion whose reference file cannot be read for this long is dropped, its copies kept. */
const PENDING_DAYS = 30;

/**
 * @typedef {Object} MediaCore the plugin's calls
 * @property {(o: { hash: string }) => Promise<{ exists: boolean, size: number, path: string }>} mediaStat
 * @property {(o: { hash: string, url: string, headers?: Record<string, string> }) => Promise<{ status: number }>} mediaUpload
 * @property {(o: { hash: string, url: string }) => Promise<{ size: number }>} mediaDownload
 * @property {(o: { hash: string }) => Promise<void>} [mediaDelete]
 */

/**
 * @typedef {Object} MediaApi the server's calls, with the session of the account
 * @property {(hash: string, size: number) => Promise<{ exists: true }|{ exists: false, url: string, headers: Record<string, string> }>} uploadUrl
 * @property {(hash: string) => Promise<{ url: string, size: number|null }>} downloadUrl
 * @property {(hash: string) => Promise<void>} [trash] moves the account's object to the server's trash; NOT_FOUND when absent
 */

/**
 * @typedef {Object} MediaSyncDeps
 * @property {MediaCore} core
 * @property {MediaApi} api
 * @property {import('./file-store.js').FileStore} store
 * @property {() => { photos: import('./dive-media.js').DownloadPolicy, videos: import('./dive-media.js').DownloadPolicy }} policy
 * @property {() => Promise<boolean>|boolean} wifi whether the connection is one for large downloads
 * @property {() => Date} [now]
 * @property {{ getItem: (k: string) => string|null, setItem: (k: string, v: string) => void, removeItem: (k: string) => void }} [keep]
 *   where the unfinished deletions are kept (lib/device-store.js); without it they live in memory only
 */

/**
 * What a run did.
 * @typedef {Object} MediaRunResult
 * @property {number} uploaded @property {number} downloaded @property {number} waiting objects still to send
 * @property {boolean} quotaFull @property {boolean} offline @property {boolean} skipped another run was going
 * @property {number} purged copies deleted here because the logbook says they were deleted
 * @property {boolean} marked a reference file was written (a deletion finished): the account sync has something to send
 */

/** @param {unknown} e */
const codeOf = (e) => String(/** @type {any} */ (e)?.code ?? /** @type {any} */ (e)?.message ?? '');

/** @param {MediaSyncDeps} deps */
export function createMediaSync(deps) {
  const { core, api, store } = deps;
  const now = deps.now ?? (() => new Date());
  let running = false;
  /** One change to the state or the media folder at a time (a run, a deletion). */
  let chain = Promise.resolve();
  /** @template T @param {() => Promise<T>} fn @returns {Promise<T>} */
  const exclusive = (fn) => {
    const next = chain.then(fn, fn);
    chain = next.then(
      () => {},
      () => {},
    );
    return next;
  };
  /** The deletions still in their « Annuler » time, in this process: never finished by a run. */
  const live = new Set();
  /** @type {any[]} */
  let memoryPending = [];

  /** @returns {Promise<{ format: number, uploaded: Record<string, true>, quotaFull?: boolean, trash?: string[] }>} */
  async function readState() {
    const s = await store.read(STATE);
    const trash = Array.isArray(s?.trash) ? s.trash.filter(isHash) : [];
    return { format: 1, uploaded: s && typeof s.uploaded === 'object' && s.uploaded ? s.uploaded : {}, ...(s?.quotaFull ? { quotaFull: true } : {}), ...(trash.length ? { trash } : {}) };
  }

  /** Every reference file of the device. @returns {Promise<any[]>} */
  const files = () => store.readAll('media/');

  /**
   * Every reference file, all of them or a throw: one that does not read (unreadable text, not a reference file) stops the
   * caller, so that a copy is never deleted because a list was read in part. @returns {Promise<any[]>}
   */
  async function allFiles() {
    const out = [];
    for (const path of await store.list('media/')) {
      const value = await store.readStrict(path);
      if (value == null) continue; // removed between the list and the read
      if (typeof value !== 'object' || Array.isArray(value) || (value.items !== undefined && !Array.isArray(value.items)) || (value.removed !== undefined && !Array.isArray(value.removed))) throw new Error(`UNREADABLE ${path}`);
      out.push(value);
    }
    return out;
  }

  /** @returns {{ id: string, path: string, items: { hash: string, thumb: string }[], at: string }[]} */
  function readPending() {
    if (!deps.keep) return memoryPending;
    try {
      const list = JSON.parse(deps.keep.getItem(PENDING_KEY) ?? '[]');
      return Array.isArray(list) ? list.filter((e) => e && typeof e.id === 'string' && typeof e.path === 'string' && Array.isArray(e.items)) : [];
    } catch {
      return [];
    }
  }

  /** @param {any[]} list */
  function writePending(list) {
    if (!deps.keep) memoryPending = list;
    else if (list.length) deps.keep.setItem(PENDING_KEY, JSON.stringify(list));
    else deps.keep.removeItem(PENDING_KEY);
  }

  /** The objects the references name, with what each is: `{ hash, thumb, item }`. @param {any[]} list */
  function objects(list) {
    /** @type {Map<string, { hash: string, thumb: boolean, item: import('./dive-media.js').MediaItem }>} */
    const out = new Map();
    for (const file of list) {
      for (const item of itemsOf(file)) {
        if (!out.has(item.hash)) out.set(item.hash, { hash: item.hash, thumb: false, item });
        if (isHash(item.thumb) && !out.has(item.thumb)) out.set(item.thumb, { hash: item.thumb, thumb: true, item });
      }
    }
    return out;
  }

  /**
   * One pass of uploads and downloads. Quiet: nothing is thrown.
   * @param {{ uploads?: boolean, downloads?: boolean }} [what]
   * @returns {Promise<MediaRunResult>}
   */
  async function run(what = {}) {
    /** @type {MediaRunResult} */
    const result = { uploaded: 0, downloaded: 0, waiting: 0, quotaFull: false, offline: false, skipped: false, purged: 0, marked: false };
    if (running) return { ...result, skipped: true };
    running = true;
    return exclusive(() => runNow(what, result)).finally(() => {
      running = false;
    });
  }

  /** @param {{ uploads?: boolean, downloads?: boolean }} what @param {MediaRunResult} result @returns {Promise<MediaRunResult>} */
  async function runNow(what, result) {
    try {
      // Deletions left unfinished by a closed app, then the copies the logbook says were deleted.
      for (const entry of readPending()) {
        if (live.has(entry.id)) continue;
        if ((await finish(entry.id)).marked) result.marked = true;
      }
      result.purged = await purgeNow();

      const state = await readState();
      const wanted = objects(await files());

      // The deleted objects leave the server first (an object added again since is wanted: it stays).
      if (state.trash?.length && what.uploads !== false) {
        const left = [];
        let stop = false;
        for (const hash of state.trash) {
          if (wanted.has(hash)) continue;
          if (stop || !api.trash) {
            left.push(hash);
            continue;
          }
          try {
            await api.trash(hash);
          } catch (e) {
            const code = codeOf(e);
            if (code !== 'NOT_FOUND') {
              left.push(hash);
              if (code === 'UNREACHABLE' || code === 'NETWORK' || code === 'SUBSCRIPTION_REQUIRED') stop = true;
            }
          }
        }
        if (left.length) state.trash = left;
        else delete state.trash;
        await store.write(STATE, state);
      }

      if (what.uploads !== false) {
        let stop = false;
        for (const { hash } of wanted.values()) {
          if (state.uploaded[hash]) continue;
          if (stop) {
            result.waiting++;
            continue;
          }
          try {
            const local = await core.mediaStat({ hash });
            if (!local.exists) continue; // the original is on another device: nothing to send from here
            const signed = await api.uploadUrl(hash, local.size);
            if (!signed.exists) {
              const sent = await core.mediaUpload({ hash, url: signed.url, headers: signed.headers });
              if (sent.status < 200 || sent.status >= 300) throw new Error(`HTTP_${sent.status}`);
              result.uploaded++;
            }
            state.uploaded[hash] = true;
            await store.write(STATE, state);
          } catch (e) {
            const code = codeOf(e);
            result.waiting++;
            if (code === 'QUOTA_EXCEEDED') {
              result.quotaFull = true;
              stop = true;
            } else if (code === 'UNREACHABLE' || code === 'NETWORK' || code === 'SUBSCRIPTION_REQUIRED') {
              result.offline = code !== 'SUBSCRIPTION_REQUIRED';
              stop = true;
            }
            // Anything else (a refusal of this object): left for the next run.
          }
        }
        if (state.quotaFull !== result.quotaFull) {
          const next = { ...state, ...(result.quotaFull ? { quotaFull: true } : {}) };
          if (!result.quotaFull) delete next.quotaFull;
          await store.write(STATE, next);
        }
      }

      if (what.downloads !== false && !result.offline) {
        const wifi = await deps.wifi();
        const choice = deps.policy();
        for (const { hash, thumb, item } of wanted.values()) {
          if (!thumb && !(wifi && wantsOriginal(choice, item, now()))) continue;
          try {
            if ((await core.mediaStat({ hash })).exists) {
              // Held here, so the server has it or will: nothing to fetch.
              continue;
            }
            const signed = await api.downloadUrl(hash);
            await core.mediaDownload({ hash, url: signed.url });
            result.downloaded++;
          } catch (e) {
            const code = codeOf(e);
            if (code === 'UNREACHABLE' || code === 'NETWORK') {
              result.offline = true;
              break;
            }
            // NOT_FOUND: the other device has not uploaded it yet. Anything else: the next run.
          }
        }
      }
      return result;
    } catch (e) {
      console.error('Media sync', e);
      return result;
    }
  }

  /**
   * The original of an item, downloaded now if the device does not hold it (« à la demande »). Rejects `OFFLINE`
   * (no network or the server is down) or `NOT_ON_SERVER`.
   * @param {string} hash @returns {Promise<string>} the file's path
   */
  async function ensureLocal(hash) {
    const have = await core.mediaStat({ hash });
    if (have.exists) return have.path;
    let signed;
    try {
      signed = await api.downloadUrl(hash);
    } catch (e) {
      throw new Error(codeOf(e) === 'NOT_FOUND' ? 'NOT_ON_SERVER' : 'OFFLINE');
    }
    try {
      await core.mediaDownload({ hash, url: signed.url });
    } catch {
      throw new Error('OFFLINE');
    }
    return (await core.mediaStat({ hash })).path;
  }

  /** How many objects wait to leave this device. @returns {Promise<number>} */
  async function pendingUploads() {
    const state = await readState();
    let n = 0;
    for (const { hash } of objects(await files()).values()) {
      if (state.uploaded[hash]) continue;
      if ((await core.mediaStat({ hash }).catch(() => ({ exists: false }))).exists) n++;
    }
    return n;
  }

  /**
   * Deletes objects the diver deleted from the logbook (« Supprimer la photo », task 2026-12-22-645): each one, original and
   * thumbnail, that no reference names any more leaves this device's media folder and is queued for the server's trash
   * (sent by the next run). One still named elsewhere (the same photo in a dive) is kept. The pictures in the device's own
   * gallery or folder are never touched: the media folder holds Benthic's copies only. Nothing is deleted unless every
   * reference file reads.
   * @param {{ hash: string, thumb?: string }[]} items @returns {Promise<string[]|null>} the objects deleted; null: a file did not read
   */
  async function forgetNow(items) {
    /** @type {any[]} */
    let list;
    try {
      list = await allFiles();
    } catch {
      return null; // a reference file does not read: nothing is deleted
    }
    const wanted = objects(list);
    const gone = [...new Set(items.flatMap((i) => [i.hash, i.thumb ?? '']).filter((h) => isHash(h) && !wanted.has(h)))];
    if (!gone.length) return [];
    const state = await readState();
    for (const hash of gone) {
      await core.mediaDelete?.({ hash }).catch(() => {});
      delete state.uploaded[hash];
    }
    state.trash = [...new Set([...(state.trash ?? []), ...gone])];
    await store.write(STATE, state);
    return gone;
  }

  /**
   * @param {{ hash: string, thumb?: string }[]} items
   * @returns {Promise<string[]|null>} the objects deleted; null when a reference file did not read (nothing deleted)
   */
  const forget = (items) => exclusive(() => forgetNow(items));

  /**
   * The copies that the logbook says the diver deleted (a tombstone with `deleted: true`, written by the device that deleted,
   * brought here by the account sync) and that no reference names any more leave this device's media folder. The server's
   * trash is not asked again: the device that deleted did it. Nothing is deleted unless every reference file reads.
   * @returns {Promise<number>} the copies deleted
   */
  async function purgeNow() {
    if (!core.mediaDelete) return 0;
    /** @type {any[]} */
    let list;
    try {
      list = await allFiles();
    } catch {
      return 0;
    }
    const wanted = objects(list);
    const gone = [...new Set(list.flatMap(deletedObjectsOf))].filter((h) => !wanted.has(h));
    if (!gone.length) return 0;
    let n = 0;
    /** @type {Awaited<ReturnType<typeof readState>>|null} */
    let state = null;
    for (const hash of gone) {
      const have = await core.mediaStat({ hash }).catch(() => null);
      if (!have?.exists) continue;
      try {
        await core.mediaDelete({ hash });
        n++;
        state ??= await readState();
        delete state.uploaded[hash];
      } catch {
        // Left for the next run.
      }
    }
    if (state) await store.write(STATE, state);
    return n;
  }

  /** @returns {Promise<number>} */
  const purge = () => exclusive(purgeNow);

  /**
   * A deletion from the logbook (« Supprimer la photo »), noted at once so that it survives the app being closed while
   * « Annuler » still shows: `finishDeletion` makes it final, `cancelDeletion` forgets it; one left over is finished by the
   * next run, unless the photo was put back or added again since.
   * @param {string} path the reference file the items left @param {{ hash: string, thumb?: string }[]} items
   * @returns {string} the deletion's id
   */
  function noteDeletion(path, items) {
    const id = `${now().getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    live.add(id);
    const kept = items.filter((i) => isHash(i.hash)).map((i) => ({ hash: i.hash, thumb: isHash(i.thumb) ? /** @type {string} */ (i.thumb) : '' }));
    writePending([...readPending(), { id, path, items: kept, at: now().toISOString() }]);
    return id;
  }

  /** « Annuler »: the deletion is forgotten, nothing is deleted. @param {string} id */
  function cancelDeletion(id) {
    live.delete(id);
    writePending(readPending().filter((e) => e.id !== id));
  }

  /**
   * @param {string} id
   * @returns {Promise<{ marked: boolean, done: boolean }>} `marked`: the reference file was written; `done`: nothing left to do
   */
  async function finish(id) {
    live.delete(id);
    const entry = readPending().find((e) => e.id === id);
    if (!entry) return { marked: false, done: true };
    const drop = () => writePending(readPending().filter((e) => e.id !== id));
    /** @type {any} */
    let file;
    try {
      file = await store.readStrict(entry.path);
    } catch {
      file = undefined;
    }
    if (!file) {
      // The file does not read (or is gone): keep the copies; try again for a while.
      if (now().getTime() - Date.parse(entry.at) > PENDING_DAYS * 86400000) drop();
      return { marked: false, done: false };
    }
    const marked = withDeletion(file, entry.items, now().toISOString());
    if (marked.changed) await store.trackedBatch({ writes: [[entry.path, marked.file]] });
    // Only the items still deleted (one put back or added again is kept, as are objects another file names).
    const gone = marked.deleted.length ? await forgetNow(marked.deleted) : [];
    if (gone === null) return { marked: marked.changed, done: false };
    drop();
    return { marked: marked.changed, done: true };
  }

  /**
   * The deletion made final, once « Annuler » is gone: the reference file says it (every device then deletes its copies), and
   * this device's copies leave its media folder and are queued for the server's trash.
   * @param {string} id @returns {Promise<{ marked: boolean, done: boolean }>}
   */
  const finishDeletion = (id) => exclusive(() => finish(id));

  return { run, ensureLocal, pendingUploads, readState, forget, purge, noteDeletion, cancelDeletion, finishDeletion };
}
