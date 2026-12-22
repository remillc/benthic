// @ts-check
// The calls that need a provider (task 2026-11-17-265): the sign-in with Google, the sign-in with Apple and the
// subscription bought from the store. Each is ONE function; the screens call these and nothing else. Nothing here reads or
// stores a secret.
//
// The store: the App Store on iPhone and iPad (StoreKit 2) and Google Play on Android (Play Billing Library), both through
// the plugin's same store* methods; `Billing.storeName` says which server route checks a purchase. The desktop and the
// browser have no store (`StoreBridge` absent), and every store call answers `{ status: 'unavailable' }`; so does an
// Android device without Google Play.
// The right is never decided here: each transaction goes to the Benthic server, which verifies it (docs: benthic-server
// docs/app-store.md, docs/google-play.md), and the transaction is finished (Google Play: acknowledged) only after the
// server accepted it.

/** The one Benthic+ product of the App Store (subscription group « Benthic+ ») and of Google Play (base plan « yearly »); the server has the same constant. */
export const APPLE_PLUS_PRODUCT_ID = 'app.benthicdivelog.plus.yearly';

/**
 * Benthic+ for life (task 2026-12-22-648): bought once, no renewal; a non-consumable of the App Store and a one-time product of
 * Google Play, same id in both; the server has the same constant (benthic-server docs/app-store.md, docs/google-play.md).
 */
export const PLUS_LIFETIME_PRODUCT_ID = 'app.benthicdivelog.plus.lifetime';

/**
 * Benthic+ for life at 30 % off, for an account that owns Benthic Desktop only (task 2026-12-22-651; GET /v1/account
 * `lifetimeDesktopDiscount`): a second non-consumable / one-time product that gives the same right and restores the same way. The
 * server refuses it for another account (403 NOT_ELIGIBLE).
 */
export const PLUS_LIFETIME_DESKTOP_PRODUCT_ID = 'app.benthicdivelog.plus.lifetime.desktop';

/** The products that give Benthic+ for life. */
export const PLUS_LIFETIME_PRODUCT_IDS = [PLUS_LIFETIME_PRODUCT_ID, PLUS_LIFETIME_DESKTOP_PRODUCT_ID];

/** The Benthic+ products. */
const PLUS_PRODUCTS = [APPLE_PLUS_PRODUCT_ID, ...PLUS_LIFETIME_PRODUCT_IDS];

/**
 * The lifetime product this account buys: the Benthic Desktop buyers' one when the server says the account may (`lifetimeDesktopDiscount`).
 * @param {boolean} [desktopDiscount]
 */
export const lifetimeProductFor = (desktopDiscount) => (desktopDiscount ? PLUS_LIFETIME_DESKTOP_PRODUCT_ID : PLUS_LIFETIME_PRODUCT_ID);

/**
 * @typedef {{ status: 'unavailable' }
 *   | { status: 'cancelled' }
 *   | { status: 'failed' }
 *   | { status: 'signedIn', idToken: string, nonce?: string, authorizationCode?: string, name?: string }} ProviderSignIn
 * @typedef {{ status: 'unavailable' } | { status: 'cancelled' } | { status: 'pending' } | { status: 'needsAccount' }
 *   | { status: 'otherAccount' } | { status: 'nothing' } | { status: 'failed' }
 *   | { status: 'purchased', endsOn: string|null, lifetime?: boolean, session?: import('./server-api.js').ServerSession }} Purchase
 *   `lifetime`: Benthic+ for life is what the server now grants (bought or restored).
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
 * @typedef {{ subscribed: boolean, endsOn: string|null, pending?: boolean, lifetime?: boolean, desktop?: boolean, session?: import('./server-api.js').ServerSession }} PurchaseAnswer
 * @typedef {{
 *   appleAccountToken: (sessionToken: string) => Promise<string>,
 *   applePurchase: (sessionToken: string, signedTransaction: string) => Promise<PurchaseAnswer>,
 *   googleAccountId?: (sessionToken: string) => Promise<string>,
 *   googlePurchase?: (sessionToken: string, purchaseToken: string, productId?: string) => Promise<PurchaseAnswer>,
 * }} PurchaseApi
 * @typedef {{ store?: StoreBridge, api?: PurchaseApi, sessionToken?: string|null, storeName?: 'apple'|'google' }} Billing
 *   `sessionToken`: the Benthic session the purchase is for (null: none). `storeName`: the store the bridge talks to
 *   ('apple' by default; 'google' on Android).
 */

/**
 * « Continuer avec Google »: Google's own sign-in (the plugin's `googleSignIn`: Credential Manager on Android, the system
 * web sign-in session on iPhone and iPad, the system browser on the desktop), with the server's single-use nonce in the
 * request (`issueNonce`; benthic-server security assessment of 6 December 2026, F3). The ID token and the raw nonce then go to
 * the server's sign-in call (`server-api.js`, signInGoogle), which checks them and burns the nonce. Without a bridge (a
 * platform or a build with no Google client configured: lib/provider-config.js) nothing is asked.
 * @param {((options: {nonce: string}) => Promise<import('benthic-core').GoogleSignInResult>)} [googleSignIn]
 * @param {IssueNonce} [issueNonce]
 * @returns {Promise<ProviderSignIn>}
 */
