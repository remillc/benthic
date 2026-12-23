// @ts-check
// « Voyages » (task 2026-12-06-523, TODO #324, idea #71): what Benthic keeps about a trip of the logbook, and how that file
// follows the trip. Pure: the dives, the files, the clock and the ids are given by the caller, so the tests read every rule.
//
// Subsurface keeps the trip itself (its dives, its place and its notes; the logbook is never changed by this module). Benthic
// keeps the rest in one file per trip on the `benthic` branch (docs/account-sync.md, « Trips »):
//   trips/<id>.json  { format: 1, id, createdAt, updatedAt, dives: [<Benthic id of a dive>, …], …the fields of TRIP_FIELDS }
// The Subsurface trip of a file is the trip that holds its dives. When the trips change (in Benthic or in Subsurface desktop):
//   - follow: the file's `dives` become the dives of its trip (added and removed ones);
//   - split: the file follows the part with the most of its listed dives (a tie: the older part, by its first dive);
//   - merge: the older trip (by the first of its listed dives) keeps its file; the photos, wildlife, companions and documents of
//     the other files are combined into it, and the other files go;
//   - a file none of whose dives is in a trip any more is removed (its documents with it), as the data of a deleted dive.
// A trip with no dive yet (task 2026-12-16-610: made in « Voyages » before its dives) is a file whose `dives` list is empty: it
// holds its place in `location` and is never removed by these rules. Subsurface keeps no trip without a dive (its git and XML
// files write a trip through its dives only), so such a trip lives in its file alone until a dive joins it; the logbook's trip
// is then made from that dive, with the file's place, and the file lists its dives as any other.
// A file whose list only follows its trip keeps its `updatedAt`: two devices that run the same plan write the same bytes.

import { normalise } from './site-search.js';

/** @typedef {'cruise'|'centre'|'shore'|'expedition'|'certification'} TripKind */

/** « Croisière », « Séjour en centre de plongée », « Plongée du bord », « Expédition ». @type {TripKind[]} */
export const TRIP_KINDS = ['cruise', 'centre', 'shore', 'expedition', 'certification'];

/**
 * The trip types as menu options, in the alphabetical order of their names in the app's language (Christian, 23 December 2026).
 * @param {(kind: TripKind) => string} label @param {string} lang
 */
export function tripKindOptions(label, lang) {
  const collator = new Intl.Collator(lang, { sensitivity: 'base' });
  return TRIP_KINDS.map((k) => ({ value: k, label: label(k) })).sort((a, b) => collator.compare(a.label, b.label));
}

/** The folder of the trip files on the branch and in the device's store. */
export const TRIPS_FOLDER = 'trips/';

/** @param {string} id */
export const tripPath = (id) => `${TRIPS_FOLDER}${id}.json`;

/** The id of a trip's photo file (lib/dive-media.js, `media/trip-<id>.json`, as a site's photo is `site:<key>`). @param {string} id */
export const tripMediaId = (id) => `trip:${id}`;

/**
 * One document of a trip: a sealed file of `documents/<hash>.json`, as those of « Brevets et documents ». `sealId` is the id it
 * was sealed with (the trip that added it: a merged trip keeps the other trip's documents as they are).
 * @typedef {{ hash: string, mime: string, size: number, name: string, sealId: string }} TripDocument
 */

