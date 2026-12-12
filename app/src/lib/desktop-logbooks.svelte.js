// @ts-check
// The logbook of the desktop app (one logbook, one window, decided on 12 December 2026): what the window holds, and the
// commands the Mac's menu bar, the « … » menu of the Carnet and the keyboard share: « Nouveau carnet… », « Renommer le
// carnet », « Fermer le carnet ». The main process (desktop/windows.cjs) opens and closes the logbook; this file only asks.
import { t } from './i18n.js';
import { desktopApp, desktopMac } from './layout.svelte.js';
import { logbookShortcut } from './desktop-logbooks.js';
import { SAMPLE_LOGBOOK, desktopSample } from './desktop-sample.js';
import { logbook } from './logbook.svelte.js';
import { getLogbookName, setLogbookName } from './settings.svelte.js';
import { replaceQuestion, replaceDialog, confirmReplace } from './replace-logbook.js';
import { exportOpenLogbook, askReplaceDialog } from './replace-logbook-ui.js';
import { enterFromMenu } from './first-launch.svelte.js';

/** @typedef {import('./desktop-logbooks.js').LogbookEntry} LogbookEntry */

/** @returns {any} */
const bridge = () => /** @type {any} */ (globalThis).benthicDesktop;

/** @type {LogbookEntry|null|undefined} */
// The sample logbook (task 2026-12-03-483) is shown in place of the logbook.
const initialLogbook = desktopSample ? /** @type {any} */ (SAMPLE_LOGBOOK) : bridge()?.logbook;

/** What this window holds: undefined outside the desktop app, null on the start screen. @returns {LogbookEntry|null|undefined} */
export function windowLogbook() {
  return logbooks.current;
}

/** The logbook is closed (« Fermer le carnet »): the start screen shows. */
export const noLogbook = desktopApp && initialLogbook === null;

export const logbooks = $state({
  renameDialog: false,
  current: initialLogbook,
  /** @type {LogbookEntry[]} the logbook, as the start screen lists it ([] before it was ever opened) */
  recent: [],
  /** The list was read at least once (the start screen waits for it to choose its screen). */
  recentLoaded: false,
});

/** Reads the start screen's list again (the main process keeps it). */
export async function refreshRecent() {
  try {
    logbooks.recent = await bridge().logbooks.recent();
  } catch (e) {
    console.error('Reading the logbook of this computer', e);
  }
  logbooks.recentLoaded = true;
}

/** The start screen opens the logbook again in this window. */
export async function openRecent() {
  try {
    await bridge().logbooks.open();
  } catch (e) {
    console.error('Opening the logbook', e);
  }
}

/** « Renommer le carnet »: the name of the app (`bc.logbookName`) and of the window's title bar. @param {string} name */
export async function renameLogbook(name) {
  await setLogbookName(name);
  if (logbooks.current) logbooks.current = { ...logbooks.current, name };
}

/** « Fermer le carnet »: the window goes back to its start screen. */
export async function closeLogbook() {
  try {
    await bridge().logbooks.close();
  } catch (e) {
    console.error('Closing the logbook', e);
  }
}

/** @param {'device'|'plus'} kind */
function askReplace(kind) {
  return askReplaceDialog(replaceDialog({ kind, name: getLogbookName() || t('welcomeSteps.defaultName'), n: logbook.dives.length, device: 'desktop', ios: false }, t));
}

/**
 * « Nouveau carnet… » with the logbook open: as on the phones (task 2026-12-07-535), « Remplacer le carnet ? » when it has
 * dives (with « Exporter d’abord »: the save dialog), then the name step of the first launch; « Créer le carnet » replaces
 * the logbook with an empty one, in place. On the start screen the first launch's own choices make it.
 */
export async function newLogbook() {
  if (noLogbook || desktopSample) return;
  const kind = replaceQuestion({ email: logbook.email, benthicPlus: logbook.benthicPlus, repository: logbook.repository, dives: logbook.dives.length });
  const go = await confirmReplace({
    kind,
    ask: () => askReplace(kind || 'device'),
    exportFirst: () => exportOpenLogbook().catch((e) => console.error('Exporting the logbook first', e)),
  });
  if (!go) return;
  enterFromMenu('new', { replace: true });
  logbook.welcome = true;
}

/** @param {'newLogbook'|'closeLogbook'|'renameLogbook'} command */
export function runCommand(command) {
  if (command === 'newLogbook') void newLogbook();
  else if (command === 'renameLogbook' && windowLogbook()) logbooks.renameDialog = true;
  else if (command === 'closeLogbook') closeLogbook();
}

/**
 * Starts listening: the Mac's menu commands, and on Windows and Linux the keyboard. Returns the stop function.
 */
export function enableLogbookCommands() {
  if (!desktopApp) return () => {};
  const offMenu = bridge().onMenu?.((/** @type {string} */ command) => {
    if (command === 'newLogbook' || command === 'renameLogbook') runCommand(command);
  });
  /** @param {KeyboardEvent} e */
  const keydown = (e) => {
    if (desktopMac) return;
    const command = logbookShortcut(e);
    if (!command) return;
    // Ctrl+W on the start screen closes the window, as in any application.
    if (command === 'closeLogbook' && noLogbook) return;
    e.preventDefault();
    runCommand(command);
  };
  window.addEventListener('keydown', keydown);
  return () => {
    offMenu?.();
    window.removeEventListener('keydown', keydown);
  };
}
