// @ts-check
// « Faune et flore » (task 2026-12-22-653, Benthic+): the species a diver saw on a dive, the diver's own species, the search in
// the catalogue's offline list, and what the screens show from them (the profile's « Espèces observées », a species' page, a
// trip's species). Pure: the files, the dives, the clock and the texts are given by the caller, so the tests read every rule.
//
// Files of the `benthic` branch (docs/account-sync.md, « Species »), one file per observation so that two devices adding species
// to the same dive merge cleanly:
//   observations/<id>.json  { format: 1, id, diveId, speciesId, name, nameSource?, scientificName, family, habitats, drawing?, photo,
//                             ownPhoto?, notes?, createdAt, updatedAt }
//   species/<id>.json       { format: 1, id, name, scientificName?, notes?, photo?, catalogueId?, drawing?, createdAt, updatedAt }
// `diveId` is the dive's Benthic id. `speciesId` is the catalogue id (`worms:<AphiaID>` or `gbif:<taxonKey>`, kept so that names can
// be refreshed and translated) or `own:<id>` for a species the diver added. The names, family, habitats, drawing and catalogue photo
// are a copy taken when the species was added, so that the screens work without a network. `drawing` (task 2026-12-24-665) is the
// key of the drawing shown when there is no photo (lib/species-drawings.js), chosen by the catalogue; an own species has one when
// the diver chose it (« Dessin générique », task 2026-12-24-673) or when it is linked to a catalogue species. `ownPhoto` (`{ hash, diveId }`) is one of the
// dive's photos (lib/dive-media.js), chosen for this observation only. `nameSource` (task 2026-12-24-668) is `genus` or `family`
// when `name` is the common name of the species' genus or family (it had none of its own in the language it was added in): the
// screens tag it (« Sébaste `genre` »), never show it as the species' own name; absent for the species' own name.

import { normalise } from './site-search.js';
import { drawingKey } from './species-drawings.js';
import { nearness } from './species-region.js';

export const OBSERVATIONS_FOLDER = 'observations/';
export const OWN_SPECIES_FOLDER = 'species/';
/** The prefix of the id of a species the diver added. */
export const OWN_PREFIX = 'own:';

/** @param {string} id */
export const observationPath = (id) => `${OBSERVATIONS_FOLDER}${id}.json`;
/** @param {string} id */
export const ownSpeciesPath = (id) => `${OWN_SPECIES_FOLDER}${id}.json`;
/** @param {string} speciesId */
export const isOwnSpecies = (speciesId) => typeof speciesId === 'string' && speciesId.startsWith(OWN_PREFIX);

/** The habitats in the order they are named. */
export const HABITATS = /** @type {const} */ (['freshwater', 'brackish', 'marine']);

/**
 * A catalogue photo, as the server gives it (benthic-server docs/species-catalogue.md).
 * @typedef {{ url: string, thumbUrl: string, author: string, license: string, licenseUrl?: string|null, source: string, sourceUrl?: string|null }} CataloguePhoto
 */
/**
 * Where a shown name comes from when it is not the species' own (task 2026-12-24-668): its genus's or its family's common name.
 * @typedef {'genus'|'family'} NameSource
 */
/**
 * A species of the catalogue, with its common name in the app's language (`nameSource`: that name is its genus's or family's).
 * @typedef {{ id: string, name: string, nameSource?: NameSource, scientificName: string, family: string, habitats: string[], drawing?: string|null, photo: CataloguePhoto|null, alias?: string, description?: SpeciesDescription|null, range?: ServerRange, inRegion?: boolean }} CatalogueSpecies
 * @typedef {{ ecoregions: { name: string, here: boolean }[], seas: { name: string, here: boolean }[] }} ServerRange the server's « Répartition » of a species, most records first (task 2026-12-26-678)
 */
/**
 * One species of the offline list (names in the app's language and English, since 25 December 2026; `groupNames`: per language with
 * no name of the species, its genus's or family's; `photo`: the catalogue's, kept on the device by lib/species.svelte.js; `ecoregions`:
 * the freshwater ecoregions it was recorded in, `seas`: the seas it was recorded in, both coded: lib/species-region.js).
 * @typedef {{ id: string, scientificName: string, names: Record<string, string>, groupNames?: Record<string, { rank: string, name: string }>, family?: string, habitats?: string[], drawing?: string, photo?: CataloguePhoto|null, ecoregions?: string, seas?: string }} OfflineSpecies
 */
