// @ts-check
// Dive photos and videos on screen (task 2026-11-23-359): who sees the section, a dive's items with their thumbnails, adding
// files, opening an original, and the transfers' triggers. The pure parts are lib/dive-media.js (references, merge, policy),
// lib/media-sync.js (uploads and downloads) and lib/media-thumb.js (the thumbnail drawn in the web view).
import { BenthicCore } from 'benthic-core';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { createServerApi } from './server-api.js';
import { serverTransport } from './server-transport.js';
import { serverUrl } from './server-url.js';
import { deviceStore } from './device-store.js';
import { doc } from './document-state.svelte.js';
import { storedDemo } from './demo.js';
import { isRelease } from './edition.js';
import { benthicPlusSubscriber } from './benthic-plus-state.svelte.js';
import { accountDataDeps } from './profile.svelte.js';
import { settings } from './settings.svelte.js';
import { syncNetwork } from './sync-network.svelte.js';
import { signalAccountData } from './account-sync-signal.js';
import { stageFile } from './staged-file.js';
import { makeThumbnail } from './media-thumb.js';
import { createMediaSync } from './media-sync.js';
import { readExif } from './exif.js';
import { largePhotosAllowed } from './species-offline.js';
import { countsOf, itemsOf, kindOf, mediaPathOf, policyOf, withItems, withoutItems, DEFAULT_POLICY } from './dive-media.js';

/** What the screens read: `rev` changes when the references or the files change; `pending`: objects waiting to leave; `quotaFull`. */
export const mediaState = $state({ rev: 0, pending: 0, quotaFull: false });

const bump = () => {
  mediaState.rev++;
};

/** The section and its sync exist only for a Benthic+ account, never in the demo logbook. */
export const diveMediaEnabled = () => isRelease && benthicPlusSubscriber() && !storedDemo(deviceStore);

/** @returns {Promise<boolean>} whether the connection is one for large downloads (not a metered link; lib/species-offline.js) */
export async function onWifi() {
  if (/** @type {any} */ (globalThis).benthicDesktop) return largePhotosAllowed({ desktop: true, metered: syncNetwork.cost === 'metered' });
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await Network.getStatus();
      return largePhotosAllowed({ native: true, connected: status.connected, connectionType: status.connectionType });
    } catch {
      return false;
    }
  }
  return largePhotosAllowed({ browserType: /** @type {any} */ (navigator).connection?.type ?? '' });
}

/** @returns {Promise<string>} */
async function token() {
  try {
    return (await BenthicCore.serverSessionAccess()).sessionToken || '';
  } catch {
    return '';
  }
}

/** The signed-URL calls with the account's session. @returns {import('./media-sync.js').MediaApi} */
function serverCalls() {
  const server = createServerApi({ baseUrl: serverUrl(), transport: serverTransport });
  return {
    uploadUrl: async (hash, size) => server.mediaUploadUrl(await token(), hash, size),
    downloadUrl: async (hash) => server.mediaDownloadUrl(await token(), hash),
    trash: async (hash) => server.mediaTrash(await token(), hash),
  };
}

/** @type {ReturnType<typeof createMediaSync>|null} */
let engine = null;
const sync = () =>
  (engine ??= createMediaSync({
    core: /** @type {any} */ (BenthicCore),
    api: serverCalls(),
    store: accountDataDeps().store,
    policy: () => ({ photos: policyOf(settings.mediaPhotos, DEFAULT_POLICY.photos), videos: policyOf(settings.mediaVideos, DEFAULT_POLICY.videos) }),
    wifi: onWifi,
    keep: deviceStore,
  }));

let queued = false;
/**
 * Sends and fetches what is due, now (fire and forget: it never throws and never waits for the server). Called after each
 * account sync, at start, when the network comes back and after a file is added.
 */
export function runMediaSync() {
  // A document's photos go to the account with it (lib/document-ui.svelte.js offerTransfer).
  if (!diveMediaEnabled() || queued || doc.on) return;
  queued = true;
  Promise.resolve()
    .then(async () => {
      const r = await sync().run();
      mediaState.quotaFull = r.quotaFull;
      mediaState.pending = r.waiting;
      if (r.downloaded || r.purged || r.marked) bump();
      // A deletion left unfinished by a closed app was written to the logbook: the other devices hear of it.
      if (r.marked) signalAccountData('edit');
    })
    .catch(() => {})
    .finally(() => {
      queued = false;
    });
}

