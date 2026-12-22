// @ts-check
// Shared logbook state: dives, the log's units, sync status.
import { Network } from '@capacitor/network';
import { App as CapacitorApp } from '@capacitor/app';
import { shouldReconnect } from './reconnect.js';
import { untrack } from 'svelte';
import { deviceStore } from './device-store.js';
import { syncNetwork, syncAllowedOnThisNetwork, networkKnown, onSyncAllowedAgain } from './sync-network.svelte.js';
import { invalidateCoreCache, setCacheVersions } from './core-cache.js';
import { currentDiveIds, noteDiveList } from './dive-ids.js';
import { forgetAllDives } from './dive-preload.js';
import { BenthicCore } from 'benthic-core';
import { runCsvImport } from './csv-import.js';
import { storedDemo } from './demo.js';
import { defaultPrefs } from './format.js';
import { mark } from './perf.js';
import { readSnapshot, saveSnapshot } from './snapshot.js';
import { clearDetailSnapshot } from './detail-snapshot.js';
import { ownLogbookWindow, noLogbookWindow } from './window-logbook.js';
import { nextProgress } from './sync-progress.js';
import { transferCount } from './first-launch.js';
import { failureCause, isRefused, retryDelay } from './sync-failure.js';
import { applyDeviceSettings, keepDiveComputers, prefsAfterLoad, setLogbookName } from './settings.svelte.js';
import { fitFilesInZip, isZipName, MAX_ZIP_BYTES, toBase64 } from './zip-fit.js';
import { chronologicalRenumber } from './time-shift.js';
import { stageFile, stagedReader } from './staged-file.js';
import { canadianToImperial, isCanadianMacDive, MACDIVE_HEAD_BYTES } from './macdive-units.js';
import { readGear, mayHoldGear, MAX_GEAR_FILE_BYTES } from './gear-import.js';
import { importProgress } from './import-progress.svelte.js';
import { CANCELLED, isCancelled } from './import-progress.js';
import { blobReader, identifyImport } from './file-sniff.js';
import { importPayload } from './import-files.js';
import { isRelease } from './edition.js';
import { sheetVariant } from './account-sheet.js';
import { loadBenthicPlusAccount, benthicPlusAccount, benthicPlusSubscriber, endDroppedSession, savedSessionToken, setBenthicPlusAccount } from './benthic-plus-state.svelte.js';
import { isIgnoredCloudAccount } from './subsurface-cloud.js';
import { isServerRepository } from './server-logbook.js';
import { afterSignOut } from './sign-out-keep.js';
import { deviceLogbookAccount, forgetDeviceAccount, sameAccount } from './two-logbooks.js';
import { signalAccountData } from './account-sync-signal.js';
import { signOutPush } from './push-notifications.svelte.js';
import { assignMissingIds, idsLookIncomplete, noteIdsList, useDives } from './dive-id.js';
import { newId } from './short-id.js';
import { replaceLogbookContents } from './replace-logbook.js';
import { desktopReadOnly, mayHaveDocument } from './desktop-access.svelte.js';
import { doc } from './document-state.svelte.js';
import { onSessionEnded, reportDevice } from './device-session.js';

/** @typedef {import('benthic-core').Dive} Dive */
/** @typedef {import('benthic-core').Prefs} Prefs */

/**
 * - syncing: the device's copy is shown, the sync with the cloud is running;
 * - cloud: read and synced with the Subsurface cloud;
 * - offline: the device's copy, the server did not answer;
 * - local: logbook on this device only (no account);
 * @typedef {'syncing'|'cloud'|'offline'|'local'} SyncState
 */

/**
 * Dives changed here and in the cloud on the same line, which Subsurface's
 * automatic merge could not combine (BenthicCore.syncConflicts).
 * @typedef {Extract<import('benthic-core').SyncConflicts, {conflict: true}>} Conflict
 */

/**
 * The dive list: always replaced whole on a change, never edited in place, so it is not a deep reactive
 * proxy (3,000 dives would be 3,000 proxies read by every derived value); only the swap of the array is tracked.
 * @type {Dive[]}
 */
let diveList = $state.raw([]);

/** The ids held by the logbook store itself move to the dives' new ids, after the core read the log again. */
function followRenumbering() {
  logbook.checkedDiveIds = currentDiveIds(untrack(() => logbook.checkedDiveIds));
  // The last edit's result is for the old id: dropped (the detail screen reads the dive again).
  logbook.edited = null;
  forgetAllDives();
}

// The beta has its own key: after the alpha it starts from its first launch, whatever the alpha chose (the alpha's
// files and settings stay as they were).
// Declared before the state below, which reads it as it is made.
const WELCOME_KEY = isRelease ? 'bc.welcomeBeta' : 'bc.welcome';

export const logbook = $state({
  /** @type {Dive[]} */
  get dives() {
    return diveList;
  },
  set dives(value) {
    const before = untrack(() => diveList);
    diveList = value;
    // A list read again from the log has new ids: whatever holds ids follows (lib/dive-ids.js).
    if (noteDiveList(before, value)) followRenumbering();
    if (idsLookIncomplete(value)) void ensureBenthicIds();
    else noteIdsList(value);
  },
  /** Checked dives in the Logbook list, shared with the tablet detail pane. */
  checkedDiveIds: /** @type {number[]} */ ([]),
  /** The core's preferences (units, Settings); only the units until the first read. */
  prefs: /** @type {Prefs} */ ({ ...defaultPrefs }),
  /** @type {SyncState} */
  sync: 'local',
  /** Where the running sync is (lib/sync-progress.js); shown while sync is "syncing". */
  syncProgress: /** @type {import('./sync-progress.js').SyncProgress|null} */ (null),
  /**
   * The download after signing in, on the alpha first launch (task 2026-11-16-233): where it is, and the count of
   * what the core received; null when none runs.
   * @type {{ progress: import('./sync-progress.js').SyncProgress|null, n: number, total: number }|null}
   */
  firstDownload: null,
  loading: true,
  /**
   * Start (or a full reload): the device's copy is shown and the exchange with the server is still
   * running (todo 88); the Carnet shows a progress bar meanwhile. Not set by the syncs that follow an edit.
   */
  pulling: false,
  /**
   * How many times `pulling` was set. The exchange can end before the screen is drawn again (the desktop asks the server
   * early, its answer is often there already): the sync line (components/SyncProfileLine.svelte) then still shows that it ran.
   */
  pullRuns: 0,
  /**
   * The top of the list as it was at the last load (lib/snapshot.js): drawn
   * while the dives are read at start, never used as data.
   * @type {import('./snapshot.js').Snapshot|null}
   */
  preview: readWelcome() ? null : readSnapshot(),
  /** @type {string|null} */
  error: null,
  /** Cloud account email, or the user name for a git repository; empty without an account. */
  email: '',
  /** Where the logbook is synced: the Subsurface cloud, or the user's own git repository. */
  mode: /** @type {'cloud'|'git'} */ ('cloud'),
  /** The git repository, "host/owner/name"; empty for the cloud. */
  repository: '',
  /** The git repository is the signed-in Benthic server account's (release edition): shown as « Serveur Benthic ». */
  benthicPlus: false,
  /** Cloud server host in use, e.g. ssrf-cloud-eu.subsurface-divelog.org. */
  server: '',
  /** Local time of the last successful sync (ISO, no time zone), or null. */
  lastSync: /** @type {string|null} */ (readLastSync()),
  /** Local time the server was last reached and answered, even when nothing changed (ISO, no time zone), or null. */
  lastCheck: /** @type {string|null} */ (readLastCheck()),
  /** Local changes of the cloud log not sent yet. */
  pending: 0,
  /**
   * Fields changed and not sent yet, by dive number (spec, section 4,
   * <DiveRow>: "Notes edited, waiting to be sent"); read from the texts of
   * the pending commits, which list the edits as Subsurface writes them.
   */
  pendingByDive: /** @type {Record<number, string[]>} */ ({}),
  /**
   * A sync conflict to settle (spec, section 6, "Conflict"): read after each
   * sync of the cloud log, cleared once the diver chose a version.
   */
  conflict: /** @type {Conflict|null} */ (null),
  /** Why the last sync failed while the network works; null otherwise (spec, "Sync failures"). */
  syncFailure: /** @type {import('./sync-failure.js').SyncFailure|null} */ (null),
  /** The sheet explaining the failure is open. */
  syncFailureOpen: false,
  /** Minutes until the next automatic try; 0 when none is planned. */
  retryMinutes: 0,
  /** "Plus tard": the dialog is closed, sync stays paused until the choice is made. */
  conflictLater: false,
  /** First launch is shown (first start, or after signing out): nothing is loaded until a choice is made. */
  welcome: readWelcome(),
  /**
   * Release edition: the first launch stays on screen over the logbook while a logbook is being sent to the Benthic
   * server (task 2026-11-17-266); the logbook is already open under it.
   */
  welcomeHold: false,
  /** Last dive changed by an edit or an undo, for the detail screen. */
  edited: /** @type {{ id: number, dive: import('benthic-core').DiveDetail }|null} */ (null),
  /** Last trip changed by a trip change or an undo, for the trip screen. */
  editedTrip: /** @type {import('benthic-core').TripDetail|null} */ (null),
  /** Text of the step that Undo would revert, e.g. "Edit notes [#12]". */
  undoText: '',
  /** Text of the step that Redo would apply again; empty when none. */
  redoText: '',
  /** Increases at each site change, so that site screens read the sites again. */
  sitesVersion: 0,
  /**
   * An earlier version of the logbook is open read only (Sauvegarde et restauration, « Parcourir »): the core holds it
   * instead of the logbook, so nothing is saved or synced until it is closed (lib/backup.svelte.js).
   */
  browsing: false,
});

