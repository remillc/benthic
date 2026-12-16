// @ts-check
// The logbook of the desktop app (one logbook, one window, decided on 12 December 2026): the pure logic behind
// « Renommer le carnet » and the keyboard. What the main process keeps (desktop/logbooks.cjs) arrives here as
// plain objects; nothing in this file touches Electron or the page, so tests/app/desktop-logbooks.test.mjs runs it as it is.

/**
 * The logbook as the main process describes it.
 * @typedef {{ id: string, kind: 'main', name: string, location: string, openedAt?: number, open?: boolean, dives?: number|null, sites?: number|null }} LogbookEntry
 */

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
