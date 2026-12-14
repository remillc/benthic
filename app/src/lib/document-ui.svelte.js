// @ts-check
// The screens of the logbook document (Benthic Bureau, task 2026-12-14-596; docs/architecture.md, section 10): saving, opening, making
// and closing a logbook, the question before anything leaves, and what the start of the window still has to ask. Every way there goes
// through this file: the menus, the keyboard, the start screen, a double-clicked file and the window's own close. The work is
// lib/desktop-document.js; the dialogs are components/DocumentHost.svelte, one at a time, each answering the promise of `ask`.
import { BenthicCore } from 'benthic-core';
import { access, desktopReadOnly, mayHaveDocument, startDesktopAccess } from './desktop-access.svelte.js';
import { deviceStore } from './device-store.js';
import { desktopDocument, documentOn, documentState } from './desktop-document.svelte.js';
import { doc } from './document-state.svelte.js';
import { markNewLogbook, NEW_LOGBOOK_KEY } from './desktop-first-launch.js';
import { storeWrites } from './file-store.js';
import { applyDeviceSettings, getLogbookName, setLogbookName } from './settings.svelte.js';
import { logbook, welcomeDone } from './logbook.svelte.js';
import { noLogbookWindow } from './window-logbook.js';
import { showSnackbar } from './snackbar.js';
import { t } from './i18n.js';

/** The last change of the app's own data (ms), for « Les modifications faites jusqu’au … »: the dives have their commit's time. */
const EDITED_KEY = 'bc.documentEditedAt';

const bridge = () => /** @type {any} */ (globalThis).benthicDesktop;
const codeOf = (/** @type {unknown} */ e) => String(/** @type {any} */ (e)?.code ?? 'FAILED');

// --- The dialogs ---

let asked = 0;

/** Shows a dialog and waits for its answer (null: cancelled). @param {string} kind @param {any} [props] @returns {Promise<any>} */
function ask(kind, props = {}) {
  return new Promise((resolve) => {
    const n = ++asked;
    doc.dialog = {
      n,
      kind,
      props,
      done: (answer) => {
        if (doc.dialog?.n === n) doc.dialog = null;
        resolve(answer);
      },
    };
  });
}

/** What went wrong, in plain words. @param {'save'|'open'|'other'} what @param {unknown} e */
async function tell(what, e) {
  const code = codeOf(e);
  if (code === 'CANCELLED') return;
  console.error('Logbook document', what, code, /** @type {any} */ (e)?.cause ?? '');
  await ask('message', { title: t(what === 'save' ? 'document.errors.saveTitle' : what === 'open' ? 'document.errors.openTitle' : 'document.errors.otherTitle'), text: errorText(code), kept: what === 'save' });
}

const KNOWN = new Set([
  'UNSAVED', 'NO_PLACE', 'CONFLICT', 'UNSENT', 'NO_VERSION', 'NO_DOCUMENT', 'NOT_AVAILABLE', 'NOT_A_LOGBOOK', 'BAD_LOGBOOK', 'NOT_BENTHIC', 'INCOMPLETE', 'TOO_NEW', 'CANCELLED',
  'NOT_SAVED_LOCALLY', 'CREDENTIALS_NEEDED', 'BAD_CREDENTIALS', 'DENIED', 'BAD_ADDRESS', 'INSECURE_ADDRESS', 'BAD_BRANCH', 'NETWORK', 'SERVER', 'NOT_FOUND', 'NOT_READABLE', 'NOT_WRITABLE',
  'DISK_FULL', 'BUSY', 'WRITE_FAILED', 'TOO_BIG', 'NO_REPOSITORY', 'UNKNOWN_COMMIT', 'FAILED',
]);

/** @param {string} code */
export const errorText = (code) => t(`document.errors.${KNOWN.has(code) ? code : 'FAILED'}`);

/** The end of the save or the opening in progress. @type {Promise<unknown>|null} */
let working = null;

