// @ts-check
// What the screens of the sealed data (« Mon profil ») and the account sheet show while an account's data key is missing on
// this device (inbox tasks 2026-11-23-338 and 2026-12-01-467, docs/account-sync.md, « Screens »). The sync's wiring sets
// `locked` from `MISSING_DATA_KEY`; `onpair` opens the encrypted-data step: the locked card's « Les ouvrir sur … » and the
// account sheet's row « Ouvrir vos informations chiffrées ».

/**
 * @type {{
 *   locked: boolean,
 *   onpair: () => void,
 * }}
 */
export const accountLock = $state({
  locked: false,
  onpair: () => {},
});
