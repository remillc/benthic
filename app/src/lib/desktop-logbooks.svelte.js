// @ts-check
// The logbook of the desktop app (one logbook, one window, decided on 12 December 2026): what the window holds, and the
// commands the Mac's menu bar and the keyboard of Windows and Linux share: « Nouveau carnet… », « Fermer le carnet ».
// « Renommer le carnet… » is in the logbook's ⋮ menu (task 2026-12-16-611). The main process (desktop/windows.cjs) opens and closes the logbook; this file only asks.
import { t } from './i18n.js';
import { desktopApp, desktopMac, layout } from './layout.svelte.js';
import { requestExport } from './desktop-access.svelte.js';
import { logbookShortcut } from './desktop-logbooks.js';
import { SAMPLE_LOGBOOK, desktopSample } from './desktop-sample.js';
import { logbook, replaceOpenLogbook } from './logbook.svelte.js';
import { addNewLogbookTypes } from './cylinder-type-library.svelte.js';
import { BenthicCore } from 'benthic-core';
import { getLogbookName, setLogbookName } from './settings.svelte.js';
import { replaceQuestion, replaceDialog, confirmReplace } from './replace-logbook.js';
import { exportOpenLogbook, askReplaceDialog } from './replace-logbook-ui.js';
import { enterFromMenu } from './first-launch.svelte.js';
import { doc } from './document-state.svelte.js';
import { onMenuCommand } from './menu-commands.js';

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
  /** « Nouveau carnet… »: its dialog is open. */
  newDialog: false,
  /** The name typed in « Nouveau carnet… », kept while « Exporter d’abord… » shows the export dialog. */
  newName: '',
  /** « Exporter d’abord… » opened the export dialog: « Nouveau carnet… » comes back when it closes. */
  newAfterExport: false,
  /**
   * The former file or cloud logbook the transition screen offers to import, once (task 2026-12-12-589), or null.
   * @type {{ kind: 'file'|'cloud', file: string, fileName: string, folder: string, provider: string, dives: number|null }|null}
   */
  transition: null,
  /** The transition screen is still to be answered: known from the first paint, before `transition` is read. */
  transitionPending: desktopApp && !desktopSample && !!initialLogbook && bridge()?.transitionPending === true,
  current: initialLogbook,
  /** @type {LogbookEntry[]} the logbook, as the start screen lists it ([] before it was ever opened) */
  recent: [],
  /** The list was read at least once (the start screen waits for it to choose its screen). */
  recentLoaded: false,
});

/** Whether the transition screen is due: read once, when the logbook's window starts. */
export async function loadTransition() {
  if (!desktopApp || noLogbook || desktopSample) return;
  try {
    logbooks.transition = (await bridge().logbooks.transition?.()) ?? null;
  } catch (e) {
    console.error('Reading the former logbook', e);
  }
  if (!logbooks.transition) logbooks.transitionPending = false;
}

/** The transition screen was answered: it is not shown again. */
export async function transitionDone() {
  logbooks.transition = null;
  logbooks.transitionPending = false;
  try {
    await bridge().logbooks.transitionDone();
  } catch (e) {
    console.error('Leaving the transition screen', e);
  }
}

/** Reads the start screen's list again (the main process keeps it). */
export async function refreshRecent() {
  try {
    logbooks.recent = await bridge().logbooks.recent();
  } catch (e) {
    console.error('Reading the logbook of this computer', e);
  }
  logbooks.recentLoaded = true;
}

/**
 * « Renommer le carnet » (the logbook's ⋮ menu, task 2026-12-16-611): the name of the app (`bc.logbookName`), synchronised with
 * Benthic+, and of the window's title bar; a document's file is renamed with it (lib/document-ui.svelte.js). @param {string} name
 */
export async function renameLogbook(name) {
  if (doc.on) {
    const { renameDocument } = await import('./document-ui.svelte.js');
    await renameDocument(name);
  } else await setLogbookName(name);
  if (logbooks.current) logbooks.current = { ...logbooks.current, name };
}

/**
 * Where the window's logbook is kept, for the ⋮ menu's label and the rename dialog's note: a Benthic Desktop document's place
 * (`computer`: never saved yet), the Benthic+ account, or this computer.
 * @returns {'git'|'file'|'webdav'|'plus'|'computer'}
 */
export function logbookPlace() {
  if (doc.on) return doc.place?.kind ?? 'computer';
  return logbook.benthicPlus || logbook.email ? 'plus' : 'computer';
}

/** The rename dialog's note: what the new name changes, where the logbook is kept. @param {string} name */
export function renameNote(name) {
  const place = logbookPlace();
  if (place === 'file' || place === 'webdav') return t('desktopLogbooks.rename.noteFile', { file: `${fileStemOf(name)}.benthic` });
  return t(place === 'git' ? 'desktopLogbooks.rename.noteGit' : place === 'plus' ? 'desktopLogbooks.rename.notePlus' : 'desktopLogbooks.rename.noteComputer');
}

/** The file name the main process gives (desktop/document.cjs fileStem). @param {string} name */
const fileStemOf = (name) => name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'Benthic';

/** While the diver types: why a document's file cannot take the name ('' when it can). @param {string} name */
export async function renameRefusal(name) {
  const place = logbookPlace();
  if (place !== 'file' && place !== 'webdav') return '';
  const { documentRenameCheck } = await import('./document-ui.svelte.js');
  return (await documentRenameCheck(name)).taken ? t('desktopLogbooks.rename.exists') : '';
}

/** What a refused rename says. @param {unknown} e */
export function renameFailure(e) {
  const code = /** @type {any} */ (e)?.code;
  return code === 'EXISTS' ? t('desktopLogbooks.rename.exists') : code === 'CONFLICT' ? t('desktopLogbooks.rename.changed') : '';
}

