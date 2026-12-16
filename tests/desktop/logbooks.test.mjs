// SPDX-License-Identifier: GPL-2.0
// From several logbooks to one (12 December 2026, task 589): adoptLegacyLogbook() runs once and deletes nothing. A former
// file or cloud logbook is offered by the transition screen; an unreachable one, or a git repository, gives its git copy. Run: node --test tests/desktop/logbooks.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const logbooks = require('../../desktop/logbooks.cjs');

let root;
before(() => (root = mkdtempSync(path.join(tmpdir(), 'bc-logbooks-'))));
after(() => rmSync(root, { recursive: true, force: true }));

const F = 'f-0123456789ab';
const G = 'g-0123456789ab';
const C = 'c-0123456789ab';
const sha1 = (file) => createHash('sha1').update(readFileSync(file)).digest('hex');

/** A data folder as the version with several logbooks left it. */
function legacy(name, json, { main = true } = {}) {
  const userData = mkdtempSync(path.join(root, `${name}-`));
  if (main) {
    mkdirSync(path.join(userData, 'carnet'));
    writeFileSync(path.join(userData, 'carnet', 'dive-main'), 'main');
    writeFileSync(path.join(userData, 'git-remote.bin'), 'main token');
  }
  writeFileSync(path.join(userData, 'logbooks.json'), JSON.stringify({ version: 1, ...json }));
  return { userData, store: new logbooks.LogbookStore(userData) };
}

/** The git copy of a legacy logbook, and its meta.json. */
function cache(userData, id, meta = {}) {
  const dir = path.join(userData, 'logbooks', id);
  mkdirSync(path.join(dir, 'repo'), { recursive: true });
  writeFileSync(path.join(dir, 'repo', 'dive-copy'), id);
  writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
  return dir;
}

const entry = (id, location, openedAt, name = path.basename(location || 'Main')) => ({ id, kind: { f: 'file', g: 'git', c: 'cloud', m: 'main' }[id[0]], name, location, openedAt });

test('a new installation: nothing to adopt, no transition, the first launch shows', () => {
  const userData = mkdtempSync(path.join(root, 'new-'));
  const store = new logbooks.LogbookStore(userData);
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, transition: null });
  assert.deepEqual(store.list(), []);
  assert.equal(store.read().single, 1);
});

test('the logbook of this computer was the one shown: nothing moves, its name is kept, the start-up choice is dropped', () => {
  const file = path.join(root, 'other.ssrf');
  writeFileSync(file, 'x');
  const { userData, store } = legacy('main', {
    recent: [entry('main', '', 20), entry(F, file, 10)],
    lastOpen: [{ id: 'main', kind: 'main', name: 'Club', location: '' }],
    names: { main: 'Club', [F]: 'Other' },
    startup: 'ask',
  });
  cache(userData, F, { hash: sha1(file) });
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, transition: null });
  assert.equal(readFileSync(path.join(userData, 'carnet', 'dive-main'), 'utf8'), 'main');
  assert.ok(existsSync(path.join(userData, 'git-remote.bin')));
  assert.ok(existsSync(path.join(userData, 'logbooks', F, 'repo')), 'the other logbooks\' copies stay on disk');
  assert.deepEqual(store.withSavedName(), { id: 'main', kind: 'main', name: 'Club', location: '' });
  assert.equal(store.list().length, 1);
  const data = store.read();
  assert.equal(data.version, 2);
  for (const key of ['startup', 'lastOpen']) assert.ok(!(key in data), key);
  assert.deepEqual(data.names, { main: 'Club' });
});

test('a .ssrf file open at the quit, unchanged since Benthic wrote it: the transition screen offers it, with its dives', () => {
  const dir = path.join(root, 'Documents');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'plongees.ssrf');
  writeFileSync(file, '<divelog/>');
  const { userData, store } = legacy('file', {
    recent: [entry('main', '', 30), entry(F, file, 10)],
    lastOpen: [{ id: F, kind: 'file', name: 'plongees.ssrf', location: file }],
    names: { [F]: 'Mes plongées' },
  });
  const copy = cache(userData, F, { hash: sha1(file) });
  const transition = { kind: 'file', file, fileName: 'plongees.ssrf', folder: 'Documents', provider: '', repo: `${path.join(copy, 'repo')}[main]` };
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, transition });
  // The app starts on an empty logbook: the old one of this computer is set aside, with its token.
  assert.ok(!existsSync(path.join(userData, 'carnet')));
  assert.equal(readFileSync(path.join(userData, 'before-single-logbook', 'carnet', 'dive-main'), 'utf8'), 'main');
  assert.equal(readFileSync(path.join(userData, 'before-single-logbook', 'git-remote.bin'), 'utf8'), 'main token');
  assert.ok(!existsSync(path.join(userData, 'git-remote.bin')));
  assert.equal(readFileSync(file, 'utf8'), '<divelog/>', 'the file is never written');
  assert.ok(existsSync(path.join(copy, 'repo')), 'the git copy stays where it was');
  assert.deepEqual(store.list(), []);
  assert.deepEqual(store.transition(), transition);
  // Shown once.
  store.transitionDone();
  assert.equal(store.transition(), null);
  assert.equal(readFileSync(file, 'utf8'), '<divelog/>');
});

