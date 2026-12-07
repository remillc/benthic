// Error reports, desktop side (desktop/crash-reports.cjs): one saved crash, read at the next launch, then cleared.
// Run: node --test tests/desktop/crash-reports.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createCrashStore, deviceInfo, isCrashWorthReport, FILE } = require('../../desktop/crash-reports.cjs');

const fixed = () => new Date('2026-11-19T10:00:00Z');

test('a crash is saved, read back, and cleared', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-crash-'));
  try {
    const store = createCrashStore({ dir, osVersion: 'win32 10.0.26300', device: 'Electron 33 x64', now: fixed });
    assert.equal(store.pending(), '');
    const error = new Error('boom');
    store.write('Main process', error);
    const saved = JSON.parse(store.pending());
    assert.equal(saved.occurredAt, '2026-11-19T10:00:00.000Z');
    assert.equal(saved.message, 'Main process: Error: boom');
    assert.equal(saved.osVersion, 'win32 10.0.26300');
    assert.equal(saved.device, 'Electron 33 x64');
    assert.match(saved.stack, /boom/);
    store.clear();
    assert.equal(store.pending(), '');
    assert.equal(fs.existsSync(path.join(dir, FILE)), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('only the last crash is kept, text and objects are accepted, and a failing disk raises nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-crash-'));
  try {
    const store = createCrashStore({ dir, now: fixed });
    store.write('Core helper', 'The core stopped (1)');
    store.write('Main process rejection', { code: 7 });
    assert.equal(JSON.parse(store.pending()).message, 'Main process rejection: {"code":7}');
    const broken = createCrashStore({ dir: path.join(dir, 'x'), fsImpl: { mkdirSync() { throw new Error('read-only'); } } });
    assert.doesNotThrow(() => broken.write('Main process', new Error('x')));
    assert.equal(broken.pending(), '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a process ended while the app quits, killed or terminated by a signal is no crash (to-do #334)', () => {
  assert.equal(isCrashWorthReport({ reason: 'crashed', exitCode: 143 }, false), false, 'GPU process gone: crashed (143) at shutdown');
  assert.equal(isCrashWorthReport({ reason: 'crashed', exitCode: 137 }, false), false);
  assert.equal(isCrashWorthReport({ reason: 'killed', exitCode: 1 }, false), false);
  assert.equal(isCrashWorthReport({ reason: 'clean-exit', exitCode: 0 }, false), false);
  assert.equal(isCrashWorthReport({ reason: 'crashed', exitCode: -1073741819 }, true), false, 'anything while quitting');
  // Real crashes stay.
  assert.equal(isCrashWorthReport({ reason: 'crashed', exitCode: -1073741819 }, false), true);
  assert.equal(isCrashWorthReport({ reason: 'oom', exitCode: -536870904 }, false), true);
  assert.equal(isCrashWorthReport({ reason: 'abnormal-exit', exitCode: 1 }, false), true);
});

test('the device information of a report: memory and free space, each left out when the system does not give it', () => {
  const osImpl = /** @type {any} */ ({ freemem: () => 2_000, totalmem: () => 8_000 });
  const fsImpl = /** @type {any} */ ({ statfsSync: () => ({ bavail: 10, bsize: 4096 }) });
  assert.deepEqual(deviceInfo({ dir: 'x', osImpl, fsImpl }), { memoryFree: 2000, memoryTotal: 8000, storageFree: 40960 });
  const noStat = /** @type {any} */ ({ statfsSync: () => { throw new Error('ENOENT'); } });
  assert.deepEqual(deviceInfo({ dir: 'x', osImpl, fsImpl: noStat }), { memoryFree: 2000, memoryTotal: 8000 });
  const real = deviceInfo({ dir: os.tmpdir() });
  assert.ok(real.memoryTotal > 0 && real.storageFree > 0);
});
