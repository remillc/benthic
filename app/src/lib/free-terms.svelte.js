// @ts-check
// The free version's terms dialog as the first launch opens it (tasks 2026-12-09-565 and 566; the rules in free-terms.js).
import { deviceStore } from './device-store.js';
import { desktopApp } from './layout.svelte.js';
import { setReportConsent } from './error-reports.svelte.js';
import { acceptFreeTerms, needsFreeTerms } from './free-terms.js';

/** `open`: the dialog is on screen; `reports`: its box, kept only on « J’accepte » (unchecked at each opening). */
export const freeTerms = $state({ open: false, reports: false });

/** What the chosen row does once the terms are accepted. @type {(() => void)|null} */
let next = null;

/**
 * A free-version choice of the first launch: runs it at once when the terms were accepted (or on the desktop app),
 * else opens the dialog and runs it after « J’accepte ».
 * @param {() => void} action
 */
export function withFreeTerms(action) {
  if (!needsFreeTerms(deviceStore, { desktop: desktopApp })) return action();
  next = action;
  freeTerms.reports = false;
  freeTerms.open = true;
}

/** « J’accepte les conditions »: the version and the box are kept, then the chosen step opens. */
export function acceptTerms() {
  acceptFreeTerms(deviceStore, freeTerms.reports, setReportConsent);
  const action = next;
  next = null;
  freeTerms.open = false;
  action?.();
}

/** « Refuser », Android's Back, Escape: back to the first screen, nothing kept. */
export function refuseTerms() {
  next = null;
  freeTerms.reports = false;
  freeTerms.open = false;
}
