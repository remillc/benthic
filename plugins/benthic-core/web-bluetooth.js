// SPDX-License-Identifier: GPL-2.0
// @ts-check
// Bluetooth Low Energy for the download on the desktop, through Chromium's Web Bluetooth: the window's side of
// the transport the core's helper drives (WindowBtTransport in desktop/host/host.cpp). It is the desktop twin
// of the Kotlin BluetoothTransport: it only runs the GATT operations it is asked for, one at a time, and hands
// every notification back. Which service and characteristics to use, the notifications to turn on and the
// credits of the Heinrichs Weikamp modules are decided in the core, by the port of Subsurface's qt-ble.cpp
// (core/compat/bluetooth_compat.cpp), as on Android and iOS.
//
// The path of a packet: core thread (libdivecomputer) -> btRequest event -> main process -> this file ->
// navigator.bluetooth; notifications: this file -> btNotify -> main process -> the helper's queue, which serves
// libdivecomputer's blocking reads with their timeouts.
//
// Devices are chosen by the main process (desktop/bluetooth.cjs, Electron's select-bluetooth-device): a
// requestDevice() runs while it lists the devices around (the scan), and it picks the one the download asks
// for by its address. A pairing that asks for a code is answered by the diver (the « Télécharger des plongées » dialog,
// through desktop.js); this file only remembers the answer, so that a connection that fails after it is told as the
// pairing's failure (a wrong code, or a cancelled pairing) rather than a device not found, and is not tried again.
// Web Bluetooth only reaches the services named in the request: SERVICES lists the
// serial services of qt-ble.cpp plus the McLean Extreme's.

/** Characteristic properties, as Bluetooth defines them (bt_transport.h, BLE_PROP_*). */
export const PROP = Object.freeze({
  BROADCAST: 0x01,
  READ: 0x02,
  WRITE_NO_RESPONSE: 0x04,
  WRITE: 0x08,
  NOTIFY: 0x10,
  INDICATE: 0x20,
  SIGNED_WRITE: 0x40,
  EXTENDED: 0x80,
});

/** The Client Characteristic Configuration descriptor. */
export const CCCD = '00002902-0000-1000-8000-00805f9b34fb';

/**
 * The GATT services Web Bluetooth may open (optionalServices): the known serial services of Subsurface's
 * qt-ble.cpp (serial_service_uuids, in core/compat/bluetooth_compat.cpp), then the McLean Extreme's
 * Microchip service, which qt-ble.cpp reaches as "the first non-standard service" (its comment names it).
 * A dive computer whose service is in none of them cannot be read on the desktop.
 */
export const SERVICES = Object.freeze([
  '0000fefb-0000-1000-8000-00805f9b34fb', // Heinrichs-Weikamp (Telit/Stollmann)
  '2456e1b9-26e2-8f83-e744-f34f01e9d701', // Heinrichs-Weikamp (U-Blox)
  '544e326b-5b72-c6b0-1c46-41c1bc448118', // Mares BlueLink Pro
  '98ae7120-e62e-11e3-badd-0002a5d5c51b', // Suunto (EON Steel/Core, G5)
  'cb3c4555-d670-4670-bc20-b61dbc851e9a', // Pelagic (i770R, i200C, Pro Plus X, Geo 4.0)
  'ca7b0001-f785-4c38-b599-c7c5fbadb034', // Pelagic (i330R, DSX)
  'fdcdeaaa-295d-470e-bf15-04217b7aa0a0', // ScubaPro (G2, G3)
  'fe25c237-0ece-443c-b0aa-e02033e7029d', // Shearwater (Perdix/Teric/Peregrine/Tern)
  '1aa44039-1667-4b29-87cc-dfecaaf31d97', // Shearwater (Perdix 3)
  '0000fcef-0000-1000-8000-00805f9b34fb', // Divesoft
  '6e400001-b5a3-f393-e0a9-e50e24dc10b8', // Cressi
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic Semi UART
  '00000001-8c3b-4f2c-a59e-8c08224f3253', // Halcyon Symbios
  '84968ffe-d26d-478a-b953-5010bcf58bca', // Seac
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // McLean Extreme (Microchip)
]);

/** The request the main process answers by choosing a device (desktop/bluetooth.cjs). */
export const REQUEST_OPTIONS = Object.freeze({ acceptAllDevices: true, optionalServices: [...SERVICES] });

/** The name of the hook the main process calls, with a user gesture, to start a requestDevice(). */
export const REQUEST_HOOK = '__benthicBluetoothRequest';

/** @param {ArrayBuffer|ArrayBufferView} value */
export function toHex(value) {
  const bytes = ArrayBuffer.isView(value) ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength) : new Uint8Array(value);
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

/** @param {string} hex */
export function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 || /[^0-9a-f]/i.test(hex)) throw new Error('bad hex');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  return out;
}

