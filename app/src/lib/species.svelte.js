// @ts-check
// « Faune et flore » on screen (task 2026-12-22-653, Benthic+): the observations and the diver's own species read from the device's
// store (lib/species-store.js) into one reactive object, the catalogue's search (the server when there is a network, else the
// offline list downloaded with Benthic+ and kept on the device, with its photos: lib/species-offline.js), the catalogue photos and descriptions kept on the device, and the logbook filtered by a species.
// Benthic+ only: without it no screen shows any of this (`speciesPlus`), and nothing writes the files, which stay as they are until
// Benthic+ comes back (read only 30 days after the end of a subscription, then deleted with the rest of the Benthic+ data).
import { BenthicCore } from 'benthic-core';
import { services } from './profile.svelte.js';
import { logbook, isSubscriber } from './logbook.svelte.js';
import { signalAccountData } from './account-sync-signal.js';
import { storedDemo } from './demo.js';
import { deviceStore } from './device-store.js';
import { isRelease } from './edition.js';
import { connection } from './online.svelte.js';
import { currentLanguage, t } from './i18n.js';
import { createServerApi } from './server-api.js';
import { positionIfAllowed } from './permissions.svelte.js';
import { serverUrl } from './server-url.js';
import { serverTransport } from './server-transport.js';
import { createSpeciesStore } from './species-store.js';
import { diveKeyOf } from './inventory.js';
import { benthicPlusSubscriber } from './benthic-plus-state.svelte.js';
import { loadDiveMedia, onWifi } from './dive-media.svelte.js';
import { Network } from '@capacitor/network';
import { MAX_SINGLE_THUMBS, archiveDue, archiveThumbs, listLang, offlineListDue, photoPlan, readTar, sha256Hex } from './species-offline.js';
import { nearOf, nearness, rangeFromServer, searchPosition, speciesRange } from './species-region.js';
import { catalogueNotice, descriptionFresh, isOwnSpecies, profileLine, resultRows, searchOffline, searchOwn, seenCounts, speciesSummaries } from './species.js';

/** @typedef {import('./species.js').Observation} Observation */
/** @typedef {import('./species.js').OwnSpecies} OwnSpecies */
/** @typedef {import('./species.js').CatalogueSpecies} CatalogueSpecies */
/** @typedef {import('./species.js').OfflineSpecies} OfflineSpecies */
/** @typedef {import('./species.js').SpeciesSummary} SpeciesSummary */
/** @typedef {import('./species.js').OwnPhoto} OwnPhoto */

/** Whether « Faune et flore » shows: Benthic+, never the demo logbook. */
export const speciesPlus = () => isRelease && isSubscriber() && !storedDemo(deviceStore);

/** What the screens read. */
export const speciesState = $state({
  ready: false,
  /** @type {Observation[]} */
  observations: [],
  /** @type {OwnSpecies[]} */
  own: [],
});

/** @type {import('./species-store.js').SpeciesStore|null} */
let opened = null;
/** The store of the species, over the store of the profile. */
export function speciesStore() {
  if (!opened) opened = createSpeciesStore(services().store);
  return opened;
}

/** Reads the files again. */
export async function loadSpecies() {
  const store = speciesStore();
  const [observations, own] = await Promise.all([store.observations(), store.own()]);
  speciesState.observations = observations;
  speciesState.own = own;
  speciesState.ready = true;
}

/** Loads once, for the first screen that needs it; then the descriptions of the logbook's species are brought up to date. */
export function ensureSpecies() {
  if (!speciesState.ready) loadSpecies().then(() => refreshDescriptions()).catch((e) => console.error('Reading the species', e));
}

/** @param {() => Promise<any>} write */
async function writing(write) {
  if (!speciesPlus()) throw new Error('SPECIES_PLUS_ONLY');
  try {
    return await write();
  } finally {
    await loadSpecies();
    signalAccountData('edit');
  }
}

/**
 * Adds a catalogue species or an own species to a dive; the catalogue photo is kept on the device at once.
 * @param {{ diveId: string, species?: CatalogueSpecies|null, own?: OwnSpecies|null, notes?: string, ownPhoto?: OwnPhoto|null }} o
 */
export async function addObservation(o) {
  const file = await writing(() => speciesStore().add(o));
  if (o.species?.photo) keepPhoto(o.species.id, o.species.photo);
  // A species from the server's search comes with its description (or null: no article): kept at once, like the photo.
  if (o.species && o.species.description !== undefined) keepDescription(o.species.id, descriptionLang(), o.species.description ?? null);
  return file;
}