/**
 * The Benthic fields of a trip, each optional in the file. Texts are trimmed; an empty one is left out.
 * @typedef {Object} TripFields
 * @property {string} [location] the place of a trip with no dive yet (the logbook's trip holds it once it has dives)
 * @property {string} [coverHash] the media hash of the cover (one of the trip's photos, or a photo of its dives)
 * @property {string} [region]
 * @property {string} [country] ISO 3166-1 alpha-2 code (« MX »)
 * @property {TripKind} [kind]
 * @property {string} [centre] dive centre or boat
 * @property {string} [centreContact] its website, e-mail or phone
 * @property {string} [accommodation]
 * @property {string} [arrivesOn] YYYY-MM-DD
 * @property {string} [leavesOn] YYYY-MM-DD
 * @property {string} [timeZone] IANA name (« America/Cancun »)
 * @property {boolean} [timeZoneChecked] older files: the time-zone offer was taken or dismissed for every dive the trip had
 * @property {string[]} [zoneCheckedDives] the Benthic ids of the dives the time-zone offer was taken or dismissed for: it is made
 *   again only for the dives that came later (`zoneUnchecked`)
 * @property {string[]} [wildlife]
 * @property {string} [favoriteDiveId] the Benthic id of a dive of the trip
 * @property {number} [rating] 1 to 5
 * @property {boolean} [wouldReturn]
 * @property {string[]} [companions]
 * @property {string[]} [certificationIds] cards of « Brevets et documents » earned on the trip
 * @property {string} [rentedGear]
 * @property {TripDocument[]} [documents]
 * @property {string} [emergencyNumber]
 * @property {string} [chamber] hyperbaric chamber
 * @property {string} [insuranceLine] the insurance's emergency line
 */

/** @typedef {TripFields & { format: number, id: string, createdAt: string, updatedAt: string, dives: string[], location?: string }} TripFile */

const TEXT_FIELDS = /** @type {const} */ (['location', 'coverHash', 'region', 'country', 'centre', 'centreContact', 'accommodation', 'timeZone', 'favoriteDiveId', 'rentedGear', 'emergencyNumber', 'chamber', 'insuranceLine']);
const LIST_FIELDS = /** @type {const} */ (['wildlife', 'companions', 'certificationIds']);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Every Benthic field a screen edits. */
export const TRIP_FIELDS = [...TEXT_FIELDS, ...LIST_FIELDS, 'kind', 'arrivesOn', 'leavesOn', 'rating', 'wouldReturn', 'timeZoneChecked', 'zoneCheckedDives', 'documents'];

/** A list of texts: trimmed, without empty or repeated ones (case ignored), in the order given. @param {unknown} list */
export function cleanList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  /** @type {string[]} */
  const out = [];
  for (const v of list) {
    const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
    const k = s.toLocaleLowerCase();
    if (!s || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

/** @param {unknown} d @returns {d is TripDocument} */
const isDocument = (d) => !!d && typeof (/** @type {any} */ (d).hash) === 'string' && /^[0-9a-f]{64}$/.test(/** @type {any} */ (d).hash);

/**
 * The fields as the file keeps them: trimmed texts, known values, empty ones left out.
 * @param {Record<string, any>} f
 * @returns {TripFields}
 */
export function cleanFields(f) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const k of TEXT_FIELDS) {
    const v = typeof f[k] === 'string' ? f[k].trim() : '';
    if (v) out[k] = k === 'country' ? v.toUpperCase() : v;
  }
  for (const k of LIST_FIELDS) {
    const v = cleanList(f[k]);
    if (v.length) out[k] = v;
  }
  if (TRIP_KINDS.includes(f.kind)) out.kind = f.kind;
  for (const k of /** @type {const} */ (['arrivesOn', 'leavesOn'])) if (typeof f[k] === 'string' && DAY.test(f[k])) out[k] = f[k];
  const rating = Math.round(Number(f.rating));
  if (rating >= 1 && rating <= 5) out.rating = rating;
  if (f.wouldReturn === true) out.wouldReturn = true;
  if (f.timeZoneChecked === true) out.timeZoneChecked = true;
  const checked = Array.isArray(f.zoneCheckedDives) ? [...new Set(f.zoneCheckedDives.filter((v) => typeof v === 'string' && v !== ''))] : [];
  if (checked.length) out.zoneCheckedDives = checked;
  const docs = Array.isArray(f.documents) ? f.documents.filter(isDocument) : [];
  if (docs.length) out.documents = docs.map((d) => ({ hash: d.hash, mime: d.mime === 'application/pdf' ? 'application/pdf' : String(d.mime || 'image/jpeg'), size: Number(d.size) || 0, name: String(d.name ?? '').trim(), sealId: String(d.sealId ?? '') }));
  return out;
}

