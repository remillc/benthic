// SPDX-License-Identifier: GPL-2.0
// The display kept on for a window (desktop/power.cjs), with a fake powerSaveBlocker: one blocker per window while any
// reason holds it, released when the last one ends and when the window closes.
// Run: node --test tests/desktop/power.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const require = createRequire(import.meta.url);
const { createPower, setupPower } = require('../../desktop/power.cjs');

function fakeBlocker() {
  let next = 1;
  const started = new Map();
  return {
    started,
    start(type) {
      started.set(next, type);
      return next++;
    },
    stop(id) {
      started.delete(id);
    },
  };
}
function window(id) {
  const wc = new EventEmitter();
  wc.id = id;
  return wc;
}

test('a download holds the display on until it ends', () => {
  const blocker = fakeBlocker();
  const power = createPower({ powerSaveBlocker: blocker, log: () => {} });
  const wc = window(1);
  assert.equal(power.keepAwake(wc, { reason: 'download', on: true }), true);
  assert.deepEqual([...blocker.started.values()], ['prevent-display-sleep']);
  assert.equal(power.keepAwake(wc, { reason: 'download', on: false }), false);
  assert.equal(blocker.started.size, 0);
});

test('two reasons share one blocker; it goes with the last one', () => {
  const blocker = fakeBlocker();
  const power = createPower({ powerSaveBlocker: blocker, log: () => {} });
  const wc = window(1);
  power.keepAwake(wc, { reason: 'screen', on: true });
  power.keepAwake(wc, { reason: 'download', on: true });
  assert.equal(blocker.started.size, 1);
  power.keepAwake(wc, { reason: 'download', on: false });
  assert.equal(blocker.started.size, 1, 'the page still asks for it');
  power.keepAwake(wc, { reason: 'screen', on: false });
  assert.equal(blocker.started.size, 0);
  power.keepAwake(wc, { reason: 'screen', on: false });
  assert.equal(blocker.started.size, 0, 'off twice is harmless');
});

test('each window has its own; closing a window releases its blocker', () => {
  const blocker = fakeBlocker();
  const power = createPower({ powerSaveBlocker: blocker, log: () => {} });
  const a = window(1);
  const b = window(2);
  power.keepAwake(a, { reason: 'download', on: true });
  power.keepAwake(b, { reason: 'download', on: true });
  assert.equal(blocker.started.size, 2);
  a.emit('destroyed');
  assert.equal(blocker.started.size, 1);
  assert.equal(power.held(1), null);
  assert.notEqual(power.held(2), null);
});

test('the ipc channel: known reasons only, answered { ok, value }', async () => {
  const handlers = new Map();
  const blocker = fakeBlocker();
  setupPower({ ipcMain: { handle: (channel, fn) => handlers.set(channel, fn) }, powerSaveBlocker: blocker, log: () => {} });
  const event = { sender: window(3) };
  assert.deepEqual(await handlers.get('bc:power')(event, { reason: 'download', on: true }), { ok: true, value: true });
  const refused = await handlers.get('bc:power')(event, { reason: 'anything', on: true });
  assert.equal(refused.ok, false);
  assert.match(refused.error, /BAD_ARGUMENT/);
  assert.deepEqual(await handlers.get('bc:power')(event, { reason: 'download', on: false }), { ok: true, value: false });
  assert.equal(blocker.started.size, 0);
});
