// SPDX-License-Identifier: GPL-2.0
// The desktop download over Bluetooth Low Energy, end to end without a radio: the desktop plugin
// (plugins/benthic-core/desktop.js) and its Web Bluetooth link (web-bluetooth.js) in a fake window, the main process's
// bridge (desktop/bridge.cjs) and device choice (desktop/bluetooth.cjs), the real core helper (benthic-host:
// libdivecomputer and the port of qt-ble.cpp), and a simulated McLean Extreme (fake-mclean-ble.mjs) behind a simulated
// navigator.bluetooth. Only Electron and Chromium are left out.
//
//   native/desktop/build.sh win-x64        (or linux-x64; desktop/host/build-linux-test.sh)
//   BENTHIC_HOST=build/desktop/win-x64/bin/benthic-host.exe \
//     node --import ./tests/app/register.mjs --test tests/desktop/ble-download.test.mjs
//
// BENTHIC_SAMPLE: the logbook the dives are added to (default: third_party/subsurface/dives/SampleDivesV2.ssrf).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { copyFileSync, existsSync, mkdtempSync, rmSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FakeMcLean, fakeWebBluetooth, TX, RX, AVOID } from './fake-mclean-ble.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const hostPath = process.env.BENTHIC_HOST ? path.resolve(process.env.BENTHIC_HOST) : '';
const sample = process.env.BENTHIC_SAMPLE || path.join(root, 'third_party/subsurface/dives/SampleDivesV2.ssrf');
const skip = !hostPath ? 'BENTHIC_HOST is not set' : !existsSync(hostPath) ? `no host at ${hostPath}` : !existsSync(sample) ? `no sample log at ${sample}` : false;

const day = (iso) => Math.floor(Date.parse(iso) / 1000);
/** The computer's logbook, oldest first. */
const DIVES = [
  { start: day('2026-06-01T09:00:00Z'), minutes: 42, maxDepthM: 18 },
  { start: day('2026-06-01T14:00:00Z'), minutes: 35, maxDepthM: 12 },
  { start: day('2026-06-02T10:30:00Z'), minutes: 50, maxDepthM: 24 },
];
const COMPUTER = { vendor: 'McLean', product: 'Extreme', name: 'McLean Extreme' };

let dir;
let bridge;
let plugin;
let devices;
let wc;
const progress = [];
const found = [];
let scanStopped = 0;

/** The window's preload side of 'bc:core-event' and 'bc:bluetooth'. */
const coreListeners = new Map();
const bluetoothListeners = new Set();