export async function signInWithGoogle(googleSignIn, issueNonce) {
  if (!googleSignIn) return { status: 'unavailable' };
  let nonce, answer;
  try {
    nonce = await nonceFor(issueNonce);
    answer = await googleSignIn({ nonce });
  } catch {
    return { status: 'failed' };
  }
  if (answer.action === 'cancelled' || answer.action === 'unavailable') return { status: answer.action };
  if (answer.action !== 'done' || !answer.idToken) return { status: 'failed' };
  const name = typeof answer.name === 'string' ? answer.name.trim() : '';
  return { status: 'signedIn', idToken: answer.idToken, nonce, ...(name ? { name } : {}) };
}

/**
 * « Continuer avec Apple »: Apple's sheet (the plugin's `appleSignIn`: iPhone and iPad; on Android and the desktop, Apple's
 * web page in the system browser, lib/provider-config.js), with the SHA-256 of the server's single-use nonce in the request
 * (`issueNonce`; benthic-server security assessment of 6 December 2026, F2). The identity token, the raw nonce and the code
 * then go to the server's sign-in call (`server-api.js`, signInApple), which checks them and burns the nonce.
 * Without the plugin method (no Services ID configured) nothing is asked.
 * @param {((options: {nonceHash: string}) => Promise<import('benthic-core').AppleSignInResult>)} [appleSignIn]
 * @param {IssueNonce} [issueNonce]
 * @returns {Promise<ProviderSignIn>}
 */
export async function signInWithApple(appleSignIn, issueNonce) {
  if (!appleSignIn) return { status: 'unavailable' };
  let nonce, answer;
  try {
    nonce = await nonceFor(issueNonce);
    answer = await appleSignIn({ nonceHash: await sha256Hex(nonce) });
  } catch {
    return { status: 'failed' };
  }
  if (answer.action === 'cancelled' || answer.action === 'unavailable') return { status: answer.action };
  if (answer.action !== 'done' || !answer.identityToken) return { status: 'failed' };
  const name = [answer.givenName, answer.familyName].filter(Boolean).join(' ').trim();
  return { status: 'signedIn', idToken: answer.identityToken, nonce, authorizationCode: answer.authorizationCode || '', ...(name ? { name } : {}) };
}

/**
 * The server's nonce for one sign-in (`server-api.js`, authNonce): a string, or null when the server is older and has no such
 * route; it throws when the server cannot be asked (the sign-in then fails, as it would on the server).
 * @typedef {() => Promise<string|null>} IssueNonce
 */

/**
 * The nonce of one sign-in: the server's, else (no issuer, or an older server: null) one made here, which such a server accepts.
 * @param {IssueNonce} [issueNonce]
 * @returns {Promise<string>}
 */
async function nonceFor(issueNonce) {
  const issued = issueNonce ? await issueNonce() : null;
  return issued ?? randomNonce();
}

/** 32 random bytes as hexadecimal: the nonce of one request when the server gives none. */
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
 * The store's price of Benthic+, in the store's currency and language (« 12,99 $ US »), for the offer; null where there is
 * no store or it does not answer (the offer then shows its own text). `productId`: the yearly subscription by default.
 * @param {StoreBridge|undefined} store
 * @param {string} [productId]
 * @returns {Promise<string|null>}
 */
