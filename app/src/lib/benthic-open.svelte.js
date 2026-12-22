// @ts-check
// A `.benthic` file opened from the system (task 2026-12-11-572): the dialog's state and its actions. The file arrives from a
// double click, « Open with » or a drop on the desktop window (desktop/windows.cjs, lib/desktop-open-file.js), or from « Open with
// Benthic » and a share on a phone or a tablet (lib/shared-file.js through lib/open-link.js). The dialog is
// components/BenthicOpenDialog.svelte, mounted once in App.svelte; the pure rules are lib/benthic-open.js and the import is
// lib/benthic-import.js. A full export offers « Ajouter » or « Remplacer » the open logbook; one dive shared as a file is only added
// (task 2026-12-08-556). Nothing is written before the diver confirms, and the import writes only when every step succeeded.
import { f7 } from 'framework7-svelte';
import { BenthicCore } from 'benthic-core';
import { logbook, importData, replaceDeviceLogbook } from './logbook.svelte.js';
import { replaceEligibility } from './replace-logbook.js';
import { benthicPlusSubscriber } from './benthic-plus-state.svelte.js';
import { access, accessEnforced, activationScreen } from './desktop-access.svelte.js';
import { desktopApp, ios } from './layout.svelte.js';
import { noLogbook } from './desktop-logbooks.svelte.js';
import { doc } from './document-state.svelte.js';
import { openDocumentFile } from './document-ui.svelte.js';
import { sharedFile } from './shared-file.svelte.js';
import { benthicProblemDialog } from './replace-logbook-ui.js';
import { getLogbookName } from './settings.svelte.js';
import { addDiveFile, cancelBenthicRun, openBenthicFile, openBenthicSource, runBenthicImport } from './benthic-import.svelte.js';
import { BenthicImportError, isDiveFile } from './benthic-import.js';
import { diveSummary, errorKind, importOptions, listedMedia, replaceConfirmText, replaceState } from './benthic-open.js';
import { readEntry, stagedSource } from './zip-read.js';
import { showSnackbar } from './snackbar.js';
import { importErrorKey } from './deep-link.js';
import { t } from './i18n.js';

/** @typedef {'choice'|'add'|'confirm'|'progress'|'error'|'dive'} Step */

/** What the dialog reads. */
export const openDialog = $state({
  open: false,
  /** @type {Step} */
  step: 'choice',
  fileName: '',
  fileSize: 0,
  exportedAt: '',
  /** @type {import('./benthic-import.js').Counts|null} */
  counts: null,
  /** @type {'add'|'replace'} */
  choice: 'add',
  /** The open logbook's name, as the dialog says it. */
  logbookName: '',
  /** The diver has Benthic+ (Benthic Desktop on the desktop does not): everything is imported, else the dives and the sites. */
  plus: false,
  replaceAllowed: true,
  /** The line under a greyed « Remplacer » (lib/benthic-open.js replaceState). */
  lockKey: '',
  /** One dive shared as a file: its card. @type {import('./benthic-open.js').DiveSummary|null} */
  dive: null,
  diveGear: 0,
  divePhotos: 0,
  /** @type {'damaged'|'tooNew'|'notBenthic'} */
  error: 'damaged',
  /** « Exporter d’abord » is writing the open logbook. */
  exporting: false,
  /** « Choisir un autre fichier » was pressed: the dialog asks its file input to open (a counter the component watches). */
  pickRequests: 0,
});

/**
 * The file behind the dialog. Not reactive: the archive's reader holds bytes and functions.
 * @type {{ inspection: import('./benthic-import.js').Inspection|null, cleanup: () => void, dive?: { add: () => Promise<void>, cancel: () => void } }|null}
 */
let current = null;

/** Whether the diver has Benthic+ here: on the desktop the plan of the window's right, elsewhere the subscription. */
export function hasBenthicPlus() {
  if (desktopApp) return access.plan === 'plus' || benthicPlusSubscriber();
  return benthicPlusSubscriber();
}

/** What « Remplacer » is for the open logbook. */
function eligibility() {
  return replaceEligibility(logbook);
}

/** The open logbook's name. */
function logbookName() {
  return getLogbookName() || t('welcomeSteps.defaultName');
}

/** @param {Step} step */
function show(step) {
  openDialog.step = step;
  openDialog.open = true;
}

/** Ends the dialog: the file's staged copy is deleted. */
function finish() {
  openDialog.open = false;
  openDialog.exporting = false;
  const was = current;
  current = null;
  was?.cleanup();
}