/**
 * A trip file with these fields: a new one (no `existing`) or the existing one changed. The keys the app does not own stay.
 * @param {{ existing?: TripFile|null, id: string, dives: string[], fields: Record<string, any>, now: string }} o
 * @returns {TripFile}
 */
export function writeTrip({ existing, id, dives, fields, now }) {
  /** @type {Record<string, any>} */
  const base = existing ? { ...existing } : { format: 1, id, createdAt: now };
  for (const k of TRIP_FIELDS) delete base[k];
  const docs = cleanFields(fields).documents?.map((d) => ({ ...d, sealId: d.sealId || base.id }));
  return /** @type {TripFile} */ ({ ...base, ...cleanFields(fields), ...(docs ? { documents: docs } : {}), dives: [...dives], updatedAt: now });
}

/**
 * The trip's notes with its older « Faune observée » words added as one last line (task 653, decided on 22 December 2026:
 * the free-text field gave way to the species of the trip's dives). The notes stay as they are without words, or when they
 * already end with that line.
 * @param {string} notes
 * @param {string[]|undefined} wildlife
 * @param {(list: string) => string} line the translated line (« Faune observée : {list} »)
 */
export function wildlifeIntoNotes(notes, wildlife, line) {
  const words = cleanList(wildlife);
  const text = (notes ?? '').trim();
  if (!words.length) return text;
  const added = line(words.join(', '));
  if (text.endsWith(added)) return text;
  return text ? `${text}\n\n${added}` : added;
}

/** A trip with no dive yet: its file lists none (never one whose dives left it: that list keeps them). @param {TripFile} file */
export const isEmptyTrip = (file) => Array.isArray(file.dives) && file.dives.length === 0;

/** True when a file holds no Benthic field at all (only its dives). @param {TripFile} file */
export const isBare = (file) => Object.keys(cleanFields(file)).length === 0;

// ---- The trips of the logbook ----

/**
 * One dive of the logbook as these rules read it.
 * @typedef {{ id: number, benthicId?: string, number?: number, date: string, site?: string, maxDepthMm?: number, durationSeconds?: number, trip: { id: number, location: string, autogen?: boolean }|null }} LogDive
 */

/**
 * A trip of the loaded logbook (its id is the core's, valid until the next load).
 * @typedef {{ key: number, location: string, autogen: boolean, dives: LogDive[], start: string, end: string }} LogTrip
 */

/**
 * The trips of the logbook, from its dives, each with its dives in date order; the newest trip first.
 * @param {readonly LogDive[]} dives
 * @returns {LogTrip[]}
 */
export function tripsOf(dives) {
  /** @type {Map<number, LogTrip>} */
  const byKey = new Map();
  for (const d of dives) {
    if (!d.trip) continue;
    let trip = byKey.get(d.trip.id);
    if (!trip) byKey.set(d.trip.id, (trip = { key: d.trip.id, location: d.trip.location ?? '', autogen: !!d.trip.autogen, dives: [], start: d.date, end: d.date }));
    trip.dives.push(d);
  }
  for (const trip of byKey.values()) {
    trip.dives.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    trip.start = trip.dives[0].date;
    trip.end = trip.dives[trip.dives.length - 1].date;
  }
  return [...byKey.values()].sort((a, b) => b.start.localeCompare(a.start) || b.key - a.key);
}

/**
 * Which file goes with which trip, and what the rules change. `files` are the trip files of the store.
 * @param {TripFile[]} files
 * @param {LogTrip[]} trips
 * @returns {{ byTrip: Map<number, TripFile>, merges: { keeper: TripFile, others: TripFile[] }[], follows: { file: TripFile, dives: string[] }[], orphans: TripFile[] }}
 */