/** @param {string} id @param {{ notes?: string, ownPhoto?: OwnPhoto|null }} changes */
export const changeObservation = (id, changes) => writing(() => speciesStore().change(id, changes));
/** @param {string} id */
export const removeObservation = (id) => writing(() => speciesStore().remove(id));
/** @param {{ diveId: string, name: string, scientificName?: string, notes?: string, photo?: OwnPhoto|null, drawing?: string|null, linked?: { id: string, drawing?: string|null }|null }} o */
export const addOwnSpecies = (o) => writing(() => speciesStore().addOwn(o));

// ---- What the screens show ----

/** The dives of the logbook as the species' screens read them. */
const diveRefs = () => logbook.dives.map((d) => ({ benthicId: diveKeyOf(d), id: d.id, number: d.number, site: d.site, date: d.date }));

let cache = /** @type {{ dives: unknown, observations: unknown, own: unknown, list: SpeciesSummary[] }|null} */ (null);
/** The species of the logbook (lib/species.js `speciesSummaries`), computed again when the dives or the files change. */
export function summaries() {
  const dives = logbook.dives;
  const { observations, own } = speciesState;
  if (cache && cache.dives === dives && cache.observations === observations && cache.own === own) return cache.list;
  const list = speciesSummaries(observations, diveRefs(), own);
  cache = { dives, observations, own, list };
  return list;
}

/** A species of the logbook by its id. @param {string} speciesId */
export const summaryOf = (speciesId) => summaries().find((s) => s.speciesId === speciesId) ?? null;

// ---- Search ----

/** @type {OfflineSpecies[]|null} */
let offlineList = null;
/** The offline list's seas (lib/species-region.js, SeaLookup), null when it has none. @type {unknown} */
let offlineSeas = null;
/** Its freshwater ecoregions, the same shape. @type {unknown} */
let offlineEcoregions = null;
// Where the offline list and its photos live: the WebView's Cache Storage (`bc-species`), as the catalogue photos and descriptions of
// the logbook's species already do (and the site images, lib/site-image.js). It is the same API on Android's WebView, WKWebView and
// Electron; it keeps a photo as the response's bytes (no base64 through the Capacitor bridge, as @capacitor/filesystem would need,
// and the desktop has no such plugin); it is a cache the WebView may clear under storage pressure, which only means a new download.
// Never localStorage nor the device store: those are for settings (AGENTS.md).
const OFFLINE_CACHE = 'bc-species';
const OFFLINE_KEY = '/bc-species/offline-list.json';
/** What the device keeps of the list's photos: { archive: sha256 of the thumbnails' archive, photos: { id: { thumb, full } } }. */
const PHOTOS_KEY = '/bc-species/offline-photos.json';
/** The key of the former weekly check (before 25 December 2026), removed. */
const OLD_REFRESHED = 'bc.speciesOfflineAt';
const photoKey = (/** @type {string} */ speciesId, /** @type {'thumb'|'full'} */ size) => `/bc-species/photo/${encodeURIComponent(speciesId)}/${size}`;

/** The Cache Storage of the WebView, when it has one. */
const cacheStorage = () => (typeof caches !== 'undefined' ? caches.open(OFFLINE_CACHE).catch(() => null) : Promise.resolve(null));

/** @returns {Promise<any>} a JSON entry of the cache, or null */
async function readJson(/** @type {string} */ key) {
  try {
    const hit = await (await cacheStorage())?.match(key);
    return hit ? await hit.json() : null;
  } catch {
    return null;
  }
}
async function writeJson(/** @type {string} */ key, /** @type {unknown} */ value) {
  await (await cacheStorage())?.put(key, new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } }));
}

/** The offline list kept on the device, empty when none was downloaded yet (then the offline search has no results). @returns {Promise<OfflineSpecies[]>} */
export async function offlineSpecies() {
  if (offlineList) return offlineList;
  const kept = await readJson(OFFLINE_KEY);
  if (Array.isArray(kept?.species)) {
    offlineList = kept.species;
    offlineSeas = kept.seas ?? null;
    offlineEcoregions = kept.ecoregions ?? null;
  }
  return offlineList ?? [];
}

/** @returns {Promise<string>} */
async function sessionToken() {
  try {
    return (await BenthicCore.serverSessionAccess()).sessionToken || '';
  } catch {
    return '';
  }
}

