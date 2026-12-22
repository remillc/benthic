// SPDX-License-Identifier: GPL-2.0
// What the main process remembers of the logbook document of Benthic Desktop (task 2026-12-14-596; docs/architecture.md,
// section 10): <userData>/document/. Nothing secret is written here except access/, encrypted by the system's keychain.
//   document.json       the open document, the recent ones, the change being applied; written whole, then renamed
//   data/<print>.json   the Benthic data of the last save (pairs of path and text), what « Ignorer » goes back to
//   residue/<id>.json   what a git repository does not hold and this computer keeps for that document
//   access/<id>.bin     the password or token of a place, encrypted
//   git/<id>/           the local copies of a git place's two branches
//   backup/             a file's previous content, while it is written in place
//   set-aside/          the logbook of before the documents, once its owner chose not to save it: never deleted by the app
// The open logbook itself stays <userData>/carnet. The renderer reaches none of this by path (desktop/bridge.cjs `allowed`).
//
// Changing the open logbook (open, new, close, ignore) is a small journal: the new logbook is prepared in opening/, the change is
// written in document.json (`apply`: the point of no return), then the folders are exchanged and the renderer replaces its
// Benthic data. A stop anywhere after that point is finished at the next start; before it, nothing has changed.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { GitRepo } = require('./git-objects.cjs');

const VERSION = 1;
const MAX_RECENT = 10;
/** The state once the logbook is the account's: no document any more; the recent list stays, for a diver who comes back to Benthic Desktop. */
const LEFT = { active: false, current: null, session: false, saving: null, transfer: null };
/** Errors of a file another program holds for a moment (an antivirus, an indexer, a synchronised folder). */
const BUSY = new Set(['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY']);

/** @param {string} code @param {string} [detail] @param {Record<string, unknown>} [more] */
function coded(code, detail, more = {}) {
  return Object.assign(new Error(detail ? `${code}: ${detail}` : code), { code, ...more });
}

