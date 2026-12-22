import { siteUrl } from './site-address.js';
// @ts-check
// Who may use the desktop app (tasks 2026-11-27-414, 416 and 2026-12-03-483). The desktop app has no licence key: signing in to a Benthic
// account that holds the right unlocks it (Benthic+, the annual subscription, or Benthic Desktop, the one-time web purchase with no end date;
// the server returns the two apart, lib/server-api.js `benthicPlus` and `benthicDesktop`, and the desktop access computed from them). The app checks the right in the background each time it is online and keeps
// the time of the last check that worked. Offline, the right stands for a grace period of 30 days from that check (the count
// restarts at each success); from day 25 a banner asks to connect. With no valid right the whole logbook opens read only:
// viewed and exported, never changed. A diver is never locked out of their own logbook.
//
// Pure, with the clock given, so that node:test can check every rule. The reactive copy is lib/desktop-access.svelte.js.
import { planFromOverview } from './desktop-plan.js';

/** Days the right stands from the last successful check. */
export const GRACE_DAYS = 30;
/** From this day since the last check the banner asks the diver to connect. */
export const WARNING_FROM_DAY = 25;

const DAY_MS = 24 * 3600 * 1000;

/** The device-store keys (`bc.<name>`, values as text). */
export const KEYS = Object.freeze({
  /** When the right was last checked with the server and answered (ms since the epoch). */
  checkedAt: 'bc.desktopAccessCheckedAt',
  /** The answer of that check: `'1'` the account holds the right, `'0'` it does not. */
  granted: 'bc.desktopAccessGranted',
  /** The day the Benthic+ subscription ended, as the server said (`YYYY-MM-DD`), kept for the read-only banner. */
  endedOn: 'bc.desktopAccessEndedOn',
  /** The latest time the clock has shown: a clock set back does not give back days of grace. */
  seenAt: 'bc.desktopAccessSeenAt',
  /** Task 2026-12-03-483: the plan of the last check, `bureau` or `plus` ('' none; lib/desktop-plan.js). */
  plan: 'bc.desktopPlan',
  /** The last day paid of Benthic+ (`YYYY-MM-DD`), for « Jusqu'au … ». */
  planEndsOn: 'bc.desktopPlanEndsOn',
  /** Where Benthic+ was bought (`apple`, `google`): kept after the subscription ends, when the server no longer says it. */
  planStore: 'bc.desktopPlanStore',
  /** Task 2026-12-22-648: `'1'` when the Benthic+ plan is Benthic+ for life (bought once, no end date). */
  planLifetime: 'bc.desktopPlanLifetime',
  /** Task 2026-12-22-651: `'1'` when the account owns Benthic Desktop, so Benthic+ for life is 30 % off for it. */
  lifetimeDiscount: 'bc.desktopLifetimeDiscount',
  /** The day the Benthic+ data of an ended subscription is deleted. */
  dataDeletedOn: 'bc.desktopDataDeletedOn',
});

/**
 * @typedef {'ok'|'warning'|'readOnly'} AccessStatus
 * @typedef {'never'|'none'|'ended'|'graceOver'} ReadOnlyReason
 *   `never`: no account signed in (or nothing known yet); `none`: the account holds neither Benthic+ nor Benthic Desktop;
 *   `ended`: the server says the Benthic+ subscription ended (a Benthic Desktop purchase never ends, so it never leads here);
 *   `graceOver`: the right was there at the last check, which is more than 30 days ago.
 * @typedef {{
 *   status: AccessStatus,
 *   reason: ReadOnlyReason|null,
 *   daysSinceCheck: number|null,
 *   daysLeft: number|null,
 *   endedOn: string,
 * }} AccessState
 */

/**
 * The state of the right, from what the device remembers.
 * @param {{ signedIn: boolean, granted: boolean|null, endedOn?: string, checkedAt: number|null, now: number }} input
 *   `granted`: the answer of the last successful check (null: none yet); `now`: ms since the epoch
 * @returns {AccessState}
 */
