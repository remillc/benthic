// SPDX-License-Identifier: GPL-2.0
'use strict';
// Keeps the display on for a window, main-process side: during a dive computer download (as BenthicCorePlugin.kt keeps
// the screen on in downloadDives: the system may cut Bluetooth when the computer sleeps) and while the page asks for it
// (keepScreenAwake: the QR code, a document shown full screen). Electron's powerSaveBlocker 'prevent-display-sleep'.
//
// One blocker per window, held while any of its reasons is on ('download', 'screen'); released when the last reason
// goes off and when the window closes.
//
// ipc: 'bc:power' (invoke): {reason, on} -> whether the window holds a blocker now.

const REASONS = new Set(['download', 'screen']);

/**
 * @param {object} options
 * @param {{ start: (type: string) => number, stop: (id: number) => void, isStarted?: (id: number) => boolean }} options.powerSaveBlocker
 * @param {(line: string) => void} [options.log]
 */
function createPower({ powerSaveBlocker, log = (line) => console.error(`[power] ${line}`) }) {
  /** @type {Map<number, { id: number|null, reasons: Set<string> }>} by webContents id */
  const windows = new Map();

  /** @param {any} wc */
  function stateOf(wc) {
    let state = windows.get(wc.id);
    if (!state) {
      state = { id: null, reasons: new Set() };
      windows.set(wc.id, state);
      wc.once?.('destroyed', () => {
        release(state);
        windows.delete(wc.id);
      });
    }
    return state;
  }

  /** @param {{ id: number|null, reasons: Set<string> }} state */
  function release(state) {
    state.reasons.clear();
    if (state.id === null) return;
    try {
      powerSaveBlocker.stop(state.id);
    } catch (e) {
      log(`cannot release the display: ${e?.message ?? e}`);
    }
    state.id = null;
  }

  /**
   * @param {any} wc the window's webContents
   * @param {{reason?: unknown, on?: unknown}} options
   * @returns {boolean} whether the window holds a blocker now
   */
  function keepAwake(wc, options) {
    const reason = String(options?.reason ?? '');
    if (!REASONS.has(reason)) throw new Error(`BAD_ARGUMENT: unknown reason ${reason}`);
    const state = stateOf(wc);
    if (options?.on === true) state.reasons.add(reason);
    else state.reasons.delete(reason);
    if (state.reasons.size && state.id === null) state.id = powerSaveBlocker.start('prevent-display-sleep');
    else if (!state.reasons.size) release(state);
    return state.id !== null;
  }

  return { keepAwake, held: (/** @type {number} */ id) => windows.get(id)?.id ?? null };
}

/** @param {{ ipcMain: any, powerSaveBlocker: any, log?: (line: string) => void }} options */
function setupPower({ ipcMain, powerSaveBlocker, log }) {
  const power = createPower({ powerSaveBlocker, log });
  ipcMain.handle('bc:power', async (event, options) => {
    try {
      return { ok: true, value: power.keepAwake(event.sender, options) };
    } catch (e) {
      return { ok: false, error: String(e?.message ?? e) };
    }
  });
  return power;
}

module.exports = { createPower, setupPower };