/**
 * A species' description (task 2026-12-23-661): the lead of its Wikipedia article in `lang` (the app's language, else English),
 * plain text with one paragraph per line, shown as is under its attribution. Never written to the files: the device keeps it
 * (lib/species.svelte.js), and the server gives it with the species (search, lookup).
 * @typedef {{ lang: string, title: string, text: string, url: string, license: string, translatedFrom?: string }} SpeciesDescription
 * `translatedFrom` (task 2026-12-30-692): the language the server machine-translated the text from (« Traduit automatiquement de
 * l’anglais »); absent for Wikipedia's own text.
 */
/** @typedef {{ hash: string, diveId: string }} OwnPhoto */
/**
 * @typedef {Object} Observation
 * @property {1} format
 * @property {string} id
 * @property {string} diveId
 * @property {string} speciesId
 * @property {string} name
 * @property {NameSource} [nameSource] `name` is the genus's or family's
 * @property {string} [scientificName]
 * @property {string} [family]
 * @property {string[]} [habitats]
 * @property {string} [drawing] the catalogue's drawing key
 * @property {CataloguePhoto|null} [photo]
 * @property {OwnPhoto} [ownPhoto]
 * @property {string} [notes]
 * @property {string} createdAt
 * @property {string} updatedAt
 */
/**
 * @typedef {Object} OwnSpecies
 * @property {1} format
 * @property {string} id
 * @property {string} name
 * @property {string} [scientificName]
 * @property {string} [notes]
 * @property {OwnPhoto} [photo]
 * @property {string} [catalogueId] the catalogue species it was linked to later
 * @property {string} [drawing] the drawing the diver chose for it (task 2026-12-24-673), or the linked species' drawing
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/** @param {unknown} v */
const text = (v) => (typeof v === 'string' ? v.trim() : '');

/** A dive file read from the store: kept when it has what the screens need. @param {any} f @returns {f is Observation} */
export const isObservation = (f) => !!f && typeof f.id === 'string' && typeof f.diveId === 'string' && f.diveId !== '' && typeof f.speciesId === 'string' && typeof f.name === 'string';
/** @param {any} f @returns {f is OwnSpecies} */
export const isOwnSpeciesFile = (f) => !!f && typeof f.id === 'string' && typeof f.name === 'string' && f.name.trim() !== '';

/** A name source the screens know, else none (the species' own name). @param {unknown} v @returns {NameSource|undefined} */
export const nameSourceOf = (v) => (v === 'genus' || v === 'family' ? v : undefined);

/**
 * The common name of an offline species in the app's language, as the server chooses it (benthic-server docs/species-catalogue.md,
 * « Which name »): its own (fr-CA reads fr), then its genus's or family's in that language (`nameSource`), then its English name,
 * else the scientific name.
 * @param {OfflineSpecies} s @param {string} lang
 * @returns {{ name: string, nameSource?: NameSource }}
 */
export function offlineNameOf(s, lang) {
  const names = s.names ?? {};
  const base = lang.split('-')[0];
  const own = text(names[lang]) || text(names[base]);
  if (own) return { name: own };
  const group = s.groupNames?.[lang] ?? s.groupNames?.[base];
  const source = nameSourceOf(group?.rank);
  if (source && text(group?.name)) return { name: text(group?.name), nameSource: source };
  return { name: text(names.en) || s.scientificName };
}

/** The name alone of offlineNameOf. @param {OfflineSpecies} s @param {string} lang */
export const offlineName = (s, lang) => offlineNameOf(s, lang).name;

/**
 * How well a name answers the search: 0 it starts with the text (or one of its words does), 1 it contains it, -1 no.
 * @param {string} name already normalised @param {string} q already normalised
 */
function rank(name, q) {
  if (!name || !q) return -1;
  if (name.startsWith(q) || name.includes(` ${q}`) || name.includes(`-${q}`)) return 0;
  return name.includes(q) ? 1 : -1;
}

