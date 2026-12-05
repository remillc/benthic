// SPDX-License-Identifier: GPL-2.0
'use strict';
// Bluetooth Low Energy devices for the download, main-process side (docs/architecture.md, section 10).
//
// The window reaches the dive computer through Chromium's Web Bluetooth (plugins/benthic-core/web-bluetooth.js).
// Chromium would show its own device chooser; Electron hands the choice to the app instead, through the window's
// 'select-bluetooth-device' event, fired again each time a device is found. This file keeps one choice at a time
// per window and uses it two ways:
//   - the scan: the devices found are sent to the window as they come ('bc:bluetooth' 'device' {mac, name}),
//     the way Android's BluetoothScan reports them; the scan ends after its duration ('stopped');
//   - the download's connection: the device with the address asked for is handed to the window's pending
//     requestDevice() as soon as it is seen (or at once when the scan already saw it).
// requestDevice() needs a user gesture: the window's request is started from here with
// webContents.executeJavaScript(..., true), which gives it one, by calling the hook web-bluetooth.js installs.
//
// Pairing (Windows and Linux, session.setBluetoothPairingHandler; macOS shows its own prompt and never calls it): a
// pairing that only asks for a confirmation is accepted at once; one that asks for a code ('providePin') or to confirm
// a code ('confirmPin') goes to the window that connects ('pairing'), which answers with 'pair'. One request at a time:
// a newer one, the window closing or an answer to a request that is gone ends the older one with confirmed: false.
//
// ipc: 'bc:bluetooth' (invoke): 'scan' {durationMs}, 'stop', 'select' {address, timeoutMs} -> boolean, 'ended' {gen} (the
// window's requestDevice() number gen ended by itself: Bluetooth off, nothing found), 'pair' {id, confirmed, pin} ->
// boolean (the answer to the pairing request id; false when it is no longer pending). Events to the window:
// 'bc:bluetooth' (kind, data): 'device' {mac, name}, 'stopped' {}, 'pairing' {id, kind, mac, pin}.

const REQUEST_HOOK = '__benthicBluetoothRequest';

/**
 * The name a device gives itself. Chromium names a device that gives none "Unknown or Unsupported Device (<MAC>)", in the
 * system's language ("Appareil inconnu ou non compatible (…)" seen on Windows on 5 December 2026): that is no name.
 * @param {unknown} name @param {string} mac
 */
function deviceName(name, mac) {
  const text = String(name ?? '').trim();
  return text.toUpperCase().endsWith(`(${mac})`) ? '' : text;
}

const SCAN_MS = 60000;

/**
 * @param {object} options
 * @param {(line: string) => void} [options.log]
 * @param {(fn: () => void, ms: number) => any} [options.setTimer] tests
 * @param {(timer: any) => void} [options.clearTimer] tests
 */
