// @ts-check
// The plan of the desktop app (task 2026-12-03-483): what the diver bought, as the activation screens, « Votre forfait » and the
// account sheet show it. Two plans open the desktop app (lib/desktop-access.js decides whether it is open):
//   - Benthic Bureau (`bureau`): a one-time purchase on benthicdivelog.app; the logbook stays on this computer, no server;
//   - Benthic+ (`plus`): the annual subscription of Google Play or the App Store; it includes the desktop app and the sync.
// No plan (`''`): the account holds neither, or its Benthic+ subscription ended.
//
// Pure, so that node:test can check every rule; the reactive state is lib/desktop-access.svelte.js.

/** The stores' pages where a subscription is renewed or managed (the prices are in the translations). */
export const STORE_SUBSCRIPTION_PAGES = Object.freeze({
  apple: 'https://apps.apple.com/account/subscriptions',
  google: 'https://play.google.com/store/account/subscriptions',
});

/**
 * Benthic+ in the App Store, which « S’abonner dans l’App Store » of « Découvrir Benthic+ » opens on a Mac (task 2026-12-04-493).
 * PLACEHOLDER: the same address as the site's (site/build.mjs) until the App Store listing exists; replace both with its id.
 */
export const BENTHIC_PLUS_APP_STORE = 'https://apps.apple.com/app/id0000000000';

/**
 * @typedef {'bureau'|'plus'|''} Plan
 * @typedef {'apple'|'google'|''} Store
 * @typedef {{ plan: Plan, endsOn: string, store: Store, dataDeletedOn: string, bureauStore: 'apple'|'' }} PlanInfo
 *   `endsOn`: the last day paid of Benthic+ (`YYYY-MM-DD`), '' for Benthic Bureau; `store`: where Benthic+ was bought, '' when
 *   the server does not say; `dataDeletedOn`: the day the Benthic+ data of an ended subscription is deleted; `bureauStore`:
 *   'apple' when Benthic Bureau was bought in the Mac App Store (task 588), '' for the web or when the server does not say.
 */

const day = (/** @type {unknown} */ v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');
const store = (/** @type {unknown} */ v) => /** @type {Store} */ (v === 'apple' || v === 'google' ? v : '');

/**
 * The plan in the server's account answer (lib/server-api.js `overviewOf`). The desktop access the server computed decides
 * whether there is a plan; its source says which one (Benthic+ wins when the account holds both: it is the larger plan).
 * @param {import('./server-api.js').AccountOverview} overview
 * @returns {PlanInfo}
 */
export function planFromOverview(overview) {
  const plus = overview.benthicPlus;
  const granted = overview.desktopAccess?.granted === true;
  const source = overview.desktopAccess?.source;
  /** @type {Plan} */
  let plan = '';
  if (granted) plan = plus?.active || source === 'benthic_plus' ? 'plus' : source === 'benthic_desktop' || overview.benthicDesktop?.purchased ? 'bureau' : 'plus';
  return {
    plan,
    endsOn: plan === 'plus' ? day(plus?.endsOn) || day(overview.subscription?.renewsOn) : '',
    store: store(plus?.storeName) || store(overview.subscription?.store),
    dataDeletedOn: plan ? '' : day(plus?.dataDeletedOn),
    bureauStore: plan === 'bureau' && overview.benthicDesktop?.store === 'apple' ? 'apple' : '',
  };
}

/** « Achat unique dans l’App Store » or « Achat unique »: how Benthic Bureau was bought. @param {'apple'|''} bureauStore */
export const oneTimeKey = (bureauStore) => (bureauStore === 'apple' ? 'desktopPlan.plan.oneTimeAppStore' : 'desktopPlan.plan.oneTime');

/**
 * « Renouveler Benthic+ » of an account with no plan: the store's subscriptions page when this computer can open it, else the
 * line that sends the diver to their phone or tablet. Google Play's page opens in any browser; the App Store's only on a Mac.
 * An unknown store (the server does not say) is the phone or tablet line.
 * @param {{ store: Store, mac: boolean }} where
 * @returns {{ url: string, line: 'appStore'|'googlePlay'|'device' }}
 */
export function renewalOf({ store: s, mac }) {
  if (s === 'google') return { url: STORE_SUBSCRIPTION_PAGES.google, line: 'googlePlay' };
  if (s === 'apple' && mac) return { url: STORE_SUBSCRIPTION_PAGES.apple, line: 'appStore' };
  return { url: '', line: 'device' };
}

/**
 * « Gérer l'abonnement » of « Votre forfait »: the store's subscriptions page, or none (the subscription is managed on the
 * phone or tablet that bought it).
 * @param {{ store: Store, mac: boolean }} where
 */
export const manageUrl = (where) => renewalOf(where).url;

/**
 * The checked rows of « Votre forfait », as keys of `desktopPlan.sheet` in the translations. The Mac says « ce Mac » and « Mac compris ».
 * @param {Plan} plan
 * @param {boolean} mac
 * @returns {string[]}
 */
export function planFeatures(plan, mac) {
  if (plan === 'bureau') return mac ? ['bureauAppMac', 'bureauLogbookMac', 'bureauFiles'] : ['bureauApp', 'bureauLogbook', 'bureauFiles'];
  if (plan === 'plus') return [mac ? 'plusDevicesMac' : 'plusDevices', 'plusSync', 'plusGear', 'plusNotifications'];
  return [];
}

/**
 * Which screen the desktop window without a logbook shows, from the account and its plan (task 2026-12-03-483):
 *   - `activation`: nobody signed in (« Pour commencer », sign in, buy Benthic Bureau, try the sample logbook);
 *   - `noPlan`: an account with no plan (« Aucun forfait actif »), also right after signing in to an account the device does
 *     not keep (`noPlanEmail`: the address typed, never a session);
 *   - `plan`: an account with a plan (« Pour commencer » with the plan line, then create or import).
 * @param {{ signedIn: boolean, granted: boolean|null, noPlanEmail?: string }} s `granted`: the last check's answer
 * @returns {'activation'|'noPlan'|'plan'}
 */
export function activationView({ signedIn, granted, noPlanEmail = '' }) {
  if (!signedIn) return noPlanEmail ? 'noPlan' : 'activation';
  return granted === false ? 'noPlan' : 'plan';
}

/**
 * The buttons of the read-only banner (point 9 of the task): « Exporter le carnet » when there is something to export,
 * « Acheter Benthic Bureau » always, and « Renouveler Benthic+ » only on a Mac whose subscription was the App Store's. Without
 * that button, the text sends the diver to their phone or tablet to renew.
 * @param {{ hasDives: boolean, store: Store, mac: boolean }} s
 * @returns {{ buttons: ('export'|'buy'|'renew')[], renewOnDevice: boolean }}
 */
export function readOnlyActions({ hasDives, store: s, mac }) {
  const renew = mac && s === 'apple';
  return { buttons: [...(hasDives ? /** @type {const} */ (['export']) : []), 'buy', ...(renew ? /** @type {const} */ (['renew']) : [])], renewOnDevice: !renew };
}