useDives(() => diveList);

/** The pass running now, if any: whoever needs the ids waits for it (readArrivals). @type {Promise<void>|null} */
let ensuring = null;
/** The dive list the last pass found nothing to assign for, or could not write: it does not run again for the same list. */
let ensuredFor = /** @type {Dive[]|null} */ (null);

/**
 * Gives every dive of the log its Benthic id (lib/dive-id.js): the ones with none, and the later one of two that share an id.
 * Never blocking, once per list of dives: the setter of `logbook.dives` starts it when a loaded list has a dive without an id
 * (or two with the same), and a pass that assigned reads the list again, saves it (the commit « Benthic ids ») and sends it
 * like an edit. A log that cannot be written (browsing an old version, a locked cloud log) is left as it is. Returns the pass
 * running, for a caller that needs the ids.
 * @returns {Promise<void>}
 */
export function ensureBenthicIds() {
  if (ensuring) return ensuring;
  if (logbook.browsing || diveList === ensuredFor) return Promise.resolve();
  const asked = diveList;
  ensuring = (async () => {
    try {
      const assigned = await assignMissingIds(BenthicCore);
      ensuredFor = asked;
      if (assigned) {
        logbook.dives = await BenthicCore.listLoadedDives();
        await persistChanges();
      }
    } catch (e) {
      ensuredFor = asked;
      console.error('Giving the dives their ids', e);
    } finally {
      ensuring = null;
    }
  })();
  return ensuring;
}

// ---- Dives that come into the logbook (task 2026-12-16-610) ----

/** What is done with the dives a download, an import or a hand entry adds (lib/trip-joins.svelte.js). @typedef {(dives: Dive[]) => Promise<unknown>} ArrivalHandler */
/** @type {ArrivalHandler|null} */
let arrivalHandler = null;

/** The dives the last download, import or hand entry added (readArrivals). @type {Dive[]} */
let lastArrivals = [];

/** The dives the last download, import or hand entry added, once: the next call gives none until another one. */
export function takeArrivals() {
  const out = lastArrivals;
  lastArrivals = [];
  return out;
}

/** The pieces the last file import added to the Benthic+ inventory (gearArrived); 0 without Benthic+. */
let importedPieces = 0;

/** The pieces the last file import added to the inventory, once: the next call gives 0 until another import adds some. */
export function takeImportedGear() {
  const out = importedPieces;
  importedPieces = 0;
  return out;
}

/** Sets what is done with the dives a download, an import or a hand entry adds. @param {ArrivalHandler} fn */
export function onDivesArrived(fn) {
  arrivalHandler = fn;
}

/**
 * Reads the dive list again after a download, an import or a hand entry, and hands the dives the operation added to the
 * arrival handler, once they have their Benthic ids. The list still held when it is called is the logbook before the
 * operation: a dive already in it is never handed over, whatever its trip (a dive the diver took out of a trip stays out).
 */
async function readArrivals() {
  const before = diveList;
  logbook.dives = await BenthicCore.listLoadedDives();
  // The dives the operation added, for the merge with the dives noted by hand (lib/noted-merge.svelte.js): by the core's ids,
  // which the dives already in the logbook keep.
  const held = new Set(before.map((d) => d.id));
  lastArrivals = diveList.filter((d) => !held.has(d.id));
  if (!arrivalHandler) return;
  const known = new Set(before.map((d) => d.benthicId).filter(Boolean));
  const unnamed = new Set(before.filter((d) => !d.benthicId).map((d) => d.id));
  // Downloaded and imported dives get their ids from the pass the setter has just started.
  if (ensuring) await ensuring;
  const arrived = diveList.filter((d) => d.benthicId && !known.has(d.benthicId) && !unnamed.has(d.id));
  if (!arrived.length) return;
  try {
    await arrivalHandler(arrived);
  } catch (e) {
    console.error('Placing the dives that came in', e);
  }
}

// What the kept answers of the core (lib/core-cache.js, lib/dive-preload.js) are tied to: they are read
// again once the list was read again or the sites changed.
setCacheVersions(() => untrack(() => [logbook.dives, logbook.sitesVersion]));

/**
 * One trip change (spec, section 4, "Trip"), saved and synced like a dive
 * edit; the logbook list is read again, as trips changed.
 * @param {Parameters<import('benthic-core').BenthicCorePlugin['tripAction']>[0]} options
 */
export async function tripChange(options) {
  const result = await BenthicCore.tripAction(options);
  logbook.editedTrip = result.trip ?? null;
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  await persistChanges();
  return result;
}

/**
 * Renames a cylinder type (Settings, cylinder types): the cylinders of that
 * type in the logbook too, one undoable step, saved and synced like an edit.
 * @param {string} name
 * @param {string} newName
 */
export async function renameCylinderType(name, newName) {
  const result = await BenthicCore.cylinderTypes({ action: 'rename', name, value: newName });
  invalidateCoreCache();
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  await persistChanges();
  return result;
}

/**
 * Renames a weight type in every dive of the log (one undoable step, saved and synced like an edit).
 * @param {string} name
 * @param {string} newName
 */
export async function renameWeightType(name, newName, { background = false } = {}) {
  const result = await BenthicCore.weightTypes({ action: 'rename', name, value: newName });
  invalidateCoreCache();
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  // The rename itself takes a few ms; writing the logbook (every dive of that type) takes 0.5 to 2 s on a phone with a large
  // logbook (to-do #267, measured on 2 December 2026). With `background`, the caller does not wait for the write: `saved`
  // settles when it is done.
  const saved = persistChanges();
  if (!background) await saved;
  return { ...result, saved };
}

/**
 * What deleting one of the diver's cylinder types would do to the dives: how many lose the
 * cylinder and how many keep it, with its type cleared (the dive's only cylinder, or one a gas
 * change or the pressure graph depends on). Nothing changes.
 * @param {string} name
 * @returns {Promise<import('benthic-core').CylinderTypeDeletion>}
 */
export async function previewCylinderTypeDeletion(name) {
  const result = await BenthicCore.cylinderTypes({ action: 'deletePreview', name });
  return result.deletion ?? { removed: 0, kept: 0 };
}

/**
 * Deletes one of the diver's cylinder types: the type, and its cylinders from the dives that use
 * them (one undoable step, saved and synced like an edit), except where a dive depends on one.
 * @param {string} name
 */
export async function deleteCylinderType(name) {
  const result = await BenthicCore.cylinderTypes({ action: 'delete', name });
  invalidateCoreCache();
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  await persistChanges();
  return result;
}

/** Delay before an edit is synced: the time Undo is offered (spec: "a few seconds after a change"). */
const SYNC_DELAY_MS = 5000;
/** @type {ReturnType<typeof setTimeout>|undefined} */
let syncTimer;

/**
 * Saves an edit of one dive (one undoable step): saved locally at once; with
 * automatic synchronisation, synced a few seconds later.
 * @param {number} id
 * @param {Record<string, string|number|string[]>} changes
 */
export async function saveDiveChanges(id, changes) {
  const result = await BenthicCore.editDive({ id, changes });
  invalidateCoreCache(); // the buddies, tags and site counts may have moved
  logbook.edited = { id, dive: result.dive };
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  await persistChanges();
  return result;
}

/**
 * After a change that may touch many dives (sites): the list is read again,
 * then saved and synced like an edit.
 * @param {string} undoText
 */
export async function refreshAfterChange(undoText) {
  logbook.undoText = undoText;
  logbook.redoText = '';
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  await persistChanges();
}

/**
 * Deletes a dive (one undoable step), saved and synced like an edit.
 * @param {number} id
 */
export async function deleteDive(id) {
  return deleteDives([id]);
}

/**
 * Deletes several dives in one undoable step (the logbook's selection),
 * saved and synced like an edit.
 * @param {number[]} ids
 */
export async function deleteDives(ids) {
  const result = await BenthicCore.deleteDive({ ids });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  await persistChanges();
}

/**
 * A new device logbook starts from the sample logbook: its dives go, and so do the sites they leave without a dive (the
 * sample's own), so that the new logbook is empty. Saved like an edit; nothing of it can be undone.
 * @param {number[]} ids the sample's dives
 */
export async function removeSample(ids) {
  await deleteDives(ids);
  const sites = /** @type {{ uuid: number, dives: number }[]} */ (await BenthicCore.siteQuery({ kind: 'list' }));
  const unused = sites.filter((s) => !s.dives).map((s) => s.uuid);
  if (unused.length) {
    await BenthicCore.siteAction({ action: 'delete', uuids: unused });
    invalidateCoreCache();
    logbook.sitesVersion++;
    await persistChanges();
  }
  undoCleared();
}

/**
 * Merges dives into one with the core's merge (one undoable step), saved and synced like an
 * edit. Whether the dives may be merged is `canMerge` of lib/multi-dive.js: the core merges
 * whatever it is given. The merged dive keeps the first dive's number.
 * @param {number[]} ids
 * @returns {Promise<number>} the merged dive's id (the selection after the merge)
 */
export async function mergeDives(ids) {
  const result = await BenthicCore.mergeDives({ ids });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  await persistChanges();
  return result.list?.id ?? 0;
}

/**
 * Merges dives noted by hand with the dives a download or an import brought (task 2026-12-17-614): one undoable step for every
 * pair, saved and synced like an edit. The merged dive keeps the noted dive's number, site, buddies, notes, trip and Benthic id
 * (its photos follow), and takes the measurements of the other (lib/noted-merge.js).
 * @param {{ noted: number, measured: number }[]} pairs core ids
 */
export async function mergeNotedDives(pairs) {
  const result = await BenthicCore.mergeNotedDives({ ids: pairs.flatMap((p) => [p.noted, p.measured]) });
  invalidateCoreCache();
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  await persistChanges();
}

