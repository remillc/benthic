// Benthic Bureau bought in the Mac App Store (lib/desktop-store.js, tasks 2026-12-12-586 and 2026-12-12-587): the purchase for
// the signed-in account, the report to the server (benthic-server task 585), the restore and the silent check at start. The
// store and the server are fakes: StoreKit needs a Mac with an Apple account, which these tests never have.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { DESKTOP_PRODUCT_ID, buyDesktop, desktopStorePrice, pollUntil, reportDesktopPurchases, restoreDesktop } from '../../app/src/lib/desktop-store.js';

const TOKEN = '6f1c1c55-4c0e-4d43-9a63-3b2f4c2d9e10';
const tx = (id, productId = DESKTOP_PRODUCT_ID, jws = `jws-${id}`) => ({ transactionId: id, originalTransactionId: id, productId, jws });

function fakeStore(answers = {}) {
  const calls = { purchase: [], finish: [], sync: 0 };
  return {
    calls,
    async storeProducts(o) { return answers.products ?? { available: true, products: o.productIds.map((id) => ({ id, displayPrice: '29,99 $ US' })) }; },
    async storePurchase(o) { calls.purchase.push(o); if (answers.purchaseThrows) throw new Error('x'); return answers.purchase ?? { action: 'purchased', ...tx('2001') }; },
    async storeFinish(o) { calls.finish.push(o.transactionId); return { finished: true }; },
    async storeSync() { calls.sync++; return answers.sync ?? { action: 'done', transactions: [tx('2001')] }; },
    async storeUnfinished() { return answers.unfinished ?? { transactions: [tx('2001')] }; },
  };
}

/** The server: `refuse` maps a JWS to an error code; `notDesktop` answers as for a transaction that gives no right (refunded). */
function fakeApi({ refuse = {}, notDesktop = false } = {}) {
  const sent = [];
  return {
    sent,
    async appleAccountToken(s) { assert.equal(s, 's'); return TOKEN; },
    async applePurchase(s, jws) {
      sent.push(jws);
      if (refuse[jws]) throw Object.assign(new Error(refuse[jws]), { code: refuse[jws] });
      return { subscribed: false, endsOn: null, desktop: !notDesktop };
    },
  };
}

test('the price is the App Store\'s, never the app\'s; none without a store', async () => {
  assert.equal(await desktopStorePrice(fakeStore()), '29,99 $ US');
  assert.equal(await desktopStorePrice(fakeStore({ products: { available: false, products: [] } })), null);
  assert.equal(await desktopStorePrice(undefined), null);
});

test('a purchase: the account token in it, the signed transaction to the server, finished once accepted', async () => {
  const store = fakeStore();
  const api = fakeApi();
  assert.deepEqual(await buyDesktop({ store, api, sessionToken: 's' }), { status: 'purchased' });
  assert.deepEqual(store.calls.purchase, [{ productId: DESKTOP_PRODUCT_ID, appAccountToken: TOKEN }]);
  assert.deepEqual(api.sent, ['jws-2001']);
  assert.deepEqual(store.calls.finish, ['2001']);
});

test('nothing is bought without a Benthic session or a store', async () => {
  const store = fakeStore();
  assert.deepEqual(await buyDesktop({ store, api: fakeApi(), sessionToken: null }), { status: 'needsAccount' });
  assert.deepEqual(store.calls.purchase, []);
  assert.deepEqual(await buyDesktop({ api: fakeApi(), sessionToken: 's' }), { status: 'unavailable' });
});

test('cancelled, failed, pending: nothing sent, nothing finished', async () => {
  for (const [purchase, status] of [[{ action: 'cancelled' }, 'cancelled'], [{ action: 'failed', message: 'x' }, 'failed'], [{ action: 'pending' }, 'pending'], [{ action: 'unavailable' }, 'unavailable']]) {
    const store = fakeStore({ purchase });
    const api = fakeApi();
    assert.deepEqual(await buyDesktop({ store, api, sessionToken: 's' }), { status });
    assert.deepEqual(api.sent, []);
    assert.deepEqual(store.calls.finish, []);
  }
  assert.deepEqual(await buyDesktop({ store: fakeStore({ purchaseThrows: true }), api: fakeApi(), sessionToken: 's' }), { status: 'failed' });
});

test('no signed form, or the server not reached: the purchase waits for the server\'s notification', async () => {
  let asked = 0;
  const store = fakeStore({ purchase: { action: 'purchased', ...tx('2001', DESKTOP_PRODUCT_ID, '') } });
  assert.deepEqual(await buyDesktop({ store, api: fakeApi(), sessionToken: 's' }, { waitForRight: async () => (++asked, true) }), { status: 'purchased' });
  assert.equal(asked, 1);
  assert.deepEqual(await buyDesktop({ store, api: fakeApi(), sessionToken: 's' }, { waitForRight: async () => false }), { status: 'unconfirmed' });
  // The server refused it (a Sandbox transaction of an account not allowed to test, for instance): the notification is waited for too.
  assert.deepEqual(await buyDesktop({ store: fakeStore(), api: fakeApi({ refuse: { 'jws-2001': 'PURCHASE_INVALID' } }), sessionToken: 's' }), { status: 'unconfirmed' });
});