/**
 * The dialog of a file that cannot be opened. On an iPhone and an iPad it is the system's alert (ios-ouvrir-benthic-erreur).
 * @param {{ fileName: string, size: number, error: unknown }} o
 */
function showError({ fileName, size, error }) {
  Object.assign(openDialog, { fileName, fileSize: size, error: errorKind(error) });
  if (!ios) return show('error');
  openDialog.open = false;
  const text = t(errorTextKey(openDialog.error));
  f7.dialog
    .create({
      title: t('openBenthic.errorTitle'),
      text,
      cssClass: 'bc-open-benthic-alert',
      verticalButtons: true,
      buttons: [
        { text: t('dialog.ok'), cssClass: 'bc-open-benthic-alert--strong', onClick: () => finish() },
        { text: t('openBenthic.otherFile'), onClick: () => chooseOtherFile() },
      ],
    })
    .open();
}

/** @param {'damaged'|'tooNew'|'notBenthic'} kind */
export const errorTextKey = (kind) => (kind === 'tooNew' ? 'openBenthic.errorTooNew' : kind === 'notBenthic' ? 'openBenthic.errorNotBenthic' : 'openBenthic.errorDamaged');

/**
 * The card of a dive file: its logbook (one dive) and the lists of its photos and videos, read from the verified archive.
 * @param {import('./benthic-import.js').Inspection} inspection
 */
async function readDiveCard(inspection) {
  const entry = inspection.entries.get('logbook/logbook.ssrf');
  const summary = entry ? diveSummary(new TextDecoder().decode(await readEntry(inspection.source, entry))) : null;
  /** @type {unknown[]} */
  const lists = [];
  for (const f of inspection.files) {
    const e = /^benthic\/media\/[^/]+\.json$/.test(f.path) ? inspection.entries.get(f.path) : undefined;
    if (e) lists.push(JSON.parse(new TextDecoder().decode(await readEntry(inspection.source, e))));
  }
  return { summary, photos: listedMedia(lists) };
}

/**
 * Shows the dialog for an inspected file: « Ajouter cette plongée ? » for one dive shared as a file, else the choice between
 * « Ajouter » and « Remplacer ».
 * @param {{ inspection: import('./benthic-import.js').Inspection, fileName: string, size?: number, cleanup?: () => void,
 *   dive?: { add: () => Promise<void>, cancel: () => void } }} o `dive`: what « Ajouter » and « Annuler » do for a dive file (the
 *   shared file's own path, lib/shared-file.js); without it the dive goes through addDiveFile
 */
export async function showBenthicFile({ inspection, fileName, size = 0, cleanup = () => {}, dive }) {
  if (openDialog.open) finish();
  current = { inspection, cleanup, dive };
  const lock = replaceState(eligibility());
  Object.assign(openDialog, {
    fileName,
    fileSize: size || inspection.counts.bytes,
    exportedAt: inspection.exportedAt,
    counts: inspection.counts,
    choice: 'add',
    logbookName: logbookName(),
    plus: hasBenthicPlus(),
    replaceAllowed: lock.allowed,
    lockKey: lock.lockKey,
    dive: null,
    diveGear: 0,
    divePhotos: 0,
    exporting: false,
  });
  if (isDiveFile(inspection)) {
    try {
      const card = await readDiveCard(inspection);
      Object.assign(openDialog, { dive: card.summary, diveGear: inspection.counts.gear, divePhotos: card.photos });
    } catch {
      // The card stays without its figures: the import itself verifies the file.
    }
    return show('dive');
  }
  show('choice');
}

/**
 * A `.benthic` file the diver picked or dropped: read, then the dialog (or the error).
 * @param {File} file
 */
export async function openBenthicFromFile(file) {
  try {
    const inspection = await openBenthicFile(file);
    await showBenthicFile({ inspection, fileName: file.name, size: file.size });
  } catch (e) {
    showError({ fileName: file.name, size: file.size, error: e });
  }
}

/**
 * A `.benthic` file already in the app's cache (opened from another app, or handed over by the desktop's main process): read in
 * pieces through the plugin; the staged copy is deleted when the dialog ends.
 * @param {{ path: string, size: number, name: string }} staged
 */
export async function openBenthicFromStaged(staged) {
  const cleanup = () => void BenthicCore.discardImport({ path: staged.path }).catch(() => {});
  try {
    const inspection = await openBenthicSource(stagedSource(/** @type {any} */ (BenthicCore), staged.path, staged.size));
    await showBenthicFile({ inspection, fileName: staged.name, size: staged.size, cleanup });
  } catch (e) {
    current = { inspection: null, cleanup };
    showError({ fileName: staged.name, size: staged.size, error: e });
  }
}

