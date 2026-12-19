// @ts-check
// Benthic Bureau bought in the Mac App Store (tasks 2026-12-12-586 and 2026-12-12-587), the state and the actions of the screens:
// « Acheter Benthic Bureau » (« Pour commencer », « Aucun forfait actif », the read-only band), « Restaurer les achats » (the
// account menu), the price from StoreKit, « L’achat n’a pas abouti… », the « Benthic Bureau acheté » screen, and the silent
// check at every start. Only in the Mac App Store build (`window.benthicDesktop.mas`); everywhere else `desktopMas` is false and
// the purchase stays the site's page, unchanged. The rules are in lib/desktop-store.js.
import { BenthicCore } from 'benthic-core';
import { createServerApi } from './server-api.js';
import { serverTransport } from './server-transport.js';
import { serverUrl } from './server-url.js';
import { desktopApp } from './layout.svelte.js';
import { access, accessEnforced, accountChanged, checkDesktopAccess, startDesktopAccess } from './desktop-access.svelte.js';
import { rightFromOverview } from './desktop-access.js';
import { offerSessionOf, rememberOfferSession } from './benthic-plus-billing.js';
import { buyDesktop, desktopStorePrice, pollUntil, reportDesktopPurchases, restoreDesktop } from './desktop-store.js';
import { saveServerSession } from './desktop-activation.js';
import { flow, go } from './first-launch.svelte.js';
import { showSnackbar } from './snackbar.js';
import { t } from './i18n.js';

/** The Mac App Store build: Benthic Bureau is bought there, never on the site. */
export const desktopMas = desktopApp && /** @type {any} */ (globalThis).benthicDesktop?.mas === true;

export const masStore = $state({
  /** The App Store's price of Benthic Bureau (« 29,99 $ US »); '' until StoreKit answers (the screens then show the app's own). */
  price: '',
  /** The last purchase was cancelled or failed: « L’achat n’a pas abouti. Rien n’a été facturé. » above the choices. */
  failed: false,
  /** A purchase just went through: the « Benthic Bureau acheté » screen. */
  bought: false,
  /** A purchase or a restore is running. */
  busy: false,
});

/** « Acheter Benthic Bureau » was pressed while nobody was signed in: the purchase goes on after the sign-in. */
let buyAfterSignIn = false;

/** The session the purchase is for: the device's, else the one a sign-in to an account without a plan left in memory. */
async function sessionToken() {
  if (access.signedIn) {
    try {
      return (await BenthicCore.serverSessionAccess()).sessionToken || null;
    } catch {
      return null;
    }
  }
  return offerSessionOf()?.sessionToken ?? null;
}

const api = () => createServerApi({ baseUrl: serverUrl(), transport: serverTransport });

/** @param {string|null} token @returns {import('./benthic-plus-billing.js').Billing} */
const billingFor = (token) => ({ store: /** @type {any} */ (BenthicCore), api: /** @type {any} */ (api()), sessionToken: token });

/** Whether the server shows the account's right now (its App Store notification may come before the app's own report). @param {string} token */
async function serverHasRight(token) {
  const overview = await api().accountOverview(token);
  return overview?.benthicDesktop?.purchased === true || rightFromOverview(overview)?.granted === true;
}

/** Keeps the session of an account signed in without a plan, now that it holds one, and reads the right again. */
async function keepBuyerSession() {
  const offer = offerSessionOf();
  if (!access.signedIn && offer) {
    try {
      await saveServerSession(offer);
    } catch (e) {
      console.error('Keeping the session', e);
    }
  }
  rememberOfferSession(null);
  await accountChanged();
}

/** The price from StoreKit, once. */
export async function loadDesktopPrice() {
  if (!desktopMas || masStore.price) return;
  masStore.price = (await desktopStorePrice(/** @type {any} */ (BenthicCore))) ?? '';
}