export function assignFiles(files, trips) {
  /** Benthic id of a dive -> its trip. @type {Map<string, LogTrip>} */
  const tripOfDive = new Map();
  /** @type {Map<string, string>} */
  const dateOfDive = new Map();
  for (const trip of trips) for (const d of trip.dives) if (d.benthicId) (tripOfDive.set(d.benthicId, trip), dateOfDive.set(d.benthicId, d.date));
  /** @type {Map<number, { trip: LogTrip, files: { file: TripFile, first: string }[] }>} */
  const claims = new Map();
  /** @type {TripFile[]} */
  const orphans = [];
  for (const file of files) {
    if (isEmptyTrip(file)) continue;
    /** @type {Map<number, { trip: LogTrip, n: number }>} */
    const counts = new Map();
    for (const id of file.dives ?? []) {
      const trip = tripOfDive.get(id);
      if (!trip) continue;
      const c = counts.get(trip.key) ?? { trip, n: 0 };
      c.n++;
      counts.set(trip.key, c);
    }
    if (!counts.size) {
      orphans.push(file);
      continue;
    }
    // The part with the most listed dives; a tie: the older part (its first dive), then the smaller key.
    const best = [...counts.values()].sort((a, b) => b.n - a.n || a.trip.start.localeCompare(b.trip.start) || a.trip.key - b.trip.key)[0];
    const first = (file.dives ?? []).map((id) => dateOfDive.get(id)).filter((d) => d !== undefined).sort()[0] ?? '';
    const claim = claims.get(best.trip.key) ?? { trip: best.trip, files: [] };
    claim.files.push({ file, first: /** @type {string} */ (first) });
    claims.set(best.trip.key, claim);
  }
  /** @type {Map<number, TripFile>} */
  const byTrip = new Map();
  /** @type {{ keeper: TripFile, others: TripFile[] }[]} */
  const merges = [];
  /** @type {{ file: TripFile, dives: string[] }[]} */
  const follows = [];
  for (const { trip, files: claimed } of claims.values()) {
    // The older trip keeps its file: the one whose listed dives start first, then the one made first, then the smaller id.
    claimed.sort((a, b) => a.first.localeCompare(b.first) || String(a.file.createdAt).localeCompare(String(b.file.createdAt)) || a.file.id.localeCompare(b.file.id));
    const keeper = claimed[0].file;
    byTrip.set(trip.key, keeper);
    if (claimed.length > 1) merges.push({ keeper, others: claimed.slice(1).map((c) => c.file) });
    const dives = trip.dives.map((d) => d.benthicId).filter((id) => typeof id === 'string' && id !== '');
    if (dives.join(',') !== (keeper.dives ?? []).join(',')) follows.push({ file: keeper, dives: /** @type {string[]} */ (dives) });
  }
  return { byTrip, merges, follows, orphans };
}

/** A union of lists, case ignored, the keeper's first. @param {...(string[]|undefined)} lists */
const union = (...lists) => cleanList(lists.flatMap((l) => l ?? []));

/**
 * The keeper of a merge with the photos, wildlife, companions and documents of the others combined into it (the decided four).
 * The cover of an other file is taken only when the keeper has none (its photo came along). Its `updatedAt` is the latest of
 * the files, so two devices write the same file.
 * @param {TripFile} keeper @param {TripFile[]} others
 * @returns {TripFile}
 */
export function combineTrips(keeper, others) {
  const docs = [...(keeper.documents ?? [])];
  for (const o of others) for (const d of o.documents ?? []) if (!docs.some((k) => k.hash === d.hash)) docs.push({ ...d, sealId: d.sealId || o.id });
  const wildlife = union(keeper.wildlife, ...others.map((o) => o.wildlife));
  const companions = union(keeper.companions, ...others.map((o) => o.companions));
  const cover = keeper.coverHash || others.find((o) => o.coverHash)?.coverHash;
  const updatedAt = [keeper, ...others].map((f) => String(f.updatedAt ?? '')).sort().pop() ?? keeper.updatedAt;
  /** @type {TripFile} */
  const out = { ...keeper, updatedAt };
  delete out.wildlife;
  delete out.companions;
  delete out.documents;
  return { ...out, ...(wildlife.length ? { wildlife } : {}), ...(companions.length ? { companions } : {}), ...(docs.length ? { documents: docs } : {}), ...(cover ? { coverHash: cover } : {}) };
}

