// SPDX-License-Identifier: GPL-2.0
// A computer with Benthic Bureau, for the tests of the logbook document: a temporary user data folder, the real main-process
// engine (desktop/document.cjs) behind its message, the real renderer half (app/src/lib/desktop-document.js) over a store in
// memory. The core is the real benthic-host when BENTHIC_HOST is set, else a small one written here (the logbook's « .ssrf » is then
// a JSON of its git files): the order of the writes, the places and the conflicts are the same in both.
//
// `machine.stopAt(point)` cuts the power there: what is on the disk and in the store at that moment is all that is left, and
// `machine.after()` is the computer started again on it.
import { createRequire } from 'node:module';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox } from '../../app/src/lib/secret-box.js';
import { createProfile } from '../../app/src/lib/profile.js';
import { createTripStore } from '../../app/src/lib/trip-store.js';
import { planBenthicIds } from '../../app/src/lib/dive-id.js';
import { createDesktopDocument, DocumentError } from '../../app/src/lib/desktop-document.js';

const require = createRequire(import.meta.url);
const { createDocuments, setupDocumentIpc } = require('../../desktop/document.cjs');
const { createMasAccess } = require('../../desktop/mas-access.cjs');
const { GitRepo } = require('../../desktop/git-objects.cjs');
const { HostProcess } = require('../../desktop/bridge.cjs');
const run = promisify(execFile);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const sample = path.join(root, 'third_party/subsurface/dives/SampleDivesV2.ssrf');
export const realHost = process.env.BENTHIC_HOST && existsSync(process.env.BENTHIC_HOST) && existsSync(sample) ? process.env.BENTHIC_HOST : '';
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** A folder for a test file, deleted at the end. */
export function tempRoot(name) {
  const dir = mkdtempSync(path.join(tmpdir(), `bc-${name}-`));
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) };
}

// --- The small core ---

const at = (repo) => /^(.*)\[([^\]]+)\]$/.exec(repo).slice(1);

function putFiles(repo, branch, files) {
  const tree = repo.writeTree(new Map(Object.entries(files).map(([p, text]) => [p, { mode: '100644', sha: repo.write('blob', Buffer.from(text)) }])));
  const head = repo.head(branch);
  repo.setRef(`refs/heads/${branch}`, repo.writeCommit({ tree, parents: head ? [head] : [], author: 'Diver <diver@localhost>', message: 'Saved' }));
}

function readFiles(repo, commit) {
  return Object.fromEntries([...repo.files(repo.commit(commit).tree)].map(([p, { sha }]) => [p, repo.read(sha).data.toString('utf8')]));
}