/**
 * One long operation: its progress and « Annuler » after a moment. `leaves`: the window starts again when it works, and the progress
 * stays until then.
 * @template T @param {'saving'|'opening'} kind @param {{ cancellable?: boolean, leaves?: boolean }} o
 * @param {(options: { onProgress: (p: { phase: string, done: number, total: number }) => void, signal: AbortSignal }) => Promise<T>} work @returns {Promise<T>}
 */
async function withProgress(kind, { cancellable = true, leaves = false }, work) {
  const controller = new AbortController();
  doc.progress = { kind, name: doc.name, phase: kind === 'saving' ? 'prepare' : 'fetch', done: 0, total: 0, shown: false, cancel: cancellable ? () => controller.abort() : null };
  const mine = doc.progress;
  const timer = setTimeout(() => doc.progress === mine && (mine.shown = true), 400);
  const run = work({
    signal: controller.signal,
    onProgress: ({ phase, done, total }) => {
      Object.assign(mine, { phase, done, total });
      // The folders are about to change: nothing to cancel any more.
      if (phase === 'build') mine.cancel = null;
    },
  });
  const ended = run.then(() => {}, () => {});
  working = ended;
  let ok = false;
  try {
    const result = await run;
    ok = true;
    return result;
  } finally {
    clearTimeout(timer);
    if (working === ended) working = null;
    if (!(ok && leaves) && doc.progress === mine) doc.progress = null;
  }
}

// --- What the window knows ---

/** The print of the app's data and the write it was read after. */
let known = { count: -1, print: '' };
let toldMain = '';

/** Reads the document again: the name, the place, the recent ones, and whether it is modified. */
export async function refresh() {
  const s = await documentState();
  const d = s.document;
  let modified = false;
  if (d) {
    if (known.count !== storeWrites.count || !known.print) {
      const { count } = storeWrites;
      if (known.count >= 0 && storeWrites.at) deviceStore.setItem(EDITED_KEY, String(storeWrites.at));
      known = { count, print: await desktopDocument().print() };
    }
    modified = d.divesModified || known.print !== d.data;
  }
  Object.assign(doc, {
    on: true,
    open: !!d && !noLogbookWindow(),
    id: d?.id ?? '',
    name: d?.name ?? '',
    saved: !!d?.saved,
    place: d?.place ?? null,
    adopted: !!d?.adopted,
    modified,
    recents: s.recent,
  });
  const word = { on: true, name: doc.open ? doc.name : '', modified, recents: s.recent.map((/** @type {any} */ r) => ({ id: r.id, name: r.name })) };
  const text = JSON.stringify(word);
  if (text !== toldMain) {
    toldMain = text;
    await bridge().setDocumentWindow?.(word);
  }
  return s;
}

/** The window asks before it closes, once the page listens. */
let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  bridge().onClosing?.(() => void closing());
}

let watching = false;
/** The « • » follows the edits: every screen writes the logbook its own way, so the document is looked at again and again. */
function watch() {
  if (watching) return;
  watching = true;
  // Hidden, the window is looked at once more: the last edit may be younger than the last look.
  let seen = true;
  const look = async () => {
    const visible = !document.hidden;
    if (!working && (visible || seen)) await refresh().catch((e) => console.error('Reading the logbook document', codeOf(e)));
    if (!working) seen = visible;
    setTimeout(look, 1500);
  };
  setTimeout(look, 1500);
}

// --- The questions ---

/**
 * Where to save or what to open. @param {'save'|'open'} mode @param {{ discard?: boolean }} [o]
 * @returns {Promise<{ choice: string, kind: string }|null>}
 */
async function choosePlace(mode, { discard = false } = {}) {
  for (;;) {
    const kind = await ask('places', { mode, name: doc.name || t('desktopLogbooks.mainName'), open: doc.open, discard });
    if (!kind) return null;
    if (kind === 'file') {
      try {
        const file = mode === 'save' ? await desktopDocument().chooseSave({ name: doc.name }) : await desktopDocument().chooseOpen({ filter: t('document.places.filter') });
        if (!file.canceled && file.choice) return { choice: file.choice, kind };
      } catch (e) {
        await tell(mode, e);
      }
      continue;
    }
    const choice = await ask(kind, { mode, name: doc.name || t('desktopLogbooks.mainName') });
    return choice ? { choice, kind } : null;
  }
}

