// @ts-check
// What the screens of the sealed data (« Mon profil de plongeur ») and the account sheet show while an account's data
// key is missing on this device (inbox task 2026-11-23-338, docs/account-sync.md, « Screens »). Nothing sets these
// flags until the sync engine is wired: they stay off, so nothing in the app changes. The wiring step sets `locked`
// from `MISSING_DATA_KEY`; `onpair` (opens the encrypted-data step: the card and the account sheet.s row « Ouvrir vos informations chiffrées ») and `onrecoverykey` are the actions of the
// locked card and of that row.

/**
 * @type {{
 *   locked: boolean,
 *   onpair: () => void,
 *   onrecoverykey: () => void,
 * }}
 */
export const accountLock = $state({
  locked: false,
  onpair: () => {},
  onrecoverykey: () => {},
});