function fakeHelper() {
  let files = {};
  const calls = {
    async importFile({ source, repo }) {
      const text = readFileSync(source, 'utf8');
      const parsed = text.startsWith('<divelog') ? { '00-Subsurface': 'version 3\n' } : JSON.parse(text);
      const [dir, branch] = at(repo);
      putFiles(GitRepo.init(dir), branch, parsed);
    },
    async listDives({ repo }) {
      const [dir, branch] = at(repo);
      const git = new GitRepo(dir);
      files = readFiles(git, git.head(branch));
      return JSON.stringify(Object.keys(files).filter((p) => /\/Dive-\d+$/.test(p)));
    },
    siteQuery: async () => JSON.stringify(Object.keys(files).filter((p) => p.startsWith('01-Divesites/Site-'))),
    saveLogbookFile: async ({ path: file }) => writeFileSync(file, JSON.stringify(files)),
    async deflateFile({ path: file }) {
      const bytes = readFileSync(file);
      writeFileSync(file, zlib.deflateRawSync(bytes));
      return JSON.stringify({ size: bytes.length, crc32: zlib.crc32(bytes), sha256: sha256(bytes) });
    },
    benthicIds: async () => '[]',
    saveLocal: async () => null,
    bgitClone: ({ url, dir, branch, username, token }) => git(['clone', '--single-branch', '-b', branch, '--bare', url, dir], { username, token }, async () => {
      // The core's clones have their remote reference, a bare one by git's command does not.
      const repo = new GitRepo(dir);
      repo.setRef(`refs/remotes/origin/${branch}`, repo.head(branch));
    }),
    bgitPush: ({ dir, branch, username, token }) => git(['-C', dir, 'push', 'origin', `refs/heads/${branch}:refs/heads/${branch}`], { username, token }),
  };
  async function git(args, { username, token }, then = async () => {}) {
    const auth = `http.extraHeader=Authorization: Basic ${Buffer.from(`${username}:${token}`).toString('base64')}`;
    try {
      await run('git', ['-c', auth, ...args], { env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
      await then();
    } catch (e) {
      const text = String(e.stderr ?? e.message);
      // A repository without that branch yet: an empty copy, as the core makes.
      if (/Remote branch .* not found/.test(text)) return void GitRepo.init(args.at(-1), { url: args.at(-2), branch: 'main' });
      throw new Error(/fetch first|non-fast-forward/.test(text) ? 'REJECTED: not fast forward' : / 413/.test(text) ? 'UNREACHABLE: unexpected http status code: 413' : /403|hook declined/.test(text) ? 'REFUSED: refs/heads/x: pre-receive hook declined' : 'UNREACHABLE: no answer');
    }
  }
  return { call: (method, args = {}) => (calls[method] ? calls[method](args) : Promise.reject(new Error(`Unknown method ${method}`))), stop: async () => {} };
}

// --- A computer ---

/**
 * @param {string} dir the folder of the computer
 * @param {{ io?: any, from?: { store: [string, string][], key: string }, vault?: boolean }} [options]
 */
export function createMachine(dir, options = {}) {
  const userData = path.join(dir, 'userData');
  const tempDir = path.join(dir, 'temp', 'benthic');
  mkdirSync(userData, { recursive: true });
  mkdirSync(path.join(dir, 'Documents'), { recursive: true });
  const media = path.join(userData, 'media');
  mkdirSync(media, { recursive: true });
  let { key = '' } = options.from ?? {};
  const backend = memoryBackend();
  const store = createFileStore(backend);
  const box = createSecretBox({ read: async () => key, write: async (k) => void (key = k) });
  const profile = createProfile(store, box);
  const trips = createTripStore(store, box);
  const ready = options.from ? backend.apply(options.from.store, []) : Promise.resolve();
  /** The answers the system's dialogs give next. */
  const dialogs = [];
  const logs = [];
  const windowLog = [];
  /** @type {Set<(p: any) => void>} */
  const transfers = new Set();
  let stopPoint = '';
  let snapshot = null;

  const newHelper = () => (realHost ? new HostProcess({ hostPath: realHost, log: () => {}, onStart: (send) => send('init', { home: userData }) }) : fakeHelper());
  const documents = createDocuments({
    userData,
    tempDir,
    newHelper,
    setWindow: async (_key, open) => void windowLog.push(open ? 'open' : 'none'),
    reload: () => windowLog.push('reload'),
    vault: options.vault === false ? { available: () => false, encrypt: () => { throw new Error(); }, decrypt: () => { throw new Error(); } } : { available: () => true, encrypt: (t) => Buffer.from(Buffer.from(t).map((b) => b ^ 0x5a)), decrypt: (b) => Buffer.from(b.map((x) => x ^ 0x5a)).toString() },
    electron: () => ({ dialog: { showSaveDialog: async () => dialogs.shift(), showOpenDialog: async () => dialogs.shift() }, BrowserWindow: {} }),
    documentsFolder: () => path.join(dir, 'Documents'),
    mas: createMasAccess({ app: {}, userData: path.join(userData, 'document'), enabled: false }),
    allowHttp: () => true,
    io: options.io,
    fileLimit: options.fileLimit,
    onProgress: (_key, p) => transfers.forEach((f) => f(p)),
    log: (t) => logs.push(t),
    accountLogbook: () => existsSync(path.join(userData, 'account-access')),
    forgetAccount: () => rmSync(path.join(userData, 'account-access'), { force: true }),
    step(point) {
      if (point !== stopPoint) return;
      stopPoint = '';
      // The power is cut: what is written now is what the next start finds.
      const copy = path.join(path.dirname(dir), `${path.basename(dir)}-after-${randomBytes(3).toString('hex')}`);
      cpSync(dir, copy, { recursive: true });
      snapshot = { dir: copy, store: [...memoryEntries], key };
      throw Object.assign(new Error('the power was cut'), { code: 'STOPPED' });
    },
  });
  /** The store at each moment, for the stop (its reads are promises, the stop is not). @type {[string, string][]} */
  let memoryEntries = options.from?.store ?? [];
  for (const name of ['apply', 'applyTracked', 'applyTrackedIfUnchanged']) {
    const original = backend[name].bind(backend);
    backend[name] = async (...args) => {
      const result = await original(...args);
      memoryEntries = await backend.entries();
      return result;
    };
  }
  documents.boot();

  let handler;
  setupDocumentIpc({ ipcMain: { handle: (_channel, fn) => (handler = fn) }, documents, isMain: (event) => event.sender.id === 1 });
  /** Every answer the renderer ever got: no password may be there. */
  const answers = [];
  const main = async (op, o) => {
    const answer = await handler({ sender: { id: 1 } }, op, o === undefined ? undefined : structuredClone(o));
    answers.push(JSON.stringify(answer));
    if (answer.ok) return structuredClone(answer.value);
    throw new DocumentError(answer.code, { reason: answer.reason, modified: answer.modified, cause: answer.error });
  };

  const stage = path.join(tempDir, 'import');
  mkdirSync(stage, { recursive: true });
  let n = 0;
  const core = {
    async stageImport({ name, data, path: file, append }) {
      const bytes = Buffer.from(data, 'base64');
      if (append) appendFileSync(file, bytes);
      else writeFileSync((file = path.join(stage, `import-${++n}-${String(name).replace(/[^A-Za-z0-9._-]/g, '_')}`)), bytes);
      return { path: file };
    },
    async readFileChunk({ path: file, offset, length }) {
      const all = readFileSync(file);
      return { data: all.subarray(offset, offset + Math.min(length, 4 * 1024 * 1024)).toString('base64'), size: all.length };
    },
    discardImport: async ({ path: file }) => rmSync(file, { force: true }),
    assembleFile: async () => {
      throw new Error('unused');
    },
  };
  const api = createDesktopDocument({
    main,
    store,
    box,
    core,
    openFile: async (name) => {
      const file = path.join(tempDir, name);
      writeFileSync(file, '');
      return { write: async (b) => appendFileSync(file, b), close: async () => ({ name, path: file, size: statSync(file).size }), abort: async () => rmSync(file, { force: true }) };
    },
    removeFile: async (file) => rmSync(file, { force: true }),
    media: {
      stat: async (hash) => ({ exists: existsSync(path.join(media, hash)), size: existsSync(path.join(media, hash)) ? statSync(path.join(media, hash)).size : 0 }),
      async *read(hash) {
        yield new Uint8Array(readFileSync(path.join(media, hash)));
      },
      keep() {
        const staged = [];
        return {
          async put(_name, chunks) {
            const parts = [];
            for await (const c of chunks) parts.push(Buffer.from(c));
            staged.push(Buffer.concat(parts));
            return { undo: async () => {} };
          },
          finish: async () => staged.splice(0).forEach((b) => writeFileSync(path.join(media, sha256(b)), b)),
          discard: async () => void staged.splice(0),
        };
      },
    },
    onTransfer: (f) => (transfers.add(f), () => transfers.delete(f)),
    flush: async () => {},
    appVersion: '0.0.0-test',
  });

  const machine = {
    dir,
    userData,
    tempDir,
    media,
    documents,
    api,
    main,
    store,
    box,
    profile,
    trips,
    dialogs,
    logs,
    answers,
    windowLog,
    ready,
    carnet: () => new GitRepo(path.join(userData, 'carnet')),
    documentsFile: (name) => path.join(dir, 'Documents', name),
    stopAt: (point) => (stopPoint = point),
    /** The computer as the power cut left it, started again. */
    after() {
      if (!snapshot) throw new Error('it was not stopped');
      return createMachine(snapshot.dir, { ...options, from: { store: snapshot.store, key: snapshot.key } });
    },
    /** The window's repository is the account's, as after the app's `connectRepository` (bridge.cjs). */
    connectAccount: () => writeFileSync(path.join(userData, 'account-access'), ''),
    accountConnected: () => existsSync(path.join(userData, 'account-access')),
    /** The app closed and started again. */
    async restart(more = {}) {
      await documents.stop();
      return createMachine(dir, { ...options, ...more, from: { store: await store.entries(), key } });
    },

    /** The logbook of before the documents: what the phones' app keeps on a computer. */
    async giveLogbook() {
      const target = path.join(userData, 'carnet');
      const helper = newHelper();
      const source = realHost ? sample : path.join(tempDir, 'given.ssrf');
      if (!realHost) writeFileSync(source, JSON.stringify(FAKE_LOGBOOK));
      await helper.call('importFile', { source, repo: `${target}[main]` });
      if (realHost) {
        // The app gives every dive its Benthic id when it loads a logbook.
        await helper.call('listDives', { repo: `${target}[main]` });
        const assignments = planBenthicIds(JSON.parse(await helper.call('benthicIds', { action: 'audit', assignments: '{}' })));
        await helper.call('benthicIds', { action: 'assign', assignments: JSON.stringify(assignments) });
        await helper.call('saveLocal', {});
      }
      await helper.stop();
    },
    /** One edit of the dives, as the core would commit it. @param {string} text */
    editDives(text) {
      const repo = machine.carnet();
      const head = repo.head('main');
      const files = new Map(repo.files(repo.commit(head).tree));
      const dive = [...files.keys()].find((p) => /\/Dive-\d+$/.test(p));
      const old = repo.read(files.get(dive).sha).data.toString('utf8').replace(/^notes "edited [^\n]*\n/gm, '');
      files.set(dive, { mode: '100644', sha: repo.write('blob', Buffer.from(`${old}notes "edited ${text}"\n`)) });
      repo.setRef('refs/heads/main', repo.writeCommit({ tree: repo.writeTree(files), parents: [head], author: 'Diver <diver@localhost>', message: `Edited ${text}` }));
    },
    /** The dives and sites as the core writes them: equal texts, equal logbooks. */
    async dives() {
      const helper = newHelper();
      try {
        const file = path.join(tempDir, `dump-${randomBytes(4).toString('hex')}.ssrf`);
        await helper.call('listDives', { repo: `${path.join(userData, 'carnet')}[main]` });
        await helper.call('saveLogbookFile', { path: file });
        return readFileSync(file, 'utf8');
      } finally {
        await helper.stop();
      }
    },
    /** Equipment, people, a trip with a document, the profile, a certification with its card, a photo. */
    async giveData() {
      const image = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]);
      const hash = sha256(image);
      writeFileSync(path.join(media, hash), image);
      const thumb = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1]), Buffer.alloc(300, 9)]);
      writeFileSync(path.join(media, sha256(thumb)), thumb);
      await store.write('gear/g1.json', { format: 1, id: 'g1', name: 'Regulator', type: 'regulator', later: { unknown: 'field' } });
      await store.write('kits/k1.json', { format: 1, id: 'k1', name: 'Cold', gearIds: ['g1'] });
      await store.write('media/abcdefghjk.json', { format: 1, diveId: 'abcdefghjk', items: [{ hash, mime: 'image/jpeg', size: image.length, takenAt: '', caption: 'Wreck', thumb: sha256(thumb) }] });
      await profile.saveInfo({ fullName: 'Sam Diver', dateOfBirth: '1980-05-17', emergency: { name: 'Alex Emergency', relation: 'Sister', phone: { country: 'CA', number: '5145551234' } }, bloodGroup: 'O+' });
      await profile.saveDocument({ kind: 'certification', agency: 'padi', level: 'Advanced', number: 'CARD-A1', issuedOn: '2019-06-01', photos: { front: Uint8Array.from({ length: 900 }, (_, i) => i & 255) } });
      await profile.saveDocument({ kind: 'insurance', insurer: 'DAN', policyNumber: 'POLICY-9', expiresOn: '2031-01-01' });
      return { image, hash };
    },
    /** The document's local copy of a branch, and how many objects it holds. @param {'logbook'|'benthic'} part */
    gitCopy(part) {
      const base = path.join(userData, 'document', 'git');
      const dir = path.join(base, readdirSafe(base).find((n) => n.startsWith('g-')), part);
      return { objectCount: () => readdirSync(dir, { recursive: true }).filter((n) => /objects[\\/][0-9a-f]{2}[\\/][0-9a-f]{38}$/.test(n)).length };
    },
    /** One document of each kind with its file, and a trip with one (decided on 14 December 2026: they go to git too). */
    async giveDocuments() {
      const scan = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Buffer.from('a scan')]);
      const pdf = (text) => new Uint8Array(Buffer.from(`%PDF-1.4 ${text}`));
      await profile.saveDocument({ kind: 'insurance', insurer: 'DAN', policyNumber: 'POLICY-10', expiresOn: '2031-01-01', files: [{ side: 'page', page: 1, bytes: pdf('the policy'), mime: 'application/pdf' }] });
      await profile.saveDocument({ kind: 'medical', doctor: 'Dr Reed', issuedOn: '2026-01-10', expiresOn: '2027-01-10', files: [{ side: 'page', page: 1, bytes: scan }, { side: 'page', page: 2, bytes: pdf('the results'), mime: 'application/pdf' }] });
      await profile.saveDocument({ kind: 'other', title: 'Waiver', notes: 'signed', files: [{ side: 'page', page: 1, bytes: pdf('the waiver'), mime: 'application/pdf' }] });
      await trips.save({ id: 'trip1', trip: { key: 0, location: 'Tobermory', autogen: false, start: '', end: '', dives: [] }, fields: {}, files: [{ bytes: pdf('a boarding pass'), mime: 'application/pdf', name: 'Pass' }, { bytes: scan, mime: 'image/jpeg', name: 'Map' }] });
    },
    /** Every document with the bytes of its files, by what it says. */
    async papers() {
      const out = [];
      for (const c of await profile.listCertifications()) {
        const files = [];
        for (const d of c.documents) files.push([d.mime, d.side, d.page, d.size, Buffer.from((await profile.readPhoto(c.id, d.hash)) ?? []).toString('base64')]);
        out.push([c.kind, c.id, c.policyNumber, c.number, c.doctor, c.title, c.notes, c.expiresOn, files]);
      }
      for (const t of await store.readAll('trips/')) {
        const files = [];
        for (const d of t.documents ?? []) files.push([d.mime, d.name, d.size, Buffer.from((await trips.readDocument(d)) ?? []).toString('base64')]);
        out.push(['trip', t.id, files]);
      }
      return out.sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1));
    },
    /** The Benthic data in clear, comparable between two computers (each seals with its own key). */
    async data() {
      const open = [];
      for (const [p, text] of await store.entries()) if (!/^(documents|certifications|profile|meta)\//.test(p)) open.push([p, p.startsWith('trips/') ? text.replace(/"hash": ?"[0-9a-f]+"/g, '') : text]);
      const info = await profile.readInfo();
      const cards = [];
      for (const c of await profile.listCertifications()) cards.push(c);
      return { open, info, cards: cards.map((c) => JSON.parse(JSON.stringify(c, (k, v) => (k === 'hash' ? undefined : v)))) };
    },
  };
  return machine;
}

