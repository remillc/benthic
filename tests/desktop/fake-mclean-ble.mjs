// SPDX-License-Identifier: GPL-2.0
// A simulated McLean Extreme dive computer behind a simulated Web Bluetooth (navigator.bluetooth), for the desktop
// download's tests: no radio, no dive computer. The device speaks libdivecomputer's McLean Extreme protocol
// (third_party/subsurface/libdivecomputer/src/mclean_extreme.c) on the Microchip "transparent UART" service
// Subsurface's qt-ble.cpp names for it: commands written to the RX characteristic, answers sent as notifications of
// the TX characteristic, cut into packets of at most `mtu` bytes. Its logbook is built from a list of dives in the
// format mclean_extreme_parser.c reads, so a download through the real core gives known dives back.
//
// The Web Bluetooth side follows Electron's: requestDevice() stays pending while `onChooser` is told the devices
// around (as the main process's select-bluetooth-device), and resolves or rejects when the callback is called.

export const SERVICE = '49535343-fe7d-4ae5-8fa9-9fafd205e455';
export const TX = '49535343-1e4d-4bd9-ba61-23c647249616';
export const RX = '49535343-8841-43f4-a8d4-ecbe34729bb3';
/** A characteristic of the same service Subsurface must not use (qt-ble.cpp, skip_characteristics). */
export const AVOID = '49535343-6daa-4d02-abf6-19569aca69fe';
const CCCD = '00002902-0000-1000-8000-00805f9b34fb';
const GENERIC_ACCESS = '00001800-0000-1000-8000-00805f9b34fb';
const DEVICE_NAME = '00002a00-0000-1000-8000-00805f9b34fb';

const STX = 0x7e;
const CMD = { SERIAL: 0x91, COMPUTER: 0xa0, DIVE: 0xa3, CLOSE: 0xaa, SET_TIME: 0xac, FIRMWARE: 0xad };
const SZ_CFG = 0x2d;
const SZ_COMPUTER = SZ_CFG + 0x6a;
const SZ_HEADER = SZ_CFG + 0x31;
const EPOCH = 946684800; // 2000-01-01 00:00:00 UTC

