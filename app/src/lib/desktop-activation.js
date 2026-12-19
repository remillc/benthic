// @ts-check
// What a sign-in does on the desktop app's activation screen (task 2026-12-03-483; components/DesktopActivation.svelte). The
// e-mail code, Apple and the development sign-in all end here:
//   - an account with a plan keeps its session; Benthic Bureau (no logbook on the server) shows « Pour commencer » with its
//     plan line, Benthic+ goes on to the existing download (its logbook opens directly, or the plan line when it has none);
//   - an account with no plan shows « Aucun forfait actif »: an ended Benthic+ keeps its session (to-do #239), any other
//     address keeps nothing (no account before the purchase) and the screen only names it. The Mac App Store build keeps that
//     session in memory, as the phone's offer does: « Acheter Benthic Bureau » buys for it (lib/desktop-store.svelte.js).
import { BenthicCore } from 'benthic-core';
import { flow } from './first-launch.svelte.js';
import { access, accountChanged, noPlanSignedIn } from './desktop-access.svelte.js';
import { keepsFreeSession } from './benthic-plus.js';
import { keepFreeSession } from './benthic-plus-state.svelte.js';
import { rememberOfferSession } from './benthic-plus-billing.js';
import { desktopMas, forgetPurchaseRequest, leaveBoughtScreen, signedInForPurchase } from './desktop-store.svelte.js';

/**
 * Keeps a session on this device. A Benthic Bureau session has no logbook on the server: its repository and git fields are empty.
 * @param {import('./server-api.js').ServerSession} session
 */
export async function saveServerSession(session) {
  await BenthicCore.serverSessionSave({
    email: session.user.email,
    sessionToken: session.sessionToken,
    repositoryUrl: session.repository.url,
    branch: session.repository.branch || 'main',
    gitUsername: session.git.username,
    gitToken: session.git.token,
  });
}

/**
 * @param {import('./server-api.js').ServerSession} session the server's answer
 * @param {(session: import('./server-api.js').ServerSession) => Promise<void>} save keeps the session on this device
 * @returns {Promise<'continue'|'download'|'done'>} `continue`: not the activation screen, the caller goes on as before;
 *   `download`: the session is kept, the caller opens the download; `done`: the activation screen shows the account
 */
export async function activationSignIn(session, save = saveServerSession) {
  if (!flow.desktopAccess) return 'continue';
  const user = session.user;
  if (user?.desktopAccess === true) {
    await save(session);
    await accountChanged();
    signedInForPurchase(true);
    if (session.repository?.url) return 'download';
  } else if (keepsFreeSession(user)) {
    await keepFreeSession(session, save);
    await accountChanged();
    signedInForPurchase(false);
  } else {
    if (desktopMas) rememberOfferSession(session);
    noPlanSignedIn(user?.email ?? '');
    signedInForPurchase(false);
  }
  flow.direction = 'forward';
  flow.stack = ['start'];
  return 'done';
}

/**
 * « Se connecter avec un autre compte » and « Se déconnecter » of « Aucun forfait actif » (components/DesktopNoPlanAccount.svelte).
 * The window holds no logbook: only the server's session is closed, the logbook of this computer stays as it is.
 * @param {{ signIn: boolean }} next the sign-in step opens, else « Pour commencer »
 */
export async function leaveAccount({ signIn }) {
  try {
    if (access.signedIn) await BenthicCore.serverSessionClear();
  } catch (e) {
    console.error('Signing out', e);
  }
  noPlanSignedIn('');
  rememberOfferSession(null);
  forgetPurchaseRequest();
  leaveBoughtScreen();
  await accountChanged();
  flow.direction = 'forward';
  flow.stack = signIn ? ['start', 'benthicPlusConnect'] : ['start'];
}

/** The account holds no logbook on the server (Benthic+ after the download found none): « Pour commencer » with the plan line. */
export function activationNoLogbook() {
  if (!flow.desktopAccess) return false;
  flow.direction = 'forward';
  flow.stack = ['start'];
  return true;
}
