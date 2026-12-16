// SPDX-License-Identifier: GPL-2.0
// The objects of a local git repository, read and written by the main process (task 2026-12-14-596): what the document engine
// needs to copy a version of the logbook from one repository to another byte for byte, to tell whether the logbook changed
// since a version, and to list the versions of a logbook kept in a git repository. The network (clone, push) stays with the
// core's libgit2 (core/libbenthic/bgit.cpp); nothing here talks to a server. SHA-1 repositories only.
// Run: node --test tests/desktop/git-objects.test.mjs
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SHA = /^[0-9a-f]{40}$/;
const PACK_TYPES = { 1: 'commit', 2: 'tree', 3: 'blob', 4: 'tag' };
const TREE_MODE = '40000';

/** Lets the main process breathe in a long loop of file calls. */
const breathe = () => new Promise((resolve) => setImmediate(resolve));

/** @param {string} type @param {Buffer} data */
function hashObject(type, data) {
  return crypto.createHash('sha1').update(`${type} ${data.length}\0`).update(data).digest('hex');
}

/** Applies a git delta to its base. @param {Buffer} base @param {Buffer} delta */
function applyDelta(base, delta) {
  let at = 0;
  const size = () => {
    let value = 0;
    let shift = 0;
    let byte;
    do {
      byte = delta[at++];
      value += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80);
    return value;
  };
  if (size() !== base.length) throw new Error('GIT_CORRUPT: delta base');
  const out = Buffer.alloc(size());
  let to = 0;
  while (at < delta.length) {
    const op = delta[at++];
    if (op & 0x80) {
      let offset = 0;
      let length = 0;
      for (let i = 0; i < 4; i++) if (op & (1 << i)) offset += delta[at++] * 2 ** (8 * i);
      for (let i = 0; i < 3; i++) if (op & (0x10 << i)) length += delta[at++] * 2 ** (8 * i);
      if (!length) length = 0x10000;
      base.copy(out, to, offset, offset + length);
      to += length;
    } else if (op) {
      delta.copy(out, to, at, at + op);
      at += op;
      to += op;
    } else throw new Error('GIT_CORRUPT: delta');
  }
  if (to !== out.length) throw new Error('GIT_CORRUPT: delta size');
  return out;
}

/** The entries of an index file (version 2) and its pack, read whole: a logbook's packs are small. */
class Pack {
  /** @param {string} idxPath */
  constructor(idxPath) {
    this.idx = fs.readFileSync(idxPath);
    if (this.idx.readUInt32BE(0) !== 0xff744f63 || this.idx.readUInt32BE(4) !== 2) throw new Error('GIT_CORRUPT: index');
    this.packPath = idxPath.replace(/\.idx$/, '.pack');
    this.count = this.idx.readUInt32BE(8 + 255 * 4);
    /** @type {Buffer|null} */
    this.bytes = null;
  }

  /** @param {string} sha @returns {number} its offset in the pack, -1 when it is not there */
  offsetOf(sha) {
    const wanted = Buffer.from(sha, 'hex');
    const names = 8 + 256 * 4;
    let low = wanted[0] ? this.idx.readUInt32BE(8 + (wanted[0] - 1) * 4) : 0;
    let high = this.idx.readUInt32BE(8 + wanted[0] * 4);
    while (low < high) {
      const mid = (low + high) >> 1;
      const order = this.idx.compare(wanted, 0, 20, names + mid * 20, names + mid * 20 + 20);
      if (order === 0) {
        const offsets = names + this.count * 24;
        const offset = this.idx.readUInt32BE(offsets + mid * 4);
        if (!(offset & 0x80000000)) return offset;
        return Number(this.idx.readBigUInt64BE(offsets + this.count * 4 + (offset & 0x7fffffff) * 8));
      }
      if (order < 0) low = mid + 1;
      else high = mid;
    }
    return -1;
  }

  /** @param {number} offset @param {(sha: string) => { type: string, data: Buffer }} other @returns {{ type: string, data: Buffer }} */
  readAt(offset, other) {
    const pack = (this.bytes ??= fs.readFileSync(this.packPath));
    let at = offset;
    let byte = pack[at++];
    const kind = (byte >> 4) & 7;
    while (byte & 0x80) byte = pack[at++];
    if (PACK_TYPES[kind]) return { type: PACK_TYPES[kind], data: zlib.inflateSync(pack.subarray(at)) };
    /** @type {{ type: string, data: Buffer }} */
    let base;
    if (kind === 6) {
      byte = pack[at++];
      let back = byte & 0x7f;
      while (byte & 0x80) {
        byte = pack[at++];
        back = (back + 1) * 128 + (byte & 0x7f);
      }
      base = this.readAt(offset - back, other);
    } else if (kind === 7) {
      base = other(pack.toString('hex', at, at + 20));
      at += 20;
    } else throw new Error('GIT_CORRUPT: pack entry');
    return { type: base.type, data: applyDelta(base.data, zlib.inflateSync(pack.subarray(at))) };
  }
}