const readdirSafe = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : []);

const FAKE_LOGBOOK = {
  '00-Subsurface': 'version 3\n',
  '01-Divesites/Site-00000001': 'name "Wreck"\ngps 46.1 -71.2\n',
  '01-Divesites/Site-00000002': 'name "Quarry"\n',
  '2026/07/04-Sat-10=00=00/Dive-1': 'duration 40:00 min\nbuddy "Alex"\n',
  '2026/07/04-Sat-10=00=00/Divecomputer': 'model "Test"\n 0:10 3.0m\n 1:00 12.0m\n',
  '2026/07/05-Sun-09=00=00/Dive-2': 'duration 35:00 min\n',
};

/** The first save of a machine to a file. */
export async function saveToFile(machine, name = 'logbook.benthic') {
  const file = machine.documentsFile(name);
  machine.dialogs.push({ canceled: false, filePath: file });
  const { choice } = await machine.api.chooseSave();
  await machine.api.save({ choice });
  return file;
}

export async function openFile(machine, file, more = {}) {
  machine.dialogs.push({ canceled: false, filePaths: [file] });
  const { choice } = await machine.api.chooseOpen();
  return machine.api.open({ choice, ...more });
}

/** A computer with a logbook, its data, and the document adopted. */
export async function newMachine(base, name, { data = true, ...options } = {}) {
  const machine = createMachine(path.join(base, name), options);
  await machine.ready;
  await machine.giveLogbook();
  if (data) await machine.giveData();
  await machine.api.start({ name: 'My logbook' });
  return machine;
}

