// @ts-check
// Settings of this device (docs/ui-specification.md, section 4, "Settings,
// modelled on Subsurface"). As in Subsurface, they belong to the device, not
// to the logbook: the values of the core's preferences changed by the diver
// are kept here and set again in the core at each start (applyDeviceSettings),
// before the logbook is loaded.
//
// The app's own settings (language, theme, date and time formats, GPS
// coordinates, Bluetooth filter) live here only.
import { mark } from './perf.js';
import { deviceStore } from './device-store.js';
import { BenthicCore } from 'benthic-core';
import { invalidateCoreCache } from './core-cache.js';
import { impliedPpUnit, systemAfterPpUnit, ppUnitAfterReset } from './pp-unit.js';
import { DEFAULT_STRESS_FACTOR, DEFAULT_DIVERS, coreSacFactor, reserveSettings } from './reserve-factor.js';
import { BC_CORE_DEFAULTS, coreResetChanges, storedAfterReset, appSettingsAfterReset } from './settings-reset.js';

const CORE_KEY = 'bc.corePrefs';
const LIBRARY_KEY = 'bc.cylinderLibrary';
const APP_KEY = 'bc.appSettings';
/** The last dive computer used and the four remembered ones (setPrefs diveComputerList). */
const COMPUTERS_KEY = 'bc.diveComputers';

/** The units set one by one (Subsurface's "personalize" system). */
const UNIT_KEYS = /** @type {const} */ (['length', 'temperature', 'pressure', 'volume', 'weight']);

/** @typedef {import('benthic-core').CorePrefValues} CorePrefValues */

/**
 * @typedef {Object} AppSettings
 * @property {'system'|'fr'|'fr-CA'|'en'} language
 * @property {'system'|'light'|'dark'} theme
 * @property {'system'|'off'|'on'} contrast « Contraste élevé » of the desktop (bureau-reglages-affichage): « system » follows
 *   the system's request for more contrast (lib/contrast.js), « on » and « off » force it. Per device
 * @property {'system'|'iso'|'medium'|'dmy'|'mdy'} dateFormat
 * @property {'system'|'24'|'12'} timeFormat
 * @property {'decimal'|'minutes'|'seconds'} coordinatesFormat GPS coordinates, formatted by
 *   Benthic itself (the core only knows seconds and decimal): -35.4485, 35° 26.9′ S, 35° 26′ 54.6″ S
 * @property {'bar'|'ata'} ppUnit label of every partial pressure; the number never changes (1 bar = 1 ATA).
 *   Per device, never in the logbook. Métrique implies bar, Impérial ATA (pp-unit.js).
 * @property {boolean} showAllBluetooth the Bluetooth scan shows every device, not only dive computers
 * @property {'system'|'letter'|'a4'} paperSize the PDF sheet of a dive: "system" follows the
 *   device's region (US Letter where it is used, A4 elsewhere). Used by every printable PDF:
 *   the dive sheet, the plan sheet, the water slate (task 2026-11-12-76)
 * @property {'standard'|'small'|'full'} slateSize "Ardoise pour l’eau", Taille: the last choice (its
 *   label follows the paper region, slate.js). Per device
 * @property {'pdf'|'png'|'text'} slateFile "Ardoise pour l’eau", Fichier: the last choice
 * @property {boolean} slatePlus5 "Ardoise pour l’eau": include the plan with 5 min more at the bottom
 * @property {boolean} slatePlusDepth "Ardoise pour l’eau": include the plan 10 ft (3 m) deeper
 * @property {'fresh'|'salt'|'en13319'} defaultWater "Conditions par défaut": the water type a new
 *   plan and the gas calculator start from
 * @property {'none'|'fresh'|'salt'|'en13319'} downloadWater water type written on dives downloaded from a
 *   dive computer that gave none; 'none' (Non précisé) leaves it empty. Per device.
 * @property {"all"|"recent"|"onDemand"} mediaPhotos "Photos sur cet appareil" (task 2026-11-23-359, Benthic+): which originals of the dives' photos are downloaded on Wi-Fi: all, those of the last 12 months, on demand. Per device.
 * @property {"all"|"recent"|"onDemand"} mediaVideos "Vidéos sur cet appareil": the same for videos; on demand by default
 * @property {number} defaultAltitudeMm "Conditions par défaut": the altitude a new plan starts from, mm
 * @property {string} defaultDiluent cylinder type added as diluent when a dive becomes CCR or pSCR
 * @property {string} defaultOxygen the same for the oxygen cylinder
 * @property {string[]} defaultBailout the same for the bailout cylinders (open-circuit use)
 * @property {number} stressFactor planner reserve: consumption factor under stress, x100 (100 = 1.0).
 *   Per device, never in the logbook (task 2026-11-12-74)
 * @property {number} reserveDivers planner reserve: divers on the gas, 1 to 4. The core's sacfactor is
 *   stress x divers (reserve-factor.js)
 * @property {'auto'|'12'|'18'|'24'} flightWait "Attente avant l'avion" (task 2026-11-13-98): "auto" is
 *   "Selon les plongées" (12 h after one dive, 18 h after several dives in the day), else a fixed number
 *   of hours. Counted from the surfacing time of the last dive. Per device
 * @property {boolean} flightNotify "Me prévenir quand je peux prendre l'avion": a local notification at the
 *   end of the wait (lib/flight-reminder.svelte.js). Per device
 * @property {boolean} maintenanceNotify "Rappels d'entretien" (task 2026-11-19-308): the maintenance notifications
 *   (lib/maintenance-notify.js). Per device
 * @property {14|30|60} maintenanceLeadDays the default lead time before a due date; a reminder may have its own
 * @property {boolean} maintenanceOverdue "Rappeler si en retard": once a week until the maintenance is recorded
 * @property {boolean} documentNotify "Expiration des documents" (task 2026-11-19-309): the notifications before an insurance,
 *   a medical certificate or another document expires (lib/document-notify.js). Per device; the lead time is set in each document
 */