const pause = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pauseSync = (/** @type {number} */ ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Written beside the target, put on the disk, then renamed: the old content or the new one, never half of it. @param {string} file @param {string|Buffer} content */
function writeAtomic(file, content, { mode = 0o600 } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  const handle = fs.openSync(tmp, 'w', mode);
  try {
    fs.writeFileSync(handle, content);
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  try {
    renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

/** A rename tried again while another program holds the file. @param {string} from @param {string} to @param {number} [tries] */
function renameSync(from, to, tries = 20) {
  for (let n = 1; ; n++) {
    try {
      return fs.renameSync(from, to);
    } catch (e) {
      if (n >= tries || !BUSY.has(/** @type {any} */ (e).code) || !fs.existsSync(from)) throw e;
      pauseSync(50);
    }
  }
}

/** The short name of the Benthic data of a logbook: equal data gives an equal print (app/src/lib/desktop-document-data.js computes the same). @param {[string, string][]} pairs */
function dataPrint(pairs) {
  return crypto.createHash('sha256').update(JSON.stringify(pairs)).digest('hex');
}

/** @param {unknown} value @returns {value is [string, string][]} */
const isPairs = (value) => Array.isArray(value) && value.every((p) => Array.isArray(p) && p.length === 2 && typeof p[0] === 'string' && typeof p[1] === 'string');

/**
 * @typedef {{ kind: 'file', path: string } | { kind: 'webdav', baseUrl: string, username: string, path: string } | { kind: 'git', url: string, branch: string, username: string }} Place
 * @typedef {{ commit: string, tree: string, data: string }} Baseline the logbook's commit and tree, and the print of its Benthic data
 * @typedef {{ id: string, name: string, place: Place|null, seen: any, sent: any, pendingPush: boolean, savedAt: string, openedAt: number }} Known a document with a place, as the recent list keeps it
 * @typedef {Known & { adopted: boolean, baseline: Baseline|null, renamed?: boolean }} Current `adopted`: the logbook of this computer from before the documents, never saved yet;
 *   `renamed`: a git repository's name changed since its last save (written with the next one)
 * @typedef {{ id: string, carnet: boolean, leaves?: boolean, reset?: string, data: string, prior: Current|null, next: Current|null, setAside: string, previousData: string }} Apply `carnet`: a logbook opens (false: none); `leaves`: the logbook is no document any more (Benthic+); `reset`: the open one goes back to this commit instead, its folder stays; `prior`: the document before, to give the change up while only folders moved
 * @typedef {{ keep: boolean, replace: boolean }} Transfer the document goes to the account of a new Benthic+ subscriber: `keep`: « Conserver », resumed after a stop; `replace`: the account's own logbook may be replaced
 * @typedef {{ version: number, active: boolean, current: Current|null, session: boolean, apply: Apply|null, saving: any, transfer: Transfer|null, recent: Known[] }} State
 */

class DocumentStore {
  /** @param {string} userData */
  constructor(userData) {
    this.userData = userData;
    this.dir = path.join(userData, 'document');
    this.file = path.join(this.dir, 'document.json');
    this.carnet = path.join(userData, 'carnet');
    /** @type {State} */
    this.state = this.readState();
  }

  /** @returns {State} */
  readState() {
    /** @type {State} */
    const empty = { version: VERSION, active: false, current: null, session: false, apply: null, saving: null, transfer: null, recent: [] };
    let text;
    try {
      text = fs.readFileSync(this.file, 'utf8');
    } catch (e) {
      if (/** @type {any} */ (e).code === 'ENOENT') return empty;
      throw e;
    }
    try {
      const value = JSON.parse(text);
      if (value && value.version === VERSION) return { ...empty, ...value };
    } catch {
      // Damaged: kept beside for a look; the logbook is then an unsaved document again, and nothing is deleted.
    }
    fs.renameSync(this.file, `${this.file}.damaged-${Date.now()}`);
    return empty;
  }

  /** Changes the state on the disk first: on a failure the one in memory is the old one too. @param {Partial<State>} changes */
  update(changes) {
    const next = { ...this.state, ...changes };
    writeAtomic(this.file, JSON.stringify(next, null, 1));
    this.state = next;
    return next;
  }

  // --- The snapshots of the Benthic data ---

  /** @param {string} print */
  dataFile(print) {
    if (!/^[0-9a-f]{64}$/.test(print)) throw coded('BAD_ARGUMENT', 'data');
    return path.join(this.dir, 'data', `${print}.json`);
  }

  /** @param {[string, string][]} pairs @param {string} print given by the renderer, checked by nobody else: it names the file */
  keepData(pairs, print) {
    if (!isPairs(pairs)) throw coded('BAD_ARGUMENT', 'data');
    const file = this.dataFile(print);
    if (!fs.existsSync(file)) writeAtomic(file, JSON.stringify(pairs));
  }

  /** @param {string} print @returns {[string, string][]} */
  readData(print) {
    const pairs = JSON.parse(fs.readFileSync(this.dataFile(print), 'utf8'));
    if (!isPairs(pairs)) throw coded('BAD_ARGUMENT', 'data');
    return pairs;
  }

  /** Deletes the snapshots nothing names any more. */
  sweepData() {
    const { current, apply, saving } = this.state;
    const kept = new Set([current?.baseline?.data, apply?.data, apply?.previousData, apply?.next?.baseline?.data, saving?.baseline?.data].filter(Boolean).map((p) => `${p}.json`));
    const dir = path.join(this.dir, 'data');
    for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if (!kept.has(name)) fs.rmSync(path.join(dir, name), { force: true });
  }

  /** @param {string} id @returns {[string, string][]} what this computer keeps for a git document */
  readResidue(id) {
    try {
      const pairs = JSON.parse(fs.readFileSync(path.join(this.dir, 'residue', `${id}.json`), 'utf8'));
      return isPairs(pairs) ? pairs : [];
    } catch {
      return [];
    }
  }

  /** @param {string} id @param {[string, string][]} pairs */
  writeResidue(id, pairs) {
    if (!isPairs(pairs)) throw coded('BAD_ARGUMENT', 'residue');
    writeAtomic(path.join(this.dir, 'residue', `${id}.json`), JSON.stringify(pairs));
  }

  // --- The recent documents ---

  /** @param {string} id @returns {Known|null} */
  known(id) {
    return this.state.recent.find((d) => d.id === id) ?? null;
  }

  /** The recent list with a document first. @param {Known} doc @returns {Known[]} */
  withRecent(doc) {
    const { id, name, place, seen, sent, pendingPush, savedAt, openedAt } = doc;
    const list = [{ id, name, place, seen, sent, pendingPush, savedAt, openedAt }, ...this.state.recent.filter((d) => d.id !== id)];
    // One with versions its server does not have yet is never dropped: its local copy holds the only ones.
    return list.filter((d, i) => i < MAX_RECENT || d.pendingPush);
  }

  // --- The folders of the open logbook ---

  opening() {
    return path.join(this.dir, 'opening');
  }

  /** An empty folder to prepare a logbook in. */
  freshOpening() {
    fs.rmSync(this.opening(), { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    fs.mkdirSync(this.opening(), { recursive: true, mode: 0o700 });
    return this.opening();
  }

  /**
   * Finishes the exchange of the folders of `apply`; run again after a stop, it goes on where it was. The logbook that leaves goes to
   * previous/ first, so that at every moment both are on the disk.
   */
  swapFolders() {
    const apply = this.state.apply;
    if (!apply) return;
    if (apply.reset) {
      new GitRepo(this.carnet).setRef('refs/heads/main', apply.reset);
      return;
    }
    const opened = path.join(this.opening(), 'carnet');
    const previous = path.join(this.dir, 'previous');
    const before = path.join(previous, apply.id);
    // The end of the change was cut after the old logbook was set aside: the folders are done.
    if (apply.setAside && fs.existsSync(path.join(this.dir, 'set-aside', apply.setAside, 'carnet'))) return;
    // The old logbook moves once: when its place in previous/ is free.
    if (!fs.existsSync(before)) {
      fs.rmSync(previous, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
      fs.mkdirSync(previous, { recursive: true });
      if (fs.existsSync(this.carnet)) renameSync(this.carnet, before);
      else fs.mkdirSync(before);
    }
    if (apply.carnet && !fs.existsSync(this.carnet)) renameSync(opened, this.carnet);
  }

  /** Gives the change up, when the exchange of the folders cannot be finished: the logbook that left comes back. Never once the renderer began. */
  giveUpApply() {
    const apply = this.state.apply;
    if (!apply) return;
    const before = path.join(this.dir, 'previous', apply.id);
    if (fs.existsSync(before)) {
      if (fs.existsSync(this.carnet)) {
        fs.mkdirSync(this.opening(), { recursive: true });
        renameSync(this.carnet, path.join(this.opening(), `carnet-${Date.now()}`));
      }
      if (fs.readdirSync(before).length) renameSync(before, this.carnet);
    }
    this.update({ apply: null, current: apply.prior });
  }

  /** The change is applied on both sides: the logbook that left is deleted, or set aside when it was never saved by its owner. */
  finishApply() {
    const apply = this.state.apply;
    if (!apply) return;
    const before = path.join(this.dir, 'previous', apply.id);
    if (apply.setAside) {
      const target = path.join(this.dir, 'set-aside', apply.setAside);
      fs.mkdirSync(target, { recursive: true, mode: 0o700 });
      if (fs.existsSync(before) && !fs.existsSync(path.join(target, 'carnet'))) renameSync(before, path.join(target, 'carnet'));
      if (apply.previousData && !fs.existsSync(path.join(target, 'benthic-data.json'))) fs.copyFileSync(this.dataFile(apply.previousData), path.join(target, 'benthic-data.json'));
    }
    // With Benthic+, the logbook is the account's from here: the same write ends the change and the documents.
    this.update({ apply: null, ...(apply.leaves ? LEFT : {}) });
    this.sweepData();
    // Left-overs only: a folder that cannot go now goes next time.
    for (const dir of [path.join(this.dir, 'previous'), this.opening()]) {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      } catch {
        // Held by another program.
      }
    }
  }
}

module.exports = { DocumentStore, LEFT, writeAtomic, renameSync, dataPrint, isPairs, coded, pause, BUSY };