const api = () => createServerApi({ baseUrl: serverUrl(), transport: serverTransport });

/** @typedef {{ archive: string|null, photos: Record<string, import('./species-offline.js').KeptPhoto> }} KeptPhotos */
/** @returns {Promise<KeptPhotos>} */
async function keptPhotos() {
  const k = await readJson(PHOTOS_KEY);
  return { archive: typeof k?.archive === 'string' ? k.archive : null, photos: k?.photos && typeof k.photos === 'object' ? k.photos : {} };
}

/** Forgets the object address of a photo that changed or went. @param {string} key */
function dropObjectUrl(key) {
  const url = objectUrls.get(key);
  if (url) URL.revokeObjectURL(url);
  objectUrls.delete(key);
}

/** The catalogue species of the logbook: their photos stay when they leave the list (kept by keepPhoto, as before). */
async function logbookSpeciesIds() {
  try {
    const observations = speciesState.ready ? speciesState.observations : await speciesStore().observations();
    return new Set(observations.map((o) => o.speciesId));
  } catch {
    return new Set();
  }
}

/**
 * Unpacks the thumbnails' archive into the cache: checked against the size and SHA-256 the list gives, then each thumbnail of a listed
 * species whose photo is still the one the archive was made from. Returns the updated record, or null when the download failed.
 * @param {{ url: string, size: number, sha256: string }} offered @param {OfflineSpecies[]} species @param {KeptPhotos} kept
 * @param {Cache} store
 */
async function unpackThumbs(offered, species, kept, store) {
  const response = await fetch(offered.url);
  if (!response.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length !== offered.size || (await sha256Hex(bytes)) !== offered.sha256) return null;
  const files = readTar(bytes);
  const index = JSON.parse(new TextDecoder().decode(files.get('index.json') ?? new Uint8Array()) || '{}');
  for (const { id, name, src } of archiveThumbs(index, species)) {
    const data = files.get(name);
    if (!data) continue;
    if (kept.photos[id]?.thumb === src) continue;
    await store.put(photoKey(id, 'thumb'), new Response(data.slice(), { headers: { 'Content-Type': 'image/webp' } }));
    dropObjectUrl(photoKey(id, 'thumb'));
    kept.photos[id] = { ...kept.photos[id], thumb: src };
  }
  kept.archive = offered.sha256;
  return kept;
}