/**
 * The same changes on several dives, one undoable step (« Modifier ensemble »), saved and
 * synced like an edit. `changes` is built by `multiEditChanges` of lib/multi-dive.js.
 * @param {number[]} ids
 * @param {Record<string, string|number|string[]>} changes
 * @param {number|null} [openId] the dive open in the detail pane (tablet), refreshed when it is one of them
 */
export async function editDivesTogether(ids, changes, openId = null) {
  const result = await BenthicCore.editDives({ ids, changes });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  // The dive open in the detail pane (tablet), if it was one of them, shows its new values.
  if (openId !== null && ids.includes(openId)) logbook.edited = { id: openId, dive: await BenthicCore.getDive({ id: openId }) };
  await persistChanges();
}

/**
 * « Décaler la date et l'heure »: the start of the dives moves by `seconds` (negative: earlier), one undoable step (the
 * core's ShiftTime), saved and synced like an edit. `shiftSeconds` and the preview are in lib/time-shift.js. When the shift
 * leaves the numbers out of date order, a second step renumbers them (chronologicalRenumber).
 * @param {number[]} ids
 * @param {number} seconds
 * @returns {Promise<number>} the undoable steps made (1, or 2 with the renumbering)
 */
export async function shiftDives(ids, seconds) {
  const result = await BenthicCore.shiftTime({ ids, seconds });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  // A dive moved past another leaves the numbers out of date order: they follow the dates again (a second undoable step).
  const plan = chronologicalRenumber(logbook.dives);
  if (plan.ids.length) await renumberDivesTo(plan.ids, plan.numbers);
  else await persistChanges();
  return plan.ids.length ? 2 : 1;
}

/**
 * Renumbers dives in date order from `start` (one undoable step), saved and
 * synced like an edit. No ids: all the dives, as Subsurface's Renumber dialog.
 * @param {number[]} ids
 * @param {number} start
 */
export async function renumberDives(ids, start) {
  const result = await BenthicCore.renumberDives({ ids, start });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  await persistChanges();
}

/**
 * "Renuméroter la plongée": dive `id` takes number `target`, and the dives in
 * between shift by one so that numbers stay unique and without gaps (spec,
 * section 4, "Dive detail"). Moving dive n to a smaller m: dives m to n−1 go
 * up by one; to a larger m: dives n+1 to m go down by one; a number beyond
 * the last dive becomes the last number. An unnumbered dive is inserted: the
 * dives from m on go up by one.
 * @param {number} id
 * @param {number} target
 * @returns {{ ids: number[], numbers: number[], shifted: { from: number, to: number, by: number }|null, number: number }}
 */
export function renumberShiftPlan(id, target) {
  const dive = logbook.dives.find((d) => d.id === id);
  const numbered = logbook.dives.filter((d) => d.number > 0);
  const last = numbered.reduce((max, d) => Math.max(max, d.number), 0);
  const n = dive?.number ?? 0;
  const m = Math.max(1, Math.min(Math.round(target), n > 0 ? last : last + 1));
  const targetTaken = numbered.some((d) => d.id !== id && d.number === m);
  /** @type {number[]} */
  const ids = [id];
  /** @type {number[]} */
  const numbers = [m];
  /** @type {{ from: number, to: number, by: number }|null} */
  let shifted = null;
  if (n > 0 && m < n) shifted = { from: m, to: n - 1, by: 1 };
  else if (n > 0 && m > n) shifted = { from: n + 1, to: m, by: -1 };
  else if (n === 0 && m <= last && targetTaken) shifted = { from: m, to: last, by: 1 };
  if (shifted) {
    const { from, to, by } = shifted;
    for (const d of numbered)
      if (d.id !== id && d.number >= from && d.number <= to) {
        ids.push(d.id);
        numbers.push(d.number + by);
      }
    if (ids.length === 1) shifted = null;
  }
  return { ids, numbers, shifted, number: m };
}

/**
 * Gives each dive its own number (one undoable step, as Subsurface's
 * RenumberDives), saved and synced like an edit.
 * @param {number[]} ids
 * @param {number[]} numbers
 */
export async function renumberDivesTo(ids, numbers) {
  const result = await BenthicCore.renumberDives({ ids, start: 0, numbers });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  await persistChanges();
}

/**
 * The dives that a new dive logged in the middle of the logbook pushes down:
 * that dive and every later one, and the number the first one should take
 * (the previous dive's number plus one, 1 for the first dive of the log).
 * @param {number} id the new dive
 * @returns {{ ids: number[], start: number }|null} null if the dive is not in the logbook
 */
export function renumberPlanFrom(id) {
  const sorted = [...logbook.dives].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const i = sorted.findIndex((d) => d.id === id);
  if (i < 0) return null;
  return { ids: sorted.slice(i).map((d) => d.id), start: (sorted[i - 1]?.number ?? 0) + 1 };
}

/**
 * Logs a dive by hand (one undoable step), saved and synced like an edit.
 * @param {Record<string, string|number|string[]>} fields
 * @returns {Promise<number>} the new dive's identifier
 */
export async function addDive(fields) {
  const result = await BenthicCore.createDive({ fields: { benthicId: newId(), ...fields } });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  await readArrivals();
  await persistChanges();
  return result.list?.id ?? 0;
}

/**
 * Saves a plan as a planned dive, or replaces one (one undoable step), saved
 * and synced like an edit. The dive list does not show planned dives.
 * @param {import('benthic-core').PlanRequest} request
 * @param {number} [replaceId]
 * @param {string} [title] kept with the plan; empty for none
 */
export async function savePlan(request, replaceId = 0, title = '') {
  const result = await BenthicCore.savePlan({ request, replaceId, title });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  await persistChanges();
  // The plan is not in the dive list: the pass looks at the whole log.
  ensuredFor = null;
  void ensureBenthicIds();
  return result.list?.id ?? 0;
}

/**
 * Imports a file chosen by the diver (one undoable step), saved and synced
 * like an edit. Errors keep the core's code (IMPORT_FAILED, NO_DIVES,
 * NO_NEW_DIVES) for the message. A .zip holding .fit files (Garmin Connect's « Export
 * Original ») gives each .fit to the core, which cannot read them inside the archive.
 * @param {File} file
 * @returns {Promise<number>} the number of dives added to the logbook
 */
export function importFile(file) {
  // One progress screen from the copy to the end of the import (lib/import-progress.js, components/FileImportScreen.svelte).
  return importProgress.session(['copy', 'import', 'save'], file.name, async () => (await stageForImport(file))(), importedFile(file));
}

/** What the progress screen of a dive file shows on its card. @param {File} file @param {number} [dives] when counted before */
export function importedFile(file, dives = 0) {
  return { name: file.name, size: file.size, dives };
}

/**
 * The first part of importFile, inside its progress flow: the file copied into the app's cache (« Lecture du fichier », the one
 * part that writes nothing anywhere), and the import that brings it into the open logbook, to run once the logbook is there (the
 * first launch copies the file before it makes the logbook, so that « Annuler » during the copy leaves nothing).
 * @param {File} file
 * @returns {Promise<() => Promise<number>>} the import: the dives added
 */
export async function stageForImport(file) {
  // The progress screen names the format from the content (a MacDive export is a .xml too).
  await identifyImport(importProgress, file.name, blobReader(file));
  if (isZipName(file.name) && file.size <= MAX_ZIP_BYTES) {
    const fits = await fitFilesInZip(new Uint8Array(await file.arrayBuffer()));
    if (fits.length) return () => importFits(fits);
  }
  const gearRead = await gearOf(file);
  file = await macDiveInImperial(file);
  // The file goes to the app's cache in pieces and the core reads it there: a logbook is never one string
  // (the plugin's bridge and the Android Java heap cannot hold 100 MB).
  importProgress.phase('copy', file.size);
  const staged = await stageFile(BenthicCore, file, undefined, importProgress.reporter('copy'));
  return async () => {
    const added = await importData(file.name, { path: staged.path });
    await gearArrived([gearRead]);
    return added;
  };
}

/**
 * The gear a dive file lists (lib/gear-import.js), read from the file as the diver chose it, before the core reads it: the core
 * keeps none. Read only for a Benthic+ account, the only one whose inventory takes it.
 * @param {File} file
 * @returns {Promise<import('./gear-import.js').GearRead|null>}
 */
async function gearOf(file) {
  if (!mayHoldGear(file.name) || file.size > MAX_GEAR_FILE_BYTES || !isSubscriber()) return null;
  try {
    return readGear(file.name, await file.text());
  } catch (e) {
    console.error('Reading the gear of an imported file', e);
    return null;
  }
}

/** The gear of the files just imported into the Benthic+ inventory (lib/inventory.svelte.js `importGear`). @param {(import('./gear-import.js').GearRead|null)[]} reads */
async function gearArrived(reads) {
  importedPieces = 0;
  const dives = reads.flatMap((r) => r?.dives ?? []);
  if (!dives.length || !isSubscriber()) return;
  const { importGear } = await import('./inventory.svelte.js');
  importedPieces = (await importGear({ dives })).pieces;
}

/** A MacDive export in « Canadian » units, rewritten so that Subsurface reads its feet and psi (lib/macdive-units.js). */
const MAX_MACDIVE_BYTES = 64 * 1024 * 1024;

/** @param {File} file @returns {Promise<File>} */
async function macDiveInImperial(file) {
  if (!/\.xml$/i.test(file.name) || file.size > MAX_MACDIVE_BYTES) return file;
  if (!isCanadianMacDive(await file.slice(0, MACDIVE_HEAD_BYTES).text())) return file;
  return new File([canadianToImperial(await file.text())], file.name, { type: file.type });
}

