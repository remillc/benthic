// @ts-check
// The Benthic+ purchase in the store, shared by the offer's « S’abonner » (components/FirstLaunchBenthicPlus.svelte) and the free
// account sheet's « S’abonner », which goes straight to the store's sheet (lib/subscribe-direct.js, Christian, 10 December 2026):
// the store and the session the purchase is for, then what a store's answer does (its message, the session kept). The calls to
// the store are in lib/benthic-plus-billing.js.
import { BenthicCore } from 'benthic-core';
import { Capacitor } from '@capacitor/core';
import { offerSessionOf, rememberOfferSession } from './benthic-plus-billing.js';
import { benthicPlusAccount, saveServerSession, setBenthicPlusAccount } from './benthic-plus-state.svelte.js';
import { createServerApi } from './server-api.js';
import { serverTransport } from './server-transport.js';
import { serverUrl } from './server-url.js';
import { flow } from './first-launch.svelte.js';
import { showSnackbar } from './snackbar.js';
import { t } from './i18n.js';
import { mayStartPurchase, refreshSubscriptionsOpen } from './subscriptions-open.js';

const serverApi = () => createServerApi({ baseUrl: serverUrl(), transport: serverTransport });

/**
 * « Abonnements ouverts » (lib/subscriptions-open.js), asked before a subscribe action starts the sign-in or the store's sheet: true
 * to go on; false once « Option non disponible pendant les tests bêta. » is shown, and the action does nothing else.
 * @returns {Promise<boolean>}
 */
export function subscriptionsOpenHere() {
  return mayStartPurchase(serverApi(), () => showSnackbar(t('benthicPlus.subscriptionsClosed')));
}

/** At launch, on a phone or a tablet (the desktop app sells nothing in the app): the switch's state, kept on the device. */
export function readSubscriptionsOpenAtLaunch() {
  if (storeNameHere()) void refreshSubscriptionsOpen(serverApi());
}

/** The store: the App Store in the iPhone and iPad app, Google Play in the Android app (not a browser, not the desktop). */
export function storeNameHere() {
  return /** @type {'apple'|'google'|null} */ ({ ios: 'apple', android: 'google' }[Capacitor.getPlatform()] ?? null);
}

/**
 * The store (the App Store on iPhone and iPad, Google Play on Android; none elsewhere), the server and the session the purchase is
 * for: the one a sign-in just sent to the offer, else the one kept on the device (an account whose subscription ended).
 * @returns {Promise<import('./benthic-plus-billing.js').Billing>}
 */
export async function billing() {
  const storeName = storeNameHere();
  const store = storeName ? BenthicCore : undefined;
  let sessionToken = offerSessionOf()?.sessionToken ?? null;
  if (!sessionToken && store) {
    try {
      sessionToken = (await BenthicCore.serverSessionAccess()).sessionToken || null;
    } catch {
      // No session on this device.
    }
  }
  return { store, api: serverApi(), sessionToken, storeName: storeName ?? undefined };
}

/**
 * What a store's answer does. Every stop shows its message (a cancel shows none); a confirmed purchase keeps the account's session
 * on the device (when there is one to keep) and leaves `flow.plus.purchased` set, so that « Bienvenue dans Benthic+ » goes on to
 * the account's logbook (each step mounts its screen anew: a component's own variable would be lost).
 * @param {import('./benthic-plus-billing.js').Purchase} answer
 * @returns {Promise<'purchased'|'needsAccount'|'stopped'>}
 */
export async function settlePurchase(answer) {
  if (answer.status === 'unavailable') showSnackbar(t('benthicPlus.purchaseUnavailable'));
  else if (answer.status === 'failed') showSnackbar(t('benthicPlus.purchaseFailed'));
  else if (answer.status === 'pending') showSnackbar(t('benthicPlus.purchasePending'));
  else if (answer.status === 'otherAccount') showSnackbar(t('benthicPlus.purchaseOtherAccount'));
  else if (answer.status === 'nothing') showSnackbar(t('benthicPlus.restoreNothing'));
  // No Benthic account yet: sign in or create one first.
  else if (answer.status === 'needsAccount') return 'needsAccount';
  if (answer.status !== 'purchased') return 'stopped';
  // The server's fresh session when the purchase made the account's logbook, else the one the sign-in left.
  const session = answer.session ?? offerSessionOf();
  let purchased = false;
  try {
    if (session?.repository && session.git) {
      await saveServerSession(session);
      purchased = true;
    } else if (!session && benthicPlusAccount.signedIn) purchased = true;
  } catch (e) {
    console.error('Keeping the session after the purchase', e);
  }
  const email = session?.user.email || benthicPlusAccount.email;
  if (email) flow.plus.email = email;
  flow.plus.purchased = purchased;
  if (purchased) setBenthicPlusAccount({ signedIn: true, email, subscribed: true });
  rememberOfferSession(null);
  return 'purchased';
}
