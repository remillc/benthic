// @ts-check
// Benthic+ in the release edition (task 2026-11-17-265): where an account goes after the code, the benefits the
// offer lists and the texts' keys. Pure, so that node:test can check the order. There is no free account: an account
// exists only for a diver who subscribed; « Continuer sans compte » and « Continuer sans abonnement » create nothing. The one
// exception is an account whose subscription ENDED (keepsFreeSession): it keeps a signed-in session, not subscribed (to-do #239).

/**
 * Where a signed-in account goes: a subscribed one to its logbook, any other one to the offer. A session is kept on
 * the device only for the first.
 * @param {{ subscribed?: boolean, desktopAccess?: boolean }|undefined} user the `user` of the server's sign-in answer
 * @param {boolean} [desktop] the desktop app: the right to it counts as well
 * @returns {'download'|'offer'}
 */
/**
 * The sign-in buttons in the order of the platform (task 2026-11-19-289): « Continuer avec Apple » comes first on iOS
 * (Apple's guidelines), then Google; the e-mail comes last everywhere. Android and the others: Google, Apple, e-mail.
 * @param {boolean} ios
 * @returns {('apple'|'google'|'email')[]}
 */
export function providerOrder(ios) {
  return ios ? ['apple', 'google', 'email'] : ['google', 'apple', 'email'];
}

export function afterSignIn(user, desktop = false) {
  // The desktop app (task 2026-11-27-414): an account that holds the right to it without being a subscriber (a desktop purchase
  // on the web) keeps its session too.
  if (desktop && user?.desktopAccess === true) return 'download';
  return user?.subscribed === true ? 'download' : 'offer';
}

/**
 * « S'abonner » of the free account sheet (Christian, 10 December 2026): it goes straight to the subscription, never to the offer
 * page. A Benthic+ purchase belongs to a Benthic account: a signed-in account goes to the store's purchase sheet at once
 * (`purchase`), any other first to the e-mail sign-in (`signIn`), then to the store's sheet. The desktop app sells nothing in the
 * app (Benthic+ is bought in a store, from a phone, a tablet or, on a Mac, the App Store): it keeps « Découvrir Benthic+ » (`offer`).
 * @param {{ signedIn: boolean, desktop: boolean }} state
 * @returns {'purchase'|'signIn'|'offer'}
 */
export function subscribeRoute({ signedIn, desktop }) {
  if (desktop) return 'offer';
  return signedIn ? 'purchase' : 'signIn';
}

/**
 * Where the e-mail code leads: `afterSignIn`, except that an account without a subscription reached from « S'abonner »
 * (`subscribing`) goes to the store's purchase sheet instead of the offer.
 * @param {{ subscribed?: boolean, desktopAccess?: boolean }|undefined} user
 * @param {boolean} desktop
 * @param {boolean} subscribing
 * @returns {'download'|'offer'|'purchase'}
 */
export function afterSubscribeSignIn(user, desktop, subscribing) {
  const next = afterSignIn(user, desktop);
  return next === 'offer' && subscribing && !desktop ? 'purchase' : next;
}

/**
 * Whether an account that goes to the offer still keeps its session on this device. Task 2026-11-17-265 keeps nothing for an
 * account that never subscribed (there is no free account); the exception (to-do #239, 29 November 2026) is an account whose
 * subscription ENDED: it stays signed in, not subscribed, so that « Gérer le compte » › « Supprimer le compte » is reachable
 * from the app (App Store rule 5.1.1(v)).
 * @param {{ subscribed?: boolean, subscriptionEndedOn?: string|null }|undefined} user the `user` of the server's sign-in answer
 * @returns {boolean}
 */
export function keepsFreeSession(user) {
  return user?.subscribed !== true && typeof user?.subscriptionEndedOn === 'string' && user.subscriptionEndedOn !== '';
}

/** The four cards of the offer, each with its soft colour (docs/mockups-release/android-odplus-offre.dc.html). */
export const BENEFITS = /** @type {const} */ ([
  { key: 'sync', icon: 'sync', tone: 'blue' },
  { key: 'backup', icon: 'cloudDownload', tone: 'green' },
  { key: 'gear', icon: 'briefcase', tone: 'amber' },
  { key: 'certifications', icon: 'idCard', tone: 'violet' },
]);

/**
 * The full-width cards under the four tiles of the offer, in order: « Rappels d’entretien », then « Voyages » (task 2026-12-06-527,
 * android-btplus-offre, ios-btplus-offre), each on its soft colour with its icon on a white square.
 */
export const WIDE_BENEFITS = /** @type {const} */ ([
  { key: 'maintenance', icon: 'wrench', phoneIcon: 'offerBell', tone: 'maintenance' },
  { key: 'trips', icon: 'foldedMap', phoneIcon: 'foldedMap', tone: 'teal' },
]);

