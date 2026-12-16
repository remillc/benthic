// @ts-check
// « Abonnements ouverts » (Christian, 10 December 2026): during the beta tests, testers use the free version for some days, then
// Christian grants them Benthic+ from the console; meanwhile nobody may start a store purchase. The server's console holds the
// switch (off by default) and serves it to the apps, without a session, at GET /v1/config → { subscriptionsOpen }
// (benthic-server docs/console.md, « Réglages »), so that it can be lifted any day without a new release of the app.
//
// The app reads it at launch and again before each start of a purchase (the offer's « S’abonner », the account sheet's
// « S’abonner », the purchase after its sign-in). Only an answer that says true opens them: offline, a server error, an older
// server without the route or no answer within a few seconds all read as closed, and the subscribe action then shows
// « Option non disponible pendant les tests bêta. » and does nothing else. « Restaurer les achats » never asks. The last answer is
// kept on the device (`bc.subscriptionsOpen`, lib/device-store.js), for what reads it without waiting; the decision before a
// purchase always asks the server. The desktop app sells nothing in the app and never asks.
import { deviceStore } from './device-store.js';

/** The device's copy of the last answer: 'true' or 'false'. */
export const SUBSCRIPTIONS_OPEN_KEY = 'bc.subscriptionsOpen';

/** How long a purchase waits for the server's answer before it reads as closed. */
export const SUBSCRIPTIONS_OPEN_WAIT_MS = 6000;

/**
 * @typedef {{ getItem: (key: string) => string|null, setItem: (key: string, value: string) => void }} KeyStore
 * @typedef {{ config: () => Promise<any> }} ConfigApi
 */

/**
 * Asks the server whether subscriptions are open, and keeps the answer on the device. Anything but an answer that says true
 * (an error, offline, no answer in `waitMs`) is closed.
 * @param {ConfigApi} api
 * @param {{ store?: KeyStore, waitMs?: number }} [options]
 * @returns {Promise<boolean>}
 */
export async function refreshSubscriptionsOpen(api, { store = deviceStore, waitMs = SUBSCRIPTIONS_OPEN_WAIT_MS } = {}) {
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let timer;
  let open = false;
  try {
    const answer = await Promise.race([
      api.config(),
      new Promise((_, fail) => { timer = setTimeout(() => fail(new Error('No answer')), waitMs); }),
    ]);
    open = answer?.subscriptionsOpen === true;
  } catch {
    open = false;
  } finally {
    clearTimeout(timer);
  }
  try {
    store.setItem(SUBSCRIPTIONS_OPEN_KEY, open ? 'true' : 'false');
  } catch (e) {
    console.error('Keeping « Abonnements ouverts »', e);
  }
  return open;
}

/**
 * The last answer kept on the device; closed when there is none.
 * @param {KeyStore} [store]
 * @returns {boolean}
 */
export function cachedSubscriptionsOpen(store = deviceStore) {
  return store.getItem(SUBSCRIPTIONS_OPEN_KEY) === 'true';
}

/**
 * Before a subscribe action starts the sign-in or the store's sheet: true to go on; false once `closed` has run (the app shows its
 * message there), and the action does nothing else.
 * @param {ConfigApi} api
 * @param {() => void} closed
 * @param {{ store?: KeyStore, waitMs?: number }} [options]
 * @returns {Promise<boolean>}
 */
export async function mayStartPurchase(api, closed, options) {
  if (await refreshSubscriptionsOpen(api, options)) return true;
  closed();
  return false;
}