/**
 * The changes that bring the files in line with the trips of the logbook: written files, removed paths, and the photo files to
 * fold into another (`mediaMoves`: the photos of a merged trip go to the keeper's file). Nothing when everything already fits.
 * A file in no trip goes only when one of its dives is still in the logbook (its trip was undone): a file none of whose dives is
 * in the logbook on screen stays as it is, since that logbook may not be the one the files go with (on 15 December 2026 another
 * logbook opened over the account's data removed all of its trips' files).
 * @param {TripFile[]} files
 * @param {LogTrip[]} trips
 * @param {ReadonlySet<string>} [diveIds] the Benthic ids of every dive of the logbook; without it, no file is removed
 * @returns {{ writes: [string, TripFile][], removes: string[], mediaMoves: { from: string, to: string }[], removedDocuments: TripDocument[] }}
 */
export function planReconcile(files, trips, diveIds = new Set()) {
  const { merges, follows, orphans } = assignFiles(files, trips);
  /** @type {Map<string, TripFile>} */
  const next = new Map();
  /** @type {Set<string>} */
  const gone = new Set();
  /** @type {{ from: string, to: string }[]} */
  const mediaMoves = [];
  for (const { keeper, others } of merges) {
    next.set(keeper.id, combineTrips(next.get(keeper.id) ?? keeper, others));
    for (const o of others) {
      gone.add(o.id);
      mediaMoves.push({ from: o.id, to: keeper.id });
    }
  }
  for (const { file, dives } of follows) next.set(file.id, { ...(next.get(file.id) ?? file), dives });
  /** @type {TripDocument[]} */
  const removedDocuments = [];
  for (const o of orphans) {
    if (!(o.dives ?? []).some((id) => diveIds.has(id))) continue;
    gone.add(o.id);
    removedDocuments.push(...(o.documents ?? []));
  }
  return {
    writes: [...next.entries()].filter(([id]) => !gone.has(id)).map(([id, f]) => [tripPath(id), f]),
    removes: [...gone].map(tripPath),
    mediaMoves,
    removedDocuments,
  };
}

// ---- What the screens show ----

/**
 * The figures of a trip, from its dives (nothing stored): the number of dives, the time under water, the deepest, the dates.
 * @param {readonly LogDive[]} dives in date order
 */
export function tripFigures(dives) {
  return {
    count: dives.length,
    seconds: dives.reduce((s, d) => s + (d.durationSeconds ?? 0), 0),
    maxDepthMm: dives.reduce((m, d) => Math.max(m, d.maxDepthMm ?? 0), 0),
    start: dives[0]?.date ?? '',
    end: dives[dives.length - 1]?.date ?? '',
  };
}

/**
 * The sites of a trip on its map, in the order of its dives: one numbered point per site, at its first visit; dives without a
 * position are left out.
 * @param {{ site: string, siteCoordinates: { latUdeg: number, lonUdeg: number }|null }[]} details the dives' details, in date order
 * @returns {{ n: number, name: string, latUdeg: number, lonUdeg: number }[]}
 */
export function tripSitePoints(details) {
  /** @type {{ n: number, name: string, latUdeg: number, lonUdeg: number }[]} */
  const out = [];
  for (const d of details) {
    const c = d.siteCoordinates;
    if (!c || (!c.latUdeg && !c.lonUdeg)) continue;
    if (out.some((p) => p.latUdeg === c.latUdeg && p.lonUdeg === c.lonUdeg)) continue;
    out.push({ n: out.length + 1, name: d.site, latUdeg: c.latUdeg, lonUdeg: c.lonUdeg });
  }
  return out;
}