/** @type {AppSettings} */
const APP_DEFAULTS = {
  language: 'system',
  theme: 'system',
  contrast: 'system',
  dateFormat: 'system',
  timeFormat: 'system',
  coordinatesFormat: 'decimal',
  ppUnit: 'bar',
  showAllBluetooth: false,
  paperSize: 'system',
  slateSize: 'standard',
  slateFile: 'pdf',
  slatePlus5: true,
  slatePlusDepth: true,
  defaultWater: 'salt',
  downloadWater: 'none',
  mediaPhotos: 'recent',
  mediaVideos: 'onDemand',
  defaultAltitudeMm: 0,
  defaultDiluent: '',
  defaultOxygen: '',
  defaultBailout: [],
  stressFactor: DEFAULT_STRESS_FACTOR,
  reserveDivers: DEFAULT_DIVERS,
  flightWait: 'auto',
  flightNotify: false,
  maintenanceNotify: true,
  maintenanceLeadDays: 30,
  maintenanceOverdue: true,
  documentNotify: true,
};

/**
 * Qt format strings written in the core's date_format and time_format, as
 * Subsurface's language page stores them.
 */
export const DATE_PATTERNS = { iso: 'yyyy-MM-dd', medium: 'd MMM yyyy', dmy: 'dd/MM/yyyy', mdy: 'MM/dd/yyyy' };
export const TIME_PATTERNS = { 24: 'HH:mm', 12: 'h:mm AP' };

