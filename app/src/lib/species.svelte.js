// @ts-check
// « Faune et flore » on screen (task 2026-12-22-653, Benthic+): the observations and the diver's own species read from the device's
// store (lib/species-store.js) into one reactive object, the catalogue's search (the server when there is a network, else the
// offline list shipped with the app), the catalogue photos and descriptions kept on the device, and the logbook filtered by a species.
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
import { serverUrl } from './server-url.js';
import { serverTransport } from './server-transport.js';
import { createSpeciesStore } from './species-store.js';
import { loadDiveMedia } from './dive-media.svelte.js';
import { diveKeyOf } from './inventory.js';
import { descriptionFresh, isOwnSpecies, profileLine, resultRows, searchOffline, searchOwn, seenCounts, speciesSummaries } from './species.js';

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
const OFFLINE_CACHE = 'bc-species';
const OFFLINE_KEY = '/bc-species/offline-list.json';
const OFFLINE_REFRESHED = 'bc.speciesOfflineAt';
/** A newer list from the server at most once a week. */
const OFFLINE_REFRESH_MS = 7 * 24 * 3600 * 1000;

/** The Cache Storage of the WebView, when it has one. */
const cacheStorage = () => (typeof caches !== 'undefined' ? caches.open(OFFLINE_CACHE).catch(() => null) : Promise.resolve(null));

/** The offline list: the copy the server last gave, else the one shipped with the app. @returns {Promise<OfflineSpecies[]>} */
export async function offlineSpecies() {
  if (offlineList) return offlineList;
  try {
    const kept = await (await cacheStorage())?.match(OFFLINE_KEY);
    if (kept) offlineList = /** @type {OfflineSpecies[]} */ ((await kept.json()).species);
  } catch {
    // Read the shipped copy.
  }
  if (!offlineList) offlineList = /** @type {OfflineSpecies[]} */ (/** @type {any} */ (await import('../assets/species-offline.json')).default.species);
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

/** Takes the server's newer offline list, now and then, while there is a network. Never fails. */
async function refreshOfflineList() {
  const at = Number(deviceStore.getItem(OFFLINE_REFRESHED) ?? 0);
  if (Date.now() - at < OFFLINE_REFRESH_MS) return;
  try {
    const token = await sessionToken();
    if (!token) return;
    const list = await api().speciesOfflineList(token);
    if (!list.species.length) return;
    await (await cacheStorage())?.put(OFFLINE_KEY, new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }));
    offlineList = list.species;
    deviceStore.setItem(OFFLINE_REFRESHED, String(Date.now()));
  } catch {
    // Next time.
  }
}

/**
 * The add screen's search: the diver's own species first, then the catalogue (the server, or without a network the offline list).
 * `offline` tells the screen to show its notice.
 * @param {string} query
 * @returns {Promise<{ rows: import('./species.js').ResultRow[], offline: boolean }>}
 */
export async function searchSpecies(query) {
  const lang = currentLanguage();
  const own = searchOwn(speciesState.own, query, lang);
  const seen = seenCounts(speciesState.observations, new Set(logbook.dives.map((d) => diveKeyOf(d))));
  /** @type {CatalogueSpecies[]|null} */
  let catalogue = null;
  if (connection.online) {
    try {
      const token = await sessionToken();
      if (token) catalogue = (await api().speciesSearch(token, { q: query.trim(), lang: lang.split('-')[0], limit: 20 })).results;
      refreshOfflineList();
    } catch {
      // UNREACHABLE, a server without the catalogue, a subscription the server no longer sees: the offline list answers.
    }
  }
  const offline = catalogue === null;
  if (offline) catalogue = searchOffline(await offlineSpecies(), query, lang);
  return { rows: resultRows({ own, catalogue: catalogue ?? [], seen, offline }), offline };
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
    const key = `/bc-species/photo/${encodeURIComponent(speciesId)}/${size}`;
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
/**
 * The address a catalogue photo is shown at: the copy kept on the device, else the server's address (then kept for next time).
 * @param {string} speciesId @param {import('./species.js').CataloguePhoto|null} photo @param {'thumb'|'full'} size
 * @returns {Promise<string>}
 */
export async function cataloguePhotoSrc(speciesId, photo, size) {
  if (!photo) return '';
  const key = `/bc-species/photo/${encodeURIComponent(speciesId)}/${size}`;
  const known = objectUrls.get(key);
  if (known) return known;
  try {
    const kept = await (await cacheStorage())?.match(key);
    if (kept) {
      const url = URL.createObjectURL(await kept.blob());
      objectUrls.set(key, url);
      return url;
    }
  } catch {
    // The server's address.
  }
  if (connection.online) keepPhoto(speciesId, photo);
  return size === 'thumb' ? photo.thumbUrl : photo.url;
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
