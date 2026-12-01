// @ts-check
// The diver's one name (Christian's decision of 1 December 2026): the rules, without state, so that node:test can run them.
// The reactive name and the calls are in lib/diver-name.svelte.js.
//
// - With an account (signed in to the Benthic server): the account's name (`users.name`, GET and PATCH /v1/account) is the
//   diver's name everywhere. The device remembers the last name the server answered (`bc.accountName`, with the account's
//   e-mail), so that the name shows at start and offline.
// - Without an account (free or local mode): the name typed in Mon profil, kept on this device in the profile
//   (`profile/diver.json`, sealed block, field `fullName`), as before.
// - Once, when an account has no name and the profile has one, the account takes the profile's name; then (and whenever the
//   account already has a name) the profile's own `fullName` is removed, so that the profile never keeps a second name.

/** The device-store key of the last name the server answered: `{ email, name }`. */
export const NAME_CACHE_KEY = 'bc.accountName';

/** Two e-mails name the same account (case and white space aside). @param {string|undefined|null} a @param {string|undefined|null} b */
export const sameAccount = (a, b) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The remembered name of an account, '' when the device remembers none for it.
 * @param {string|null|undefined} raw the stored text
 * @param {string} email the account signed in
 */
export function cachedNameOf(raw, email) {
  if (!raw) return '';
  try {
    const value = JSON.parse(raw);
    return sameAccount(value?.email, email) && typeof value?.name === 'string' ? value.name : '';
  } catch {
    return '';
  }
}

/** What is stored for an account and its name. @param {string} email @param {string} name */
export const cachedNameValue = (email, name) => JSON.stringify({ email, name });

/**
 * The name shown. With an account: its name, else the profile's (a device that has not yet moved it to the account, for
 * instance offline at the first start after the update). Without one: the profile's.
 * @param {{ account: boolean, accountName: string, profileName: string }} names
 */
export const pickDiverName = ({ account, accountName, profileName }) => (account ? accountName || profileName : profileName) || '';

/**
 * What to do with the profile's own name once the server's answer is known.
 * `push`: the name the account takes (it has none); `drop`: remove `fullName` from the profile (after the push succeeded).
 * @param {{ accountName: string, profileName: string }} names
 * @returns {{ push: string, drop: boolean }}
 */
export function nameMigration({ accountName, profileName }) {
  if (!profileName) return { push: '', drop: false };
  return { push: accountName ? '' : profileName, drop: true };
}