test('bought for another Benthic account: said, and the transaction finished', async () => {
  const store = fakeStore();
  assert.deepEqual(await buyDesktop({ store, api: fakeApi({ refuse: { 'jws-2001': 'PURCHASE_OTHER_ACCOUNT' } }), sessionToken: 's' }), { status: 'otherAccount' });
  assert.deepEqual(store.calls.finish, ['2001']);
});

test('restore: only Benthic Bureau goes to the server; nothing, another account, cancelled', async () => {
  const api = fakeApi();
  const store = fakeStore({ sync: { action: 'done', transactions: [tx('1', 'app.benthicdivelog.plus.yearly'), tx('2')] } });
  assert.deepEqual(await restoreDesktop({ store, api, sessionToken: 's' }), { status: 'restored' });
  assert.deepEqual(api.sent, ['jws-2']);
  assert.deepEqual(await restoreDesktop({ store: fakeStore({ sync: { action: 'done', transactions: [] } }), api, sessionToken: 's' }), { status: 'nothing' });
  assert.deepEqual(await restoreDesktop({ store: fakeStore(), api: fakeApi({ refuse: { 'jws-2001': 'PURCHASE_OTHER_ACCOUNT' } }), sessionToken: 's' }), { status: 'otherAccount' });
  assert.deepEqual(await restoreDesktop({ store: fakeStore({ sync: { action: 'cancelled' } }), api, sessionToken: 's' }), { status: 'cancelled' });
  assert.deepEqual(await restoreDesktop({ store: fakeStore(), api: fakeApi({ notDesktop: true }), sessionToken: 's' }), { status: 'failed' }, 'a refunded purchase restores nothing');
  assert.deepEqual(await restoreDesktop({ store: fakeStore(), api, sessionToken: '' }), { status: 'needsAccount' });
});

test('the silent check sends what the Apple account holds and shows nothing; a missing transaction is reported', async () => {
  const api = fakeApi();
  const store = fakeStore({ unfinished: { transactions: [tx('7'), tx('8', 'app.benthicdivelog.plus.yearly'), tx('9', DESKTOP_PRODUCT_ID, '')] } });
  assert.equal(await reportDesktopPurchases({ store, api, sessionToken: 's' }), true);
  assert.deepEqual(api.sent, ['jws-7'], 'only Benthic Bureau, only with a signed form');
  assert.equal(await reportDesktopPurchases({ store: fakeStore({ unfinished: { transactions: [] } }), api, sessionToken: 's' }), false);
  assert.equal(await reportDesktopPurchases({ store, api, sessionToken: null }), false);
});

test('pollUntil asks again until yes, at most the number of tries, through network errors', async () => {
  let n = 0;
  const sleep = async () => {};
  assert.equal(await pollUntil(async () => ++n === 3, { tries: 5, sleep }), true);
  assert.equal(n, 3);
  n = 0;
  assert.equal(await pollUntil(async () => { n++; throw new Error('offline'); }, { tries: 4, sleep }), false);
  assert.equal(n, 4);
});

test('the screens: the Mac App Store build buys in the App Store; every other build keeps the site', () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const activation = read('app/src/components/DesktopActivation.svelte');
  assert.match(activation, /\{#if desktopMas\}\s*<ReleaseChoiceRow icon="cart"[^>]*help=\{masBuyHelp\}[^>]*onclick=\{buyDesktopInStore\}/);
  assert.match(activation, /\{:else\}\s*<ReleaseChoiceRow icon="cart"[^>]*href=\{desktopPurchaseUrl\(\)\}/);
  assert.doesNotMatch(activation.replace(/\{#snippet buyRow[\s\S]*?\{\/snippet\}/, ''), /desktopPurchaseUrl\(\)/, 'every purchase row goes through the one snippet');
  const banner = read('app/src/components/DesktopAccessBanner.svelte');
  assert.match(banner, /\{#if !desktopMas\}\{' '\}<a class="bc-access-banner--link external" href=\{siteUrl\(currentLanguage\(\), 'compare'\)\}/);
  assert.equal((banner.match(/href=\{desktopPurchaseUrl\(\)\}/g) ?? []).length, 2);
  assert.equal((banner.match(/\{#if desktopMas\}/g) ?? []).length, 2, 'each purchase link of the band has its Mac App Store button');
  const menu = read('app/src/components/DesktopNoPlanAccount.svelte');
  assert.match(menu, /\{#if desktopMas\}[\s\S]*restoreDesktopPurchases[\s\S]*desktopPlan\.mas\.restore/);
});

test('texts in every language of the app', () => {
  const keys = ['restore', 'buyHelp', 'buyHelpNoPrice', 'failed', 'thanks', 'thanksLine', 'boughtTitle', 'boughtText', 'pending', 'otherAccount', 'unconfirmed', 'nothingToRestore', 'restoreFailed'];
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const mas = JSON.parse(readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8')).desktopPlan.mas;
    for (const k of keys) assert.ok(typeof mas?.[k] === 'string' && mas[k], `${lang} desktopPlan.mas.${k}`);
    assert.match(mas.buyHelp, /\{price\}/, `${lang}: the price is StoreKit's`);
    assert.match(mas.boughtText, /\{email\}/);
  }
  const fr = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8')).desktopPlan.mas;
  assert.equal(fr.failed, 'L’achat n’a pas abouti. Rien n’a été facturé.');
  assert.equal(fr.boughtTitle, 'Benthic Bureau est à vous');
});
