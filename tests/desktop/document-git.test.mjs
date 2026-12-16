// SPDX-License-Identifier: GPL-2.0
// The logbook document in a git repository (task 2026-12-14-596), over http against git's own server on this computer: what goes
// there and what stays here, the conflicts, the versions made without a network, the forced stops, and whether a repository is
// public. With the real core when BENTHIC_HOST is set, else with the small one of document-harness.mjs.
// Run: node --test tests/desktop/document-git.test.mjs
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { codeOf, emptyMachine, listing, newMachine, sameLogbook, tempRoot } from './document-harness.mjs';

const require = createRequire(import.meta.url);
const { startGitServer, gitBackend, git } = require('./fake-git-server.cjs');
const { visibility } = require('../../desktop/document-git.cjs');
const root = tempRoot('document-git');
after(() => root.remove());

let count = 0;
const fresh = () => `git-${++count}`;
const other = () => emptyMachine(root.dir, fresh());

describe('a git repository', { skip: gitBackend() ? false : 'git is not installed' }, () => {
  let server;
  const bare = path.join(root.dir, 'bare');
  before(async () => (server = await startGitServer(bare)));
  after(() => server.close());
  beforeEach(() => Object.assign(server.access, { mode: 'private', down: false, readOnly: false, cutPush: Infinity, tooLong: false }));
  const connect = async (m, name, more = {}) => {
    const checked = await m.api.checkGit({ url: server.url(name), username: server.user, token: server.token, write: true, ...more });
    return { checked, ...(await m.api.target({ choice: checked.choice })) };
  };
  const save = async (m, name, more = {}) => m.api.save({ choice: (await connect(m, name)).choice, ...more });
  const open = async (m, name, more = {}) => m.api.open({ choice: (await connect(m, name)).choice, ...more });
  const inRepo = (name, ...args) => git(['-C', path.join(bare, name), ...args]);

  test('public, private or unknown: asked without the diver’s credentials, at the connection only, and only advice', async () => {
    server.create('seen');
    const m = await other();
    for (const [mode, answer] of [['private', 'private'], ['hidden', 'private'], ['public', 'public'], ['broken', 'unknown']]) {
      server.access.mode = mode;
      server.requests.length = 0;
      assert.equal((await m.api.checkGit({ url: server.url('seen'), username: server.user, token: server.token })).visibility, answer, mode);
      const unsigned = server.requests.filter((r) => !r.authorization);
      assert.equal(unsigned.length, 1);
      assert.equal(unsigned[0].cookie, null);
    }
    assert.equal(await visibility('http://127.0.0.1:1/x', 500), 'unknown');
    // A public repository is written like any other, certifications included, and the question is not asked again.
    server.access.mode = 'public';
    const a = await newMachine(root.dir, fresh());
    const { choice } = await connect(a, 'seen');
    const { visibility: _none, ...state } = await a.api.save({ choice });
    assert.equal(_none, undefined);
    assert.equal(state.document.saved, true);
    assert.ok(inRepo('seen', 'log', '-p', 'benthic').includes('CARD-A1'));
  });

  test('saved, opened on another computer: dives, sites, equipment, certifications in clear; the personal data stays here', async () => {
    server.create('round');
    const a = await newMachine(root.dir, fresh());
    const s = await save(a, 'round');
    assert.equal(s.document.pendingPush, false);
    assert.equal((await a.api.status()).modified, false);
    // One commit on each branch, the logbook's tree byte for byte.
    assert.equal(inRepo('round', 'rev-list', '--count', 'main'), '1');
    assert.equal(inRepo('round', 'rev-list', '--count', 'benthic'), '1');
    const carnet = a.carnet();
    assert.equal(inRepo('round', 'rev-parse', 'main^{tree}'), carnet.commit(carnet.head('main')).tree);
    inRepo('round', 'fsck', '--full');

    const everything = inRepo('round', 'log', 'main', 'benthic', '-p', '--format=%an %ae %B');
    for (const secret of ['Alex Emergency', '5145551234', '1980-05-17', 'bloodGroup', 'Sam Diver', server.token]) assert.ok(!everything.includes(secret), secret);
    assert.ok(everything.includes('CARD-A1') && everything.includes('POLICY-9'));
    assert.ok(everything.includes('certifications/photos/'));

    const b = await other();
    await open(b, 'round');
    await sameLogbook(a, b, { personal: false });
    assert.equal((await b.profile.readInfo()).bloodGroup, '');
    assert.equal((await b.api.status()).modified, false);
    // Sealed with this computer's own key in its store.
    const [sealed] = await b.store.readAll('certifications/');
    assert.ok(sealed.enc && !JSON.stringify(sealed).includes('CARD-A1'));

    b.editDives('on b');
    await b.store.write('gear/g2.json', { format: 1, id: 'g2', name: 'From b' });
    await b.api.save();
    const back = await a.restart();
    assert.equal((await back.api.start({ name: 'x' })).action, 'restarting');
    assert.equal(await back.dives(), await b.dives());
    assert.equal((await back.store.read('gear/g2.json')).name, 'From b');
    // What was not in the repository is still on the first computer.
    assert.equal((await back.profile.readInfo()).emergency.name, 'Alex Emergency');
    assert.deepEqual((await back.profile.listCertifications()).map((c) => c.policyNumber || c.number).sort(), ['CARD-A1', 'POLICY-9']);
  });

  test('the insurance, the medical certificate, the other document and the files of a trip, with their scans and PDFs', async () => {
    server.create('papers');
    const a = await newMachine(root.dir, fresh());
    await a.giveDocuments();
    const papers = await a.papers();
    assert.equal(papers.length, 6);
    assert.ok(!JSON.stringify(papers).includes('""]'), 'every file has its bytes');
    await save(a, 'papers');
    const names = inRepo('papers', 'ls-tree', '-r', '--name-only', 'benthic').split('\n');
    assert.equal(names.filter((n) => n.startsWith('certifications/photos/')).length, 5);
    assert.equal(names.filter((n) => n.startsWith('trips/files/')).length, 2);
    assert.ok(!names.some((n) => /^(documents|profile|media-files)\//.test(n)));
    const text = inRepo('papers', 'log', 'benthic', '-p');
    for (const said of ['POLICY-10', 'Dr Reed', 'Waiver', Buffer.from('%PDF-1.4 a boarding pass').toString('base64')]) assert.ok(text.includes(said), said);
    for (const secret of ['Alex Emergency', '1980-05-17', 'bloodGroup', 'Sam Diver']) assert.ok(!text.includes(secret), secret);

    const b = await other();
    await open(b, 'papers');
    assert.deepEqual(await b.papers(), papers);
    await sameLogbook(a, b, { personal: false });
    // Sealed in its store: no document in clear there.
    const stored = JSON.stringify(await b.store.entries());
    for (const said of ['POLICY-10', 'Dr Reed', 'Waiver', Buffer.from('%PDF-1.4 a boarding pass').toString('base64')]) assert.ok(!stored.includes(said), said);

    // Saved there with another key: nothing changed, so no new file and no commit on the branch.
    const count = () => inRepo('papers', 'count-objects', '-v').replace(/\n[\s\S]*in-pack: /, '+').split('\n')[0];
    const [head, objects] = [inRepo('papers', 'rev-parse', 'benthic'), count()];
    const local = () => b.gitCopy('benthic').objectCount();
    const here = local();
    await b.api.save();
    assert.equal(local(), here);
    b.editDives('on b');
    await b.api.save();
    assert.equal(inRepo('papers', 'rev-parse', 'benthic'), head);
    assert.equal(local(), here);
    assert.notEqual(count(), objects);

    // One document changed and one removed there, read again on the first computer.
    const other1 = (await b.profile.listCertifications()).find((c) => c.kind === 'other');
    await b.profile.deleteCertification(other1.id);
    await b.api.save();
    const back = await a.restart();
    assert.equal((await back.api.start({ name: 'x' })).action, 'restarting');
    assert.deepEqual(await back.papers(), papers.filter((p) => p[0] !== 'other'));
    assert.equal((await back.profile.readInfo()).emergency.name, 'Alex Emergency');
  });

  test('a document of each kind this computer cannot open: kept sealed, with its file, through two computers', async () => {
    server.create('foreign');
    const a = await newMachine(root.dir, fresh());
    const c = await other();
    await c.giveDocuments();
    const foreign = (await c.store.entries()).filter(([p]) => /^(certifications|documents|trips)\//.test(p));
    assert.equal(foreign.length, 10);
    await a.store.replaceTexts(foreign, []);
    await save(a, 'foreign');
    const b = await other();
    await open(b, 'foreign');
    b.editDives('on b');
    await b.store.write('gear/more.json', { format: 1, id: 'more' });
    await b.api.save();
    const there = new Map(await b.store.entries());
    for (const [p, text] of foreign) {
      // A trip is in clear: only its files are sealed.
      if (p.startsWith('trips/')) assert.deepEqual(JSON.parse(there.get(p)), JSON.parse(text));
      else assert.equal(there.get(p), text, p);
      assert.deepEqual(JSON.parse(inRepo('foreign', 'show', `benthic:${p}`)), JSON.parse(text), p);
    }
  });

  test('a file too big for the server is told as such, and nothing is lost', async () => {
    server.create('big');
    const a = await newMachine(root.dir, fresh(), { fileLimit: 20000 });
    await save(a, 'big');
    const heads = () => [inRepo('big', 'rev-parse', 'main'), inRepo('big', 'rev-parse', 'benthic')];
    const before = heads();
    server.limit('big', 20000);
    await a.profile.saveDocument({ kind: 'other', title: 'Big', files: [{ side: 'page', page: 1, bytes: new Uint8Array(30000).fill(37), mime: 'application/pdf' }] });
    a.editDives('with it');
    const [dives, papers] = [await a.dives(), await a.papers()];
    assert.equal(await codeOf(a.api.save()), 'TOO_BIG');
    assert.deepEqual(heads(), before);
    assert.equal((await a.api.status()).modified, true);
    assert.equal(await a.dives(), dives);
    assert.deepEqual(await a.papers(), papers);
    server.limit('big', 0);
    server.access.tooLong = true;
    assert.equal(await codeOf(a.api.save()), 'TOO_BIG');
    server.access.tooLong = false;
    // The place takes it now: the same save, whole.
    await a.api.save();
    assert.equal((await a.api.status()).modified, false);
    const b = await other();
    await open(b, 'big');
    assert.deepEqual(await b.papers(), papers);
  });

  test('a certification this computer cannot open is written back as it is', async () => {
    server.create('sealed');
    const a = await newMachine(root.dir, fresh());
    const [p] = await a.store.list('certifications/');
    const card = await a.store.read(p);
    const foreign = { ...card, id: 'foreign', enc: { ...card.enc, ct: 'AAAA' + card.enc.ct.slice(4) } };
    await a.store.write('certifications/foreign.json', foreign);
    await save(a, 'sealed');
    assert.deepEqual(JSON.parse(inRepo('sealed', 'show', 'benthic:certifications/foreign.json')), foreign);
    const b = await other();
    await open(b, 'sealed');
    assert.deepEqual(await b.store.read('certifications/foreign.json'), foreign);
    b.editDives('on b');
    await b.store.write('gear/more.json', { format: 1, id: 'more' });
    await b.api.save();
    assert.deepEqual(JSON.parse(inRepo('sealed', 'show', 'benthic:certifications/foreign.json')), foreign);
  });

  test('a save makes a commit on the branch that changed, and none on the other', async () => {
    server.create('versions');
    const a = await newMachine(root.dir, fresh());
    await save(a, 'versions');
    a.editDives('second');
    await a.api.save();
    assert.equal(inRepo('versions', 'rev-list', '--count', 'main'), '2');
    assert.equal(inRepo('versions', 'rev-list', '--count', 'benthic'), '1');
    await a.store.write('gear/g3.json', { format: 1, id: 'g3' });
    await a.api.save();
    assert.equal(inRepo('versions', 'rev-list', '--count', 'main'), '2');
    assert.equal(inRepo('versions', 'rev-list', '--count', 'benthic'), '2');
  });

  test('« Renommer le carnet »: the document is modified until « Enregistrer », then the repository keeps the name for another computer (task 611)', async () => {
    server.create('named');
    const a = await newMachine(root.dir, fresh());
    await save(a, 'named');
    assert.equal((await a.api.status()).modified, false);
    assert.deepEqual(await a.api.rename({ name: 'Carnet de Valérie', check: true }), { taken: false, fileName: '' });
    const s = await a.api.rename({ name: 'Carnet de Valérie' });
    assert.equal(s.document.name, 'Carnet de Valérie');
    assert.equal((await a.api.status()).modified, true);
    const commits = inRepo('named', 'rev-list', '--count', 'main');
    await a.api.save();
    assert.equal((await a.api.status()).modified, false);
    assert.equal(inRepo('named', 'rev-list', '--count', 'main'), commits);
    assert.equal(JSON.parse(inRepo('named', 'show', 'benthic:logbook/name.json')).name, 'Carnet de Valérie');
    const b = await other();
    await open(b, 'named');
    assert.equal((await b.api.status()).document.name, 'Carnet de Valérie');
    const back = await a.restart();
    await back.api.start({ name: 'x' });
    assert.equal((await back.api.status()).document.name, 'Carnet de Valérie');
  });

  test('a conflict: told, nothing written; « replace anyway » is a commit on top of the server’s, whose versions stay', async () => {
    server.create('conflict');
    const a = await newMachine(root.dir, fresh());
    await save(a, 'conflict');
    const theirs = server.commit('conflict', 'main', { 'added-elsewhere': 'x' });
    a.editDives('mine');
    const mine = await a.dives();
    assert.equal(await codeOf(a.api.save()), 'CONFLICT/changed');
    assert.equal(inRepo('conflict', 'rev-parse', 'main'), theirs);
    assert.equal((await a.api.status()).modified, true);
    await a.api.save({ replace: true });
    assert.equal(inRepo('conflict', 'rev-parse', 'main~1'), theirs);
    assert.ok(!inRepo('conflict', 'ls-tree', '--name-only', 'main').includes('added-elsewhere'));
    assert.equal(await a.dives(), mine);
    // A change on the Benthic branch alone is a conflict too, and its files that are not ours are left as they are.
    const benthic = server.commit('conflict', 'benthic', { 'documents/ab.json': '{}', 'README.md': 'kept' });
    await a.store.write('gear/g9.json', { format: 1, id: 'g9' });
    assert.equal(await codeOf(a.api.save()), 'CONFLICT/changed');
    await a.api.save({ replace: true });
    assert.equal(inRepo('conflict', 'rev-parse', 'benthic~1'), benthic);
    assert.equal(inRepo('conflict', 'show', 'benthic:README.md'), 'kept');
    assert.equal(inRepo('conflict', 'show', 'benthic:documents/ab.json'), '{}');
  });

  test('a repository that holds something else is never taken; one with a logbook is asked about', async () => {
    server.create('code');
    server.commit('code', 'main', { 'index.js': 'x' });
    const a = await newMachine(root.dir, fresh());
    assert.equal(await codeOf(save(a, 'code')), 'NOT_A_LOGBOOK');
    assert.equal(await codeOf(save(a, 'code', { replace: true })), 'NOT_A_LOGBOOK');
    server.create('readme');
    server.commit('readme', 'main', { 'README.md': 'a new repository' });
    await save(a, 'readme');
    const b = await newMachine(root.dir, fresh());
    assert.equal(await codeOf(save(b, 'readme')), 'CONFLICT/exists');
    assert.equal(await codeOf(open(b, 'code', { discard: true })), 'NOT_A_LOGBOOK');
    assert.equal((await b.api.status()).document.saved, false);
  });

  test('offline: the versions stay here, the next save with a network sends them all', async () => {
    server.create('offline');
    const a = await newMachine(root.dir, fresh());
    await save(a, 'offline');
    server.access.down = true;
    a.editDives('one');
    let s = await a.api.save();
    assert.equal(s.document.pendingPush, true);
    assert.equal((await a.api.status()).modified, false);
    const again = await a.restart();
    const found = await again.api.start({ name: 'x' });
    assert.deepEqual([found.action, found.offline], ['ready', true]);
    again.editDives('two');
    await again.api.save();
    const { id } = found.state.document;
    // It opens again from here, without its server; and it cannot leave the list while its versions are only here.
    await again.api.open({ id });
    assert.equal((await again.api.status()).document.pendingPush, true);
    assert.equal(await codeOf(again.api.forget({ id })), 'UNSENT');
    server.access.down = false;
    assert.equal(inRepo('offline', 'rev-list', '--count', 'main'), '1');
    again.editDives('three');
    s = await again.api.save();
    assert.equal(s.document.pendingPush, false);
    assert.equal(inRepo('offline', 'rev-list', '--count', 'main'), '4');
    assert.equal((await again.api.start({ name: 'x' })).action, 'ready');
  });

  test('offline here while another computer saved: opening asks which one, and what was not sent stays on the disk', async () => {
    server.create('both');
    const a = await newMachine(root.dir, fresh());
    await save(a, 'both');
    server.access.down = true;
    a.editDives('mine, not sent');
    const mine = await a.dives();
    await a.api.save();
    server.access.down = false;
    const b = await other();
    await open(b, 'both');
    b.editDives('theirs');
    await b.api.save();
    const again = await a.restart();
    const { action, state } = await again.api.start({ name: 'x' });
    assert.equal(action, 'ready');
    assert.equal(await again.dives(), mine);
    const { id } = state.document;
    again.editDives('one more');
    assert.equal(await codeOf(again.api.save()), 'CONFLICT/changed');
    assert.equal(await codeOf(again.api.open({ id, discard: true })), 'CONFLICT/pending');
    await again.api.open({ id, prefer: 'theirs', discard: true });
    assert.equal(await again.dives(), await b.dives());
    assert.equal((await again.api.status()).document.pendingPush, false);
    assert.equal(listing(path.join(again.userData, 'document', 'git')).filter((n) => n.includes('-unsent-')).length, 1);
    again.editDives('next');
    await again.api.save();
  });

  test('a first save without a network, or to a repository that cannot be written, is no save', async () => {
    server.create('never');
    const a = await newMachine(root.dir, fresh());
    const { choice } = await connect(a, 'never');
    server.access.down = true;
    assert.equal(await codeOf(a.api.save({ choice })), 'NETWORK');
    assert.equal((await a.api.status()).document.saved, false);
    server.access.down = false;
    server.access.cutPush = 0;
    assert.match(await codeOf(a.api.save({ choice })), /^(NETWORK|SERVER)$/);
    assert.equal((await a.api.status()).document.saved, false);
    server.access.cutPush = Infinity;
    await a.api.save({ choice });
    assert.equal((await a.api.status()).document.saved, true);
    server.access.readOnly = true;
    assert.equal(await codeOf(connect(a, 'never')), 'DENIED');
    a.editDives('x');
    assert.equal(await codeOf(a.api.save()), 'DENIED');
    assert.equal((await a.api.status()).modified, true);
  });

  test('what is wrong with the address, the account or the branch', async () => {
    const m = await other();
    const check = (o) => codeOf(m.api.checkGit({ url: server.url('round'), username: server.user, token: server.token, ...o }));
    assert.equal(await check({ token: 'bad' }), 'BAD_CREDENTIALS');
    assert.equal(await check({ token: '' }), 'BAD_CREDENTIALS');
    assert.equal(await check({ url: server.url('nothing-here') }), 'NOT_FOUND');
    assert.equal(await check({ url: 'http://git.example.com/x' }), 'INSECURE_ADDRESS');
    assert.equal(await check({ url: 'https://user:token@git.example.com/x' }), 'BAD_ADDRESS');
    assert.equal(await check({ url: 'git@git.example.com:me/x.git' }), 'BAD_ADDRESS');
    const { choice } = await m.api.checkGit({ url: server.url('round'), username: server.user, token: server.token });
    assert.equal(await codeOf(m.api.target({ choice, branch: 'benthic' })), 'BAD_BRANCH');
    assert.equal(await codeOf(m.api.target({ choice, branch: '../x' })), 'BAD_BRANCH');
    assert.ok(!m.answers.join('\n').includes(server.token));
  });

  test('a cut at each step of a save: no version is lost, none is sent twice', async () => {
    for (const point of ['cloned', 'committed', 'sending', 'pushed benthic', 'pushed logbook', 'save recorded']) {
      const name = `cut-${point.replace(' ', '-')}`;
      server.create(name);
      const a = await newMachine(root.dir, fresh());
      await save(a, name);
      a.editDives(`at ${point}`);
      await a.store.write('gear/cut.json', { format: 1, id: 'cut' });
      const dives = await a.dives();
      a.stopAt(point);
      assert.notEqual(await codeOf(a.api.save()), 'none');
      const b = a.after();
      await b.ready;
      assert.equal(await b.dives(), dives, point);
      const found = await b.api.start({ name: 'x' });
      assert.equal(found.action, point === 'save recorded' ? 'ready' : 'recover', point);
      if (found.action === 'recover') await b.api.recover();
      await b.api.save();
      assert.equal((await b.api.status()).modified, false, point);
      const carnet = b.carnet();
      assert.equal(inRepo(name, 'rev-parse', 'main^{tree}'), carnet.commit(carnet.head('main')).tree, point);
      assert.equal(inRepo(name, 'rev-list', '--count', 'main'), '2', point);
      assert.equal(inRepo(name, 'rev-list', '--count', 'benthic'), '2', point);
    }
  });

  test('« Sauvegarde et restauration » reads the versions, and an earlier one comes back as a change', async () => {
    const { listVersions } = await import('../../app/src/lib/backup-history.js');
    server.create('history');
    const a = await newMachine(root.dir, fresh());
    await save(a, 'history');
    const first = await a.dives();
    a.editDives('second');
    await a.api.save();
    assert.equal((await a.api.history('info')).branch, 'main');
    const { commits } = await a.api.history('log', ['0', '10', '1']);
    assert.equal(commits.length, 2);
    assert.ok(commits[0].changes.length >= 1);
    const { stats } = await a.api.history('stats', commits.map((c) => c.id));
    assert.ok(stats[0].dives > 0 && stats[0].sites > 0);
    const versions = await listVersions(a.api);
    assert.ok(JSON.stringify(versions).includes(commits[1].id));
    assert.equal(await codeOf(a.api.restoreVersion('0'.repeat(40))), 'UNKNOWN_COMMIT');
    await a.api.restoreVersion(commits[1].id);
    assert.equal(await a.dives(), first);
    assert.equal((await a.api.status()).modified, true);
    await a.api.save();
    assert.equal(inRepo('history', 'rev-list', '--count', 'main'), '3');
    // One dive only, by its folder.
    a.editDives('third');
    await a.api.save();
    const repo = a.carnet();
    const dive = [...repo.files(repo.commit(repo.head('main')).tree).keys()].find((p) => /\/Dive-\d+$/.test(p));
    assert.equal(await codeOf(a.api.restoreVersion(commits[1].id, '2026/07')), 'BAD_ARGUMENT');
    await a.api.restoreVersion(commits[1].id, dive.slice(0, dive.lastIndexOf('/')));
    assert.equal(await a.dives(), first);
    assert.equal((await a.api.status()).modified, true);
  });
});
