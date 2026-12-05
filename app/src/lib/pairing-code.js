// SPDX-License-Identifier: GPL-2.0
// @ts-check
// The pairing code of a dive computer (task 2026-12-05-501), typed in components/PairingCodeField.svelte: one field drawn
// as boxes, with the typing rules of the confirmation code (lib/code-input.js: digits only, Backspace takes the last
// digit, a paste fills the boxes). This file adds what differs: how many digits a computer shows.

/** Fewest and most digits accepted when the computer's code length is not known. */
export const MIN_DIGITS = 4;
export const MAX_DIGITS = 6;

/**
 * The length of the code a computer shows when it pairs, when it is known: Shearwater shows 6 digits (the mock-ups' Perdix 2).
 * Null: not known, 4 to 6 digits are accepted.
 * @param {string} vendor
 * @returns {number|null}
 */
export function pinLength(vendor) {
  return /^shearwater$/i.test(String(vendor ?? '').trim()) ? 6 : null;
}

/** The number of boxes: the known length, else the most digits accepted. @param {number|null} known */
export const boxCount = (known) => known ?? MAX_DIGITS;

/**
 * Whether the code can be sent: all its digits when the length is known, else 4 to 6.
 * @param {string} code @param {number|null} known
 */
export function pairingCodeComplete(code, known) {
  if (!/^\d*$/.test(code)) return false;
  return known ? code.length === known : code.length >= MIN_DIGITS && code.length <= MAX_DIGITS;
}

/** Where a space splits the boxes in two groups (3 + 3 for 6, as the mock-up; 2 + 2 for 4); -1 for an odd count. @param {number} count */
export const splitAt = (count) => (count % 2 === 0 && count >= 4 ? count / 2 : -1);
