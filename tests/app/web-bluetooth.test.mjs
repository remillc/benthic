// SPDX-License-Identifier: GPL-2.0
// The window's side of the desktop Bluetooth download (plugins/benthic-core/web-bluetooth.js): the GATT operations the
// core's helper asks for, run on a simulated Web Bluetooth device (tests/desktop/fake-mclean-ble.mjs), and what goes
// back to the helper (btReply, btNotify). The whole chain with the real core: tests/desktop/ble-download.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebBluetoothLink, SERVICES, REQUEST_OPTIONS, CCCD, PROP, propertyBits, toHex, fromHex, macOf } from '../../plugins/benthic-core/web-bluetooth.js';
import { FakeMcLean, SERVICE, TX, RX, AVOID, packet } from '../desktop/fake-mclean-ble.mjs';

/** A link whose chooser hands `device` over at once, and records what is sent to the helper. */
function setup(device, { found = true } = {}) {
  const sent = [];
  const chooser = {
    selected: [],
    stops: 0,
    async select({ address, timeoutMs }) {
      this.selected.push({ address, timeoutMs });
      if (!found) return false;
      link.pending = Promise.resolve(device);
      return true;
    },
    async stop() {
      this.stops++;
    },
    async ended() {},
    send: (message) => sent.push(message),
  };
  const link = new WebBluetoothLink({ bluetooth: { requestDevice: async () => device }, chooser, log: () => {} });
  const replies = () => sent.filter((m) => m.method === 'btReply').map((m) => m.args);
  const notes = () => sent.filter((m) => m.method === 'btNotify').map((m) => m.args);
  return { link, chooser, sent, replies, notes };
}

test('hex, properties and addresses', () => {
  assert.equal(toHex(Uint8Array.of(0, 15, 255)), '000fff');
  assert.equal(toHex(new DataView(Uint8Array.of(1, 2, 3, 4).buffer, 1, 2)), '0203');
  assert.deepEqual([...fromHex('7E00aB')], [0x7e, 0, 0xab]);
  assert.throws(() => fromHex('abc'));
  assert.throws(() => fromHex('zz'));
  assert.equal(propertyBits({ read: true, notify: true, writeWithoutResponse: true }), PROP.READ | PROP.NOTIFY | PROP.WRITE_NO_RESPONSE);
  assert.equal(propertyBits({ write: true, indicate: true }), 0x08 | 0x20);
  assert.equal(macOf('LE:d8:80:39:12:34:56'), 'D8:80:39:12:34:56');
});

test('the request names the serial services of qt-ble.cpp and the McLean Extreme service', () => {
  assert.equal(REQUEST_OPTIONS.acceptAllDevices, true);
  for (const s of ['0000fefb-0000-1000-8000-00805f9b34fb', '2456e1b9-26e2-8f83-e744-f34f01e9d701', 'fe25c237-0ece-443c-b0aa-e02033e7029d', SERVICE]) {
    assert.ok(REQUEST_OPTIONS.optionalServices.includes(s), s);
  }
  assert.ok(SERVICES.every((s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)));
  assert.equal(new Set(SERVICES).size, SERVICES.length);
  // Chromium refuses the firmware upgrade services; the list never names them.
  assert.ok(!SERVICES.includes('00001530-1212-efde-1523-785feabcd123'));
});

test('connect asks the main process for the device, then discovery lists services as the Kotlin side does', async () => {
  const device = new FakeMcLean({ dives: [] });
  const { link, chooser, replies } = setup(device);
  await link.handle({ seq: 1, op: 'connect', address: 'd8:80:39:12:34:56', random: false, timeoutMs: 12000 });
  assert.deepEqual(chooser.selected, [{ address: 'D8:80:39:12:34:56', timeoutMs: 12000 }]);
  assert.equal(device.gatt.connected, true);
  await link.handle({ seq: 2, op: 'discover', timeoutMs: 12000 });
  const [connected, discovered] = replies();
  assert.deepEqual(connected, { seq: 1, ok: true });
  assert.equal(discovered.ok, true);
  assert.equal(
    discovered.services,
    [
      'S 00001800-0000-1000-8000-00805f9b34fb',
      'C 00002a00-0000-1000-8000-00805f9b34fb 2',
      `S ${SERVICE}`,
      `C ${AVOID} ${PROP.READ | PROP.WRITE | PROP.NOTIFY}`,
      `D ${CCCD}`,
      `C ${TX} ${PROP.NOTIFY}`,
      `D ${CCCD}`,
      `C ${RX} ${PROP.WRITE | PROP.WRITE_NO_RESPONSE}`,
      '',
    ].join('\n'),
  );
});

test('a characteristic that notifies gets a CCCD even when the system does not list it', async () => {
  const device = new FakeMcLean({ dives: [] });
  device.tx.descriptorUuids = [];
  const { link, replies } = setup(device);
  await link.handle({ seq: 1, op: 'connect', address: device.address, timeoutMs: 1000 });
  await link.handle({ seq: 2, op: 'discover', timeoutMs: 1000 });
  assert.match(replies()[1].services, new RegExp(`C ${TX} 16\nD ${CCCD}\n`));
});