/**
 * Several files chosen together, imported as one undoable step: a Suunto app .json and the .fit
 * with the same base name give one dive, the other files are read on their own. One file goes
 * through importFile, unchanged.
 * @param {File[]} files
 * @returns {Promise<number>} the number of dives added to the logbook
 */
export async function importFiles(files) {
  if (files.length === 1) return importFile(files[0]);
  // Small files travel together (a Suunto .json and its .fit are read as one dive); a big one cannot, it goes alone.
  if (files.reduce((n, f) => n + f.size, 0) > MAX_TOGETHER_BYTES) {
    let added = 0;
    let pieces = 0;
    for (const file of files) {
      added += await importFile(file);
      pieces += takeImportedGear();
    }
    importedPieces = pieces;
    return added;
  }
  const before = logbook.dives.length;
  const gearReads = await Promise.all(files.map(gearOf));
  const result = await BenthicCore.importDivesFiles({ files: await importPayload(await Promise.all(files.map(macDiveInImperial))) });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  await readArrivals();
  logbook.sitesVersion++;
  await persistChanges();
  await gearArrived(gearReads);
  return Math.max(0, logbook.dives.length - before);
}

/** Files chosen together travel in one call (as base64) up to this many bytes in all; above, one import each. */
const MAX_TOGETHER_BYTES = 6 * 1024 * 1024;

/**
 * The .fit files taken out of a .zip, one import each. The dives added are counted together; an
 * error is reported only when none was added (« Annuler » then undoes the last file's dives).
 * @param {{ name: string, data: Uint8Array }[]} fits
 * @returns {Promise<number>}
 */
async function importFits(fits) {
  let added = 0;
  /** @type {unknown} */
  let failure = null;
  for (const fit of fits) {
    try {
      added += await importData(fit.name, toBase64(fit.data));
    } catch (e) {
      if (isCancelled(e)) throw e;
      failure = e;
    }
  }
  if (!added && failure) throw failure;
  return added;
}

/**
 * « Annuler » pressed while the core was importing a dive file: its one undoable step is undone and nothing is saved, so the
 * logbook is as it was (on screen, in its file and in the account). Ends the flow with CANCELLED.
 * @returns {Promise<never>}
 */
async function dropCancelledImport() {
  const undone = await BenthicCore.undo({ redo: false });
  invalidateCoreCache();
  logbook.undoText = undone.undo;
  logbook.redoText = '';
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  throw new Error(CANCELLED);
}

/**
 * The same import from a file already in the cache (a file another app sent, lib/open-link.js) or from small contents.
 * @param {string} name the file's name; the core reads the format from its extension
 * @param {string|{ path: string }} data base64 contents (a small file), or the staged file the core reads where it is
 *   (a logbook; it is deleted after the import)
 * @param {import('./import-progress.js').ImportFile|null} [file] a dive file the diver brought (shared with the app): its
 *   progress screen instead of the line
 * @returns {Promise<number>} the number of dives added to the logbook
 */
export function importData(name, data, file = null) {
  return importProgress.session(['import', 'save'], name, async () => {
    // A count left by an import whose message was not shown is not this one's.
    importedPieces = 0;
    if (file) importProgress.describe(file);
    if (typeof data !== 'string') await identifyImport(importProgress, name, stagedReader(BenthicCore, data.path));
    const before = logbook.dives.length;
    // The core reports nothing inside the import but the pieces of a big UDDF file: else the segment is indeterminate. On the
    // progress screen of a dive file, « Annuler » stays during the core's import: what it added is undone once it returns.
    const screen = !!importProgress.state.file;
    try {
      importProgress.phase('import', 0, screen);
    } catch (e) {
      if (typeof data !== 'string') await BenthicCore.discardImport({ path: data.path }).catch(() => {});
      throw e;
    }
    const result = await BenthicCore.importDives(typeof data === 'string' ? { name, data } : { name, path: data.path });
    if (importProgress.cancelled) await dropCancelledImport();
    importProgress.phase('save');
    logbook.undoText = result.undo;
    logbook.redoText = result.redo ?? '';
    await readArrivals();
    logbook.sitesVersion++;
    await persistChanges();
    return Math.max(0, logbook.dives.length - before);
  });
}

/**
 * The files of a divelogs.de download added to the open logbook (the empty logbook's « Télécharger depuis divelogs.de »),
 * one undoable step each, without the import line: the progress screen draws the step's own bar. `import` adds one file
 * and gives the dives it added; `finish` reads the list again and saves once, after the last file (or a failure).
 * @param {string} name the files' name; the core reads the format from its extension
 */
export function quietImporter(name) {
  let count = logbook.dives.length;
  let changed = false;
  return {
    /** @param {string} path a staged file the core reads where it is (and deletes) */
    async import(path) {
      const result = await BenthicCore.importDives({ name, path });
      changed = true;
      logbook.undoText = result.undo;
      logbook.redoText = result.redo ?? '';
      const after = result.list?.dives ?? count;
      const added = Math.max(0, after - count);
      count = after;
      return added;
    },
    async finish() {
      if (!changed) return;
      logbook.dives = await BenthicCore.listLoadedDives();
      logbook.sitesVersion++;
      await persistChanges();
    },
  };
}

/**
 * A CSV file with the column mapping the diver chose (components/CsvImportDialog.svelte, task 2026-11-16-224):
 * the core's CSV import, one undoable step, saved and synced like any import. The files are staged in the app's
 * cache for the call and discarded after it.
 * @param {File} file
 * @param {import('benthic-core').CsvParams} params the mapping (lib/csv-import.js, buildParams)
 * @param {File|null} [companion] Poseidon MkVI: the .txt of the same dive
 * @returns {Promise<number>} the number of dives added to the logbook
 */
export function importCsvFile(file, params, companion = null) {
  return importProgress.session(['import', 'save'], file.name, () => csvImport(file, params, companion), importedFile(file));
}

/** importCsvFile inside its progress flow. @param {File} file @param {import('benthic-core').CsvParams} params @param {File|null} companion */
async function csvImport(file, params, companion) {
  const before = logbook.dives.length;
  importProgress.phase('import', 0, true);
  const result = await runCsvImport(
    {
      stage: async (f) => (await stageFile(BenthicCore, f)).path,
      discard: (path) => BenthicCore.discardImport({ path }),
      importCsv: (o) => BenthicCore.importCsv(o),
    },
    { file, companion, params, dryRun: false },
  );
  if (importProgress.cancelled) await dropCancelledImport();
  importProgress.phase('save');
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  await readArrivals();
  logbook.sitesVersion++;
  await persistChanges();
  return Math.max(0, logbook.dives.length - before);
}

/**
 * A dive or a plan received by QR code (lib/qr-receive.svelte.js): its .ssrf text goes through the
 * core's import, as a normal dive of the logbook (new number), one undoable step, saved and synced
 * like any import.
 * @param {string} xml
 * @returns {Promise<{id: number, added: number}>} the first dive added (0 if none) and how many
 */
export async function importReceived(xml) {
  const bytes = new TextEncoder().encode(xml);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const before = logbook.dives.length;
  const result = await BenthicCore.importDives({ name: 'benthic-qr.ssrf', data: btoa(binary) });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  await readArrivals();
  logbook.sitesVersion++;
  await persistChanges();
  return { id: result.list?.id ?? 0, added: Math.max(0, logbook.dives.length - before) };
}

/** Dives logged on this device without an account (0 when none, or unreadable). */
export async function deviceDiveCount() {
  // The demo logbook is never offered to an account (task 2026-11-16-224).
  if (storedDemo(deviceStore)) return 0;
  try {
    return (await BenthicCore.deviceLog({ action: 'count' })).count;
  } catch (e) {
    console.error('Device dives', e);
    return 0;
  }
}

/**
 * Adds the dives logged on this device without an account to the account's
 * logbook: one undoable step, saved and synced like an import.
 * @returns {Promise<number>} the number of dives added
 */
export async function importDeviceDives() {
  if (storedDemo(deviceStore)) throw new Error('NO_DIVES');
  const before = logbook.dives.length;
  const result = await BenthicCore.deviceLog({ action: 'import' });
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  await persistChanges();
  return Math.max(0, logbook.dives.length - before);
}

/**
 * After a download from a dive computer (BenthicCore.downloadDives): the
 * new dives are one undoable step already made by the core; it is saved and
 * synced like an edit. The remembered computers, updated by the core after
 * every attempt as Subsurface does, are kept on this device.
 * @param {import('benthic-core').DownloadResult|null} result null after a failed attempt
 */
export async function afterDownload(result) {
  try {
    logbook.prefs = await prefsAfterLoad();
    if (logbook.prefs.diveComputerList) keepDiveComputers(logbook.prefs.diveComputerList);
  } catch (e) {
    console.error('Reading the remembered dive computers', e);
  }
  // Release edition: the computer enters the equipment inventory the first time it is downloaded from
  // (task 2026-11-17-267). Imported after the dives, so that the logbook's list of computers is up to date.
  const noteComputer = result && isRelease ? () => import('./inventory.svelte.js').then((m) => m.noteDownloadedComputer(result, isSubscriber())) : null;
  if (!result?.downloaded) {
    await noteComputer?.();
    return;
  }
  logbook.undoText = result.undo;
  logbook.redoText = '';
  await readArrivals();
  logbook.sitesVersion++;
  await persistChanges();
  await noteComputer?.();
}

/**
 * After each sync of the cloud log: the conflicts Subsurface's merge left,
 * if any (read only).
 */
async function readConflicts() {
  if (!logbook.email) return;
  try {
    const found = await BenthicCore.syncConflicts();
    logbook.conflict = found.conflict ? found : null;
  } catch (e) {
    console.error('Reading the sync conflicts', e);
  }
}