export function accessState({ signedIn, granted, endedOn = '', checkedAt, now }) {
  if (!signedIn || granted === null) return { status: 'readOnly', reason: 'never', daysSinceCheck: null, daysLeft: null, endedOn: '' };
  if (granted === false) return { status: 'readOnly', reason: endedOn ? 'ended' : 'none', daysSinceCheck: null, daysLeft: null, endedOn };
  // Signed in and granted, but no time was ever kept: nothing proves the check, so the grace is over.
  if (checkedAt === null || !Number.isFinite(checkedAt)) return { status: 'readOnly', reason: 'graceOver', daysSinceCheck: null, daysLeft: 0, endedOn: '' };
  const elapsed = Math.max(0, now - checkedAt);
  const daysSinceCheck = Math.floor(elapsed / DAY_MS);
  // The grace ends 30 days after the check, to the millisecond: at exactly 30 days the right still stands, a day later it does not.
  if (elapsed > GRACE_DAYS * DAY_MS) return { status: 'readOnly', reason: 'graceOver', daysSinceCheck, daysLeft: 0, endedOn: '' };
  const daysLeft = Math.ceil((GRACE_DAYS * DAY_MS - elapsed) / DAY_MS);
  return { status: daysSinceCheck >= WARNING_FROM_DAY ? 'warning' : 'ok', reason: null, daysSinceCheck, daysLeft, endedOn: '' };
}

/** Whether the logbook is read only in this state. @param {AccessState} state */
export const isReadOnly = (state) => state.status === 'readOnly';

/**
 * The clock the grace period is counted on: never earlier than the latest time seen, so that setting the clock back does not
 * give back the days.
 * @param {number} clock `Date.now()`
 * @param {number|null} seenAt
 */
export const trustedNow = (clock, seenAt) => (seenAt !== null && Number.isFinite(seenAt) && seenAt > clock ? seenAt : clock);

/**
 * The right the desktop app keeps from the server's account answer (lib/server-api.js `overviewOf`): the desktop access the
 * server computed (Benthic+ active OR Benthic Desktop purchased), and the day the Benthic+ subscription ended, which the banner of a
 * read-only logbook names. A Benthic Desktop purchase has no end date, so only a refund (or no purchase) leaves the app without it.
 * Null when the answer does not say.
 * @param {import('./server-api.js').AccountOverview} overview
 * @returns {({ granted: boolean, endedOn?: string } & Partial<import('./desktop-plan.js').PlanInfo>)|null}
 */
export function rightFromOverview(overview) {
  const access = overview.desktopAccess;
  if (!access) return null;
  return { granted: access.granted, ...(overview.benthicPlus?.endedOn ? { endedOn: overview.benthicPlus.endedOn } : {}), ...planFromOverview(overview) };
}

/**
 * What a check that worked leaves on the device. The store is kept only when the answer names one: the server stops naming it
 * once the subscription ended, and « Renouveler Benthic+ » still needs it.
 * @param {{ granted: boolean, endedOn?: string } & Partial<import('./desktop-plan.js').PlanInfo>} right the server's
 *   `desktopAccess.granted`, the day `benthicPlus` ended and the plan (lib/desktop-plan.js `planFromOverview`)
 * @param {number} now
 * @returns {Record<string, string>} the values to store, by key
 */
export function checkResult(right, now) {
  return {
    [KEYS.checkedAt]: String(now),
    [KEYS.granted]: right.granted ? '1' : '0',
    [KEYS.endedOn]: right.granted ? '' : right.endedOn ?? '',
    [KEYS.seenAt]: String(now),
    [KEYS.plan]: right.granted ? right.plan || 'plus' : '',
    [KEYS.planEndsOn]: right.granted ? right.endsOn ?? '' : '',
    [KEYS.planLifetime]: right.granted && right.lifetime ? '1' : '',
    [KEYS.lifetimeDiscount]: right.lifetimeDiscount ? '1' : '',
    [KEYS.dataDeletedOn]: right.granted ? '' : right.dataDeletedOn ?? '',
    ...(right.store ? { [KEYS.planStore]: right.store } : {}),
  };
}

/**
 * What the device remembers, read from a store with `getItem`.
 * @param {{ getItem: (key: string) => string|null }} store
 * @returns {{ granted: boolean|null, endedOn: string, checkedAt: number|null, seenAt: number|null, plan: import('./desktop-plan.js').Plan, planEndsOn: string, planLifetime: boolean, lifetimeDiscount: boolean, store: import('./desktop-plan.js').Store, dataDeletedOn: string }}
 */