/**
 * A .benthic file the desktop's main process handed to this window (a double click, « Open with »; desktop/main.cjs
 * `openBenthic`): the dialog on the window's logbook, or, in a window without a logbook (or whose logbook is not made yet) or under « Pour commencer » (no right yet,
 * task 2026-12-03-483), « Nouveau carnet » of that screen (components/FirstLaunchSteps.svelte, as a file dropped there).
 * @param {{ path: string, size: number, name: string, choice?: string }} staged `choice`: the file itself, for « Ouvrir » (desktop/document.cjs)
 */
export async function openBenthicInWindow(staged) {
  // A file opened at start comes before the window knows its right and has read its logbook: it waits for both (10 s at most).
  for (let waited = 0; ((accessEnforced && !access.ready) || logbook.loading) && waited < 10000; waited += 100) await new Promise((r) => setTimeout(r, 100));
  // Benthic Desktop (task 2026-12-14-596): the logbook is a document, so a whole logbook opens in its place, after the question about the
  // changes; one dive shared as a file is still added.
  if (doc.on && !logbook.welcome && activationScreen(noLogbook, true) === '' && staged.choice && (await isWholeLogbook(staged))) {
    if (await openDocumentFile(staged)) return;
  }
  if (!noLogbook && !logbook.welcome && activationScreen(false) === '') return openBenthicFromStaged(staged);
  try {
    const inspection = await openBenthicSource(stagedSource(/** @type {any} */ (BenthicCore), staged.path, staged.size));
    sharedFile.benthic = { path: staged.path, size: staged.size, name: staged.name, inspection };
  } catch (e) {
    void BenthicCore.discardImport({ path: staged.path }).catch(() => {});
    benthicProblemDialog(staged.name, e);
  }
}

/** @param {{ path: string, size: number }} staged @returns {Promise<boolean>} false too when it cannot be read: the dialog then says why */
async function isWholeLogbook(staged) {
  try {
    return !isDiveFile(await openBenthicSource(stagedSource(/** @type {any} */ (BenthicCore), staged.path, staged.size)));
  } catch {
    return false;
  }
}

/** The error dialog for a file whose reading failed before the dialog (lib/shared-file.js `benthicProblem`). @param {string} fileName @param {unknown} error @param {number} [size] */
export function showBenthicProblem(fileName, error, size = 0) {
  if (openDialog.open) finish();
  showError({ fileName, size, error });
}

/** Choosing a row of « Que voulez-vous faire ? ». @param {'add'|'replace'} choice */
export function choose(choice) {
  if (choice === 'replace' && !openDialog.replaceAllowed) return;
  openDialog.choice = choice;
}

/** « Annuler » and the scrim, Back or Escape: nothing changes. While the import runs, it is the import's « Annuler ». */
export function cancelOpen() {
  if (openDialog.step === 'progress') return void cancelBenthicRun();
  const dive = current?.dive;
  finish();
  dive?.cancel();
}

/** « Retour » of the confirmations. */
export function backToChoice() {
  show('choice');
}

/** « Continuer »: the confirmation of the choice. On an iPhone and an iPad « Remplacer » asks with the system's alert. */
export function continueOpen() {
  if (openDialog.choice === 'add') return show('add');
  if (!openDialog.replaceAllowed) return;
  if (!ios) return show('confirm');
  // The sheet steps aside while the alert asks (ios-ouvrir-benthic-remplacer).
  show('confirm');
  f7.dialog
    .create({
      title: t('openBenthic.replaceTitle', { logbook: openDialog.logbookName }),
      text: confirmText(),
      cssClass: 'bc-open-benthic-alert',
      verticalButtons: true,
      buttons: [
        { text: t('openBenthic.replaceAction'), cssClass: 'bc-dialog-danger bc-open-benthic-alert--strong', onClick: () => void run('replace') },
        { text: t('openBenthic.back'), onClick: () => backToChoice() },
      ],
    })
    .open();
}

/** The text of the replace confirmation. */
export function confirmText() {
  return replaceConfirmText({ logbook: openDialog.logbookName, dives: logbook.dives.length, plus: openDialog.plus, desktop: desktopApp }, t);
}

/** « Ajouter les plongées ». */
export const confirmAdd = () => run('add');
/** « Remplacer » of the confirmation. */
export const confirmReplace = () => run('replace');