function createBluetooth({ log = (line) => console.error(`[bluetooth] ${line}`), setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  /** @typedef {{ wc: any, callback: ((id: string) => void)|null, requesting: boolean, gen: number, devices: Map<string, {id: string, name: string}>, scanning: boolean, scanTimer: any, waiters: Set<any> }} Choice */
  /** @type {Map<number, Choice>} */
  const choices = new Map();
  const sessions = new WeakSet();
  /** The window that last handed a device to its request: the one that connects when a pairing comes. @type {Choice|null} */
  let lastChosen = null;
  /** The pairing request waiting for the window's answer. @type {{ id: number, state: Choice, callback: (r: object) => void }|null} */
  let pendingPairing = null;
  let pairingIds = 0;

  /** @param {Choice} state @param {string} kind @param {object} data */
  function tell(state, kind, data) {
    if (!state.wc.isDestroyed?.()) state.wc.send('bc:bluetooth', kind, data);
  }

  /** The window's requestDevice(), started with a gesture, unless one is pending. @param {Choice} state */
  function ensureRequest(state) {
    if (state.callback || state.requesting) return;
    state.requesting = true;
    // The request's number comes back with 'ended', so that the end of an earlier request is not taken for this one's.
    const gen = ++state.gen;
    Promise.resolve()
      .then(() => state.wc.executeJavaScript(`globalThis.${REQUEST_HOOK} && void globalThis.${REQUEST_HOOK}(${gen})`, true))
      .catch((e) => {
        log(`cannot start the device request: ${e?.message ?? e}`);
        ended(state);
      });
  }

  /**
   * Ends the pending choice: with a device (its id), or none ('').
   * @param {Choice} state @param {string} id
   */
  function finish(state, id) {
    const callback = state.callback;
    state.callback = null;
    state.requesting = false;
    state.devices.clear();
    stopScan(state);
    if (callback) {
      if (id) lastChosen = state;
      try {
        callback(id);
      } catch (e) {
        log(`device choice: ${e?.message ?? e}`);
      }
    }
  }

  /** @param {Choice} state */
  function stopScan(state) {
    if (state.scanTimer) clearTimer(state.scanTimer);
    state.scanTimer = null;
    if (!state.scanning) return;
    state.scanning = false;
    tell(state, 'stopped', {});
  }

  /** The window's request ended without us (Bluetooth off or absent, nothing found). @param {Choice} state */
  function ended(state) {
    state.callback = null;
    state.requesting = false;
    state.devices.clear();
    stopScan(state);
    for (const w of state.waiters) w.done(false);
  }

  /** A waiter whose device is now known gets it. @param {Choice} state */
  function serveWaiters(state) {
    for (const w of state.waiters) {
      if (state.callback && state.devices.has(w.address)) {
        const id = state.devices.get(w.address)?.id ?? '';
        finish(state, id);
        w.done(true);
        return;
      }
    }
  }

  /**
   * Ends the pending pairing request with this answer.
   * @param {{confirmed: boolean, pin?: string}} response
   */
  function answerPairing(response) {
    const pending = pendingPairing;
    pendingPairing = null;
    if (!pending) return false;
    try {
      pending.callback(response);
    } catch (e) {
      log(`pairing answer: ${e?.message ?? e}`);
    }
    return true;
  }

  /** The window whose frame asks for the pairing, else the one that connects. @param {any} details */
  function windowFor(details) {
    const frame = details?.frame;
    if (frame) {
      for (const state of choices.values()) {
        const main = state.wc.mainFrame;
        if (main && (main === frame || frame.top === main)) return state;
      }
    }
    return lastChosen && choices.get(lastChosen.wc.id) === lastChosen ? lastChosen : null;
  }

  /**
   * The pairing requests of a session (Windows and Linux). 'confirm' is accepted; 'providePin' and 'confirmPin' are
   * asked in the window. A window that is gone, or a kind not known, is refused.
   * @param {any} session
   */
  function pairing(session) {
    if (!session || sessions.has(session) || typeof session.setBluetoothPairingHandler !== 'function') return;
    sessions.add(session);
    session.setBluetoothPairingHandler((/** @type {any} */ details, /** @type {(r: object) => void} */ callback) => {
      const kind = details?.pairingKind;
      log(`pairing asked: ${kind}`);
      if (kind === 'confirm') {
        callback({ confirmed: true });
        return;
      }
      const state = kind === 'providePin' || kind === 'confirmPin' ? windowFor(details) : null;
      if (!state || state.wc.isDestroyed?.()) {
        callback({ confirmed: false });
        return;
      }
      // A newer request replaces the older one, which is refused.
      answerPairing({ confirmed: false });
      const id = ++pairingIds;
      pendingPairing = { id, state, callback };
      const mac = String(details?.deviceId ?? '').toUpperCase();
      tell(state, 'pairing', { id, kind, mac, pin: kind === 'confirmPin' ? String(details?.pin ?? '') : '' });
    });
  }

  /** A window opens. @param {any} wc its webContents */
  function attach(wc) {
    if (choices.has(wc.id)) return;
    /** @type {Choice} */
    const state = { wc, callback: null, requesting: false, gen: 0, devices: new Map(), scanning: false, scanTimer: null, waiters: new Set() };
    choices.set(wc.id, state);
    pairing(wc.session);
    wc.on('select-bluetooth-device', (event, list, callback) => {
      event.preventDefault();
      state.callback = callback;
      state.requesting = false;
      for (const d of list ?? []) {
        const mac = String(d.deviceId ?? '').toUpperCase();
        if (!mac) continue;
        const name = deviceName(d.deviceName, mac);
        const known = state.devices.get(mac);
        // Once per device, and again when its name arrives or changes.
        if (known && (known.name === name || !name)) continue;
        state.devices.set(mac, { id: String(d.deviceId), name: name || known?.name || '' });
        if (state.scanning) tell(state, 'device', { mac, name });
      }
      serveWaiters(state);
    });
    wc.once('destroyed', () => {
      if (pendingPairing?.state === state) answerPairing({ confirmed: false });
      if (lastChosen === state) lastChosen = null;
      for (const w of state.waiters) w.done(false);
      finish(state, '');
      choices.delete(wc.id);
    });
  }

  /** @param {any} event */
  const stateFor = (event) => {
    const wc = event?.sender;
    if (!wc) throw new Error('no window');
    if (!choices.has(wc.id)) attach(wc);
    return /** @type {Choice} */ (choices.get(wc.id));
  };

  /**
   * One ipc call of the window.
   * @param {any} event @param {string} op @param {any} [options]
   */
  async function call(event, op, options = {}) {
    const state = stateFor(event);
    switch (op) {
      case 'scan': {
        const ms = Number.isFinite(options?.durationMs) && options.durationMs > 0 ? Math.min(options.durationMs, 10 * 60000) : SCAN_MS;
        // A new scan lists every device again.
        if (state.scanning) stopScan(state);
        state.scanning = true;
        for (const [mac, d] of state.devices) tell(state, 'device', { mac, name: d.name });
        state.scanTimer = setTimer(() => {
          state.scanTimer = null;
          // Nobody waits for a device: the request ends with none.
          if (!state.waiters.size) finish(state, '');
          else stopScan(state);
        }, ms);
        ensureRequest(state);
        return true;
      }
      case 'stop':
        if (!state.waiters.size) finish(state, '');
        else stopScan(state);
        return true;
      case 'select': {
        const address = String(options?.address ?? '').replace(/^(LE|BT):/i, '').toUpperCase();
        const timeoutMs = Number.isFinite(options?.timeoutMs) && options.timeoutMs > 0 ? Math.min(options.timeoutMs, 120000) : 12000;
        if (!address) return false;
        return new Promise((resolve) => {
          const waiter = {
            address,
            done: (/** @type {boolean} */ found) => {
              clearTimer(timer);
              state.waiters.delete(waiter);
              resolve(found);
            },
          };
          const timer = setTimer(() => {
            log(`device ${address} not seen within ${timeoutMs} ms`);
            state.waiters.delete(waiter);
            if (!state.waiters.size && !state.scanning) finish(state, '');
            resolve(false);
          }, timeoutMs);
          state.waiters.add(waiter);
          ensureRequest(state);
          serveWaiters(state);
        });
      }
      case 'pair': {
        // Only the pending request, and only from the window it was asked in.
        if (!pendingPairing || pendingPairing.id !== options?.id || pendingPairing.state !== state) return false;
        const confirmed = options?.confirmed === true;
        const pin = String(options?.pin ?? '');
        if (confirmed && pin && !/^\d{1,16}$/.test(pin)) throw new Error('The pairing code must be digits');
        return answerPairing(confirmed && pin ? { confirmed: true, pin } : { confirmed });
      }
      case 'ended':
        // Only the request still pending: one we ended ourselves has been replaced, or is over.
        if (options?.gen === state.gen && (state.callback || state.requesting)) ended(state);
        return true;
      default:
        throw new Error(`Unknown Bluetooth operation ${op}`);
    }
  }

  return { attach, call, REQUEST_HOOK };
}

/**
 * Wires the ipc channel. `windows` gives the webContents of the windows as they open (bluetooth.attach).
 * @param {{ ipcMain: any, log?: (line: string) => void }} options
 */
function setupBluetooth({ ipcMain, log }) {
  const bluetooth = createBluetooth({ log });
  ipcMain.handle('bc:bluetooth', async (event, op, options) => {
    try {
      return { ok: true, value: await bluetooth.call(event, op, options) };
    } catch (e) {
      return { ok: false, error: String(e?.message ?? e) };
    }
  });
  return bluetooth;
}

module.exports = { createBluetooth, setupBluetooth, deviceName, REQUEST_HOOK };