export async function storePrice(store, productId = APPLE_PLUS_PRODUCT_ID) {
  if (!store) return null;
  try {
    const answer = await store.storeProducts({ productIds: [productId] });
    const product = answer?.available ? answer.products?.find((p) => p?.id === productId) : null;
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
 * @returns {Promise<{ result: 'accepted', subscribed: boolean, endsOn: string|null, lifetime?: boolean, desktop?: boolean, session?: import('./server-api.js').ServerSession } | { result: 'otherAccount' } | { result: 'pending' } | { result: 'failed' }>}
 *   A discounted lifetime purchase the server refused (NOT_ELIGIBLE: the account does not own Benthic Desktop) is 'failed'; on the App Store it
 *   is finished (it must not come back at every launch), on Google Play it is left unacknowledged (the server refunded it).
 */
export async function deliverTransaction(billing, transaction) {
  const { store, api, sessionToken } = billing;
  if (!store || !api || !sessionToken) return { result: 'failed' };
  const google = transaction?.store === 'google';
  const proof = google ? transaction?.purchaseToken : transaction?.jws;
  if (typeof proof !== 'string' || !proof || (google && typeof api.googlePurchase !== 'function')) return { result: 'failed' };
  let answer;
  try {
    answer = google ? await /** @type {NonNullable<PurchaseApi['googlePurchase']>} */ (api.googlePurchase)(sessionToken, proof, PLUS_LIFETIME_PRODUCT_IDS.includes(transaction.productId) ? transaction.productId : undefined) : await api.applePurchase(sessionToken, proof);
  } catch (e) {
    if (/** @type {any} */ (e)?.code === 'NOT_ELIGIBLE') {
      if (!google) await finish(store, transaction);
      return { result: 'failed' };
    }
    if (/** @type {any} */ (e)?.code !== 'PURCHASE_OTHER_ACCOUNT') return { result: 'failed' };
    await finish(store, transaction);
    return { result: 'otherAccount' };
  }
  // A payment still to clear (Google Play): nothing to finish yet; the server is told again once it is paid.
  if (answer.pending) return { result: 'pending' };
  await finish(store, transaction);
  return { result: 'accepted', subscribed: answer.subscribed, endsOn: answer.endsOn, ...(answer.lifetime ? { lifetime: true } : {}), ...(answer.session ? { session: answer.session } : {}) };
}

/** @param {StoreBridge} store @param {import('benthic-core').StoreTransaction} transaction */
async function finish(store, transaction) {
  try {
    await store.storeFinish({ transactionId: String(transaction.transactionId) });
  } catch {
    // The server has answered: the store may offer it again later, and the server answers the same.
  }
}

/** The transactions of the Benthic+ products (yearly and for life). @param {any} list @returns {import('benthic-core').StoreTransaction[]} */
const plusOnly = (list) => (Array.isArray(list) ? list.filter((t) => PLUS_PRODUCTS.includes(t?.productId)) : []);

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
 * « Restaurer les achats » (the App Store requires it on the offer): the store's restore (Google Play: queryPurchasesAsync),
 * then each Benthic+ subscription the person holds goes to the server, which confirms it for this account.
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
  let lifetime = false;
  /** @type {import('./server-api.js').ServerSession|undefined} */
  let session;
  for (const t of list) {
    const r = await deliverTransaction(billing, t);
    if (r.result === 'accepted') {
      if (r.subscribed) subscribed = true;
      if (r.lifetime) lifetime = true;
      if (r.session) session = r.session;
      if (r.endsOn && (!endsOn || r.endsOn > endsOn)) endsOn = r.endsOn;
    } else if (r.result === 'otherAccount') other = true;
    else if (r.result !== 'pending') failed = true;
  }
  if (subscribed) return lifetime ? { status: 'purchased', endsOn: null, lifetime: true, ...(session ? { session } : {}) } : { status: 'purchased', endsOn, ...(session ? { session } : {}) };
  if (other) return { status: 'otherAccount' };
  return failed ? { status: 'failed' } : { status: 'nothing' };
}

/**
 * « S’abonner »: the store's purchase of the yearly subscription for the signed-in account (its account token comes from
 * the server: the App Store's appAccountToken, Google Play's obfuscated account id), then the server confirms it from the
 * signed transaction or the purchase token. Nothing is bought without a Benthic session. `productId`: the yearly subscription by
 * default; PLUS_LIFETIME_PRODUCT_ID buys Benthic+ for life, the same way (task 2026-12-22-648), PLUS_LIFETIME_DESKTOP_PRODUCT_ID at 30 % off
 * for a Benthic Desktop buyer (task 2026-12-22-651, lifetimeProductFor).
 * @param {Billing} [billing]
 * @param {string} [productId]
 * @returns {Promise<Purchase>}
 */
export async function purchaseSubscription(billing = {}, productId = APPLE_PLUS_PRODUCT_ID) {
  const { store, api, sessionToken } = billing;
  if (!store || !api) return { status: 'unavailable' };
  if (!sessionToken) return { status: 'needsAccount' };
  const google = billing.storeName === 'google';
  if (google && typeof api.googleAccountId !== 'function') return { status: 'unavailable' };
  let appAccountToken;
  try {
    appAccountToken = google ? await /** @type {NonNullable<PurchaseApi['googleAccountId']>} */ (api.googleAccountId)(sessionToken) : await api.appleAccountToken(sessionToken);
  } catch {
    return { status: 'failed' };
  }
  let answer;
  try {
    answer = await store.storePurchase({ productId, appAccountToken });
  } catch {
    return { status: 'failed' };
  }
  const action = answer?.action;
  if (action === 'unavailable' || action === 'cancelled' || action === 'pending') return { status: action };
  if (action !== 'purchased') return { status: 'failed' };
  const r = await deliverTransaction(billing, answer);
  if (r.result === 'otherAccount') return { status: 'otherAccount' };
  if (r.result === 'pending') return { status: 'pending' };
  if (r.result !== 'accepted' || !r.subscribed) return { status: 'failed' };
  return { status: 'purchased', endsOn: r.endsOn, ...(r.lifetime ? { lifetime: true } : {}), ...(r.session ? { session: r.session } : {}) };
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
