// @ts-check
// The settings follow the account (decided on 30 November 2026; docs/account-sync.md, « Settings »). Pure rules, no
// screen and no platform code, so that node:test drives them with two devices over real git
// (tests/app/settings-sync.test.mjs).
//
// The account copy is one file of the account data, `settings/settings.json`:
//   { format: 1, values: { "app.theme": "dark", "core.gfLow": 30, … }, setAt: { "app.theme": "<ISO time>", … }, updatedAt }
// A key is in `setAt` only once the diver changed it on some device: the defaults of a device are never in the file, so
// they never overwrite another device's choice. A key in `setAt` without a value in `values` was set back to its default
// (a core preference « forgotten », as Subsurface's reset does). Each key is merged on its own: the later `setAt` wins.
//
// The device keeps its own copy (lib/device-store.js: the values as before, plus `bc.settingsSetAt`), read at once at
// start and used offline; `syncSettings` makes the two agree, key by key, in both directions.
import { sortedJson } from './file-store.js';

/** The folder of the account data that holds the settings (lib/account-sync.js, SYNCED_PREFIXES). */
export const SETTINGS_FOLDER = 'settings/';
/** The one file of the settings. */
export const SETTINGS_PATH = 'settings/settings.json';

/**
 * The time given to the values a device held before settings followed the account: earlier than any change made since,
 * so that every real change wins over them. Two devices that both had a value before keep the one the account received
 * first (a tie goes to the account's copy), so a second device never overwrites the first.
 */
export const MIGRATED_AT = '2000-01-01T00:00:00.000Z';

/**
 * The app's own settings that stay on each device (lib/settings.svelte.js, AppSettings): what this device downloads of the
 * dives' photos and videos is about its own storage (« Photos sur cet appareil »).
 */
export const DEVICE_APP_KEYS = Object.freeze(['mediaPhotos', 'mediaVideos']);

/**
 * The core's preferences that are not settings of the diver: the remembered dive computers (pairing state, kept apart in
 * `bc.diveComputers`), values the app derives or forces at each start, the actions, and the preferences the app no longer
 * sets (the depth grid; the three ceiling switches, replaced by the profile's layer buttons, task 2026-12-21-637).
 */
export const DEVICE_CORE_KEYS = Object.freeze(['diveComputerList', 'forgetDiveComputer', 'sacFactor', 'displayDefaultTankInfos', 'threeMGrid', 'dcCeiling', 'redCeiling', 'calcCeiling']);

/** @param {string} key a key of the file: `app.<name>` or `core.<name>` */
export function isSyncedSetting(key) {
  if (key.startsWith('app.')) return !DEVICE_APP_KEYS.includes(key.slice(4));
  if (key.startsWith('core.')) return !DEVICE_CORE_KEYS.includes(key.slice(5));
  return false;
}

/**
 * @typedef {Object} SettingsState
 * @property {Record<string, unknown>} values the value of each key that has one (a key set back to its default has none)
 * @property {Record<string, string>} setAt when the diver last changed each key, ISO time with milliseconds
 */

/**
 * @typedef {Object} SettingsFile
 * @property {1} format
 * @property {Record<string, unknown>} values
 * @property {Record<string, string>} setAt
 * @property {string} updatedAt the latest `setAt`: the same content gives the same bytes on every device
 */

/** @param {unknown} a @param {unknown} b */
const same = (a, b) => sortedJson(a) === sortedJson(b);

/** @param {Record<string, unknown>} object @param {string} key */
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** @param {any} file @returns {SettingsState} */
export function stateOf(file) {
  const values = file && typeof file.values === 'object' && file.values ? file.values : {};
  const setAt = file && typeof file.setAt === 'object' && file.setAt ? file.setAt : {};
  return { values: { ...values }, setAt: Object.fromEntries(Object.entries(setAt).filter(([, at]) => typeof at === 'string')) };
}

/** @param {SettingsState} state @returns {SettingsFile} */
export function settingsFile(state) {
  const values = Object.fromEntries(Object.keys(state.values).filter((k) => has(state.setAt, k)).sort().map((k) => [k, state.values[k]]));
  const setAt = Object.fromEntries(Object.keys(state.setAt).sort().map((k) => [k, state.setAt[k]]));
  const updatedAt = Object.values(setAt).reduce((a, b) => (b > a ? b : a), MIGRATED_AT);
  return { format: 1, values, setAt, updatedAt };
}

/**
 * One key of two versions: the later `setAt` wins; a tie keeps `preferred` (the account's copy).
 * @param {SettingsState} preferred @param {SettingsState} other @param {string} key
 * @returns {SettingsState} the winner
 */
