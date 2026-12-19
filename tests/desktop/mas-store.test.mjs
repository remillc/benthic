// The Mac App Store's purchase of Benthic Bureau in the main process (desktop/mas-store.cjs, tasks 2026-12-12-586 and 587):
// Electron's inAppPurchase and the StoreKit 2 helper are fakes here (StoreKit cannot run off a Mac with an Apple account).
// Run: node --test tests/desktop/mas-store.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createMasStore, setupMasStore, PAYMENT_CANCELLED } = require('../../desktop/mas-store.cjs');

const PRODUCT = 'app.benthicdivelog.desktop';
const TOKEN = '6f1c1c55-4c0e-4d43-9a63-3b2f4c2d9e10';
const timing = { purchase: 2000, restore: 200, restoreQuiet: 20, signedTries: 2, signedDelay: 5 };

/** Electron's inAppPurchase: `answer(state)` is what the queue does after purchaseProduct. */
function fakeIap({ canPay = true, queued = true, answer = null, restored = [] } = {}) {
  const iap = new EventEmitter();
  Object.assign(iap, {
    calls: { purchase: [], finished: [], restore: 0 },
    canMakePayments: () => canPay,
    getProducts: async (ids) => ids.map((id) => ({ productIdentifier: id, formattedPrice: '29,99 $ US', localizedTitle: 'Benthic Bureau', price: 29.99 })),
    purchaseProduct: async (id, opts) => {
      iap.calls.purchase.push({ id, opts });
      if (queued && answer) setTimeout(() => iap.emit('transactions-updated', {}, [{ transactionIdentifier: '', transactionState: 'purchasing', payment: { productIdentifier: id } }, { payment: { productIdentifier: id }, ...answer }]), 5);
      return queued;
    },
    finishTransactionByDate: (date) => iap.calls.finished.push(date),
    restoreCompletedTransactions: () => {
      iap.calls.restore++;
      if (restored.length) setTimeout(() => iap.emit('transactions-updated', {}, restored), 5);
    },
  });
  return iap;
}

const signedTx = (id, extra = {}) => ({ transactionId: id, originalTransactionId: id, productId: PRODUCT, jws: `jws-${id}`, revoked: false, ...extra });

test('the price comes from the App Store, as the plugin contract has it', async () => {
  const store = createMasStore({ iap: fakeIap(), helper: null });
  assert.deepEqual(await store.products({ productIds: [PRODUCT] }), { available: true, products: [{ id: PRODUCT, displayPrice: '29,99 $ US', displayName: 'Benthic Bureau' }] });
  assert.deepEqual(await createMasStore({ iap: fakeIap({ canPay: false }) }).products({ productIds: [PRODUCT] }), { available: false, products: [] });
});

test('a purchase carries the account token as applicationUsername and comes back signed, not finished', async () => {
  const iap = fakeIap({ answer: { transactionIdentifier: '2000001', originalTransactionIdentifier: '2000001', transactionDate: 'D1', transactionState: 'purchased' } });
  const helperCalls = [];
  const helper = async (args) => (helperCalls.push(args), { transactions: [signedTx('1999999', { revoked: true }), signedTx('2000001')] });
  const store = createMasStore({ iap, helper, timing });
  const r = await store.purchase({ productId: PRODUCT, appAccountToken: TOKEN });
  assert.deepEqual(r, { action: 'purchased', transactionId: '2000001', originalTransactionId: '2000001', productId: PRODUCT, jws: 'jws-2000001' });
  assert.deepEqual(iap.calls.purchase, [{ id: PRODUCT, opts: { quantity: 1, username: TOKEN } }]);
  assert.deepEqual(helperCalls, [['all', PRODUCT]]);
  assert.deepEqual(iap.calls.finished, [], 'finished only once the server answered');
  assert.deepEqual(await store.finish({ transactionId: '2000001' }), { finished: true });
  assert.deepEqual(iap.calls.finished, ['D1']);
  assert.deepEqual(await store.finish({ transactionId: '2000001' }), { finished: false });
});

test('without the helper (or when it fails) a purchase still answers purchased, with an empty jws', async () => {
  const answer = { transactionIdentifier: '7', transactionDate: 'D7', transactionState: 'purchased' };
  let r = await createMasStore({ iap: fakeIap({ answer }), helper: null, timing }).purchase({ productId: PRODUCT, appAccountToken: TOKEN });
  assert.equal(r.action, 'purchased');
  assert.equal(r.jws, '');
  r = await createMasStore({ iap: fakeIap({ answer }), helper: async () => { throw new Error('no StoreKit'); }, timing }).purchase({ productId: PRODUCT, appAccountToken: TOKEN });
  assert.equal(r.jws, '');
});