/** @typedef {{ mode: string, name: string, sha: string }} TreeEntry */
/** @typedef {{ id: string, tree: string, parents: string[], author: string, committer: string, time: number, message: string }} Commit */

class GitRepo {
  /** @param {string} dir the folder of the repository: a working copy, or a bare one */
  constructor(dir) {
    this.dir = fs.existsSync(path.join(dir, '.git')) ? path.join(dir, '.git') : dir;
    /** @type {Map<string, Pack>} */
    this.packs = new Map();
  }

  /** Whether a folder holds a repository. @param {string} dir */
  static exists(dir) {
    return [path.join(dir, '.git'), dir].some((d) => fs.existsSync(path.join(d, 'HEAD')) && fs.existsSync(path.join(d, 'objects')));
  }

  /**
   * A new empty repository, as libgit2 makes the logbook's. HEAD names a branch that is never written (« master »), as in the
   * repositories Subsurface creates: the logbook is read from its branch, no files are checked out beside it.
   * @param {string} dir @param {{ url: string, branch: string }} [origin] the server its branch goes to
   */
  static init(dir, origin) {
    const git = path.join(dir, '.git');
    for (const d of ['objects/info', 'objects/pack', 'refs/heads', 'refs/tags']) fs.mkdirSync(path.join(git, d), { recursive: true });
    fs.writeFileSync(path.join(git, 'config'), '[core]\n\trepositoryformatversion = 0\n\tfilemode = false\n\tbare = false\n\tlogallrefupdates = true\n' + (origin ? `[remote "origin"]\n\turl = ${origin.url}\n\tfetch = +refs/heads/${origin.branch}:refs/remotes/origin/${origin.branch}\n` : ''));
    fs.writeFileSync(path.join(git, 'HEAD'), 'ref: refs/heads/master\n');
    return new GitRepo(dir);
  }

  /** @param {string} name e.g. refs/heads/main @returns {string|null} */
  ref(name) {
    try {
      const text = fs.readFileSync(path.join(this.dir, name), 'utf8').trim();
      if (text.startsWith('ref: ')) return this.ref(text.slice(5));
      if (SHA.test(text)) return text;
    } catch {
      // Not a loose reference: perhaps a packed one.
    }
    try {
      for (const line of fs.readFileSync(path.join(this.dir, 'packed-refs'), 'utf8').split('\n')) {
        if (line.slice(41).trim() === name && SHA.test(line.slice(0, 40))) return line.slice(0, 40);
      }
    } catch {
      // No packed references.
    }
    return null;
  }

  /** @param {string} branch */
  head(branch) {
    return this.ref(`refs/heads/${branch}`);
  }