function winner(preferred, other, key) {
  const p = preferred.setAt[key];
  const o = other.setAt[key];
  if (p === undefined) return other;
  if (o === undefined) return preferred;
  return o > p ? other : preferred;
}

/** @param {SettingsState} state @param {string} key */
const entry = (state, key) => ({ at: state.setAt[key], present: has(state.values, key), value: state.values[key] });

/** @param {ReturnType<typeof entry>} a @param {ReturnType<typeof entry>} b */
const sameEntry = (a, b) => a.at === b.at && a.present === b.present && (!a.present || same(a.value, b.value));

/**
 * The merge of the settings file two devices changed (lib/account-sync.js, `resolveFile`; lib/account-join.js). Key by
 * key, the later `setAt` wins; a tie goes to `theirs` (the server's side, the one that reached the account first). A key
 * both sides changed since `base` to different values is reported: a real edit on two devices. Unknown keys (a newer
 * version of the app) are kept.
 * @param {any} base @param {any} ours @param {any} theirs
 * @returns {{ value: SettingsFile|null, conflicts: { key: string }[] }}
 */
export function mergeSettingsFile(base, ours, theirs) {
  if (ours === null && theirs === null) return { value: null, conflicts: [] };
  // A deleted file loses to one that holds settings: nothing in the app deletes it.
  if (ours === null) return { value: settingsFile(stateOf(theirs)), conflicts: [] };
  if (theirs === null) return { value: settingsFile(stateOf(ours)), conflicts: [] };
  const b = stateOf(base);
  const o = stateOf(ours);
  const t = stateOf(theirs);
  /** @type {SettingsState} */
  const out = { values: {}, setAt: {} };
  /** @type {{ key: string }[]} */
  const conflicts = [];
  for (const key of [...new Set([...Object.keys(o.setAt), ...Object.keys(t.setAt)])].sort()) {
    const win = winner(t, o, key);
    out.setAt[key] = win.setAt[key];
    if (has(win.values, key)) out.values[key] = win.values[key];
    if (base && has(o.setAt, key) && has(t.setAt, key)) {
      const be = entry(b, key);
      const oe = entry(o, key);
      const te = entry(t, key);
      const valueOf = (/** @type {ReturnType<typeof entry>} */ e) => (e.present ? sortedJson(e.value) : '');
      if (!sameEntry(oe, be) && !sameEntry(te, be) && valueOf(oe) !== valueOf(te)) conflicts.push({ key });
    }
  }
  return { value: settingsFile(out), conflicts };
}

/**
 * What the device and the account's copy must do to agree, key by key: the later `setAt` wins; a tie goes to the
 * account's copy.
 * @param {SettingsState} local the device's settings (only the keys the diver changed)
 * @param {any} file the account's copy in the store, or null
 * @returns {{ file: SettingsFile, write: boolean, incoming: Record<string, { at: string, present: boolean, value?: unknown }> }}
 *   `file`: the copy to keep; `write`: it differs from the stored one; `incoming`: the keys the device must take
 */
export function reconcileSettings(local, file) {
  const account = stateOf(file);
  /** @type {SettingsState} */
  const out = { values: {}, setAt: {} };
  /** @type {Record<string, { at: string, present: boolean, value?: unknown }>} */
  const incoming = {};
  for (const key of new Set([...Object.keys(local.setAt), ...Object.keys(account.setAt)])) {
    const win = winner(account, local, key);
    out.setAt[key] = win.setAt[key];
    if (has(win.values, key)) out.values[key] = win.values[key];
    if (win === account && isSyncedSetting(key)) {
      const theirs = entry(account, key);
      if (!sameEntry(theirs, entry(local, key))) incoming[key] = has(account.values, key) ? { at: theirs.at, present: true, value: account.values[key] } : { at: theirs.at, present: false };
    }
  }
  const next = settingsFile(out);
  // Nothing changed anywhere: no file (a new device never uploads its defaults).
  const empty = !Object.keys(next.setAt).length;
  return { file: next, write: !empty && (!file || !same(next, settingsFile(account)) || file.format !== 1), incoming };
}

/**
 * « Garder seulement les données de mon compte » (task 2026-12-06-520): the device takes the account's settings as they are, whatever their
 * times. Every synced key of the account's copy is taken with its own time; a synced key the device changed and the account
 * never did goes back to its default and is forgotten (`forget`), so that the next merge does not send another account's
 * choice. The settings that stay on each device are not touched.
 * @param {SettingsState} local the device's settings
 * @param {any} file the account's copy, or null
 * @returns {Record<string, { at: string, present: boolean, value?: unknown, forget?: boolean }>} for `applyIncomingSettings`
 */