/**
 * The offline list searched as the server searches the catalogue: a name that starts with the text first, then one that contains
 * it; within each, with `near` (the dive site's sea and freshwater ecoregion, lib/species-region.js), the species recorded there
 * first, then in the seas next to it or the ecoregions that touch it, then the others; ties keep the list's order (the most observed first). Common names in every language and the
 * scientific name are read; when the match is a name other than the one shown, it is given as `alias` (« aussi appelée … »).
 * @param {OfflineSpecies[]} list @param {string} query @param {string} lang @param {number} [limit]
 * @param {import('./species-region.js').Near|null} [near]
 * @returns {CatalogueSpecies[]}
 */
export function searchOffline(list, query, lang, limit = 20, near = null) {
  const q = normalise(query.trim());
  if (!q) return [];
  /** @type {{ s: CatalogueSpecies, r: number, n: number, i: number }[]} */
  const hits = [];
  list.forEach((s, i) => {
    const { name: shown, nameSource } = offlineNameOf(s, lang);
    let best = rank(normalise(shown), q);
    let alias = '';
    const sci = rank(normalise(s.scientificName), q);
    if (sci >= 0 && (best < 0 || sci < best)) best = sci;
    for (const name of Object.values(s.names ?? {})) {
      const r = rank(normalise(name), q);
      if (r >= 0 && (best < 0 || r < best)) {
        best = r;
        alias = name === shown ? '' : name;
      }
    }
    if (best < 0) return;
    hits.push({ s: { id: s.id, name: shown, ...(nameSource ? { nameSource } : {}), scientificName: s.scientificName, family: s.family ?? '', habitats: s.habitats ?? [], drawing: drawingKey(s.drawing), photo: s.photo ?? null, ...(alias ? { alias: alias.toLocaleLowerCase(lang) } : {}) }, r: best, n: nearness(s.ecoregions, near, s.seas), i });
  });
  return hits
    .sort((a, b) => a.r - b.r || a.n - b.n || a.i - b.i)
    .slice(0, limit)
    .map((h) => h.s);
}

/**
 * Why the add screen searches the offline list (25 December 2026): `offline` without a connection (« Sans réseau… », wifi-off),
 * `server` connected but the catalogue's search failed (the server unreachable, no catalogue, a subscription it does not see:
 * « Le serveur de Benthic ne répond pas… », cloud-off), else null (the server answered).
 * @param {{ online: boolean, answered: boolean }} s
 * @returns {'offline'|'server'|null}
 */
export function catalogueNotice({ online, answered }) {
  if (!online) return 'offline';
  return answered ? null : 'server';
}

/**
 * The diver's own species that answer the search (by name or scientific name), in name order.
 * @param {OwnSpecies[]} own @param {string} query @param {string} lang
 */
export function searchOwn(own, query, lang) {
  const q = normalise(query.trim());
  if (!q) return [];
  const collator = new Intl.Collator(lang, { sensitivity: 'base' });
  return own.filter((s) => rank(normalise(s.name), q) >= 0 || rank(normalise(s.scientificName ?? ''), q) >= 0).sort((a, b) => collator.compare(a.name, b.name));
}

/**
 * The number of dives each species was logged on (a species seen twice on one dive counts once), only dives still in the logbook
 * when `diveIds` is given.
 * @param {Observation[]} observations @param {Set<string>} [diveIds]
 * @returns {Map<string, number>}
 */
export function seenCounts(observations, diveIds) {
  /** @type {Map<string, Set<string>>} */
  const by = new Map();
  for (const o of observations) {
    if (diveIds && !diveIds.has(o.diveId)) continue;
    const set = by.get(o.speciesId) ?? new Set();
    set.add(o.diveId);
    by.set(o.speciesId, set);
  }
  return new Map([...by].map(([k, v]) => [k, v.size]));
}

/**
 * One row of the add screen's results.
 * @typedef {{ key: string, own: OwnSpecies|null, species: CatalogueSpecies|null, seen: number, offline: boolean }} ResultRow
 */

/**
 * The add screen's results: the diver's own species first, then the catalogue's (one already linked to an own species is not
 * repeated), each with « déjà vue N fois ».
 * @param {{ own: OwnSpecies[], catalogue: CatalogueSpecies[], seen: Map<string, number>, offline: boolean }} o
 * @returns {ResultRow[]}
 */
