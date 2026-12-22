// @ts-check
// What « Se déconnecter » leaves on this device (Christian, 15 December 2026). On the release edition's phones and tablets,
// signing out of Benthic+ without « Effacer aussi la copie de cet appareil » keeps the diver in the free edition with a
// logbook open: a copy of the account's logbook becomes the device's own logbook (benthic.h, keep_open_log), consulted and
// edited on the device, nothing sent. The account's hidden copy, used at the next sign-in, is a separate folder and is kept
// as before; the next sign-in then asks « Quel carnet gardez-vous ? » (lib/two-logbooks.js). Pure, so node:test checks it.
//
// The desktop app keeps the first launch: without Benthic+ or Benthic Desktop it has no free edition to open a logbook in
// (lib/desktop-access.js: read only), and its device logbook is the account's own folder (docs/architecture.md, section 10).

/**
 * @param {{
 *   release: boolean,     the release edition (the alpha keeps the first launch)
 *   desktop: boolean,     the desktop app
 *   deleteCopy: boolean,  « Effacer aussi la copie de cet appareil » was checked
 *   accountOpen: boolean, the open logbook is the Benthic+ account's
 *   deviceExists: boolean, this device holds a logbook of its own
 *   deviceDives: number,  its dives
 *   sameAccount: boolean, it was last synced with this same account (an older copy of the account's logbook)
 * }} state
 * @returns {'welcome'|'keep'|'device'} `welcome`: the first launch, as before; `keep`: the account's logbook is copied as the
 *   device's, replacing a device logbook only when it is empty or an older copy of the same account's; `device`: the device's
 *   own logbook opens as it is (a different logbook with dives is never written over).
 */
export function afterSignOut({ release, desktop, deleteCopy, accountOpen, deviceExists, deviceDives, sameAccount }) {
  if (!release || desktop || deleteCopy) return 'welcome';
  if (!accountOpen) return deviceExists ? 'device' : 'welcome';
  return deviceDives > 0 && !sameAccount ? 'device' : 'keep';
}
