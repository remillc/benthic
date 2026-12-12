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
/** What the start-up opens: the logbook, unless it was closed at the last quit, or the start screen. */
const STARTUP_MODES = ['last', 'ask'];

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

/** The window's title bar text. @param {{ name?: string }|null} descriptor @param {string} [mainName] */
function windowTitle(descriptor, mainName = '') {
  if (!descriptor) return 'Benthic Log';
  const name = descriptor.name || mainName;
  return name ? `Benthic Log · ${name}` : 'Benthic Log';
}

/**
 * What this computer remembers about its logbook: <userData>/logbooks.json.
 *   names     { main: the name the diver gave it }
 *   recent    [the logbook, with when it was last opened], or [] before it was ever opened (the start screen lists it)
 *   startup   'last' (the default) or 'ask' (the start screen)
 *   lastOpen  [the logbook] when it was open at the last quit, else []
 *   single    1 once adoptLegacyLogbook() ran; adoptedFrom: the id of the logbook it adopted, if any; adoptFile: a
 *             file still to import into the logbook (cleared once imported)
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
    return [{ .../** @type {typeof MAIN} */ (this.withSavedName()), openedAt: Number.isFinite(entry.openedAt) ? entry.openedAt : 0 }];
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

  /** « Ouvrir au démarrage » (Réglages › Carnet): 'last' unless the diver chose 'ask'. @returns {'last'|'ask'} */
  startup() {
    const mode = this.read().startup;
    return STARTUP_MODES.includes(mode) ? mode : 'last';
  }

  /** @param {string} mode */
  setStartup(mode) {
    if (!STARTUP_MODES.includes(mode)) throw new Error('BAD_ARGUMENT: start-up mode');
    this.save({ startup: mode });
    return mode;
  }

  /** Whether the logbook was open at the last quit. */
  wasOpen() {
    const data = this.read();
    return Array.isArray(data.lastOpen) && data.lastOpen.some((e) => cleanDescriptor(e));
  }

  /** @param {boolean} open */
  setOpen(open) {
    this.save({ lastOpen: open ? [MAIN] : [] });
  }

  /** The file adoptLegacyLogbook() left to import, if any. @returns {string|null} */
  adoptFile() {
    const file = this.read().adoptFile;
    return typeof file === 'string' && file ? file : null;
  }

  adoptFileDone() {
    this.save({ adoptFile: null });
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
 * Once, on the first start of a version with one logbook: the logbook the app showed becomes the single logbook, and
 * nothing is deleted.
 *   - The logbook of this computer (<userData>/carnet) was the one, or none was ever opened: nothing moves.
 *   - A .ssrf file, a personal-cloud file or a git repository was the one: its git copy (<userData>/logbooks/<id>/repo)
 *     becomes <userData>/carnet. The logbook of this computer, with its account files, goes to
 *     <userData>/before-single-logbook/ first. A git repository keeps its token (git-remote-<id>.bin is copied to the
 *     logbook's git-remote.bin), so it goes on syncing as before; a file or cloud logbook becomes a logbook of this
 *     computer, and its file is never written again. A file changed by another program since Benthic last wrote it (or
 *     without a git copy) is imported instead: `importFile` is returned, and the bridge imports it with the core when
 *     the logbook's helper first starts (bridge.cjs, `adoptFile`).
 * The other logbooks' copies stay in <userData>/logbooks/ and their files where they are.
 * @param {string} userData
 * @param {LogbookStore} store
 * @returns {{ adoptedFrom: string|null, importFile: string|null }}
 */
function adoptLegacyLogbook(userData, store) {
  const data = store.read();
  if (data.single) return { adoptedFrom: typeof data.adoptedFrom === 'string' ? data.adoptedFrom : null, importFile: store.adoptFile() };
  const current = legacyCurrent(data);
  const names = data.names && typeof data.names === 'object' && !Array.isArray(data.names) ? data.names : {};
  const wasOpen = Array.isArray(data.lastOpen) && data.lastOpen.length > 0;
  /** @type {Record<string, any>} */
  const next = {
    single: 1,
    recent: current ? [{ ...MAIN, openedAt: Date.now() }] : [],
    lastOpen: wasOpen ? [MAIN] : [],
    names: typeof names[MAIN_ID] === 'string' ? { [MAIN_ID]: names[MAIN_ID] } : {},
  };
  let adoptedFrom = null;
  let importFile = null;
  if (current && current.kind !== 'main') {
    const cache = path.join(userData, 'logbooks', current.id);
    const repo = path.join(cache, 'repo');
    const meta = readJson(path.join(cache, 'meta.json'));
    // The file of a file logbook, or the working copy of a cloud logbook: the source when the git copy is missing or stale.
    const source = current.kind === 'file' ? current.location : current.kind === 'cloud' ? path.join(cache, 'logbook.ssrf') : '';
    let readable = false;
    let changed = false;
    if (source) {
      try {
        fs.accessSync(source, fs.constants.R_OK);
        readable = true;
        changed = !meta.hash || meta.hash !== fileHash(source);
      } catch {
        // The file is gone or out of reach (the Mac App Store sandbox without its bookmark): the git copy is the logbook.
      }
    }
    const useRepo = fs.existsSync(repo) && !(readable && changed);
    // A git repository's logbook is the core's copy of the remote (under <userData>/.subsurface, by its address): its
    // token is enough to find it again.
    if (useRepo || readable || current.kind === 'git') {
      setMainAside(userData, path.join(userData, 'before-single-logbook'));
      if (useRepo) move(repo, mainRepo(userData));
      else if (readable) importFile = source;
      const token = path.join(userData, `git-remote-${current.id}.bin`);
      if (current.kind === 'git' && fs.existsSync(token)) fs.copyFileSync(token, path.join(userData, 'git-remote.bin'));
      const name = typeof names[current.id] === 'string' && names[current.id].trim() ? names[current.id] : current.name;
      next.names = name ? { [MAIN_ID]: name.slice(0, 100) } : {};
      adoptedFrom = current.id;
    }
  }
  next.adoptedFrom = adoptedFrom;
  next.adoptFile = importFile;
  store.save(next);
  return { adoptedFrom, importFile };
}

module.exports = {
  MAIN,
  MAIN_ID,
  STARTUP_MODES,
  MAIN_CREDENTIALS,
  LogbookStore,
  cleanDescriptor,
  mainRepo,
  setMainAside,
  adoptLegacyLogbook,
  isBenthicFile,
  windowTitle,
};
