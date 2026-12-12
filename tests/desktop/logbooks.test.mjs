// SPDX-License-Identifier: GPL-2.0
// From several logbooks to one (12 December 2026): adoptLegacyLogbook() makes the logbook the app showed at start the
// single logbook, <userData>/carnet, once, and deletes nothing. Run: node --test tests/desktop/logbooks.test.mjs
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

test('a new installation: nothing to adopt, the first launch shows', () => {
  const userData = mkdtempSync(path.join(root, 'new-'));
  const store = new logbooks.LogbookStore(userData);
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, importFile: null });
  assert.deepEqual(store.list(), []);
  assert.equal(store.read().single, 1);
});

test('the logbook of this computer was the one shown: nothing moves, its name and whether it was open are kept', () => {
  const file = path.join(root, 'other.ssrf');
  writeFileSync(file, 'x');
  const { userData, store } = legacy('main', {
    recent: [entry('main', '', 20), entry(F, file, 10)],
    lastOpen: [{ id: 'main', kind: 'main', name: 'Club', location: '' }],
    names: { main: 'Club', [F]: 'Other' },
  });
  cache(userData, F, { hash: sha1(file) });
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, importFile: null });
  assert.equal(readFileSync(path.join(userData, 'carnet', 'dive-main'), 'utf8'), 'main');
  assert.ok(existsSync(path.join(userData, 'git-remote.bin')));
  assert.ok(existsSync(path.join(userData, 'logbooks', F, 'repo')), 'the other logbooks\' copies stay on disk');
  assert.deepEqual(store.withSavedName(), { id: 'main', kind: 'main', name: 'Club', location: '' });
  assert.equal(store.list().length, 1);
  assert.equal(store.wasOpen(), true);
});

test('a .ssrf file open at the quit, unchanged since Benthic wrote it: its git copy becomes the logbook, the old one is set aside', () => {
  const file = path.join(root, 'plongees.ssrf');
  writeFileSync(file, '<divelog/>');
  const { userData, store } = legacy('file', {
    recent: [entry('main', '', 30), entry(F, file, 10)],
    lastOpen: [{ id: F, kind: 'file', name: 'plongees.ssrf', location: file }],
    names: { [F]: 'Mes plongées' },
  });
  cache(userData, F, { hash: sha1(file) });
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: F, importFile: null });
  assert.equal(readFileSync(path.join(userData, 'carnet', 'dive-copy'), 'utf8'), F);
  assert.equal(readFileSync(path.join(userData, 'before-single-logbook', 'carnet', 'dive-main'), 'utf8'), 'main');
  assert.equal(readFileSync(path.join(userData, 'before-single-logbook', 'git-remote.bin'), 'utf8'), 'main token');
  assert.ok(!existsSync(path.join(userData, 'git-remote.bin')), 'a file logbook has no remote');
  assert.equal(readFileSync(file, 'utf8'), '<divelog/>', 'the file is left as it is');
  assert.equal(store.withSavedName().name, 'Mes plongées');
  assert.equal(store.wasOpen(), true);
  assert.equal(store.read().adoptedFrom, F);
});

test('a .ssrf file changed by another program: it is imported instead of the stale copy', () => {
  const file = path.join(root, 'changed.ssrf');
  writeFileSync(file, '<divelog>new</divelog>');
  const { userData, store } = legacy('changed', { recent: [entry(F, file, 10), entry('main', '', 5)], lastOpen: [] });
  cache(userData, F, { hash: 'an older hash' });
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: F, importFile: file });
  assert.ok(!existsSync(path.join(userData, 'carnet')), 'the bridge imports the file into a new carnet');
  assert.ok(existsSync(path.join(userData, 'before-single-logbook', 'carnet', 'dive-main')));
  assert.ok(existsSync(path.join(userData, 'logbooks', F, 'repo')), 'the stale copy stays where it was');
  assert.equal(store.adoptFile(), file);
  assert.equal(store.wasOpen(), false, 'it was not open at the quit: the start screen shows');
  store.adoptFileDone();
  assert.equal(store.adoptFile(), null);
});

