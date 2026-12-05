// SPDX-License-Identifier: GPL-2.0
// The device choice of Web Bluetooth in the main process (desktop/bluetooth.cjs), with a fake webContents playing
// Electron's select-bluetooth-device: the scan's reports, its end, the device handed to the download, the timeouts.
// Run: node --test tests/desktop/bluetooth.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const require = createRequire(import.meta.url);
const { createBluetooth, REQUEST_HOOK } = require('../../desktop/bluetooth.cjs');

/** A window: what the main process sends it, the requests it starts, and a way to play Chromium's chooser. */
function window(id = 1) {
  const wc = new EventEmitter();
  wc.id = id;
  wc.isDestroyed = () => false;
  wc.sent = [];
  wc.requests = [];
  wc.chosen = [];
  wc.send = (channel, kind, data) => wc.sent.push([channel, kind, data]);
  wc.executeJavaScript = async (code, gesture) => {
    wc.requests.push({ code, gesture });
  };
  /** Chromium found these devices: the event, with a callback that records the choice. */
  wc.found = (list) => wc.emit('select-bluetooth-device', { preventDefault() {} }, list, (id) => wc.chosen.push(id));
  return wc;
}
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test('a scan starts the window\'s request with a gesture, reports each device once, then ends the request', async () => {
  const bt = createBluetooth({ log: () => {} });
  const wc = window();
  const event = { sender: wc };
  assert.equal(await bt.call(event, 'scan', { durationMs: 50 }), true);
  await tick();
  assert.equal(wc.requests.length, 1);
  assert.equal(wc.requests[0].gesture, true);
  assert.match(wc.requests[0].code, new RegExp(`${REQUEST_HOOK}\\(1\\)`));
  wc.found([{ deviceId: 'aa:bb:cc:dd:ee:01', deviceName: '' }]);
  wc.found([{ deviceId: 'aa:bb:cc:dd:ee:01', deviceName: 'Perdix 2' }, { deviceId: 'AA:BB:CC:DD:EE:02', deviceName: 'Speaker' }]);
  wc.found([{ deviceId: 'aa:bb:cc:dd:ee:01', deviceName: 'Perdix 2' }, { deviceId: 'AA:BB:CC:DD:EE:02', deviceName: 'Speaker' }]);
  assert.deepEqual(wc.sent.map(([, kind, data]) => [kind, data]), [
    ['device', { mac: 'AA:BB:CC:DD:EE:01', name: '' }],
    ['device', { mac: 'AA:BB:CC:DD:EE:01', name: 'Perdix 2' }],
    ['device', { mac: 'AA:BB:CC:DD:EE:02', name: 'Speaker' }],
  ]);
  await tick(80);
  assert.deepEqual(wc.chosen, [''], 'the request ends without a device');
  assert.deepEqual(wc.sent.at(-1), ['bc:bluetooth', 'stopped', {}]);
});

test('the download\'s device: handed to the scan\'s request when it saw it, or as soon as it shows up', async () => {
  const bt = createBluetooth({ log: () => {} });
  const wc = window();
  const event = { sender: wc };
  await bt.call(event, 'scan', { durationMs: 10000 });
  wc.found([{ deviceId: 'AA:BB:CC:DD:EE:01', deviceName: 'Perdix 2' }]);
  assert.equal(await bt.call(event, 'select', { address: 'LE:aa:bb:cc:dd:ee:01', timeoutMs: 1000 }), true);
  assert.deepEqual(wc.chosen, ['AA:BB:CC:DD:EE:01']);
  assert.deepEqual(wc.sent.at(-1), ['bc:bluetooth', 'stopped', {}], 'the scan stops, as on Android');

  // No scan: a new request, and the device is chosen when Chromium finds it.
  const waiting = bt.call(event, 'select', { address: 'AA:BB:CC:DD:EE:03', timeoutMs: 1000 });
  await tick();
  assert.equal(wc.requests.length, 2, 'a second request');
  wc.found([{ deviceId: 'AA:BB:CC:DD:EE:09', deviceName: 'Other' }]);
  await tick();
  assert.equal(wc.chosen.length, 1);
  wc.found([{ deviceId: 'AA:BB:CC:DD:EE:09', deviceName: 'Other' }, { deviceId: 'AA:BB:CC:DD:EE:03', deviceName: 'Teric' }]);
  assert.equal(await waiting, true);
  assert.deepEqual(wc.chosen, ['AA:BB:CC:DD:EE:01', 'AA:BB:CC:DD:EE:03']);
});