/** A choice just made and not sent yet: its snackbar can still take it back. */
let choiceHeld = false;

/**
 * The diver's choices for a sync conflict, dive by dive (by file path of the
 * git log): one new commit on this device. Nothing is sent before
 * sendConflictChoice().
 * @param {Record<string, 'device'|'cloud'>} choices
 */
export async function resolveConflict(choices) {
  await BenthicCore.resolveConflicts({ choices });
  choiceHeld = true;
  logbook.conflict = null;
  logbook.conflictLater = false;
  undoCleared();
  logbook.dives = await BenthicCore.listLoadedDives();
  await countPending();
}

/** "Plus tard": the dialog closes, the diver stays where they were; sync stays paused. */
export function postponeConflict() {
  logbook.conflictLater = true;
}

/** The status row of the Carnet or the sync card of the side menu: the dialog again. */
export function reopenConflict() {
  logbook.conflictLater = false;
}

/** The snackbar is gone: the choice is sent, like an edit. */
export async function sendConflictChoice() {
  choiceHeld = false;
  await persistChanges();
}

/** "Annuler": the conflict as it was, and its dialog again. */
export async function cancelConflictChoice() {
  choiceHeld = false;
  await BenthicCore.cancelConflictResolution();
  logbook.dives = await BenthicCore.listLoadedDives();
  await readConflicts();
  await countPending();
}

/** Undoes the last edit, saved and synced the same way. */
/**
 * Undoes the last change, or applies again the last one undone (`redo`).
 * @param {boolean} [redo]
 */
export async function undoLastChange(redo = false) {
  const result = await BenthicCore.undo({ redo });
  invalidateCoreCache();
  if (result.dive) logbook.edited = { id: result.dive.id, dive: result.dive };
  if (result.list) {
    logbook.dives = await BenthicCore.listLoadedDives();
    logbook.sitesVersion++;
  }
  if (result.trip) {
    logbook.editedTrip = result.trip;
    logbook.dives = await BenthicCore.listLoadedDives();
  }
  if (result.site) {
    logbook.dives = await BenthicCore.listLoadedDives();
    logbook.sitesVersion++;
  }
  // An undone or redone rename of a cylinder type: the added type's file follows.
  if (result.cylinderTypes) import('./cylinder-type-library.svelte.js').then((m) => m.followCoreTypes(result.cylinderTypes.types)).catch((e) => console.error('Cylinder types', e));
  logbook.undoText = result.undo;
  logbook.redoText = result.redo ?? '';
  await persistChanges();
  return result;
}

async function persistChanges() {
  await BenthicCore.saveLocal();
  await countPending();
  clearTimeout(syncTimer);
  // With a conflict waiting, the automatic sync that would run only brings the dialog back (syncEdits).
  if (logbook.email && autoSyncing() && !choiceHeld) syncTimer = setTimeout(syncEdits, SYNC_DELAY_MS);
}

/**
 * After the core restored a version of the logbook (or of a dive) as a new commit and read the log again: the list is read
 * again, the undo history is gone, and the commit is sent like any saved change.
 */
export async function afterRestore() {
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  invalidateCoreCache();
  undoCleared();
  await persistChanges();
}

/**
 * Opens an earlier version of the logbook read only (the core's `history('open')`); the dives of the version are returned.
 * Close it with `closeVersion`.
 * @param {string} commit
 * @returns {Promise<Dive[]>}
 */
export async function openVersion(commit) {
  clearTimeout(syncTimer);
  logbook.browsing = true;
  try {
    return await BenthicCore.history('open', [commit]);
  } catch (e) {
    await closeVersion();
    throw e;
  }
}

/** Closes the version opened read only: the core reads the logbook again. */
export async function closeVersion() {
  if (!logbook.browsing) return;
  try {
    const cached = await BenthicCore.history('close');
    if (cached.dives) logbook.dives = cached.dives;
    logbook.sitesVersion++;
    invalidateCoreCache();
    undoCleared();
  } finally {
    logbook.browsing = false;
  }
  await countPending();
}

/** The core's undo history was emptied (a load): no "Undo" may be offered any more. */
function undoCleared() {
  logbook.undoText = '';
  logbook.redoText = '';
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('bc-undo-cleared'));
}

/**
 * The outcome of a sync, for the message after "Sync": done; offline
 * (the server did not answer); failed (it answered, the exchange stopped).
 * @typedef {'done'|'offline'|'failed'} SyncOutcome
 */

/**
 * Synchronisation is always automatic; this tells whether it may run now: the connection allows it
 * (« Seulement sur Wi-Fi ou câble », lib/sync-network.svelte.js) and no older version is being browsed.
 */
export function autoSyncing() {
  // The desktop app without the right to it (task 2026-11-27-414): the logbook is read only, nothing is sent.
  return syncAllowedOnThisNetwork() && !logbook.browsing && !desktopReadOnly();
}

/**
 * Sends the saved edits (automatic synchronisation).
 * @returns {Promise<SyncOutcome>}
 */
async function syncEdits() {
  // A version opened read only holds the core: nothing is sent from it.
  if (logbook.browsing) return /** @type {SyncOutcome} */ ('failed');
  // Paused while a conflict waits for the diver: a sync attempt brings its dialog
  // back ("Plus tard" lasts until the next attempt), and nothing is sent.
  if (logbook.conflict) {
    logbook.conflictLater = false;
    return /** @type {SyncOutcome} */ ('failed');
  }
  // Also paused while the choice can be taken back.
  if (choiceHeld) return /** @type {SyncOutcome} */ ('failed');
  logbook.syncProgress = null;
  logbook.sync = 'syncing';
  /** @type {SyncOutcome} */
  let outcome = 'failed';
  try {
    const status = await BenthicCore.syncChanges();
    // The sync does not say which commit the log is now at: the push channel will find out by syncing.
    knownHead = '';
    if (status.reloaded) {
      // The cloud brought changes: the merged log was read again, its dives
      // are new objects and the undo history is gone (lib/undo.js).
      logbook.dives = await BenthicCore.listLoadedDives();
      logbook.sitesVersion++;
      undoCleared();
    }
    const reached = status.status !== 'offline' && status.status !== 'stopped';
    logbook.sync = reached ? 'cloud' : 'offline';
    if (reached) markSynced();
    outcome = reached ? 'done' : status.status === 'offline' ? 'offline' : 'failed';
    if (!reached) noteFailure(status.cause === 'auth');
    if (status.status === 'merged') await readConflicts();
  } catch (e) {
    console.error('Syncing the edits', e);
    logbook.sync = 'offline';
  }
  await countPending();
  // The device tells the server what it is with each sync (task 2026-11-28-431); quiet, once a minute at most.
  void reportDevice();
  // The diver's equipment, profile and the rest follow the dives (lib/account-sync.svelte.js).
  signalAccountData('dives');
  return outcome;
}

/**
 * "bc.welcome" (the beta: "bc.welcomeBeta"): "show" after signing out, "done" once a way to start was
 * chosen, absent before the first start.
 * @returns {string|null}
 */

function readWelcomeState() {
  // The desktop's start screen and the sample logbook have no first launch: that belongs to the logbook (task 2026-11-15-173).
  if (ownLogbookWindow()) return 'done';
  try {
    // The desktop's start screen just made the logbook and the window reloaded on it (lib/desktop-first-launch.js): the first
    // launch is done.
    if (globalThis.sessionStorage?.getItem('bc.newLogbook') === '1' && deviceStore.getItem(WELCOME_KEY) !== 'done') deviceStore.setItem(WELCOME_KEY, 'done');
    // A forced stop can lose what the page wrote in its last seconds: an open document (Benthic Desktop) is past its first launch.
    if (/** @type {any} */ (globalThis).benthicDesktop?.documentActive === true && deviceStore.getItem(WELCOME_KEY) === null) deviceStore.setItem(WELCOME_KEY, 'done');
    return deviceStore.getItem(WELCOME_KEY);
  } catch {
    return 'done';
  }
}

/**
 * The first launch is shown at start unless the logbook was started before. The very first start (no value yet) counts
 * as a first launch from the first paint, so that the Logbook is never drawn before the choice is known: startApp
 * then closes it again only when an account is already configured on this device (see startApp).
 */
function readWelcome() {
  return readWelcomeState() !== 'done';
}

/** The first launch is over: the window starts again on a logbook opened from elsewhere. */
export const welcomeDone = () => writeWelcomeState('done');

/** @param {'show'|'done'} value */
function writeWelcomeState(value) {
  if (ownLogbookWindow()) return;
  try {
    deviceStore.setItem(WELCOME_KEY, value);
  } catch {
    // Not fatal: first launch may be shown again at the next start.
  }
}

/**
 * Calls sent at the very start, before the screens are built, so that the
 * core reads the device copy while the interface starts; the first load
 * takes their answers instead of asking again. The core runs the calls in the
 * order they were sent: settings, account, device copy.
 * @type {{ configure: Promise<any>, cached: Promise<any>|null, probe: Promise<any>|null }|null}
 */
let early = null;

/** Set when an account was found: lets the next start send the probe at once. */
// The beta has its own key: the alpha's hint says a Subsurface-cloud account, which the beta ignores (no probe at start).
const ACCOUNT_HINT = isRelease ? 'bc.repositoryAccount' : 'bc.cloudAccount';

/** @param {boolean} has */
function rememberAccount(has) {
  try {
    if (has) deviceStore.setItem(ACCOUNT_HINT, '1');
    else deviceStore.removeItem(ACCOUNT_HINT);
  } catch {
    // Not fatal: the probe is then sent after the account is read.
  }
}