/** The distinct site names of a trip, in the order of its dives. @param {readonly LogDive[]} dives */
export const tripSiteNames = (dives) => cleanList(dives.map((d) => d.site ?? ''));

/** The route key of a trip with no dive yet (« /trips/f-<id> »): the core's trip ids are numbers. @param {string} id */
export const emptyTripKey = (id) => `f-${id}`;

/** The file id of an empty trip's key, or '' for the core's trip id. @param {string|number} key */
export const fileIdOfKey = (key) => (typeof key === 'string' && key.startsWith('f-') ? key.slice(2) : '');

/**
 * A trip with no dive yet, as the screens list it: no dives, its days from its dates (else the day it was made).
 * @param {TripFile} file
 * @returns {{ key: string, location: string, autogen: boolean, dives: LogDive[], start: string, end: string }}
 */
export function emptyTripOf(file) {
  const start = file.arrivesOn || String(file.createdAt ?? '').slice(0, 10);
  return { key: emptyTripKey(file.id), location: file.location ?? '', autogen: false, dives: [], start, end: file.leavesOn || start };
}

/**
 * The list of « Voyages »: the trips by year (the year of the first dive, or of its arrival for a trip with no dive yet), the
 * newest first, each with its file. `files`: the trip files, whose empty trips join the list.
 * @param {LogTrip[]} trips @param {Map<number, TripFile>} byTrip @param {TripFile[]} [files]
 * @returns {{ year: string, trips: { trip: LogTrip|ReturnType<typeof emptyTripOf>, file: TripFile|null }[] }[]}
 */
export function tripsByYear(trips, byTrip, files = []) {
  /** @type {{ trip: LogTrip|ReturnType<typeof emptyTripOf>, file: TripFile|null }[]} */
  const all = trips.map((trip) => ({ trip, file: byTrip.get(trip.key) ?? null }));
  for (const file of files) if (isEmptyTrip(file)) all.push({ trip: emptyTripOf(file), file });
  all.sort((a, b) => b.trip.start.localeCompare(a.trip.start));
  /** @type {Map<string, typeof all>} */
  const years = new Map();
  for (const entry of all) {
    const year = entry.trip.start.slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), entry]);
  }
  return [...years.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([year, list]) => ({ year, trips: list }));
}

// ---- Dives that join a trip by its dates (task 2026-12-16-610) ----

/**
 * Which dives join which dated trip: a dive in no trip whose start (the logbook's local time, the trip's time zone) falls
 * between the trip's arrival and departure, both days included. A dive in a trip is never moved; a dive two trips' dates hold
 * goes to the one that arrives first. A trip without dates takes nothing.
 * @param {TripFile[]} files the trips to fill (a trip with dives: its file must be matched to it, `byTrip`)
 * @param {Map<number, TripFile>} byTrip the file of each trip of the logbook
 * @param {readonly LogDive[]} dives the dives that may join (in no trip)
 * @returns {{ file: TripFile, tripKey: number|null, diveIds: number[] }[]} `tripKey` null: the trip has no dive yet
 */