export function resultRows({ own, catalogue, seen, offline }) {
  const linked = new Set(own.map((s) => s.catalogueId).filter(Boolean));
  return [
    ...own.map((s) => ({ key: OWN_PREFIX + s.id, own: s, species: null, seen: seen.get(OWN_PREFIX + s.id) ?? 0, offline })),
    ...catalogue.filter((s) => !linked.has(s.id)).map((s) => ({ key: s.id, own: null, species: s, seen: seen.get(s.id) ?? 0, offline })),
  ];
}

/**
 * The catalogue's results grouped by the dive's region (task 2026-12-26-678): the results whose own name, scientific name or other
 * name is the text typed stay on top with no heading (`exact`; a common name several results share is generic and does not count); the others go under « Signalées dans cette région » (`region`: the
 * species recorded in the site's sea or freshwater ecoregion) then « Ailleurs » (`elsewhere`), each in the order given (the server's
 * or the offline search's: the neighbours first, then the most observed). Null when no result is in the region: no heading then.
 * @param {ResultRow[]} rows the catalogue's rows, in order @param {string} query
 * @param {(row: ResultRow) => boolean} inRegion
 * @returns {{ exact: ResultRow[], region: ResultRow[], elsewhere: ResultRow[] }|null}
 */
export function regionGroups(rows, query, inRegion) {
  const q = normalise(query.trim());
  /** @type {{ exact: ResultRow[], region: ResultRow[], elsewhere: ResultRow[] }} */
  const out = { exact: [], region: [], elsewhere: [] };
  // A common name several results share (« Écrevisse » for three crayfish) is a generic name, not one species' own: it does not
  // make an exact match either (Christian, 26 December 2026). A scientific name is always one species'.
  /** @type {Map<string, number>} */
  const shared = new Map();
  for (const r of rows) {
    const n = r.species && !r.species.nameSource && r.species.name ? normalise(r.species.name) : '';
    if (n) shared.set(n, (shared.get(n) ?? 0) + 1);
  }
  for (const r of rows) {
    const s = r.species;
    // A genus's or family's name (« Sébaste `genre` ») is not the species' own: it does not make an exact match (*-faune-ajouter-genre).
    const common = s && !s.nameSource && s.name && (shared.get(normalise(s.name)) ?? 0) < 2 ? s.name : '';
    const names = [common, s?.scientificName, s?.alias].filter(Boolean).map((n) => normalise(/** @type {string} */ (n)));
    if (q && names.includes(q)) out.exact.push(r);
    else (inRegion(r) ? out.region : out.elsewhere).push(r);
  }
  return out.region.length ? out : null;
}

/**
 * A new observation of a catalogue species or of an own species. `ownPhoto`: one of the dive's photos, chosen on the species' page
 * before adding (task 2026-12-24-673); an own species' observation takes the species' photo otherwise.
 * @param {{ id: string, diveId: string, now: string, species?: CatalogueSpecies|null, own?: OwnSpecies|null, notes?: string, ownPhoto?: OwnPhoto|null }} o
 * @returns {Observation}
 */
export function newObservation({ id, diveId, now, species = null, own = null, notes = '', ownPhoto = null }) {
  const n = text(notes);
  if (own) {
    return {
      format: 1, id, diveId, speciesId: OWN_PREFIX + own.id, name: own.name, ...(own.scientificName ? { scientificName: own.scientificName } : {}),
      ...(drawingKey(own.drawing) ? { drawing: own.drawing } : {}), ...(ownPhoto || own.photo ? { ownPhoto: ownPhoto ?? own.photo } : {}), ...(n ? { notes: n } : {}), createdAt: now, updatedAt: now,
    };
  }
  if (!species) throw new Error('NO_SPECIES');
  return {
    format: 1, id, diveId, speciesId: species.id, name: species.name, ...(nameSourceOf(species.nameSource) ? { nameSource: species.nameSource } : {}),
    scientificName: species.scientificName,
    ...(species.family ? { family: species.family } : {}), habitats: [...(species.habitats ?? [])],
    ...(drawingKey(species.drawing) ? { drawing: /** @type {string} */ (species.drawing) } : {}), photo: species.photo ?? null,
    ...(ownPhoto ? { ownPhoto } : {}), ...(n ? { notes: n } : {}), createdAt: now, updatedAt: now,
  };
}