/**
 * First thing the app does (main.js): the settings of this device go into the
 * core first, then, when this is not a first launch, the account and the
 * device copy are asked for without waiting, then startApp.
 * @returns {Promise<void>}
 */
export function boot() {
  const settingsApplied = applyDeviceSettings().then(() => mark('settings'));
  if (readWelcomeState() === 'done') {
    const configure = BenthicCore.configureCloud();
    // Without a remembered account (the beta's local logbook) the device copy of a cloud log is not asked for: the core
    // would answer « Cloud account not configured ». loadCloud asks for it itself once an account is found.
    const cached = deviceStore.getItem(ACCOUNT_HINT) ? BenthicCore.listCloudDives({ cached: true }) : null;
    let probe = null;
    try {
      // The probe runs on the plugin's network thread, not in the core's
      // order: it is sent once the account is set, or it finds none.
      if (!syncNetwork.unmeteredOnly && deviceStore.getItem(ACCOUNT_HINT)) probe = configure.then(() => BenthicCore.probeCloud());
    } catch {
      // No hint: loadCloud sends the probe.
    }
    // Answers not taken (no account here): nothing to report.
    for (const call of [configure, cached, probe]) call?.catch(() => {});
    early = { configure, cached, probe };
  }
  return settingsApplied.then(() => startApp());
}

/**
 * At start: first launch is shown on the very first start, unless a cloud
 * account is already configured on this device (development credentials);
 * otherwise the logbook is loaded.
 */
export async function startApp() {
  mark('startApp');
  // The very first start: the first launch is already on screen (readWelcome); only an account found on this device closes it.
  const firstStart = readWelcomeState() === null;
  if (logbook.welcome && !firstStart) return;
  // The desktop's start screen: no logbook is open in this window (task 2026-11-15-173).
  if (noLogbookWindow()) {
    logbook.loading = false;
    return;
  }
  if (firstStart) {
    let configured = false;
    try {
      const account = await BenthicCore.configureCloud();
      // The beta after the alpha: a Subsurface-cloud account is not opened, first launch is shown (its files stay).
      configured = account.available && !isIgnoredCloudAccount(account, isRelease);
    } catch (e) {
      console.error('Reading the cloud account', e);
    }
    if (!configured) {
      logbook.welcome = true;
      logbook.loading = false;
      return;
    }
    logbook.welcome = false;
    writeWelcomeState('done');
  }
  await loadLogbook();
}

/**
 * Signs out (spec, section 4, "Sign out"): the core closes the log and forgets
 * the account, and the credentials are forgotten. The account's device copy is
 * kept for the next sign-in, unless deleteCopy (refused while changes are not
 * sent). On the release edition's phones and tablets, without deleteCopy, the
 * app then stays open on a logbook of this device, without account
 * (lib/sign-out-keep.js): a copy of the account's logbook, or the device's own;
 * otherwise first launch is shown.
 * @param {{ deleteCopy?: boolean }} [options]
 * @returns {Promise<'welcome'|'keep'|'device'>} what is on screen after: first launch, the copy of the account's logbook,
 *   or the device's own logbook
 */
export async function signOut({ deleteCopy = false } = {}) {
  const after = await keepLogbookAtSignOut(deleteCopy);
  await BenthicCore.signOut({ deleteCopy });
  // The Benthic server's session goes too (the tokens are erased): the one of the logbook connected through it, of the account
  // shown signed in, and any session this device still holds. « Annuler la connexion » of « Quel carnet gardez-vous ? » comes
  // after the sign-in saved its session but before anything says signed in: kept, it signed the device in again as soon as
  // the device's logbook opened, and at every start (15 December 2026).
  const token = await savedSessionToken();
  if (logbook.benthicPlus || benthicPlusAccount.signedIn || token) {
    // The server ends the session and drops this device's push tokens (never waited for long, never fatal).
    await signOutPush();
    // Also when no push token was sent (the push client ends the session only then): the console must not list this device any more.
    await endDroppedSession(await savedSessionToken());
    await BenthicCore.serverSessionClear();
  }
  setBenthicPlusAccount({ signedIn: false });
  if (after === 'welcome') {
    forgetAccount(true);
    return after;
  }
  forgetAccount(false);
  try {
    await startWithoutAccount();
  } catch (e) {
    // Signed out all the same: the logbook's own error screen says what failed.
    console.error('Opening the device logbook after signing out', e);
  }
  return after;
}

/**
 * Before the core closes the account's logbook: what signing out leaves (lib/sign-out-keep.js), and for `keep` the copy of
 * the account's logbook as this device's own, written while it is still in memory. A copy that fails leaves the first
 * launch, as before: nothing is lost, the account's hidden copy is still there.
 * @param {boolean} deleteCopy
 * @returns {Promise<'welcome'|'keep'|'device'>}
 */
async function keepLogbookAtSignOut(deleteCopy) {
  const desktop = !!(/** @type {any} */ (globalThis).benthicDesktop);
  if (!isRelease || desktop || deleteCopy) return 'welcome';
  try {
    const device = await BenthicCore.deviceLog({ action: 'exists' });
    const deviceDives = device.exists ? (await BenthicCore.deviceLog({ action: 'count' })).count : 0;
    const after = afterSignOut({
      release: isRelease,
      desktop,
      deleteCopy,
      accountOpen: logbook.benthicPlus && !logbook.loading && !logbook.error,
      deviceExists: !!device.exists,
      deviceDives,
      sameAccount: sameAccount(deviceLogbookAccount(), logbook.repository),
    });
    if (after !== 'keep') return after;
    await BenthicCore.deviceLog({ action: 'keepOpen', replace: !!device.exists });
    // The copy is a logbook of its own: the next sign-in asks which one to keep.
    forgetDeviceAccount();
    return 'keep';
  } catch (e) {
    console.error('Keeping the logbook on this device', e);
    return 'welcome';
  }
}

/**
 * After the server confirmed the deletion of the account: with keepDives, the
 * dives are now the logbook of this device, which is opened; otherwise first
 * launch is shown, as after signing out.
 * @param {{ keepDives: boolean }} options
 */
export async function accountDeleted({ keepDives }) {
  forgetAccount(!keepDives);
  if (keepDives) await loadLogbook();
}

/**
 * The demo logbook is erased from this device (« Commencer mon carnet »): its dives and the sites they leave unused,
 * saved, then first launch is shown again as after signing out. The demo has no account, so nothing is sent anywhere.
 * @returns {Promise<void>}
 */
export async function eraseDemoLogbook() {
  // Only this device's own logbook: an account's logbook is never touched, whatever the stored flag says.
  if (logbook.email) throw new Error('NOT_DEMO');
  const ids = logbook.dives.map((d) => d.id);
  if (ids.length) await BenthicCore.deleteDive({ ids });
  const sites = /** @type {{ uuid: number }[]} */ (await BenthicCore.siteQuery({ kind: 'list' }));
  if (sites.length) await BenthicCore.siteAction({ action: 'delete', uuids: sites.map((x) => x.uuid) });
  await BenthicCore.saveLocal();
  undoCleared();
}

/**
 * « Remplacer ce carnet » (decided on 18 November 2026): the logbook of this device becomes the file's. Only a device
 * logbook: an account's logbook (cloud, git, Benthic+ server) is never touched, because removing its dives would be
 * sent to the shared log. The dives of the file are brought in after the current ones are removed; if that fails, the
 * current logbook is put back from a copy taken first, so a bad file never leaves the device without its logbook.
 * @param {string} name the new logbook's name (kept as its label on this device)
 * @param {string|{ path: string }} data the file: a staged file (a Subsurface `.ssrf` in the app's cache, read by the core where
 *   it is), or its contents in base64 for a small one
 * @param {string} fileName the file's name; the core reads the format from its extension
 * @returns {Promise<number>} the dives of the new logbook
 */
export async function replaceDeviceLogbook(name, data, fileName) {
  if (logbook.email || logbook.benthicPlus || logbook.repository) throw new Error('NOT_REPLACEABLE');
  const ids = logbook.dives.map((d) => d.id);
  // The copy taken first is a file in the app's cache, written by the core: it never goes through the bridge as a string.
  importProgress.phase('import');
  const backup = ids.length ? (await BenthicCore.exportDives({ ids, format: 'ssrf', anonymize: false, name: 'replaced-logbook.ssrf', stage: true })).path ?? '' : '';
  await wipeDeviceLogbook();
  try {
    await BenthicCore.importDives(typeof data === 'string' ? { name: fileName, data } : { name: fileName, path: data.path });
    const dives = await BenthicCore.listLoadedDives();
    if (!dives.length) throw new Error('NO_DIVES');
  } catch (e) {
    await wipeDeviceLogbook();
    if (backup) await BenthicCore.importDives({ name: 'replaced-logbook.ssrf', path: backup });
    logbook.dives = await BenthicCore.listLoadedDives();
    logbook.sitesVersion++;
    await BenthicCore.saveLocal();
    undoCleared();
    throw e;
  }
  if (backup) await BenthicCore.discardImport({ path: backup }).catch(() => {});
  importProgress.phase('save');
  await BenthicCore.saveLocal();
  undoCleared();
  logbook.dives = await BenthicCore.listLoadedDives();
  logbook.sitesVersion++;
  await setLogbookName(name).catch(() => {}); // not fatal
  return logbook.dives.length;
}

/**
 * « Nouveau carnet » and « Importer un carnet… » of the logbook's menu (task 2026-12-07-535): the open logbook is replaced in
 * place, on this device or in the Benthic+ account (one more commit of its repository, the previous version kept by
 * « Sauvegarde et restauration »; the account's other data is not touched). See replaceLogbookContents.
 * @param {(() => Promise<unknown>)|null} bring the import into the emptied logbook; null for an empty logbook
 * @returns {Promise<number>} the dives of the new logbook
 */
