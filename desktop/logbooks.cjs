// SPDX-License-Identifier: GPL-2.0
// The logbook of the desktop app (decided on 12 December 2026): one logbook, kept by Benthic in a local git
// repository, <userData>/carnet, as on the phones, in one window. Files enter only through « Importer » and leave
// only through « Exporter ». Node only, no Electron: tested on its own (tests/desktop/logbooks.test.mjs).
//
// The window's descriptor, as the interface sees it (window.benthicDesktop.logbook):
//   { id: 'main', kind: 'main', name, location: '' }, or null while the logbook is closed (« Fermer le carnet »:
//   the start screen).
//
// Until 12 December 2026 the desktop kept several logbooks, one window each: besides 'main', a .ssrf file ('file',
// id f-…), a git repository of the diver ('git', g-…) and a .ssrf file in a personal cloud ('cloud', c-…), each with
// a git copy in <userData>/logbooks/<id>/repo. adoptLegacyLogbook() makes the one the app showed the single logbook,
// once (see its comment).
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAIN_ID = 'main';
const STORE_FILE = 'logbooks.json';

/** The logbook of this computer. */
const MAIN = Object.freeze({ id: MAIN_ID, kind: 'main', name: '', location: '' });

/** The repository of the logbook. @param {string} userData */
const mainRepo = (userData) => path.join(userData, 'carnet');

/** The account files of the logbook (its own git repository or Subsurface cloud account), kept with it. */
const MAIN_CREDENTIALS = ['git-remote.bin', 'cloud-account.bin'];

/** The descriptor of the logbook, with the name the diver gave it; anything else is null. @param {any} value */
function cleanDescriptor(value) {
  if (!value || typeof value !== 'object' || value.id !== MAIN_ID || value.kind !== 'main') return null;
  return { ...MAIN, name: String(value.name ?? '').slice(0, 200) };
}

/** A Benthic export (the full export, or one dive), which the system may hand to the app (task 2026-12-11-572). @param {string} file */
function isBenthicFile(file) {
  return /\.benthic$/i.test(String(file || ''));
}

/** The window's title bar text: « Benthic », without the logbook's name (task 2026-12-12-589). */
function windowTitle() {
  return 'Benthic';
}

/**
 * What this computer remembers about its logbook: <userData>/logbooks.json.
 *   names     { main: the name the diver gave it }
 *   recent    [the logbook, with when it was last opened], or [] before it was ever opened
 *   counts    { dives, sites } of the logbook when it was last closed (the « Carnet fermé » screen shows them)
 *   single    1 once adoptLegacyLogbook() ran; adoptedFrom: the id of the logbook whose git copy it took, if any;
 *             transition: the former file or cloud logbook the transition screen offers to import (cleared once shown)
 */
class LogbookStore {
  /** @param {string} userData @param {() => number} [now] */
  constructor(userData, now = Date.now) {
    this.file = path.join(userData, STORE_FILE);
    this.now = now;
  }

  /** @returns {Record<string, any>} */
  read() {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }

  /** @param {Record<string, any>} patch */
  save(patch) {
    const data = { ...this.read(), version: 2, ...patch };
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  /** The logbook, once it was opened (the start screen lists it). @returns {(typeof MAIN & { openedAt: number })[]} */
  list() {
    const data = this.read();
    const entry = (Array.isArray(data.recent) ? data.recent : []).find((e) => cleanDescriptor(e));
    if (!entry) return [];
    const counts = data.counts && typeof data.counts === 'object' ? data.counts : {};
    const count = (/** @type {unknown} */ n) => (Number.isInteger(n) && /** @type {number} */ (n) >= 0 ? /** @type {number} */ (n) : null);
    return [{ .../** @type {typeof MAIN} */ (this.withSavedName()), openedAt: Number.isFinite(entry.openedAt) ? entry.openedAt : 0, dives: count(counts.dives), sites: count(counts.sites) }];
  }

  /** The logbook was opened. */
  remember() {
    this.save({ recent: [{ ...MAIN, openedAt: this.now() }] });
    return this.list();
  }

  /** The descriptor with the name the diver gave the logbook. */
  withSavedName() {
    const names = this.read().names;
    const name = names && typeof names === 'object' ? names[MAIN_ID] : undefined;
    return typeof name === 'string' && name.trim() && name.length <= 100 ? { ...MAIN, name } : { ...MAIN };
  }

  /** @param {unknown} name */
  rename(name) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) throw new Error('BAD_ARGUMENT: logbook name');
    const data = this.read();
    const names = data.names && typeof data.names === 'object' && !Array.isArray(data.names) ? data.names : {};
    this.save({ names: { ...names, [MAIN_ID]: name.trim() } });
    return { ...MAIN, name: name.trim() };
  }

  /** What the page counted when the logbook was closed. @param {{ dives?: unknown, sites?: unknown }} counts */
  setCounts(counts) {
    const n = (/** @type {unknown} */ v) => (Number.isInteger(v) && /** @type {number} */ (v) >= 0 ? v : null);
    this.save({ counts: { dives: n(counts?.dives), sites: n(counts?.sites) } });
  }

  /** The former file or cloud logbook the transition screen offers, until it was shown. */
  transition() {
    const t = this.read().transition;
    return t && typeof t === 'object' && typeof t.file === 'string' ? t : null;
  }

  transitionDone() {
    this.save({ transition: null });
  }
}