test('a .ssrf file changed by another program: offered too, without a count from the stale copy', () => {
  const file = path.join(root, 'changed.ssrf');
  writeFileSync(file, "<divelog><dives><dive number='1'></dive></dives></divelog>");
  const { userData, store } = legacy('changed', { recent: [entry(F, file, 10), entry('main', '', 5)], lastOpen: [] });
  cache(userData, F, { hash: 'an older hash' });
  const { adoptedFrom, transition } = logbooks.adoptLegacyLogbook(userData, store);
  assert.equal(adoptedFrom, null);
  assert.equal(transition.file, file);
  assert.equal(transition.repo, '', 'the copy is not the file any more: no dive count');
  assert.ok(existsSync(path.join(userData, 'before-single-logbook', 'carnet', 'dive-main')));
});

test('a git repository of the diver (alpha): its copy and its token become the logbook\'s', () => {
  const { userData, store } = legacy('git', {
    recent: [entry(G, 'https://example.org/club/carnet.git', 10, 'Club')],
    lastOpen: [{ id: G, kind: 'git', name: 'Club', location: 'https://example.org/club/carnet.git' }],
  });
  cache(userData, G, {});
  writeFileSync(path.join(userData, `git-remote-${G}.bin`), 'repo token');
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: G, transition: null });
  assert.equal(readFileSync(path.join(userData, 'carnet', 'dive-copy'), 'utf8'), G);
  assert.equal(readFileSync(path.join(userData, 'git-remote.bin'), 'utf8'), 'repo token');
  assert.equal(readFileSync(path.join(userData, 'before-single-logbook', 'git-remote.bin'), 'utf8'), 'main token');
  assert.ok(existsSync(path.join(userData, `git-remote-${G}.bin`)), 'copied, not moved');
  assert.equal(store.withSavedName().name, 'Club');
  assert.equal(store.read().adoptedFrom, G);
});

test('a personal-cloud logbook: the transition screen offers the downloaded copy and names the service', () => {
  const { userData, store } = legacy('cloud', { recent: [{ ...entry(C, 'Benthic/a.ssrf', 10, 'a.ssrf'), provider: 'googleDrive' }], lastOpen: [] });
  const dir = cache(userData, C, {});
  writeFileSync(path.join(dir, 'logbook.ssrf'), 'working copy');
  const { adoptedFrom, transition } = logbooks.adoptLegacyLogbook(userData, store);
  assert.equal(adoptedFrom, null);
  assert.deepEqual(transition, { kind: 'cloud', file: path.join(dir, 'logbook.ssrf'), fileName: 'a.ssrf', folder: '', provider: 'googleDrive', repo: '' });
  assert.ok(existsSync(path.join(userData, 'before-single-logbook', 'carnet', 'dive-main')));
});

const EMPTY = "<divelog program='subsurface' version='3'>\n<settings>\n</settings>\n<divesites>\n</divesites>\n<dives>\n</dives>\n</divelog>\n";

test('a former logbook with no dive: no transition screen, the logbook of this computer stays and keeps its name', () => {
  const { userData, store } = legacy('empty-cloud', { recent: [{ ...entry(C, 'Benthic/a.ssrf', 10, 'a.ssrf'), provider: 'dropbox' }, entry('main', '', 5)], lastOpen: [{ id: C }], names: { main: 'Club' } });
  writeFileSync(path.join(cache(userData, C, {}), 'logbook.ssrf'), EMPTY);
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, transition: null });
  assert.ok(existsSync(path.join(userData, 'carnet', 'dive-main')));
  assert.ok(!existsSync(path.join(userData, 'before-single-logbook')));
  assert.deepEqual(store.read().names, { main: 'Club' });
  assert.equal(store.list().length, 1);

  // No logbook on this computer either: the first launch.
  const bare = legacy('empty-bare', { recent: [entry(C, 'Benthic/a.ssrf', 10, 'a.ssrf')], lastOpen: [] }, { main: false });
  writeFileSync(path.join(cache(bare.userData, C, {}), 'logbook.ssrf'), EMPTY);
  assert.deepEqual(logbooks.adoptLegacyLogbook(bare.userData, bare.store), { adoptedFrom: null, transition: null });
  assert.deepEqual(bare.store.list(), []);
});

