// SPDX-License-Identifier: GPL-2.0
// A logbook document in a git repository (task 2026-12-14-596): the logbook on the diver's branch, in Subsurface's format, and
// what Subsurface does not know on a second branch, `benthic` (app/src/lib/desktop-document-data.js says what goes there). One
// save is one commit on each branch that changed, then a push, never a forced one: « replace anyway » is a commit on top of
// the server's head. Without a network the commit stays in the local copy and leaves with the next save.
//
// The server's branches are read with git's smart HTTP protocol (`info/refs`), which says the heads without fetching anything;
// clone and push are the core's libgit2 (bgitClone, bgitPush), run in a helper of their own; the commits are written by
// git-objects.cjs from the logbook's own objects, byte for byte. Errors: BAD_ADDRESS, INSECURE_ADDRESS, BAD_CREDENTIALS, DENIED,
// NOT_FOUND, NETWORK, SERVER, NOT_A_LOGBOOK, BAD_BRANCH, CONFLICT, TOO_BIG (a file over the host's limit). Never logged: an address, a user, a token.
// Run: node --test tests/desktop/document-git.test.mjs
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { GitRepo } = require('./git-objects.cjs');
const { coded } = require('./document-store.cjs');

const TIMEOUT_MS = 20 * 1000;
/** The unsigned request of « is this repository public »: a short wait, the answer is only advice. */
const VISIBILITY_TIMEOUT_MS = 8 * 1000;
const MAX_REFS = 8 * 1024 * 1024;
const BENTHIC = 'benthic';
/** GitHub, GitLab.com and Bitbucket refuse a file over 100 MB. */
const HOST_FILE_LIMIT = 100 * 1000 * 1000;
/** The file every logbook in Subsurface's git format has. */
const LOGBOOK_FILE = '00-Subsurface';
/** What a server puts in a repository it just made: not a logbook, nothing to lose. */
const STARTER_FILE = /^(readme|licen[cs]e|copying)(\.[a-z]+)?$|^\.git(ignore|attributes)$/i;
const AUTHOR = 'Benthic <benthic@localhost>';

/** @typedef {{ url: string, branch: string, username: string, token: string }} GitAccess */
/** @typedef {{ logbook: string|null, benthic: string|null }} Heads */

/** The address as typed: https (http for this computer when the app runs from the sources), no user, no query. @param {unknown} input @param {boolean} allowLocalHttp */
function cleanUrl(input, allowLocalHttp) {
  const text = String(input ?? '').trim();
  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw coded('BAD_ADDRESS');
  }
  if (url.username || url.password || url.search || url.hash || !url.hostname || /[[\]@]/.test(url.pathname) || url.pathname.length < 2) throw coded('BAD_ADDRESS');
  const local = allowLocalHttp && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol === 'http:' && !local) throw coded('INSECURE_ADDRESS');
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw coded('BAD_ADDRESS');
  return url.href.replace(/\/+$/, '');
}

/** @param {unknown} value @returns {string} */
function cleanBranch(value) {
  const branch = String(value ?? '').trim();
  // git check-ref-format, for the names a person types. `benthic` is the app's own branch.
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(branch) || /\.\.|\/\/|\/$|\.$|\.lock(\/|$)|\/\./.test(branch) || branch === BENTHIC) throw coded('BAD_BRANCH');
  return branch;
}

/** A user name when the diver gave none: the owner in the address, else a fixed word (a token needs any). @param {string} url @param {unknown} typed */
function cleanUser(url, typed) {
  const name = String(typed ?? '').trim();
  if (name) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._@+-]{0,99}$/.test(name)) throw coded('BAD_CREDENTIALS');
    return name;
  }
  const owner = new URL(url).pathname.split('/')[1] ?? '';
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(owner) ? owner : 'benthic';
}