/**
 * The import, with the progress in the dialog. « Ajouter »: the dives through the existing import (the core's merge), then what the
 * store does not have; « Remplacer »: the whole logbook from the file. Without Benthic+ the dives and the sites only.
 * @param {'add'|'replace'} choice
 */
async function run(choice) {
  const inspection = current?.inspection;
  if (!inspection) return;
  const name = openDialog.logbookName;
  const options = importOptions(choice, openDialog.plus);
  show('progress');
  try {
    const result = await runBenthicImport(inspection, {
      fileName: openDialog.fileName,
      ...options,
      applyLogbook: async (staged) => {
        if (!staged) return choice === 'add' ? 0 : undefined;
        if (choice === 'add') return importData('logbook.ssrf', { path: staged.path });
        await replaceDeviceLogbook(name, { path: staged.path }, 'logbook.ssrf');
      },
    });
    finish();
    if (options.withMedia) (await import('./dive-media.svelte.js')).refreshMedia();
    if (choice === 'add') showSnackbar(result.nothingNew ? t('benthicImport.doneNothingNew', { name: openDialog.fileName.replace(/\.benthic$/i, '') }) : t('openBenthic.doneAdd', { n: result.dives, name }));
    else showSnackbar(t(result.dives ? 'benthicImport.done' : 'benthicImport.doneNoDives', { name, n: result.dives }));
    if (result.skipped) showSnackbar(t('benthicImport.mediaSkipped', { n: result.skipped }));
  } catch (e) {
    const code = e instanceof BenthicImportError ? e.code : 'FAILED';
    console.error('Open a .benthic file', choice, code, /** @type {any} */ (e)?.cause?.message ?? '');
    if (code === 'CANCELLED') {
      finish();
      showSnackbar(t('benthicImport.cancelled'));
    } else if (code === 'INCOMPLETE' || code === 'TOO_NEW' || code === 'NOT_BENTHIC' || code === 'BAD_LOGBOOK') {
      showError({ fileName: openDialog.fileName, size: openDialog.fileSize, error: e });
    } else {
      finish();
      f7.dialog.create({ title: t('benthicImport.failedTitle'), text: t('benthicImport.failed'), buttons: [{ text: t('dialog.ok') }] }).open();
    }
  }
}

/** « Ajouter » of one dive shared as a file: always added to the open logbook (task 2026-12-08-556). */
export async function addDive() {
  const was = current;
  if (!was?.inspection) return;
  openDialog.open = false;
  current = null;
  try {
    if (was.dive) await was.dive.add();
    else {
      const { dives } = await addDiveFile(was.inspection, openDialog.fileName);
      showSnackbar(t('logbook.imported', { n: dives }));
    }
  } catch (e) {
    console.error('Add a shared dive', /** @type {any} */ (e)?.message ?? e);
    if (e instanceof BenthicImportError && e.code !== 'CANCELLED') showError({ fileName: openDialog.fileName, size: openDialog.fileSize, error: e });
    // The dive import's own answers (already in the logbook: « importNothingNew »), as for any file.
    else if (!(e instanceof BenthicImportError)) f7.dialog.create({ title: t('logbook.importTitle'), text: t(importErrorKey(String(/** @type {any} */ (e)?.message ?? ''))), buttons: [{ text: t('dialog.ok') }] }).open();
  } finally {
    was.cleanup();
  }
}

/**
 * « Exporter d’abord « Mon carnet » »: the open logbook as a `.benthic` file, with its photos and videos, through the system's save
 * dialog (desktop) or share sheet (phone, tablet). The only way back after « Remplacer ».
 */
export async function exportFirst() {
  if (openDialog.exporting) return;
  openDialog.exporting = true;
  try {
    // With its progress card and « Annuler » (to-do #323); a cancel leaves the dialog as it was.
    const { runBenthicExport } = await import('./export-progress.svelte.js');
    await runBenthicExport({ withMedia: true, logbookName: openDialog.logbookName });
  } catch (e) {
    if (!/cancel|abort/i.test(String(/** @type {any} */ (e)?.message ?? e))) {
      console.error('Export before replacing', e);
      showSnackbar(t('openBenthic.exportFailed'));
    }
  } finally {
    openDialog.exporting = false;
  }
}

/** « Choisir un autre fichier »: the dialog's file input opens; the file chosen takes this one's place. */
export function chooseOtherFile() {
  finish();
  openDialog.pickRequests++;
}