export function planJoins(files, byTrip, dives) {
  /** @type {Map<string, number>} */
  const keyOfFile = new Map();
  for (const [key, f] of byTrip) keyOfFile.set(f.id, key);
  const dated = files
    .filter((f) => f.arrivesOn && (isEmptyTrip(f) || keyOfFile.has(f.id)))
    .sort((a, b) => String(a.arrivesOn).localeCompare(String(b.arrivesOn)) || String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
  /** @type {Set<number>} */
  const taken = new Set();
  /** @type {{ file: TripFile, tripKey: number|null, diveIds: number[] }[]} */
  const out = [];
  for (const file of dated) {
    const from = /** @type {string} */ (file.arrivesOn);
    const to = file.leavesOn && file.leavesOn >= from ? file.leavesOn : from;
    const diveIds = dives
      .filter((d) => !d.trip && !taken.has(d.id) && d.date.slice(0, 10) >= from && d.date.slice(0, 10) <= to)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
      .map((d) => d.id);
    if (!diveIds.length) continue;
    for (const id of diveIds) taken.add(id);
    out.push({ file, tripKey: isEmptyTrip(file) ? null : (keyOfFile.get(file.id) ?? null), diveIds });
  }
  return out;
}

/**
 * The days a trip lasts, for the emergency card: arrival to departure when the diver gave them, else its first to last dive.
 * @param {LogTrip} trip @param {TripFile|null} file
 * @returns {{ from: string, to: string }}
 */
export function tripDays(trip, file) {
  return { from: file?.arrivesOn || trip.start.slice(0, 10), to: file?.leavesOn || trip.end.slice(0, 10) };
}

/**
 * The trip the diver is on today and whose safety numbers go on the emergency card: today within its days, and at least one of
 * the three numbers given. Several: the one that started last.
 * @param {LogTrip[]} trips @param {Map<number, TripFile>} byTrip @param {string} today YYYY-MM-DD
 * @returns {{ trip: LogTrip, file: TripFile }|null}
 */
export function currentTripSafety(trips, byTrip, today) {
  /** @type {{ trip: LogTrip, file: TripFile, from: string }|null} */
  let best = null;
  for (const trip of trips) {
    const file = byTrip.get(trip.key);
    if (!file || !(file.emergencyNumber || file.chamber || file.insuranceLine)) continue;
    const { from, to } = tripDays(trip, file);
    if (today < from || today > to) continue;
    if (!best || from > best.from) best = { trip, file, from };
  }
  return best ? { trip: best.trip, file: best.file } : null;
}

// ---- Time zone ----

/**
 * The offset of a time zone from UTC at an instant, in minutes (east positive); null for an unknown zone.
 * @param {string} timeZone @param {number} at epoch milliseconds
 */
export function zoneOffsetMinutes(timeZone, at) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(at));
    /** @type {Record<string, number>} */
    const v = {};
    for (const p of parts) if (p.type !== 'literal') v[p.type] = Number(p.value);
    const asUtc = Date.UTC(v.year, v.month - 1, v.day, v.hour % 24, v.minute, v.second);
    return Math.round((asUtc - Math.floor(at / 1000) * 1000) / 60000);
  } catch {
    return null;
  }
}

/** « UTC−5 », « UTC+5:30 », « UTC » @param {number} minutes */
export function utcLabel(minutes) {
  if (!minutes) return 'UTC';
  const sign = minutes < 0 ? '−' : '+';
  const m = Math.abs(minutes);
  return `UTC${sign}${Math.floor(m / 60)}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''}`;
}

/** The city of a zone name, as people say it: « America/Argentina/Buenos_Aires » -> « Buenos Aires ». @param {string} timeZone */
export const zoneCity = (timeZone) => (timeZone.split('/').pop() ?? timeZone).replace(/_/g, ' ');

/**
 * The dives of a trip the time-zone offer was not made for yet: none in an older file whose offer was answered once for the
 * whole trip (`timeZoneChecked` without a list; lib/trip-joins.svelte.js turns it into a list when dives come in).
 * @template {{ benthicId?: string }} D
 * @param {readonly D[]} dives @param {TripFields|null|undefined} file
 * @returns {D[]}
 */
export function zoneUnchecked(dives, file) {
  if (file?.timeZoneChecked && !file.zoneCheckedDives?.length) return [];
  const checked = new Set(file?.zoneCheckedDives ?? []);
  return dives.filter((d) => !d.benthicId || !checked.has(d.benthicId));
}

