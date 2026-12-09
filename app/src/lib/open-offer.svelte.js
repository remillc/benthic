// @ts-check
// The free account sheet's two doors into the first launch's Benthic+ screens (task 2026-11-18-281): « S'abonner »
// opens the offer, « Se connecter » opens « Se connecter ou créer un compte ». The first launch opens over the logbook
// as « Nouveau carnet » does, with a way out that leaves the logbook as it was.
import { BenthicCore } from 'benthic-core';
import { enterFromMenu, flow, prepareServerLogbook } from './first-launch.svelte.js';
import { logbook } from './logbook.svelte.js';
import { readDeviceLogbook } from './server-create.js';
import { getLogbookName } from './settings.svelte.js';
import { t } from './i18n.js';

/**
 * @param {'offer'|'signIn'} screen
 * @param {''|'account'} [returnTo] where leaving the first launch goes back to: `'account'` reopens the account sheet
 */
export function openBenthicPlus(screen, returnTo = '') {
  enterFromMenu(screen);
  flow.returnTo = returnTo;
  logbook.welcome = true;
}

/**
 * « Envoyer le carnet au serveur »: a subscriber whose logbook is still on the device. The first launch opens on the upload of
 * the logbook of this device (an empty logbook when it holds no dive; lib/server-create.js, 9 December 2026); « Ne pas
 * attendre » before anything was sent leaves the logbook as it was.
 */
export async function openMoveToServer() {
  const device = await readDeviceLogbook(BenthicCore, getLogbookName() || t('welcomeSteps.defaultName'));
  enterFromMenu('move');
  prepareServerLogbook(device);
  logbook.welcome = true;
}
