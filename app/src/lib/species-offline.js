// @ts-check
// The offline species list kept on the device (decided on 25 December 2026): no longer shipped with the app, downloaded from the
// server with Benthic+ in the app's language and English, with the thumbnails of its species in one archive (a tar) and their large
// photos one by one on Wi-Fi only. The choices are here, pure, for node:test; lib/species.svelte.js does the downloads and the storage.

/** A newer list from the server at most once a week. */
export const OFFLINE_REFRESH_MS = 7 * 24 * 3600 * 1000;
/** More thumbnails than this missing from the archive (an archive not built since the photos changed): wait for the next archive. */
export const MAX_SINGLE_THUMBS = 200;

/** The language the list is asked in: the app's, without its region (fr-CA is fr). @param {string} appLang */
export const listLang = (appLang) => String(appLang || 'en').split('-')[0].toLowerCase();

/**
 * Whether to ask the server for the list now, and why: `missing` (none on the device), `language` (the app's language changed since),
 * `stale` (older than a week), else null.
 * @param {{ askedLang?: string, fetchedAt?: number }|null} stored what the device keeps of the list it has
 * @param {string} appLang @param {number} now
 * @returns {'missing'|'language'|'stale'|null}
 */
export function offlineListDue(stored, appLang, now) {
  if (!stored || !stored.fetchedAt) return 'missing';
  if (stored.askedLang !== listLang(appLang)) return 'language';
  if (now - stored.fetchedAt >= OFFLINE_REFRESH_MS || now < stored.fetchedAt) return 'stale';
  return null;
}

/**
 * Whether to download the thumbnails' archive: the server offers one and the device does not have that one (its SHA-256).
 * @param {string|null|undefined} keptSha256 @param {{ url: string, size: number, sha256: string }|null|undefined} offered
 */
export const archiveDue = (keptSha256, offered) => !!offered?.url && !!offered.sha256 && keptSha256 !== offered.sha256;

/**
 * Whether large photos may be downloaded now: on a phone or tablet, Wi-Fi only; on the desktop, unless the system says the link is
 * metered; in a browser, unless it says cellular.
 * @param {{ desktop?: boolean, metered?: boolean, native?: boolean, connected?: boolean, connectionType?: string, browserType?: string }} s
 */
export function largePhotosAllowed({ desktop = false, metered = false, native = false, connected = true, connectionType = '', browserType = '' }) {
  if (desktop) return !metered;
  if (native) return connected && connectionType === 'wifi';
  return browserType !== 'cellular';
}

/** A photo address without its query (a signed address changes its query, not its path). @param {string|null|undefined} url */
export const srcOf = (url) => String(url ?? '').split(/[?#]/)[0];

/** @typedef {{ thumb?: string, full?: string }} KeptPhoto the address (srcOf) each kept file came from */
/** @typedef {{ id: string, photo?: { url: string, thumbUrl: string }|null }} ListedSpecies */

/**
 * What to do with the photos kept for the offline list: files to remove (the species left the list or its photo changed), thumbnails
 * and large photos to download (large ones only when `wifi`). `keep`: species whose photos stay when they leave the list (the logbook's).
 * @param {ListedSpecies[]} species @param {Record<string, KeptPhoto>} kept @param {{ wifi: boolean, keep?: Set<string> }} o
 * @returns {{ remove: { id: string, size: 'thumb'|'full' }[], thumbs: { id: string, url: string, src: string }[], fulls: { id: string, url: string, src: string }[] }}
 */
export function photoPlan(species, kept, { wifi, keep = new Set() }) {
  /** @type {ReturnType<typeof photoPlan>} */
  const plan = { remove: [], thumbs: [], fulls: [] };
  const listed = new Set();
  for (const s of species) {
    listed.add(s.id);
    const had = kept[s.id] ?? {};
    const thumb = s.photo ? srcOf(s.photo.thumbUrl) : '';
    const full = s.photo ? srcOf(s.photo.url) : '';
    if (had.thumb && had.thumb !== thumb) plan.remove.push({ id: s.id, size: 'thumb' });
    if (had.full && had.full !== full) plan.remove.push({ id: s.id, size: 'full' });
    if (thumb && had.thumb !== thumb) plan.thumbs.push({ id: s.id, url: /** @type {any} */ (s.photo).thumbUrl, src: thumb });
    if (full && wifi && had.full !== full) plan.fulls.push({ id: s.id, url: /** @type {any} */ (s.photo).url, src: full });
  }
  for (const [id, had] of Object.entries(kept)) {
    if (listed.has(id) || keep.has(id)) continue;
    if (had.thumb) plan.remove.push({ id, size: 'thumb' });
    if (had.full) plan.remove.push({ id, size: 'full' });
  }
  return plan;
}

/**
 * The thumbnails of the archive that are the list's: its index (`index.json`) names, per species, the file and the bucket key it was
 * made from; a species whose photo changed since (its `thumbUrl` does not end with that key) is left out, and downloaded alone.
 * @param {{ files?: Record<string, { name: string, thumbKey: string }> }} index @param {ListedSpecies[]} species
 * @returns {{ id: string, name: string, src: string }[]}
 */
export function archiveThumbs(index, species) {
  const files = index?.files ?? {};
  /** @type {{ id: string, name: string, src: string }[]} */
  const out = [];
  for (const s of species) {
    const f = files[s.id];
    const src = s.photo ? srcOf(s.photo.thumbUrl) : '';
    if (f && src && f.thumbKey && src.endsWith(`/${f.thumbKey}`)) out.push({ id: s.id, name: f.name, src });
  }
  return out;
}

/**
 * Reads an uncompressed tar (ustar, as the server writes it): regular files only, each checked against its header checksum.
 * @param {Uint8Array} bytes
 * @returns {Map<string, Uint8Array>} the files by name (views into `bytes`, not copies)
 */
export function readTar(bytes) {
  /** @type {Map<string, Uint8Array>} */
  const files = new Map();
  const ascii = (/** @type {number} */ from, /** @type {number} */ length) => {
    let s = '';
    for (let i = from; i < from + length && bytes[i] !== 0; i++) s += String.fromCharCode(bytes[i]);
    return s;
  };
  const decoder = new TextDecoder();
  let at = 0;
  while (at + 512 <= bytes.length) {
    let empty = true;
    for (let i = at; i < at + 512; i++) if (bytes[i] !== 0) { empty = false; break; }
    if (empty) break;
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : bytes[at + i];
    if (parseInt(ascii(at + 148, 8).trim(), 8) !== sum) throw new Error('TAR_CHECKSUM');
    const end = bytes.subarray(at, at + 100).indexOf(0);
    const name = decoder.decode(bytes.subarray(at, end < 0 ? at + 100 : at + end));
    const size = parseInt(ascii(at + 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(bytes[at + 156] || 48);
    if (at + 512 + size > bytes.length) throw new Error('TAR_TRUNCATED');
    if (type === '0') files.set(name, bytes.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

/** The SHA-256 of some bytes, in hex (Web Crypto: the WebViews, Electron and Node have it). @param {Uint8Array} bytes */
export async function sha256Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', /** @type {any} */ (bytes)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}