/**
 * An observation with its notes and photo changed. `ownPhoto: null` goes back to the catalogue's photo.
 * @param {Observation} o @param {{ notes?: string, ownPhoto?: OwnPhoto|null }} changes @param {string} now
 * @returns {Observation}
 */
export function changeObservation(o, changes, now) {
  /** @type {any} */
  const out = { ...o, updatedAt: now };
  if ('notes' in changes) {
    const n = text(changes.notes);
    if (n) out.notes = n;
    else delete out.notes;
  }
  if ('ownPhoto' in changes) {
    if (changes.ownPhoto) out.ownPhoto = changes.ownPhoto;
    else delete out.ownPhoto;
  }
  return out;
}

/**
 * A species the diver adds (« Nouvelle espèce »). `drawing`: the generic drawing the diver chose (task 2026-12-24-673), shown wherever
 * the species shows until a photo exists.
 * @param {{ id: string, now: string, name: string, scientificName?: string, notes?: string, photo?: OwnPhoto|null, drawing?: string|null, linked?: { id: string, drawing?: string|null }|null }} o
 * @returns {OwnSpecies}
 */
export function newOwnSpecies({ id, now, name, scientificName = '', notes = '', photo = null, drawing: chosen = null, linked = null }) {
  const n = text(name);
  if (!n) throw new Error('NAME_REQUIRED');
  const sci = text(scientificName);
  const note = text(notes);
  // The diver's choice first; else, linked to a catalogue species, its drawing is taken now, once (task 2026-12-24-665); else the leaf.
  const drawing = drawingKey(chosen) ?? (linked ? drawingKey(linked.drawing) : null);
  return {
    format: 1, id, name: n, ...(sci ? { scientificName: sci } : {}), ...(note ? { notes: note } : {}), ...(photo ? { photo } : {}),
    ...(linked?.id ? { catalogueId: linked.id } : {}), ...(drawing ? { drawing } : {}), createdAt: now, updatedAt: now,
  };
}

/**
 * What the screens know of a dive.
 * @typedef {{ benthicId: string, id?: number, number?: number, site?: string, date: string }} DiveRef
 */
/**
 * One dive of a species' page.
 * @typedef {{ diveId: string, dive: DiveRef, observation: Observation }} SpeciesDive
 */
/**
 * One species of « Espèces observées », gathered from its observations.
 * @typedef {Object} SpeciesSummary
 * @property {string} speciesId
 * @property {string} name
 * @property {NameSource} [nameSource] `name` is the genus's or family's (never for an own species)
 * @property {string} scientificName
 * @property {string} family
 * @property {string[]} habitats
 * @property {CataloguePhoto|null} photo the catalogue's
 * @property {string|null} drawing the drawing shown when there is no photo (lib/species-drawings.js), null: the leaf
 * @property {boolean} own added by the diver
 * @property {SpeciesDive[]} dives newest first, one per dive
 * @property {number} count dives
 * @property {string} first date of the first dive
 * @property {string} last date of the last dive
 * @property {OwnPhoto[]} ownPhotos the diver's photos of it, newest first
 */

/**
 * The species of the logbook, from the observations of the dives still in it. The names are those of the newest observation
 * (a later one may have been refreshed); an own species takes its name from its file.
 * @param {Observation[]} observations @param {DiveRef[]} dives @param {OwnSpecies[]} [own]
 * @returns {SpeciesSummary[]}
 */
