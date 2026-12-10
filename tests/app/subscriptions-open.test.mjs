// « Abonnements ouverts » (Christian, 10 December 2026; app/src/lib/subscriptions-open.js): while the console's switch is off, a
// subscribe action shows « Option non disponible pendant les tests bêta. » and starts neither the sign-in nor the store's sheet.
// Only an answer of the server that says true opens them; offline, an error, an older server or no answer is closed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SUBSCRIPTIONS_OPEN_KEY, cachedSubscriptionsOpen, mayStartPurchase, refreshSubscriptionsOpen,
} from '../../app/src/lib/subscriptions-open.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

function memoryStore() {
  const values = new Map();
  return { values, getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)) };
}
const api = (answer) => ({ calls: 0, async config() { this.calls++; if (answer instanceof Error) throw answer; return answer; } });

test('open: the server says true, the purchase may start, the answer is kept on the device', async () => {
  const store = memoryStore();
  let shown = 0;
  assert.equal(await mayStartPurchase(api({ subscriptionsOpen: true }), () => shown++, { store }), true);
  assert.equal(shown, 0);
  assert.equal(store.values.get(SUBSCRIPTIONS_OPEN_KEY), 'true');
  assert.equal(cachedSubscriptionsOpen(store), true);
});

test('closed: the server says false, the message is shown and nothing else starts', async () => {
  const store = memoryStore();
  store.setItem(SUBSCRIPTIONS_OPEN_KEY, 'true');
  let shown = 0;
  assert.equal(await mayStartPurchase(api({ subscriptionsOpen: false }), () => shown++, { store }), false);
  assert.equal(shown, 1);
  assert.equal(store.values.get(SUBSCRIPTIONS_OPEN_KEY), 'false');
});

test('offline or a server error: closed, even when the device kept « open » before', async () => {
  for (const failure of [Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' }), Object.assign(new Error('SERVER_ERROR'), { status: 500 })]) {
    const store = memoryStore();
    store.setItem(SUBSCRIPTIONS_OPEN_KEY, 'true');
    let shown = 0;
    assert.equal(await mayStartPurchase(api(failure), () => shown++, { store }), false);
    assert.equal(shown, 1);
    assert.equal(cachedSubscriptionsOpen(store), false);
  }
});

test('an older server (no route), a malformed answer or a truthy non-boolean: closed', async () => {
  for (const answer of [{}, null, { subscriptionsOpen: 'true' }, { subscriptionsOpen: 1 }, Object.assign(new Error('NOT_FOUND'), { status: 404 })]) {
    assert.equal(await refreshSubscriptionsOpen(api(answer), { store: memoryStore() }), false, JSON.stringify(answer));
  }
});

test('no answer within the wait: closed, without waiting for the network\'s own timeout', async () => {
  const slow = { config: () => new Promise((done) => setTimeout(() => done({ subscriptionsOpen: true }), 2000)) };
  const start = Date.now();
  assert.equal(await refreshSubscriptionsOpen(slow, { store: memoryStore(), waitMs: 50 }), false);
  assert.ok(Date.now() - start < 1000);
});

test('nothing kept on the device yet: closed', () => {
  assert.equal(cachedSubscriptionsOpen(memoryStore()), false);
});

test('every start of a store purchase asks first; « Restaurer les achats » does not', () => {
  const offer = read('app/src/components/FirstLaunchBenthicPlus.svelte');
  const subscribe = offer.slice(offer.indexOf('async function subscribe()'), offer.indexOf('async function restore()'));
  const restore = offer.slice(offer.indexOf('async function restore()'), offer.indexOf('async function afterPurchase('));
  assert.ok(subscribe.indexOf('subscriptionsOpenHere()') > 0 && subscribe.indexOf('subscriptionsOpenHere()') < subscribe.indexOf('purchaseSubscription('),
    'the offer\'s « S’abonner » asks before the store\'s sheet (and before the simulated purchase)');
  assert.ok(subscribe.indexOf('subscriptionsOpenHere()') < subscribe.indexOf('subscribePending'), 'before the development purchase too');
  assert.match(subscribe, /if \(!desktopApp\)/, 'not on the desktop, which sells nothing in the app');
  assert.doesNotMatch(restore, /subscriptionsOpenHere/);

  const direct = read('app/src/lib/subscribe-direct.js');
  const fromAccount = direct.slice(direct.indexOf('export async function subscribeFromAccount'), direct.indexOf('async function purchase()'));
  const gate = fromAccount.indexOf('subscriptionsOpenHere()');
  assert.ok(gate > fromAccount.indexOf("route === 'offer'"), 'the desktop\'s « S’abonner » (the offer) does not ask');
  assert.ok(gate < fromAccount.indexOf('openSignIn()') && gate < fromAccount.indexOf('purchase()'), 'the account sheet asks before the sign-in and the store\'s sheet');
  const afterSignIn = direct.slice(direct.indexOf('export async function purchaseAfterSignIn'));
  assert.ok(afterSignIn.indexOf('subscriptionsOpenHere()') < afterSignIn.indexOf('purchase()'), 'the purchase after the sign-in asks again');
});

test('the message, in every language of the app', () => {
  const texts = {
    fr: 'Option non disponible pendant les tests bêta.',
    en: 'Not available during the beta tests.',
    de: 'Während der Betatests nicht verfügbar.',
    es: 'No disponible durante las pruebas beta.',
  };
  for (const [lang, text] of Object.entries(texts)) {
    assert.equal(JSON.parse(read(`app/src/i18n/${lang}.json`)).benthicPlus.subscriptionsClosed, text, lang);
  }
  assert.match(read('app/src/lib/benthic-plus-purchase.js'), /showSnackbar\(t\('benthicPlus\.subscriptionsClosed'\)\)/);
});