/** @param {string} key */
function readJson(key) {
  try {
    const text = deviceStore.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/** @param {string} key @param {unknown} value */
function writeJson(key, value) {
  try {
    if (value == null) deviceStore.removeItem(key);
    else deviceStore.setItem(key, JSON.stringify(value));
  } catch {
    // Not fatal: the setting lasts until the app closes.
  }
}

/** The core values changed on this device: {key: value}. @type {Partial<CorePrefValues>} */
/** The settings the core was given at the last start, read by Android before the web layer starts (BenthicCorePlugin.kt). */
const START_PREFS_KEY = 'bc.startCorePrefs';
const storedCore = readJson(CORE_KEY) ?? {};
// "Always hours and minutes" is no longer offered: back to automatic.
if (storedCore.duration === 'hours') delete storedCore.duration;
// Before Settings followed Subsurface, the conditions switch had its own key.
try {
  if (!('extraEnvironmental' in storedCore) && deviceStore.getItem('bc.extraConditions') === 'true')
    storedCore.extraEnvironmental = true;
} catch {
  // Not fatal.
}

const storedApp = /** @type {Partial<AppSettings>} */ (readJson(APP_KEY) ?? {});
// Task 2026-11-23-370: "Afficher les champs photos et vidéos" is gone; the subscription decides. Its stored value is dropped.
if ('showPhotos' in storedApp) {
  delete (/** @type {any} */ (storedApp)).showPhotos;
  writeJson(APP_KEY, storedApp);
}
// Task 2026-11-12-74: the app's own stress factor and divers. Devices from before keep the
// core factor they had if the diver changed it (200, the old default, counts as unchanged).
const reserve = reserveSettings(storedApp, storedCore.sacFactor);
if (storedApp.stressFactor == null) writeJson(APP_KEY, { ...APP_DEFAULTS, ...storedApp, ...reserve });

export const settings = $state({
  ...APP_DEFAULTS,
  ...storedApp,
  ...reserve,
  /**
   * "Visibility, current, surface waves, surge and chill" (spec, section 4, "Conditions"), the
   * core's extraEnvironmentalDefault: off by default. On, editing adds these
   * three conditions; the detail shows filled-in conditions either way.
   */
  extraConditions: storedCore.extraEnvironmental === true,
  /** Dive durations (the core's units.duration_units), not stored in the logbook. */
  duration: /** @type {'mixed'|'minutes'} */ (storedCore.duration ?? 'mixed'),
});

/**
 * At start, before the logbook is loaded: the device's values go back into
 * the core, and its cylinder types library. The calls are sent at once, not
 * one after the other: the core runs them in the order they were sent, and
 * each wait would cost a turn of the busy start-up. The returned promise
 * settles when all are done.
 * @returns {Promise<void>}
 */
export function applyDeviceSettings() {
  /** @type {Promise<unknown>[]} */
  const calls = [];
  /**
   * @param {string} failure
   * @param {() => Promise<unknown>} call
   */
  const send = (failure, call) => calls.push(call().catch((/** @type {unknown} */ e) => console.error(failure, e)));
  // The core's one factor is the product of the app's stress factor and divers
  // (task 2026-11-12-74), instead of the core's 4.0.
  storedCore.sacFactor = coreSacFactor(settings.stressFactor, settings.reserveDivers);
  // "Choisir le type d’eau dans l’éditeur" is on by default in Benthic; the
  // depth grid is no longer a setting: the core's default.
  storedCore.salinityEdit ??= true;
  // The core's default table is never the list of cylinder types (task 2026-11-23-373): it is offered as suggestions
  // only. The value an older version stored is dropped; the core is told "off" at each start.
  delete storedCore.displayDefaultTankInfos;
  // "Afficher les bouteilles inutilisées" is on by default in Benthic (task
  // 2026-11-12-56), off in Subsurface: every cylinder entered or imported shows.
  storedCore.includeUnusedTanks ??= true;
  delete storedCore.threeMGrid;
  // A value refused by this core (an older version kept something else): the others are kept.
  /** What the core is given now, in order: kept for the next start (bc.startCorePrefs, below). */
  const startChanges = [{ ...storedCore, displayDefaultTankInfos: false }];
  send('Restoring the settings of this device', () => BenthicCore.setPrefs({ changes: startChanges[0] }));
  const computers = readJson(COMPUTERS_KEY);
  if (Array.isArray(computers)) {
    startChanges.push({ diveComputerList: computers });
    send('Restoring the dive computers of this device', () => BenthicCore.setPrefs({ changes: { diveComputerList: computers } }));
  }
  // Android reads the logbook as soon as the app starts, with the settings given at the last start
  // (BenthicCorePlugin.prefetchLogbook): its read is used only when these are the same, so a change is always right.
  deviceStore.setItem(START_PREFS_KEY, JSON.stringify(startChanges));
  // The cylinder types the diver added are files of the account data: migrated from the old device library once, then
  // given to the core (lib/cylinder-type-library.svelte.js). Not awaited: the core's table of types is in memory only and
  // reading the logbook does not use it, and its call would queue behind the logbook read on the core's one thread (about
  // a second at start on a tablet with 1,358 dives). The inventory gives the core the list again after each load.
  import('./cylinder-type-library.svelte.js')
    .then((m) => m.startCylinderTypes())
    .then(() => mark('cylinderTypes'))
    .catch((/** @type {unknown} */ e) => console.error('Restoring the cylinder types of this device', e));
  return Promise.all(calls).then(() => {});
}

/**
 * The core's preferences after the logbook was loaded or changed. Loading
 * applies the units and displays written in the log (apply_log_prefs): what was
 * chosen on this device stays; what was not follows the log.
 */
export async function prefsAfterLoad() {
  await BenthicCore.setPrefs({ changes: { ...storedCore, displayDefaultTankInfos: false } }).catch((/** @type {unknown} */ e) => console.error('Restoring the settings of this device', e));
  return BenthicCore.getPrefs();
}

/**
 * Sets core preferences and keeps them as this device's values.
 * @param {Partial<CorePrefValues>} changes
 */
export async function setCorePrefs(changes) {
  await BenthicCore.setPrefs({ changes });
  invalidateCoreCache(); // the planner's setup follows the preferences
  // Changing one unit makes the system "personalize" in the core: kept too.
  const prefs = await BenthicCore.getPrefs();
  Object.assign(storedCore, changes);
  // A chosen system replaces the units kept one by one: restored later, they would override it.
  if (changes.unitSystem && changes.unitSystem !== 'personalize') for (const key of UNIT_KEYS) if (!(key in changes)) delete storedCore[key];
  // One unit changed: the system becomes "personalize", and the other units
  // are those of the system before (Impérial, say). All five are kept, or the
  // others would come back as the core's defaults (metric) at the next start.
  if (UNIT_KEYS.some((k) => k in changes)) {
    storedCore.unitSystem = prefs.unitSystem;
    if (prefs.unitSystem === 'personalize') for (const key of UNIT_KEYS) storedCore[key] = /** @type {any} */ (prefs[key]);
  }
  writeJson(CORE_KEY, storedCore);
  if ('extraEnvironmental' in changes) settings.extraConditions = changes.extraEnvironmental === true;
  // Métrique and Impérial carry their partial pressure unit with them.
  const implied = changes.unitSystem ? impliedPpUnit(changes.unitSystem) : null;
  if (implied) setAppSetting('ppUnit', implied);
  if (changes.duration) settings.duration = changes.duration === 'minutes' ? 'minutes' : 'mixed';
  return prefs;
}

/**
 * The partial pressure unit chosen by hand. A value that differs from what
 * Métrique or Impérial implies makes the system "Personnalisé", the five
 * units staying as they are (they are sent with it, so that all five are kept
 * on this device as when one unit is changed).
 * @param {'bar'|'ata'} ppUnit
 * @returns {Promise<CorePrefValues>} the core's preferences
 */
export async function setPpUnit(ppUnit) {
  setAppSetting('ppUnit', ppUnit);
  const prefs = await BenthicCore.getPrefs();
  if (systemAfterPpUnit(prefs.unitSystem, ppUnit) === prefs.unitSystem) return prefs;
  const changes = /** @type {Partial<CorePrefValues>} */ ({ unitSystem: 'personalize' });
  for (const key of UNIT_KEYS) /** @type {any} */ (changes)[key] = prefs[key];
  const result = await setCorePrefs(changes);
  setAppSetting('ppUnit', ppUnit); // the system is personalised: the choice stays
  return result;
}

/**
 * Sets core preferences back to Subsurface's defaults and forgets them as
 * this device's values (the planner's "Back to Subsurface's values").
 * @param {(keyof CorePrefValues)[]} keys
 */
export async function resetCorePrefs(keys) {
  const { defaults } = await BenthicCore.getPrefs();
  if (!defaults) return;
  /** @type {Partial<CorePrefValues>} */
  const changes = Object.fromEntries(keys.map((key) => [key, defaults[key]]));
  await BenthicCore.setPrefs({ changes });
  for (const key of keys) delete storedCore[key];
  writeJson(CORE_KEY, storedCore);
}

/** Forgets one remembered dive computer (slot 1 to 4), or all of them (0). @param {number} slot */
export async function forgetDiveComputers(slot) {
  await BenthicCore.setPrefs({ changes: { forgetDiveComputer: slot } });
  const prefs = await BenthicCore.getPrefs();
  if (prefs.diveComputerList) keepDiveComputers(prefs.diveComputerList);
  return prefs;
}

/**
 * Keeps the remembered dive computers after a download (the core updates
 * them as Subsurface does), set again at each start.
 * @param {string[]} list
 */
export function keepDiveComputers(list) {
  writeJson(COMPUTERS_KEY, list);
}

/**
 * The cylinder types library an older version kept on this device (strings, « name TAB ml TAB bar TAB cuft TAB psi »),
 * or null when there is none: read once to migrate it (lib/cylinder-type-library.svelte.js), then dropped.
 * @returns {string[]|null}
 */
export function oldCylinderLibrary() {
  const library = readJson(LIBRARY_KEY);
  return Array.isArray(library) ? library : null;
}

/** Drops the old cylinder types library once its added types are files. */
export function dropOldCylinderLibrary() {
  writeJson(LIBRARY_KEY, null);
}

/**
 * @template {keyof AppSettings} K
 * @param {K} key
 * @param {AppSettings[K]} value
 */
export function setAppSetting(key, value) {
  /** @type {any} */ (settings)[key] = value;
  /** @type {Record<string, unknown>} */
  const app = {};
  for (const k of /** @type {(keyof AppSettings)[]} */ (Object.keys(APP_DEFAULTS))) app[k] = settings[k];
  writeJson(APP_KEY, app);
  if (key === 'language') location.reload(); // the texts are chosen at start (i18n.js)
}

/**
 * "Reset all settings": every setting of the device back to Subsurface's
 * default (the core's `defaults`) and the app's own. The planner's own
 * parameters (core values of SETTING_KEYS, "Conditions par défaut") and trip
 * grouping (the logbook's) are not touched; nor are the diver's list of
 * cylinder types, the account or the logbook.
 * @param {Partial<CorePrefValues>} defaults
 */
export async function resetAllSettings(defaults) {
  await BenthicCore.setPrefs({ changes: { ...coreResetChanges(defaults), ...BC_CORE_DEFAULTS } });
  const kept = storedAfterReset(storedCore);
  for (const key of Object.keys(storedCore)) delete storedCore[/** @type {keyof CorePrefValues} */ (key)];
  Object.assign(storedCore, kept, BC_CORE_DEFAULTS);
  writeJson(CORE_KEY, Object.keys(storedCore).length ? storedCore : null);
  try {
    deviceStore.removeItem('bc.extraConditions');
  } catch {
    // Not fatal.
  }
  const languageChanged = settings.language !== APP_DEFAULTS.language;
  Object.assign(settings, appSettingsAfterReset(settings, APP_DEFAULTS), { extraConditions: defaults.extraEnvironmental === true, duration: defaults.duration ?? 'mixed' });
  settings.ppUnit = ppUnitAfterReset(defaults.unitSystem);
  setAppSetting('theme', settings.theme);
  if (languageChanged) location.reload();
  return BenthicCore.getPrefs();
}
