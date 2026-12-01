// @ts-check
// What « Gérer le compte » asks of the Benthic server and of the platform (task 2026-11-18-281). Each call is one
// function; the screen calls these and nothing else.
//   - overview: how the diver signs in, the subscription (store, price, renewal) and the photo space. The server does not
//     answer `GET /v1/account` yet: the answer is `null` and the screen shows its placeholder.
//   - renameAccount: `PATCH /v1/account { name }` (task 2026-12-01-465, benthic-server task 466); until the server has it the
//     call fails and the screen shows its error. Another device learns the new name by reading the overview again: when
//     « Gérer le compte » opens, and when the push channel brings an `account` event (accountChanged below).
//   - deleteAccount: `DELETE /v1/account`, not on the server yet: the screen shows that the account could not be deleted.
//   - downloadMyData: the full export of the logbook, the equipment and the certifications in an open format (to-do #57)
//     is not built: it answers « unavailable ».
// Nothing here stores a secret: the session token is read when needed and not kept.
import { BenthicCore } from 'benthic-core';
import { createServerApi } from './server-api.js';
import { serverTransport } from './server-transport.js';
import { serverUrl } from './server-url.js';

/** @typedef {import('./server-api.js').AccountOverview} AccountOverview */

/** @type {Pick<ReturnType<typeof createServerApi>, 'accountOverview'|'renameAccount'|'deleteAccount'>|null} */
let api = null;
/** @type {(() => Promise<string>)|null} */
let token = null;

/**
 * Replaces the server calls (the tests and the headless checks give a fake; nothing then reaches the network).
 * @param {{ api: Pick<ReturnType<typeof createServerApi>, 'accountOverview'|'renameAccount'|'deleteAccount'>, sessionToken?: () => Promise<string> }|null} fake
 */
export function useAccountApi(fake) {
  api = fake ? fake.api : null;
  token = fake?.sessionToken ?? null;
}

// Development builds only: lets a headless check give the screen a fake server.
if (import.meta.env?.DEV && typeof window !== 'undefined') /** @type {any} */ (window).__accountApi = useAccountApi;

/** @returns {Pick<ReturnType<typeof createServerApi>, 'accountOverview'|'renameAccount'|'deleteAccount'>} */
function server() {
  return api ?? createServerApi({ baseUrl: serverUrl(), transport: serverTransport });
}

/** @returns {Promise<string>} '' when there is no session on this device */
async function sessionToken() {
  if (token) return token();
  try {
    return (await BenthicCore.serverSessionAccess()).sessionToken || '';
  } catch {
    return '';
  }
}

/**
 * @returns {Promise<AccountOverview|null>} null when the server cannot tell (no session, no route, no network)
 */
export async function loadOverview() {
  const session = await sessionToken();
  if (!session) return null;
  try {
    return await server().accountOverview(session);
  } catch {
    return null;
  }
}

/**
 * Saves the account's name. Throws when it could not be done (no session, an empty name, the server).
 * @param {string} name
 * @returns {Promise<AccountOverview>} the overview the server answers, with the name it kept
 */
export async function saveAccountName(name) {
  const session = await sessionToken();
  if (!session) throw new Error('No session');
  return server().renameAccount(session, name);
}

/** @type {Set<() => void>} */
const changeListeners = new Set();

/**
 * Told when the account changed on the server (the push channel's `account` event): an open screen reads the overview again.
 * @param {() => void} listener
 * @returns {() => void} stops listening
 */
export function onAccountChanged(listener) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

/** The push channel's `account` event (lib/push-sync.svelte.js). */
export function accountChanged() {
  for (const listener of [...changeListeners]) {
    try {
      listener();
    } catch (e) {
      console.error('Account change listener', e);
    }
  }
}

/**
 * Deletes the account on the server. Throws when it could not be done.
 * @returns {Promise<void>}
 */
export async function deleteServerAccount() {
  const session = await sessionToken();
  if (!session) throw new Error('No session');
  await server().deleteAccount(session);
}

/**
 * « Télécharger mes données » (to-do #57, not built).
 * @returns {Promise<{ status: 'unavailable' }>}
 */
export async function downloadMyData() {
  return { status: 'unavailable' };
}