export function takenSettings(local, file) {
  const account = stateOf(file);
  /** @type {Record<string, { at: string, present: boolean, value?: unknown, forget?: boolean }>} */
  const incoming = {};
  for (const key of Object.keys(account.setAt)) {
    if (!isSyncedSetting(key)) continue;
    const theirs = entry(account, key);
    if (sameEntry(theirs, entry(local, key))) continue;
    incoming[key] = has(account.values, key) ? { at: theirs.at, present: true, value: account.values[key] } : { at: theirs.at, present: false };
  }
  for (const key of Object.keys(local.setAt)) {
    if (!isSyncedSetting(key) || has(account.setAt, key)) continue;
    incoming[key] = { at: '', present: false, forget: true };
  }
  return incoming;
}

/**
 * The keys whose value differs between two snapshots of one scope (`app` or `core`): a key added, removed or changed.
 * @param {string} scope @param {Record<string, unknown>} before @param {Record<string, unknown>} after
 * @returns {string[]} `<scope>.<name>`, synced keys only
 */
export function changedKeys(scope, before, after) {
  const out = [];
  for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (has(before, name) !== has(after, name) || !same(before[name], after[name])) out.push(`${scope}.${name}`);
  }
  return out.filter(isSyncedSetting);
}

/**
 * The first time a device runs this version: which of the settings it already holds count as the diver's. Only a value
 * the diver changed counts: an app setting that differs from its default, a core preference the device kept (the device
 * kept only what the diver changed, plus the values Benthic forces at start, which are left out when they equal Benthic's
 * default), the text size when it is not Normale, the logbook's name when it has one. Each gets `MIGRATED_AT`.
 * @param {{ app: Record<string, unknown>, appDefaults: Record<string, unknown>, core: Record<string, unknown>, coreForced: Record<string, unknown>, textSize: string|null, logbookName?: string|null }} held
 * @returns {Record<string, string>}
 */
export function migratedSetAt({ app, appDefaults, core, coreForced, textSize, logbookName = null }) {
  /** @type {Record<string, string>} */
  const setAt = {};
  for (const [name, value] of Object.entries(app)) {
    if (!has(appDefaults, name) || same(value, appDefaults[name])) continue;
    if (isSyncedSetting(`app.${name}`)) setAt[`app.${name}`] = MIGRATED_AT;
  }
  for (const [name, value] of Object.entries(core)) {
    if (has(coreForced, name) && same(value, coreForced[name])) continue;
    if (isSyncedSetting(`core.${name}`)) setAt[`core.${name}`] = MIGRATED_AT;
  }
  if (textSize && textSize !== 'normal') setAt['app.textSize'] = MIGRATED_AT;
  if (logbookName) setAt['app.logbookName'] = MIGRATED_AT;
  return setAt;
}

/**
 * @typedef {Object} LocalSettings the device's side (lib/settings.svelte.js in the app, a plain object in the tests)
 * @property {() => SettingsState} state the keys the diver changed, with their values and times
 * @property {(incoming: Record<string, { at: string, present: boolean, value?: unknown }>) => Promise<void>|void} apply
 *   takes the account's values: changes the device's settings and its `setAt`, without counting them as changes of this device
 */

/**
 * The device's settings and the account's copy in the store agree: what the account holds that is newer is applied on the
 * device, what the device holds that is newer is written to the copy as a tracked change (the sync sends it). Safe to run
 * at any time and as often as wanted; a change the sync made to the file meanwhile makes it read again.
 * @param {{ store: import('./file-store.js').FileStore, local: LocalSettings }} deps
 * @returns {Promise<{ wrote: boolean, applied: string[] }>}
 */
export async function syncSettings({ store, local }) {
  for (let tries = 0; tries < 3; tries++) {
    let snapshot;
    try {
      snapshot = await store.readSnapshot(SETTINGS_PATH);
    } catch {
      snapshot = { text: null, value: null }; // unreadable: rewritten from the device's values
    }
    const { file, write, incoming } = reconcileSettings(local.state(), snapshot.value);
    if (write && !(await store.trackedBatchIfUnchanged([[SETTINGS_PATH, snapshot.text]], { writes: [[SETTINGS_PATH, file]] }))) continue;
    const applied = Object.keys(incoming);
    if (applied.length) await local.apply(incoming);
    return { wrote: write, applied };
  }
  return { wrote: false, applied: [] };
}