test('cancelled, failed, deferred and not queued', async () => {
  const run = (answer, opts = {}) => createMasStore({ iap: fakeIap({ answer, ...opts }), helper: null, timing }).purchase({ productId: PRODUCT, appAccountToken: TOKEN });
  assert.deepEqual(await run({ transactionIdentifier: '', transactionDate: 'D', transactionState: 'failed', errorCode: PAYMENT_CANCELLED }), { action: 'cancelled' });
  assert.deepEqual(await run({ transactionIdentifier: '', transactionDate: 'D', transactionState: 'failed', errorCode: 0, errorMessage: 'network' }), { action: 'failed', message: 'network' });
  assert.deepEqual(await run({ transactionIdentifier: '', transactionState: 'deferred' }), { action: 'pending' });
  assert.deepEqual(await run(null, { queued: false }), { action: 'unavailable' });
  assert.deepEqual(await run(null, { canPay: false }), { action: 'unavailable' });
  await assert.rejects(() => createMasStore({ iap: fakeIap() }).purchase({ productId: PRODUCT, appAccountToken: 'me@example.com' }), /BAD_ARGUMENT/);
});

test('a failed transaction is finished at once, so that StoreKit does not offer it at every launch', async () => {
  const iap = fakeIap({ answer: { transactionIdentifier: '', transactionDate: 'DF', transactionState: 'failed', errorCode: PAYMENT_CANCELLED } });
  await createMasStore({ iap, helper: null, timing }).purchase({ productId: PRODUCT, appAccountToken: TOKEN });
  assert.deepEqual(iap.calls.finished, ['DF']);
});

test('restore: the queue restores, then the helper says what the Apple account holds (refunded ones left out)', async () => {
  const iap = fakeIap({ restored: [{ transactionIdentifier: '9', originalTransactionIdentifier: '1', transactionDate: 'D9', transactionState: 'restored', payment: { productIdentifier: PRODUCT } }] });
  const helper = async (args) => (assert.deepEqual(args, ['entitlements']), { transactions: [signedTx('1'), signedTx('5', { revoked: true })] });
  const store = createMasStore({ iap, helper, timing });
  assert.deepEqual(await store.sync(), { action: 'done', transactions: [{ transactionId: '1', originalTransactionId: '1', productId: PRODUCT, jws: 'jws-1' }] });
  assert.equal(iap.calls.restore, 1);
  assert.deepEqual(await store.finish({ transactionId: '9' }), { finished: true }, 'the restored queue transaction can be finished');
  assert.deepEqual(await createMasStore({ iap: fakeIap(), helper: null, timing }).sync(), { action: 'unavailable' });
  assert.equal((await createMasStore({ iap: fakeIap(), helper: async () => { throw new Error('x'); }, timing }).sync()).action, 'failed');
});

test('the silent check reads the current entitlements; a failing helper gives none', async () => {
  const store = createMasStore({ iap: fakeIap(), helper: async () => ({ transactions: [signedTx('3')] }), timing });
  assert.deepEqual(await store.current(), { transactions: [{ transactionId: '3', originalTransactionId: '3', productId: PRODUCT, jws: 'jws-3' }] });
  assert.deepEqual(await createMasStore({ iap: fakeIap(), helper: async () => { throw new Error('x'); } }).current(), { transactions: [] });
});

test('bc:store answers { ok, value } and refuses an unknown operation', async () => {
  const handlers = new Map();
  setupMasStore({ ipcMain: { handle: (c, f) => handlers.set(c, f) }, store: createMasStore({ iap: fakeIap(), helper: null }), log: () => {} });
  const call = handlers.get('bc:store');
  assert.deepEqual(await call({}, 'products', { productIds: [PRODUCT] }), { ok: true, value: { available: true, products: [{ id: PRODUCT, displayPrice: '29,99 $ US', displayName: 'Benthic Bureau' }] } });
  assert.equal((await call({}, 'toString')).ok, false);
  assert.equal((await call({}, 'purchase', { productId: PRODUCT, appAccountToken: 'x' })).ok, false);
});

test('the Mac App Store build only: the main process sets it up under process.mas, the preload exposes it only then', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  assert.match(read('desktop/main.cjs'), /if \(process\.mas\) \{[\s\S]{0,600}setupMasStore/);
  assert.match(read('desktop/preload.cjs'), /store: mas === true \?/);
  assert.match(read('desktop/bridge.cjs'), /platform: process\.platform, mas,/);
});