test('an empty former logbook already offered: the offer is withdrawn and the logbook set aside comes back, never over another one', () => {
  for (const taken of [false, true]) {
    const { userData, store } = legacy('offered', {}, { main: false });
    const file = path.join(cache(userData, C, {}), 'logbook.ssrf');
    writeFileSync(file, EMPTY);
    const aside = path.join(userData, 'before-single-logbook');
    mkdirSync(path.join(aside, 'carnet'), { recursive: true });
    writeFileSync(path.join(aside, 'carnet', 'dive-main'), 'main');
    if (taken) {
      mkdirSync(path.join(userData, 'carnet'));
      writeFileSync(path.join(userData, 'carnet', 'dive-new'), 'new');
    }
    store.save({ single: 1, adoptedFrom: null, transition: { kind: 'cloud', file, fileName: 'a.ssrf', folder: '', provider: 'dropbox', repo: '' } });
    assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, transition: null });
    assert.equal(store.transition(), null);
    assert.equal(existsSync(path.join(userData, 'carnet', 'dive-main')), !taken);
    assert.equal(existsSync(path.join(aside, 'carnet', 'dive-main')), taken);
    assert.equal(existsSync(path.join(userData, 'carnet', 'dive-new')), taken);
  }
});

test('a former logbook with sites or dives is not empty', () => {
  const { userData, store } = legacy('sites', { recent: [entry(C, 'Benthic/a.ssrf', 10, 'a.ssrf')], lastOpen: [] });
  writeFileSync(path.join(cache(userData, C, {}), 'logbook.ssrf'), EMPTY.replace('<divesites>', "<divesites>\n<site uuid='1' name='x'></site>"));
  assert.equal(logbooks.adoptLegacyLogbook(userData, store).transition?.kind, 'cloud');
});

test('a file out of reach: its git copy becomes the logbook, nothing lost; with no copy either, the logbook of this computer stays', () => {
  const { userData, store } = legacy('moved', { recent: [entry(F, path.join(root, 'moved.ssrf'), 10, 'moved.ssrf')], lastOpen: [{ id: F }] });
  cache(userData, F, { hash: 'x' });
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: F, transition: null });
  assert.equal(readFileSync(path.join(userData, 'carnet', 'dive-copy'), 'utf8'), F);
  assert.ok(existsSync(path.join(userData, 'before-single-logbook', 'carnet', 'dive-main')));

  const gone = legacy('gone', { recent: [entry(F, path.join(root, 'gone.ssrf'), 10)], lastOpen: [{ id: F }] });
  assert.deepEqual(logbooks.adoptLegacyLogbook(gone.userData, gone.store), { adoptedFrom: null, transition: null });
  assert.ok(existsSync(path.join(gone.userData, 'carnet', 'dive-main')));
  assert.ok(!existsSync(path.join(gone.userData, 'before-single-logbook')));
});

test('it runs once: a second start moves nothing and answers the same', () => {
  const file = path.join(root, 'once.ssrf');
  writeFileSync(file, 'once');
  const { userData, store } = legacy('once', { recent: [entry(F, file, 10)], lastOpen: [{ id: F }] });
  cache(userData, F, { hash: sha1(file) });
  const first = logbooks.adoptLegacyLogbook(userData, store);
  mkdirSync(path.join(userData, 'carnet'), { recursive: true });
  writeFileSync(path.join(userData, 'carnet', 'dive-new'), 'added after');
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, new logbooks.LogbookStore(userData)), first);
  assert.ok(existsSync(path.join(userData, 'carnet', 'dive-new')));
  assert.ok(existsSync(path.join(userData, 'before-single-logbook', 'carnet', 'dive-main')));
});

test('an id that is not one of the app\'s is never followed to a folder', () => {
  const { userData, store } = legacy('bad-id', { recent: [{ id: 'f-../../x', kind: 'file', name: 'x', location: '/x', openedAt: 99 }], lastOpen: [] });
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, transition: null });
  assert.ok(existsSync(path.join(userData, 'carnet', 'dive-main')));
  assert.deepEqual(store.list(), [], 'nothing valid was ever opened');
});

test('the store: the name, the counts of « Carnet fermé », the title « Benthic »', () => {
  const userData = mkdtempSync(path.join(root, 'store-'));
  const store = new logbooks.LogbookStore(userData, () => 1234);
  assert.deepEqual(store.remember(), [{ id: 'main', kind: 'main', name: '', location: '', openedAt: 1234, dives: null, sites: null }]);
  store.rename('  Club  ');
  assert.throws(() => store.rename(' '), /BAD_ARGUMENT/);
  store.setCounts({ dives: 312, sites: 48 });
  assert.deepEqual(new logbooks.LogbookStore(userData).list(), [{ id: 'main', kind: 'main', name: 'Club', location: '', openedAt: 1234, dives: 312, sites: 48 }]);
  store.setCounts({ dives: -1, sites: 'x' });
  assert.equal(store.list()[0].dives, null);
  assert.equal(logbooks.windowTitle(), 'Benthic');
});
