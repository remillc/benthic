// Benthic+ bought in the store (app/src/lib/benthic-plus-billing.js): the App Store purchase, the restore and the delivery of
// unfinished transactions, with a fake store and a fake server. A transaction is finished only after the server accepted it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  APPLE_PLUS_PRODUCT_ID, PLUS_LIFETIME_DESKTOP_PRODUCT_ID, PLUS_LIFETIME_PRODUCT_ID, deliverUnfinished, lifetimeProductFor, offerSessionOf, purchaseSubscription, rememberOfferSession, restorePurchases, storePrice,
} from '../../app/src/lib/benthic-plus-billing.js';

const TOKEN = '3f0e8c4a-6a3b-4f2e-9d55-0b7c1e2a9f10';
const tx = (id, productId = APPLE_PLUS_PRODUCT_ID) => ({ transactionId: id, originalTransactionId: '1000', productId, jws: `jws-${id}` });

/** A fake plugin: `answers` sets what each method answers; `calls` records them. */
function fakeStore(answers = {}) {
  const calls = { purchase: [], finish: [], sync: 0, unfinished: 0, products: [] };
  return {
    calls,
    async storeProducts(o) { calls.products.push(o); return answers.products ?? { available: true, products: [{ id: APPLE_PLUS_PRODUCT_ID, displayPrice: '12,99 $ US', displayName: 'Benthic+' }] }; },
    async storePurchase(o) { calls.purchase.push(o); if (answers.purchaseThrows) throw new Error('x'); return answers.purchase ?? { action: 'purchased', ...tx('2001') }; },
    async storeFinish(o) { calls.finish.push(o.transactionId); return { finished: true }; },
    async storeSync() { calls.sync++; return answers.sync ?? { action: 'done', transactions: [tx('2001')] }; },
    async storeUnfinished() { calls.unfinished++; return { transactions: answers.unfinished ?? [] }; },
  };
}

