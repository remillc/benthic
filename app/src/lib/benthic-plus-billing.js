// @ts-check
// The calls that need a provider (task 2026-11-17-265): the sign-in with Google, the sign-in with Apple and the
// subscription bought from the store. Each is ONE function; the screens call these and nothing else. Nothing here reads or
// stores a secret.
//
// The store: the App Store on iPhone and iPad (StoreKit 2 through the plugin's store* methods). Google Play Billing is not
// wired yet: Android, the desktop and the browser have no store (`StoreBridge` absent, or its methods answer unavailable),
// and every store call answers `{ status: 'unavailable' }`. A Google Play bridge only has to answer the same methods.
// The right is never decided here: each transaction goes to the Benthic server, which verifies it (docs: benthic-server
// docs/app-store.md), and the transaction is finished only after the server accepted it.

/** The one Benthic+ product of the App Store (subscription group « Benthic+ »); the server has the same constant. */
export const APPLE_PLUS_PRODUCT_ID = 'app.benthicdivelog.plus.yearly';

/**
 * @typedef {{ status: 'unavailable' }
 *   | { status: 'cancelled' }
 *   | { status: 'failed' }
 *   | { status: 'signedIn', idToken: string, nonce?: string, authorizationCode?: string, name?: string }} ProviderSignIn
 * @typedef {{ status: 'unavailable' } | { status: 'cancelled' } | { status: 'pending' } | { status: 'needsAccount' }
 *   | { status: 'otherAccount' } | { status: 'nothing' } | { status: 'failed' }
 *   | { status: 'purchased', endsOn: string|null, session?: import('./server-api.js').ServerSession }} Purchase
 *   `session`: a fresh session the server made with the account's logbook, to keep instead of the one the purchase was made with.
 *   `pending`: waiting for an approval (Ask to Buy); `needsAccount`: no Benthic session to buy for; `otherAccount`: the
 *   store's subscription was bought for another Benthic account; `nothing`: a restore found no subscription.
 */

/**
 * The store's side, as the plugin answers it (plugins/benthic-core/core-api.js, store*). Absent where there is no store.
 * @typedef {{
 *   storeProducts: (o: { productIds: string[] }) => Promise<{ available: boolean, products: { id: string, displayPrice: string }[] }>,
 *   storePurchase: (o: { productId: string, appAccountToken: string }) => Promise<any>,
 *   storeFinish: (o: { transactionId: string }) => Promise<{ finished: boolean }>,
 *   storeSync: () => Promise<any>,
 *   storeUnfinished: () => Promise<{ transactions: import('benthic-core').StoreTransaction[] }>,
 * }} StoreBridge
 * @typedef {{
 *   appleAccountToken: (sessionToken: string) => Promise<string>,
 *   applePurchase: (sessionToken: string, signedTransaction: string) => Promise<{ subscribed: boolean, endsOn: string|null, session?: import('./server-api.js').ServerSession }>,
 * }} PurchaseApi
 * @typedef {{ store?: StoreBridge, api?: PurchaseApi, sessionToken?: string|null }} Billing
 *   `sessionToken`: the Benthic session the purchase is for (null: none).
 */

/**
 * « Continuer avec Google ». To wire: Google's official sign-in (Credential Manager on Android), then the ID token to
 * the server's sign-in call.
 * @returns {Promise<ProviderSignIn>}
 */
export async function signInWithGoogle() {
  return { status: 'unavailable' };
}

/**
 * « Continuer avec Apple »: Apple's sheet (the plugin's `appleSignIn`, iPhone and iPad), with the SHA-256 of a fresh nonce
 * in the request. The identity token, the raw nonce and the code then go to the server's sign-in call
 * (`server-api.js`, signInApple), which checks them. Without the plugin method (another platform) nothing is asked.
 * @param {((options: {nonceHash: string}) => Promise<import('benthic-core').AppleSignInResult>)} [appleSignIn]
 * @returns {Promise<ProviderSignIn>}
 */
export async function signInWithApple(appleSignIn) {
  if (!appleSignIn) return { status: 'unavailable' };
  const nonce = randomNonce();
  let answer;
  try {
    answer = await appleSignIn({ nonceHash: await sha256Hex(nonce) });
  } catch {
    return { status: 'failed' };
  }
  if (answer.action === 'cancelled' || answer.action === 'unavailable') return { status: answer.action };
  if (answer.action !== 'done' || !answer.identityToken) return { status: 'failed' };
  const name = [answer.givenName, answer.familyName].filter(Boolean).join(' ').trim();
  return { status: 'signedIn', idToken: answer.identityToken, nonce, authorizationCode: answer.authorizationCode || '', ...(name ? { name } : {}) };
}