before(async () => {
  if (skip) return;
  dir = mkdtempSync(path.join(tmpdir(), 'bc-ble-'));
  const userData = path.join(dir, 'userData');
  const resources = path.join(dir, 'resources');
  mkdirSync(path.join(resources, 'xslt'), { recursive: true });
  const handlers = new Map();
  const ipcMain = { handle: (channel, fn) => handlers.set(channel, fn), on: (channel, fn) => handlers.set(`on:${channel}`, fn) };
  const { setupBridge } = require('../../desktop/bridge.cjs');
  const { setupBluetooth } = require('../../desktop/bluetooth.cjs');
  bridge = setupBridge({
    ipcMain,
    app: { getPath: (name) => (name === 'userData' ? userData : path.join(dir, 'tmp')), getVersion: () => '9.9.9', isPackaged: false, on: () => {}, quit: () => {} },
    safeStorage: { isEncryptionAvailable: () => false },
    hostPath,
    resourcesDir: resources,
    broadcast: (channel, name, data) => {
      if (channel === 'bc:core-event') for (const cb of coreListeners.get(name) ?? []) cb(data);
    },
  });
  setupBluetooth({ ipcMain, log: () => {} });

  // The window: its webContents for the main process, its preload for the page.
  wc = new EventEmitter();
  wc.id = 1;
  wc.isDestroyed = () => false;
  wc.send = (channel, kind, data) => {
    if (channel === 'bc:bluetooth') for (const cb of bluetoothListeners) cb(kind, data);
  };
  wc.executeJavaScript = async (code, gesture) => {
    assert.equal(gesture, true, 'requestDevice() needs a user gesture');
    const gen = Number(/\((\d+)\)/.exec(code)?.[1] ?? 0);
    globalThis.__benthicBluetoothRequest?.(gen);
  };
  const event = { sender: wc };
  const invoke = async (channel, ...args) => {
    const answer = await handlers.get(channel)(event, ...args);
    if (!answer.ok) throw new Error(answer.error);
    return answer.value;
  };
  globalThis.benthicDesktop = {
    platform: process.platform,
    paths: { userData, temp: path.join(dir, 'tmp', 'benthic'), resourcesDir: resources, xsltDir: path.join(resources, 'xslt'), caFile: '' },
    logbook: undefined,
    core: (method, args) => invoke('bc:core', method, args),
    onCoreEvent(name, cb) {
      if (!coreListeners.has(name)) coreListeners.set(name, new Set());
      coreListeners.get(name).add(cb);
      return () => coreListeners.get(name).delete(cb);
    },
    bluetooth: {
      scan: (options) => invoke('bc:bluetooth', 'scan', options),
      stop: () => invoke('bc:bluetooth', 'stop'),
      select: (options) => invoke('bc:bluetooth', 'select', options),
      ended: (gen) => invoke('bc:bluetooth', 'ended', { gen }),
      send: (message) => handlers.get('on:bc:bt')(event, message),
      onEvent(cb) {
        bluetoothListeners.add(cb);
        return () => bluetoothListeners.delete(cb);
      },
    },
  };
  devices = [];
  Object.defineProperty(globalThis.navigator, 'bluetooth', {
    configurable: true,
    value: fakeWebBluetooth({ devices, onChooser: (list, callback) => wc.emit('select-bluetooth-device', { preventDefault() {} }, list, callback) }),
  });
  const { BenthicCoreDesktop } = await import('../../plugins/benthic-core/desktop.js');
  plugin = new BenthicCoreDesktop();
  await plugin.addListener('downloadProgress', (p) => progress.push(JSON.parse(p.json)));
  await plugin.addListener('bluetoothDevice', (d) => found.push(d));
  await plugin.addListener('bluetoothScanStopped', () => scanStopped++);

  // The logbook the dives go to: the sample, as the logbook of this computer.
  const repo = path.join(userData, 'carnet');
  // A file the core reads must be in the bundled resources (the bridge's path policy).
  copyFileSync(sample, path.join(resources, 'SampleDivesV2.ssrf'));
  await bridge.call('importFile', { source: path.join(resources, 'SampleDivesV2.ssrf'), repo: `${repo}[main]` });
  await bridge.call('listDives', { repo: `${repo}[main]` });
});

after(async () => {
  if (skip) return;
  await bridge?.stop();
  rmSync(dir, { recursive: true, force: true });
});

const errorOf = (promise) => promise.then(() => assert.fail('it must reject'), (e) => e);
const download = async (options = {}) => JSON.parse((await plugin.downloadDives({ ...COMPUTER, address: 'LE:D8:80:39:12:34:56', ...options })).json);

test('the scan reports the McLean Extreme with its model, then stops', { skip }, async () => {
  devices.splice(0, devices.length, new FakeMcLean({ dives: DIVES }), new FakeMcLean({ dives: [], name: 'Some speaker', address: '11:22:33:44:55:66' }));
  assert.deepEqual(await plugin.bluetoothStatus(), { bluetooth: 'on', permission: 'granted' });
  await plugin.startBluetoothScan({ durationMs: 400 });
  await new Promise((resolve) => setTimeout(resolve, 600));
  const mclean = found.find((d) => d.mac === 'D8:80:39:12:34:56');
  assert.ok(mclean, JSON.stringify(found));
  assert.deepEqual({ ...mclean, computer: JSON.parse(mclean.computer) }, {
    mac: 'D8:80:39:12:34:56', name: 'McLean Extreme', le: true, classic: false, bonded: false, rssi: 0, computer: { vendor: 'McLean', product: 'Extreme' },
  });
  const other = found.find((d) => d.mac === '11:22:33:44:55:66');
  assert.equal(JSON.parse(other.computer), null, 'a name that is not a dive computer');
  assert.equal(found.filter((d) => d.mac === 'D8:80:39:12:34:56').length, 1, 'reported once');
  assert.equal(scanStopped, 1);
  // Web Bluetooth reaches only the services it is told: the McLean's is one of them.
  assert.ok(navigator.bluetooth.requests[0].optionalServices.includes('49535343-fe7d-4ae5-8fa9-9fafd205e455'));
});