/**
 * Whether the dives' times look shifted from the trip's time zone (the dive computer kept home time), and by how much: the trip
 * has a zone the diver has not checked yet for these dives (`zoneUnchecked`), it differs from the zone the dives were read in (`homeZone`, the device's), and the
 * times moved by that difference fall at least as often in the day (6 h to 20 h) as they do now. Null when nothing to offer.
 * @param {{ dives: readonly { date: string }[], timeZone?: string, timeZoneChecked?: boolean, homeZone: string }} o
 * @returns {{ seconds: number }|null} the shift to apply (negative: earlier)
 */
export function zoneShiftOffer({ dives, timeZone, timeZoneChecked, homeZone }) {
  if (!timeZone || timeZoneChecked || !dives.length || !homeZone || timeZone === homeZone) return null;
  const at = Date.parse(`${dives[0].date}Z`);
  if (!Number.isFinite(at)) return null;
  const trip = zoneOffsetMinutes(timeZone, at);
  const home = zoneOffsetMinutes(homeZone, at);
  if (trip === null || home === null || trip === home) return null;
  const seconds = (trip - home) * 60;
  const daytime = (/** @type {number} */ shift) =>
    dives.filter((d) => {
      const t = Date.parse(`${d.date}Z`) + shift * 1000;
      const h = new Date(t).getUTCHours();
      return h >= 6 && h < 20;
    }).length;
  return daytime(seconds) >= daytime(0) ? { seconds } : null;
}

// ---- Countries ----

/** ISO 3166-1 alpha-2 codes of the countries and territories the list offers. */
export const COUNTRY_CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');

/**
 * The countries in the interface's language, sorted by name.
 * @param {string} language
 * @returns {{ value: string, label: string }[]}
 */
export function countryOptions(language) {
  const names = countryNamer(language);
  return COUNTRY_CODES.map((code) => ({ value: code, label: names(code) })).sort((a, b) => a.label.localeCompare(b.label, language));
}

/**
 * The code of a country from its name as typed (case, accents and outer spaces do not count): '' when it is none of them.
 * @param {string} text @param {{ value: string, label: string }[]} options countryOptions()
 * @returns {string}
 */
export function countryCodeOf(text, options) {
  const q = normalise(text.trim());
  return q ? (options.find((o) => normalise(o.label) === q)?.value ?? '') : '';
}

/** A function that names a country code in a language (the code itself when the system cannot). @param {string} language */
export function countryNamer(language) {
  /** @type {Intl.DisplayNames|null} */
  let names = null;
  try {
    names = new Intl.DisplayNames([language], { type: 'region' });
  } catch {
    names = null;
  }
  return (/** @type {string} */ code) => {
    if (!code) return '';
    try {
      return names?.of(code) ?? code;
    } catch {
      return code;
    }
  };
}

/** The tiles of the trip's photo grid: 3 columns, 2 rows (task 2026-12-22-644). */
export const PHOTO_TILES = 6;

/**
 * The dive a trip's photo belongs to, for the caption of the photo in full screen (inbox task 2026-12-23-659, « Palancar
 * Gardens · N° 298 », which opens that dive): null for the trip's own photos and for a dive no longer in the trip.
 * @param {{ own?: boolean, diveId?: string }} photo @param {LogDive[]} dives the trip's dives
 * @returns {LogDive|null}
 */
export function photoDiveOf(photo, dives) {
  if (photo.own || !photo.diveId) return null;
  return dives.find((d) => d.benthicId === photo.diveId) ?? null;
}

/**
 * How many photos the trip's grid shows, and the « +N » after them (Christian, 22 December 2026): up to six photos all show;
 * more show five, then « +N » for the rest.
 * @param {number} count the trip's photos @returns {{ shown: number, more: number }}
 */
export function photoTiles(count) {
  const n = Math.max(0, Math.floor(count) || 0);
  if (n <= PHOTO_TILES) return { shown: n, more: 0 };
  return { shown: PHOTO_TILES - 1, more: n - (PHOTO_TILES - 1) };
}