/** The references may have changed (a sync brought some in): the screens read again, and the transfers run. */
export function refreshMedia() {
  bump();
  runMediaSync();
}

/** The address a file of the device is shown at (an image or a video tag). @param {{ hash: string, path: string, mime?: string }} o */
export function mediaSrc({ hash, path, mime = '' }) {
  const desktop = /** @type {any} */ (globalThis).benthicDesktop;
  // The desktop's main process serves the media folder at app://media/<hash> (desktop/main.cjs); a check may give its own address.
  if (desktop) return desktop.mediaUrl ? desktop.mediaUrl(hash, mime) : `app://media/${hash}${mime ? `?type=${encodeURIComponent(mime)}` : ''}`;
  return Capacitor.convertFileSrc(`file://${path}`);
}

/**
 * @typedef {import('./dive-media.js').MediaItem & { kind: 'photo'|'video', thumbSrc: string, hasOriginal: boolean }} DiveMediaItem
 */

/**
 * The items of a dive, with the address of each thumbnail when the device holds it.
 * @param {string} diveId @returns {Promise<DiveMediaItem[]>}
 */
export async function loadDiveMedia(diveId) {
  const { store } = accountDataDeps();
  const file = await store.read(mediaPathOf(diveId));
  const core = /** @type {any} */ (BenthicCore);
  /** @type {DiveMediaItem[]} */
  const out = [];
  for (const item of itemsOf(file)) {
    const thumb = item.thumb ? await core.mediaStat({ hash: item.thumb }).catch(() => null) : null;
    const original = await core.mediaStat({ hash: item.hash }).catch(() => null);
    out.push({ ...item, kind: kindOf(item.mime), thumbSrc: thumb?.exists ? mediaSrc({ hash: item.thumb, path: thumb.path, mime: 'image/jpeg' }) : '', hasOriginal: !!original?.exists });
  }
  return out;
}

/** The cloud line's counts, from the items of the dive. @param {DiveMediaItem[]} items */
export const countsOfItems = (items) => countsOf(items);

/**
 * Adds photos or videos chosen by the diver to a dive: each file is copied into the device's media folder under the hash of
 * its content (never altered), its thumbnail is made, the dive's reference file is written (and synced like the rest), and
 * the upload starts in the background. Rejects with the first failure; files done before it stay added.
 * @param {string} diveId @param {File[]} files @returns {Promise<number>} how many were added
 */
export async function addDiveMedia(diveId, files) {
  return (await addDiveMediaItems(diveId, files)).length;
}

/**
 * The same, giving the items added (« Faune et flore » keeps the hash of a photo chosen for a species, task 2026-12-22-653).
 * @param {string} diveId @param {File[]} files @returns {Promise<import('./dive-media.js').MediaItem[]>}
 */
export async function addDiveMediaItems(diveId, files) {
  const core = /** @type {any} */ (BenthicCore);
  const { store } = accountDataDeps();
  /** @type {import('./dive-media.js').MediaItem[]} */
  const items = [];
  for (const file of files) {
    const mime = file.type || (/\.(mp4|mov|m4v|webm)$/i.test(file.name) ? 'video/mp4' : 'image/jpeg');
    const exif = kindOf(mime) === 'photo' ? await readExif(file) : {};
    const staged = await stageFile(core, file, file.name || 'media');
    const { hash, size } = await core.mediaAdopt({ path: staged.path });
    const thumb = await makeThumbnail(file);
    const stored = thumb ? await core.mediaPutBytes({ data: thumb.base64 }) : null;
    items.push({
      hash,
      mime,
      size,
      // The camera's clock when the file says it (EXIF), else the file's own date.
      takenAt: exif.takenAt ?? new Date(file.lastModified || Date.now()).toISOString(),
      ...(exif.camera ? { camera: exif.camera } : {}),
      caption: '',
      thumb: stored?.hash ?? '',
      ...(thumb?.durationMs ? { durationMs: thumb.durationMs } : {}),
      ...(thumb ? { width: thumb.width, height: thumb.height } : {}),
      name: file.name || '',
    });
  }
  if (!items.length) return [];
  const path = mediaPathOf(diveId);
  const next = withItems(await store.read(path), diveId, items, new Date().toISOString());
  await store.trackedBatch({ writes: [[path, next]] });
  bump();
  signalAccountData('edit');
  runMediaSync();
  return items;
}