export async function replaceOpenLogbook(bring) {
  clearTimeout(syncTimer);
  try {
    return await replaceLogbookContents({ core: BenthicCore, bring, save: persistChanges });
  } finally {
    logbook.dives = await BenthicCore.listLoadedDives();
    logbook.sitesVersion++;
    invalidateCoreCache();
    undoCleared();
  }
}

/** Every dive and every site of the open logbook is removed (the core's undoable steps; the caller drops the history). */
async function wipeDeviceLogbook() {
  const ids = (await BenthicCore.listLoadedDives()).map((d) => d.id);
  if (ids.length) await BenthicCore.deleteDive({ ids });
  const sites = /** @type {{ uuid: number }[]} */ (await BenthicCore.siteQuery({ kind: 'list' }));
  if (sites.length) await BenthicCore.siteAction({ action: 'delete', uuids: sites.map((x) => x.uuid) });
}

/** First launch is shown again: the logbook on screen is gone (the demo was erased). */
export function showFirstLaunchAgain() {
  forgetAccount(true);
}

/** @param {boolean} showWelcome */
function forgetAccount(showWelcome) {
  logbook.preview = null;
  saveSnapshot(null);
  clearDetailSnapshot();
  logbook.dives = [];
  logbook.email = '';
  logbook.mode = 'cloud';
  logbook.repository = '';
  logbook.benthicPlus = false;
  logbook.server = '';
  logbook.sync = 'local';
  logbook.pending = 0;
  logbook.pendingByDive = {};
  logbook.lastSync = null;
  logbook.lastCheck = null;
  logbook.welcome = showWelcome;
  try {
    deviceStore.removeItem('bc.lastSync');
    deviceStore.removeItem('bc.lastCheck');
  } catch {
    // Not fatal.
  }
  if (showWelcome) writeWelcomeState('show');
}

/** First launch, "Start without an account": the logbook of this device. */
export function startWithoutAccount() {
  logbook.welcome = false;
  writeWelcomeState('done');
  return loadLogbook();
}

/**
 * Alpha first launch on a phone, after signing in: the account's logbook is downloaded while first launch
 * stays open on its download screen (`logbook.firstDownload` says where it is); it closes when the logbook is
 * there. The result is false when the download failed or was cancelled: first launch stays open.
 * @param {() => boolean} [cancelled] true once the diver cancelled (the account was signed out)
 * @returns {Promise<boolean>}
 */
export async function downloadAccountLogbook(cancelled = () => false) {
  logbook.firstDownload = { progress: null, n: 0, total: 0 };
  logbook.lastSync = null;
  logbook.lastCheck = null;
  try {
    await loadLogbook({ force: true });
    if (cancelled()) {
      logbook.error = null;
      return false;
    }
    if (logbook.error) return false;
    logbook.welcome = false;
    writeWelcomeState('done');
    return true;
  } finally {
    logbook.firstDownload = null;
  }
}

/**
 * Signed in, or a new account with its first logbook: first launch closes
 * and the logbook of the account is loaded (its credentials are stored).
 */
export function accountReady() {
  logbook.welcome = false;
  writeWelcomeState('done');
  logbook.lastSync = null;
  logbook.lastCheck = null;
  return loadLogbook();
}

/**
 * The logbook now lives in another git repository (Account, "Modifier le
 * dépôt"): what was shown belongs to the previous one, the new one is loaded.
 */
export function repositoryChanged() {
  logbook.preview = null;
  saveSnapshot(null);
  clearDetailSnapshot();
  logbook.dives = [];
  logbook.pending = 0;
  logbook.pendingByDive = {};
  logbook.conflict = null;
  clearFailure();
  logbook.lastSync = null;
  logbook.lastCheck = null;
  try {
    deviceStore.removeItem('bc.lastSync');
    deviceStore.removeItem('bc.lastCheck');
  } catch {
    // Not fatal.
  }
  return loadLogbook({ force: true });
}

/**
 * "Sync". A logbook already shown: the exchange of the
 * automatic synchronisation (send, fetch, merge; read again only when the
 * cloud brought changes), so that only the status line moves, not the list
 * nor the menu (to-do #2). Otherwise (no copy yet, an error): the full load.
 */
export async function syncNow() {
  if (!logbook.email || logbook.loading || logbook.error || logbook.sync === 'syncing') {
    if (logbook.sync === 'syncing') return /** @type {SyncOutcome} */ ('failed');
    await loadLogbook({ force: true });
    return /** @type {SyncOutcome} */ (logbook.error ? 'failed' : logbook.sync === 'offline' ? 'offline' : 'done');
  }
  clearTimeout(syncTimer);
  return syncEdits();
}

/**
 * The commit of the dives' branch the shown logbook was read from, when it is known ('' after a sync, which does not
 * say). Kept here so that nothing has to ask the core: `listCloudDives({ cached: true })` reads the whole log again
 * and gives every dive a new id, which left the list on screen pointing at dives the core no longer had.
 */
let knownHead = '';

/**
 * The head of the dives' branch this device has, as last known (no core call, no network): the push channel compares
 * it with the server's. Unknown ('') means « sync to find out »: a fetch, and nothing read again when nothing changed.
 */
export async function divesLocalHead() {
  if (!logbook.email || logbook.browsing) return '';
  return knownHead;
}

/**
 * The server says the dives' branch moved (push channel, lib/push-sync.svelte.js): the exchange of the automatic sync, when
 * it may run now. `busy` when a load or a sync is running (the channel asks again shortly).
 * @returns {'started'|'busy'|undefined}
 */
export function syncFromPush() {
  if (!logbook.email || logbook.error || logbook.welcome || !logbook.benthicPlus || !autoSyncing()) return undefined;
  if (logbook.loading || logbook.sync === 'syncing') return 'busy';
  void syncNow();
  return 'started';
}

/**
 * Edits of each dive in the messages of the pending commits. Subsurface's
 * commit message lists the edit texts ("Edit notes [#12]", "(undo) Edit
 * tags [#12]"); a dive without a number is shown by its date ("[@…]") and
 * is not matched here.
 * @param {{ message: string }[]} commits
 */