/** 32 random bytes as hexadecimal: the nonce of one Apple request. */
function randomNonce() {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** @param {string} text */
async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The store's price of Benthic+, in the store's currency and language (« 14,99 $ US »), for the offer; null where there is
 * no store or it does not answer (the offer then shows its own text).
 * @param {StoreBridge|undefined} store
 * @returns {Promise<string|null>}
 */
export async function storePrice(store) {
  if (!store) return null;
  try {
    const answer = await store.storeProducts({ productIds: [APPLE_PLUS_PRODUCT_ID] });
    const product = answer?.available ? answer.products?.find((p) => p?.id === APPLE_PLUS_PRODUCT_ID) : null;
    return typeof product?.displayPrice === 'string' && product.displayPrice ? product.displayPrice : null;
  } catch {
    return null;
  }
}

/**
 * Sends one transaction to the server and finishes it once accepted. One bought for another Benthic account is finished too
 * (the server answered: it must not come back at every launch); a refused or failed one stays unfinished, so the store
 * offers it again at the next launch.
 * @param {Billing} billing
 * @param {import('benthic-core').StoreTransaction} transaction
 * @returns {Promise<{ result: 'accepted', subscribed: boolean, endsOn: string|null, session?: import('./server-api.js').ServerSession } | { result: 'otherAccount' } | { result: 'failed' }>}
 */
export async function deliverTransaction(billing, transaction) {
  const { store, api, sessionToken } = billing;
  if (!store || !api || !sessionToken || typeof transaction?.jws !== 'string' || !transaction.jws) return { result: 'failed' };
  let answer;
  try {
    answer = await api.applePurchase(sessionToken, transaction.jws);
  } catch (e) {
    if (/** @type {any} */ (e)?.code !== 'PURCHASE_OTHER_ACCOUNT') return { result: 'failed' };
    await finish(store, transaction);
    return { result: 'otherAccount' };
  }
  await finish(store, transaction);
  return { result: 'accepted', subscribed: answer.subscribed, endsOn: answer.endsOn, ...(answer.session ? { session: answer.session } : {}) };
}

/** @param {StoreBridge} store @param {import('benthic-core').StoreTransaction} transaction */
async function finish(store, transaction) {
  try {
    await store.storeFinish({ transactionId: String(transaction.transactionId) });
  } catch {
    // The server has answered: the store may offer it again later, and the server answers the same.
  }
}

/** The transactions of the Benthic+ product. @param {any} list @returns {import('benthic-core').StoreTransaction[]} */
const plusOnly = (list) => (Array.isArray(list) ? list.filter((t) => t?.productId === APPLE_PLUS_PRODUCT_ID) : []);

/**
 * Sends the store's unfinished transactions (a purchase the server had not accepted, a renewal, an approved Ask to Buy) to
 * the server: at launch, and when the store hands one over while the app runs (`transactions`).
 * @param {Billing} billing
 * @param {import('benthic-core').StoreTransaction[]} [transactions] the ones to send; default: the store's unfinished ones
 * @returns {Promise<{ accepted: number, subscribed: boolean }>}
 */
export async function deliverUnfinished(billing, transactions) {
  const out = { accepted: 0, subscribed: false };
  if (!billing.store || !billing.sessionToken) return out;
  let list = transactions;
  if (!list) {
    try {
      list = (await billing.store.storeUnfinished())?.transactions;
    } catch {
      return out;
    }
  }
  for (const t of plusOnly(list)) {
    const r = await deliverTransaction(billing, t);
    if (r.result === 'accepted') {
      out.accepted++;
      if (r.subscribed) out.subscribed = true;
    }
  }
  return out;
}

/**
 * « Restaurer les achats » (the App Store requires it on the offer): the store's restore, then each Benthic+ subscription
 * the person holds goes to the server, which confirms it for this account.
 * @param {Billing} [billing]
 * @returns {Promise<Purchase>}
 */
export async function restorePurchases(billing = {}) {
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
  const list = plusOnly(answer.transactions);
  if (!list.length) return { status: 'nothing' };
  let other = false;
  let failed = false;
  /** @type {string|null} */
  let endsOn = null;
  let subscribed = false;
  /** @type {import('./server-api.js').ServerSession|undefined} */
  let session;
  for (const t of list) {
    const r = await deliverTransaction(billing, t);
    if (r.result === 'accepted') {
      if (r.subscribed) subscribed = true;
      if (r.session) session = r.session;
      if (r.endsOn && (!endsOn || r.endsOn > endsOn)) endsOn = r.endsOn;
    } else if (r.result === 'otherAccount') other = true;
    else failed = true;
  }
  if (subscribed) return { status: 'purchased', endsOn, ...(session ? { session } : {}) };
  if (other) return { status: 'otherAccount' };
  return failed ? { status: 'failed' } : { status: 'nothing' };
}

/**
 * « S’abonner »: the store's purchase of the yearly subscription for the signed-in account (its appAccountToken comes from
 * the server), then the server confirms it from the signed transaction. Nothing is bought without a Benthic session.
 * @param {Billing} [billing]
 * @returns {Promise<Purchase>}
 */
export async function purchaseSubscription(billing = {}) {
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
    answer = await store.storePurchase({ productId: APPLE_PLUS_PRODUCT_ID, appAccountToken });
  } catch {
    return { status: 'failed' };
  }
  const action = answer?.action;
  if (action === 'unavailable' || action === 'cancelled' || action === 'pending') return { status: action };
  if (action !== 'purchased') return { status: 'failed' };
  const r = await deliverTransaction(billing, answer);
  if (r.result === 'otherAccount') return { status: 'otherAccount' };
  if (r.result !== 'accepted' || !r.subscribed) return { status: 'failed' };
  return { status: 'purchased', endsOn: r.endsOn, ...(r.session ? { session: r.session } : {}) };
}

// The session of an account that signed in and was sent to the offer (not subscribed): kept in memory only, so that
// « S’abonner » buys for it; nothing of it is saved on the device until the purchase is confirmed (task 2026-11-17-265).
/** @type {import('./server-api.js').ServerSession|null} */
let offerSession = null;

/** Remembers (or forgets, with null) the session the offer buys for. @param {import('./server-api.js').ServerSession|null} session */
export function rememberOfferSession(session) {
  offerSession = session ?? null;
}

/** The session the offer buys for, if a sign-in left one. */
export function offerSessionOf() {
  return offerSession;
}
