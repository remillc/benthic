// @ts-check
// The reactive Benthic+ account (lib/benthic-plus-state.js): loaded at start from the session of the device and the device
// store, refreshed from the server when it answers, set by the sign-in, purchase and sign-out flows and by the development
// tools. The account sheet, the avatar and every Benthic+ feature read it, never where the logbook lives.
import { BenthicCore } from 'benthic-core';
import { Capacitor } from '@capacitor/core';
import { deviceStore } from './device-store.js';
import { createServerApi } from './server-api.js';
import { serverTransport } from './server-transport.js';
import { serverUrl } from './server-url.js';
import { endServerSession, replaceServerSession } from './server-session-end.js';
import { deliverUnfinished } from './benthic-plus-billing.js';
import { BENTHIC_PLUS_SUBSCRIBED_KEY, SIGNED_OUT, isSubscribed, resolveBenthicPlusAccount } from './benthic-plus-state.js';

export const benthicPlusAccount = $state({ ...SIGNED_OUT });

/** Whether this device holds a subscribed Benthic+ account. */
export const benthicPlusSubscriber = () => isSubscribed(benthicPlusAccount);

/**
 * Sets the account at once (no restart): a purchase, a sign-in, a sign-out, a development choice.
 * @param {Partial<import('./benthic-plus-state.js').BenthicPlusAccount>} next
 */
export function setBenthicPlusAccount(next) {
  Object.assign(benthicPlusAccount, next);
  if (!benthicPlusAccount.signedIn) Object.assign(benthicPlusAccount, SIGNED_OUT);
  if (typeof next.subscribed === 'boolean' || next.signedIn === false) deviceStore.setItem(BENTHIC_PLUS_SUBSCRIBED_KEY, benthicPlusSubscriber() ? '1' : '0');
}

/**
 * Keeps the session of an account whose subscription ended (lib/benthic-plus.js, keepsFreeSession) and puts the device in the
 * « signed in, not subscribed » state, as the development tools' « Gratuit connecté » does. Nothing is synced for it.
 * @param {import('./server-api.js').ServerSession} session the answer of the server's sign-in
 * @param {(session: import('./server-api.js').ServerSession) => Promise<void>} [save] how the session is kept (default: the plugin's)
 */
export async function keepFreeSession(session, save = defaultSave) {
  await save(session);
  setBenthicPlusAccount({ signedIn: true, email: session.user.email, subscribed: false });
}

/** The server's API for the saved session's calls. */
const sessionApi = () => createServerApi({ baseUrl: serverUrl(), transport: serverTransport });

/** The session token this device holds, or null. @returns {Promise<string|null>} */
export async function savedSessionToken() {
  try {
    return (await BenthicCore.serverSessionAccess()).sessionToken || null;
  } catch {
    return null;
  }
}

/** Ends a session this device drops (never waited long, never fatal). @param {string|null|undefined} token */
export function endDroppedSession(token) {
  return endServerSession(sessionApi(), token);
}

/**
 * Keeps a new sign-in's session on this device; the session it replaces is ended on the server.
 * @param {import('./server-api.js').ServerSession} session
 */
export async function saveServerSession(session) {
  await replaceServerSession({ current: savedSessionToken, save: () => writeSession(session), api: sessionApi() }, session.sessionToken);
}

/** @param {import('./server-api.js').ServerSession} session */
async function defaultSave(session) {
  await saveServerSession(session);
}

/** @param {import('./server-api.js').ServerSession} session */
async function writeSession(session) {
  await BenthicCore.serverSessionSave({
    email: session.user.email,
    sessionToken: session.sessionToken,
    repositoryUrl: session.repository.url,
    branch: session.repository.branch || 'main',
    gitUsername: session.git.username,
    gitToken: session.git.token,
  });
}

/** Reads the session and the remembered answer, then asks the server (when it answers) and keeps its answer. */
export async function loadBenthicPlusAccount() {
  /** @type {any} */
  let info = null;
  try {
    info = await BenthicCore.serverSessionInfo();
  } catch {
    // No session plugin here (a browser): signed out.
  }
  const cached = deviceStore.getItem(BENTHIC_PLUS_SUBSCRIBED_KEY);
  Object.assign(benthicPlusAccount, resolveBenthicPlusAccount({ info, cached, remote: null }));
  if (!info?.signedIn) return;
  try {
    const token = (await BenthicCore.serverSessionAccess()).sessionToken;
    const api = createServerApi({ baseUrl: serverUrl(), transport: serverTransport });
    // The store's transactions the server has not confirmed yet (a renewal, an approved Ask to Buy, a purchase cut short) go
    // first, so that the answer below already counts them. The App Store and Google Play have them; the desktop has none.
    await deliverStoreTransactions(api, token);
    const overview = await api.accountOverview(token);
    const remote = overview.subscription?.subscribed ?? null;
    const email = overview.email?.trim() || info.email;
    Object.assign(benthicPlusAccount, resolveBenthicPlusAccount({ info: { ...info, email }, cached, remote }));
    if (remote !== null) {
      deviceStore.setItem(BENTHIC_PLUS_SUBSCRIBED_KEY, remote ? '1' : '0');
    }
  } catch {
    // Offline or refused: the remembered answer stands.
  }
}

let storeListening = false;

/**
 * Sends the store's unfinished transactions to the server for the signed-in account, and from then on each one the store
 * hands over while the app runs (the plugin's event `storeTransaction`). A transaction is finished only once the server
 * accepted it (lib/benthic-plus-billing.js).
 * @param {ReturnType<typeof createServerApi>} api @param {string} sessionToken
 */
async function deliverStoreTransactions(api, sessionToken) {
  /** @type {import('./benthic-plus-billing.js').Billing} */
  const billing = { store: /** @type {any} */ (BenthicCore), api, sessionToken, storeName: Capacitor.getPlatform() === 'android' ? /** @type {const} */ ('google') : /** @type {const} */ ('apple') };
  try {
    const { subscribed } = await deliverUnfinished(billing);
    if (subscribed && !benthicPlusAccount.subscribed) setBenthicPlusAccount({ subscribed: true });
  } catch {
    // No store here, or offline: the store offers them again at the next launch.
  }
  if (storeListening) return;
  storeListening = true;
  try {
    await BenthicCore.addListener('storeTransaction', async (/** @type {import('benthic-core').StoreTransaction} */ transaction) => {
      try {
        const token = (await BenthicCore.serverSessionAccess()).sessionToken;
        const { subscribed } = await deliverUnfinished({ ...billing, sessionToken: token }, [transaction]);
        if (subscribed && !benthicPlusAccount.subscribed) setBenthicPlusAccount({ subscribed: true });
      } catch {
        // Signed out or offline: it stays unfinished and comes back at the next launch.
      }
    });
  } catch {
    // No plugin events here (a browser).
  }
}

// Development builds only: lets a headless check put the device in any Benthic+ state.
if (import.meta.env?.DEV && typeof window !== 'undefined') /** @type {any} */ (window).__benthicPlusAccount = setBenthicPlusAccount;