export const codeOf = (work) => work.then(() => 'none', (e) => (e.reason ? `${e.code}/${e.reason}` : e.code));
export const listing = readdirSafe;

/** A computer with no logbook of before, where the document is an empty one. */
export async function emptyMachine(base, name) {
  const machine = createMachine(path.join(base, name));
  await machine.api.start({ name: 'My logbook' });
  return machine;
}

/** The photo of the certification's card, opened. */
async function cardPhoto(machine) {
  const [card] = (await machine.profile.listCertifications()).filter((c) => c.kind === 'certification' || !c.kind);
  return Buffer.from(await machine.profile.readPhoto(card.id, card.documents[0].hash));
}

/** Everything a document holds is the same on both computers. `personal: false`: what the git repository has (no profile). */
export async function sameLogbook(a, b, { personal = true } = {}) {
  // Not assert.equal: its message would be the two whole logbooks.
  const [theirs, ours] = [(await b.dives()).split('\n'), (await a.dives()).split('\n')];
  const first = ours.findIndex((line, i) => line !== theirs[i]);
  assert.ok(first < 0 && ours.length === theirs.length, `the logbooks differ at line ${first + 1}: ${ours[first]} | ${theirs[first]}`);
  const [da, db] = [await a.data(), await b.data()];
  assert.ok(da.open.length >= 3);
  assert.deepEqual(db.open, da.open);
  assert.ok(da.cards.length);
  assert.deepEqual(db.cards, da.cards);
  assert.equal(Buffer.compare(await cardPhoto(a), await cardPhoto(b)), 0);
  if (personal) assert.deepEqual(db.info, da.info);
}