/** The password of a document whose server asks for it again. @param {{ id: string, name: string, place: any }} d @returns {Promise<boolean>} */
const askPassword = async (d) => !!(await ask('password', { id: d.id, name: d.name, place: d.place }));

/**
 * « Enregistrer » and « Enregistrer sous… ». @param {{ as?: boolean }} [o] @returns {Promise<boolean>} saved
 */
async function saveFlow({ as = false } = {}) {
  await refresh();
  if (!doc.open) return false;
  /** @type {{ choice: string, kind: string }|null} */
  let to = null;
  let replace = false;
  if (as || !doc.saved || desktopReadOnly()) {
    to = await choosePlace('save');
    if (!to) return false;
  }
  for (;;) {
    const kind = to?.kind ?? doc.place?.kind;
    try {
      const { choice } = to ?? {};
      const s = await withProgress('saving', { cancellable: kind !== 'git' }, (o) => desktopDocument().save({ choice, replace, confirmPersonal: () => ask('personal'), ...o }));
      await renamed(s.document?.name);
      await refresh();
      const d = s.document;
      showSnackbar(d?.pendingPush ? t('document.savedOffline') : s.accessKept === false ? t('document.savedPassword') : s.missingMedia ? t('document.savedMissing', { n: s.missingMedia }) : t('document.saved'));
      return true;
    } catch (e) {
      const code = codeOf(e);
      if (code === 'CANCELLED') return false;
      if (code === 'CONFLICT') {
        const answer = await ask('conflict', { name: doc.name, reason: /** @type {any} */ (e).reason, kind });
        if (answer === 'replace') replace = true;
        else if (answer === 'as') {
          to = await choosePlace('save');
          replace = false;
          if (!to) return false;
        } else return false;
      } else if (code === 'NO_PLACE') {
        to = await choosePlace('save');
        if (!to) return false;
      } else if ((code === 'CREDENTIALS_NEEDED' || code === 'BAD_CREDENTIALS') && !to) {
        if (!(await askPassword(doc))) return false;
      } else {
        await tell('save', e);
        return false;
      }
    }
  }
}

/** The file's name is the logbook's (« Enregistrer sous… », an opening). @param {string|undefined} name */
async function renamed(name) {
  if (name && name !== getLogbookName()) await setLogbookName(name, { changed: false });
}

/**
 * The open logbook is about to leave. @returns {Promise<false|'saved'|'discard'>} false: it stays
 */
async function leaveFlow({ quit = false } = {}) {
  await refresh();
  if (!doc.open || !doc.modified) return 'saved';
  const answer = await ask('question', { name: doc.name, never: !doc.saved, aside: doc.adopted, quit });
  if (answer === 'save') return (await saveFlow()) ? leaveFlow({ quit }) : false;
  return answer === 'dont' ? 'discard' : false;
}

/**
 * Opens another logbook: one of the list (`id`), a file the system opened (`choice`), or what the diver chooses.
 * @param {{ id?: string, choice?: string }} [o]
 */
async function openFlow({ id, choice } = {}) {
  let left = await leaveFlow();
  if (!left) return;
  if (!id && !choice) {
    const from = await choosePlace('open', { discard: left === 'discard' });
    if (!from) return;
    choice = from.choice;
  }
  /** @type {'mine'|'theirs'|undefined} */
  let prefer;
  for (;;) {
    try {
      const discard = left === 'discard';
      if (logbook.welcome) welcomeDone();
      await withProgress('opening', { leaves: true }, (o) => desktopDocument().open({ id, choice, prefer, discard, ...o }));
      return;
    } catch (e) {
      const code = codeOf(e);
      if (code === 'CANCELLED') return;
      if (code === 'UNSAVED') {
        // A change made while the other logbook was read.
        left = await leaveFlow();
        if (!left) return;
      } else if (code === 'CONFLICT' && /** @type {any} */ (e).reason === 'pending') {
        prefer = await ask('pending', { name: doc.recents.find((r) => r.id === id)?.name ?? doc.name });
        if (!prefer) return;
      } else if ((code === 'CREDENTIALS_NEEDED' || code === 'BAD_CREDENTIALS') && id) {
        const recent = doc.recents.find((r) => r.id === id);
        if (!recent || !(await askPassword(recent))) return;
      } else {
        await tell('open', e);
        return;
      }
    }
  }
}