export function pendingFields(commits) {
  /** @type {Record<number, string[]>} */
  const byDive = {};
  const edit = /Edit (notes|suit|rating|visibility|wavesize|current|surge|chill|buddies|dive guide|tags|dive site|dive) \[#(\d+)\]/g;
  for (const c of commits) {
    for (const m of c.message.matchAll(edit)) {
      const n = Number(m[2]);
      const field = m[1] === 'dive guide' ? 'diveguide' : m[1] === 'dive site' ? 'site' : m[1];
      byDive[n] ??= [];
      if (!byDive[n].includes(field)) byDive[n].push(field);
    }
  }
  return byDive;
}

async function countPending() {
  try {
    const commits = await BenthicCore.pendingChanges();
    logbook.pending = commits.length;
    logbook.pendingByDive = pendingFields(commits);
  } catch (e) {
    console.error('Counting the changes not sent', e);
  }
}

// Offline: sending starts by itself when the network is back (spec, section 6).
if (typeof window !== 'undefined') {
  // The same when started offline or with nothing pending: the logbook leaves
  // "offline" by exchanging with the server, whatever woke it (the WebView's
  // 'online' event, the Network plugin, the app coming back to the front).
  let reconnecting = false;
  // The network came back while a load or a sync was still running: the exchange
  // is made as soon as the logbook is shown as offline.
  let wanted = false;
  const reconnect = async () => {
    if (reconnecting) return;
    // Metered link with « Seulement sur Wi-Fi ou câble »: nothing automatic; onSyncAllowedAgain sends what waited.
    if (!autoSyncing()) return;
    if (!shouldReconnect(logbook)) {
      wanted = logbook.loading || logbook.sync === 'syncing';
      return;
    }
    wanted = false;
    reconnecting = true;
    try {
      await syncNow();
    } finally {
      reconnecting = false;
    }
  };
  window.addEventListener('online', reconnect);
  Network.addListener('networkStatusChange', (/** @type {{ connected: boolean }} */ s) => {
    if (s.connected) reconnect();
  }).catch((/** @type {unknown} */ e) => console.error('Network status', e));
  CapacitorApp.addListener('resume', async () => {
    try {
      const s = await Network.getStatus();
      if (s.connected) reconnect();
    } catch {
      reconnect();
    }
  }).catch((/** @type {unknown} */ e) => console.error('App resume', e));
  // Safety net for a missed event: while the logbook is offline or a gain came
  // during a load, the connection is read again every few seconds.
  setInterval(async () => {
    if (!wanted && logbook.sync !== 'offline') return;
    try {
      const s = await Network.getStatus();
      if (s.connected && (wanted || !logbook.syncFailure)) reconnect();
    } catch {
      /* no plugin: the events above are all there is */
    }
  }, 5000);
  // The metered link went away: what waited goes now.
  onSyncAllowedAgain(() => {
    if (logbook.email && logbook.pending && logbook.sync !== 'syncing' && logbook.sync !== 'offline') syncEdits();
  });
  // The pieces of a big file the core reads for an import: the read and import segments of the import line.
  BenthicCore.addListener('importProgress', (/** @type {{ done: number, total: number }} */ { done, total }) => importProgress.piece(done, total));
  // Where the sync is: only while one is shown as running.
  BenthicCore.addListener('syncProgress', (/** @type {{ message: string }} */ { message }) => {
    if (logbook.sync === 'syncing') logbook.syncProgress = nextProgress(message, logbook.syncProgress);
    const first = logbook.firstDownload;
    if (first) {
      first.progress = nextProgress(message, first.progress);
      const count = transferCount(message);
      if (count) {
        first.n = count.n;
        first.total = count.total;
      }
    }
  }).catch((/** @type {unknown} */ e) => console.error('Sync progress', e));
}

// Synchronisation is always automatic (task 346): the old on/off setting of an earlier version is dropped.
try {
  deviceStore.removeItem('bc.autoSync');
} catch {
  // Not fatal: it is ignored anyway.
}

function readLastCheck() {
  try {
    return deviceStore.getItem('bc.lastCheck');
  } catch {
    return null;
  }
}

function readLastSync() {
  try {
    return deviceStore.getItem('bc.lastSync');
  } catch {
    return null;
  }
}

/** Notes a successful sync, kept across launches. */
/** @type {ReturnType<typeof setTimeout>|undefined} */
let retryTimer;
let retries = 0;

/** @param {boolean} refused the server answered and refused the credentials */
// The server ended this device's session (« Déconnecter cet appareil » of the console): the sync is refused, the logbook and its pending
// changes stay on the device, and the diver is asked to sign in again (the same sheet as a refused sync).
onSessionEnded(() => noteFailure(true));

function noteFailure(refused) {
  logbook.syncFailure = failureCause({ online: navigator.onLine, gitMode: logbook.mode === 'git', refused, benthic: logbook.benthicPlus });
  clearTimeout(retryTimer);
  logbook.retryMinutes = 0;
  // Only the unreachable server is tried again; the other two wait for the diver.
  if (logbook.syncFailure === 'server' && autoSyncing()) {
    logbook.retryMinutes = retryDelay(retries++);
    // An automatic retry: it waits again when the link became metered meanwhile.
    retryTimer = setTimeout(() => (autoSyncing() ? syncNow() : undefined), logbook.retryMinutes * 60000);
  }
}

function clearFailure() {
  clearTimeout(retryTimer);
  retries = 0;
  logbook.retryMinutes = 0;
  logbook.syncFailure = null;
  logbook.syncFailureOpen = false;
}

/**
 * Notes that the server answered. `unchanged`: nothing was exchanged (the log is at the server's head), so only the time of
 * the last check moves; « Synchronisé il y a … » keeps the last exchange (task 2026-11-29-432).
 * @param {boolean} [unchanged]
 */
function markSynced(unchanged = false) {
  clearFailure();
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  logbook.lastCheck = local;
  if (!unchanged || !logbook.lastSync) logbook.lastSync = local;
  try {
    deviceStore.setItem('bc.lastCheck', local);
    if (logbook.lastSync === local) deviceStore.setItem('bc.lastSync', local);
  } catch {
    // Not fatal: only the account sheets show it.
  }
}

/**
 * The suffix of the texts that name where the sync goes: '' (Subsurface cloud), 'Git' (the diver's own repository) or
 * 'Server' (the Benthic server account's repository, release edition).
 * @returns {''|'Git'|'Server'}
 */
export function syncFlavour() {
  return logbook.mode === 'git' ? (logbook.benthicPlus ? 'Server' : 'Git') : '';
}

/** Whether the connected repository is the signed-in Benthic server account's (the release edition's sign-in). @param {string} repository */
async function onBenthicServer(repository) {
  if (!isRelease) return false;
  try {
    return isServerRepository(repository, await BenthicCore.serverSessionInfo());
  } catch {
    return false;
  }
}

/**
 * Cloud log: the device's copy is read (no network) while the server is asked
 * for its head (network only), at the same time. The copy is shown as soon as
 * it is read; when the server's head is the copy's, the log is up to date and
 * nothing else is done. Otherwise the core syncs and reads the log again.
 * With automatic synchronisation off, only the device's copy is read, unless
 * `force` ("Sync") or there is no copy yet.
 * @param {boolean} force
 * @param {typeof early} [pre] answers of the calls sent at start (boot), for the first load
 * @returns {Promise<boolean>} false when no cloud account is configured
 */
async function loadCloud(force, pre = null) {
  void loadBenthicPlusAccount();
  const account = await (pre?.configure ?? BenthicCore.configureCloud());
  const ignored = isIgnoredCloudAccount(account, isRelease);
  rememberAccount(account.available && !ignored);
  mark('configured');
  if (!account.available || ignored) {
    logbook.email = '';
    logbook.mode = 'cloud';
    logbook.repository = '';
    logbook.benthicPlus = false;
    logbook.server = '';
    return false;
  }
  logbook.email = account.email;
  logbook.mode = account.mode === 'git' ? 'git' : 'cloud';
  logbook.repository = account.repository ?? '';
  logbook.benthicPlus = logbook.mode === 'git' ? await onBenthicServer(logbook.repository) : false;

  await networkKnown();
  if (!autoSyncing() && !force) {
    try {
      const cached = await (pre?.cached ?? BenthicCore.listCloudDives({ cached: true }));
      if (cached.dives) {
        if (cached.server) logbook.server = cached.server;
        logbook.dives = cached.dives;
        knownHead = cached.head ?? '';
        logbook.prefs = await prefsAfterLoad();
        logbook.sync = 'cloud';
        await countPending();
        return true;
      }
    } catch (e) {
      console.error('Reading the device copy of the cloud log', e);
    }
    // No copy on this device yet: the first one has to be fetched.
  }

  const probe = (pre?.probe ?? BenthicCore.probeCloud()).then(
    (head) => ({ ok: true, ...head }),
    (/** @type {unknown} */ error) => ({ ok: false, exists: false, head: '', error }),
  );

  /** @type {string|null} commit of the copy shown */
  let shownHead = null;
  try {
    const cached = await (pre?.cached ?? BenthicCore.listCloudDives({ cached: true }));
    mark('cachedRead');
    if (cached.server) logbook.server = cached.server;
    if (cached.dives) {
      logbook.dives = cached.dives;
      mark('divesSet');
      logbook.prefs = await prefsAfterLoad();
      mark('prefsLoaded');
      logbook.syncProgress = null;
      logbook.sync = 'syncing';
      logbook.pulling = true;
      logbook.loading = false;
      logbook.pullRuns++;
      shownHead = cached.head ?? '';
      knownHead = shownHead;
    }
  } catch (e) {
    // An unreadable copy is not fatal: the sync below reads the log again.
    console.error('Reading the device copy of the cloud log', e);
  }

  const server = await probe;
  mark('probeDone');
  if (shownHead !== null) {
    if (server.ok && server.exists && server.head === shownHead) {
      logbook.sync = 'cloud';
      markSynced(true);
      return true;
    }
    if (!server.ok) {
      // The server did not answer: the copy shown is the offline logbook.
      console.error('Asking the cloud server for its head', server.error);
      logbook.sync = 'offline';
      noteFailure(isRefused(/** @type {any} */ (server.error)?.message));
      return true;
    }
  }
  try {
    const fresh = await BenthicCore.listCloudDives();
    if (fresh.dives) {
      logbook.dives = fresh.dives;
      logbook.prefs = await prefsAfterLoad();
    }
    // The server's head when the log is in step with it; otherwise unknown.
    knownHead = fresh.synced && fresh.head ? fresh.head : '';
    if (fresh.server) logbook.server = fresh.server;
    logbook.sync = fresh.synced ? 'cloud' : 'offline';
    if (fresh.synced) markSynced();
    else noteFailure(isRefused(fresh.offlineReason));
  } catch (e) {
    if (shownHead === null) throw e;
    // The copy shown stays usable: the logbook is only out of date.
    console.error('Syncing with the cloud', e);
    logbook.sync = 'offline';
    noteFailure(isRefused(/** @type {any} */ (e)?.message));
  }
  return true;
}

let loadStarted = false;

/**
 * Loads the logbook: the cloud log when an account is configured, otherwise
 * the log on this device.
 * @param {{ force?: boolean }} [options] force: exchange with the server even
 *   with automatic synchronisation off ("Sync")
 */
export async function loadLogbook({ force = false } = {}) {
  undoCleared();
  // The snapshot is for the first load only; a reload shows the loading bars.
  if (loadStarted) logbook.preview = null;
  let pre = early;
  early = null;
  loadStarted = true;
  logbook.loading = true;
  logbook.error = null;
  // Benthic Desktop: the logbook is a document, whose start may ask something first (task 2026-12-14-596). Nobody else comes here.
  if (mayHaveDocument()) {
    const { documentGate } = await import('./document-ui.svelte.js');
    if (!(await documentGate())) return;
    // The core may have started again on the document: what was asked at the very start is asked again.
    if (doc.on) pre = null;
  }
  try {
    if (await loadCloud(force, pre)) {
      await countPending();
      await readConflicts();
    } else {
      let local = await BenthicCore.listDives();
      if (!local.exists) {
        await BenthicCore.importSample();
        local = await BenthicCore.listDives();
      }
      logbook.dives = local.dives;
      logbook.sync = 'local';
      logbook.pending = 0;
      logbook.pendingByDive = {};
      logbook.prefs = await prefsAfterLoad();
    }
  } catch (e) {
    // Never the raw core text on screen (spec, section 6): it goes to the log.
    console.error('Loading the logbook', e);
    logbook.error = 'load';
  } finally {
    logbook.loading = false;
    logbook.pulling = false;
  }
}

// Development builds only: lets a headless check put the logbook in any state (account, Benthic+).
if (import.meta.env?.DEV && typeof window !== 'undefined') /** @type {any} */ (window).__logbook = logbook;

/**
 * Whether the diver has a Benthic+ account (the server's logbook): the equipment of a dive is theirs to change only then;
 * for everyone else « Autre équipement » shows with the Benthic+ chip and stays inert.
 */
export const isSubscriber = () => sheetVariant({ release: isRelease, subscriber: benthicPlusSubscriber(), email: logbook.email }) === 'subscriber';
