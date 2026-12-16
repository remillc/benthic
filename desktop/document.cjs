// SPDX-License-Identifier: GPL-2.0
// The logbook of Benthic Bureau as a document (task 2026-12-14-596; docs/architecture.md, section 10): a logbook the diver saves,
// to a file, to a git repository or to a WebDAV server. The main process holds what the renderer must not: the places and their
// passwords, the paths the system's dialogs gave, the last saved version and the order in which things are written. The
// renderer's half is app/src/lib/desktop-document.js, which builds and reads the content (a .benthic file, or the files of the
// git repository's second branch) and holds the Benthic data.
//
// Edits are written to the working copy (<userData>/carnet and the renderer's store) as they always were; a save writes a version
// pinned at its start, so an edit made meanwhile leaves the document modified. Two kinds of session, one at a time:
//   save   saveBegin -> saveLogbook (file, WebDAV) -> saveCommit, or saveCancel
//   open   openBegin -> openBuild -> openCommit -> data -> applied, or openCancel (before openCommit)
// A diver who subscribes to Benthic+ leaves the documents (task 2026-12-14-598): transferBegin -> the renderer connects the account's
// repository and, for « Conserver », sends the logbook -> leave, or transferStop. The document itself is neither written nor deleted,
// and until `leave` it stays the logbook of this computer: a stop in between leaves it whole, and the next start goes on.
// The other operations are listed in `ops`. Every answer to the renderer goes through `publicPlace`: no password, no token.
// Nothing here is used before `adopt`: a Benthic+ subscriber's desktop app never has a document.json.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DocumentStore, LEFT, writeAtomic, renameSync, coded, isPairs } = require('./document-store.cjs');
const { GitRepo } = require('./git-objects.cjs');
const { createFilePlace, sha256, fileError } = require('./document-file.cjs');
const webdav = require('./document-webdav.cjs');
const { createGitPlace, readRemote, headsOf, visibility, cleanUrl, cleanBranch, cleanUser, BENTHIC } = require('./document-git.cjs');

const EMPTY_LOG = "<divelog program='benthic' version='3'>\n<settings>\n</settings>\n<divesites>\n</divesites>\n<dives>\n</dives>\n</divelog>\n";
/** The print of no Benthic data at all. */
const EMPTY_PRINT = crypto.createHash('sha256').update('[]').digest('hex');
const SAVE_REF = 'benthic-document-save';
const AUTHOR = 'Benthic <benthic@localhost>';
const FILTERS = [{ name: 'Benthic', extensions: ['benthic'] }];
/** The logbooks of other apps « Ouvrir… » takes (app/src/lib/import-formats.js: the ones that hold a whole logbook and need no question). */
const OTHER_LOGBOOKS = ['ssrf', 'xml', 'uddf', 'udcf', 'sde', 'db', 'log', 'dld', 'divelogs', 'jlb', 'sql'];
const isBenthic = (/** @type {string} */ file) => /\.benthic$/i.test(file);
/** The logbook's name in a git repository's `benthic` branch, when it is not the repository's own (task 2026-12-16-611). */
const NAME_FILE = 'logbook/name.json';
/** The files the `benthic` branch may hold, as the renderer names them. */
const GIT_FILE = /^[a-z][a-z-]*\/((photos|files)\/)?[A-Za-z0-9._-]+\.json$/;
/** Never removed there: the profile (personal data, never written either), and what another app sealed or manages. */
const GIT_FOREIGN = /^(documents|profile|meta|keys)\//;
/** An attached file this computer could not open, still sealed: read and written, never removed. */
const GIT_SEALED = /^documents\/[0-9a-f]+\.json$/;

/** @typedef {import('./document-store.cjs').Place} Place */
/** @typedef {import('./document-store.cjs').Current} Current */
/** @typedef {{ place: Place|null, access: any, remote?: any, bookmark?: string, exists?: boolean, confirmed?: boolean }} Choice */

/** The name of a place in the app's folder: equal places, equal names. @param {Place} place */
function identity(place) {
  const text = place.kind === 'file' ? (process.platform === 'linux' ? place.path : place.path.toLowerCase()) : place.kind === 'git' ? `${place.url}\n${place.branch}` : `${place.baseUrl}\n${place.username}\n${place.path}`;
  return `${place.kind[0]}-${crypto.createHash('sha1').update(text).digest('hex').slice(0, 16)}`;
}

/** What the interface may know of a place. @param {Place|null} place */
function publicPlace(place) {
  if (!place) return null;
  if (place.kind === 'file') return { kind: 'file', fileName: path.basename(place.path), folder: path.dirname(place.path) };
  if (place.kind === 'git') return { kind: 'git', url: place.url, branch: place.branch, username: place.username };
  return { kind: 'webdav', host: new URL(place.baseUrl).host, username: place.username, path: place.path };
}

/** The name a document takes from its place: its file's, or its repository's. @param {Place} place */
function nameOf(place) {
  const last = (place.kind === 'file' ? path.basename(place.path) : (place.kind === 'git' ? new URL(place.url).pathname : place.path).split('/').pop()) ?? '';
  return last.replace(place.kind === 'file' ? /\.[A-Za-z0-9]+$/ : /\.(benthic|git)$/i, '') || last;
}

/** The name a git repository's `benthic` branch keeps, or ''. @param {[string, string][]} files */
function nameIn(files) {
  try {
    const name = JSON.parse(files.find(([p]) => p === NAME_FILE)?.[1] ?? '{}').name;
    return typeof name === 'string' ? name.trim().slice(0, 100) : '';
  } catch {
    return '';
  }
}

/** A name as a file name: the characters no system takes become « _ ». @param {string} name */
const fileStem = (name) => name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'Benthic';

/** The author of a commit, without its date. @param {string} who */
const authorOf = (who) => who.replace(/ \d+ [+-]\d{4}$/, '') || AUTHOR;

/**
 * @param {object} options
 * @param {string} options.userData
 * @param {string} options.tempDir <temp>/benthic: the renderer reads and writes staged files there
 * @param {() => any} options.newHelper a helper of the core of its own, set up (a HostProcess of bridge.cjs)
 * @param {(key: number, open: boolean) => Promise<unknown>} options.setWindow stops the window's helper (its saves finish first) and gives the
 *   window the logbook, or none
 * @param {(key: number) => void} [options.reload] shows the window again, on the logbook or the start screen
 * @param {{ available: () => boolean, encrypt: (text: string) => Buffer, decrypt: (bytes: Buffer) => string }} options.vault the system's keychain
 * @param {() => { dialog: any, BrowserWindow: any }} options.electron
 * @param {() => string} options.documentsFolder where the dialogs start
 * @param {ReturnType<import('./mas-access.cjs').createMasAccess>} options.mas
 * @param {() => boolean} [options.allowHttp] git over http to this computer: the sources only
 * @param {() => boolean} [options.accountLogbook] the logbook belongs to an account or an older git access: never adopted
 * @param {() => void} [options.forgetAccount] forgets the access to the account's repository (a transfer that did not finish)
 * @param {number} [options.fileLimit] the largest file a git host takes; the tests give a small one
 * @param {typeof fs.promises} [options.io] the tests give one that fails
 * @param {(point: string) => void} [options.step] the tests stop the work at a point
 * @param {(key: number, progress: { phase: string, done: number, total: number }) => void} [options.onProgress] what a transfer has sent or received
 * @param {(text: string) => void} [options.log]
 */