/** Downloads some photos a few at a time, recording each one; stops when `go()` says no. @param {Cache} store @param {KeptPhotos} kept */
async function downloadPhotos(/** @type {{ id: string, url: string, src: string }[]} */ items, /** @type {'thumb'|'full'} */ size, store, kept, /** @type {() => Promise<boolean>} */ go) {
  let next = 0;
  let since = 0;
  const worker = async () => {
    while (next < items.length) {
      if (!(await go())) return;
      const { id, url, src } = items[next++];
      try {
        const response = await fetch(url);
        if (!response.ok) continue;
        await store.put(photoKey(id, size), response);
        dropObjectUrl(photoKey(id, size));
        kept.photos[id] = { ...kept.photos[id], [size]: src };
        if (++since >= 50) {
          since = 0;
          await writeJson(PHOTOS_KEY, kept);   // resumable: what is done stays done
        }
      } catch {
        // This one next time.
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  await writeJson(PHOTOS_KEY, kept);
}

/** Deletes the list and its photos (Benthic+ lost or signed out); the photos of the logbook's species stay, as before. */
async function forgetOfflineSpecies() {
  const store = await cacheStorage();
  const hadList = !!(await store?.match(OFFLINE_KEY));
  const kept = await keptPhotos();
  if (!store || (!hadList && !Object.keys(kept.photos).length)) return;
  const keep = await logbookSpeciesIds();
  for (const [id, had] of Object.entries(kept.photos)) {
    if (keep.has(id)) continue;
    for (const size of /** @type {const} */ (['thumb', 'full'])) {
      if (!had[size]) continue;
      await store.delete(photoKey(id, size));
      dropObjectUrl(photoKey(id, size));
    }
  }
  await store.delete(OFFLINE_KEY);
  await store.delete(PHOTOS_KEY);
  offlineList = null;
  offlineSeas = null;
  offlineEcoregions = null;
}

let syncing = /** @type {Promise<void>|null} */ (null);
/**
 * Brings the offline list and its photos up to date, with Benthic+ and a network: the list when the device has none, the app's language
 * changed or it is a week old; the thumbnails' archive when it changed (any network); the large photos on Wi-Fi only, a few at a time,
 * in the background, resumed where they stopped. One run at a time. Never fails.
 */
export function syncOfflineSpecies() {
  if (!syncing) syncing = runSync().catch((e) => console.error('Offline species', e)).finally(() => (syncing = null));
  return syncing;
}

async function runSync() {
  if (!speciesPlus() || !connection.online) return;
  const store = await cacheStorage();
  if (!store) return;
  const appLang = currentLanguage();
  let list = await readJson(OFFLINE_KEY);
  if (offlineListDue(list, appLang, Date.now())) {
    const token = await sessionToken();
    if (!token) return;
    try {
      const fresh = await api().speciesOfflineList(token, listLang(appLang));
      if (!fresh.species.length) return;
      list = { ...fresh, askedLang: listLang(appLang), fetchedAt: Date.now() };
      await writeJson(OFFLINE_KEY, list);
      offlineList = list.species;
      offlineSeas = list.seas ?? null;
      offlineEcoregions = list.ecoregions ?? null;
      deviceStore.removeItem(OLD_REFRESHED);
    } catch {
      if (!list) return;   // the network, an older server: next time
    }
  }
  /** @type {OfflineSpecies[]} */
  const species = list.species;
  let kept = await keptPhotos();
  const still = async () => speciesPlus() && connection.online;
  if (archiveDue(kept.archive, list.thumbs) && (await still())) {
    try {
      kept = (await unpackThumbs(list.thumbs, species, kept, store)) ?? kept;
      await writeJson(PHOTOS_KEY, kept);
    } catch {
      // Next time.
    }
  }
  const plan = photoPlan(species, kept.photos, { wifi: await onWifi(), keep: await logbookSpeciesIds() });
  for (const { id, size } of plan.remove) {
    await store.delete(photoKey(id, size));
    dropObjectUrl(photoKey(id, size));
    const left = { ...kept.photos[id] };
    delete left[size];
    if (left.thumb || left.full) kept.photos[id] = left;
    else delete kept.photos[id];
  }
  if (plan.remove.length) await writeJson(PHOTOS_KEY, kept);
  // Thumbnails the archive does not have (photos changed since it was built), a few only: a larger gap waits for the next archive.
  if (list.thumbs && plan.thumbs.length <= MAX_SINGLE_THUMBS) await downloadPhotos(plan.thumbs, 'thumb', store, kept, still);
  if (plan.fulls.length) await downloadPhotos(plan.fulls, 'full', store, kept, async () => (await still()) && (await onWifi()));
}

let watching = false;
/**
 * Watches Benthic+, the network and the app's language once the account is known (App.svelte, after loadBenthicPlusAccount): brings
 * the list up to date, also when the phone moves to Wi-Fi, and deletes it when the account is no longer a subscriber.
 */
export function startOfflineSpecies() {
  if (watching) return;
  watching = true;
  $effect.root(() => {
    $effect(() => {
      const subscriber = benthicPlusSubscriber();
      const on = speciesPlus();
      connection.online;
      currentLanguage();
      if (!subscriber) forgetOfflineSpecies().catch((e) => console.error('Offline species', e));
      else if (on) syncOfflineSpecies();
    });
  });
  Network.addListener('networkStatusChange', () => {
    if (speciesPlus()) syncOfflineSpecies();
  }).catch(() => {});
}

/**
 * The phone's position when the app may already read it, else null: never asks for the permission (the species search does not
 * need it enough), and gives up after 3 s. A position up to 30 minutes old is good enough for a 5° cell.
 * @returns {Promise<{ latUdeg: number, lonUdeg: number }|null>}
 */
export async function knownPosition() {
  try {
    return await positionIfAllowed({ highAccuracy: false, timeoutMs: 3000, maximumAgeMs: 30 * 60 * 1000 });
  } catch {
    return null;
  }
}

/**
 * The add screen's search: the diver's own species first, then the catalogue (the server, or without a network the offline list).
 * `near` (the dive site's coordinates, else the phone's known position, in micro-degrees) ranks the species living there first, on
 * the server and in the offline list (lib/species-region.js). `offline` tells the screen to show its notice, `notice` which one
 * (lib/species.js `catalogueNotice`). `regional`: the catalogue species recorded in the site's sea or freshwater ecoregion (task
 * 2026-12-26-678: the results' headings, lib/species.js regionGroups), as the server says (`inRegion`), else as the offline list
 * knows them (no network, a server from before). The server's `range` of each result is kept for its « Répartition ».
 * @param {string} query @param {{ latUdeg: number, lonUdeg: number }|null} [near]
 * @returns {Promise<{ rows: import('./species.js').ResultRow[], offline: boolean, notice: 'offline'|'server'|null, regional: Set<string> }>}
 */
export async function searchSpecies(query, near = null) {
  const lang = currentLanguage();
  const own = searchOwn(speciesState.own, query, lang);
  const seen = seenCounts(speciesState.observations, new Set(logbook.dives.map((d) => diveKeyOf(d))));
  /** @type {CatalogueSpecies[]|null} */
  let catalogue = null;
  if (connection.online) {
    try {
      const token = await sessionToken();
      if (token) catalogue = (await api().speciesSearch(token, { q: query.trim(), lang: lang.split('-')[0], limit: 20, ...(searchPosition(near) ?? {}) })).results;
      syncOfflineSpecies();
    } catch {
      // UNREACHABLE, a server without the catalogue, a subscription the server no longer sees: the offline list answers.
    }
  }
  const online = connection.online;
  const notice = catalogueNotice({ online, answered: catalogue !== null });
  const offline = notice !== null;
  const list = await offlineSpecies();
  const here = nearOf(near, offlineSeas, offlineEcoregions);
  if (offline) catalogue = searchOffline(list, query, lang, 20, here);
  /** @type {Set<string>} */
  const regional = new Set();
  const byId = offlineById(list);
  for (const c of catalogue ?? []) {
    if (c.range) keepRange(c.id, near, lang, c.range, c.habitats);
    if (c.inRegion === true) regional.add(c.id);
    else if (c.inRegion === undefined && here) {
      const s = byId.get(c.id);
      if (s && nearness(s.ecoregions, here, s.seas) === 0) regional.add(c.id);
    }
  }
  return { rows: resultRows({ own, catalogue: catalogue ?? [], seen, offline }), offline, notice, regional };
}

/** @type {{ list: OfflineSpecies[], map: Map<string, OfflineSpecies> }|null} */
let byIdCache = null;
/** The offline list by species id, built once per list. @param {OfflineSpecies[]} list */
function offlineById(list) {
  if (byIdCache?.list !== list) byIdCache = { list, map: new Map(list.map((s) => [s.id, s])) };
  return byIdCache.map;
}

/** The server's ranges seen this session (search, lookup), by species, language and rounded position. @type {Map<string, { range: import('./species.js').ServerRange, habitats: string[] }>} */
const serverRanges = new Map();
/** @param {string} id @param {{ latUdeg: number, lonUdeg: number }|null} near @param {string} lang */
const rangeKey = (id, near, lang) => { const p = searchPosition(near); return `${id}|${lang.split('-')[0]}|${p ? `${p.lat},${p.lon}` : ''}`; };
/** @param {string} id @param {{ latUdeg: number, lonUdeg: number }|null} near @param {string} lang @param {import('./species.js').ServerRange} range @param {string[]} [habitats] */
function keepRange(id, near, lang, range, habitats = []) {
  if (serverRanges.size > 500) serverRanges.clear();
  serverRanges.set(rangeKey(id, near, lang), { range, habitats });
}

/**
 * « Répartition » of a species' page (task 2026-12-26-678; lib/species-region.js): the freshwater regions and seas the species was
 * recorded in, most records first, `near` (the dive site's position) marking the site's own. From the server (the search that found
 * it, else a lookup while there is a network), else from the offline list. Empty when neither knows the species (a species of the
 * diver's own; a rare one without a network).
 * @param {string} speciesId @param {{ latUdeg: number, lonUdeg: number }|null} near @param {string} lang
 * @returns {Promise<import('./species-region.js').RangeList[]>}
 */
export async function speciesRangeOf(speciesId, near, lang) {
  const list = await offlineSpecies();
  const s = offlineById(list).get(speciesId);
  const habitats = s?.habitats;
  const key = rangeKey(speciesId, near, lang);
  if (!serverRanges.has(key) && connection.online && !isOwnSpecies(speciesId)) {
    try {
      const token = await sessionToken();
      if (token) {
        const { species } = await api().speciesLookup(token, { ids: [speciesId], lang: lang.split('-')[0], ...(searchPosition(near) ?? {}) });
        const sp = species[0];
        if (sp?.range) keepRange(speciesId, near, lang, sp.range, sp.habitats);
      }
    } catch {
      // the network, a server from before: the offline list answers
    }
  }
  const kept = serverRanges.get(key);
  if (kept) return rangeFromServer(kept.range, habitats ?? kept.habitats);
  return s ? speciesRange(s, offlineSeas, offlineEcoregions, nearOf(near, offlineSeas, offlineEcoregions), lang) : [];
}

// ---- Photos ----

/**
 * Keeps a catalogue photo on the device (Cache Storage, under the species' id): the decision of 22 December 2026, the photo of every
 * species logged is downloaded as soon as the observation is made. Never fails.
 * @param {string} speciesId @param {import('./species.js').CataloguePhoto} photo
 */
export async function keepPhoto(speciesId, photo) {
  const store = await cacheStorage();
  if (!store) return;
  for (const [size, url] of /** @type {const} */ ([['thumb', photo.thumbUrl], ['full', photo.url]])) {
    const key = photoKey(speciesId, size);
    try {
      if (await store.match(key)) continue;
      const response = await fetch(url);
      if (response.ok) await store.put(key, response);
    } catch {
      // The network: next time the species is shown.
    }
  }
}

/** @type {Map<string, string>} */
const objectUrls = new Map();
/** The object address of a photo kept on the device, or ''. @param {string} key */
async function keptPhotoUrl(key) {
  const known = objectUrls.get(key);
  if (known) return known;
  try {
    const kept = await (await cacheStorage())?.match(key);
    if (!kept) return '';
    const url = URL.createObjectURL(await kept.blob());
    objectUrls.set(key, url);
    return url;
  } catch {
    return '';
  }
}
/**
 * The address a catalogue photo is shown at: the copy kept on the device, else the server's address (then kept for next time).
 * @param {string} speciesId @param {import('./species.js').CataloguePhoto|null} photo @param {'thumb'|'full'} size
 * @returns {Promise<string>}
 */
export async function cataloguePhotoSrc(speciesId, photo, size) {
  if (!photo) return '';
  const kept = await keptPhotoUrl(photoKey(speciesId, size));
  if (kept) return kept;
  if (connection.online) {
    keepPhoto(speciesId, photo);
    return size === 'thumb' ? photo.thumbUrl : photo.url;
  }
  // Without a network, a large photo not downloaded yet (they come on Wi-Fi): its thumbnail, else the drawing.
  return (size === 'full' && (await keptPhotoUrl(photoKey(speciesId, 'thumb')))) || '';
}

// ---- Descriptions (task 2026-12-23-661) ----

/** The language descriptions are asked in: the app's, without its region (fr-CA is fr). */
const descriptionLang = () => currentLanguage().split('-')[0];
const descriptionKey = (/** @type {string} */ speciesId, /** @type {string} */ lang) => `/bc-species/description/${encodeURIComponent(speciesId)}/${lang}`;
/** @type {Map<string, import('./species.js').KeptDescription>} */
const keptDescriptions = new Map();

/**
 * Keeps a species' description on the device (Cache Storage), null when the catalogue has no article for it: the species' page
 * and the observation then show it without a network. Never fails.
 * @param {string} speciesId @param {string} lang @param {import('./species.js').SpeciesDescription|null} description
 */
export async function keepDescription(speciesId, lang, description) {
  const kept = { lang, at: Date.now(), description };
  keptDescriptions.set(descriptionKey(speciesId, lang), kept);
  try {
    await (await cacheStorage())?.put(descriptionKey(speciesId, lang), new Response(JSON.stringify(kept), { headers: { 'Content-Type': 'application/json' } }));
  } catch {
    // Kept for this session only.
  }
}

/** @param {string} speciesId @param {string} lang @returns {Promise<import('./species.js').KeptDescription|null>} */
async function keptDescription(speciesId, lang) {
  const key = descriptionKey(speciesId, lang);
  const known = keptDescriptions.get(key);
  if (known) return known;
  try {
    const hit = await (await cacheStorage())?.match(key);
    if (!hit) return null;
    const kept = /** @type {import('./species.js').KeptDescription} */ (await hit.json());
    keptDescriptions.set(key, kept);
    return kept;
  } catch {
    return null;
  }
}

/** Asks the server for the descriptions of some species (100 at a time) and keeps them. Never fails. @param {string[]} ids @param {string} lang */
async function fetchDescriptions(ids, lang) {
  const token = await sessionToken();
  if (!token) return;
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    try {
      const { species } = await api().speciesLookup(token, { ids: part, lang });
      for (const sp of species) await keepDescription(sp.id, lang, sp.description ?? null);
    } catch {
      return;   // the network, an older server: next time
    }
  }
}

/**
 * A species' description in the app's language (else English): the one kept on the device, asked again from the server at most
 * once a week while there is a network. null: no article (or none known yet without a network); the screens then show no tab
 * and no section. An own species has none.
 * @param {string} speciesId
 * @returns {Promise<import('./species.js').SpeciesDescription|null>}
 */
export async function speciesDescription(speciesId) {
  if (!speciesId || isOwnSpecies(speciesId)) return null;
  const lang = descriptionLang();
  const kept = await keptDescription(speciesId, lang);
  if (!descriptionFresh(kept, lang, Date.now()) && connection.online) {
    await fetchDescriptions([speciesId], lang);
    return (await keptDescription(speciesId, lang))?.description ?? null;
  }
  return kept?.description ?? null;
}

/**
 * The whole Wikipedia article of a species (task 2026-12-30-692), from the Benthic server: null when there is none, or no session.
 * Never kept: the species' page holds it in memory while it is open. Throws when the server cannot give it (the network, a
 * Wikipedia that does not answer the server): the page then offers « Réessayer ».
 * @param {string} speciesId
 * @returns {Promise<import('./species-article.js').SpeciesArticle|null>}
 */
export async function speciesArticle(speciesId) {
  if (!speciesId || isOwnSpecies(speciesId)) return null;
  const token = await sessionToken();
  if (!token) return null;
  return (await api().speciesArticle(token, { id: speciesId, lang: descriptionLang() })).article;
}

let refreshedIn = '';
/**
 * Once per session and language, while there is a network: the descriptions of the logbook's catalogue species that the device
 * does not have, or has for more than a week, so that they are there without a network. Never fails.
 */
export async function refreshDescriptions() {
  const lang = descriptionLang();
  if (refreshedIn === lang || !connection.online || !speciesPlus()) return;
  refreshedIn = lang;
  const ids = [...new Set(speciesState.observations.map((o) => o.speciesId).filter((id) => !isOwnSpecies(id)))];
  const now = Date.now();
  const stale = [];
  for (const id of ids) if (!descriptionFresh(await keptDescription(id, lang), lang, now)) stale.push(id);
  if (stale.length) await fetchDescriptions(stale, lang);
}

/**
 * The thumbnail of one of the diver's own photos (a photo of a dive, lib/dive-media.svelte.js).
 * @param {OwnPhoto} photo @returns {Promise<string>}
 */
export async function ownPhotoSrc(photo) {
  try {
    const item = (await loadDiveMedia(photo.diveId)).find((i) => i.hash === photo.hash);
    return item?.thumbSrc ?? '';
  } catch {
    return '';
  }
}

// ---- The logbook filtered by a species (« Voir les N plongées dans le carnet ») ----

/** The species the logbook shows the dives of, or none. */
export const speciesFilter = $state({
  /** @type {string|null} */
  speciesId: null,
  name: '',
  /** @type {string[]} the Benthic ids of its dives */
  diveIds: [],
});

/** @param {SpeciesSummary} s */
export function filterLogbookBySpecies(s) {
  speciesFilter.speciesId = s.speciesId;
  speciesFilter.name = s.name;
  speciesFilter.diveIds = s.dives.map((d) => d.diveId);
}

export function clearSpeciesFilter() {
  speciesFilter.speciesId = null;
  speciesFilter.name = '';
  speciesFilter.diveIds = [];
}

/** The logbook's dives that pass the species filter (all of them without one). @template {any} D @param {D[]} dives */
export function bySpeciesFilter(dives) {
  if (!speciesFilter.speciesId) return dives;
  const ids = new Set(speciesFilter.diveIds);
  return dives.filter((d) => ids.has(diveKeyOf(/** @type {any} */ (d))));
}

/** The line under « Espèces observées » in the profile: « 86 espèces · dernière : Truite brune », or « Aucune espèce ». */
export function speciesProfileLine() {
  const { count, last } = profileLine(summaries());
  return count ? t('species.line', { n: count, name: last }) : t('species.none');
}
