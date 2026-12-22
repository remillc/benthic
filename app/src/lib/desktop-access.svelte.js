// @ts-check
// The right to the desktop app, reactive (tasks 2026-11-27-414 and 2026-12-03-483; the rules are in lib/desktop-access.js and
// lib/desktop-plan.js). Loaded at start; the
// right is checked with the server at start, when the network returns, when the diver signs in and on « Réessayer », and the
// state is worked out again every ten minutes (the grace period runs while the app stays open). Nothing here applies outside
// the release edition's desktop window: phones, tablets, the alpha and the Mac's side windows are never read only.
import { BenthicCore, setCoreReadOnly } from 'benthic-core';
import { deviceStore } from './device-store.js';
import { createServerApi } from './server-api.js';
import { serverTransport } from './server-transport.js';
import { serverUrl } from './server-url.js';
import { isRelease } from './edition.js';
import { reportDevice } from './device-session.js';
import { desktopApp, sideWindow } from './layout.svelte.js';
import { connection } from './online.svelte.js';
import { KEYS, accessState, checkResult, purchaseUrl, remembered, rightFromOverview, trustedNow } from './desktop-access.js';
import { activationView } from './desktop-plan.js';
import { desktopSample } from './desktop-sample.js';
import { currentLanguage } from './i18n.js';

/**
 * Whether this window applies the right. `VITE_DESKTOP_ACCESS=off` builds a desktop app without it (development and the
 * tests that do not concern it).
 */
// @ts-ignore import.meta.env is added by Vite; absent under node:test.
const switchedOff = !!import.meta.env && import.meta.env.VITE_DESKTOP_ACCESS === 'off';
export const accessEnforced = desktopApp && isRelease && !sideWindow && !switchedOff;

/** Where « Acheter Benthic Desktop » goes (configuration: `VITE_DESKTOP_PURCHASE_URL`, else the site's page). */
// @ts-ignore import.meta.env is added by Vite; absent under node:test.
const configuredPurchaseUrl = import.meta.env ? import.meta.env.VITE_DESKTOP_PURCHASE_URL : '';
/** The purchase page, in the current interface language. */
export const desktopPurchaseUrl = () => purchaseUrl(configuredPurchaseUrl, currentLanguage());

export const access = $state({
  /** The session of the device is read: until then nothing is read only (no flash of the sign-in screen). */
  ready: false,
  /** An account is signed in on this device. */
  signedIn: false,
  /** Its address (« Aucun forfait actif », the account sheet). */
  email: '',
  /** The answer of the last check: the account holds a plan (null: none yet). */
  granted: /** @type {boolean|null} */ (null),
  /** The plan of the last check that found one, its last day paid, its store, and when the data of an ended Benthic+ goes (lib/desktop-plan.js). */
  plan: /** @type {import('./desktop-plan.js').Plan} */ (''),
  planEndsOn: '',
  /** The Benthic+ plan is Benthic+ for life (task 2026-12-22-648): no end date, nothing to renew. */
  planLifetime: false,
  /** The account owns Benthic Desktop: Benthic+ for life is 30 % off for it (task 2026-12-22-651). */
  lifetimeDiscount: false,
  store: /** @type {import('./desktop-plan.js').Store} */ (''),
  dataDeletedOn: '',
  /** When the plan was last checked with the server (ms; 0: never): « Forfait vérifié à 10 h 29 ». */
  checkedAt: 0,
  /** An address just signed in to that holds no plan and whose session is not kept (no account before the purchase): « Aucun forfait actif » names it. */
  noPlanEmail: '',
  /** @type {import('./desktop-access.js').AccessStatus} */
  status: 'ok',
  /** @type {import('./desktop-access.js').ReadOnlyReason|null} */
  reason: null,
  daysLeft: 0,
  endedOn: '',
  /** « Réessayer » is running. */
  checking: false,
  /** Counts the presses of « Exporter le carnet » of the read-only banner: the logbook page opens its export dialog on each. */
  exportRequests: 0,
});