test('a git repository of the diver: its token becomes the logbook\'s, even without a copy of its own', () => {
  const { userData, store } = legacy('git', {
    recent: [entry(G, 'https://example.org/club/carnet.git', 10, 'Club')],
    lastOpen: [{ id: G, kind: 'git', name: 'Club', location: 'https://example.org/club/carnet.git' }],
  });
  writeFileSync(path.join(userData, `git-remote-${G}.bin`), 'repo token');
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: G, importFile: null });
  assert.equal(readFileSync(path.join(userData, 'git-remote.bin'), 'utf8'), 'repo token');
  assert.equal(readFileSync(path.join(userData, 'before-single-logbook', 'git-remote.bin'), 'utf8'), 'main token');
  assert.ok(existsSync(path.join(userData, `git-remote-${G}.bin`)), 'copied, not moved');
  assert.equal(store.withSavedName().name, 'Club');
});

test('a personal-cloud logbook: the git copy, or its working copy when that changed', () => {
  const { userData, store } = legacy('cloud', { recent: [entry(C, 'Benthic/a.ssrf', 10, 'a.ssrf')], lastOpen: [] }, { main: false });
  const dir = cache(userData, C, {});
  writeFileSync(path.join(dir, 'logbook.ssrf'), 'working copy');
  // No hash kept: the working copy counts as changed, so it is imported.
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: C, importFile: path.join(dir, 'logbook.ssrf') });
  assert.ok(!existsSync(path.join(userData, 'before-single-logbook')), 'nothing of this computer to set aside');

  const second = legacy('cloud-copy', { recent: [entry(C, 'Benthic/a.ssrf', 10, 'a.ssrf')], lastOpen: [] });
  cache(second.userData, C, {});
  assert.deepEqual(logbooks.adoptLegacyLogbook(second.userData, second.store), { adoptedFrom: C, importFile: null });
  assert.equal(readFileSync(path.join(second.userData, 'carnet', 'dive-copy'), 'utf8'), C);
});

test('a logbook with neither a copy nor a readable file is not adopted: the logbook of this computer stays', () => {
  const { userData, store } = legacy('gone', { recent: [entry(F, path.join(root, 'gone.ssrf'), 10)], lastOpen: [{ id: F }] });
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, importFile: null });
  assert.ok(existsSync(path.join(userData, 'carnet', 'dive-main')));
  assert.ok(!existsSync(path.join(userData, 'before-single-logbook')));
});

test('it runs once: a second start moves nothing and answers the same', () => {
  const file = path.join(root, 'once.ssrf');
  writeFileSync(file, 'once');
  const { userData, store } = legacy('once', { recent: [entry(F, file, 10)], lastOpen: [{ id: F }] });
  cache(userData, F, { hash: sha1(file) });
  const first = logbooks.adoptLegacyLogbook(userData, store);
  writeFileSync(path.join(userData, 'carnet', 'dive-new'), 'added after');
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, new logbooks.LogbookStore(userData)), first);
  assert.ok(existsSync(path.join(userData, 'carnet', 'dive-new')));
  assert.ok(existsSync(path.join(userData, 'before-single-logbook', 'carnet', 'dive-main')));
});

test('an id that is not one of the app\'s is never followed to a folder', () => {
  const { userData, store } = legacy('bad-id', { recent: [{ id: 'f-../../x', kind: 'file', name: 'x', location: '/x', openedAt: 99 }], lastOpen: [] });
  assert.deepEqual(logbooks.adoptLegacyLogbook(userData, store), { adoptedFrom: null, importFile: null });
  assert.ok(existsSync(path.join(userData, 'carnet', 'dive-main')));
  assert.deepEqual(store.list(), [], 'nothing valid was ever opened');
});
