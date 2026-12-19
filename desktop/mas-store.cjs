// SPDX-License-Identifier: GPL-2.0
// Benthic Bureau bought in the Mac App Store (tasks 2026-12-12-586 and 2026-12-12-587), Mac App Store build only (`process.mas`).
//
// The purchase, the restore and the price go through Electron's `inAppPurchase` (StoreKit's payment queue, in this process, so
// the purchase sheet belongs to the app). The account's appAccountToken (a UUID from the Benthic server) is the payment's
// `applicationUsername`: StoreKit copies a UUID there into the transaction's `appAccountToken`, which the server reads.
//
// The Benthic server checks a transaction only from its signed form, StoreKit 2's `jwsRepresentation` (server task 585,
// `POST /v1/purchases/apple`), which Electron's API does not give. A small Swift program in the app bundle reads it:
// `Contents/MacOS/benthic-storekit` (desktop/mas/storekit/BenthicStoreKit.swift), one command per run, JSON on stdout. Without it, or when
// it fails, a purchase still answers `purchased` with an empty `jws`: the app then waits for the server's App Store
// notification, which carries the same appAccountToken (lib/desktop-store.js).
//
// The renderer reaches this through `bc:store` (preload.cjs `store`, plugins/benthic-core/desktop.js store*), with the
// answers of the plugin's contract (core-api.js, StorePurchaseResult and StoreTransaction). Electron's `inAppPurchase` and the
// helper are passed in, so that tests/desktop/mas-store.test.mjs runs this with fakes.
'use strict';

const { execFile } = require('node:child_process');

/** SKErrorPaymentCancelled: the diver closed the sheet. */
const PAYMENT_CANCELLED = 2;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @typedef {{ transactionIdentifier: string, originalTransactionIdentifier?: string, transactionDate?: string,
 *   transactionState: string, errorCode?: number, errorMessage?: string, payment?: { productIdentifier?: string } }} QueueTransaction
 * @typedef {{ transactionId: string, originalTransactionId: string, productId: string, jws: string, revoked?: boolean }} SignedTransaction
 * @typedef {(args: string[]) => Promise<{ transactions: SignedTransaction[] }>} Helper
 */

/**
 * Runs the StoreKit 2 helper once: `entitlements` (what the Apple account holds now) or `all` (every transaction, refunded
 * ones included). Rejects when it is missing, fails, or takes more than `timeout` ms.
 * @param {string} file the helper's path
 * @param {number} [timeout]
 * @returns {Helper}
 */
function helperAt(file, timeout = 30000) {
  return (args) => new Promise((resolve, reject) => {
    execFile(file, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
      if (error) return reject(error);
      try {
        const data = JSON.parse(String(stdout));
        resolve({ transactions: Array.isArray(data?.transactions) ? data.transactions.filter(signed) : [] });
      } catch (e) {
        reject(e);
      }
    });
  });
}

/** @param {any} t @returns {t is SignedTransaction} */
const signed = (t) => !!t && typeof t.transactionId === 'string' && typeof t.productId === 'string' && typeof t.jws === 'string';

/**
 * @param {object} options
 * @param {any} options.iap Electron's `inAppPurchase` (an EventEmitter with getProducts, purchaseProduct, canMakePayments,
 *   restoreCompletedTransactions, finishTransactionByDate)
 * @param {Helper|null} [options.helper] the StoreKit 2 helper (null: none in this build)
 * @param {(line: string) => void} [options.log]
 * @param {{ purchase?: number, restore?: number, restoreQuiet?: number, signedTries?: number, signedDelay?: number }} [options.timing] ms
 */