/** Whether the logbook is read only now (always false where the right is not applied, and in the sample logbook, which keeps nothing). */
export const desktopReadOnly = () => accessEnforced && access.ready && !desktopSample && access.status === 'readOnly';

/** Which activation view the account's state calls for (lib/desktop-plan.js `activationView`). */
export const accountView = () => activationView({ signedIn: access.signedIn, granted: access.granted, noPlanEmail: access.noPlanEmail });

/**
 * The activation screen the window shows (task 2026-12-03-483), '' for none:
 *   - a window with no logbook: « Pour commencer » (nobody signed in), « Aucun forfait actif » (an account with no plan), or
 *     « Pour commencer » with the plan line (an account with a plan, before its first logbook; after it, the recent logbooks);
 *   - a window that holds a logbook while nobody is signed in: the activation screen covers it. Without an account the desktop
 *     app opens only the sample logbook, so a shared installer never opens the diver's own logbook.
 * Never in the sample logbook, nor where the right is not applied.
 * @param {boolean} noLogbook the window has no logbook open
 * @param {boolean} [recents] the window lists recent logbooks
 * @returns {''|'activation'|'noPlan'|'plan'}
 */
export function activationScreen(noLogbook, recents = false) {
  if (!accessEnforced || !access.ready || desktopSample) return '';
  const view = accountView();
  if (!noLogbook) return view === 'activation' ? view : '';
  return view === 'plan' && recents ? '' : view;
}


/** Works the state out again from what the device remembers, and locks or unlocks the core's writes. */
export function refreshAccessState() {
  if (!accessEnforced) return;
  const mem = remembered(deviceStore);
  const now = trustedNow(Date.now(), mem.seenAt);
  // The clock only moves forward for the grace period: the latest time seen is kept.
  if (mem.seenAt === null || now > mem.seenAt) deviceStore.setItem(KEYS.seenAt, String(now));
  const state = accessState({ signedIn: access.signedIn, granted: mem.granted, endedOn: mem.endedOn, checkedAt: mem.checkedAt, now });
  access.granted = access.signedIn ? mem.granted : null;
  access.plan = access.signedIn ? mem.plan : '';
  access.planEndsOn = mem.planEndsOn;
  access.planLifetime = mem.planLifetime;
  access.lifetimeDiscount = access.signedIn && mem.lifetimeDiscount;
  access.store = mem.store;
  access.dataDeletedOn = mem.dataDeletedOn;
  access.checkedAt = mem.checkedAt ?? 0;
  access.status = state.status;
  access.reason = state.reason;
  access.daysLeft = Math.max(1, state.daysLeft ?? 0);
  access.endedOn = state.endedOn || mem.endedOn;
  // The sample logbook is explored freely: nothing of it is kept anyway.
  const readOnly = state.status === 'readOnly' && !desktopSample;
  setCoreReadOnly(readOnly);
  // The screens that are not given the state read it from the page (a few CSS rules in DesktopAccessBanner.svelte).
  document.documentElement.classList.toggle('bc-access-read-only', readOnly);
}

/** « Exporter le carnet » of the read-only banner. */
export function requestExport() {
  access.exportRequests += 1;
}

/** Reads the session of the device (whether anyone is signed in). */
async function readSession() {
  try {
    const info = await BenthicCore.serverSessionInfo();
    access.signedIn = !!info?.signedIn;
    access.email = access.signedIn ? String(info?.email ?? '') : '';
  } catch {
    access.signedIn = false;
    access.email = '';
  }
  if (access.signedIn) access.noPlanEmail = '';
}

/**
 * Asks the server whether the account holds the right, and keeps the answer and the time. Does nothing offline, signed out,
 * or where the right is not applied. A refusal or a network error keeps what was remembered: the grace period runs on.
 * @returns {Promise<'ok'|'offline'|'failed'|'signedOut'>}
 */
