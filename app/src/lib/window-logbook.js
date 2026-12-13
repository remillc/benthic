// @ts-check
// What this desktop window holds (task 2026-11-15-173; one logbook since 12 December 2026). The main process tells it through
// the preload: window.benthicDesktop.logbook is { id: 'main', kind: 'main', name, location } for the logbook, null on the start
// screen (« Fermer le carnet »), and undefined outside the desktop app. The sample logbook (task 2026-12-03-483,
// lib/desktop-sample.js) shows in place of the logbook.
import { SAMPLE_LOGBOOK, desktopSample } from './desktop-sample.js';
import { deviceStore } from './device-store.js';
import { isRelease } from './edition.js';

/** @returns {{ id: string, kind: 'main'|'sample', name?: string }|null|undefined} */
export function windowLogbookInfo() {
  if (desktopSample) return SAMPLE_LOGBOOK;
  return /** @type {any} */ (globalThis).benthicDesktop?.logbook;
}

/** The window holds no logbook (the start screen) or the sample: no first launch, no account of the logbook. */
export function ownLogbookWindow() {
  const info = windowLogbookInfo();
  return info === null || (info !== undefined && info.kind !== 'main');
}

/** The window has no logbook open (the start screen shows). */
export function noLogbookWindow() {
  return windowLogbookInfo() === null;
}

/**
 * The storage key of a per-logbook cache. One logbook since 12 December 2026: the key itself (the sample has its own).
 * @param {string} key
 */
export function logbookKey(key) {
  return desktopSample ? `${key}.sample` : key;
}

/** The per-logbook caches and choices an older desktop version kept as `<key>.<logbook id>` for a logbook other than 'main'. */
const LOCAL_KEYS = ['bc.logbookSnapshot', 'bc.logbookSnapshotBeta', 'bc.detailSnapshot', 'bc.detailSnapshotBeta'];
const DEVICE_KEYS = ['bc.desktopColumns', 'bc.desktopColumnWidths'];
const ADOPTED_KEY = 'bc.adoptedLogbook';
const TRANSITION_KEY = 'bc.transitionStarted';

/**
 * Once, after the main process made an older logbook the single one (desktop/logbooks.cjs adoptLegacyLogbook): its caches
 * and table choices take the place of the old logbook's of this computer, its name becomes the logbook's name, and the
 * first launch is done (the logbook is there). Run before the app's modules read the storage (main.js). Without an
 * adopted logbook, only the name is brought in line with the main process's.
 * @param {{ storage?: Pick<Storage, 'getItem'|'setItem'|'removeItem'>, store?: Pick<typeof deviceStore, 'getItem'|'setItem'|'removeItem'>, desktop?: any }} [deps]
 */
export function adoptLegacyStorage(deps = {}) {
  const desktop = deps.desktop ?? /** @type {any} */ (globalThis).benthicDesktop;
  if (!desktop) return;
  const store = deps.store ?? deviceStore;
  const storage = deps.storage ?? globalThis.localStorage;
  const name = desktop.logbook?.name;
  const id = desktop.adoptedFrom;
  if (typeof id === 'string' && id && store.getItem(ADOPTED_KEY) !== id) {
    for (const key of LOCAL_KEYS) {
      const value = storage?.getItem(`${key}.${id}`);
      if (value != null) storage?.setItem(key, value);
      else storage?.removeItem(key);
    }
    for (const key of DEVICE_KEYS) {
      const value = store.getItem(`${key}.${id}`);
      if (value != null) store.setItem(key, value);
    }
    store.setItem(isRelease ? 'bc.welcomeBeta' : 'bc.welcome', 'done');
    store.setItem(ADOPTED_KEY, id);
  }
  // The transition screen comes (a former .ssrf or cloud logbook): no logbook is on this computer yet. Back to the first
  // launch, once, so that nothing loads (a missing logbook would start from the sample dives) until the diver answers.
  if (desktop.transitionPending === true && store.getItem(TRANSITION_KEY) !== '1') {
    for (const key of LOCAL_KEYS) storage?.removeItem(key);
    store.setItem(isRelease ? 'bc.welcomeBeta' : 'bc.welcome', 'show');
    store.setItem(TRANSITION_KEY, '1');
  }
  const kept = store.getItem('bc.logbookName');
  if (typeof name === 'string' && name && kept !== name) store.setItem('bc.logbookName', name);
  // The other way: a name the app kept that the main process does not know yet names the window too.
  else if (!name && kept && desktop.logbook) desktop.logbooks?.rename({ name: kept })?.catch?.(() => {});
}