async function createFlow() {
  const left = await leaveFlow();
  if (!left) return;
  try {
    markNewLogbook(sessionStorage);
    await withProgress('opening', { cancellable: false, leaves: true }, () => desktopDocument().create({ name: t('desktopLogbooks.mainName'), discard: left === 'discard' }));
  } catch (e) {
    sessionStorage.removeItem(NEW_LOGBOOK_KEY);
    await tell('other', e);
  }
}

async function closeFlow() {
  const left = await leaveFlow();
  if (!left) return;
  try {
    await desktopDocument().close({ discard: left === 'discard' });
  } catch (e) {
    await tell('other', e);
  }
}

/** One thing at a time: a command given while a dialog or an operation is there does nothing. */
let busy = false;

/** @param {() => Promise<unknown>} flow */
async function alone(flow) {
  if (busy || doc.dialog || doc.progress) return false;
  busy = true;
  try {
    return await flow();
  } catch (e) {
    await tell('other', e);
    return false;
  } finally {
    busy = false;
  }
}

export const saveDocument = () => alone(() => saveFlow());
export const saveDocumentAs = () => alone(() => saveFlow({ as: true }));
/** @param {{ id?: string, choice?: string }} [o] */
export const openDocument = (o) => alone(() => openFlow(o));
export const newDocument = () => alone(createFlow);
export const closeDocument = () => alone(closeFlow);

/** « Retirer de la liste » of the start screen. @param {string} id */
export const forgetDocument = (id) =>
  alone(async () => {
    try {
      await desktopDocument().forget({ id });
      await refresh();
    } catch (e) {
      await tell('other', e);
    }
  });

/** The dives of an earlier version of a git document, whole or one dive: the window starts again on them. @param {string} commit @param {string} [dir] @returns {Promise<boolean>} */
export async function restoreDocumentVersion(commit, dir) {
  try {
    await desktopDocument().restoreVersion(commit, dir);
    return true;
  } catch (e) {
    console.error('Restoring a version', codeOf(e));
    return false;
  }
}

/** @param {string} command @returns {boolean} handled */
export function documentCommand(command) {
  if (!doc.on) return false;
  if (command.startsWith('openRecent:')) void openDocument({ id: command.slice('openRecent:'.length) });
  else if (command === 'openLogbook') void openDocument();
  else if (command === 'newLogbook') void newDocument();
  else if (command === 'closeLogbook') void (doc.open ? closeDocument() : undefined);
  else if (command === 'save' || command === 'saveAs') void (doc.open ? (command === 'save' && !desktopReadOnly() ? saveDocument() : saveDocumentAs()) : undefined);
  else return false;
  return true;
}

// --- The window closes ---

/** The window, « Quitter » or the system asks to close: the question, then the main process is told (desktop/windows.cjs). */
async function closing() {
  const say = (/** @type {string} */ word) => bridge().setDocumentWindow({ closing: word });
  await say('heard');
  // A save in progress goes first; another dialog is answered first.
  if (working) await working;
  if (doc.dialog || busy) return say('cancel');
  // Nobody signed in: the logbook is covered, and its changes are offered at the next start.
  if (!access.signedIn) return say('now');
  busy = true;
  try {
    const left = await leaveFlow({ quit: true });
    if (!left) return await say('cancel');
    if (!doc.open || left === 'saved' || doc.adopted) {
      // The logbook of before the documents stays as it is on this computer.
      await desktopDocument().end().catch((e) => {
        if (codeOf(e) !== 'UNSAVED') throw e;
      });
      return await say('now');
    }
    // « Ne pas enregistrer »: the window goes when the last saved version is back.
    await say('afterChange');
    if (doc.saved) await desktopDocument().ignore();
    else await desktopDocument().close({ discard: true });
  } catch (e) {
    await say('cancel');
    await tell('other', e);
  } finally {
    busy = false;
  }
}

