// @ts-check
// « S’abonner » of the free account sheet goes straight to the subscription (Christian, 10 December 2026), never to the offer page
// « Votre carnet, partout et en sécurité » (still opened by « Découvrir Benthic+ » and the sheet's Benthic+ rows). A purchase
// belongs to a Benthic account: a signed-in account gets the store's purchase sheet at once (the App Store on iPhone and iPad,
// Google Play on Android), any other first the e-mail sign-in « Votre compte Benthic », then the store's sheet. A confirmed
// purchase goes on to « Bienvenue dans Benthic+ », then the account's logbook (lib/server-create.js, afterServerLookup). A
// cancelled sign-in or purchase, or a refused one (its message shown, as on the offer), goes back to the account sheet with
// nothing kept. The desktop app sells nothing in the app: its « S’abonner » keeps « Découvrir Benthic+ » (lib/benthic-plus.js,
// subscribeRoute). While « Abonnements ouverts » is off (lib/subscriptions-open.js, the beta tests), « S’abonner » shows « Option non
// disponible pendant les tests bêta. » and does nothing else: no sign-in, no store's sheet.
import { offerSessionOf, purchaseSubscription, rememberOfferSession } from './benthic-plus-billing.js';
import { billing, settlePurchase, subscriptionsOpenHere } from './benthic-plus-purchase.js';
import { subscribeRoute } from './benthic-plus.js';
import { benthicPlusAccount, endDroppedSession } from './benthic-plus-state.svelte.js';
import { enterFromMenu, flow, goWelcome } from './first-launch.svelte.js';
import { leaveFirstLaunch, openBenthicPlus } from './open-offer.svelte.js';
import { logbook } from './logbook.svelte.js';

let buying = false;

/**
 * « S’abonner » of the free account sheet.
 * @param {{ desktop: boolean, close: () => void }} options `close` closes the sheet (and the iPad's sidebar)
 */
export async function subscribeFromAccount({ desktop, close }) {
  const route = subscribeRoute({ signedIn: benthicPlusAccount.signedIn, desktop });
  if (route === 'offer') {
    close();
    openBenthicPlus('offer', 'account');
    return;
  }
  if (buying) return;
  buying = true;
  try {
    // « Abonnements ouverts » off: its message, and nothing else.
    if (!(await subscriptionsOpenHere())) return;
    if (route === 'signIn') {
      close();
      openSignIn();
      return;
    }
    // A signed-in account (one whose subscription ended): the store's sheet over the account sheet, which stays as it is.
    const outcome = await settlePurchase(await purchase());
    if (outcome === 'needsAccount') {
      // The session is no longer on this device: the sign-in first, as for an account that is not signed in.
      close();
      openSignIn();
    } else if (outcome === 'purchased') {
      const { email, purchased } = flow.plus;
      close();
      enterFromMenu('welcome');
      Object.assign(flow.plus, { email, purchased });
      logbook.welcome = true;
    }
  } finally {
    buying = false;
  }
}

/**
 * The store's purchase sheet; an unexpected error reads as a failed purchase (its message, as on the offer).
 * @returns {Promise<import('./benthic-plus-billing.js').Purchase>}
 */
async function purchase() {
  try {
    return await purchaseSubscription(await billing());
  } catch (e) {
    console.error('Benthic+ purchase', e);
    return { status: 'failed' };
  }
}

/** The e-mail sign-in « Votre compte Benthic », its « Retour » back to the account sheet. */
function openSignIn() {
  enterFromMenu('subscribe');
  flow.returnTo = 'account';
  flow.subscribe = true;
  logbook.welcome = true;
}

/**
 * The e-mail code of « S’abonner » let in an account without a subscription (its session is the offer's, lib/benthic-plus-billing.js):
 * the store's purchase sheet at once. Bought: « Bienvenue dans Benthic+ ». Anything else: the session is dropped (unless it is the
 * kept one of an ended subscription) and the account sheet comes back.
 */
export async function purchaseAfterSignIn() {
  // Asked again: the switch may have been turned off since « S’abonner ».
  const outcome = (await subscriptionsOpenHere()) ? await settlePurchase(await purchase()) : 'stopped';
  if (outcome === 'purchased') {
    goWelcome();
    return;
  }
  const offer = offerSessionOf();
  if (offer && !benthicPlusAccount.signedIn) void endDroppedSession(offer.sessionToken);
  rememberOfferSession(null);
  leaveFirstLaunch();
}