/** @param {string} url @param {string} service @param {{ username: string, token: string }|null} access @param {number} timeoutMs */
async function infoRefs(url, service, access, timeoutMs) {
  /** @type {Record<string, string>} */
  const headers = { 'User-Agent': 'git/Benthic', Accept: '*/*' };
  if (access) headers.Authorization = `Basic ${Buffer.from(`${access.username}:${access.token}`, 'utf8').toString('base64')}`;
  try {
    return await fetch(`${url}/info/refs?service=${service}`, { headers, credentials: 'omit', signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw coded('NETWORK');
  }
}

const isAdvertisement = (/** @type {Response} */ r, /** @type {string} */ service) => r.status === 200 && (r.headers.get('content-type') ?? '').startsWith(`application/x-${service}-advertisement`);

/**
 * Whether anyone can read the repository: the same request a stranger's git makes, without the diver's credentials nor any cookie.
 * Never an error: advice for the interface, at the connection only.
 * @param {string} url @returns {Promise<'public'|'private'|'unknown'>}
 */
async function visibility(url, timeoutMs = VISIBILITY_TIMEOUT_MS) {
  try {
    const response = await infoRefs(url, 'git-upload-pack', null, timeoutMs);
    response.body?.cancel().catch(() => {});
    if (isAdvertisement(response, 'git-upload-pack')) return 'public';
    return [401, 403, 404].includes(response.status) ? 'private' : 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * The branches of the server and its default one. `write` asks for the right to push too (the same answer as a push would get).
 * @param {GitAccess|{ url: string, username: string, token: string }} access @param {{ write?: boolean, timeoutMs?: number }} [options]
 * @returns {Promise<{ branches: Map<string, string>, defaultBranch: string }>}
 */
async function readRemote(access, { write = false, timeoutMs = TIMEOUT_MS } = {}) {
  const read = async (/** @type {string} */ service) => {
    const response = await infoRefs(access.url, service, access, timeoutMs);
    if (!isAdvertisement(response, service)) {
      response.body?.cancel().catch(() => {});
      if (response.status === 401) throw coded('BAD_CREDENTIALS');
      if (response.status === 403) throw coded('DENIED');
      if (response.status >= 500 || response.status === 429) throw coded('SERVER', String(response.status));
      // 404, or a web page: no repository here, or one this account may not see.
      throw coded('NOT_FOUND');
    }
    const body = Buffer.from(await response.arrayBuffer().catch(() => Promise.reject(coded('NETWORK'))));
    if (body.length > MAX_REFS) throw coded('SERVER', 'too many branches');
    return body;
  };
  const body = await read('git-upload-pack');
  if (write) {
    try {
      await read('git-receive-pack');
    } catch (e) {
      // It reads, so the account is good; it may not write.
      throw ['BAD_CREDENTIALS', 'NOT_FOUND'].includes(/** @type {any} */ (e).code) ? coded('DENIED') : e;
    }
  }
  /** @type {Map<string, string>} */
  const branches = new Map();
  let defaultBranch = '';
  for (let at = 0; at + 4 <= body.length; ) {
    const length = parseInt(body.toString('latin1', at, at + 4), 16);
    if (Number.isNaN(length)) throw coded('SERVER', 'not git');
    const line = body.toString('utf8', at + 4, at + Math.max(length, 4));
    at += Math.max(length, 4);
    const [ref, capabilities = ''] = line.split('\0');
    const m = /^([0-9a-f]{40}) refs\/heads\/(.+?)\n?$/.exec(ref);
    if (m) branches.set(m[2], m[1]);
    defaultBranch ||= /(?:^| )symref=HEAD:refs\/heads\/(\S+)/.exec(capabilities)?.[1] ?? '';
  }
  return { branches, defaultBranch };
}

/** @param {{ branches: Map<string, string> }} remote @param {string} branch @returns {Heads} */
const headsOf = (remote, branch) => ({ logbook: remote.branches.get(branch) ?? null, benthic: remote.branches.get(BENTHIC) ?? null });

/**
 * @param {object} options
 * @param {string} options.dir <userData>/document/git
 * @param {<T>(work: (call: (method: string, args: any) => Promise<any>) => Promise<T>) => Promise<T>} options.withHost a helper of the core for the time of `work`
 * @param {() => boolean} options.allowHttp
 * @param {number} [options.fileLimit]
 */
function createGitPlace({ dir, withHost, allowHttp, fileLimit = HOST_FILE_LIMIT }) {
  /** @param {string} id @param {'logbook'|'benthic'} part */
  const folder = (id, part) => {
    if (!/^[a-z]-[0-9a-f]{16}$/.test(id)) throw coded('BAD_ARGUMENT', 'document');
    return path.join(dir, id, part);
  };
  /** @param {string} id @param {'logbook'|'benthic'} part @returns {GitRepo|null} */
  const repoOf = (id, part) => (GitRepo.exists(folder(id, part)) ? new GitRepo(folder(id, part)) : null);

  const remove = (/** @type {string} */ target) => fs.rmSync(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });

  /** The core's error as a code of the interface. @param {unknown} e */
  function gitError(e) {
    const message = String(/** @type {any} */ (e)?.message ?? e);
    const code = message.split(':')[0].trim();
    if (code === 'REJECTED') return coded('CONFLICT', '', { reason: 'changed' });
    // The request too long for the server (413), or the host's own words.
    if (/\b413\b|too large|too big|exceeds|maximum allowed size|file size limit/i.test(message)) return coded('TOO_BIG');
    if (code === 'REFUSED') return coded('DENIED');
    if (code === 'BAD_ADDRESS' || code === 'NOT_FOUND') return coded(code);
    if (['UNREACHABLE', 'TIMEOUT', 'TLS', 'CANCELLED'].includes(code) || /not running|stopped/.test(message)) return coded('NETWORK');
    return coded('SERVER', code.slice(0, 40));
  }

  /** Whether a commit brings a file the hosts refuse, which the server's answer does not say (« pre-receive hook declined »). @param {GitRepo} repo @param {string} commit @param {string|null} known */
  function bringsBigFile(repo, commit, known) {
    const old = new Set(known && repo.has(known) ? [...repo.files(repo.commit(known).tree).values()].map((f) => f.sha) : []);
    for (const { sha } of repo.files(repo.commit(commit).tree).values()) if (!old.has(sha) && repo.read(sha).data.length > fileLimit) return true;
    return false;
  }

  /** The local copy of a branch, made again from the server beside the old one, then in its place. @param {string} id @param {'logbook'|'benthic'} part @param {GitAccess} access */
  async function cloneAgain(id, part, access) {
    const target = folder(id, part);
    const fresh = `${target}.new`;
    remove(fresh);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    try {
      await withHost((call) => call('bgitClone', { url: access.url, dir: fresh, branch: part === 'benthic' ? BENTHIC : access.branch, username: access.username, token: access.token, allowHttp: allowHttp() }));
    } catch (e) {
      remove(fresh);
      throw gitError(e);
    }
    remove(target);
    fs.renameSync(fresh, target);
    return new GitRepo(target);
  }

  /** @param {GitRepo} repo @param {string|null} head */
  const namesAtRoot = (repo, head) => (head ? repo.tree(repo.commit(head).tree).map((e) => e.name) : []);
  const isLogbook = (/** @type {string[]} */ names) => names.includes(LOGBOOK_FILE);
  const isStarter = (/** @type {string[]} */ names) => names.every((n) => STARTER_FILE.test(n));

  /**
   * The heads of the local copies, and whether they hold commits the server does not have.
   * @param {string} id @param {string} branch @returns {Heads}
   */
  function localHeads(id, branch) {
    return { logbook: repoOf(id, 'logbook')?.head(branch) ?? null, benthic: repoOf(id, 'benthic')?.head(BENTHIC) ?? null };
  }

  /** Whether the server's heads are the ones this computer last saw or sent. @param {Heads} now @param {Heads|null} seen @param {Heads|null} sent */
  function moved(now, seen, sent) {
    for (const part of /** @type {const} */ (['logbook', 'benthic'])) {
      const head = now[part];
      if (head && head !== (seen?.[part] ?? null) && head !== (sent?.[part] ?? null)) return true;
    }
    return false;
  }

  /**
   * One save. `from` is the logbook's version to write: its objects are copied as they are.
   * @param {object} o
   * @param {string} o.id @param {GitAccess} o.access @param {Heads|null} o.seen the server's heads as last seen, null for a first save there
   * @param {Heads|null} o.sent the heads of the last push, whatever became of it
   * @param {{ repo: GitRepo, commit: string }} o.from
   * @param {[string, string][]} o.files the whole content the `benthic` branch must have, in the folders it manages, and what it adds beside them
   * @param {(path: string) => boolean} o.managed
   * @param {boolean} [o.replace] « replace anyway »
   * @param {(sent: Heads) => void} o.onSend recorded before anything leaves
   * @param {(n: string) => void} [o.step] the tests stop here
   * @returns {Promise<{ seen: Heads, sent: Heads, pending: boolean }>}
   */
  async function save({ id, access, seen, sent, from, files, managed, replace = false, onSend, step = () => {} }) {
    const branch = { logbook: access.branch, benthic: BENTHIC };
    /** @type {Heads|null} */
    let remote = null;
    try {
      remote = headsOf(await readRemote(access, { write: true }), access.branch);
    } catch (e) {
      // Offline: the version is kept here. A place never reached yet has no local copy to keep it in.
      if (/** @type {any} */ (e).code !== 'NETWORK' || !seen) throw e;
    }
    /** @type {{ logbook: GitRepo|null, benthic: GitRepo|null }} */
    const repos = { logbook: repoOf(id, 'logbook'), benthic: repoOf(id, 'benthic') };
    if (remote) {
      if (seen && !replace && moved(remote, seen, sent)) throw coded('CONFLICT', '', { reason: 'changed' });
      for (const part of /** @type {const} */ (['logbook', 'benthic'])) {
        const head = remote[part];
        const repo = repos[part];
        if (repo && !head) continue; // Deleted on the server: the push makes it again, with its versions.
        if (repo && head && repo.contains(repo.head(branch[part]), head)) continue;
        if (part === 'benthic' && !head && !files.length) continue;
        repos[part] = await cloneAgain(id, part, access);
      }
      if (!seen || replace) {
        // The first save there: a repository with other files is not written over, and another logbook is asked about.
        const names = remote.logbook ? namesAtRoot(/** @type {GitRepo} */ (repos.logbook), remote.logbook) : [];
        if (!isLogbook(names) && !isStarter(names)) throw coded('NOT_A_LOGBOOK');
        if (!replace && (isLogbook(names) || remote.benthic)) throw coded('CONFLICT', '', { reason: 'exists' });
      }
    }
    const logbook = repos.logbook;
    if (!logbook) throw coded('NETWORK');
    const before = localHeads(id, access.branch);
    step('cloned');
    /** @type {Heads} */
    const heads = { ...before };
    try {
      // The logbook: the same tree, as a commit of this branch.
      const version = from.repo.commit(from.commit);
      const parent = before.logbook;
      if (!parent || logbook.commit(parent).tree !== version.tree) {
        await logbook.copyTree(from.repo, version.tree);
        const author = version.author.replace(/ \d+ [+-]\d{4}$/, '') || AUTHOR;
        heads.logbook = logbook.writeCommit({ tree: version.tree, parents: parent ? [parent] : [], author, message: version.message || 'Save the logbook' });
        logbook.setRef(`refs/heads/${access.branch}`, heads.logbook);
      }
      // The Benthic data: the managed files replaced as a whole, everything else of the branch left as it is.
      let benthic = repos.benthic;
      if (!benthic && files.length) benthic = GitRepo.init(folder(id, 'benthic'), { url: access.url, branch: BENTHIC });
      if (benthic) {
        const old = before.benthic ? benthic.files(benthic.commit(before.benthic).tree) : new Map();
        const next = new Map([...old].filter(([p]) => !managed(p)));
        for (const [p, text] of files) {
          next.set(p, { mode: '100644', sha: benthic.write('blob', Buffer.from(text, 'utf8')) });
        }
        const tree = benthic.writeTree(next);
        if (before.benthic ? benthic.commit(before.benthic).tree !== tree : next.size) {
          heads.benthic = benthic.writeCommit({ tree, parents: before.benthic ? [before.benthic] : [], author: AUTHOR, message: 'Save the Benthic data' });
          benthic.setRef(`refs/heads/${BENTHIC}`, heads.benthic);
        }
      }
      step('committed');
      if (!remote) return { seen: /** @type {Heads} */ (seen), sent: sent ?? { logbook: null, benthic: null }, pending: true };
      onSend({ ...heads });
      step('sending');
      // The Benthic data first: a logbook the server has always finds its data there.
      for (const part of /** @type {const} */ (['benthic', 'logbook'])) {
        if (!heads[part] || heads[part] === remote[part]) continue;
        try {
          await withHost((call) => call('bgitPush', { dir: folder(id, part), branch: branch[part], username: access.username, token: access.token, allowHttp: allowHttp() }));
        } catch (e) {
          let error = gitError(e);
          if (error.code === 'DENIED' && bringsBigFile(/** @type {GitRepo} */ (repoOf(id, part)), /** @type {string} */ (heads[part]), remote[part])) error = coded('TOO_BIG');
          // Cut on the way: the version is here, and what was sent is remembered, so the next save finishes it. A place whose
          // first save did not arrive is not saved.
          if (error.code === 'NETWORK' && seen) return { seen, sent: { ...heads }, pending: true };
          throw error;
        }
        step(`pushed ${part}`);
      }
      return { seen: { ...heads }, sent: { ...heads }, pending: false };
    } catch (e) {
      // Not saved: the local copies go back to the versions they had.
      for (const part of /** @type {const} */ (['logbook', 'benthic'])) {
        const repo = repoOf(id, part);
        if (repo && repo.head(branch[part]) !== before[part]) repo.setRef(`refs/heads/${branch[part]}`, before[part]);
      }
      throw e;
    }
  }

  /**
   * The document to open: from the server, or the local copy when there is no network or it holds versions not sent yet.
   * @param {{ id: string, access: GitAccess|null, seen: Heads|null, sent: Heads|null, pending: boolean, prefer?: 'mine'|'theirs' }} o
   *   `prefer`: the answer to a CONFLICT with reason `pending` (versions here that are not on the server, which changed meanwhile)
   * @returns {Promise<{ repo: GitRepo, commit: string, files: [string, string][], seen: Heads, sent: Heads|null, pending: boolean, offline: boolean }>}
   */
  async function open({ id, access, seen, sent, pending, prefer }) {
    const branch = /** @type {GitAccess} */ (access).branch;
    /** @type {Heads|null} */
    let remote = null;
    try {
      remote = headsOf(await readRemote(/** @type {GitAccess} */ (access)), branch);
    } catch (e) {
      if (/** @type {any} */ (e).code !== 'NETWORK' || !seen || !localHeads(id, branch).logbook) throw e;
    }
    let mine = !remote || prefer === 'mine';
    if (remote && pending && !prefer) {
      if (moved(remote, seen, sent)) throw coded('CONFLICT', '', { reason: 'pending' });
      mine = true;
    }
    if (remote && !mine) {
      if (!remote.logbook) throw coded('NOT_FOUND', 'branch');
      if (pending) {
        // The versions that were never sent stay on the disk, beside the copy that replaces them.
        const unsent = path.join(dir, `${id}-unsent-${Date.now()}`);
        if (fs.existsSync(path.join(dir, id))) fs.renameSync(path.join(dir, id), unsent);
      }
      for (const part of /** @type {const} */ (['logbook', 'benthic'])) {
        if (!remote[part]) remove(folder(id, part));
        else if (repoOf(id, part)?.head(part === 'benthic' ? BENTHIC : branch) !== remote[part]) await cloneAgain(id, part, /** @type {GitAccess} */ (access));
      }
      pending = false;
    }
    const heads = localHeads(id, branch);
    const repo = repoOf(id, 'logbook');
    if (!repo || !heads.logbook) throw coded('NOT_FOUND', 'branch');
    if (!isLogbook(namesAtRoot(repo, heads.logbook))) throw coded('NOT_A_LOGBOOK');
    return { repo, commit: heads.logbook, files: filesOf(id), seen: mine ? /** @type {Heads} */ (seen) : /** @type {Heads} */ (remote), sent: mine ? sent : null, pending, offline: !remote };
  }

  /** The text files of the local `benthic` branch. @param {string} id @returns {[string, string][]} */
  function filesOf(id) {
    const repo = repoOf(id, 'benthic');
    const head = repo?.head(BENTHIC);
    if (!repo || !head) return [];
    /** @type {[string, string][]} */
    const out = [];
    for (const [p, { sha }] of repo.files(repo.commit(head).tree)) {
      const text = repo.text(sha);
      if (text !== null) out.push([p, text]);
    }
    return out;
  }

  /**
   * The versions of the document, read from its local copy: the actions and answers of the core's `history` (benthic.h), which
   * app/src/lib/backup-history.js reads.
   * @param {string} id @param {string} branch @param {string} action @param {string[]} args
   */
  function history(id, branch, action, args) {
    const repo = repoOf(id, 'logbook');
    const head = repo?.head(branch) ?? null;
    if (!repo) throw coded('NO_REPOSITORY');
    const arg = (/** @type {number} */ i) => String(args[i] ?? '');
    const treeOf = (/** @type {string} */ commit) => {
      if (!/^[0-9a-f]{40}$/.test(commit) || !repo.has(commit)) throw coded('UNKNOWN_COMMIT');
      return repo.commit(commit).tree;
    };
    switch (action) {
      case 'info':
        return { head, remote: repo.ref(`refs/remotes/origin/${branch}`), branch };
      case 'log': {
        const limit = Math.min(1000, Math.max(1, Number(arg(1)) || 50));
        const { commits, more } = repo.log(head, Math.max(0, Number(arg(0)) || 0), limit);
        return {
          commits: commits.map((c) => ({
            id: c.id,
            time: c.time,
            author: c.author.replace(/ ?<.*$/, ''),
            summary: c.message.split('\n')[0],
            message: c.message,
            parents: c.parents,
            ...(arg(2) === '1' ? { changes: repo.diff(c.parents[0] && repo.has(c.parents[0]) ? repo.commit(c.parents[0]).tree : null, c.tree) } : {}),
          })),
          more,
        };
      }
      case 'stats':
        return {
          stats: args.map((commit) => {
            const names = [...repo.files(treeOf(commit)).keys()];
            return { id: commit, dives: names.filter((p) => /(^|\/)Dive(-\d+)?$/.test(p)).length, sites: names.filter((p) => /^01-Divesites\/Site-/.test(p)).length, pieces: null };
          }),
        };
      case 'diff':
        return { changes: repo.diff(arg(0) ? treeOf(arg(0)) : null, treeOf(arg(1))) };
      case 'files':
        return { files: [...repo.files(treeOf(arg(0))).keys()].filter((p) => p.startsWith(arg(1))) };
      case 'read': {
        const file = repo.files(treeOf(arg(0))).get(arg(1));
        if (!file) return { text: null };
        const text = repo.text(file.sha);
        return text === null ? { text: null, binary: true } : { text };
      }
      default:
        throw coded('BAD_ARGUMENT', 'action');
    }
  }

  return { save, open, history, localHeads, moved, repoOf, forget: (/** @type {string} */ id) => remove(path.dirname(folder(id, 'logbook'))) };
}

module.exports = { createGitPlace, readRemote, headsOf, visibility, cleanUrl, cleanBranch, cleanUser, BENTHIC };