export function remembered(store) {
  const granted = store.getItem(KEYS.granted);
  const plan = store.getItem(KEYS.plan);
  const planStore = store.getItem(KEYS.planStore);
  const num = (/** @type {string|null} */ v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    granted: granted === '1' ? true : granted === '0' ? false : null,
    endedOn: store.getItem(KEYS.endedOn) ?? '',
    checkedAt: num(store.getItem(KEYS.checkedAt)),
    seenAt: num(store.getItem(KEYS.seenAt)),
    plan: plan === 'bureau' || plan === 'plus' ? plan : '',
    planEndsOn: store.getItem(KEYS.planEndsOn) ?? '',
    planLifetime: store.getItem(KEYS.planLifetime) === '1',
    lifetimeDiscount: store.getItem(KEYS.lifetimeDiscount) === '1',
    store: planStore === 'apple' || planStore === 'google' ? planStore : '',
    dataDeletedOn: store.getItem(KEYS.dataDeletedOn) ?? '',
  };
}

/**
 * Whether the logbook of this window is a document the diver saves (Benthic Desktop, task 2026-12-14-596). The one place that tells a
 * Benthic Desktop buyer from a Benthic+ subscriber, whose logbook is the account's and stays as it is: everything of the document
 * asks here (lib/desktop-document.svelte.js `documentOn`). A buyer whose right cannot be checked, or who signed out, keeps the
 * document that is open (read only, « Enregistrer sous… » still offered), and so does one who subscribed to Benthic+ until « Conserver
 * « Mon carnet » ? » is answered (task 2026-12-14-598).
 * @param {{ enforced: boolean, sample: boolean, plan: import('./desktop-plan.js').Plan, account: boolean, hasDocument: boolean }} state
 *   `enforced`: the desktop app's own window, where the right applies; `account`: the logbook belongs to an account or a repository of
 *   before the documents; `hasDocument`: this computer has a document already
 */
export function documentMode({ enforced, sample, plan, account, hasDocument }) {
  if (!enforced || sample || account) return false;
  return plan === 'bureau' || hasDocument;
}

/**
 * Where the desktop app is bought on the web (the payment provider is not chosen yet, so the address is configuration:
 * `VITE_DESKTOP_PURCHASE_URL`, else the public site's page in the app's language: /fr/bureau in French, /desktop
 * otherwise: English is at the site's root).
 * @param {unknown} configured
 * @param {string} [language] the interface language (`fr`, `en`…)
 * @returns {string}
 */
export function purchaseUrl(configured, language = 'en') {
  const url = typeof configured === 'string' ? configured.trim() : '';
  if (/^https:\/\//.test(url)) return url;
  return siteUrl(language, 'desktop');
}

/**
 * The rules of what a read-only logbook may do, in one list so that the screens and the tests read the same thing.
 * `false` while read only.
 * @param {boolean} readOnly
 */
export function allowed(readOnly) {
  return Object.freeze({
    view: true,
    export: true,
    add: !readOnly,
    edit: !readOnly,
    delete: !readOnly,
    import: !readOnly,
    sync: !readOnly,
  });
}

/**
 * The commands and menu entries of the desktop logbook that add, change, delete or send something. In a read-only logbook
 * none of them is offered, and a shortcut for one does nothing but say so.
 */
export const WRITE_COMMANDS = Object.freeze(
  new Set([
    'new', 'import', 'download', 'manual', 'edit', 'editTogether', 'delete', 'merge', 'paste', 'addToTrip', 'shiftTime', 'sign',
    'renumberFrom', 'renumber', 'undo', 'redo', 'mergePrevious', 'mergeNext', 'newLogbook', 'rename',
  ]),
);

/**
 * The menu entries a read-only logbook keeps: the writing ones go, and a divider left first, last or doubled goes with them.
 * @template {{ key: string }} E
 * @param {E[]} entries
 * @returns {E[]}
 */
export function readOnlyEntries(entries) {
  const kept = entries.filter((e) => !WRITE_COMMANDS.has(e.key));
  /** @type {E[]} */
  const out = [];
  for (const e of kept) {
    if (e.key === 'separator' && (!out.length || out[out.length - 1].key === 'separator')) continue;
    out.push(e);
  }
  while (out.length && out[out.length - 1].key === 'separator') out.pop();
  return out;
}