// --- The start of the window ---

/** @type {Promise<boolean>|null} */
let gate = null;

/**
 * Before the logbook is loaded (lib/logbook.svelte.js loadLogbook): makes the buyer's logbook a document, asks what is left to ask.
 * @returns {Promise<boolean>} false: nothing to load, the window starts again or shows the start screen
 */
export function documentGate() {
  return (gate ??= start().then(
    (go) => {
      if (!doc.on) gate = null;
      return go;
    },
    async (e) => {
      // The logbook of this computer loads as it is; the next start tries again.
      console.error('Starting the logbook document', codeOf(e), e);
      return true;
    },
  ));
}

async function start() {
  if (!mayHaveDocument()) return true;
  await startDesktopAccess();
  if (!(await documentOn())) return true;
  doc.on = true;
  listen();
  const before = await documentState();
  const service = desktopDocument();
  const loads = !noLogbookWindow();
  // Nobody signed in: the activation screen covers the logbook; its questions wait for the next start.
  if (!access.signedIn && !before.applying && before.active) {
    await refresh();
    watch();
    return loads;
  }
  for (;;) {
    const found = await service.start({ name: getLogbookName() || t('desktopLogbooks.mainName') });
    if (found.action === 'restarting') return false;
    // The first time, the core may have started again on the new logbook: it gets the settings again.
    if (!before.active) await applyDeviceSettings();
    await renamed(found.state.document?.name);
    await refresh();
    if (found.action === 'recover') {
      if (await recoverFlow(found.state.document)) break;
      return false;
    }
    if (found.action !== 'unreachable') {
      if (found.offline) showSnackbar(t('document.offline'));
      break;
    }
    if (!(await unreachableFlow(String(found.code ?? 'NETWORK')))) return false;
  }
  watch();
  return loads && doc.open;
}

/** « Récupérer les modifications non enregistrées ? » @param {any} d @returns {Promise<boolean>} false: the window starts again */
async function recoverFlow(d) {
  const stored = Number(deviceStore.getItem(EDITED_KEY)) || 0;
  const at = Math.max(Number(d?.divesAt) || 0, known.print !== d?.data ? stored : 0);
  const answer = await ask('recovery', { name: doc.name, at });
  try {
    if (answer === 'ignore') {
      try {
        await desktopDocument().ignore();
      } catch (e) {
        if (codeOf(e) !== 'NO_VERSION') throw e;
        await desktopDocument().close({ discard: true });
      }
      return false;
    }
    await desktopDocument().recover();
  } catch (e) {
    await tell('other', e);
    await desktopDocument().recover().catch(() => {});
  }
  return true;
}

/** The file or the server of the last logbook does not answer. @param {string} code @returns {Promise<boolean>} true: try again */
async function unreachableFlow(code) {
  for (;;) {
    const answer = await ask('unreachable', { name: doc.name, text: errorText(code), password: ['CREDENTIALS_NEEDED', 'BAD_CREDENTIALS'].includes(code) });
    if (answer === 'retry') return true;
    if (answer === 'password') {
      if (await askPassword(doc)) return true;
    } else if (answer === 'as') {
      if (await saveFlow({ as: true })) return true;
    } else {
      try {
        // Unmodified: the logbook itself stays where it is saved, and in the list.
        await desktopDocument().close();
        return false;
      } catch (e) {
        await tell('other', e);
      }
    }
  }
}

/** The first launch of a Benthic Bureau buyer: no logbook yet, but one saved elsewhere can be opened. */
export function documentsOffered() {
  if (doc.on) return;
  doc.on = true;
  listen();
  watch();
}

/** A whole logbook opened from the system while the logbook is a document (lib/benthic-open.svelte.js). @param {{ path: string, choice?: string }} staged @returns {Promise<boolean>} taken */
export async function openDocumentFile(staged) {
  await documentGate();
  if (!doc.on || !staged.choice) return false;
  void BenthicCore.discardImport({ path: staged.path }).catch(() => {});
  await openDocument({ choice: staged.choice });
  return true;
}