/** The three rows of « Ce qui est activé ». */
export const ACTIVATED = /** @type {const} */ (['sync', 'backup', 'gearCertifications']);

/**
 * The counts of the summary card of « Votre carnet est prêt ». The dives and the sites are always there; gear and
 * certifications are Benthic-only data (the `benthic` branch, docs/architecture.md, section 11.3): their rows show
 * once something is stored. `known: false` (the desktop window downloads when it opens the logbook): no card.
 * @param {{ dives: number, sites: number, gear: number, certifications: number, known?: boolean }} c
 * @returns {{ key: 'dives'|'sites'|'gear'|'certifications', n: number }[]}
 */
export function summaryRows(c) {
  if (c.known === false) return [];
  return [
    { key: /** @type {const} */ ('dives'), n: c.dives },
    { key: /** @type {const} */ ('sites'), n: c.sites },
    { key: /** @type {const} */ ('gear'), n: c.gear },
    { key: /** @type {const} */ ('certifications'), n: c.certifications },
  ].filter((row) => row.n > 0 || row.key === 'dives' || row.key === 'sites');
}

/**
 * « Tout ce qui est inclus » (task 2026-11-19-295): the rows of each group, with their icon and soft colour. A row whose
 * feature is not built yet carries `built: false` and is not listed (`includedGroups`): the screen never promises
 * what the app cannot do. Turn `built` on when the feature ships.
 * @typedef {{ key: string, icon: string, tone: 'blue'|'green'|'amber'|'violet'|'red'|'teal', built: boolean }} IncludedRow
 */
// Icons and tones as android-btplus-complet and ios-btplus-complet draw them (task 2026-12-06-518).
export const INCLUDED = /** @type {{ key: string, rows: IncludedRow[] }[]} */ ([
  {
    key: 'carnet',
    rows: [
      { key: 'sync', icon: 'syncArrows', tone: 'blue', built: true },
      { key: 'backup', icon: 'offerBackup', tone: 'green', built: true },
      // Task 2026-12-06-518 (TODO #314): certifications, documents and the emergency card are sealed with the account key.
      { key: 'encrypted', icon: 'encryptedLock', tone: 'blue', built: true },
      { key: 'restore', icon: 'history', tone: 'blue', built: true },
      // Media sync (task 2026-11-23-359, lib/media-sync.js): Benthic+ only, within the account's 10 GiB.
      { key: 'media', icon: 'photo', tone: 'violet', built: true },
      // Apple Santé and Garmin Connect on iPhone and iPad, Garmin Connect alone elsewhere (`includedTitleKey`, task 2026-12-03-488).
      { key: 'watchImport', icon: 'wristComputer', tone: 'violet', built: true },
      { key: 'desktop', icon: 'monitor', tone: 'blue', built: true },
    ],
  },
  {
    key: 'profile',
    rows: [
      { key: 'gear', icon: 'offerGear', tone: 'amber', built: true },
      // Task 2026-12-06-518: kits, and what a dive used beyond the standard types (undergarments, other pieces).
      { key: 'kits', icon: 'kitLayers', tone: 'amber', built: true },
      { key: 'otherGear', icon: 'undergarment', tone: 'amber', built: true },
      { key: 'maintenance', icon: 'offerBell', tone: 'red', built: true },
      { key: 'certifications', icon: 'offerCert', tone: 'violet', built: true },
      { key: 'info', icon: 'person', tone: 'blue', built: true },
      // Task 2026-12-06-527: the trips of the profile (task 523).
      { key: 'trips', icon: 'foldedMap', tone: 'teal', built: true },
      // The mix of each cylinder, recorded with the dive (Christian's decision of 7 December 2026, task 518).
      { key: 'gasAnalysis', icon: 'gasCylinder', tone: 'green', built: true },
      { key: 'gaugePhoto', icon: 'camera', tone: 'amber', built: true },
    ],
  },
  {
    key: 'sites',
    rows: [
      { key: 'divers', icon: 'sites', tone: 'red', built: true },
    ],
  },
  {
    key: 'friends',
    rows: [
      // The dive signatures of tasks 2026-11-24-382 to 387 (Benthic+): built. « Profil public » was never built and left the
      // list with task 2026-12-06-518.
      { key: 'verified', icon: 'shieldCheck', tone: 'green', built: true },
    ],
  },
]);

/**
 * The translation key of a row's title: the watch import names Apple Santé too on iPhone and iPad, the only devices that
 * read it (task 2026-12-03-488).
 * @param {string} key
 * @param {boolean} ios
 */
export function includedTitleKey(key, ios) {
  return key === 'watchImport' && ios ? 'watchImportIos' : key;
}

/** The groups of « Tout ce qui est inclus » with only their built rows; a group left empty is dropped. */
export function includedGroups() {
  return INCLUDED.map((g) => ({ key: g.key, rows: g.rows.filter((r) => r.built) })).filter((g) => g.rows.length > 0);
}