/**
 * The address of an original, downloaded first when the device does not hold it (« à la demande »).
 * Rejects `OFFLINE` or `NOT_ON_SERVER`.
 * @param {import('./dive-media.js').MediaItem} item @returns {Promise<string>}
 */
export async function openOriginal(item) {
  const path = await sync().ensureLocal(item.hash);
  bump();
  return mediaSrc({ hash: item.hash, path, mime: item.mime });
}

/**
 * Takes items off a dive (« Retirer de la plongée »): each leaves the dive's reference file and keeps a tombstone, which the
 * account sync carries to every device (lib/dive-media.js, `withoutItems`). The files stay in the media folder and on the
 * server, and the storage count does not change; the pictures the diver took stay in the device's own gallery.
 * @param {string} diveId @param {string[]} hashes
 * @returns {Promise<import('./dive-media.js').MediaItem[]>} the items taken off, as they were (for « Annuler »)
 */
export async function removeDiveMedia(diveId, hashes) {
  if (!hashes.length) return [];
  const { store } = accountDataDeps();
  const path = mediaPathOf(diveId);
  const file = await store.read(path);
  const taken = itemsOf(file).filter((i) => hashes.includes(i.hash));
  await store.trackedBatch({ writes: [[path, withoutItems(file, diveId, hashes, new Date().toISOString())]] });
  bump();
  signalAccountData('edit');
  return taken;
}

/**
 * « Annuler » after a removal: the items come back as they were (an `addedAt` later than their tombstone, so that every
 * device shows them again). @param {string} diveId @param {import('./dive-media.js').MediaItem[]} items
 */
export async function restoreDiveMedia(diveId, items) {
  if (!items.length) return;
  const { store } = accountDataDeps();
  const path = mediaPathOf(diveId);
  await store.trackedBatch({ writes: [[path, withItems(await store.read(path), diveId, items, new Date().toISOString())]] });
  bump();
  signalAccountData('edit');
}

/**
 * Notes a deletion from the logbook (« Supprimer la photo », task 2026-12-22-645) the moment the items leave their file, so
 * that it is finished even if the app closes while « Annuler » shows (kept in the device-store, lib/media-sync.js).
 * @param {string} diveId the reference file's id @param {import('./dive-media.js').MediaItem[]} items @returns {string|null}
 */
export function noteMediaDeletion(diveId, items) {
  if (!items.length) return null;
  return sync().noteDeletion(mediaPathOf(diveId), items);
}

/** « Annuler »: the noted deletion is forgotten. @param {string|null} id */
export function cancelMediaDeletion(id) {
  if (id) sync().cancelDeletion(id);
}

/**
 * The deletion made final, once « Annuler » is no longer offered: the reference file says the items were deleted (every
 * device then deletes its own copies), and this device's copies that nothing else names leave its media folder and go to the
 * server's trash (lib/media-sync.js, `finishDeletion`). The diver's gallery or folder is never touched.
 * @param {string|null} id
 */
export async function finishMediaDeletion(id) {
  if (!id) return;
  const { marked } = await sync().finishDeletion(id);
  if (marked) signalAccountData('edit');
  bump();
  runMediaSync();
}

/**
 * « Remplacer la photo du site »: the picture becomes the site's photo. A site has no photo of its own in the logbook, so
 * the choice is kept beside the dives' references, as a file of one item (`media/site-<position>.json`): it is synced and
 * its objects are sent like those of a dive. Nothing reads it yet: the site's header is still its map.
 * @param {string} siteKey @param {import('./dive-media.js').MediaItem} item @returns {Promise<void>}
 */
export async function setSitePhoto(siteKey, item) {
  const { store } = accountDataDeps();
  const id = `site:${siteKey}`;
  const path = mediaPathOf(id);
  const stamp = new Date().toISOString();
  const old = await store.read(path);
  const cleared = withoutItems(old, id, itemsOf(old).map((i) => i.hash).filter((h) => h !== item.hash), stamp);
  // Only what the file holds: not the screens' own fields.
  const { addedAt: _a, kind: _k, thumbSrc: _t, hasOriginal: _h, ...bare } = /** @type {any} */ (item);
  await store.trackedBatch({ writes: [[path, withItems(cleared, id, [bare], stamp)]] });
  bump();
  signalAccountData('edit');
  runMediaSync();
}