export async function checkDesktopAccess() {
  if (!accessEnforced) return 'ok';
  if (!access.signedIn) return 'signedOut';
  if (!connection.online) return 'offline';
  access.checking = true;
  try {
    const token = (await BenthicCore.serverSessionAccess()).sessionToken;
    const overview = await createServerApi({ baseUrl: serverUrl(), transport: serverTransport }).accountOverview(token);
    // The desktop access is Benthic+ or Benthic Desktop; the banner of a read-only logbook names the subscription that ended.
    const right = rightFromOverview(overview);
    if (!right) return 'failed';
    const now = trustedNow(Date.now(), remembered(deviceStore).seenAt);
    for (const [key, value] of Object.entries(checkResult(right, now))) deviceStore.setItem(key, value);
    // The check tells the server what this computer is (task 2026-11-28-431).
    void reportDevice({ force: true });
    return 'ok';
  } catch {
    return 'failed';
  } finally {
    access.checking = false;
    refreshAccessState();
  }
}

/** Reads the session again (after a sign-in or a sign-out), then checks. */
export async function accountChanged() {
  if (!accessEnforced) return;
  await readSession();
  refreshAccessState();
  await checkDesktopAccess();
}

/**
 * Right after a sign-in to an address that holds no plan and whose session is not kept: « Aucun forfait actif » names it. ''
 * forgets it (the account menu, lib/desktop-activation.js `leaveAccount`).
 * @param {string} email
 */
export function noPlanSignedIn(email) {
  access.noPlanEmail = email;
}

/** @type {Promise<void>|null} */
let started = null;

/** Starts the right, once: from App.svelte, or from the logbook's load where the logbook may be a document. Resolves once the session is read. */
export function startDesktopAccess() {
  if (!accessEnforced) return Promise.resolve();
  return (started ??= readSession().then(() => {
    access.ready = true;
    refreshAccessState();
    void checkDesktopAccess();
    // The grace period runs while the app stays open.
    setInterval(refreshAccessState, 10 * 60 * 1000);
  }));
}

/**
 * Whether this window's logbook may be a document (Benthic Desktop, lib/document-ui.svelte.js): false at once for a Benthic+ subscriber,
 * whose start waits for nothing, unless this computer still has one from before the subscription (task 2026-12-14-598).
 */
export const mayHaveDocument = () => accessEnforced && !desktopSample && (remembered(deviceStore).plan !== 'plus' || /** @type {any} */ (globalThis).benthicDesktop?.documentActive === true);

// Development builds only: lets a headless check put the device in any state of the right.
// @ts-ignore import.meta.env is added by Vite; absent under node:test.
if (import.meta.env?.DEV && typeof window !== 'undefined') {
  /** @type {any} */ (window).__desktopAccess = {
    access,
    /** @param {{ signedIn?: boolean, email?: string, granted?: boolean|null, daysAgo?: number, endedOn?: string, plan?: string, planEndsOn?: string, store?: string, dataDeletedOn?: string, lifetimeDiscount?: boolean }} s */
    set(s) {
      if (s.signedIn !== undefined) access.signedIn = s.signedIn;
      if (s.email !== undefined) access.email = s.email;
      for (const key of /** @type {const} */ (['plan', 'planEndsOn', 'dataDeletedOn'])) if (s[key] !== undefined) deviceStore.setItem(KEYS[key], String(s[key]));
      if (s.store !== undefined) deviceStore.setItem(KEYS.planStore, s.store);
      if (s.granted !== undefined) deviceStore.setItem(KEYS.granted, s.granted === null ? '' : s.granted ? '1' : '0');
      if (s.daysAgo !== undefined) {
        deviceStore.setItem(KEYS.checkedAt, String(Date.now() - s.daysAgo * 24 * 3600 * 1000));
        deviceStore.setItem(KEYS.seenAt, String(Date.now()));
      }
      if (s.endedOn !== undefined) deviceStore.setItem(KEYS.endedOn, s.endedOn);
      if (s.lifetimeDiscount !== undefined) deviceStore.setItem(KEYS.lifetimeDiscount, s.lifetimeDiscount ? '1' : '');
      access.ready = true;
      refreshAccessState();
    },
  };
}