/** The CRC of mclean_extreme.c (CCITT, initial value given). @param {Uint8Array} data @param {number} init */
export function crc(data, init = 0) {
  let c = init;
  for (const b of data) {
    // One shift per byte, as mclean_extreme.c does it.
    c ^= b << 8;
    c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c;
}

/** One packet as the computer sends it: STX, type 0, length, command, payload, CRC (big-endian), 0, 0. */
export function packet(cmd, payload) {
  const out = new Uint8Array(payload.length + 11);
  out[0] = STX;
  out[1] = 0;
  new DataView(out.buffer).setUint32(2, payload.length, true);
  out[6] = cmd;
  out.set(payload, 7);
  const c = crc(out.subarray(1, 7 + payload.length));
  out[7 + payload.length] = c >> 8;
  out[8 + payload.length] = c & 0xff;
  return out;
}

/**
 * A dive in the McLean Extreme format: `start` (Unix seconds, UTC), `minutes`, `maxDepthM`, `temperature` (°C).
 * Samples every 10 s: down at 10 m/min, the bottom, then up at 10 m/min.
 * @param {{start: number, minutes: number, maxDepthM: number, temperature?: number}} dive
 */
export function diveBytes({ start, minutes, maxDepthM, temperature = 18 }) {
  const n = Math.round((minutes * 60) / 10);
  const depths = [];
  for (let i = 1; i <= n; i++) {
    const t = i * 10;
    const down = (t / 60) * 10;
    const up = ((n * 10 - t) / 60) * 10;
    depths.push(Math.max(0, Math.min(maxDepthM, down, up)));
  }
  const data = new Uint8Array(SZ_HEADER + n * 4);
  const view = new DataView(data.buffer);
  data[0] = 0; // format
  data[1] = 21; // gas mix 0: 21 % oxygen, 0 % helium
  view.setUint16(0x1e, 1013, true); // atmospheric pressure, mbar
  data[0x23] = 2; // density index: 1030 (salt water)
  data[0x2c] = 0; // recreational, open circuit
  const atm = 1013;
  const mbar = (m) => Math.round(atm + (m * 1030 * 9.80665) / 100);
  view.setUint32(SZ_CFG + 0x00, start - EPOCH, true);
  view.setUint32(SZ_CFG + 0x0c, start - EPOCH + n * 10, true);
  data[SZ_CFG + 0x10] = temperature - 1;
  data[SZ_CFG + 0x11] = temperature + 1;
  view.setUint16(SZ_CFG + 0x16, mbar(Math.max(...depths)), true);
  view.setUint16(SZ_CFG + 0x18, mbar(depths.reduce((a, b) => a + b, 0) / n), true);
  view.setUint16(0x5c, n, true);
  depths.forEach((d, i) => {
    view.setUint16(SZ_HEADER + i * 4, Math.round(d * 10), true);
    data[SZ_HEADER + i * 4 + 2] = temperature;
    data[SZ_HEADER + i * 4 + 3] = 0; // gas mix 0, open circuit
  });
  return data;
}

class Target {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatch(type, event) {
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn({ ...event, target: this, type });
  }
}

class Characteristic extends Target {
  constructor(device, uuid, properties, descriptors = []) {
    super();
    this.device = device;
    this.uuid = uuid;
    this.properties = properties;
    this.descriptorUuids = descriptors;
    this.value = null;
    this.notifying = false;
  }
  async getDescriptors() {
    if (!this.descriptorUuids.length) throw Object.assign(new Error('No descriptors'), { name: 'NotFoundError' });
    return this.descriptorUuids.map((uuid) => ({ uuid, writeValue: async () => {} }));
  }
  async getDescriptor(uuid) {
    if (uuid === CCCD) throw Object.assign(new Error('blocklisted'), { name: 'SecurityError' });
    if (!this.descriptorUuids.includes(uuid)) throw Object.assign(new Error('No descriptor'), { name: 'NotFoundError' });
    return { uuid, writeValue: async () => {} };
  }
  async startNotifications() {
    this.device.check();
    this.notifying = true;
    this.device.log.push(`notify ${this.uuid}`);
    return this;
  }
  async stopNotifications() {
    this.notifying = false;
    return this;
  }
  async readValue() {
    this.device.check();
    const bytes = this.uuid === DEVICE_NAME ? new TextEncoder().encode(this.device.name) : new Uint8Array(0);
    return new DataView(bytes.buffer);
  }
  async write(data, mode) {
    this.device.check();
    if (mode === 'response' && !this.properties.write) throw new Error('write not permitted');
    if (mode === 'command' && !this.properties.writeWithoutResponse) throw new Error('write without response not permitted');
    this.device.log.push(`write ${this.uuid} ${mode}`);
    if (this.uuid === RX) this.device.received(Uint8Array.from(data));
  }
  writeValueWithResponse(data) {
    return this.write(data, 'response');
  }
  writeValueWithoutResponse(data) {
    return this.write(data, 'command');
  }
  /** @param {Uint8Array} bytes */
  notify(bytes) {
    if (!this.notifying) return;
    this.value = new DataView(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    this.dispatch('characteristicvaluechanged', {});
  }
}

class Service {
  constructor(uuid, characteristics) {
    this.uuid = uuid;
    this.characteristics = characteristics;
  }
  async getCharacteristics() {
    return this.characteristics;
  }
  async getCharacteristic(uuid) {
    const c = this.characteristics.find((x) => x.uuid === uuid);
    if (!c) throw Object.assign(new Error(`No characteristic ${uuid}`), { name: 'NotFoundError' });
    return c;
  }
}

/**
 * The simulated McLean Extreme.
 * @param {object} options
 * @param {{start: number, minutes: number, maxDepthM: number, temperature?: number}[]} options.dives oldest first
 * @param {string} [options.name] its Bluetooth name
 * @param {string} [options.address] its MAC address, as Electron's deviceId
 * @param {number} [options.mtu] the largest notification
 * @param {number} [options.dropAfterDives] disconnects when asked for the dive after this many dives were sent
 * @param {number} [options.delayMs] a pause before each answer (to cancel during a download)
 */
export class FakeMcLean extends Target {
  constructor({ dives, name = 'McLean Extreme', address = 'D8:80:39:12:34:56', mtu = 20, dropAfterDives = -1, delayMs = 0 }) {
    super();
    this.dives = dives.map(diveBytes);
    this.name = name;
    this.address = address;
    this.id = `web-${address.replace(/:/g, '')}`;
    this.mtu = mtu;
    this.dropAfterDives = dropAfterDives;
    this.delayMs = delayMs;
    this.sentDives = 0;
    this.connects = 0;
    this.closed = 0;
    /** What the core did, for the checks: "notify <uuid>", "write <uuid> <mode>", "command <hex>". */
    this.log = [];
    this.inbox = [];
    this.tx = new Characteristic(this, TX, { notify: true }, [CCCD]);
    this.rx = new Characteristic(this, RX, { write: true, writeWithoutResponse: true });
    this.avoid = new Characteristic(this, AVOID, { read: true, write: true, notify: true }, [CCCD]);
    this.services = [
      new Service(GENERIC_ACCESS, [new Characteristic(this, DEVICE_NAME, { read: true })]),
      new Service(SERVICE, [this.avoid, this.tx, this.rx]),
    ];
    const device = this;
    this.gatt = {
      connected: false,
      device,
      async connect() {
        device.connects++;
        this.connected = true;
        return this;
      },
      disconnect() {
        if (!this.connected) return;
        this.connected = false;
        device.closed++;
        device.dispatch('gattserverdisconnected', {});
      },
      async getPrimaryServices() {
        device.check();
        return device.services;
      },
      async getPrimaryService(uuid) {
        device.check();
        const s = device.services.find((x) => x.uuid === uuid);
        if (!s) throw Object.assign(new Error(`No service ${uuid}`), { name: 'NotFoundError' });
        return s;
      },
    };
  }

  check() {
    if (!this.gatt.connected) throw Object.assign(new Error('GATT Server is disconnected.'), { name: 'NetworkError' });
  }

  /** The link drops (out of range, battery). */
  drop() {
    this.gatt.disconnect();
  }

  /** Bytes written by the core: whole commands are answered. @param {Uint8Array} bytes */
  received(bytes) {
    this.inbox.push(...bytes);
    for (;;) {
      const start = this.inbox.indexOf(STX);
      if (start < 0) {
        this.inbox = [];
        return;
      }
      if (start) this.inbox.splice(0, start);
      if (this.inbox.length < 7) return;
      const length = new DataView(Uint8Array.from(this.inbox.slice(2, 6)).buffer).getUint32(0, true);
      if (this.inbox.length < length + 11) return;
      const frame = Uint8Array.from(this.inbox.splice(0, length + 11));
      const c = crc(frame.subarray(1, 7 + length));
      if (frame[7 + length] !== c >> 8 || frame[8 + length] !== (c & 0xff)) throw new Error('bad CRC from the core');
      this.command(frame[6], frame.subarray(7, 7 + length));
    }
  }

  /** @param {number} cmd @param {Uint8Array} data */
  command(cmd, data) {
    this.log.push(`command ${cmd.toString(16)}`);
    const answers = [];
    switch (cmd) {
      case CMD.FIRMWARE:
        answers.push(packet(cmd, Uint8Array.of(1, 2, 0, 0)));
        break;
      case CMD.SERIAL:
        answers.push(packet(cmd, new TextEncoder().encode('MX0042')));
        break;
      case CMD.COMPUTER: {
        const computer = new Uint8Array(SZ_COMPUTER);
        new DataView(computer.buffer).setUint16(0x19, this.dives.length, true);
        answers.push(packet(cmd, computer));
        break;
      }
      case CMD.DIVE: {
        const idx = data[0] | (data[1] << 8);
        if (this.dropAfterDives >= 0 && this.sentDives >= this.dropAfterDives) {
          setTimeout(() => this.drop(), 10);
          return;
        }
        const dive = this.dives[idx];
        if (!dive) return;
        this.sentDives++;
        answers.push(packet(cmd, dive.subarray(0, SZ_HEADER)));
        // The samples in packets of at most 512 bytes, as the computer sends them.
        for (let at = SZ_HEADER; at < dive.length; at += 512) answers.push(packet(cmd, dive.subarray(at, Math.min(at + 512, dive.length))));
        break;
      }
      case CMD.CLOSE:
      case CMD.SET_TIME:
        return;
      default:
        return;
    }
    setTimeout(() => {
      if (!this.gatt.connected) return;
      for (const p of answers) for (let at = 0; at < p.length; at += this.mtu) this.tx.notify(p.slice(at, at + this.mtu));
    }, this.delayMs);
  }
}

/**
 * A Web Bluetooth (navigator.bluetooth) whose requestDevice() is answered by `onChooser(devices, callback)`, as
 * Electron's select-bluetooth-device: devices [{deviceId, deviceName}], callback(deviceId) or callback('').
 * @param {object} options
 * @param {FakeMcLean[]} options.devices the devices around
 * @param {(devices: {deviceId: string, deviceName: string}[], callback: (id: string) => void) => void} options.onChooser
 * @param {boolean} [options.available]
 */
export function fakeWebBluetooth({ devices, onChooser, available = true }) {
  const requests = [];
  return {
    requests,
    async getAvailability() {
      return available;
    },
    requestDevice(options) {
      requests.push(options);
      return new Promise((resolve, reject) => {
        let done = false;
        const callback = (id) => {
          if (done) throw new Error('the chooser callback was called twice');
          done = true;
          const device = devices.find((d) => d.address === id);
          if (device) resolve(device);
          else reject(Object.assign(new Error('User cancelled the requestDevice() chooser.'), { name: 'NotFoundError' }));
        };
        // Devices are "found" one after the other, as a scan reports them.
        devices.forEach((_, i) => setTimeout(() => {
          if (!done) onChooser(devices.slice(0, i + 1).map((d) => ({ deviceId: d.address, deviceName: d.name })), callback);
        }, 5 * (i + 1)));
      });
    },
  };
}
