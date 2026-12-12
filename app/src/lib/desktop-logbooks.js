// @ts-check
// The logbook of the desktop app (one logbook, one window, decided on 12 December 2026): the pure logic behind the start
// screen, « Renommer le carnet » and the keyboard. What the main process keeps (desktop/logbooks.cjs) arrives here as
// plain objects; nothing in this file touches Electron or the page, so tests/app/desktop-logbooks.test.mjs runs it as it is.

/**
 * The logbook as the main process describes it.
 * @typedef {{ id: string, kind: 'main', name: string, location: string, openedAt?: number, open?: boolean }} LogbookEntry
 */

/** « Ouvrir au démarrage »: the logbook (unless it was closed at the last quit), or the start screen. */
export const STARTUP_MODES = /** @type {const} */ (['last', 'ask']);

/**
 * What the icon of the logbook says: this computer.
 * @param {LogbookEntry} _entry
 * @returns {'device'}
 */
export function sourceKind(_entry) {
  return 'device';
}

/**
 * The second line of the logbook's row, before the time: « Cet ordinateur ».
 * @param {LogbookEntry} _entry
 * @param {(key: string) => string} t
 */
export function sourceText(_entry, t) {
  return t('desktopLogbooks.source.device');
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * When the logbook was last open, in words: « ouvert maintenant », « fermé il y a 2 min », « fermé il y a 3 h »,
 * then « ouvert le 2 nov. » from a day on.
 * @param {LogbookEntry} entry
 * @param {number} now
 * @param {(key: string, params?: Record<string, any>) => string} t
 * @param {(time: number) => string} formatDate a short date, « 2 nov. »
 */
export function whenText(entry, now, t, formatDate) {
  if (entry.open) return t('desktopLogbooks.when.openNow');
  const age = Math.max(0, now - (entry.openedAt ?? 0));
  if (!entry.openedAt) return '';
  if (age < MINUTE) return t('desktopLogbooks.when.closedNow');
  if (age < HOUR) return t('desktopLogbooks.when.closedMinutes', { n: Math.floor(age / MINUTE) });
  if (age < DAY) return t('desktopLogbooks.when.closedHours', { n: Math.floor(age / HOUR) });
  return t('desktopLogbooks.when.openedOn', { date: formatDate(entry.openedAt) });
}

/**
 * The name shown for the logbook: the one the diver gave it, else « Mon carnet ».
 * @param {{ name?: string }} entry
 * @param {(key: string) => string} t
 */
export function displayName(entry, t) {
  return entry.name || t('desktopLogbooks.mainName');
}

/** @param {string} name */
export function validLogbookName(name) {
  const trimmed = String(name ?? '').trim();
  return trimmed.length > 0 && trimmed.length <= 100;
}

/**
 * The text key of the error of a failed creation (the start screen's new logbook).
 * @param {{ code?: string, message?: string }} error
 */
export function creationErrorKey(error) {
  const known = ['BAD_ADDRESS', 'BAD_CREDENTIALS', 'DENIED', 'BAD_BRANCH', 'NO_LOG', 'CREATE_FAILED', 'NOT_EMPTY', 'NETWORK'];
  const code = error?.code && known.includes(error.code) ? error.code : String(error?.message ?? '').split(':')[0].trim();
  return `desktopLogbooks.new.errors.${known.includes(code) ? code : 'other'}`;
}

/**
 * The logbook command a key press means in the window, or ''. Windows and Linux only (the Mac's menu bar sends these
 * as menu commands); Ctrl+W on the start screen closes the window, which Electron does itself.
 * @param {{ key: string, ctrlKey: boolean, shiftKey: boolean, altKey: boolean, metaKey: boolean }} e
 * @returns {'newLogbook'|'closeLogbook'|''}
 */
export function logbookShortcut(e) {
  if (!e.ctrlKey || e.altKey || e.metaKey) return '';
  const key = e.key.toLowerCase();
  if (key === 'n' && e.shiftKey) return 'newLogbook';
  if (key === 'w' && !e.shiftKey) return 'closeLogbook';
  return '';
}