/** A fake server: `refuse` maps a JWS to an error code; `notSubscribed` makes it answer subscribed: false. */
function fakeApi({ refuse = {}, tokenFails = false, notSubscribed = false, session = null } = {}) {
  const calls = { token: [], purchases: [] };
  return {
    calls,
    async appleAccountToken(session) { calls.token.push(session); if (tokenFails) throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' }); return TOKEN; },
    async applePurchase(sessionToken, jws) {
      calls.purchases.push({ session: sessionToken, jws });
      if (refuse[jws]) throw Object.assign(new Error(refuse[jws]), { code: refuse[jws] });
      return { subscribed: !notSubscribed, endsOn: '2027-12-04', ...(session ? { session } : {}) };
    },
  };
}

test('no store (the desktop, a browser, Android without Google Play): every call answers unavailable, as before', async () => {
  assert.deepEqual(await purchaseSubscription(), { status: 'unavailable' });
  assert.deepEqual(await restorePurchases(), { status: 'unavailable' });
  assert.deepEqual(await purchaseSubscription({ api: fakeApi(), sessionToken: 's' }), { status: 'unavailable' });
  assert.equal(await storePrice(undefined), null);
  assert.deepEqual(await deliverUnfinished({ sessionToken: 's' }), { accepted: 0, subscribed: false });
  // A plugin that answers unavailable (Android, desktop.js) gives the same.
  const unavailable = fakeStore({ purchase: { action: 'unavailable' }, sync: { action: 'unavailable' }, products: { available: false, products: [] } });
  assert.deepEqual(await purchaseSubscription({ store: unavailable, api: fakeApi(), sessionToken: 's' }), { status: 'unavailable' });
  assert.deepEqual(await restorePurchases({ store: unavailable, api: fakeApi(), sessionToken: 's' }), { status: 'unavailable' });
  assert.equal(await storePrice(unavailable), null);
});

test('a purchase: the account token from the server in the purchase, the JWS to the server, then the transaction finished', async () => {
  const store = fakeStore();
  const api = fakeApi();
  const r = await purchaseSubscription({ store, api, sessionToken: 'sess' });
  assert.deepEqual(r, { status: 'purchased', endsOn: '2027-12-04' });
  assert.deepEqual(api.calls.token, ['sess']);
  assert.deepEqual(store.calls.purchase, [{ productId: 'app.benthicdivelog.plus.yearly', appAccountToken: TOKEN }]);
  assert.deepEqual(api.calls.purchases, [{ session: 'sess', jws: 'jws-2001' }]);
  assert.deepEqual(store.calls.finish, ['2001']);
});

test('the transaction is not finished when the server did not accept it', async () => {
  for (const [code, status] of [['PURCHASE_INVALID', 'failed'], ['UNREACHABLE', 'failed']]) {
    const store = fakeStore();
    const r = await purchaseSubscription({ store, api: fakeApi({ refuse: { 'jws-2001': code } }), sessionToken: 's' });
    assert.deepEqual(r, { status }, code);
    assert.deepEqual(store.calls.finish, [], `${code}: not finished`);
  }
});

test('a transaction bought for another Benthic account is finished once the server answered (it must not come back at every launch)', async () => {
  const store = fakeStore();
  assert.deepEqual(await purchaseSubscription({ store, api: fakeApi({ refuse: { 'jws-2001': 'PURCHASE_OTHER_ACCOUNT' } }), sessionToken: 's' }), { status: 'otherAccount' });
  assert.deepEqual(store.calls.finish, ['2001']);
});

test('the fresh session of a purchase that made the logbook is handed to the screen', async () => {
  const session = /** @type {any} */ ({ sessionToken: 'fresh', user: { email: 'a@b.c' }, repository: { url: 'u', branch: 'main' }, git: { username: 'g', token: 't' } });
  assert.deepEqual(await purchaseSubscription({ store: fakeStore(), api: fakeApi({ session }), sessionToken: 's' }), { status: 'purchased', endsOn: '2027-12-04', session });
  assert.deepEqual(await restorePurchases({ store: fakeStore(), api: fakeApi({ session }), sessionToken: 's' }), { status: 'purchased', endsOn: '2027-12-04', session });
  // The screens' handling of a store's answer is lib/benthic-plus-purchase.js (the offer and « S’abonner » of the account sheet).
  const screen = readFileSync(new URL('../../app/src/lib/benthic-plus-purchase.js', import.meta.url), 'utf8');
  assert.ok(screen.includes('const session = answer.session ?? offerSessionOf();'), 'the screen keeps the fresh session first');
});

test('cancelled, pending, a store error and no session: nothing sent, nothing finished', async () => {
  for (const action of ['cancelled', 'pending']) {
    const store = fakeStore({ purchase: { action } });
    const api = fakeApi();
    assert.deepEqual(await purchaseSubscription({ store, api, sessionToken: 's' }), { status: action });
    assert.equal(api.calls.purchases.length, 0);
    assert.equal(store.calls.finish.length, 0);
  }
  assert.deepEqual(await purchaseSubscription({ store: fakeStore({ purchase: { action: 'failed', message: 'x' } }), api: fakeApi(), sessionToken: 's' }), { status: 'failed' });
  assert.deepEqual(await purchaseSubscription({ store: fakeStore({ purchaseThrows: true }), api: fakeApi(), sessionToken: 's' }), { status: 'failed' });
  const store = fakeStore();
  assert.deepEqual(await purchaseSubscription({ store, api: fakeApi(), sessionToken: null }), { status: 'needsAccount' });
  assert.equal(store.calls.purchase.length, 0, 'nothing bought without an account');
  const noToken = fakeStore();
  assert.deepEqual(await purchaseSubscription({ store: noToken, api: fakeApi({ tokenFails: true }), sessionToken: 's' }), { status: 'failed' });
  assert.equal(noToken.calls.purchase.length, 0, 'nothing bought without the account token');
});

test('restore: each Benthic+ subscription to the server, finished once accepted', async () => {
  let store = fakeStore({ sync: { action: 'done', transactions: [tx('3001'), tx('9', 'other.product')] } });
  let api = fakeApi();
  assert.deepEqual(await restorePurchases({ store, api, sessionToken: 's' }), { status: 'purchased', endsOn: '2027-12-04' });
  assert.deepEqual(api.calls.purchases.map((p) => p.jws), ['jws-3001'], 'only the Benthic+ product is sent');
  assert.deepEqual(store.calls.finish, ['3001']);

  store = fakeStore({ sync: { action: 'done', transactions: [] } });
  assert.deepEqual(await restorePurchases({ store, api: fakeApi(), sessionToken: 's' }), { status: 'nothing' });
  store = fakeStore({ sync: { action: 'cancelled' } });
  assert.deepEqual(await restorePurchases({ store, api: fakeApi(), sessionToken: 's' }), { status: 'cancelled' });
  store = fakeStore();
  assert.deepEqual(await restorePurchases({ store, api: fakeApi({ refuse: { 'jws-2001': 'PURCHASE_OTHER_ACCOUNT' } }), sessionToken: 's' }), { status: 'otherAccount' });
  assert.deepEqual(store.calls.finish, ['2001'], 'finished: the server answered for another account');
  store = fakeStore();
  assert.deepEqual(await restorePurchases({ store, api: fakeApi({ notSubscribed: true }), sessionToken: 's' }), { status: 'nothing' }, 'an expired subscription restores nothing');
  assert.deepEqual(await restorePurchases({ store: fakeStore(), api: fakeApi(), sessionToken: '' }), { status: 'needsAccount' });
});

test('launch: the unfinished transactions go to the server; the refused ones stay unfinished', async () => {
  const store = fakeStore({ unfinished: [tx('4001'), tx('4002'), tx('5', 'other.product')] });
  const api = fakeApi({ refuse: { 'jws-4002': 'UNREACHABLE' } });
  assert.deepEqual(await deliverUnfinished({ store, api, sessionToken: 's' }), { accepted: 1, subscribed: true });
  assert.deepEqual(store.calls.finish, ['4001']);
  // A transaction handed over while the app runs (the event storeTransaction).
  const again = fakeStore();
  assert.deepEqual(await deliverUnfinished({ store: again, api: fakeApi(), sessionToken: 's' }, [tx('6001')]), { accepted: 1, subscribed: true });
  assert.equal(again.calls.unfinished, 0);
  // Without a session nothing is sent (signed out): StoreKit keeps them for later.
  const signedOut = fakeStore({ unfinished: [tx('7001')] });
  assert.deepEqual(await deliverUnfinished({ store: signedOut, api: fakeApi(), sessionToken: null }), { accepted: 0, subscribed: false });
  assert.equal(signedOut.calls.unfinished, 0);
});

test('the store price for the offer, null when the store does not know the product', async () => {
  assert.equal(await storePrice(fakeStore()), '12,99 $ US');
  assert.equal(await storePrice(fakeStore({ products: { available: true, products: [] } })), null);
  assert.equal(await storePrice({ ...fakeStore(), storeProducts: async () => { throw new Error('offline'); } }), null);
});

test('the offer session is kept in memory only, and forgotten', () => {
  const session = /** @type {any} */ ({ sessionToken: 'abc', user: { email: 'a@b.c' } });
  rememberOfferSession(session);
  assert.equal(offerSessionOf(), session);
  rememberOfferSession(null);
  assert.equal(offerSessionOf(), null);
});

const GTOKEN = '7c1d2e3f-0a1b-4c2d-8e3f-9a0b1c2d3e4f';
const gtx = (id, productId = APPLE_PLUS_PRODUCT_ID) => ({ transactionId: `pt-${id}`, originalTransactionId: `pt-${id}`, productId, jws: '', store: 'google', purchaseToken: `pt-${id}` });

/** A fake server for Google Play: `refuse` maps a purchase token to an error code; `pending` makes it answer pending. */
function fakeGoogleApi({ refuse = {}, pending = false } = {}) {
  const calls = { account: [], purchases: [] };
  return {
    calls,
    async appleAccountToken() { throw new Error('the App Store route is not for Google Play'); },
    async applePurchase() { throw new Error('the App Store route is not for Google Play'); },
    async googleAccountId(s) { calls.account.push(s); return GTOKEN; },
    async googlePurchase(s, token) {
      calls.purchases.push({ session: s, token });
      if (refuse[token]) throw Object.assign(new Error(refuse[token]), { code: refuse[token] });
      return pending ? { subscribed: false, endsOn: null, pending: true } : { subscribed: true, endsOn: '2027-12-04' };
    },
  };
}

test('Google Play: the obfuscated account id in the purchase, the purchase token to the server, then acknowledged', async () => {
  const store = fakeStore({ purchase: { action: 'purchased', ...gtx('1') } });
  const api = fakeGoogleApi();
  const r = await purchaseSubscription({ store, api, sessionToken: 'sess', storeName: 'google' });
  assert.deepEqual(r, { status: 'purchased', endsOn: '2027-12-04' });
  assert.deepEqual(api.calls.account, ['sess']);
  assert.deepEqual(store.calls.purchase, [{ productId: 'app.benthicdivelog.plus.yearly', appAccountToken: GTOKEN }]);
  assert.deepEqual(api.calls.purchases, [{ session: 'sess', token: 'pt-1' }]);
  assert.deepEqual(store.calls.finish, ['pt-1']);
});

test('Google Play: refused, pending, another account, no session', async () => {
  const bought = () => fakeStore({ purchase: { action: 'purchased', ...gtx('1') } });
  let store = bought();
  assert.deepEqual(await purchaseSubscription({ store, api: fakeGoogleApi({ refuse: { 'pt-1': 'PURCHASE_INVALID' } }), sessionToken: 's', storeName: 'google' }), { status: 'failed' });
  assert.deepEqual(store.calls.finish, [], 'a refused purchase is not acknowledged');
  store = bought();
  assert.deepEqual(await purchaseSubscription({ store, api: fakeGoogleApi({ pending: true }), sessionToken: 's', storeName: 'google' }), { status: 'pending' });
  assert.deepEqual(store.calls.finish, [], 'a payment still to clear is not acknowledged');
  store = bought();
  assert.deepEqual(await purchaseSubscription({ store, api: fakeGoogleApi({ refuse: { 'pt-1': 'PURCHASE_OTHER_ACCOUNT' } }), sessionToken: 's', storeName: 'google' }), { status: 'otherAccount' });
  assert.deepEqual(store.calls.finish, ['pt-1']);
  store = bought();
  assert.deepEqual(await purchaseSubscription({ store, api: fakeGoogleApi(), sessionToken: null, storeName: 'google' }), { status: 'needsAccount' });
  assert.equal(store.calls.purchase.length, 0);
  // An API without the Google routes buys nothing.
  assert.deepEqual(await purchaseSubscription({ store: bought(), api: fakeApi(), sessionToken: 's', storeName: 'google' }), { status: 'unavailable' });
});

test('Google Play: restore and the launch delivery send purchase tokens', async () => {
  let store = fakeStore({ sync: { action: 'done', transactions: [gtx('2'), gtx('9', 'other.product')] } });
  let api = fakeGoogleApi();
  assert.deepEqual(await restorePurchases({ store, api, sessionToken: 's', storeName: 'google' }), { status: 'purchased', endsOn: '2027-12-04' });
  assert.deepEqual(api.calls.purchases.map((p) => p.token), ['pt-2']);
  assert.deepEqual(store.calls.finish, ['pt-2']);
  store = fakeStore({ unfinished: [gtx('3'), gtx('4')] });
  api = fakeGoogleApi({ refuse: { 'pt-4': 'UNREACHABLE' } });
  assert.deepEqual(await deliverUnfinished({ store, api, sessionToken: 's', storeName: 'google' }), { accepted: 1, subscribed: true });
  assert.deepEqual(store.calls.finish, ['pt-3'], 'the refused one stays unacknowledged');
});

test('Google Play: the Android plugin, the server calls and the desktop answer', () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const kt = read('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/GooglePlayBilling.kt');
  assert.match(kt, /setObfuscatedAccountId/);
  assert.match(kt, /acknowledgePurchase/);
  assert.match(kt, /queryPurchasesAsync/);
  assert.match(kt, /queryProductDetailsAsync/);
  assert.match(read('plugins/benthic-core/android/build.gradle'), /com\.android\.billingclient:billing:9\.1\.0/);
  const desktop = read('plugins/benthic-core/desktop.js');
  // The desktop has no store: Benthic Desktop is sold on the web only.
  assert.match(desktop, /async storePurchase\(\) \{\s*return \{ action: 'unavailable' \};/);
  assert.match(desktop, /async storeUnfinished\(\) \{\s*return \{ transactions: \[] \};/);
  const serverApi = read('app/src/lib/server-api.js');
  assert.match(serverApi, new RegExp('/v1/purchases/google/token'));
  assert.match(serverApi, new RegExp("'/v1/purchases/google'"));
});

test('the plugin contract has the store methods on every platform', () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const api = read('plugins/benthic-core/core-api.js');
  const desktop = read('plugins/benthic-core/desktop.js');
  const kotlin = read('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt');
  const swift = read('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  for (const m of ['storeProducts', 'storePurchase', 'storeFinish', 'storeSync', 'storeUnfinished']) {
    assert.match(api, new RegExp(`\\* @property .*\\} ${m}\\n`), `core-api.js documents ${m}`);
    assert.match(api, new RegExp(`  ${m}: \\(`), `core-api.js maps ${m}`);
    assert.match(desktop, new RegExp(`  async ${m}\\(`), `desktop.js answers ${m}`);
    assert.match(kotlin, new RegExp(`fun ${m}\\(call: PluginCall\\)`), `Android answers ${m}`);
    assert.match(swift, new RegExp(`CAPPluginMethod\\(name: "${m}", returnType: CAPPluginReturnPromise\\)`), `iOS registers ${m}`);
    assert.match(swift, new RegExp(`@objc func ${m}\\(_ call: CAPPluginCall\\)`), `iOS implements ${m}`);
  }
  const storeKit = read('plugins/benthic-core/ios/Plugin/StorePurchases.swift');
  assert.match(storeKit, /\.appAccountToken\(appAccountToken\)/, 'the purchase carries the account token');
  assert.match(storeKit, /Transaction\.updates/, 'Transaction.updates is listened to');
  assert.match(storeKit, /AppStore\.sync\(\)/, 'the restore calls AppStore.sync');
  const purchaseBody = storeKit.slice(storeKit.indexOf('func purchase('), storeKit.indexOf('func finish('));
  assert.ok(purchaseBody.length > 0 && !purchaseBody.includes('.finish()'), 'a purchase does not finish its transaction itself');
});

// Task 2026-12-22-648: Benthic+ for life, a one-time product next to the yearly subscription.
test('Benthic+ for life: bought like the subscription, with its own product id, and the server says lifetime', async () => {
  assert.equal(PLUS_LIFETIME_PRODUCT_ID, 'app.benthicdivelog.plus.lifetime');
  const store = fakeStore({ purchase: { action: 'purchased', ...tx('8001', PLUS_LIFETIME_PRODUCT_ID) } });
  const api = fakeApi();
  api.applePurchase = async (s, jws) => { api.calls.purchases.push({ session: s, jws }); return { subscribed: true, endsOn: null, lifetime: true }; };
  assert.deepEqual(await purchaseSubscription({ store, api, sessionToken: 's' }, PLUS_LIFETIME_PRODUCT_ID), { status: 'purchased', endsOn: null, lifetime: true });
  assert.deepEqual(store.calls.purchase, [{ productId: PLUS_LIFETIME_PRODUCT_ID, appAccountToken: TOKEN }]);
  assert.deepEqual(store.calls.finish, ['8001']);
});

test('Benthic+ for life on Google Play: the product id goes to the server with the purchase token', async () => {
  const store = fakeStore({ purchase: { action: 'purchased', ...gtx('9', PLUS_LIFETIME_PRODUCT_ID) } });
  const seen = [];
  const api = { ...fakeGoogleApi(), async googlePurchase(s, token, productId) { seen.push({ token, productId }); return { subscribed: true, endsOn: null, lifetime: true }; } };
  assert.deepEqual(await purchaseSubscription({ store, api, sessionToken: 's', storeName: 'google' }, PLUS_LIFETIME_PRODUCT_ID), { status: 'purchased', endsOn: null, lifetime: true });
  assert.deepEqual(seen, [{ token: 'pt-9', productId: PLUS_LIFETIME_PRODUCT_ID }]);
  // The yearly subscription is sent without a product id, as before.
  const yearly = fakeStore({ purchase: { action: 'purchased', ...gtx('10') } });
  const seenYearly = [];
  await purchaseSubscription({ store: yearly, api: { ...api, async googlePurchase(s, token, productId) { seenYearly.push(productId); return { subscribed: true, endsOn: '2027-12-04' }; } }, sessionToken: 's', storeName: 'google' });
  assert.deepEqual(seenYearly, [undefined]);
});

test('restore on a new device: Benthic+ for life is restored, and wins over a yearly subscription', async () => {
  const store = fakeStore({ sync: { action: 'done', transactions: [tx('3001'), tx('3002', PLUS_LIFETIME_PRODUCT_ID)] } });
  const api = fakeApi();
  api.applePurchase = async (s, jws) => (jws === 'jws-3002' ? { subscribed: true, endsOn: null, lifetime: true } : { subscribed: true, endsOn: '2027-12-04' });
  assert.deepEqual(await restorePurchases({ store, api, sessionToken: 's' }), { status: 'purchased', endsOn: null, lifetime: true });
  assert.deepEqual(store.calls.finish, ['3001', '3002']);
});

test('the store price of Benthic+ for life', async () => {
  const store = fakeStore({ products: { available: true, products: [{ id: PLUS_LIFETIME_PRODUCT_ID, displayPrice: '49,99 $ US' }] } });
  assert.equal(await storePrice(store, PLUS_LIFETIME_PRODUCT_ID), '49,99 $ US');
  assert.deepEqual(store.calls.products, [{ productIds: [PLUS_LIFETIME_PRODUCT_ID] }]);
});

// Task 2026-12-22-651: Benthic+ for life at 30 % off for Benthic Desktop buyers, a second product with the same right.
test('Benthic+ for life at 30 % off: its own product id, chosen only for a Benthic Desktop account', () => {
  assert.equal(PLUS_LIFETIME_DESKTOP_PRODUCT_ID, 'app.benthicdivelog.plus.lifetime.desktop');
  assert.equal(lifetimeProductFor(true), PLUS_LIFETIME_DESKTOP_PRODUCT_ID);
  assert.equal(lifetimeProductFor(false), PLUS_LIFETIME_PRODUCT_ID);
  assert.equal(lifetimeProductFor(undefined), PLUS_LIFETIME_PRODUCT_ID);
});

test('Benthic+ for life at 30 % off on Google Play: its product id goes to the server, the same lifetime answer', async () => {
  const store = fakeStore({ purchase: { action: 'purchased', ...gtx('11', PLUS_LIFETIME_DESKTOP_PRODUCT_ID) } });
  const seen = [];
  const api = { ...fakeGoogleApi(), async googlePurchase(s, token, productId) { seen.push({ token, productId }); return { subscribed: true, endsOn: null, lifetime: true }; } };
  assert.deepEqual(await purchaseSubscription({ store, api, sessionToken: 's', storeName: 'google' }, PLUS_LIFETIME_DESKTOP_PRODUCT_ID), { status: 'purchased', endsOn: null, lifetime: true });
  assert.deepEqual(seen, [{ token: 'pt-11', productId: PLUS_LIFETIME_DESKTOP_PRODUCT_ID }]);
  assert.deepEqual(store.calls.purchase.map((p) => p.productId), [PLUS_LIFETIME_DESKTOP_PRODUCT_ID]);
});

test('Benthic+ for life at 30 % off refused (NOT_ELIGIBLE): failed; finished on the App Store, left unacknowledged on Google Play', async () => {
  const notEligible = () => Object.assign(new Error('not eligible'), { code: 'NOT_ELIGIBLE' });
  const apple = fakeStore({ purchase: { action: 'purchased', ...tx('8101', PLUS_LIFETIME_DESKTOP_PRODUCT_ID) } });
  const api = fakeApi();
  api.applePurchase = async () => { throw notEligible(); };
  assert.deepEqual(await purchaseSubscription({ store: apple, api, sessionToken: 's' }, PLUS_LIFETIME_DESKTOP_PRODUCT_ID), { status: 'failed' });
  assert.deepEqual(apple.calls.finish, ['8101']);
  const google = fakeStore({ purchase: { action: 'purchased', ...gtx('12', PLUS_LIFETIME_DESKTOP_PRODUCT_ID) } });
  const gapi = { ...fakeGoogleApi(), async googlePurchase() { throw notEligible(); } };
  assert.deepEqual(await purchaseSubscription({ store: google, api: gapi, sessionToken: 's', storeName: 'google' }, PLUS_LIFETIME_DESKTOP_PRODUCT_ID), { status: 'failed' });
  assert.deepEqual(google.calls.finish, []);
});

test('restore: a Benthic+ for life bought at 30 % off is restored like the other', async () => {
  const store = fakeStore({ sync: { action: 'done', transactions: [tx('3101', PLUS_LIFETIME_DESKTOP_PRODUCT_ID)] } });
  const api = fakeApi();
  api.applePurchase = async () => ({ subscribed: true, endsOn: null, lifetime: true });
  assert.deepEqual(await restorePurchases({ store, api, sessionToken: 's' }), { status: 'purchased', endsOn: null, lifetime: true });
  assert.deepEqual(store.calls.finish, ['3101']);
});