// --- From several logbooks to one (12 December 2026) --------------------------------------------------------------------

const LEGACY_ID = /^[fgc]-[0-9a-f]{12}$/;

/** SHA-1 of a file. @param {string} file */
function fileHash(file) {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
}

/** @param {string} file @returns {Record<string, any>} */
function readJson(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Moves a file or folder, across volumes too. @param {string} from @param {string} to */
function move(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch (e) {
    if (/** @type {any} */ (e).code !== 'EXDEV') throw e;
    fs.cpSync(from, to, { recursive: true });
    fs.rmSync(from, { recursive: true, force: true });
  }
}

/**
 * Sets the logbook of this computer aside: its repository and its account files go into `folder` (emptied first), so
 * that nothing is deleted outright. Answers whether there was anything to set aside.
 * @param {string} userData @param {string} folder
 */
function setMainAside(userData, folder) {
  const items = [path.basename(mainRepo(userData)), ...MAIN_CREDENTIALS].filter((name) => fs.existsSync(path.join(userData, name)));
  if (!items.length) return false;
  fs.rmSync(folder, { recursive: true, force: true });
  for (const name of items) move(path.join(userData, name), path.join(folder, name));
  return true;
}

/** Whether a .ssrf file is a logbook with no dive and no site (a logbook made once and never used). @param {string} file */
function emptyLogbookFile(file) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    return /<divelog[\s>]/.test(text) && !/<(dive|site)[\s>]/.test(text);
  } catch {
    return false;
  }
}

/**
 * Puts the logbook of this computer back from `folder` (setMainAside), only where nothing has taken its place.
 * @param {string} userData @param {string} folder
 */
function putMainBack(userData, folder) {
  if (fs.existsSync(mainRepo(userData))) return;
  for (const name of [path.basename(mainRepo(userData)), ...MAIN_CREDENTIALS]) {
    if (fs.existsSync(path.join(folder, name)) && !fs.existsSync(path.join(userData, name))) move(path.join(folder, name), path.join(userData, name));
  }
}

/**
 * The logbook the app showed at start before 12 December 2026: the first one open at the last quit, else the last one
 * opened. @param {Record<string, any>} data the old logbooks.json
 * @returns {{ id: string, kind: string, name: string, location: string }|null}
 */
function legacyCurrent(data) {
  const valid = (/** @type {any} */ e) => e && typeof e === 'object' && typeof e.id === 'string' && (e.id === MAIN_ID || LEGACY_ID.test(e.id));
  const open = (Array.isArray(data.lastOpen) ? data.lastOpen : []).filter(valid);
  const recent = (Array.isArray(data.recent) ? data.recent : []).filter(valid).sort((a, b) => (Number(b.openedAt) || 0) - (Number(a.openedAt) || 0));
  const pick = open[0] ?? recent[0] ?? null;
  if (!pick) return null;
  const kind = pick.id === MAIN_ID ? 'main' : /** @type {Record<string, string>} */ ({ f: 'file', g: 'git', c: 'cloud' })[pick.id[0]];
  return { id: pick.id, kind, name: String(pick.name ?? ''), location: String(pick.location ?? '') };
}