/** « Fermer le carnet »: the window shows « Carnet fermé », with the counts of the logbook it read now. */
export async function closeLogbook() {
  /** @type {{ dives?: number, sites?: number }} */
  const counts = { dives: logbook.dives.length };
  try {
    counts.sites = /** @type {unknown[]} */ (await BenthicCore.siteQuery({ kind: 'list' })).length;
  } catch {
    // Not fatal: the screen then shows the dives only.
  }
  try {
    await bridge().logbooks.close(counts);
  } catch (e) {
    console.error('Closing the logbook', e);
  }
}

/** What the window does once the logbook is open again: the « Carnet fermé » screen's « Importer un carnet… » and « Nouveau carnet… ». */
const AFTER_OPEN_KEY = 'bc.afterOpen';

/**
 * « Ouvrir » of the « Carnet fermé » screen, and its « Importer un carnet… » and « Nouveau carnet… », which open the
 * logbook first and then ask (they replace it, after confirmation). @param {'import'|'newLogbook'|''} [then]
 */
export async function openRecent(then = '') {
  try {
    if (then) sessionStorage.setItem(AFTER_OPEN_KEY, then);
    await bridge().logbooks.open();
  } catch (e) {
    sessionStorage.removeItem(AFTER_OPEN_KEY);
    console.error('Opening the logbook', e);
  }
}

/** Once the logbook has loaded: what « Carnet fermé » asked for, once. */
export function runAfterOpen() {
  if (!desktopApp || noLogbook) return;
  const then = sessionStorage.getItem(AFTER_OPEN_KEY);
  if (!then) return;
  sessionStorage.removeItem(AFTER_OPEN_KEY);
  if (then === 'newLogbook') void newLogbook();
  else if (then === 'import') void importLogbook();
}

/** @param {'device'|'plus'} kind */
function askReplace(kind) {
  return askReplaceDialog(replaceDialog({ kind, name: getLogbookName() || t('welcomeSteps.defaultName'), n: logbook.dives.length, device: 'desktop', ios: false }, t));
}

/**
 * « Importer un carnet… » of « Carnet fermé »: « Remplacer le carnet ? » when the logbook has dives (with « Exporter
 * d’abord »), then the first launch's import of a whole logbook, which replaces it in place, as on the phones.
 */
export async function importLogbook() {
  const kind = replaceQuestion({ email: logbook.email, benthicPlus: logbook.benthicPlus, repository: logbook.repository, dives: logbook.dives.length });
  const go = await confirmReplace({
    kind,
    ask: () => askReplace(kind || 'device'),
    exportFirst: () => exportOpenLogbook().catch((e) => console.error('Exporting the logbook first', e)),
  });
  if (!go) return;
  enterFromMenu('import', { replace: true });
  logbook.welcome = true;
}

/** « Nouveau carnet… » (task 2026-12-12-589, bureau-nouveau-carnet-remplacer): its dialog (components/DesktopNewLogbook.svelte). */
export function newLogbook() {
  if (noLogbook || desktopSample) return;
  logbooks.newDialog = true;
}

/**
 * « Remplacer » of « Nouveau carnet »: the logbook is emptied in place (the phones' « Remplacer ce carnet » path, its safety
 * copy put back on failure) and takes the name typed. @param {string} name
 */
export async function replaceWithEmpty(name) {
  await replaceOpenLogbook(null);
  await setLogbookName(name);
  if (logbooks.current) logbooks.current = { ...logbooks.current, name };
  await addNewLogbookTypes().catch((/** @type {unknown} */ e) => console.error('Adding the cylinder types', e));
}

/** @param {'newLogbook'|'closeLogbook'} command */
export function runCommand(command) {
  if (command === 'newLogbook') void newLogbook();
  else if (command === 'closeLogbook') closeLogbook();
}

/**
 * Starts listening: the Mac's menu commands, and on Windows and Linux the keyboard. Returns the stop function.
 */
export function enableLogbookCommands() {
  if (!desktopApp) return () => {};
  // A logbook that is a document has its own commands (lib/document-ui.svelte.js documentCommand).
  const offMenu = onMenuCommand((command) => {
    if (doc.on) return;
    if (command === 'newLogbook' || command === 'closeLogbook') runCommand(command);
  });
  /** @param {KeyboardEvent} e */
  const keydown = (e) => {
    if (desktopMac || doc.on) return;
    const command = logbookShortcut(e);
    if (!command) return;
    // Ctrl+W on the start screen closes the window, as in any application.
    if (command === 'closeLogbook' && noLogbook) return;
    e.preventDefault();
    runCommand(command);
  };
  window.addEventListener('keydown', keydown);
  return () => {
    offMenu();
    window.removeEventListener('keydown', keydown);
  };
}

/**
 * « Exporter d’abord… » of « Nouveau carnet… » (task 2026-12-12-589): the logbook's export dialog (pages/DesktopLogbook.svelte),
 * then back to « Nouveau carnet… » with the name typed; below 1200 dp, where the tablet layout has no such dialog, the
 * system's save dialog of a .ssrf, as the phones' « Exporter d’abord ».
 * @param {string} name
 */
export async function exportBeforeNew(name) {
  if (!layout.desktop) return exportOpenLogbook();
  logbooks.newName = name;
  logbooks.newAfterExport = true;
  logbooks.newDialog = false;
  requestExport();
}

/** The export dialog closed: « Nouveau carnet… » again if « Exporter d’abord… » opened it. */
export function exportClosed() {
  if (!logbooks.newAfterExport) return;
  logbooks.newAfterExport = false;
  logbooks.newDialog = true;
}

/** « Nouveau carnet… » closed (cancelled or done). */
export function newDialogClosed() {
  logbooks.newDialog = false;
  logbooks.newName = '';
}