test('a download reads every dive through libdivecomputer and adds them to the logbook', { skip }, async () => {
  const mclean = devices[0];
  progress.length = 0;
  const result = await download();
  assert.equal(result.downloaded, 3, JSON.stringify(result));
  assert.equal(mclean.sentDives, 3);
  // The port of qt-ble.cpp chose the TX characteristic for notifications and RX for writes; never the one to avoid.
  assert.ok(mclean.log.includes(`notify ${TX}`), mclean.log.join('\n'));
  assert.ok(mclean.log.some((l) => l.startsWith(`write ${RX}`)));
  assert.ok(!mclean.log.some((l) => l.includes(AVOID)));
  assert.equal(mclean.gatt.connected, false, 'the connection is released at the end');
  // Progress as on Android: connecting, connected, then the dives with their profile.
  assert.equal(progress[0].state, 'connecting');
  assert.ok(progress.some((p) => p.state === 'connected'));
  const dives = progress.flatMap((p) => p.newDives);
  assert.deepEqual(dives.map((d) => d.date).sort(), ['2026-06-01T09:00:00', '2026-06-01T14:00:00', '2026-06-02T10:30:00']);
  const deepest = dives.find((d) => d.date === '2026-06-02T10:30:00');
  assert.ok(Math.abs(deepest.maxDepthMm - 24000) < 300, String(deepest.maxDepthMm));
  assert.equal(deepest.durationSeconds, 50 * 60);
  // In the logbook, and the computer is remembered with its address.
  const listed = JSON.parse(await plugin.core('listLoadedDives'));
  const text = JSON.stringify(listed);
  assert.ok(text.includes('2026-06-02'), 'the new dives are in the logbook');
  const prefs = JSON.parse(await plugin.core('getPrefs'));
  assert.ok(JSON.stringify(prefs.diveComputers).includes('LE:D8:80:39:12:34:56'), JSON.stringify(prefs.diveComputers));
  // libdivecomputer's log is in userData, where the bridge put it.
  assert.match(readFileSync(path.join(benthicDesktop.paths.userData, 'libdivecomputer.log'), 'utf8'), /Open: transport=32/, 'opened over BLE (libdivecomputer: transport 32)');
});

test('only new dives: the download stops at the first dive already known', { skip }, async () => {
  const mclean = devices[0];
  mclean.sentDives = 0;
  const result = await download();
  assert.equal(result.downloaded, 0);
  assert.equal(mclean.sentDives, 1, 'the newest dive is known: nothing more is read');
});

test('« Tout retélécharger »: every dive is read again, nothing is added twice', { skip }, async () => {
  const mclean = devices[0];
  mclean.sentDives = 0;
  const before = JSON.parse(await plugin.core('listLoadedDives')).length;
  const result = await download({ forceDownload: true });
  assert.equal(mclean.sentDives, 3);
  assert.equal(JSON.parse(await plugin.core('listLoadedDives')).length, before, JSON.stringify(result));
});

test('the connection lost after a dive: FAILED, and that dive can be kept', { skip }, async () => {
  const later = [
    { start: day('2026-07-10T09:00:00Z'), minutes: 30, maxDepthM: 10 },
    { start: day('2026-07-11T09:00:00Z'), minutes: 31, maxDepthM: 11 },
  ];
  devices.splice(0, devices.length, new FakeMcLean({ dives: [...DIVES, ...later], dropAfterDives: 1, address: 'D8:80:39:00:00:01' }));
  const e = await errorOf(download({ address: 'LE:D8:80:39:00:00:01' }));
  assert.match(e.message, /^FAILED/, e.message);
  assert.equal(JSON.parse((await plugin.downloadPartial({ action: 'count' })).json).dives, 1);
  await plugin.downloadPartial({ action: 'discard' });
});

test('cancel during a download: CANCELLED at once', { skip }, async () => {
  devices.splice(0, devices.length, new FakeMcLean({ dives: DIVES, delayMs: 4000, address: 'D8:80:39:00:00:02' }));
  progress.length = 0;
  const running = errorOf(download({ forceDownload: true, address: 'LE:D8:80:39:00:00:02' }));
  for (let i = 0; i < 100 && !progress.some((p) => p.state === 'connected'); i++) await new Promise((resolve) => setTimeout(resolve, 50));
  const asked = Date.now();
  await plugin.cancelDownload();
  const e = await running;
  assert.equal(e.message, 'CANCELLED');
  assert.ok(Date.now() - asked < 3000, `stopped after ${Date.now() - asked} ms`);
  assert.equal(devices[0].gatt.connected, false);
});

test('a computer that is not around: NOT_FOUND', { skip, timeout: 40000 }, async () => {
  const e = await errorOf(download({ address: 'LE:D8:80:39:00:00:09' }));
  assert.match(e.message, /^NOT_FOUND/, e.message);
});