/**
 * The properties of a Web Bluetooth characteristic as Bluetooth's bits.
 * @param {any} p BluetoothCharacteristicProperties
 */
export function propertyBits(p) {
  let bits = 0;
  if (p?.broadcast) bits |= PROP.BROADCAST;
  if (p?.read) bits |= PROP.READ;
  if (p?.writeWithoutResponse) bits |= PROP.WRITE_NO_RESPONSE;
  if (p?.write) bits |= PROP.WRITE;
  if (p?.notify) bits |= PROP.NOTIFY;
  if (p?.indicate) bits |= PROP.INDICATE;
  if (p?.authenticatedSignedWrites) bits |= PROP.SIGNED_WRITE;
  if (p?.reliableWrite || p?.writableAuxiliaries) bits |= PROP.EXTENDED;
  return bits;
}

/** The address a device is known by: the MAC, in capitals, without "LE:". @param {string} address */
export const macOf = (address) => String(address ?? '').replace(/^(LE|BT):/i, '').toUpperCase();

/**
 * @template T
 * @param {Promise<T>} promise @param {number} ms @param {string} what
 * @returns {Promise<T>}
 */
function within(promise, ms, what) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer to ${what} within ${ms} ms`)), Math.max(ms, 1));
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * @typedef {object} Chooser the main process's side (window.benthicDesktop.bluetooth)
 * @property {(options: {address: string, timeoutMs: number}) => Promise<boolean>} select
 *   hands the device with this address to the pending requestDevice() (starting one first when none runs);
 *   false when it was not seen within the timeout
 * @property {() => Promise<void>} stop ends the pending requestDevice(), if any
 * @property {(gen: number) => Promise<void>} ended the requestDevice() number gen ended without a choice
 * @property {(options: {id: number, confirmed: boolean, pin?: string}) => Promise<boolean>} pair
 *   answers the pairing request id (Windows and Linux)
 * @property {(message: {method: 'btReply'|'btNotify', args: object}) => void} send to the core's helper
 */

export class WebBluetoothLink {
  /**
   * @param {object} options
   * @param {any} options.bluetooth navigator.bluetooth (or a fake one)
   * @param {Chooser} options.chooser
   * @param {(line: string) => void} [options.log]
   */
  constructor({ bluetooth, chooser, log = (line) => console.info(`[bluetooth] ${line}`) }) {
    this.bluetooth = bluetooth;
    this.chooser = chooser;
    this.log = log;
    /** The pending requestDevice(), started by the main process's gesture. @type {Promise<any>|null} */
    this.pending = null;
    /** Devices already chosen in this window, by address: Web Bluetooth connects to them again without a new choice. */
    this.devices = new Map();
    /** @type {any} */
    this.device = null;
    /** @type {any} */
    this.server = null;
    /** Characteristics with their notifications on, by "service/characteristic". */
    this.subscribed = new Map();
    /** A pairing waits for the diver: the timeouts of the operation running are suspended meanwhile. */
    this.pairingWaiting = false;
    /** When the diver last answered a pairing (Date.now()): the operation's timeout starts again from there. */
    this.pairingAnsweredAt = -Infinity;
    /** The diver's answer to a pairing, until an operation succeeds after it: 'given' (a code, or « Oui »), 'refused'. @type {'given'|'refused'|null} */
    this.pairingAnswer = null;
    /** Why the download failed, when an operation failed after a pairing: 'failed' (a wrong code) or 'cancelled'. @type {'failed'|'cancelled'|null} */
    this.pairingFailure = null;
    /** Called once when an operation fails after a pairing (desktop.js ends the download). @type {(failure: 'failed'|'cancelled') => void} */
    this.onPairingFailed = () => {};
    /** The requests run one after the other, as the core sends them. */
    this.queue = Promise.resolve();
    this.onDisconnected = () => {
      this.log('GATT disconnected');
      this.server = null;
      this.send('btNotify', { disconnected: true });
    };
    this.onValue = (/** @type {any} */ event) => {
      const c = event.target;
      const value = c.value;
      if (!value) return;
      this.send('btNotify', { characteristic: String(c.uuid).toLowerCase(), data: toHex(value) });
    };
  }

  /** @param {'btReply'|'btNotify'} method @param {object} args */
  send(method, args) {
    this.chooser.send({ method, args });
  }

  /**
   * Starts a requestDevice() (called by the main process with a user gesture): the main process sees the devices
   * around in select-bluetooth-device and picks one, or ends it.
   */
  request(gen = 0) {
    const pending = Promise.resolve()
      .then(() => this.bluetooth.requestDevice(REQUEST_OPTIONS))
      .catch((/** @type {any} */ e) => {
        // Ended without a device: the scan stopped, nothing was found, or Bluetooth is off.
        if (this.pending === pending) this.pending = null;
        this.log(`device request ${gen} ended: ${e?.name ?? ''} ${e?.message ?? e}`);
        this.chooser.ended(gen).catch(() => {});
        throw e;
      });
    pending.catch(() => {});
    this.pending = pending;
    return pending;
  }

  /** The system asks the diver for a pairing (a code to type or to confirm): the operation running waits for the answer. */
  pairingAsked() {
    this.pairingWaiting = true;
    this.send('btNotify', { pairing: true });
  }

  /** The diver answered the pairing. @param {boolean} confirmed */
  pairingAnswered(confirmed) {
    this.pairingWaiting = false;
    this.pairingAnsweredAt = Date.now();
    this.pairingAnswer = confirmed ? 'given' : 'refused';
    this.send('btNotify', { pairing: false });
  }

  /** A new download: no pairing answered yet. */
  resetPairing() {
    this.pairingWaiting = false;
    this.pairingAnsweredAt = -Infinity;
    this.pairingAnswer = null;
    this.pairingFailure = null;
  }

  /**
   * `promise` within `ms`, a pairing aside: while the diver is asked for a code the time does not run, and once they
   * answer the operation has its whole time again (the system pairs in the middle of a connection or a write).
   * @template T
   * @param {Promise<T>} promise @param {number} ms @param {string} what
   * @returns {Promise<T>}
   */
  within(promise, ms, what) {
    let timer;
    const timeout = new Promise((_, reject) => {
      const arm = (/** @type {number} */ delay) => {
        timer = setTimeout(() => {
          if (this.pairingWaiting) return arm(ms);
          const since = Date.now() - this.pairingAnsweredAt;
          if (since < ms) return arm(ms - since);
          reject(new Error(`no answer to ${what} within ${ms} ms`));
        }, Math.max(delay, 1));
      };
      arm(ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }

  /** Whether Web Bluetooth can be used (an adapter that is on). */
  async available() {
    if (!this.bluetooth?.requestDevice) return false;
    try {
      return typeof this.bluetooth.getAvailability === 'function' ? !!(await this.bluetooth.getAvailability()) : true;
    } catch {
      return false;
    }
  }

  /** A btRequest event from the core's helper. @param {any} request */
  handle(request) {
    this.queue = this.queue.then(() => this.run(request));
    return this.queue;
  }

  /** @param {any} r */
  async run(r) {
    const seq = r?.seq;
    const timeoutMs = Number.isFinite(r?.timeoutMs) && r.timeoutMs > 0 ? r.timeoutMs : 12000;
    try {
      const answer = (await this.op(r, timeoutMs)) ?? {};
      // An operation that succeeds after a code was given: the pairing worked.
      if (this.pairingAnswer === 'given' && !this.pairingWaiting) this.pairingAnswer = null;
      // A close sent after a cancellation (timeoutMs 0) waits for nothing.
      if (r?.op !== 'close' || r?.timeoutMs) this.send('btReply', { seq, ok: true, ...answer });
    } catch (e) {
      const error = /** @type {any} */ (e)?.message ?? String(e);
      this.log(`${r?.op} failed: ${error}`);
      this.pairingFailed();
      this.send('btReply', { seq, ok: false, error });
    }
  }

  /** An operation failed after a pairing was answered: the pairing's failure (a wrong code, or « Annuler »), told once. */
  pairingFailed() {
    if (!this.pairingAnswer || this.pairingFailure) return;
    this.pairingFailure = this.pairingAnswer === 'refused' ? 'cancelled' : 'failed';
    this.log(`the pairing failed (${this.pairingFailure})`);
    try {
      this.onPairingFailed(this.pairingFailure);
    } catch {
      // The download ends anyway.
    }
  }

  /** @param {any} r @param {number} timeoutMs */
  async op(r, timeoutMs) {
    switch (r?.op) {
      case 'connect':
        await this.connect(String(r.address ?? ''), timeoutMs);
        return {};
      case 'discover':
        return { services: await this.within(this.discover(), timeoutMs, 'discover') };
      case 'writeDescriptor':
        await this.within(this.writeDescriptor(r.service, r.characteristic, r.descriptor, fromHex(r.data ?? '')), timeoutMs, 'descriptor write');
        return {};
      case 'write': {
        const c = await this.characteristic(r.service, r.characteristic);
        const data = fromHex(r.data ?? '');
        const write = r.withResponse ? c.writeValueWithResponse?.bind(c) : c.writeValueWithoutResponse?.bind(c);
        await this.within((write ?? c.writeValue.bind(c))(data), timeoutMs, 'write');
        return {};
      }
      case 'read': {
        const c = await this.characteristic(r.service, r.characteristic);
        const value = await this.within(c.readValue(), timeoutMs, 'read');
        return { data: toHex(value) };
      }
      case 'close':
        this.close();
        return {};
      default:
        throw new Error(`unknown operation ${r?.op}`);
    }
  }

  /** The device of `address`, chosen by the main process, then its GATT connection. @param {string} address @param {number} timeoutMs */
  async connect(address, timeoutMs) {
    this.close();
    const mac = macOf(address);
    const end = Date.now() + timeoutMs;
    let device = this.devices.get(mac);
    if (device) {
      // Already chosen in this window: the scan, if one runs, is not needed (as Android stops it).
      await this.chooser.stop();
    } else {
      const chosen = await this.chooser.select({ address: mac, timeoutMs });
      if (!chosen || !this.pending) throw new Error(`device ${mac} not found`);
      device = await within(this.pending, Math.max(end - Date.now(), 1000), 'the device choice');
      this.pending = null;
      this.devices.set(mac, device);
    }
    this.device = device;
    device.addEventListener('gattserverdisconnected', this.onDisconnected);
    // As on Android (status 133) and in Subsurface on Linux: one more attempt after a failed first connection.
    for (let attempt = 1; ; attempt++) {
      try {
        this.log(`GATT connect to ${mac} (attempt ${attempt})`);
        this.server = await this.within(device.gatt.connect(), Math.max(end - Date.now(), 1000), 'connect');
        return;
      } catch (e) {
        // A pairing was answered: the failure is the pairing's (a wrong code, or « Annuler »), and another attempt would
        // ask the diver again.
        if (this.pairingAnswer) {
          this.close();
          throw e;
        }
        if (attempt >= 2 || Date.now() > end) {
          this.close();
          throw e;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }

  /** One line per item, as the Kotlin side writes them: "S <uuid>", "C <uuid> <properties>", "D <uuid>". */
  async discover() {
    if (!this.server) throw new Error('not connected');
    const lines = [];
    const services = await this.server.getPrimaryServices();
    for (const s of services) {
      lines.push(`S ${String(s.uuid).toLowerCase()}`);
      let characteristics = [];
      try {
        characteristics = await s.getCharacteristics();
      } catch {
        // A service without characteristics: Web Bluetooth rejects with NotFoundError.
      }
      for (const c of characteristics) {
        const bits = propertyBits(c.properties);
        lines.push(`C ${String(c.uuid).toLowerCase()} ${bits}`);
        let descriptors = [];
        try {
          descriptors = await c.getDescriptors();
        } catch {
          // None, or not readable by Web Bluetooth.
        }
        const uuids = descriptors.map((/** @type {any} */ d) => String(d.uuid).toLowerCase());
        // The core subscribes through the CCCD: a characteristic that notifies has one, even when the system does
        // not list it to Web Bluetooth.
        if (bits & (PROP.NOTIFY | PROP.INDICATE) && !uuids.includes(CCCD)) uuids.push(CCCD);
        for (const d of uuids) lines.push(`D ${d}`);
      }
    }
    return `${lines.join('\n')}\n`;
  }

  /** @param {string} service @param {string} characteristic */
  async characteristic(service, characteristic) {
    if (!this.server) throw new Error('not connected');
    const s = await this.server.getPrimaryService(String(service).toLowerCase());
    return s.getCharacteristic(String(characteristic).toLowerCase());
  }

  /**
   * Web Bluetooth does not let a page write the CCCD: it turns the notifications (or the indications, for a
   * characteristic that only indicates) on and off itself, which is what the core's write means.
   * @param {string} service @param {string} characteristic @param {string} descriptor @param {Uint8Array} value
   */
  async writeDescriptor(service, characteristic, descriptor, value) {
    const c = await this.characteristic(service, characteristic);
    const key = `${String(service).toLowerCase()}/${String(characteristic).toLowerCase()}`;
    if (String(descriptor).toLowerCase() === CCCD) {
      const on = value.some((b) => b !== 0);
      if (on) {
        if (!this.subscribed.has(key)) {
          c.addEventListener('characteristicvaluechanged', this.onValue);
          this.subscribed.set(key, c);
        }
        await c.startNotifications();
      } else {
        await c.stopNotifications();
        c.removeEventListener('characteristicvaluechanged', this.onValue);
        this.subscribed.delete(key);
      }
      return;
    }
    const d = await c.getDescriptor(String(descriptor).toLowerCase());
    await d.writeValue(value);
  }

  /** Drops the connection (the end of a download, a failure, a cancellation), so another app can connect. */
  close() {
    for (const c of this.subscribed.values()) c.removeEventListener('characteristicvaluechanged', this.onValue);
    this.subscribed.clear();
    const device = this.device;
    this.device = null;
    this.server = null;
    if (!device) return;
    device.removeEventListener('gattserverdisconnected', this.onDisconnected);
    try {
      if (device.gatt?.connected) device.gatt.disconnect();
    } catch {
      // Already gone.
    }
  }
}