test('a device that does not show up: false after the timeout, and the request ends', async () => {
  const bt = createBluetooth({ log: () => {} });
  const wc = window();
  const event = { sender: wc };
  const waiting = bt.call(event, 'select', { address: 'AA:BB:CC:DD:EE:03', timeoutMs: 40 });
  await tick();
  wc.found([{ deviceId: 'AA:BB:CC:DD:EE:09', deviceName: 'Other' }]);
  assert.equal(await waiting, false);
  assert.deepEqual(wc.chosen, ['']);
});

test('the window\'s request ended by itself (Bluetooth off): waiters fail at once; an older request\'s end is ignored', async () => {
  const bt = createBluetooth({ log: () => {} });
  const wc = window();
  const event = { sender: wc };
  await bt.call(event, 'scan', { durationMs: 10000 });
  await bt.call(event, 'stop');
  assert.deepEqual(wc.sent.at(-1), ['bc:bluetooth', 'stopped', {}]);
  await bt.call(event, 'scan', { durationMs: 10000 });
  await tick();
  const stops = () => wc.sent.filter(([, kind]) => kind === 'stopped').length;
  assert.equal(stops(), 1);
  // The end of request 1 arrives late: request 2 goes on.
  await bt.call(event, 'ended', { gen: 1 });
  assert.equal(stops(), 1);
  const waiting = bt.call(event, 'select', { address: 'AA:BB:CC:DD:EE:03', timeoutMs: 10000 });
  await bt.call(event, 'ended', { gen: 2 });
  assert.equal(await waiting, false);
  assert.equal(stops(), 2);
});

test('pairing that only asks for a confirmation is accepted; a PIN is refused', async () => {
  const bt = createBluetooth({ log: () => {} });
  const wc = window();
  let handler;
  wc.session = { setBluetoothPairingHandler: (fn) => (handler = fn) };
  bt.attach(wc);
  const answers = [];
  handler({ pairingKind: 'confirm' }, (a) => answers.push(a));
  handler({ pairingKind: 'providePin' }, (a) => answers.push(a));
  assert.deepEqual(answers, [{ confirmed: true }, { confirmed: false }]);
});

test('unknown operations are refused', async () => {
  const bt = createBluetooth({ log: () => {} });
  await assert.rejects(bt.call({ sender: window() }, 'nonsense'), /Unknown Bluetooth operation/);
});

test('the name Chromium makes up for a device without one is no name', async () => {
  const { deviceName } = require('../../desktop/bluetooth.cjs');
  assert.equal(deviceName('Appareil inconnu ou non compatible (7E:BE:BE:B0:82:4F)', '7E:BE:BE:B0:82:4F'), '');
  assert.equal(deviceName('Unknown or Unsupported Device (7e:be:be:b0:82:4f)', '7E:BE:BE:B0:82:4F'), '');
  assert.equal(deviceName('Bureau (A0A851)', 'C7:41:64:A0:A8:51'), 'Bureau (A0A851)');
  assert.equal(deviceName(' Perdix 2 ', 'AA:BB:CC:DD:EE:01'), 'Perdix 2');
  const bt = createBluetooth({ log: () => {} });
  const wc = window();
  await bt.call({ sender: wc }, 'scan', { durationMs: 10000 });
  wc.found([{ deviceId: '7E:BE:BE:B0:82:4F', deviceName: 'Appareil inconnu ou non compatible (7E:BE:BE:B0:82:4F)' }]);
  wc.found([{ deviceId: '7E:BE:BE:B0:82:4F', deviceName: 'Teric' }]);
  assert.deepEqual(wc.sent.map(([, kind, data]) => [kind, data]), [
    ['device', { mac: '7E:BE:BE:B0:82:4F', name: '' }],
    ['device', { mac: '7E:BE:BE:B0:82:4F', name: 'Teric' }],
  ]);
  await bt.call({ sender: wc }, 'stop');
});