function createMasStore({ iap, helper = null, log = () => {}, timing = {} }) {
  const purchaseTimeout = timing.purchase ?? 15 * 60 * 1000;
  const restoreTimeout = timing.restore ?? 20000;
  const restoreQuiet = timing.restoreQuiet ?? 3000;
  const signedTries = timing.signedTries ?? 4;
  const signedDelay = timing.signedDelay ?? 1500;
  /** The queue's transactions bought or restored and not finished yet: id -> transactionDate (finishTransactionByDate). */
  const unfinished = new Map();
  /** @type {Set<(t: QueueTransaction) => void>} */
  const waiters = new Set();

  // Apple asks for the queue to be watched from the launch on: a purchase that ended while the app was closed comes back here.
  iap.on('transactions-updated', (/** @type {any} */ _event, /** @type {QueueTransaction[]} */ list) => {
    for (const t of Array.isArray(list) ? list : []) {
      if ((t.transactionState === 'purchased' || t.transactionState === 'restored') && t.transactionIdentifier) unfinished.set(String(t.transactionIdentifier), String(t.transactionDate ?? ''));
      // A failed transaction is finished at once: StoreKit would offer it again at every launch.
      if (t.transactionState === 'failed' && t.transactionDate) finishByDate(String(t.transactionDate));
      for (const w of [...waiters]) w(t);
    }
  });

  /** @param {string} date */
  function finishByDate(date) {
    try {
      iap.finishTransactionByDate(date);
    } catch (e) {
      log(`finish: ${/** @type {any} */ (e)?.message ?? e}`);
    }
  }

  const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

  /**
   * The signed form of a queue transaction, from the helper; '' when there is none (no helper, or StoreKit 2 has not seen it yet).
   * @param {QueueTransaction} t
   * @param {string} productId
   */
  async function signedFor(t, productId) {
    if (!helper) return null;
    for (let i = 0; i < signedTries; i++) {
      try {
        const { transactions } = await helper(['all', productId]);
        const ids = [String(t.transactionIdentifier ?? ''), String(t.originalTransactionIdentifier ?? '')].filter(Boolean);
        const mine = transactions.filter((x) => x.productId === productId && !x.revoked);
        const found = mine.find((x) => ids.includes(x.transactionId) || ids.includes(x.originalTransactionId)) ?? mine[0];
        if (found) return found;
      } catch (e) {
        log(`storekit helper: ${/** @type {any} */ (e)?.message ?? e}`);
        return null;
      }
      await sleep(signedDelay);
    }
    return null;
  }

  /** @param {{ productIds?: string[] }} options */
  async function products(options) {
    const ids = Array.isArray(options?.productIds) ? options.productIds.filter((x) => typeof x === 'string' && x) : [];
    if (!ids.length || !iap.canMakePayments()) return { available: false, products: [] };
    const list = await iap.getProducts(ids);
    return {
      available: true,
      products: (Array.isArray(list) ? list : []).map((p) => ({ id: String(p.productIdentifier), displayPrice: String(p.formattedPrice ?? ''), displayName: String(p.localizedTitle ?? '') })),
    };
  }

  /** @param {{ productId?: string, appAccountToken?: string }} options */
  async function purchase(options) {
    const productId = String(options?.productId ?? '');
    const token = String(options?.appAccountToken ?? '');
    if (!productId || !UUID.test(token)) throw new Error('BAD_ARGUMENT: a product id and a UUID account token');
    if (!iap.canMakePayments()) return { action: 'unavailable' };
    /** @type {(t: QueueTransaction) => void} */
    let waiter = () => {};
    /** @type {Promise<QueueTransaction|null>} */
    const ended = new Promise((resolve) => {
      const timer = setTimeout(() => (waiters.delete(waiter), resolve(null)), purchaseTimeout);
      waiter = (t) => {
        if (t.payment?.productIdentifier !== productId || t.transactionState === 'purchasing') return;
        clearTimeout(timer);
        waiters.delete(waiter);
        resolve(t);
      };
      waiters.add(waiter);
    });
    let queued;
    try {
      queued = await iap.purchaseProduct(productId, { quantity: 1, username: token });
    } catch (e) {
      waiters.delete(waiter);
      return { action: 'failed', message: String(/** @type {any} */ (e)?.message ?? e) };
    }
    if (!queued) {
      waiters.delete(waiter);
      return { action: 'unavailable' };
    }
    const t = await ended;
    if (!t) return { action: 'failed', message: 'no answer from the App Store' };
    if (t.transactionState === 'deferred') return { action: 'pending' };
    if (t.transactionState === 'failed') return t.errorCode === PAYMENT_CANCELLED ? { action: 'cancelled' } : { action: 'failed', message: String(t.errorMessage ?? '') };
    const found = await signedFor(t, productId);
    return {
      action: 'purchased',
      transactionId: String(t.transactionIdentifier),
      originalTransactionId: String(t.originalTransactionIdentifier || t.transactionIdentifier),
      productId,
      jws: found?.jws ?? '',
    };
  }

  /** « Restaurer les achats »: the queue's restore (it may ask for the Apple account), then what StoreKit 2 says the account holds. */
  async function sync() {
    if (!helper) return { action: 'unavailable' };
    await new Promise((resolve) => {
      /** @type {ReturnType<typeof setTimeout>|undefined} */
      let quiet;
      const all = setTimeout(done, restoreTimeout);
      /** @param {QueueTransaction} t */
      const waiter = (t) => {
        if (t.transactionState !== 'restored') return;
        clearTimeout(quiet);
        quiet = setTimeout(done, restoreQuiet);
      };
      function done() {
        clearTimeout(quiet);
        clearTimeout(all);
        waiters.delete(waiter);
        resolve(null);
      }
      waiters.add(waiter);
      try {
        iap.restoreCompletedTransactions();
      } catch (e) {
        log(`restore: ${/** @type {any} */ (e)?.message ?? e}`);
        done();
      }
    });
    try {
      const { transactions } = await helper(['entitlements']);
      return { action: 'done', transactions: transactions.filter((t) => !t.revoked).map(plain) };
    } catch (e) {
      return { action: 'failed', message: String(/** @type {any} */ (e)?.message ?? e) };
    }
  }

  /**
   * The silent check at every start (task 587, point 4): what the Apple account holds now (StoreKit 2's current entitlements). The
   * server keeps each transaction once, so sending one it already has changes nothing.
   */
  async function current() {
    if (!helper) return { transactions: [] };
    try {
      const { transactions } = await helper(['entitlements']);
      return { transactions: transactions.filter((t) => !t.revoked).map(plain) };
    } catch (e) {
      log(`storekit helper: ${/** @type {any} */ (e)?.message ?? e}`);
      return { transactions: [] };
    }
  }

  /** Finishes a queue transaction once the server answered. @param {{ transactionId?: string }} options */
  async function finish(options) {
    const id = String(options?.transactionId ?? '');
    if (!unfinished.has(id)) return { finished: false };
    const date = /** @type {string} */ (unfinished.get(id));
    unfinished.delete(id);
    finishByDate(date);
    return { finished: true };
  }

  return { products, purchase, sync, current, finish };
}

