// @ts-check
// The file formats « Importer un carnet » accepts, in one place (task 2026-11-16-223, release edition).
// The dialog « Formats acceptés », the help line under « Un fichier » and the error message all read this
// list, and the number they show is its length. Every entry is a « works » line of docs/import-formats.md
// (task 2026-11-16-221: checked with real files through the façade); `tests/app/import-formats.test.mjs`
// parses that report and compares. A format the core cannot read as the app opens it (DL7, SmartTrak) is not
// here; add it when its import exists. CSV is: the core reads it through the column mapping of the CSV dialog
// (task 2026-11-16-224). Names are product names and are never translated.

/** The three columns of the dialog, in order; their titles are `importFormats.column.<key>`. */
export const FORMAT_COLUMNS = /** @type {const} */ (['open', 'devices', 'logbooks']);

/**
 * @typedef {{
 *   report: string,
 *   column: 'open'|'devices'|'logbooks',
 *   name: string,
 *   extensions: string[],
 *   byContent?: boolean,
 * }} ImportFormat
 * `report` is the format's name in the first column of docs/import-formats.md. `byContent`: the extension is another format's
 * too (a MacDive export is a `.xml`, as Subsurface's): only the file's content names it (lib/file-sniff.js), never the extension.
 */

/** @type {ImportFormat[]} */
export const IMPORT_FORMATS = [
  { report: 'Benthic full export', column: 'open', name: 'Benthic', extensions: ['.benthic'] },
  { report: 'Subsurface log and XML', column: 'open', name: 'Subsurface', extensions: ['.ssrf', '.xml'] },
  { report: 'UDDF 3.0 to 3.2', column: 'open', name: 'UDDF', extensions: ['.uddf'] },
  { report: 'UDDF of the APD Inspiration', column: 'open', name: 'UDDF APD Inspiration', extensions: ['.uddf'] },
  { report: 'UDCF', column: 'open', name: 'UDCF', extensions: ['.udcf'] },
  { report: 'CSV with a column mapping', column: 'open', name: 'CSV', extensions: ['.csv', '.tsv'] },

  { report: 'FIT (Garmin Descent, Suunto)', column: 'devices', name: 'Garmin et Suunto (FIT)', extensions: ['.fit'] },
  { report: 'Suunto app JSON', column: 'devices', name: 'Suunto, appli', extensions: ['.json'] },
  { report: 'Suunto Dive Manager 3', column: 'devices', name: 'Suunto Dive Manager 3', extensions: ['.sde'] },
  { report: 'Suunto Dive Manager 4', column: 'devices', name: 'Suunto Dive Manager 4', extensions: ['.db'] },
  { report: 'Suunto Dive Manager 5', column: 'devices', name: 'Suunto Dive Manager 5', extensions: ['.db'] },
  { report: 'Shearwater Cloud', column: 'devices', name: 'Shearwater Cloud', extensions: ['.db'] },
  { report: 'Seac Sync', column: 'devices', name: 'Seac Sync', extensions: ['.db'] },
  { report: 'OSTCtools', column: 'devices', name: 'OSTC (OSTCtools)', extensions: ['.dive'] },
  { report: 'Divesoft Freedom and Liberty', column: 'devices', name: 'Divesoft Freedom, Liberty', extensions: ['.dlf'] },
  { report: 'DataTrak', column: 'devices', name: 'Uwatec DataTrak', extensions: ['.log'] },

  { report: 'divelogs.de', column: 'logbooks', name: 'divelogs.de', extensions: ['.dld'] },
  { report: 'divelogs.de export', column: 'logbooks', name: 'divelogs.de, export', extensions: ['.divelogs'] },
  { report: 'JDiveLog', column: 'logbooks', name: 'JDiveLog', extensions: ['.jlb'] },
  { report: 'Diving Log 4.1', column: 'logbooks', name: 'Diving Log 4.1', extensions: ['.sql'] },
  { report: 'MacDive XML export', column: 'logbooks', name: 'MacDive', extensions: ['.xml'], byContent: true },
];

/** The number of accepted formats: what the help line and the dialog say. */
export const IMPORT_FORMAT_COUNT = IMPORT_FORMATS.length;

/**
 * The formats of one column, in order.
 * @param {'open'|'devices'|'logbooks'} column
 */
export function formatsOf(column) {
  return IMPORT_FORMATS.filter((f) => f.column === column);
}

/**
 * The dialog's open state, as pure functions so that a test can drive it: the link opens it, « Fermer »,
 * a tap on the scrim and the system Back all end in `closeFormats` (Md3Dialog sends them all to `oncancel`).
 * @param {{ formatsOpen: boolean }} state
 */
export const openFormats = (state) => void (state.formatsOpen = true);
/** @param {{ formatsOpen: boolean }} state */
export const closeFormats = (state) => void (state.formatsOpen = false);

/**
 * The `accept` of the import file inputs on iOS: without it WKWebView first offers « Photo Library / Take Photo », and a logbook
 * never comes from the photo library. Every extension of the list, plus the logbook files, the archives and the CSV tables.
 * Android and the desktop leave `accept` out (Android greys out a file whose extension has no MIME type).
 * @param {string} platform `Capacitor.getPlatform()`
 * @returns {string|undefined}
 */
export function importAccept(platform) {
  if (platform !== 'ios') return undefined;
  const all = new Set(['.zip', '.csv', '.tsv', ...IMPORT_FORMATS.flatMap((f) => f.extensions)]);
  return [...all].join(',');
}

/**
 * The `accept` of « Importer un carnet… » of the logbook's menu (task 2026-12-07-535): the same as every other import
 * (10 December 2026): the whole list on iOS, nothing on Android and the desktop. The file is then read as on the first
 * launch's import step.
 * @param {string} platform `Capacitor.getPlatform()`
 * @returns {string|undefined}
 */
export function logbookAccept(platform) {
  return importAccept(platform);
}

/**
 * The `accept` of the desktop's « Envoyer un carnet » to a Benthic+ account (DesktopActivation): every format the import
 * reads except `.benthic`, which that check does not read (10 December 2026).
 * @returns {string}
 */
export function sendAccept() {
  const all = new Set(['.zip', '.csv', '.tsv', ...IMPORT_FORMATS.flatMap((f) => f.extensions)]);
  all.delete('.benthic');
  return [...all].join(',');
}
