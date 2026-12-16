// @ts-check
// Trips made before their dives (task 2026-12-16-610): a trip with dates takes the dives in no trip whose start falls between
// its arrival and departure (lib/trips.js, `planJoins`), when it is made, when its dates change, and when a dive comes into the
// logbook later (downloaded, imported, entered, or synced from another device). A dive already in a trip is never moved, and a
// dive the diver took out of a trip stays out: only the dives never seen before join by themselves. A trip with no dive yet
// lives in its file only (Subsurface keeps no empty trip): its first dives make the logbook's trip, with the file's place.
import { untrack } from 'svelte';
import { logbook, tripChange } from './logbook.svelte.js';
import { signalAccountData } from './account-sync-signal.js';
import { filesByTrip, loadTrips, logTrips, tripFilesWritable, tripStore, tripsState } from './trips.svelte.js';
import { planJoins } from './trips.js';

/** @typedef {import('./trips.js').TripFile} TripFile */
/** @typedef {import('./trips.js').LogDive} LogDive */

/**
 * Makes the logbook's trip of a trip with no dive yet from these dives, with the file's place; the file then lists them and
 * drops its own place (the logbook's trip holds it). Returns the core's id of the new trip.
 * @param {TripFile} file @param {number[]} diveIds
 */
export async function fillEmptyTrip(file, diveIds) {
  const made = await tripChange({ action: 'create', diveIds });
  let key = made.trip?.tripId;
  if (!key) throw new Error('NOT_CREATED');
  if (file.location) key = (await tripChange({ action: 'location', tripId: key, value: file.location })).trip?.tripId || key;
  const trip = logTrips().find((t) => t.key === key);
  const { location, ...fields } = file;
  await tripStore().save({ id: file.id, trip: trip ?? { dives: [] }, fields });
  await loadTrips();
  signalAccountData('edit');
  return key;
}

/**
 * The dives in no trip that fall within these trips' dates join them. Returns the trips that took dives, with the core's id
 * of each (a trip with no dive yet gets one).
 * @param {TripFile[]} files @param {readonly LogDive[]} [dives] the dives that may join (default: every dive of the logbook)
 * @returns {Promise<{ fileId: string, tripKey: number }[]>}
 */
export async function joinDatedDives(files, dives = /** @type {LogDive[]} */ (logbook.dives)) {
  if (!tripFilesWritable()) return [];
  const plan = planJoins(files, filesByTrip(), dives.filter((d) => !d.trip && d.benthicId));
  /** @type {{ fileId: string, tripKey: number }[]} */
  const out = [];
  for (const join of plan) {
    try {
      if (join.tripKey !== null) {
        const r = await tripChange({ action: 'add', tripId: join.tripKey, diveIds: join.diveIds });
        out.push({ fileId: join.file.id, tripKey: r.trip?.tripId || join.tripKey });
      } else {
        out.push({ fileId: join.file.id, tripKey: await fillEmptyTrip(join.file, join.diveIds) });
      }
    } catch (e) {
      console.error('Dives joining a trip by its dates', e);
    }
  }
  return out;
}

// ---- Dives that come into the logbook ----

/** The Benthic ids of the dives seen so far; null until the logbook is read in full once. @type {Set<string>|null} */
let known = null;
let timer = /** @type {ReturnType<typeof setTimeout>|null} */ (null);
/** @type {Set<string>} */
let fresh = new Set();

async function joinFresh() {
  timer = null;
  const ids = fresh;
  fresh = new Set();
  if (!tripsState.ready) await loadTrips();
  const files = tripsState.files.filter((f) => f.arrivesOn);
  if (!files.length) return;
  await joinDatedDives(files, /** @type {LogDive[]} */ (logbook.dives).filter((d) => d.benthicId && ids.has(d.benthicId)));
}

if (typeof window !== 'undefined') {
  $effect.root(() => {
    $effect(() => {
      logbook.dives;
      untrack(() => {
        if (!tripFilesWritable()) return;
        const ids = /** @type {LogDive[]} */ (logbook.dives).map((d) => d.benthicId).filter((b) => typeof b === 'string' && b !== '');
        if (!known) {
          known = new Set(ids);
          return;
        }
        for (const d of /** @type {LogDive[]} */ (logbook.dives)) if (d.benthicId && !known.has(d.benthicId) && !d.trip) fresh.add(d.benthicId);
        for (const id of ids) known.add(/** @type {string} */ (id));
        if (!fresh.size) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(joinFresh, 1500);
      });
    });
  });
}