/**
 * « Acheter Benthic Bureau » in the Mac App Store build: signs in first when nobody is, then the App Store's sheet. `band`: from
 * the read-only band over the logbook, where no activation screen shows the outcome: a snackbar says it.
 * @param {{ band?: boolean }} [options]
 */
export async function buyDesktopInStore({ band = false } = {}) {
  if (!desktopMas || masStore.busy) return;
  masStore.failed = false;
  const token = await sessionToken();
  if (!token) {
    buyAfterSignIn = true;
    go('signIn');
    return;
  }
  masStore.busy = true;
  try {
    const r = await buyDesktop(billingFor(token), { waitForRight: () => pollUntil(() => serverHasRight(token)) });
    if (r.status === 'purchased') {
      await keepBuyerSession();
      masStore.bought = true;
      if (band) showSnackbar(t('desktopPlan.mas.boughtTitle'));
    } else if (r.status === 'cancelled' || r.status === 'failed' || r.status === 'unavailable') {
      masStore.failed = true;
      if (band) showSnackbar(t('desktopPlan.mas.failed'));
    }
    else if (r.status === 'pending') showSnackbar(t('desktopPlan.mas.pending'));
    else if (r.status === 'otherAccount') showSnackbar(t('desktopPlan.mas.otherAccount'));
    else if (r.status === 'unconfirmed') showSnackbar(t('desktopPlan.mas.unconfirmed'));
  } finally {
    masStore.busy = false;
  }
}

/**
 * After a sign-in from the activation screen (lib/desktop-activation.js): the purchase asked for before it goes on, unless the
 * account already holds a plan.
 * @param {boolean} hasPlan
 */
export function signedInForPurchase(hasPlan) {
  if (!buyAfterSignIn) return;
  buyAfterSignIn = false;
  if (!hasPlan) void buyDesktopInStore();
}

/** The sign-in was left without signing in: nothing is bought afterwards. */
export function forgetPurchaseRequest() {
  buyAfterSignIn = false;
}

/** « Restaurer les achats » of the account menu (Mac App Store build only). */
export async function restoreDesktopPurchases() {
  if (!desktopMas || masStore.busy) return;
  const token = await sessionToken();
  if (!token) return void go('signIn');
  masStore.busy = true;
  try {
    const r = await restoreDesktop(billingFor(token));
    if (r.status === 'restored') {
      await keepBuyerSession();
      masStore.bought = true;
    } else if (r.status === 'nothing') showSnackbar(t('desktopPlan.mas.nothingToRestore'));
    else if (r.status === 'otherAccount') showSnackbar(t('desktopPlan.mas.otherAccount'));
    else if (r.status !== 'cancelled') showSnackbar(t('desktopPlan.mas.restoreFailed'));
  } finally {
    masStore.busy = false;
  }
}

/** @type {Promise<void>|null} */
let started = null;

/**
 * At every start of the Mac App Store build: the price, then the silent check: what the Apple account holds goes to the server,
 * which keeps any transaction it did not have; nothing is shown. Skipped when the account already shows a Benthic Bureau bought in
 * the App Store.
 */
export function startDesktopStore() {
  if (!desktopMas || !accessEnforced) return Promise.resolve();
  return (started ??= (async () => {
    void loadDesktopPrice();
    await startDesktopAccess();
    if (!access.signedIn || (access.granted && access.bureauStore === 'apple')) return;
    const token = await sessionToken();
    if (token && (await reportDesktopPurchases(billingFor(token)))) await checkDesktopAccess();
  })().catch((e) => console.error('App Store check', e)));
}

/** The « Benthic Bureau acheté » screen is left (a logbook opens, another account). */
export function leaveBoughtScreen() {
  masStore.bought = false;
}

// Development builds only: the screens of the Mac App Store build without StoreKit (tests/visual, tests/e2e).
// @ts-ignore import.meta.env is added by Vite; absent under node:test.
if (import.meta.env?.DEV && typeof window !== 'undefined') {
  /** @type {any} */ (window).__desktopStore = { masStore, flow };
}
