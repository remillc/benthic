// @ts-check
// The diver's one name on screen (Christian's decision of 1 December 2026; the rules are in lib/diver-name.js): « Gérer le
// compte », Mon profil (the hero and Informations), the emergency sheet, the account sheets and rows (phone, tablet, iPad,
// desktop), the PDFs and the confirmations all read `diverName()`, and every place that edits the name calls `saveDiverName`.
// With an account the name is read from the server when the account is known (App.svelte calls refreshAccountName), when
// « Gérer le compte » opens and when the push channel says the account changed (a rename on another device).
import { benthicPlusAccount } from './benthic-plus-state.svelte.js';
import { diver, loadProfile, changeProfile } from './profile.svelte.js';
import { cleanFullName } from './profile.js';
import { accountLock } from './locked-data.svelte.js';
import { deviceStore } from './device-store.js';
import { loadOverview, onAccountChanged, saveAccountName } from './benthic-plus-account.js';
import { NAME_CACHE_KEY, cachedNameOf, cachedNameValue, nameMigration, pickDiverName, sameAccount } from './diver-name.js';

/** The server's last answer for the account signed in: its e-mail, its name and the whole overview (« Gérer le compte »). */
export const accountIdentity = $state({
  email: '',
  name: '',
  /** @type {import('./server-api.js').AccountOverview|null} */
  overview: null,
});

/** Whether the name is the account's (signed in to the Benthic server) rather than the profile's. */
export const nameIsAccounts = () => benthicPlusAccount.signedIn;

/** The account's name as last known on this device: the server's answer of this run, else the remembered one. */
export function accountName() {
  const email = benthicPlusAccount.email;
  if (sameAccount(accountIdentity.email, email)) return accountIdentity.name;
  return cachedNameOf(deviceStore.getItem(NAME_CACHE_KEY), email);
}

/** The diver's name, '' when none (the screens then show the e-mail). */
export function diverName() {
  const account = nameIsAccounts();
  return pickDiverName({ account, accountName: account ? accountName() : '', profileName: diver.info.fullName ?? '' });
}

/** The overview of the account signed in, null until the server answered in this run. */
export const accountOverview = () => (sameAccount(accountIdentity.email, benthicPlusAccount.email) ? accountIdentity.overview : null);

/** @param {string} email @param {import('./server-api.js').AccountOverview} overview */
function keep(email, overview) {
  accountIdentity.email = email;
  accountIdentity.name = overview.name ?? '';
  accountIdentity.overview = overview;
  deviceStore.setItem(NAME_CACHE_KEY, cachedNameValue(email, accountIdentity.name));
}

/**
 * Reads the account from the server, keeps its name, and moves the profile's own name to the account once.
 * @returns {Promise<import('./server-api.js').AccountOverview|null>} the overview, null when the server did not answer
 */
export async function refreshAccountName() {
  if (!benthicPlusAccount.signedIn) return null;
  const email = benthicPlusAccount.email;
  const overview = await loadOverview();
  // Signed out or another account meanwhile: the answer is not this account's any more.
  if (!overview || !benthicPlusAccount.signedIn || !sameAccount(email, benthicPlusAccount.email)) return null;
  keep(email, overview);
  await adoptProfileName(email);
  return accountOverview();
}

/**
 * The migration (lib/diver-name.js, nameMigration): the account takes the profile's name when it has none, then the profile's
 * own name is removed. Nothing while the data key is missing (the profile cannot be read nor written); a failure is tried again
 * at the next refresh.
 * @param {string} email
 */
async function adoptProfileName(email) {
  if (accountLock.locked) return;
  try {
    if (!diver.ready) await loadProfile();
  } catch {
    return;
  }
  const step = nameMigration({ accountName: accountIdentity.name, profileName: diver.info.fullName ?? '' });
  if (step.push) {
    try {
      const answer = await saveAccountName(step.push);
      keep(email, { ...(accountIdentity.overview ?? {}), ...answer, name: answer.name ?? step.push });
    } catch (e) {
      console.error('Giving the account the profile’s name', e);
      return;
    }
  }
  if (!step.drop) return;
  try {
    await changeProfile((p) => p.saveInfo({ ...diver.info, fullName: '' }));
  } catch (e) {
    console.error('Removing the profile’s own name', e);
  }
}

/**
 * Saves the diver's name where it lives: the account's (PATCH /v1/account; every place updates at once) or, without an
 * account, the profile's. Throws when it could not be saved. An empty name clears it (2 December 2026): the e-mail shows instead.
 * @param {string} name
 */
export async function saveDiverName(name) {
  const clean = cleanFullName(name);
  if (nameIsAccounts()) {
    const email = benthicPlusAccount.email;
    const answer = await saveAccountName(clean);
    keep(email, { ...(accountOverview() ?? {}), ...answer, name: answer.name ?? '' });
    return;
  }
  await changeProfile((p) => p.saveInfo({ ...diver.info, fullName: clean }));
}

// Renamed on another device: the push channel says so, every place reads the new name.
onAccountChanged(() => void refreshAccountName());

// Development builds only: lets a headless check read the module.
if (import.meta.env?.DEV && typeof window !== 'undefined') /** @type {any} */ (window).__diverName = { accountIdentity, diverName, refreshAccountName, saveDiverName };
