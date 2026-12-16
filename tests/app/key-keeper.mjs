// A key keeper for the tests whose device key must never change (lib/secret-box.js): the keyring may be written (the account
// each key belongs to is recorded since task 2026-12-06-520), but a write whose device key is not the one it started with, or
// that drops it, throws « unexpected key write ».
import { keyringOf } from '../../app/src/lib/secret-box.js';

/**
 * @param {string} key the device key in base64 ('' for none)
 * @param {{ hadKey?: boolean }} [o]
 */
export function fixedKeeper(key, { hadKey = false } = {}) {
  let text = key;
  return {
    read: async () => text,
    /** @param {string} next */
    write: async (next) => {
      const ring = keyringOf(next);
      const device = ring.device ? ring.keys[ring.device] : null;
      if (!key || device !== key) throw new Error('unexpected key write');
      text = next;
    },
    hadKey: async () => hadKey,
  };
}
