// @ts-check
// Benthic Bureau bought in the Mac App Store (tasks 2026-12-12-586 and 2026-12-12-587): the rules, without the screens
// (lib/desktop-store.svelte.js holds the state and the screens' actions). Only the Mac App Store build has a store on the
// desktop (desktop/mas-store.cjs); every other desktop build sells Benthic Bureau on the web, unchanged.
//
// The purchase belongs to a Benthic account: the server gives the account's appAccountToken, StoreKit carries it in the
// transaction, and the server grants Benthic Bureau from the signed transaction (benthic-server task 585, `POST
// /v1/purchases/apple`) or from Apple's notification. Nothing here decides a right: the app reads it from the server afterwards.
import { deliverTransaction } from './benthic-plus-billing.js';

/** The Mac App Store's one-time purchase of Benthic Bureau (non-consumable). The server has the same id (`APPLE_DESKTOP_PRODUCT_ID`). */
export const DESKTOP_PRODUCT_ID = 'app.benthicdivelog.desktop';

/**
 * @typedef {import('./benthic-plus-billing.js').Billing} Billing
 * @typedef {{ status: 'purchased'|'unconfirmed'|'cancelled'|'failed'|'pending'|'unavailable'|'needsAccount'|'otherAccount' }} BuyResult
 *   `unconfirmed`: the App Store took the payment, but the server has not confirmed it yet (the app tells it again at the next start).
 * @typedef {{ status: 'restored'|'nothing'|'otherAccount'|'cancelled'|'failed'|'unavailable'|'needsAccount' }} RestoreResult
 */

/** The transactions of Benthic Bureau. @param {any} list @returns {import('benthic-core').StoreTransaction[]} */
const desktopOnly = (list) => (Array.isArray(list) ? list.filter((t) => t?.productId === DESKTOP_PRODUCT_ID) : []);

/**
 * The App Store's price of Benthic Bureau, in the store's currency and language (« 29,99 $ US »); null where there is no store
 * or it does not answer.
 * @param {Billing['store']} store
 * @returns {Promise<string|null>}
 */
export async function desktopStorePrice(store) {
  if (!store) return null;
  try {
    const answer = await store.storeProducts({ productIds: [DESKTOP_PRODUCT_ID] });
    const product = answer?.available ? answer.products?.find((p) => p?.id === DESKTOP_PRODUCT_ID) : null;
    return typeof product?.displayPrice === 'string' && product.displayPrice ? product.displayPrice : null;
  } catch {
    return null;
  }
}

/**
 * « Acheter Benthic Bureau » in the Mac App Store: the store's sheet with the account's appAccountToken, then the server is told.
 * When the signed transaction cannot be sent (no signed form, a network error), the purchase is still the account's: the App
 * Store's notification carries the same appAccountToken, so `waitForRight` asks the server until it shows the right.
 * @param {Billing} billing
 * @param {{ waitForRight?: () => Promise<boolean> }} [options]
 * @returns {Promise<BuyResult>}
 */
export async function buyDesktop(billing, { waitForRight = async () => false } = {}) {
  const { store, api, sessionToken } = billing;
  if (!store || !api) return { status: 'unavailable' };
  if (!sessionToken) return { status: 'needsAccount' };
  let appAccountToken;
  try {
    appAccountToken = await api.appleAccountToken(sessionToken);
  } catch {
    return { status: 'failed' };
  }
  let answer;
  try {
    answer = await store.storePurchase({ productId: DESKTOP_PRODUCT_ID, appAccountToken });
  } catch {
    return { status: 'failed' };
  }
  const action = answer?.action;
  if (action === 'unavailable' || action === 'cancelled' || action === 'pending') return { status: action };
  if (action !== 'purchased') return { status: 'failed' };
  if (answer.jws) {
    const r = await deliverTransaction(billing, answer);
    if (r.result === 'otherAccount') return { status: 'otherAccount' };
    if (r.result === 'accepted' && r.desktop) return { status: 'purchased' };
  }
  return (await waitForRight()) ? { status: 'purchased' } : { status: 'unconfirmed' };
}

/**
 * « Restaurer les achats » (the account menu, Mac App Store build only): the store's restore, then each Benthic Bureau the Apple
 * account holds goes to the server, which confirms it for this Benthic account.
 * @param {Billing} billing
 * @returns {Promise<RestoreResult>}
 */
export async function restoreDesktop(billing) {
  const { store, api, sessionToken } = billing;
  if (!store || !api) return { status: 'unavailable' };
  if (!sessionToken) return { status: 'needsAccount' };
  let answer;
  try {
    answer = await store.storeSync();
  } catch {
    return { status: 'failed' };
  }
  if (answer?.action === 'unavailable' || answer?.action === 'cancelled') return { status: answer.action };
  if (answer?.action !== 'done') return { status: 'failed' };
  const list = desktopOnly(answer.transactions);
  if (!list.length) return { status: 'nothing' };
  let other = false;
  for (const t of list) {
    const r = await deliverTransaction(billing, t);
    if (r.result === 'accepted' && r.desktop) return { status: 'restored' };
    if (r.result === 'otherAccount') other = true;
  }
  return { status: other ? 'otherAccount' : 'failed' };
}

/**
 * The silent check at every start (task 587, point 4): each Benthic Bureau the Apple account holds goes to the server, which keeps
 * a transaction once (sending one it has changes nothing). Shows nothing. Resolves whether the server confirmed one.
 * @param {Billing} billing
 * @returns {Promise<boolean>}
 */
export async function reportDesktopPurchases(billing) {
  const { store, api, sessionToken } = billing;
  if (!store || !api || !sessionToken) return false;
  let list;
  try {
    list = desktopOnly((await store.storeUnfinished())?.transactions);
  } catch {
    return false;
  }
  let confirmed = false;
  for (const t of list) {
    if (!t.jws) continue;
    const r = await deliverTransaction(billing, t);
    if (r.result === 'accepted' && r.desktop) confirmed = true;
  }
  return confirmed;
}

/**
 * Asks `check` every `every` ms, at most `tries` times, until it says yes (the server's App Store notification may take a moment).
 * @param {() => Promise<boolean>} check
 * @param {{ tries?: number, every?: number, sleep?: (ms: number) => Promise<void> }} [options]
 */
export async function pollUntil(check, { tries = 20, every = 3000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let i = 0; i < tries; i++) {
    if (i) await sleep(every);
    try {
      if (await check()) return true;
    } catch {
      // A network error: ask again.
    }
  }
  return false;
}
