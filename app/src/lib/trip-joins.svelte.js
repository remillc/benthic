// @ts-check
// Trips made before their dives (task 2026-12-16-610): a trip with dates takes the dives in no trip whose start falls between
// its arrival and departure (lib/trips.js, `planJoins`), when it is made, when its dates change, and when a dive comes into the
// logbook later (downloaded, imported or entered on this device; a dive synced from another device was placed there). A dive
// already in a trip is never moved, and a dive the diver took out of a trip stays out: only the dives a download, an import or
// a hand entry has just added join by themselves. A trip with no dive yet
// lives in its file only (Subsurface keeps no empty trip): its first dives make the logbook's trip, with the file's place.
// All of this is Benthic+ (task 2026-12-17-615): without it `tripFilesWritable` and `tripsPlus` are false, so nothing joins and no file is written.
import { logbook, onDivesArrived, tripChange } from './logbook.svelte.js';
import { signalAccountData } from './account-sync-signal.js';
import { filesByTrip, loadTrips, logTrips, tripFilesWritable, tripStore, tripsPlus, tripsState } from './trips.svelte.js';
import { planJoins } from './trips.js';

/** @typedef {import('./trips.js').TripFile} TripFile */
/** @typedef {import('./trips.js').LogDive} LogDive */

/**
 * Makes the logbook's trip of a trip with no dive yet from these dives, with the file's place; the file then lists them and
 * drops its own place (the logbook's trip holds it). Returns the core's id of the new trip.
 * @param {TripFile} file @param {number[]} diveIds
 */
export async function fillEmptyTrip(file, diveIds) {
  if (!tripsPlus()) throw new Error('TRIPS_PLUS_ONLY');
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

// A download, an import or a hand entry hands over the dives it added, and only those (lib/logbook.svelte.js, readArrivals):
// the dives already in the logbook are never looked at again.
onDivesArrived(async (dives) => {
  if (!tripFilesWritable()) return;
  if (!dives.some((d) => !d.trip)) return;
  if (!tripsState.ready) await loadTrips();
  const files = tripsState.files.filter((f) => f.arrivesOn);
  if (!files.length) return;
  const joined = await joinDatedDives(files, /** @type {LogDive[]} */ (/** @type {unknown} */ (dives)));
  await keepZoneChecks(joined, new Set(dives.map((d) => d.benthicId)));
});

/**
 * An older trip file whose time-zone offer was answered once for the whole trip (`timeZoneChecked`) lists the dives it held then,
 * so that the offer is made for the dives that just came in, and for them only (lib/trips.js, `zoneUnchecked`).
 * @param {{ fileId: string, tripKey: number }[]} joined @param {Set<string|undefined>} arrived
 */
async function keepZoneChecks(joined, arrived) {
  let changed = false;
  for (const { fileId, tripKey } of joined) {
    const file = tripsState.files.find((f) => f.id === fileId);
    if (!file?.timeZoneChecked || file.zoneCheckedDives?.length) continue;
    const trip = logTrips().find((t) => t.key === tripKey);
    if (!trip) continue;
    const held = trip.dives.map((d) => d.benthicId).filter((b) => b && !arrived.has(b));
    try {
      await tripStore().save({ id: file.id, trip, fields: { ...file, timeZoneChecked: false, zoneCheckedDives: held } });
      changed = true;
    } catch (e) {
      console.error('Keeping the time-zone checks of a trip', e);
    }
  }
  if (!changed) return;
  await loadTrips();
  signalAccountData('edit');
}