function createDocuments({ userData, tempDir, newHelper, setWindow, reload = () => {}, vault, electron, documentsFolder, mas, allowHttp = () => false, accountLogbook = () => false, forgetAccount = () => {}, fileLimit, io, step = () => {}, onProgress = () => {}, log = () => {} }) {
  const store = new DocumentStore(userData);
  const files = createFilePlace({ io });
  const stageDir = path.join(tempDir, 'import');
  /** What a dialog or a connection gave, under a word only this process can read. @type {Map<string, Choice>} */
  const choices = new Map();
  /** Passwords of this session, where the system cannot keep them. @type {Map<string, any>} */
  const memory = new Map();
  /** The save or the opening in progress. @type {any} */
  let session = null;
  /** The logbook was already opened since the app started: unsaved changes then come from no interruption, and the window only starts again. */
  let alive = false;
  /** The transfer with a WebDAV server in progress, which `cancel` stops. @type {AbortController|null} */
  let transfer = null;

  /**
   * A transfer that can be stopped and says how far it is. @template T @param {number} key @param {string} phase
   * @param {(options: { signal: AbortSignal, onProgress: (done: number, total: number) => void }) => Promise<T>} work @returns {Promise<T>}
   */
  async function transferring(key, phase, work) {
    const own = (transfer = new AbortController());
    let told = 0;
    try {
      return await work({
        signal: own.signal,
        onProgress: (done, total) => {
          if (Date.now() - told < 100 && done < total) return;
          told = Date.now();
          onProgress(key, { phase, done, total });
        },
      });
    } finally {
      if (transfer === own) transfer = null;
    }
  }

  /** @template T @param {(call: (method: string, args?: any) => Promise<any>) => Promise<T>} work @returns {Promise<T>} */
  async function withHost(work) {
    const helper = newHelper();
    try {
      return await work((method, args) => helper.call(method, args));
    } finally {
      await helper.stop(5000).catch(() => {});
    }
  }
  const git = createGitPlace({ dir: path.join(store.dir, 'git'), withHost, allowHttp, fileLimit });

  let stagedCount = 0;
  /** A new name in the folder the plugin reads staged files from. @param {string} ending */
  function stageName(ending) {
    fs.mkdirSync(stageDir, { recursive: true, mode: 0o700 });
    return path.join(stageDir, `import-document-${Date.now()}-${++stagedCount}${ending}`);
  }

  // --- The passwords and tokens: one encrypted file per document ---

  const accessFile = (/** @type {string} */ id) => path.join(store.dir, 'access', `${id}.bin`);

  /** @param {string} id @param {any} access @returns {boolean} kept for the next start */
  function keepAccess(id, access) {
    if (!access) return true;
    memory.set(id, access);
    if (!vault.available()) return false;
    try {
      writeAtomic(accessFile(id), vault.encrypt(JSON.stringify(access)));
      return true;
    } catch {
      return false;
    }
  }

  /** @param {{ id: string, place: Place|null }} doc @returns {any} null for a file */
  function accessOf({ id, place }) {
    if (!place || place.kind === 'file') return null;
    const kept = memory.get(id);
    if (kept) return kept;
    try {
      if (vault.available()) return JSON.parse(vault.decrypt(fs.readFileSync(accessFile(id))));
    } catch {
      // None, or a key the system lost.
    }
    throw coded('CREDENTIALS_NEEDED');
  }

  // --- The working copy ---

  const carnet = () => (GitRepo.exists(store.carnet) ? new GitRepo(store.carnet) : null);

  /** The logbook's commit and tree now; null when it has none. */
  function headNow() {
    const repo = carnet();
    const commit = repo?.head('main');
    return repo && commit ? { commit, tree: repo.commit(commit).tree } : null;
  }

  /** Whether the dives changed since the last save: true when it cannot tell. */
  function divesModified() {
    const base = store.state.current?.baseline;
    if (!base) return true;
    try {
      const head = headNow();
      return !head || (head.commit !== base.commit && head.tree !== base.tree);
    } catch {
      return true;
    }
  }

  /** When the dives last changed (ms since the epoch), 0 when it cannot tell. */
  function divesAt() {
    try {
      const head = headNow();
      return head ? /** @type {GitRepo} */ (carnet()).commit(head.commit).time * 1000 : 0;
    } catch {
      return 0;
    }
  }

  /** @param {unknown} print the print of the renderer's data now */
  const isModified = (print) => !!store.state.current && (divesModified() || print !== store.state.current.baseline?.data || !!store.state.current.renamed);

  function state() {
    const s = store.state;
    const doc = s.current;
    return {
      active: s.active,
      applying: !!s.apply,
      account: !s.active && accountLogbook(),
      transfer: s.transfer,
      document: doc && {
        id: doc.id,
        name: doc.name,
        saved: !!doc.place,
        place: publicPlace(doc.place),
        savedAt: doc.savedAt,
        pendingPush: doc.pendingPush,
        adopted: doc.adopted,
        renamed: !!doc.renamed,
        data: doc.baseline?.data ?? null,
        divesModified: divesModified(),
        divesAt: divesAt(),
      },
      recent: s.recent.map((d) => ({ id: d.id, name: d.name, place: publicPlace(d.place), savedAt: d.savedAt, openedAt: d.openedAt, pendingPush: d.pendingPush })),
    };
  }

  // --- Choices ---

  /** @param {Choice} choice */
  function keepChoice(choice) {
    const id = crypto.randomBytes(16).toString('hex');
    choices.set(id, choice);
    return id;
  }

  /** @param {unknown} id @returns {Choice} */
  function choiceOf(id) {
    const choice = choices.get(String(id));
    if (!choice) throw coded('BAD_ARGUMENT', 'choice');
    return choice;
  }

  /** @param {unknown} id @returns {Choice & { place: Place }} */
  function placedChoice(id) {
    const choice = choiceOf(id);
    if (!choice.place) throw coded('BAD_ARGUMENT', 'no place chosen');
    return /** @type {any} */ (choice);
  }

  const windowOf = (/** @type {any} */ event) => electron().BrowserWindow.fromWebContents?.(event.sender) ?? undefined;

  // --- One change of the open logbook (open, new, close, ignore): see document-store.cjs ---

  /**
   * @param {number} key the window
   * @param {{ carnet: boolean, reset?: string, data: [string, string][], dataPrint: string, next: Current|null, current: { print?: string, data?: [string, string][] }, discard: boolean, leaves?: boolean }} change
   *   `leaves`: the logbook is the account's from here (Benthic+); what was not saved at the document's place is set aside
   */
  async function beginApply(key, { carnet: opens, reset, data, dataPrint: print, next, current, discard, leaves = false }) {
    const prior = store.state.current;
    if (prior && !discard && isModified(current.print)) throw coded('UNSAVED');
    let setAside = '';
    let previousData = '';
    if (prior && !reset && (prior.adopted || (leaves && (!prior.place || prior.pendingPush || isModified(current.print))))) {
      // The logbook of before the documents, that its owner leaves without saving it: kept whole in the app's folder.
      if (!isPairs(current.data) || typeof current.print !== 'string') throw coded('BAD_ARGUMENT', 'the data of the logbook set aside');
      store.keepData(current.data, current.print);
      previousData = current.print;
      setAside = new Date().toISOString().replace(/[:.]/g, '-');
    }
    store.keepData(data, print);
    await setWindow(key, false);
    try {
      step('before the journal');
      store.update({
        active: true,
        apply: { id: crypto.randomBytes(8).toString('hex'), carnet: opens, ...(leaves ? { leaves } : {}), ...(reset ? { reset } : {}), data: print, prior, next, setAside, previousData },
        current: next,
        recent: next?.place ? store.withRecent(next) : store.state.recent,
        saving: null,
        session: true,
      });
    } catch (e) {
      await setWindow(key, !!prior).catch(() => {});
      throw fileError(e);
    }
    step('journal written');
    try {
      store.swapFolders();
    } catch (e) {
      log(`Exchanging the logbook's folders: ${/** @type {any} */ (e).code}`);
      store.giveUpApply();
      await setWindow(key, !!prior).catch(() => {});
      throw coded('BUSY');
    }
    step('folders exchanged');
    await setWindow(key, opens);
    dropForgotten();
    return { data };
  }

  /** The passwords, bookmarks and local copies of documents that left the recent list go. What only this computer holds (residue/) stays. */
  function dropForgotten() {
    const kept = new Set([store.state.current?.id, ...store.state.recent.map((d) => d.id)]);
    for (const kind of ['access', 'git']) {
      const dir = path.join(store.dir, kind);
      for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
        const id = name.replace(/\.bin$/, '');
        if (!/^[a-z]-[0-9a-f]{16}$/.test(id) || kept.has(id)) continue;
        try {
          if (kind === 'git') git.forget(id);
          else fs.rmSync(path.join(dir, name), { force: true });
        } catch {
          // Next time.
        }
      }
    }
    for (const id of mas.ids()) if (!kept.has(id)) mas.forget(id);
  }

  /** @param {{ name: string, place?: Place|null }} o @param {Partial<Current>} more @returns {Current} */
  const newDocument = ({ name, place = null }, more) => ({
    id: place ? identity(place) : `n-${crypto.randomBytes(8).toString('hex')}`,
    name,
    place,
    seen: null,
    sent: null,
    pendingPush: false,
    savedAt: '',
    openedAt: Date.now(),
    adopted: false,
    baseline: null,
    ...more,
  });

  const cleanName = (/** @type {unknown} */ name) => {
    const text = String(name ?? '').trim().slice(0, 100);
    if (!text) throw coded('BAD_ARGUMENT', 'no name');
    return text;
  };

  /** @param {string} dir */
  function builtHead(dir) {
    const repo = new GitRepo(dir);
    const commit = repo.head('main');
    if (!commit) throw coded('BAD_LOGBOOK');
    return { commit, tree: repo.commit(commit).tree };
  }

  /** An empty logbook in opening/carnet. */
  async function buildEmpty() {
    const dir = store.freshOpening();
    const source = path.join(dir, 'empty.ssrf');
    fs.writeFileSync(source, EMPTY_LOG);
    const target = path.join(dir, 'carnet');
    await withHost((call) => call('importFile', { source, repo: `${target}[main]` }));
    return builtHead(target);
  }

  // --- Conflicts ---

  /** The SHA-256 of a save that may have reached its place without being recorded. @param {string} id */
  const interrupted = (id) => (store.state.saving?.id === id ? String(store.state.saving.sha256 ?? '') : '');

  /** Whether the server's file is the one of a save whose end is not known. @param {any} access @param {string} remote @param {{ sha256: string, size: number }} intent */
  async function arrived(access, remote, intent) {
    const now = await webdav.stat(access, remote);
    if (!now || now.size !== intent.size) return null;
    const copy = stageName('.tmp');
    try {
      const seen = await webdav.download(access, remote, copy);
      return (await sha256(copy)) === intent.sha256 ? seen : null;
    } finally {
      fs.rmSync(copy, { force: true });
    }
  }

  /**
   * Whether the place holds something else than what this computer last saw there.
   * @param {{ id: string, place: Place|null, seen: any, sent: any }} doc
   * @returns {Promise<{ changed: boolean, missing: boolean, modified: string, now?: any }>}
   */
  async function compare(doc) {
    const place = /** @type {Place} */ (doc.place);
    if (place.kind === 'file') {
      mas.begin(doc.id, place.path);
      return files.compare(place.path, doc.seen, interrupted(doc.id));
    }
    const access = accessOf(doc);
    if (place.kind === 'git') {
      const now = headsOf(await readRemote(access), place.branch);
      return { changed: git.moved(now, doc.seen, doc.sent), missing: !now.logbook, modified: '' };
    }
    const now = await webdav.stat(access, place.path);
    if (!now) return { changed: false, missing: true, modified: '', now };
    const parsed = Date.parse(now.modified);
    const modified = Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
    const same = (doc.seen && webdav.sameVersion(now, doc.seen)) || (interrupted(doc.id) && (await arrived(access, place.path, store.state.saving)));
    return { changed: !same, missing: false, modified, now };
  }

  /** A file the renderer staged: in <temp>/benthic, nowhere else. @param {unknown} value */
  function stagedFile(value) {
    const file = path.resolve(String(value ?? ''));
    const inside = path.relative(tempDir, file);
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside) || !fs.existsSync(file)) throw coded('BAD_ARGUMENT', 'not a staged file');
    return file;
  }

  const managed = (/** @type {string} */ p) => GIT_FILE.test(p) && !GIT_FOREIGN.test(p);

  /** Ends the session in progress; what it staged goes. @param {'save'|'open'} [kind] */
  async function endSession(kind) {
    const s = session;
    if (!s || (kind && s.kind !== kind)) return;
    session = null;
    for (const file of s.staged) fs.rmSync(file, { force: true });
    if (s.helper) await s.helper.stop(5000).catch(() => {});
    if (s.kind === 'save') {
      try {
        carnet()?.setRef(`refs/heads/${SAVE_REF}`, null);
      } catch {
        // A left-over reference is written over by the next save.
      }
    }
  }

  /** @param {'save'|'open'} kind @param {unknown} token */
  function sessionOf(kind, token) {
    if (!session || session.kind !== kind || session.token !== token) throw coded('BAD_ARGUMENT', 'no such session');
    return session;
  }

  const idle = () => {
    if (store.state.apply || session) throw coded('BUSY');
  };

  /** The error of a step, with a code whatever it was. @param {any} e */
  function toCoded(e) {
    if (typeof e?.code !== 'string') return coded('FAILED', String(e?.message ?? e).slice(0, 200));
    return /^(E[A-Z]+|UNKNOWN)$/.test(e.code) ? fileError(e) : e;
  }

  // --- The two ways a save is written ---

  /** @param {any} s @param {any} baseline @param {Partial<Current>} more @returns {Current} */
  const savedDocument = (s, baseline, more) => newDocument({ name: s.name, place: s.doc.place }, { baseline, savedAt: new Date().toISOString(), ...more });

  /** @param {any} s the save @param {any} baseline @param {string} source @returns {Promise<Current>} */
  async function saveToFile(s, baseline, source) {
    const { place, id } = s.doc;
    const intent = { id, place, name: s.name, baseline, sha256: await sha256(source), size: fs.statSync(source).size };
    /** Asked again after the content was built: that can take minutes. @type {any} */
    let found = { missing: true };
    if (!s.isNew && !s.replace) {
      found = await compare(s.doc);
      if (found.changed) throw coded('CONFLICT', '', { reason: 'changed', modified: found.modified });
    }
    let seen;
    if (place.kind === 'file') {
      const guard = async () => {
        if (!s.isNew && !s.replace && (await files.compare(place.path, s.doc.seen, interrupted(id))).changed) throw coded('CONFLICT', '', { reason: 'changed', modified: '' });
        // What will be there, before it is there: a stop in between is recognised at the next start.
        store.update({ saving: intent });
        step('saving');
      };
      seen = await files.replace(source, place.path, { backup: path.join(store.dir, 'backup', `${id}.benthic`), guard });
    } else {
      /** @type {any} */
      let expected;
      if (!s.replace) expected = s.isNew || found.missing ? null : found.now;
      store.update({ saving: intent });
      step('saving');
      try {
        seen = await transferring(s.key, 'send', (options) => webdav.upload(s.access, place.path, source, { expected, ...options }));
      } catch (e) {
        const code = /** @type {any} */ (e).code;
        if (!['NETWORK', 'SERVER', 'CONFLICT', 'CANCELLED'].includes(code)) throw e;
        // The answer was lost, or a proxy sent the file twice: what the server holds says whether it arrived.
        seen = await arrived(s.access, place.path, intent).catch(() => null);
        if (!seen) throw code === 'CONFLICT' ? coded('CONFLICT', '', { reason: s.isNew ? 'exists' : 'changed', modified: '' }) : e;
      }
    }
    step('written');
    return savedDocument(s, baseline, { seen });
  }

  /** @param {any} s the save @param {any} baseline @param {unknown} gitFiles @param {unknown} residue @returns {Promise<Current>} */
  async function saveToGit(s, baseline, gitFiles, residue) {
    const { id } = s.doc;
    if (!isPairs(gitFiles) || !gitFiles.every(([p]) => managed(p) || GIT_SEALED.test(p)) || !isPairs(residue)) throw coded('BAD_ARGUMENT', 'files');
    // First: what the repository will not hold is on this computer before anything else says the document is saved.
    store.writeResidue(id, residue);
    const done = await git.save({
      id,
      access: s.access,
      seen: s.doc.seen,
      sent: s.doc.sent,
      from: { repo: /** @type {GitRepo} */ (carnet()), commit: s.head.commit },
      // The name, when it is not the repository's own: another computer opens it under that name.
      files: s.name !== nameOf(s.doc.place) ? [...gitFiles, [NAME_FILE, JSON.stringify({ format: 1, name: s.name })]] : gitFiles,
      managed,
      replace: s.replace,
      onSend: (sent) => {
        // The heads about to leave: if this save is cut, they are still known as ours.
        const current = store.state.current;
        if (current?.id === id) store.update({ current: { ...current, sent }, recent: store.state.recent.map((d) => (d.id === id ? { ...d, sent } : d)) });
      },
      step,
    });
    return savedDocument(s, baseline, { seen: done.seen, sent: done.sent, pendingPush: done.pending });
  }

  /** A save to a file or a server that was cut between the write and its record: the place says whether it was done. */
  async function finishSaving() {
    const intent = store.state.saving;
    if (!intent) return;
    try {
      let seen = null;
      if (intent.place.kind === 'file') {
        mas.begin(intent.id, intent.place.path);
        const now = await files.look(intent.place.path);
        if (now.sha256 === intent.sha256) seen = now;
      } else seen = await arrived(accessOf(intent), intent.place.path, intent);
      if (seen) {
        const next = newDocument({ name: intent.name, place: intent.place }, { seen, baseline: intent.baseline, savedAt: new Date().toISOString() });
        store.update({ current: next, recent: store.withRecent(next), saving: null });
      } else store.update({ saving: null });
    } catch {
      // The place does not answer: asked again at the next start, and `compare` knows the content as ours.
    }
  }

  /** The account's repository is forgotten: the window holds the document again, or nothing. @param {number} key */
  async function backToDocument(key) {
    await setWindow(key, false);
    forgetAccount();
    if (store.state.current) await setWindow(key, true);
  }

  /** The passwords of the documents' places: nothing uses them with Benthic+. */
  function dropPasswords() {
    memory.clear();
    try {
      fs.rmSync(path.join(store.dir, 'access'), { recursive: true, force: true });
    } catch {
      // Held by another program: encrypted, and unused.
    }
  }

  const ops = {
    state: async () => state(),

    /**
     * The first time a Benthic Bureau buyer's logbook is a document: the logbook of this computer, as it is, unsaved. Nothing moves.
     * @param {{ name?: string, print?: string }} o `print`: of the renderer's data @param {number} key
     */
    async adopt({ name, print }, key) {
      if (store.state.active) return state();
      if (accountLogbook()) throw coded('NOT_AVAILABLE');
      const title = cleanName(name);
      const here = headNow();
      if (here) {
        // An empty logbook has nothing to lose: not modified, and no question when it leaves.
        const empty = print === EMPTY_PRINT && [.../** @type {GitRepo} */ (carnet()).files(here.tree).keys()].every((p) => p === '00-Subsurface');
        if (empty) store.keepData([], EMPTY_PRINT);
        store.update({ active: true, current: newDocument({ name: title }, empty ? { baseline: { ...here, data: EMPTY_PRINT } } : { adopted: true }), session: true });
        return state();
      }
      // No logbook yet: an empty one, which is nothing to save until something is added to it.
      const head = await buildEmpty();
      await setWindow(key, false);
      if (fs.existsSync(store.carnet)) {
        const aside = path.join(store.dir, 'set-aside', new Date().toISOString().replace(/[:.]/g, '-'));
        fs.mkdirSync(aside, { recursive: true, mode: 0o700 });
        renameSync(store.carnet, path.join(aside, 'carnet'));
      }
      renameSync(path.join(store.opening(), 'carnet'), store.carnet);
      await setWindow(key, true);
      const empty = print === EMPTY_PRINT;
      if (empty) store.keepData([], EMPTY_PRINT);
      store.update({ active: true, current: newDocument({ name: title }, empty ? { baseline: { ...head, data: EMPTY_PRINT } } : { adopted: true }), session: true });
      return state();
    },

    /**
     * What the start finds. `print`: the print of the renderer's data now.
     * @param {{ print?: string }} o @param {number} key
     * @returns {Promise<{ action: 'none'|'apply'|'closed'|'recover'|'unreachable'|'changed'|'ready', code?: string, offline?: boolean, state: any }>}
     *   `apply`: a change was interrupted, its data is still to be written (`data`, `applied`); `recover`: the app stopped with unsaved
     *   changes; `unreachable`: the place does not answer (`code`); `changed`: another computer saved since, the document is opened again
     */
    async start({ print }, key) {
      const answer = (/** @type {any} */ action, more = {}) => ({ action, ...more, state: state() });
      if (!store.state.active) return answer('none');
      if (store.state.apply) return answer('apply');
      // The page started again in the middle of a transfer: the document, not the account's logbook, is this window's.
      if (store.state.transfer && accountLogbook()) await backToDocument(key);
      if (!store.state.current) return answer('closed');
      await finishSaving();
      const doc = /** @type {Current} */ (store.state.current);
      if (isModified(print) && !doc.adopted) {
        if (!alive) return answer('recover');
        // Opened from another app, brought back from a version, or the window reloaded: the changes stay, and the save compares the place.
        if (!store.state.session) store.update({ session: true });
        return answer('ready');
      }
      let more = {};
      if (doc.place) {
        try {
          const found = await compare(doc);
          if (found.missing && doc.place.kind !== 'git') return answer('unreachable', { code: 'NOT_FOUND' });
          // Versions this computer has not sent yet are never left for the server's: the save asks.
          if (found.changed && !doc.pendingPush) return answer('changed');
        } catch (e) {
          const code = /** @type {any} */ (e).code ?? 'NETWORK';
          // The git copy of this computer is a whole logbook: it opens without its server.
          if (doc.place.kind !== 'git') return answer('unreachable', { code });
          more = { offline: code === 'NETWORK', code };
        }
      }
      alive = true;
      if (!store.state.session) store.update({ session: true });
      return answer('ready', more);
    },

    /** « Récupérer »: the working copy stays as it is, modified. */
    async recover() {
      alive = true;
      store.update({ session: true });
      return state();
    },

    /** The app or the window is about to close, with nothing unsaved (saved, or given up with `ignore` or `close`). @param {{ print?: string }} o */
    async end({ print }) {
      idle();
      if (isModified(print) && !store.state.current?.adopted) throw coded('UNSAVED');
      if (store.state.session) store.update({ session: false });
      return true;
    },

    // --- Where ---

    /** « Enregistrer sous… », a file: the system's dialog, which asks itself before replacing one. @param {{ name?: string }} o @param {number} _key @param {any} event */
    async chooseSave({ name }, _key, event) {
      const stem = fileStem(String(name ?? store.state.current?.name ?? ''));
      const chosen = await electron().dialog.showSaveDialog(windowOf(event), { defaultPath: path.join(documentsFolder(), `${stem}.benthic`), filters: FILTERS, ...mas.dialogOptions() });
      if (chosen.canceled || !chosen.filePath) return { canceled: true };
      const file = /\.benthic$/i.test(chosen.filePath) ? chosen.filePath : `${chosen.filePath}.benthic`;
      /** @type {Place} */
      const place = { kind: 'file', path: path.resolve(file) };
      // With the extension added here, the dialog did not ask about the file of that name.
      const exists = file !== chosen.filePath && fs.existsSync(file);
      return { canceled: false, choice: keepChoice({ place, access: null, bookmark: chosen.bookmark, exists, confirmed: !exists }), place: publicPlace(place), exists };
    },

    /** « Ouvrir… », a file: a .benthic, or the logbook of another app. @param {{ filter?: string }} o `filter`: the name of these files in the dialog @param {number} _key @param {any} event */
    async chooseOpen({ filter }, _key, event) {
      const filters = [{ name: String(filter ?? 'Benthic').slice(0, 60), extensions: ['benthic', ...OTHER_LOGBOOKS] }, ...FILTERS];
      const chosen = await electron().dialog.showOpenDialog(windowOf(event), { defaultPath: documentsFolder(), properties: ['openFile'], filters, ...mas.dialogOptions() });
      const file = chosen.filePaths?.[0];
      if (chosen.canceled || !file) return { canceled: true };
      /** @type {Place} */
      const place = { kind: 'file', path: path.resolve(file) };
      return { canceled: false, choice: keepChoice({ place, access: null, bookmark: chosen.bookmarks?.[0] }), place: publicPlace(place) };
    },

    /**
     * The check of the « Dépôt git » dialog, for a save (`write`) and for an open: the account, the branches, and whether anyone can
     * read the repository (`visibility`, advice only).
     * @param {{ url?: string, username?: string, token?: string, write?: boolean }} o
     */
    async checkGit({ url, username, token, write }) {
      const address = cleanUrl(url, allowHttp());
      const access = { url: address, username: cleanUser(address, username), token: String(token ?? '').trim(), branch: '' };
      if (!access.token || /[\r\n]/.test(access.token)) throw coded('BAD_CREDENTIALS');
      const [remote, seen] = await Promise.all([readRemote(access, { write: !!write }), visibility(address)]);
      const branches = [...remote.branches.keys()].filter((b) => b !== BENTHIC);
      return { choice: keepChoice({ place: null, access, remote }), visibility: seen, branches, defaultBranch: remote.defaultBranch !== BENTHIC ? remote.defaultBranch : '', empty: remote.branches.size === 0 };
    },

    /** The check of the WebDAV dialog. @param {{ server?: string, username?: string, password?: string }} o */
    async checkWebdav({ server, username, password }) {
      const access = await webdav.checkWebdav({ server, username, password });
      return { choice: keepChoice({ place: null, access }), host: new URL(access.baseUrl).host, username: access.username };
    },

    /** The folders and the .benthic files of a folder of the server. @param {{ choice?: string, folder?: string }} o */
    async listFolder({ choice, folder }) {
      const { access } = choiceOf(choice);
      if (!access?.baseUrl) throw coded('BAD_ARGUMENT', 'not a WebDAV choice');
      return webdav.list(access, webdav.cleanPath(folder));
    },

    /**
     * The branch, or the folder and the file name, of a checked connection. `exists`: something is there already.
     * @param {{ choice?: string, branch?: string, folder?: string, fileName?: string }} o
     */
    async target({ choice: id, branch, folder, fileName }) {
      const choice = choiceOf(id);
      if (choice.access?.url) {
        const name = cleanBranch(branch || choice.remote.defaultBranch || 'main');
        choice.place = { kind: 'git', url: choice.access.url, branch: name, username: choice.access.username };
        choice.access = { ...choice.access, branch: name };
        choice.exists = choice.remote.branches.has(name);
      } else if (choice.access?.baseUrl) {
        const file = String(fileName ?? '').trim();
        if (!file || /[\\/:*?"<>|]/.test(file)) throw coded('BAD_ARGUMENT', 'file name');
        const remote = webdav.cleanPath(`${folder ?? ''}/${/\.benthic$/i.test(file) ? file : `${file}.benthic`}`);
        choice.exists = (await webdav.stat(choice.access, remote)) !== null;
        choice.place = { kind: 'webdav', baseUrl: choice.access.baseUrl, username: choice.access.username, path: remote };
      } else throw coded('BAD_ARGUMENT', 'choice');
      return { choice: id, place: publicPlace(choice.place), exists: choice.exists };
    },

    /** A password or token given again for a document of the list (CREDENTIALS_NEEDED, BAD_CREDENTIALS). @param {{ id?: string, secret?: string, username?: string }} o */
    async credentials({ id, secret, username }) {
      const doc = store.state.current?.id === id ? store.state.current : store.known(String(id));
      if (!doc?.place || doc.place.kind === 'file') throw coded('BAD_ARGUMENT', 'document');
      const { place } = doc;
      let access;
      if (place.kind === 'git') {
        access = { url: place.url, branch: place.branch, username: cleanUser(place.url, username || place.username), token: String(secret ?? '').trim() };
        if (!access.token || /[\r\n]/.test(access.token)) throw coded('BAD_CREDENTIALS');
        await readRemote(access);
      } else {
        access = { baseUrl: place.baseUrl, username: place.username, password: String(secret ?? '') };
        if (!access.password) throw coded('BAD_CREDENTIALS');
        await webdav.stat(access, place.path);
      }
      return { kept: keepAccess(doc.id, access) };
    },

    /** Takes a document off the recent list: its password and this computer's copy go, the document itself stays where it is. @param {{ id?: string }} o */
    async forget({ id }) {
      const doc = store.known(String(id));
      if (!doc) return state();
      // Its last versions are only on this computer.
      if (doc.pendingPush) throw coded('UNSENT');
      store.update({ recent: store.state.recent.filter((d) => d.id !== id) });
      memory.delete(doc.id);
      dropForgotten();
      return state();
    },

    // --- Save ---

    /**
     * Starts a save: the place is compared with what was last seen there, and the logbook's version is pinned.
     * @param {{ choice?: string, replace?: boolean }} o `choice`: « Enregistrer sous… »; `replace`: « Remplacer quand même »
     * @returns {Promise<{ token: string, kind: string, place: any, firstFile: boolean }>} `firstFile`: no file was ever written with the
     *   personal data in clear (the warning shown once)
     * @throws CONFLICT with `reason` (`changed`, `exists`) and `modified`; NO_PLACE: the first save asks where
     */
    async saveBegin({ choice: choiceId, replace = false }, key) {
      idle();
      const current = store.state.current;
      if (!current) throw coded('NO_DOCUMENT');
      const choice = choiceId ? placedChoice(choiceId) : null;
      const place = choice?.place ?? current.place;
      if (!place) throw coded('NO_PLACE');
      const id = identity(place);
      const isNew = !current.place || identity(current.place) !== id;
      const known = store.known(id);
      // A document of the list with versions its server never got: they are not written over unseen.
      if (isNew && known?.pendingPush && !replace) throw coded('CONFLICT', '', { reason: 'exists', modified: '' });
      // The system's dialog asked already whether to replace the file.
      if (choice?.confirmed) replace = true;
      const doc = { id, place, seen: isNew ? null : current.seen, sent: isNew ? null : current.sent };
      if (choice?.access) memory.set(id, choice.access);
      if (choice?.bookmark) mas.remember(id, choice.bookmark);
      const access = accessOf(doc);
      if (place.kind === 'file') mas.begin(id, place.path);
      if (isNew) {
        if (choice?.exists && !replace && place.kind !== 'git') throw coded('CONFLICT', '', { reason: 'exists', modified: '' });
      } else if (!replace && place.kind !== 'git') {
        const found = await compare(doc);
        if (found.changed) throw coded('CONFLICT', '', { reason: 'changed', modified: found.modified });
      }
      const head = headNow();
      const repo = carnet();
      if (!head || !repo) throw coded('BAD_LOGBOOK');
      repo.setRef(`refs/heads/${SAVE_REF}`, head.commit);
      const name = isNew && place.kind !== 'git' ? nameOf(place) : current.name;
      session = { kind: 'save', key, token: crypto.randomBytes(16).toString('hex'), doc, access, isNew, replace, head, staged: [], name };
      step('save begun');
      return { token: session.token, kind: place.kind, place: publicPlace(place), firstFile: place.kind !== 'git' && !store.state.recent.some((d) => d.place && d.place.kind !== 'git') };
    },

    /** The pinned logbook as the file of a .benthic archive, already compressed. @param {{ token?: string }} o */
    async saveLogbook({ token }) {
      const s = sessionOf('save', token);
      const file = stageName('.ssrf');
      s.staged.push(file);
      const info = await withHost(async (call) => {
        const list = JSON.parse(await call('listDives', { repo: `${store.carnet}[${SAVE_REF}]` }));
        const sites = JSON.parse(await call('siteQuery', { kind: 'list' }));
        await call('saveLogbookFile', { path: file });
        return { dives: list.length, sites: sites.length, ...JSON.parse(await call('deflateFile', { path: file })) };
      });
      return { path: file, ...info, compressedSize: fs.statSync(file).size };
    },

    /**
     * Writes the content to its place, then records the save. `file`: the archive, staged; `files` and `residue`: the files of the
     * `benthic` branch, and what stays on this computer; `data`, `print`: the Benthic data that was saved.
     * @param {{ token?: string, file?: string, files?: [string, string][], residue?: [string, string][], data?: [string, string][], print?: string }} o
     * @returns the state, with `accessKept`: false when the system cannot keep the password for the next start
     */
    async saveCommit({ token, file, files: gitFiles, residue, data, print }) {
      const s = sessionOf('save', token);
      try {
        if (!isPairs(data) || typeof print !== 'string') throw coded('BAD_ARGUMENT', 'data');
        store.keepData(data, print);
        const baseline = { ...s.head, data: print };
        const next = s.doc.place.kind === 'git' ? await saveToGit(s, baseline, gitFiles, residue) : await saveToFile(s, baseline, stagedFile(file));
        const kept = keepAccess(next.id, s.access);
        store.update({ current: next, recent: store.withRecent(next), saving: null, session: true });
        step('save recorded');
        store.sweepData();
        dropForgotten();
        return { ...state(), accessKept: kept };
      } catch (e) {
        throw toCoded(e);
      } finally {
        await endSession('save');
      }
    },

    /** @param {{ token?: string }} o */
    async saveCancel({ token }) {
      if (session?.token === token) await endSession('save');
      return true;
    },

    // --- Rename ---

    /**
     * « Renommer le carnet » (task 2026-12-16-611). A file, on this computer or on a WebDAV server, is renamed in its folder:
     * « <name>.benthic » (EXISTS: a file of that name is there, nothing changes). A git repository keeps the name in its `benthic`
     * branch with the next save: the document is modified until then. A document never saved only takes the name.
     * @param {{ name?: string, check?: boolean }} o `check`: only says whether the file's new name is free
     * @returns {Promise<any>} with `check`: `{ taken, fileName }` (`fileName` '' for no file); else the state
     */
    async rename({ name, check = false }) {
      idle();
      const current = store.state.current;
      if (!current) throw coded('NO_DOCUMENT');
      const title = cleanName(name);
      const place = current.place;
      if (place?.kind !== 'file' && place?.kind !== 'webdav') {
        if (check) return { taken: false, fileName: '' };
        if (title !== current.name) store.update({ current: { ...current, name: title, renamed: place?.kind === 'git' ? true : current.renamed } });
        return state();
      }
      const fileName = `${fileStem(title)}.benthic`;
      /** @type {Place} */
      const target =
        place.kind === 'file' ? { ...place, path: path.join(path.dirname(place.path), fileName) } : { ...place, path: `${place.path.includes('/') ? place.path.slice(0, place.path.lastIndexOf('/') + 1) : ''}${fileName}` };
      const id = identity(target);
      // The same file (a change of case where the system does not tell them apart) is never « taken ».
      const moves = target.path !== place.path;
      if (check) {
        if (id === current.id || !moves) return { taken: false, fileName };
        const taken = place.kind === 'file' ? fs.existsSync(target.path) : !!(await webdav.stat(accessOf({ id: current.id, place }), target.path).catch(() => null));
        return { taken, fileName };
      }
      let seen = current.seen;
      if (moves) {
        if (place.kind === 'file') {
          mas.begin(current.id, place.path);
          if (id !== current.id && fs.existsSync(target.path)) throw coded('EXISTS');
          try {
            await fs.promises.rename(place.path, target.path);
          } catch (e) {
            throw fileError(e);
          }
        } else {
          const access = accessOf({ id: current.id, place });
          const now = await webdav.stat(access, place.path);
          if (!now) throw coded('NOT_FOUND');
          // Changed there since this computer read or wrote it: the diver saves or opens it first.
          if (seen && !webdav.sameVersion(now, seen)) throw coded('CONFLICT', '', { reason: 'changed', modified: '' });
          seen = await webdav.move(access, place.path, target.path);
          if (id !== current.id) keepAccess(id, access);
        }
      }
      if (id !== current.id) {
        mas.rename(current.id, id);
        if (memory.has(current.id)) memory.set(id, memory.get(current.id));
      }
      const next = { ...current, id, name: title, place: target, seen };
      const listed = store.state.recent.some((d) => d.id === current.id);
      store.update({ current: next, recent: listed ? store.withRecent(next).filter((d, i) => i === 0 || d.id !== current.id) : store.state.recent });
      dropForgotten();
      return state();
    },

    // --- Open ---

    /**
     * Brings the document to this computer, beside the open one. `choice`: a file, a repository or a server just chosen; `id`: one of the
     * recent list, or the open document again (`changed`). Answers the content the renderer reads: a .benthic file, staged, or the files
     * of the `benthic` branch with what this computer keeps for it.
     * @param {{ choice?: string, id?: string, prefer?: 'mine'|'theirs' }} o
     * @throws CONFLICT with `reason: 'pending'`: versions of this computer were never sent and the server changed; `prefer` answers
     */
    async openBegin({ choice: choiceId, id, prefer }, key) {
      idle();
      const choice = choiceId ? placedChoice(choiceId) : null;
      const current = store.state.current;
      const place = choice?.place ?? (current?.id === id ? current?.place : store.known(String(id))?.place);
      if (!place) throw coded('BAD_ARGUMENT', 'document');
      const docId = identity(place);
      const known = current?.id === docId ? current : store.known(docId);
      if (choice?.access) memory.set(docId, choice.access);
      if (choice?.bookmark) mas.remember(docId, choice.bookmark);
      const access = accessOf({ id: docId, place });
      const token = crypto.randomBytes(16).toString('hex');
      const base = { kind: 'open', token, place, id: docId, access, name: known?.name ?? nameOf(place) };
      /** @type {string[]} */
      const staged = [];
      try {
        if (place.kind === 'git') {
          const opened = await git.open({ id: docId, access, seen: known?.seen ?? null, sent: known?.sent ?? null, pending: known?.pendingPush ?? false, prefer });
          session = { ...base, name: nameIn(opened.files) || base.name, opened, seen: opened.seen, sent: opened.sent, pending: opened.pending, staged };
          return { token, kind: 'git', files: opened.files.filter(([p]) => managed(p) || GIT_SEALED.test(p)), residue: store.readResidue(docId), offline: opened.offline, pending: opened.pending };
        }
        const other = place.kind === 'file' && !isBenthic(place.path);
        const file = stageName(other ? path.extname(place.path).toLowerCase() : '.benthic');
        staged.push(file);
        /** @type {any} */
        let seen;
        if (place.kind === 'file') {
          mas.begin(docId, place.path);
          const before = await files.stat(place.path);
          if (!before) throw coded('NOT_FOUND');
          await fs.promises.copyFile(place.path, file);
          const after = await files.stat(place.path);
          if (!after || after.size !== before.size || after.mtimeMs !== before.mtimeMs) throw coded('BUSY');
          seen = { ...after, sha256: await sha256(file) };
        } else seen = await transferring(key, 'fetch', (options) => webdav.download(access, place.path, file, options));
        session = { ...base, other, seen, sent: null, pending: false, staged };
        return { token, kind: other ? 'other' : place.kind, path: file, size: fs.statSync(file).size, name: nameOf(place) };
      } catch (e) {
        for (const file of staged) fs.rmSync(file, { force: true });
        if (['EACCES', 'EPERM'].includes(/** @type {any} */ (e).code)) throw coded('NOT_READABLE');
        throw toCoded(e);
      }
    },

    /**
     * Makes the logbook's repository beside the open one. `logbook`: the .ssrf taken out of the archive, staged (none for git, and for
     * an archive without a logbook). Answers the dives and the audit of their Benthic ids.
     * @param {{ token?: string, logbook?: string|null }} o
     */
    async openBuild({ token, logbook }) {
      const s = sessionOf('open', token);
      const given = logbook ? stagedFile(logbook) : '';
      const target = path.join(store.freshOpening(), 'carnet');
      s.helper = newHelper();
      try {
        if (s.opened) {
          const from = /** @type {GitRepo} */ (s.opened.repo);
          const version = from.commit(s.opened.commit);
          const repo = GitRepo.init(target);
          await repo.copyTree(from, version.tree);
          repo.setRef('refs/heads/main', repo.writeCommit({ tree: version.tree, author: authorOf(version.author), message: version.message || 'Open the logbook', time: version.time }));
        } else {
          const source = given || path.join(store.opening(), 'empty.ssrf');
          if (!given) fs.writeFileSync(source, EMPTY_LOG);
          await s.helper.call('importFile', { source, repo: `${target}[main]` });
        }
        const list = JSON.parse(await s.helper.call('listDives', { repo: `${target}[main]` }));
        const audit = JSON.parse(await s.helper.call('benthicIds', { action: 'audit', assignments: '{}' }));
        if (s.other && !list.length) throw new Error('no dive in this file');
        s.built = target;
        return { dives: list.length, audit };
      } catch (e) {
        if (['ENOSPC', 'EDQUOT'].includes(/** @type {any} */ (e).code)) throw coded('DISK_FULL');
        throw coded('BAD_LOGBOOK', String(/** @type {any} */ (e).message).slice(0, 200));
      }
    },

    /**
     * The document opens: from here the change is finished whatever happens. `assignments`: the Benthic ids to give; `data`, `print`: the
     * Benthic data of the document; `current`: the print (and, for a logbook set aside, the data) of the one that leaves; `discard`:
     * its unsaved changes are given up. Answers the data to write (`applied` comes next).
     * @param {{ token?: string, assignments?: Record<string, string>, data?: [string, string][], print?: string, current?: any, discard?: boolean }} o @param {number} key
     */
    async openCommit({ token, assignments = {}, data, print, current = {}, discard = false }, key) {
      const s = sessionOf('open', token);
      if (!s.built) throw coded('BAD_ARGUMENT', 'not built');
      if (!isPairs(data) || typeof print !== 'string') throw coded('BAD_ARGUMENT', 'data');
      if (store.state.current && !discard && isModified(current?.print)) throw coded('UNSAVED');
      try {
        if (Object.keys(assignments).length) {
          await s.helper.call('benthicIds', { action: 'assign', assignments: JSON.stringify(assignments) });
          await s.helper.call('saveLocal', {});
        }
        await s.helper.stop(10000);
        s.helper = null;
        const baseline = { ...builtHead(s.built), data: print };
        // The logbook of another app is read, never written: it becomes a logbook that was not saved yet.
        if (s.other) return await beginApply(key, { carnet: true, data, dataPrint: print, next: newDocument({ name: s.name }, {}), current: current ?? {}, discard });
        const next = newDocument({ name: s.name, place: s.place }, { seen: s.seen, sent: s.sent, pendingPush: s.pending, baseline, savedAt: store.known(s.id)?.savedAt ?? '' });
        keepAccess(s.id, s.access);
        return await beginApply(key, { carnet: true, data, dataPrint: print, next, current: current ?? {}, discard });
      } catch (e) {
        throw toCoded(e);
      } finally {
        await endSession('open');
      }
    },

    /** @param {{ token?: string }} o */
    async openCancel({ token }) {
      if (session?.token === token) await endSession('open');
      return true;
    },

    // --- New, close, ignore ---

    /** « Nouveau carnet »: empty, unsaved, unmodified. @param {{ name?: string, print?: string, data?: [string, string][], discard?: boolean }} o @param {number} key */
    async create({ name, print, data, discard = false }, key) {
      idle();
      const title = cleanName(name);
      if (!store.state.active) throw coded('NO_DOCUMENT');
      if (store.state.current && !discard && isModified(print)) throw coded('UNSAVED');
      const baseline = { ...(await buildEmpty()), data: EMPTY_PRINT };
      return beginApply(key, { carnet: true, data: [], dataPrint: EMPTY_PRINT, next: newDocument({ name: title }, { baseline }), current: { print, data }, discard });
    },

    /** « Fermer le carnet »: the window holds no logbook. @param {{ print?: string, data?: [string, string][], discard?: boolean }} o @param {number} key */
    async close({ print, data, discard = false }, key) {
      idle();
      if (!store.state.current) throw coded('NO_DOCUMENT');
      return beginApply(key, { carnet: false, data: [], dataPrint: EMPTY_PRINT, next: null, current: { print, data }, discard });
    },

    /** « Ignorer »: the document as it was last saved (or as it was made); the unsaved changes are gone. @param {any} _o @param {number} key */
    async ignore(_o, key) {
      idle();
      const doc = store.state.current;
      const repo = carnet();
      const head = repo?.head('main');
      let data;
      try {
        if (!doc?.baseline || !repo || !head || !repo.has(doc.baseline.commit)) throw new Error();
        data = store.readData(doc.baseline.data);
      } catch {
        throw coded('NO_VERSION');
      }
      const version = repo.commit(doc.baseline.commit);
      // A commit on top: the history of the working copy keeps what was given up.
      const reset = repo.commit(head).tree === version.tree ? head : repo.writeCommit({ tree: version.tree, parents: [head], author: AUTHOR, message: 'Back to the last saved version' });
      return beginApply(key, { carnet: true, reset, data, dataPrint: doc.baseline.data, next: doc, current: {}, discard: true });
    },

    /** The Benthic data a change leaves the renderer to write; null when there is none. */
    async data() {
      const { apply } = store.state;
      return apply ? { data: store.readData(apply.data), leaves: !!apply.leaves } : null;
    },

    /** The renderer wrote the data: the change is done, the window is shown again. @param {any} _o @param {number} key */
    async applied(_o, key) {
      if (!store.state.apply) return state();
      const { leaves } = store.state.apply;
      store.finishApply();
      if (leaves) {
        dropPasswords();
        await setWindow(key, true);
      }
      alive = true;
      reload(key);
      return state();
    },

    // --- Benthic+: the logbook becomes the account's (task 2026-12-14-598) ---

    /**
     * The diver answered « Conserver » (`keep`) or « Ne pas conserver »: remembered before the account's repository is touched, so that a
     * stop is known for what it is. `replace`: the logbook the account holds may be replaced, not asked twice.
     * @param {{ keep?: boolean, replace?: boolean }} o @param {number} key
     */
    async transferBegin({ keep, replace }, key) {
      idle();
      if (!store.state.active || (keep && !store.state.current)) throw coded('NO_DOCUMENT');
      store.update({ transfer: { keep: keep === true, replace: replace === true } });
      // A closed window has no logbook to connect to the account's repository.
      if (!store.state.current) await setWindow(key, true);
      return state();
    },

    /** The account did not answer and the diver goes on with the document; the question comes back later. @param {any} _o @param {number} key */
    async transferStop(_o, key) {
      idle();
      if (!store.state.transfer) return state();
      await backToDocument(key);
      store.update({ transfer: null });
      reload(key);
      return state();
    },

    /**
     * The account's repository is connected, and holds the logbook when it was kept: the window goes to it. The document stays at its
     * place. Kept, the working copy stays too. Not kept, it leaves as at « Fermer le carnet », set aside when its place does not have
     * all of it; the renderer then empties its data (`data`, `applied`).
     * @param {{ print?: string, data?: [string, string][] }} o @param {number} key
     * @returns {Promise<{ data: [string, string][] }|null>} null: the window starts again
     */
    async leave({ print, data }, key) {
      idle();
      const { transfer: going, current } = store.state;
      if (!going || !accountLogbook()) throw coded('BAD_ARGUMENT', 'no transfer');
      if (current && !going.keep) return beginApply(key, { carnet: false, data: [], dataPrint: EMPTY_PRINT, next: null, current: { print, data }, discard: true, leaves: true });
      step('leaving');
      store.update(LEFT);
      dropPasswords();
      store.sweepData();
      reload(key);
      return null;
    },

    // --- The versions of a git document ---

    /** @param {{ action?: string, args?: string[] }} o */
    async history({ action, args }) {
      const doc = store.state.current;
      if (doc?.place?.kind !== 'git') throw coded('NO_REPOSITORY');
      return git.history(doc.id, doc.place.branch, String(action), Array.isArray(args) ? args.map(String) : []);
    },

    /**
     * The dives of an earlier version come back into the open logbook, as an unsaved change. `dir`: one dive only, by its folder in that
     * version; the folder it has now (another number, another trip) is replaced.
     * @param {{ commit?: string, dir?: string }} o @param {number} key
     */
    async restoreVersion({ commit, dir }, key) {
      idle();
      const doc = store.state.current;
      const from = doc?.place?.kind === 'git' ? git.repoOf(doc.id, 'logbook') : null;
      if (!doc || !from) throw coded('NO_REPOSITORY');
      const id = String(commit);
      if (!/^[0-9a-f]{40}$/.test(id) || !from.contains(from.head(/** @type {any} */ (doc.place).branch), id)) throw coded('UNKNOWN_COMMIT');
      await setWindow(key, false);
      try {
        const repo = /** @type {GitRepo} */ (carnet());
        const version = from.commit(id);
        await repo.copyTree(from, version.tree);
        const tree = dir === undefined ? version.tree : oneDive(repo, version.tree, String(dir));
        repo.setRef('refs/heads/main', repo.writeCommit({ tree, parents: [/** @type {string} */ (repo.head('main'))], author: AUTHOR, message: `Restore: ${version.message.split('\n')[0]}` }));
      } finally {
        await setWindow(key, true);
      }
      reload(key);
      return state();
    },
  };

  /** The logbook now with one dive of another tree. @param {GitRepo} repo @param {string} tree @param {string} dir YYYY/MM/[trip/]DD-Ddd-HH=MM=SS */
  function oneDive(repo, tree, dir) {
    const parts = dir.split('/');
    const month = parts.slice(0, 2).join('/');
    const [, day] = /^(\d{2}-[A-Z][a-z]{2}-\d{2}=\d{2}=\d{2})/.exec(parts.at(-1) ?? '') ?? [];
    const theirs = [...repo.files(tree)].filter(([p]) => p.startsWith(`${dir}/`));
    if (parts.length < 3 || !day || !theirs.length) throw coded('BAD_ARGUMENT', 'dive');
    const files = new Map(repo.files(/** @type {any} */ (headNow()).tree));
    for (const p of files.keys()) if (p.startsWith(`${month}/`) && p.split('/').some((part) => part.startsWith(day))) files.delete(p);
    for (const [p, file] of theirs) files.set(p, file);
    // The trip the dive was in, when the logbook no longer has it.
    for (const [p, file] of repo.files(tree)) if (parts.length > 3 && p === `${parts.slice(0, -1).join('/')}/00-Trip` && !files.has(p)) files.set(p, file);
    return repo.writeTree(files);
  }

  /**
   * Before any window opens: a change that was interrupted finishes its folders. The renderer writes the data next (`start` answers
   * `apply`).
   */
  function boot() {
    if (store.state.apply) {
      try {
        store.swapFolders();
      } catch (e) {
        log(`Finishing the change of logbook: ${/** @type {any} */ (e).code}`);
        store.giveUpApply();
      }
    }
    // A transfer to the account that did not finish: the document is still the logbook of this computer.
    if (store.state.transfer && !store.state.apply) forgetAccount();
  }

  let queue = Promise.resolve();
  /** One operation at a time, in order. @param {any} event @param {string} op @param {any} [options] @returns {Promise<any>} */
  function handle(event, op, options) {
    if (typeof op !== 'string' || (op !== 'cancel' && !Object.hasOwn(ops, op))) return Promise.reject(coded('BAD_ARGUMENT', 'unknown operation'));
    // Not behind the transfer it stops.
    if (op === 'cancel') return Promise.resolve((transfer?.abort(), true));
    const run = queue.then(() => /** @type {any} */ (ops)[op](options && typeof options === 'object' ? options : {}, event.sender.id, event));
    queue = run.then(() => undefined, () => undefined);
    return run;
  }

  return {
    handle,
    boot,
    /** Whether the window opens on the start screen: the diver closed the logbook. */
    startsClosed: () => store.state.active && !store.state.current,
    /** Whether this computer's logbook is a document, whatever the plan is now. */
    active: () => store.state.active,
    /** A file the system opened, as if the diver had chosen it: the word of the choice, never its path. @param {string} file */
    offer: (file) => keepChoice({ place: { kind: 'file', path: path.resolve(file) }, access: null }),
    /** The app quits: the operation in progress ends, then the helper of an unfinished session goes. */
    stop: () => queue.then(() => endSession()),
    store,
  };
}

/**
 * The document's one message. Only the window of the logbook is answered. An error goes as fields: its code, and for a CONFLICT its
 * reason and the date of the other version; never a detail that could hold an address.
 * @param {{ ipcMain: any, documents: ReturnType<typeof createDocuments>, isMain: (event: any) => boolean }} options
 */
function setupDocumentIpc({ ipcMain, documents, isMain }) {
  // Read by the preload before the page: a new Benthic+ subscriber's start then asks about the document first.
  ipcMain.on?.('bc:document-active', (/** @type {any} */ event) => (event.returnValue = isMain(event) && documents.active()));
  ipcMain.handle('bc:document', async (/** @type {any} */ event, /** @type {any} */ op, /** @type {any} */ options) => {
    if (!isMain(event)) return { ok: false, code: 'BAD_ARGUMENT', error: 'BAD_ARGUMENT' };
    try {
      return { ok: true, value: await documents.handle(event, op, options) };
    } catch (e) {
      const { code = 'FAILED', reason, modified } = /** @type {any} */ (e);
      return { ok: false, code, error: String(/** @type {any} */ (e)?.message ?? e), ...(reason ? { reason } : {}), ...(modified ? { modified } : {}) };
    }
  });
}

module.exports = { createDocuments, setupDocumentIpc, publicPlace, identity, EMPTY_PRINT };