export function speciesSummaries(observations, dives, own = []) {
  const byDive = new Map(dives.filter((d) => typeof d.benthicId === 'string' && d.benthicId).map((d) => [d.benthicId, d]));
  const ownById = new Map(own.map((s) => [OWN_PREFIX + s.id, s]));
  /** @type {Map<string, Observation[]>} */
  const groups = new Map();
  for (const o of observations) {
    if (!byDive.has(o.diveId)) continue;
    const list = groups.get(o.speciesId) ?? [];
    list.push(o);
    groups.set(o.speciesId, list);
  }
  /** @type {SpeciesSummary[]} */
  const out = [];
  for (const [speciesId, list] of groups) {
    /** @type {Map<string, SpeciesDive>} */
    const perDive = new Map();
    for (const o of list) {
      const dive = /** @type {DiveRef} */ (byDive.get(o.diveId));
      const kept = perDive.get(o.diveId);
      if (!kept || o.updatedAt > kept.observation.updatedAt) perDive.set(o.diveId, { diveId: o.diveId, dive, observation: o });
    }
    const diveList = [...perDive.values()].sort((a, b) => b.dive.date.localeCompare(a.dive.date));
    const newest = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    const ownFile = ownById.get(speciesId);
    out.push({
      speciesId,
      name: ownFile?.name ?? newest.name,
      ...(!ownFile && nameSourceOf(newest.nameSource) ? { nameSource: newest.nameSource } : {}),
      scientificName: (ownFile ? ownFile.scientificName : newest.scientificName) ?? '',
      family: newest.family ?? '',
      habitats: newest.habitats ?? [],
      photo: list.find((o) => o.photo)?.photo ?? null,
      drawing: drawingKey(ownFile ? ownFile.drawing : [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).find((o) => drawingKey(o.drawing))?.drawing),
      own: isOwnSpecies(speciesId),
      dives: diveList,
      count: diveList.length,
      first: diveList[diveList.length - 1].dive.date,
      last: diveList[0].dive.date,
      ownPhotos: diveList.map((d) => d.observation.ownPhoto).filter((p) => !!p).map((p) => /** @type {OwnPhoto} */ (p)),
    });
  }
  return out;
}

/** @typedef {'most'|'az'|'recent'} SpeciesSort */
export const SPECIES_SORTS = /** @type {SpeciesSort[]} */ (['most', 'az', 'recent']);

/**
 * « Les plus vues » (most dives, then the most recent), « De A à Z », « Récentes » (last seen first).
 * @param {SpeciesSummary[]} list @param {SpeciesSort} sort @param {string} lang
 */
export function sortSpecies(list, sort, lang) {
  const collator = new Intl.Collator(lang, { sensitivity: 'base' });
  const byName = (/** @type {SpeciesSummary} */ a, /** @type {SpeciesSummary} */ b) => collator.compare(a.name, b.name);
  const copy = [...list];
  if (sort === 'az') return copy.sort(byName);
  if (sort === 'recent') return copy.sort((a, b) => b.last.localeCompare(a.last) || byName(a, b));
  return copy.sort((a, b) => b.count - a.count || b.last.localeCompare(a.last) || byName(a, b));
}

/** The species whose name or scientific name holds the text. @param {SpeciesSummary[]} list @param {string} query */
export function filterSpecies(list, query) {
  const q = normalise(query.trim());
  if (!q) return list;
  return list.filter((s) => normalise(s.name).includes(q) || normalise(s.scientificName).includes(q));
}

/**
 * The profile's line: the number of species and the one seen last (on the newest dive; on one dive, the observation added last).
 * @param {SpeciesSummary[]} list
 * @returns {{ count: number, last: string }}
 */
export function profileLine(list) {
  let best = /** @type {{ date: string, added: string, name: string }|null} */ (null);
  for (const s of list) {
    const d = s.dives[0];
    if (!d) continue;
    const c = { date: d.dive.date, added: d.observation.createdAt, name: s.name };
    if (!best || c.date > best.date || (c.date === best.date && c.added > best.added)) best = c;
  }
  return { count: list.length, last: best?.name ?? '' };
}

/**
 * The species of a trip's dives, each once, with the number of the trip's dives it was seen on; most seen first.
 * @param {SpeciesSummary[]} list @param {string[]} tripDiveIds @param {string} lang
 * @returns {{ summary: SpeciesSummary, count: number }[]}
 */