  /** Writes a reference, or removes it (null). @param {string} name @param {string|null} sha */
  setRef(name, sha) {
    const file = path.join(this.dir, name);
    if (sha === null) {
      fs.rmSync(file, { force: true });
      const packed = path.join(this.dir, 'packed-refs');
      if (this.ref(name) !== null) {
        const kept = fs.readFileSync(packed, 'utf8').split('\n').filter((line) => line.slice(41).trim() !== name);
        fs.writeFileSync(`${packed}.tmp`, kept.join('\n'));
        fs.renameSync(`${packed}.tmp`, packed);
      }
      return;
    }
    if (!SHA.test(sha)) throw new Error('BAD_ARGUMENT: not a commit');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.lock`, `${sha}\n`);
    fs.renameSync(`${file}.lock`, file);
  }

  /** @param {string} sha */
  loosePath(sha) {
    return path.join(this.dir, 'objects', sha.slice(0, 2), sha.slice(2));
  }

  /** @param {string} sha @returns {{ type: string, data: Buffer }|null} */
  find(sha) {
    let raw;
    try {
      raw = fs.readFileSync(this.loosePath(sha));
    } catch {
      raw = null;
    }
    if (raw) {
      const bytes = zlib.inflateSync(raw);
      const end = bytes.indexOf(0);
      return { type: bytes.toString('latin1', 0, end).split(' ')[0], data: bytes.subarray(end + 1) };
    }
    for (const refresh of [false, true]) {
      if (refresh) this.readPacks();
      for (const pack of this.packs.values()) {
        const offset = pack.offsetOf(sha);
        if (offset >= 0) return pack.readAt(offset, (other) => this.read(other));
      }
    }
    return null;
  }

  readPacks() {
    const dir = path.join(this.dir, 'objects', 'pack');
    for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
      if (name.endsWith('.idx') && !this.packs.has(name)) this.packs.set(name, new Pack(path.join(dir, name)));
    }
  }

  /** @param {string} sha @returns {{ type: string, data: Buffer }} */
  read(sha) {
    const found = this.find(sha);
    if (!found) throw new Error(`GIT_MISSING: ${sha}`);
    return found;
  }

  /** @param {string} sha */
  has(sha) {
    if (fs.existsSync(this.loosePath(sha))) return true;
    this.readPacks();
    return [...this.packs.values()].some((p) => p.offsetOf(sha) >= 0);
  }

  /** @param {string} type @param {Buffer} data @returns {string} the object's id */
  write(type, data) {
    const sha = hashObject(type, data);
    if (this.has(sha)) return sha;
    const file = this.loosePath(sha);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, zlib.deflateSync(Buffer.concat([Buffer.from(`${type} ${data.length}\0`, 'latin1'), data]), { level: 1 }));
    fs.renameSync(tmp, file);
    return sha;
  }

  /** @param {string} sha @returns {Commit} */
  commit(sha) {
    const { type, data } = this.read(sha);
    if (type !== 'commit') throw new Error('GIT_CORRUPT: not a commit');
    const text = data.toString('utf8');
    const split = text.indexOf('\n\n');
    /** @type {Commit} */
    const out = { id: sha, tree: '', parents: [], author: '', committer: '', time: 0, message: split < 0 ? '' : text.slice(split + 2) };
    for (const line of text.slice(0, split < 0 ? undefined : split).split('\n')) {
      if (line.startsWith('tree ')) out.tree = line.slice(5);
      else if (line.startsWith('parent ')) out.parents.push(line.slice(7));
      else if (line.startsWith('author ')) out.author = line.slice(7);
      else if (line.startsWith('committer ')) out.committer = line.slice(10);
    }
    out.time = Number(/ (\d+) [+-]\d{4}$/.exec(out.committer)?.[1] ?? 0);
    return out;
  }

  /** @param {string} sha @returns {TreeEntry[]} */
  tree(sha) {
    const { type, data } = this.read(sha);
    if (type !== 'tree') throw new Error('GIT_CORRUPT: not a tree');
    const out = [];
    for (let at = 0; at < data.length; ) {
      const space = data.indexOf(0x20, at);
      const zero = data.indexOf(0, space);
      out.push({ mode: data.toString('latin1', at, space), name: data.toString('utf8', space + 1, zero), sha: data.toString('hex', zero + 1, zero + 21) });
      at = zero + 21;
    }
    return out;
  }

  /** Every file of a tree, by its path. @param {string|null} treeSha @returns {Map<string, { mode: string, sha: string }>} */
  files(treeSha) {
    /** @type {Map<string, { mode: string, sha: string }>} */
    const out = new Map();
    const walk = (/** @type {string} */ sha, /** @type {string} */ prefix) => {
      for (const e of this.tree(sha)) {
        if (e.mode === TREE_MODE) walk(e.sha, `${prefix}${e.name}/`);
        else out.set(prefix + e.name, { mode: e.mode, sha: e.sha });
      }
    };
    if (treeSha) walk(treeSha, '');
    return out;
  }

  /** What differs from one tree to another; identical folders are not read. @param {string|null} from @param {string|null} to */
  diff(from, to) {
    /** @type {{ path: string, state: 'new'|'modified'|'deleted' }[]} */
    const out = [];
    const all = (/** @type {TreeEntry} */ e, /** @type {string} */ prefix, /** @type {'new'|'deleted'} */ state) => {
      if (e.mode !== TREE_MODE) out.push({ path: prefix + e.name, state });
      else for (const c of this.tree(e.sha)) all(c, `${prefix}${e.name}/`, state);
    };
    const walk = (/** @type {string|null} */ a, /** @type {string|null} */ b, /** @type {string} */ prefix) => {
      if (a === b) return;
      const before = new Map((a ? this.tree(a) : []).map((e) => [e.name, e]));
      for (const e of b ? this.tree(b) : []) {
        const old = before.get(e.name);
        before.delete(e.name);
        if (!old) all(e, prefix, 'new');
        else if (old.sha === e.sha) continue;
        else if (old.mode === TREE_MODE && e.mode === TREE_MODE) walk(old.sha, e.sha, `${prefix}${e.name}/`);
        else if (old.mode !== TREE_MODE && e.mode !== TREE_MODE) out.push({ path: prefix + e.name, state: 'modified' });
        else {
          all(old, prefix, 'deleted');
          all(e, prefix, 'new');
        }
      }
      for (const e of before.values()) all(e, prefix, 'deleted');
    };
    walk(from, to, '');
    return out.sort((x, y) => (x.path < y.path ? -1 : 1));
  }

  /** Writes the trees of a list of files. @param {Map<string, { mode: string, sha: string }>} files @returns {string} the root tree */
  writeTree(files) {
    /** @typedef {Map<string, any>} Node */
    /** @type {Node} */
    const root = new Map();
    for (const [file, entry] of files) {
      const parts = file.split('/');
      let node = root;
      for (const part of parts.slice(0, -1)) {
        if (!(node.get(part) instanceof Map)) node.set(part, new Map());
        node = node.get(part);
      }
      node.set(/** @type {string} */ (parts.at(-1)), entry);
    }
    const write = (/** @type {Node} */ node) => {
      const entries = [...node].map(([name, v]) => (v instanceof Map ? { mode: TREE_MODE, name, sha: write(v) } : { mode: v.mode, name, sha: v.sha }));
      // Git's order: names compared as bytes, a folder as if its name ended with a slash.
      const key = (/** @type {TreeEntry} */ e) => Buffer.from(e.mode === TREE_MODE ? `${e.name}/` : e.name);
      entries.sort((a, b) => Buffer.compare(key(a), key(b)));
      return this.write('tree', Buffer.concat(entries.flatMap((e) => [Buffer.from(`${e.mode} ${e.name}\0`), Buffer.from(e.sha, 'hex')])));
    };
    return write(root);
  }

  /** @param {{ tree: string, parents?: string[], author: string, message: string, time?: number }} c `author`: « Name <e-mail> » */
  writeCommit({ tree, parents = [], author, message, time = Math.floor(Date.now() / 1000) }) {
    const who = `${author} ${time} +0000`;
    const text = `tree ${tree}\n${parents.map((p) => `parent ${p}\n`).join('')}author ${who}\ncommitter ${who}\n\n${message.endsWith('\n') ? message : `${message}\n`}`;
    return this.write('commit', Buffer.from(text, 'utf8'));
  }

  /** Copies a tree and all it holds from another repository; what is already here is not read again. @param {GitRepo} source @param {string} treeSha */
  async copyTree(source, treeSha) {
    let n = 0;
    const copy = async (/** @type {string} */ sha, /** @type {boolean} */ folder) => {
      // A tree is written after what it holds: one that is here is complete.
      if (this.has(sha)) return;
      if (folder) for (const e of source.tree(sha)) await copy(e.sha, e.mode === TREE_MODE);
      const { type, data } = source.read(sha);
      if (this.write(type, data) !== sha) throw new Error('GIT_CORRUPT: copy');
      if (++n % 50 === 0) await breathe();
    };
    await copy(treeSha, true);
    return treeSha;
  }

  /** Whether `sha` is `head` or one of its ancestors. @param {string|null} head @param {string} sha */
  contains(head, sha) {
    const seen = new Set();
    const next = head ? [head] : [];
    while (next.length) {
      const id = /** @type {string} */ (next.pop());
      if (id === sha) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      if (this.has(id)) next.push(...this.commit(id).parents);
    }
    return false;
  }

  /** The commits of a head, the newest first. @param {string|null} head @param {number} skip @param {number} limit */
  log(head, skip, limit) {
    /** @type {Commit[]} */
    const out = [];
    const seen = new Set(head ? [head] : []);
    /** @type {Commit[]} */
    const queue = head ? [this.commit(head)] : [];
    while (queue.length && out.length < skip + limit + 1) {
      queue.sort((a, b) => a.time - b.time);
      const c = /** @type {Commit} */ (queue.pop());
      out.push(c);
      for (const p of c.parents) {
        if (seen.has(p) || !this.has(p)) continue;
        seen.add(p);
        queue.push(this.commit(p));
      }
    }
    return { commits: out.slice(skip, skip + limit), more: out.length > skip + limit };
  }

  /** @param {string} blob @returns {string|null} null when the file is not UTF-8 text */
  text(blob) {
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(this.read(blob).data);
    } catch (e) {
      if (e instanceof TypeError) return null;
      throw e;
    }
  }
}

module.exports = { GitRepo, applyDelta, hashObject };