/** @param {SignedTransaction} t */
const plain = (t) => ({ transactionId: t.transactionId, originalTransactionId: String(t.originalTransactionId ?? t.transactionId), productId: t.productId, jws: t.jws });

/**
 * `bc:store` for the renderer: { ok, value } or { ok: false, error }.
 * @param {{ ipcMain: any, store: ReturnType<typeof createMasStore>, log?: (line: string) => void }} options
 */
function setupMasStore({ ipcMain, store, log = (line) => console.error(`[store] ${line}`) }) {
  /** @type {Record<string, (options: any) => Promise<any>>} */
  const ops = { products: store.products, purchase: store.purchase, sync: store.sync, current: store.current, finish: store.finish };
  ipcMain.handle('bc:store', async (/** @type {any} */ _event, /** @type {string} */ op, /** @type {any} */ options) => {
    const run = Object.prototype.hasOwnProperty.call(ops, op) ? ops[op] : null;
    if (!run) return { ok: false, error: `unknown operation ${op}` };
    try {
      return { ok: true, value: await run(options) };
    } catch (e) {
      log(`${op}: ${/** @type {any} */ (e)?.message ?? e}`);
      return { ok: false, error: String(/** @type {any} */ (e)?.message ?? e) };
    }
  });
}

module.exports = { createMasStore, setupMasStore, helperAt, PAYMENT_CANCELLED };
