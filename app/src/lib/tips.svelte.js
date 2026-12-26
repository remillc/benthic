// @ts-check
// The tips on screen (task 2026-12-26-680): which one shows, over the rules of lib/tips.js, kept on this device through
// lib/device-store.js. A screen calls `offerTip` once its anchor is there; components/TipBubble.svelte draws the
// bubble of `tipState.active` and calls `closeTip`.
import { deviceStore } from './device-store.js';
import { createTips } from './tips.js';

/** @typedef {import('./tips.js').TipId} TipId */

/** The tip on screen, and the switch « Astuces » for the settings. */
export const tipState = $state(/** @type {{ active: TipId|null, enabled: boolean }} */ ({ active: null, enabled: true }));

/** @type {ReturnType<typeof createTips>|null} */
let session = null;
/** Created at the first use, once the device store is loaded (main.js loads it before the app starts). */
function tips() {
  if (!session) {
    session = createTips(deviceStore);
    tipState.enabled = session.enabled();
  }
  return session;
}

/**
 * A screen is open with its tip's anchor: counts the visit, and shows the tip when the rules allow it.
 * @param {TipId} id
 * @param {string} screen the screen whose visit is counted (lib/tips.js, TIPS)
 * @param {boolean} [ready] false while the feature the tip names is not on screen
 * @returns {boolean} the tip shows
 */
export function offerTip(id, screen, ready = true) {
  const t = tips();
  t.visit(screen);
  if (tipState.active || !t.canShow(id, ready)) return tipState.active === id;
  t.shown();
  tipState.active = id;
  return true;
}

/**
 * Whether an element is on screen and not covered (another page, a sheet): the element at its middle is itself or inside it.
 * A tip is offered only on an anchor the diver sees, and closes once its anchor leaves the screen.
 * @param {Element|null|undefined} el
 */
export function onScreen(el) {
  if (!el || typeof document === 'undefined') return false;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const x = Math.min(Math.max(r.left + r.width / 2, 1), window.innerWidth - 1);
  const y = Math.min(Math.max(r.top + Math.min(r.height / 2, 20), 1), window.innerHeight - 1);
  const hit = document.elementFromPoint(x, y);
  return !!hit && (el === hit || el.contains(hit));
}

/** The X, a touch elsewhere, or the screen left with the tip showing: it never comes back. @param {TipId} id */
export function closeTip(id) {
  tips().markSeen(id);
  if (tipState.active === id) tipState.active = null;
}

/** The diver used the feature: its tip never shows (and closes if it was showing). @param {TipId} id */
export function featureUsed(id) {
  closeTip(id);
}

/** The switch « Astuces ». @param {boolean} on */
export function setTipsEnabled(on) {
  tips().setEnabled(on);
  tipState.enabled = on;
  if (!on) tipState.active = null;
}

/** Reads the switch for the settings page. */
export function tipsEnabled() {
  return tips().enabled();
}

/** « Revoir les astuces ». */
export function resetTips() {
  tips().reset();
}