export function tripSpecies(list, tripDiveIds, lang) {
  const ids = new Set(tripDiveIds);
  const collator = new Intl.Collator(lang, { sensitivity: 'base' });
  return list
    .map((summary) => ({ summary, count: summary.dives.filter((d) => ids.has(d.diveId)).length }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count || collator.compare(a.summary.name, b.summary.name));
}

/** The observations of one dive, in the order they were added. @param {Observation[]} observations @param {string} diveId */
export function diveObservations(observations, diveId) {
  return observations.filter((o) => o.diveId === diveId).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

/**
 * The habitats as a phrase, « Eau douce et eau salée », from the words given by `word` (fresh, brackish, salt water).
 * @param {string[]} habitats @param {(h: string) => string} word @param {string} lang
 */
export function habitatsText(habitats, word, lang) {
  const words = HABITATS.filter((h) => habitats.includes(h)).map(word);
  if (!words.length) return '';
  const phrase = new Intl.ListFormat(lang, { type: 'conjunction' }).format(words);
  return phrase.charAt(0).toLocaleUpperCase(lang) + phrase.slice(1);
}

/** The source of a species' names, from its id: WoRMS or GBIF (an own species has none). @param {string} speciesId */
export function namesProvider(speciesId) {
  if (speciesId.startsWith('worms:')) return 'WoRMS';
  if (speciesId.startsWith('gbif:')) return 'GBIF';
  return '';
}

/** The source of a photo as it is named in a credit line. @param {string} source */
export function photoSourceName(source) {
  const s = (source ?? '').toLowerCase();
  if (s.includes('commons') || s.includes('wikimedia')) return 'Wikimedia Commons';
  if (s.includes('inaturalist')) return 'iNaturalist';
  return source ?? '';
}

/**
 * The credit of a catalogue photo alone, without the source of the name (the photo full screen, task 2026-12-30-695):
 * « Photo : J. Dupont, CC BY 4.0, Wikimedia Commons ».
 * @param {CataloguePhoto} photo @param {(v: string) => string} label
 */
export function photoCredit(photo, label) {
  return label([photo.author, photo.license, photoSourceName(photo.source)].filter(Boolean).join(', '));
}

/** @typedef {{ kind: 'species' }|{ kind: 'own', photo: OwnPhoto }} SeriesPicture */

/**
 * The pictures a species' page shows full screen (task 2026-12-30-695), in order: the catalogue's photo first when the species
 * has one, then the diver's photos in the order of « Vos photos » (each once).
 * @param {SpeciesSummary} s @returns {SeriesPicture[]}
 */
export function speciesPhotoSeries(s) {
  /** @type {SeriesPicture[]} */
  const out = s.photo ? [{ kind: 'species' }] : [];
  const seen = new Set();
  for (const photo of s.ownPhotos) {
    if (seen.has(photo.hash)) continue;
    seen.add(photo.hash);
    out.push({ kind: 'own', photo });
  }
  return out;
}

/**
 * Where the series opens: on the diver's photo `hash` (a « Vos photos » thumbnail), else on its first picture (the species'
 * photo at the top of the page).
 * @param {SeriesPicture[]} series @param {string|null} [hash]
 */
export function seriesStart(series, hash = null) {
  if (!hash) return 0;
  return Math.max(0, series.findIndex((p) => p.kind === 'own' && p.photo.hash === hash));
}

/**
 * The credit under a catalogue photo: « Photo : J. Dupont, CC BY 4.0, Wikimedia Commons · Nom : WoRMS ». `labels` gives the
 * two words in the app's language.
 * @param {CataloguePhoto|null} photo @param {string} speciesId @param {{ photo: (v: string) => string, name: (v: string) => string }} labels
 */
export function creditLine(photo, speciesId, labels) {
  const parts = [];
  if (photo) parts.push(photoCredit(photo, labels.photo));
  const names = namesProvider(speciesId);
  if (names) parts.push(labels.name(names));
  return parts.join(' · ');
}

/**
 * The years and months a species' page shows: the first year, and the last month and year (« déc. 2026 »).
 * @param {SpeciesSummary} s @param {string} locale
 */
export function firstAndLast(s, locale) {
  const last = new Date(`${s.last.slice(0, 10)}T12:00:00Z`);
  return {
    first: s.first.slice(0, 4),
    last: new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(last),
  };
}

/** A species id in an address (`/profile/species/worms-127186`): the first « : » becomes « - ». @param {string} speciesId */
export const speciesParam = (speciesId) => speciesId.replace(':', '-');
/** The species id of an address' parameter. @param {string} param */
export const speciesIdOfParam = (param) => decodeURIComponent(param).replace('-', ':');

// ---- Descriptions (task 2026-12-23-661) ----

/** The description of a server's answer, or null: a text, and an address on a Wikipedia (the only link it may open). @param {any} d @returns {SpeciesDescription|null} */
export function speciesDescriptionOf(d) {
  if (!d || typeof d.text !== 'string' || !d.text.trim() || typeof d.url !== 'string' || !/^https:\/\/[a-z-]+\.(m\.)?wikipedia\.org\//.test(d.url)) return null;
  return {
    lang: typeof d.lang === 'string' ? d.lang : '', title: typeof d.title === 'string' ? d.title : '', text: d.text.trim(), url: d.url,
    license: typeof d.license === 'string' && d.license ? d.license : 'CC BY-SA 4.0',
    ...(typeof d.translatedFrom === 'string' && /^[a-z]{2,3}$/.test(d.translatedFrom) ? { translatedFrom: d.translatedFrom } : {}),
  };
}

/**
 * The language a description is in, when it is not the app's (task 2026-12-24-668: « (en anglais) » after the link), else ''.
 * A machine translation is in the app's language: none.
 * @param {SpeciesDescription} d @param {string} appLang
 */
export function descriptionOtherLang(d, appLang) {
  const lang = (d.lang ?? '').split('-')[0].toLowerCase();
  return lang && lang !== appLang.split('-')[0].toLowerCase() ? lang : '';
}

/**
 * The species page's line under the names when its name is its genus's or family's (task 2026-12-24-668), from the text given by
 * `line` (« Pas de nom en {language} pour cette espèce ; {name} est le nom de son genre. »), the language named in the app's language.
 * '' for a species' own name.
 * @param {{ name: string, nameSource?: NameSource }} s @param {string} appLang
 * @param {(source: NameSource, params: { language: string, name: string }) => string} line
 */
export function groupNameLine(s, appLang, line) {
  const source = nameSourceOf(s.nameSource);
  if (!source) return '';
  return line(source, { language: languageName(appLang.split('-')[0], appLang), name: s.name });
}

/** A language's name in the app's language, as a phrase uses it (« anglais », « English »). @param {string} lang @param {string} appLang */
export function languageName(lang, appLang) {
  try {
    return new Intl.DisplayNames([appLang], { type: 'language' }).of(lang) ?? lang;
  } catch {
    return lang;
  }
}

/** The paragraphs of a description. @param {string} text */
export const descriptionParagraphs = (text) => text.split(/\n+/).map((p) => p.trim()).filter(Boolean);

/** The tabs of a species' page: « Description » and « Plongées » when there is a description, else none (only its dives). @param {SpeciesDescription|null} description */
export const speciesTabs = (description) => /** @type {('description'|'dives')[]} */ (description ? ['description', 'dives'] : []);

/** How many dives the « Plongées » tab lists. */
export const RECENT_DIVES = 5;

/**
 * The dives the « Plongées » tab lists, most recent first: at most RECENT_DIVES; with more, the card is titled
 * « Les 5 plus récentes » and « Voir les N plongées dans le carnet » follows.
 * @param {SpeciesSummary} s
 */
export function recentDives(s) {
  const more = s.dives.length > RECENT_DIVES;
  return { dives: s.dives.slice(0, RECENT_DIVES), titled: more, link: more, total: s.dives.length };
}

/** A text around its « {link} »: [before, after] (« Extrait de {link} », « {link}より抜粋 »). @param {string} text @param {string} [token] */
export function splitAround(text, token = '{link}') {
  const i = text.indexOf(token);
  return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + token.length)];
}

/** How long a kept description is used before the device asks the server again (while there is a network). */
export const DESCRIPTION_REFRESH_MS = 7 * 24 * 3600 * 1000;

/**
 * What the device keeps per species and language: `description` null when the catalogue has no article (no tab, no section).
 * @typedef {{ lang: string, at: number, description: SpeciesDescription|null }} KeptDescription
 */

/** Whether a kept description is the one to show without asking the server. @param {KeptDescription|null|undefined} kept @param {string} lang @param {number} now */
export const descriptionFresh = (kept, lang, now) => !!kept && kept.lang === lang && typeof kept.at === 'number' && now - kept.at < DESCRIPTION_REFRESH_MS;

/** The lines a description is clamped to before « Lire la suite »: 5 on phones, 4 in the tablet and desktop dialogs. @param {boolean} phone */
export const descriptionLines = (phone) => (phone ? 5 : 4);
