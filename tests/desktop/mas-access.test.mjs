// SPDX-License-Identifier: GPL-2.0
// The Mac App Store build's access to the diver's files (task 2026-12-12-584): the bookmarks kept for the logbooks,
// the file written in place (the sandbox gives the one file, not its folder), the helper that reads a copy, and the
// window manager that asks the diver to choose a file again when the sandbox no longer reaches it. A fake Electron
// stands for the sandbox. Run: node --test tests/desktop/mas-access.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { createMasAccess } = require('../../desktop/mas-access.cjs');

let root;
let userData;
before(() => {
  root = mkdtempSync(path.join(tmpdir(), 'bc-mas-'));
  userData = path.join(root, 'userData');
  mkdirSync(userData);
});
after(() => rmSync(root, { recursive: true, force: true }));

/** The sandbox: a bookmark gives access to one file (a list of paths it was made for). */
function fakeApp() {
  const started = [];
  const stopped = [];
  return {
    started,
    stopped,
    startAccessingSecurityScopedResource: (bookmark) => {
      started.push(bookmark);
      return () => stopped.push(bookmark);
    },
  };
}

test('outside the Mac App Store build nothing is written and nothing is started', () => {
  const app = fakeApp();
  const access = createMasAccess({ app, userData, enabled: false });
  assert.deepEqual(access.dialogOptions(), {});
  assert.equal(access.remember('f-1', 'BOOKMARK'), false);
  assert.equal(access.reachable(path.join(root, 'nowhere.ssrf')), false); // plain existence
  const there = path.join(root, 'there.ssrf');
  writeFileSync(there, 'x');
  assert.equal(access.begin('f-1', there), true);
  assert.deepEqual(app.started, []);
  assert.ok(!existsSync(path.join(userData, 'bookmarks.json')));
});

test('the dialogs ask for bookmarks; a bookmark is kept, used after a restart, and given back', () => {
  const app = fakeApp();
  const file = path.join(root, 'kept.ssrf');
  writeFileSync(file, 'x');
  const first = createMasAccess({ app, userData, enabled: true });
  assert.deepEqual(first.dialogOptions(), { securityScopedBookmarks: true });
  assert.equal(first.remember('f-aaaaaaaaaaaa', 'BM1'), true);
  assert.equal(first.remember('f-bbbbbbbbbbbb', undefined), false);
  // A restart: a new object reads the file.
  const second = createMasAccess({ app, userData, enabled: true });
  assert.equal(second.begin('f-aaaaaaaaaaaa', file), true);
  assert.deepEqual(app.started, ['BM1']);
  assert.deepEqual(second.openIds(), ['f-aaaaaaaaaaaa']);
  second.begin('f-aaaaaaaaaaaa', file); // already open: not started twice
  assert.equal(app.started.length, 1);
  second.end('f-aaaaaaaaaaaa');
  assert.deepEqual(app.stopped, ['BM1']);
  second.begin('f-aaaaaaaaaaaa', file);
  second.endAll();
  assert.equal(app.stopped.length, 2);
  second.forget('f-aaaaaaaaaaaa');
  assert.deepEqual(JSON.parse(readFileSync(path.join(userData, 'bookmarks.json'), 'utf8')), {});
});

test('a new bookmark replaces the access of the old one', () => {
  const app = fakeApp();
  const access = createMasAccess({ app, userData, enabled: true });
  const file = path.join(root, 'replaced.ssrf');
  writeFileSync(file, 'x');
  access.remember('f-cccccccccccc', 'OLD');
  access.begin('f-cccccccccccc', file);
  access.remember('f-cccccccccccc', 'NEW');
  assert.deepEqual(app.stopped, ['OLD']);
  access.begin('f-cccccccccccc', file);
  assert.deepEqual(app.started, ['OLD', 'NEW']);
});

test('a file the sandbox does not reach is reported as not reachable', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const access = createMasAccess({ app: fakeApp(), userData, enabled: true });
  const file = path.join(root, 'locked.ssrf');
  writeFileSync(file, 'x');
  chmodSync(file, 0o000);
  assert.equal(access.reachable(file), false);
  chmodSync(file, 0o600);
  assert.equal(access.reachable(file), true);
  assert.equal(access.reachable(path.join(root, 'absent.ssrf')), false);
});