test('the CCCD write turns notifications on through Web Bluetooth; notifications and writes flow', async () => {
  const device = new FakeMcLean({ dives: [] });
  const { link, replies, notes } = setup(device);
  await link.handle({ seq: 1, op: 'connect', address: device.address, timeoutMs: 1000 });
  await link.handle({ seq: 2, op: 'writeDescriptor', service: SERVICE, characteristic: TX, descriptor: CCCD, data: '0100', timeoutMs: 1000 });
  assert.ok(device.log.includes(`notify ${TX}`));
  // The firmware command, without response: the device answers with notifications of at most 20 bytes.
  const command = toHex(packet(0xad, new Uint8Array(0)));
  await link.handle({ seq: 3, op: 'write', service: SERVICE, characteristic: RX, data: command, withResponse: false, timeoutMs: 1000 });
  assert.ok(device.log.includes(`write ${RX} command`));
  await new Promise((resolve) => setTimeout(resolve, 20));
  const answer = notes().filter((n) => n.characteristic === TX).map((n) => n.data).join('');
  assert.equal(answer, toHex(packet(0xad, Uint8Array.of(1, 2, 0, 0))));
  await link.handle({ seq: 4, op: 'write', service: SERVICE, characteristic: RX, data: '00', withResponse: true, timeoutMs: 1000 });
  assert.ok(device.log.includes(`write ${RX} response`));
  assert.deepEqual(replies().map((r) => [r.seq, r.ok]), [[1, true], [2, true], [3, true], [4, true]]);
  // Turned off: no more notifications reach the helper.
  await link.handle({ seq: 5, op: 'writeDescriptor', service: SERVICE, characteristic: TX, descriptor: CCCD, data: '0000', timeoutMs: 1000 });
  const before = notes().length;
  device.tx.notifying = true;
  device.tx.notify(Uint8Array.of(1));
  assert.equal(notes().length, before);
});

test('read gives the value as hex; a failed operation answers ok false with the reason', async () => {
  const device = new FakeMcLean({ dives: [] });
  const { link, replies } = setup(device);
  await link.handle({ seq: 1, op: 'connect', address: device.address, timeoutMs: 1000 });
  await link.handle({ seq: 2, op: 'read', service: '00001800-0000-1000-8000-00805f9b34fb', characteristic: '00002a00-0000-1000-8000-00805f9b34fb', timeoutMs: 1000 });
  assert.equal(replies()[1].data, toHex(new TextEncoder().encode('McLean Extreme')));
  await link.handle({ seq: 3, op: 'write', service: SERVICE, characteristic: '00000000-0000-1000-8000-00805f9b34fb', data: '00', withResponse: true, timeoutMs: 1000 });
  assert.equal(replies()[2].ok, false);
  assert.match(replies()[2].error, /characteristic/i);
  await link.handle({ seq: 4, op: 'nonsense', timeoutMs: 1000 });
  assert.deepEqual(replies()[3], { seq: 4, ok: false, error: 'unknown operation nonsense' });
});

test('the device drops the link: the helper is told, and the next operation fails', async () => {
  const device = new FakeMcLean({ dives: [] });
  const { link, replies, notes } = setup(device);
  await link.handle({ seq: 1, op: 'connect', address: device.address, timeoutMs: 1000 });
  device.drop();
  assert.deepEqual(notes().at(-1), { disconnected: true });
  await link.handle({ seq: 2, op: 'discover', timeoutMs: 1000 });
  assert.equal(replies()[1].ok, false);
});

test('a device not seen: connect fails; one already chosen connects again without a new choice', async () => {
  const device = new FakeMcLean({ dives: [] });
  const missing = setup(device, { found: false });
  await missing.link.handle({ seq: 1, op: 'connect', address: device.address, timeoutMs: 1000 });
  assert.equal(missing.replies()[0].ok, false);
  assert.match(missing.replies()[0].error, /not found/);

  const { link, chooser, replies } = setup(device);
  await link.handle({ seq: 1, op: 'connect', address: device.address, timeoutMs: 1000 });
  await link.handle({ seq: 2, op: 'close', timeoutMs: 3000 });
  assert.equal(device.gatt.connected, false, 'close releases the connection');
  await link.handle({ seq: 3, op: 'connect', address: `LE:${device.address}`, timeoutMs: 1000 });
  assert.equal(chooser.selected.length, 1, 'no second choice');
  assert.equal(chooser.stops, 1, 'the scan, if any, ends (as Android stops it before connecting)');
  assert.deepEqual(replies().map((r) => r.ok), [true, true, true]);
  // A close after a cancellation (timeoutMs 0) waits for nothing: no answer.
  await link.handle({ seq: 4, op: 'close', timeoutMs: 0 });
  assert.equal(replies().length, 3);
  assert.equal(device.gatt.connected, false);
});

test('the operations run one at a time, in the order they came', async () => {
  const device = new FakeMcLean({ dives: [] });
  const { link, replies } = setup(device);
  link.handle({ seq: 1, op: 'connect', address: device.address, timeoutMs: 1000 });
  link.handle({ seq: 2, op: 'discover', timeoutMs: 1000 });
  await link.handle({ seq: 3, op: 'writeDescriptor', service: SERVICE, characteristic: TX, descriptor: CCCD, data: '0100', timeoutMs: 1000 });
  assert.deepEqual(replies().map((r) => [r.seq, r.ok]), [[1, true], [2, true], [3, true]]);
});
