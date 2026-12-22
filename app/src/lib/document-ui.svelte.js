// @ts-check
// The screens of the logbook document (Benthic Desktop, task 2026-12-14-596; docs/architecture.md, section 10): saving, opening, making
// and closing a logbook, the question before anything leaves, and what the start of the window still has to ask. Every way there goes
// through this file: the menus, the keyboard, the start screen, a double-clicked file and the window's own close. The work is
// lib/desktop-document.js; the dialogs are components/DocumentHost.svelte, one at a time, each answering the promise of `ask`.
import { BenthicCore } from 'benthic-core';
import { access, accountChanged, desktopReadOnly, mayHaveDocument, startDesktopAccess } from './desktop-access.svelte.js';
import { deviceStore } from './device-store.js';
import { desktopDocument, documentOn, documentState } from './desktop-document.svelte.js';
import { doc } from './document-state.svelte.js';
import { markNewLogbook, NEW_LOGBOOK_KEY } from './desktop-first-launch.js';
import { storeWrites } from './file-store.js';
import { applyDeviceSettings, getLogbookName, setLogbookName } from './settings.svelte.js';
import { logbook, welcomeDone } from './logbook.svelte.js';
import { noLogbookWindow } from './window-logbook.js';
import { showSnackbar } from './snackbar.js';
import { anyDirty } from './leave-guard.js';
import { setBenthicPlusAccount } from './benthic-plus-state.svelte.js';
import { divesSent, placeWords, transferDocument, transferFailure } from './document-transfer.js';
import { createServerLogbook, openServerLogbook, pushToServer } from './server-logbook.js';
import { forgetDeviceAccount, rememberDeviceAccount } from './two-logbooks.js';
import { connection } from './online.svelte.js';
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
    modified = d.divesModified || !!d.renamed || known.print !== d.data;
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
  const stopped = () => !doc.on || transferring;
  // Hidden, the window is looked at once more: the last edit may be younger than the last look.
  let seen = true;
  const look = async () => {
    const visible = !document.hidden;
    if (!working && !stopped() && (visible || seen)) await refresh().catch((e) => console.error('Reading the logbook document', codeOf(e)));
    if (!working) seen = visible;
    if (doc.on) setTimeout(look, 1500);
    else watching = false;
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

/**
 * « Renommer le carnet » of a document (task 2026-12-16-611): the main process renames its file, here or on the WebDAV server, or
 * keeps the name for the git repository's next save (the « • » until then); the app's name follows. A refusal is thrown, with its
 * code (EXISTS, CONFLICT…), for the dialog to say.
 * @param {string} name
 */
export async function renameDocument(name) {
  if (busy || doc.dialog || doc.progress) throw new Error('BUSY');
  busy = true;
  try {
    await desktopDocument().rename({ name });
    await renamed(name);
    await refresh();
  } finally {
    busy = false;
  }
}

/** Whether the document's file can take that name: `taken`, a file of the name is in its folder. @param {string} name @returns {Promise<{ taken: boolean, fileName: string }>} */
export const documentRenameCheck = (name) => desktopDocument().rename({ name, check: true });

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
  // The move to the account is not a question of this window: the document stays whole, and the next start asks again or goes on.
  if (transferring) return say('now');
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
    // A new subscriber's unsaved changes are part of what is sent, and the copy of this computer is enough: nothing is asked twice.
    if (becomesPlus() && (found.action === 'recover' || found.action === 'unreachable')) {
      await service.recover();
      break;
    }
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

// --- Benthic+: « Conserver « Mon carnet » ? » (task 2026-12-14-598; docs/mockups/bureau-transfert-*.dc.html) ---

/** The question was put off (a failure, or the sign-in not done now): not asked again before the network returns or the next start. */
const LATER_KEY = 'bc.transferLater';
/** What the window says once it has started again on the account's logbook. */
const DONE_KEY = 'bc.transferDone';
const EMPTY_PRINT = '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945';

/** The move is on screen: its question, its progress or its failure. */
let transferring = false;
let offering = false;

/** The account has Benthic+ and this computer's logbook is still a document. */
const becomesPlus = () => access.signedIn && access.plan === 'plus';

/** The network came back: the question that was put off may be asked again. */
export const transferAgain = () => sessionStorage.removeItem(LATER_KEY);

/**
 * Asks, once everything on screen is settled (components/DocumentHost.svelte calls it when the plan, the network or the logbook changes).
 * A form with unsaved changes, a dialog or a save in progress goes first.
 */
export async function offerTransfer() {
  if (offering) return;
  offering = true;
  try {
    const due = () => doc.on && becomesPlus() && connection.online && !logbook.welcome && !sessionStorage.getItem(LATER_KEY);
    while (due() && (busy || doc.dialog || doc.progress || working || anyDirty())) await new Promise((r) => setTimeout(r, 500));
    if (due()) await alone(transferFlow);
  } finally {
    offering = false;
  }
}

/** The sign-in over the document, the account's address filled. */
async function signInAgain() {
  sessionStorage.setItem(LATER_KEY, '1');
  const [{ openBenthicPlus }, { flow }] = await Promise.all([import('./open-offer.svelte.js'), import('./first-launch.svelte.js')]);
  openBenthicPlus('signIn');
  flow.server.email = access.email;
}

async function transferFlow() {
  const { active, document: open, transfer } = await documentState();
  if (!active) return releaseDocuments();
  const service = desktopDocument();
  const session = await BenthicCore.serverSessionAccess();
  // A session of before the subscription does not hold the address of the account's logbook: only a sign-in gives it.
  if (!session.repositoryUrl || !session.token) {
    if ((await ask('transferSignIn')) === 'signIn') return signInAgain();
    sessionStorage.setItem(LATER_KEY, '1');
    return;
  }
  transferring = true;
  try {
    await service.flush();
    if (open) await refresh();
    const { name, place, modified } = doc;
    const words = { name, ...placeWords(place) };
    const dives = logbook.dives.length;
    const sites = open ? /** @type {any[]} */ (await BenthicCore.siteQuery({ kind: 'list' })).length : 0;
    // Nothing to keep: the account's logbook opens, without a question.
    const empty = !open || (!dives && !sites && (await service.print()) === EMPTY_PRINT);
    let keep = !empty && !!transfer?.keep;
    let replace = keep && !!transfer?.replace;
    let asking = !empty && !keep;
    for (;;) {
      if (asking) keep = (await ask('transferOffer', { ...words, modified: modified && !!place })) === 'keep';
      asking = false;
      void ask('transferProgress', { name, keep, email: access.email, stage: 'connect', dives, sent: 0 });
      const shown = /** @type {any} */ (doc.dialog);
      const listener = await BenthicCore.addListener('syncProgress', (/** @type {{ message: string }} */ { message }) => {
        if (shown.props.stage === 'send') shown.props.sent = divesSent(message, dives, shown.props.sent);
      });
      try {
        const result = await transferDocument(
          { keep, replace },
          {
            begin: (o) => service.transferBegin(o),
            access: async () => session,
            open: (a) => openServerLogbook(BenthicCore, a),
            create: (a) => createServerLogbook(BenthicCore, a, { source: 'blank' }),
            history: (action, args) => BenthicCore.history(action, args),
            push: () => pushToServer(BenthicCore),
            remember: (url) => rememberDeviceAccount(url),
            forget: () => forgetDeviceAccount(),
            leave: (o) => leaveDocument(o, { ...words, dives }),
          },
          { onStage: (stage) => (shown.props.stage = stage) },
        );
        // The window starts again: the progress stays until then.
        if (result.state === 'done') return;
        shown.done(null);
        if ((await ask('transferReplace', { name, dives: result.dives })) === 'replace') replace = true;
        else keep = false;
      } catch (e) {
        shown.done(null);
        const code = transferFailure(e);
        console.error('Moving the logbook to the account', code, /** @type {any} */ (e)?.code ?? '', e);
        const answer = await ask('transferFailed', { name: open ? name : '', code });
        if (answer === 'signIn') {
          transferring = false;
          return signInAgain();
        }
        if (answer !== 'retry') {
          sessionStorage.setItem(LATER_KEY, '1');
          await service.transferStop();
          return;
        }
      } finally {
        void listener?.remove();
      }
    }
  } catch (e) {
    transferring = false;
    throw e;
  }
}

/** The window becomes the one of a Benthic+ subscriber, then starts again. @param {{ keep: boolean }} o @param {any} words */
async function leaveDocument({ keep }, words) {
  setBenthicPlusAccount({ signedIn: true, email: access.email, subscribed: true });
  welcomeDone();
  // The account's logbook is not the document that stays behind.
  if (!keep) await setLogbookName(t('desktopLogbooks.mainName'), { changed: false });
  sessionStorage.setItem(DONE_KEY, JSON.stringify({ keep, ...words }));
  toldMain = '';
  await bridge().setDocumentWindow?.({ on: false, name: '', modified: false, recents: [] });
  try {
    await desktopDocument().leave({ keep });
  } catch (e) {
    sessionStorage.removeItem(DONE_KEY);
    await refresh().catch(() => {});
    throw e;
  }
}

/** The account's logbook is open: « Votre carnet est dans Benthic+ », then the encrypted-data step when this computer lacks the account's key. */
export async function transferDone() {
  const text = sessionStorage.getItem(DONE_KEY);
  if (!text) return;
  sessionStorage.removeItem(DONE_KEY);
  const { keep, ...words } = JSON.parse(text);
  await alone(async () => {
    if (keep) await ask('transferDone', words);
    const { askUnlock, probeSignInKeys } = await import('./account-sync-flows.svelte.js');
    if ((await probeSignInKeys()).pairNeeded) askUnlock();
  });
}

/** No document in this window any more: the menus and the title of everyone else. */
function releaseDocuments() {
  Object.assign(doc, { on: false, open: false, name: '', modified: false, recents: [] });
  toldMain = '';
  return bridge().setDocumentWindow?.({ on: false, name: '', modified: false, recents: [] });
}

/**
 * A Benthic+ sign-in while this computer's logbook is a document: the first launch must neither download over it nor send it unasked.
 * The window goes back to the document, and the question comes.
 * @param {string} email @returns {Promise<boolean>} false: no document here, the first launch goes on
 */
export async function signedInOverDocument(email) {
  if (!doc.on) return false;
  if (!(await documentState()).active) {
    await releaseDocuments();
    return false;
  }
  transferAgain();
  if (email) setBenthicPlusAccount({ signedIn: true, email, subscribed: true });
  const { leaveFirstLaunch } = await import('./open-offer.svelte.js');
  leaveFirstLaunch();
  await accountChanged();
  return true;
}

/** The first launch of a Benthic Desktop buyer: no logbook yet, but one saved elsewhere can be opened. */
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