/**
 * Once, on the first start of a version with one logbook (task 2026-12-12-589), from the logbook the app showed:
 *   - the logbook of this computer (<userData>/carnet), or none ever opened: nothing moves;
 *   - a file or cloud logbook with no dive and no site: nothing moves either, there is nothing to import, and the logbook of
 *     this computer shows (or the first launch). One already offered by the transition screen is withdrawn, and the logbook of
 *     this computer set aside for it is put back (13 December 2026);
 *   - a .ssrf file, or a file in a personal cloud, whose file Benthic can still read: the logbook of this computer, with
 *     its account files, goes to <userData>/before-single-logbook/, so the app starts on an empty logbook, and the
 *     transition screen (« Benthic garde maintenant votre carnet ») offers to import that file (a cloud logbook: the
 *     copy Benthic downloaded, <userData>/logbooks/<id>/logbook.ssrf). Benthic never writes to the file again;
 *   - such a logbook whose file is out of reach, or a git repository of the diver (alpha): its git copy
 *     (<userData>/logbooks/<id>/repo) becomes <userData>/carnet (the logbook of this computer set aside first), and a git
 *     repository keeps its token (git-remote-<id>.bin is copied to git-remote.bin), so nothing is lost.
 * Nothing is deleted: the other copies stay in <userData>/logbooks/ and the files where they are.
 * @param {string} userData
 * @param {LogbookStore} store
 * @returns {{ adoptedFrom: string|null, transition: Record<string, any>|null }}
 */
function adoptLegacyLogbook(userData, store) {
  const data = store.read();
  if (data.single) {
    const offered = store.transition();
    if (offered && emptyLogbookFile(offered.file)) {
      putMainBack(userData, path.join(userData, 'before-single-logbook'));
      store.transitionDone();
    }
    return { adoptedFrom: typeof data.adoptedFrom === 'string' ? data.adoptedFrom : null, transition: store.transition() };
  }
  const current = legacyCurrent(data);
  const names = data.names && typeof data.names === 'object' && !Array.isArray(data.names) ? data.names : {};
  /** @type {Record<string, any>} */
  const next = {
    single: 1,
    recent: current ? [{ ...MAIN, openedAt: Date.now() }] : [],
    names: typeof names[MAIN_ID] === 'string' ? { [MAIN_ID]: names[MAIN_ID] } : {},
    lastOpen: undefined,
    startup: undefined,
  };
  let adoptedFrom = null;
  let transition = null;
  if (current && current.kind !== 'main') {
    const cache = path.join(userData, 'logbooks', current.id);
    const repo = path.join(cache, 'repo');
    const meta = readJson(path.join(cache, 'meta.json'));
    const source = current.kind === 'file' ? current.location : current.kind === 'cloud' ? path.join(cache, 'logbook.ssrf') : '';
    let readable = false;
    if (source) {
      try {
        fs.accessSync(source, fs.constants.R_OK);
        readable = true;
      } catch {
        // Moved, deleted, or out of reach: the git copy is the logbook.
      }
    }
    const empty = readable && emptyLogbookFile(source);
    const name = typeof names[current.id] === 'string' && names[current.id].trim() ? names[current.id] : current.name;
    if (empty) {
      if (!fs.existsSync(mainRepo(userData))) next.recent = [];
    } else if (readable) {
      setMainAside(userData, path.join(userData, 'before-single-logbook'));
      transition = {
        kind: current.kind,
        file: source,
        fileName: current.kind === 'file' ? path.basename(current.location) : path.basename(current.location || source),
        folder: current.kind === 'file' ? path.basename(path.dirname(current.location)) : '',
        provider: current.kind === 'cloud' ? String(meta.provider ?? data.recent?.find?.((/** @type {any} */ e) => e?.id === current.id)?.provider ?? '') : '',
        // The dives of the git copy, when it is the file as Benthic last wrote it.
        repo: fs.existsSync(repo) && meta.hash && meta.hash === fileHash(source) ? `${repo}[main]` : '',
      };
      next.names = {};
      next.recent = [];
    } else if (fs.existsSync(repo) || current.kind === 'git') {
      setMainAside(userData, path.join(userData, 'before-single-logbook'));
      if (fs.existsSync(repo)) move(repo, mainRepo(userData));
      const token = path.join(userData, `git-remote-${current.id}.bin`);
      if (current.kind === 'git' && fs.existsSync(token)) fs.copyFileSync(token, path.join(userData, 'git-remote.bin'));
      next.names = name ? { [MAIN_ID]: name.slice(0, 100) } : {};
      adoptedFrom = current.id;
    }
  }
  next.adoptedFrom = adoptedFrom;
  next.transition = transition;
  store.save(next);
  return { adoptedFrom, transition };
}

module.exports = {
  MAIN,
  MAIN_ID,
  MAIN_CREDENTIALS,
  LogbookStore,
  cleanDescriptor,
  mainRepo,
  setMainAside,
  adoptLegacyLogbook,
  isBenthicFile,
  windowTitle,
};
