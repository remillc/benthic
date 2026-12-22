// @ts-check
// The free account sheet's two doors into the first launch's Benthic+ screens (task 2026-11-18-281): « S'abonner »
// opens the offer, « Se connecter » opens « Se connecter ou créer un compte ». The first launch opens over the logbook
// as « Nouveau carnet » does, with a way out that leaves the logbook as it was.
import { BenthicCore } from 'benthic-core';
import { enterFromMenu, flow, goBackTo, prepareServerLogbook, resetFlow } from './first-launch.svelte.js';
import { loadLogbook, logbook } from './logbook.svelte.js';
import { benthicPlusAccount } from './benthic-plus-state.svelte.js';
import { doc } from './document-state.svelte.js';
import { navigation } from './navigation.svelte.js';
import { readDeviceLogbook } from './server-create.js';
import { getLogbookName } from './settings.svelte.js';
import { t } from './i18n.js';

/**
 * @param {'offer'|'signIn'|'benthicPlusAll'} screen
 * @param {''|'account'} [returnTo] where leaving the first launch goes back to: `'account'` reopens the account sheet
 */
export function openBenthicPlus(screen, returnTo = '') {
  enterFromMenu(screen);
  flow.returnTo = returnTo;
  logbook.welcome = true;
}

/**
 * « Voir les offres » of a yearly subscriber's « Gérer le compte » (task 2026-12-22-648): the offer in subscriber mode, where only
 * Benthic+ for life can be bought. Leaving it shows the page again, as it was.
 */
export function openPlans() {
  openBenthicPlus('offer');
  flow.plusMode = 'subscriber';
}

/** « Ce qui est inclus » of a lifetime owner's « Forfait »: the list of what Benthic+ includes, with nothing to buy. */
export function openIncluded() {
  openBenthicPlus('benthicPlusAll');
  flow.plusMode = 'owner';
}

/**
 * « Se reconnecter »: the server refused this device's access (its session ended). The sign-in opens over the logbook with the
 * account's address filled; the logbook and its changes not sent yet stay on the device and sync once signed in.
 */
export function reconnect() {
  openBenthicPlus('signIn');
  flow.reconnect = true;
  flow.server.email = benthicPlusAccount.email ?? '';
}

/**
 * Leaves a first launch entered from the logbook's menu or the account sheet; the logbook stays as it was. Opened from the account
 * sheet, the sheet shows again, as it was.
 */
export function leaveFirstLaunch() {
  const toAccount = flow.returnTo === 'account';
  const reconnecting = flow.reconnect;
  logbook.welcome = false;
  resetFlow();
  if (toAccount) navigation.accountOpen = true;
  // The sign-in may have stopped halfway, with another logbook read by the core: the logbook on screen is read again.
  if (reconnecting) void loadLogbook();
}

/**
 * « Revenir à l'accueil » of a stopped sign-in: opened over a logbook, that logbook; else the first step. « Pour commencer » is
 * only for a first launch (13 December 2026).
 */
export function backHome() {
  if (flow.origin === 'menu') leaveFirstLaunch();
  else goBackTo('start');
}

/**
 * « Envoyer le carnet au serveur »: a subscriber whose logbook is still on the device. The first launch opens on the upload of
 * the logbook of this device (an empty logbook when it holds no dive; lib/server-create.js, 9 December 2026); « Ne pas
 * attendre » before anything was sent leaves the logbook as it was.
 */
export async function openMoveToServer() {
  // A document of Benthic Desktop is asked about first (task 2026-12-14-598).
  if (doc.on) {
    const { offerTransfer, transferAgain } = await import('./document-ui.svelte.js');
    transferAgain();
    return offerTransfer();
  }
  const device = await readDeviceLogbook(BenthicCore, getLogbookName() || t('welcomeSteps.defaultName'));
  enterFromMenu('move');
  prepareServerLogbook(device);
  logbook.welcome = true;
}
