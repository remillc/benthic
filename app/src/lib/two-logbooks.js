// @ts-check
// « Quel carnet gardez-vous ? » (inbox task 2026-12-10-567, to-do #347): a sign-in to Benthic+ where the account holds a
// logbook and this device holds another one with dives. The diver keeps one:
//   - the account's: the account's logbook is copied to the device, and only then is the device's removed from the app. On
//     the desktop app the device's logbook is first written to a .benthic file in Downloads; phones and tablets write no
//     file (inbox task 2026-12-15-603): the diver exports either logbook from its card (« Exporter ce carnet ») before choosing;
//   - the device's: it replaces the account's logbook on the server as a new version (never a forced push), so the old one
//     stays in the account's history, where « Sauvegarde et restauration » brings it back.
// Nothing is erased on a failure. This file holds the rules and the order of the work, pure apart from what it is given,
// so that node:test drives both ways with fakes; the screen is FirstLaunchTwoLogbooks.svelte.

import { deviceStore } from './device-store.js';
import { repositoryKey } from './server-logbook.js';

/**
 * The device-store key that remembers which account the device's own logbook was last synced with (the account's
 * repository, as `repositoryKey` writes it). Set when the device's logbook is sent to an account (the upload after a
 * sign-in, or « Garder ce carnet » on the device's card); removed with the device's logbook.
 */
export const DEVICE_ACCOUNT_KEY = 'bc.deviceLogbookAccount';

/**
 * The account the device's logbook was last synced with, as kept (null: none, or never recorded).
 * @param {{ getItem: (key: string) => string|null }} [store]
 */
export function deviceLogbookAccount(store = deviceStore) {
  return store.getItem(DEVICE_ACCOUNT_KEY);
}

/**
 * The device's logbook is now this account's: it was sent to it, or it replaced the account's logbook.
 * @param {string} repositoryUrl the account's repository
 * @param {{ setItem: (key: string, value: string) => void }} [store]
 */
export function rememberDeviceAccount(repositoryUrl, store = deviceStore) {
  store.setItem(DEVICE_ACCOUNT_KEY, repositoryKey(repositoryUrl));
}

/**
 * The device's logbook is gone: nothing to remember.
 * @param {{ removeItem: (key: string) => void }} [store]
 */
export function forgetDeviceAccount(store = deviceStore) {
  store.removeItem(DEVICE_ACCOUNT_KEY);
}

/**
 * Whether the device's logbook was last synced with this same account: it is not « different », the account's logbook
 * is synced as before, without the question.
 * @param {string|null} remembered the value kept under DEVICE_ACCOUNT_KEY
 * @param {string} repositoryUrl the signed-in account's repository
 */
export function sameAccount(remembered, repositoryUrl) {
  return !!remembered && !!repositoryUrl && remembered === repositoryKey(repositoryUrl);
}

/**
 * What a card says of a logbook: its dives, its sites (distinct names) and the date of its latest dive ('' without one).
 * @param {{ site?: string, date?: string }[]} rows the dives the core listed
 * @returns {{ dives: number, sites: number, last: string }}
 */
export function logbookSummary(rows) {
  const sites = new Set(rows.map((d) => d.site).filter(Boolean));
  let last = '';
  for (const d of rows) if (d.date && d.date > last) last = d.date;
  return { dives: rows.length, sites: sites.size, last };
}

/**
 * A moment (ms since 1970) as a local date and time without zone, as the cards' « Dernière modification » reads it
 * (lib/format.js, formatTimeAgo); '' when unknown.
 * @param {number|undefined|null} ms
 */
export function localIsoOf(ms) {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

/**
 * When the account's logbook last changed: its newest version (the core's history of the logbook it holds, after the
 * download). '' when it cannot be read: the card then says when its latest dive was.
 * @param {{ history: (action: string, args?: string[]) => Promise<any> }} core
 */
export async function accountChanged(core) {
  try {
    const log = await core.history('log', ['0', '1', '0']);
    const time = Number(log?.commits?.[0]?.time);
    return localIsoOf(time > 0 ? time * 1000 : 0);
  } catch {
    return '';
  }
}

/**
 * The name of the .benthic file the device's logbook is written to: « Carnet du 10 déc. 2026.benthic » (the words from
 * the translations, the date short, in the language shown). The platform makes it free (« (2) ») where it saves it.
 * @param {(key: string, values?: Record<string, unknown>) => string} t
 * @param {string} locale
 * @param {Date} [now]
 */
export function backupFileName(t, locale, now = new Date()) {
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(now);
  // A name for every file system: no separators or reserved characters (a locale's date may use « / »).
  const stem = t('twoLogbooks.fileName', { date }).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim();
  return `${stem}.benthic`;
}

/**
 * Where the file went, as the texts name it: « Téléchargements » (Android, desktop), « Fichiers › Benthic » (iOS).
 * @param {'downloads'|'files'} place
 */
export function placeKey(place) {
  return place === 'files' ? 'twoLogbooks.placeFiles' : 'twoLogbooks.placeDownloads';
}

/**
 * The error a way stopped on: `UNREACHABLE` is « Le serveur ne répond pas »; anything else the same screen (nothing
 * was erased either way), with the server's error noted in the console.
 * @param {unknown} e
 * @returns {string}
 */
export function failureCode(e) {
  return String(/** @type {any} */ (e)?.code ?? 'FAILED');
}

/**
 * @typedef {Object} KeepAccountDeps
 * @property {(() => Promise<{ name: string, place: 'downloads'|'files' }>)|null} [writeDeviceFile] writes the device's logbook to
 *   a .benthic file the diver sees; rejects when it could not be written. Only the desktop app gives it: phones and tablets
 *   write no file (inbox task 2026-12-15-603)
 * @property {() => Promise<unknown>} downloadAccount the account's logbook copied to the device (the core's git sync)
 * @property {() => Promise<unknown>} removeDeviceLogbook the device's own logbook removed from the app
 * @property {() => void} forgetDeviceAccount the marker goes with the device's logbook
 */

/**
 * « Garder ce carnet » on the account's card. The order is the safety (inbox task, point 5): the file first (desktop only); the
 * account's logbook fully copied; only then the device's logbook removed. A failure at any step throws, and what came before
 * stays (the file where it was written, the device's logbook in the app).
 * @param {KeepAccountDeps} deps
 * @param {{ onStage?: (stage: 'saving'|'download'|'removing', file?: { name: string, place: 'downloads'|'files' }) => void, file?: { name: string, place: 'downloads'|'files' }|null }} [options]
 *   `file`: the file an earlier try already wrote (« Réessayer »): it is not written twice
 * @returns {Promise<{ name: string, place: 'downloads'|'files' }|null>} the file; null when none is written
 */
export async function keepAccount(deps, { onStage, file = null } = {}) {
  let saved = file;
  if (!saved && deps.writeDeviceFile) {
    onStage?.('saving');
    saved = await deps.writeDeviceFile();
    if (!saved?.name) throw Object.assign(new Error('FAILED'), { code: 'FAILED' });
  }
  onStage?.('download', saved ?? undefined);
  await deps.downloadAccount();
  onStage?.('removing', saved ?? undefined);
  await deps.removeDeviceLogbook();
  deps.forgetDeviceAccount();
  return saved;
}

/**
 * @typedef {Object} KeepDeviceDeps
 * @property {() => Promise<unknown>} connectAccount the account's logbook on the device (the core's git sync): the new
 *   version is made on top of it, so its history stays
 * @property {(action: string, args?: string[]) => Promise<any>} history the core's history calls (benthic.h, history_call)
 * @property {() => Promise<unknown>} push the new version sent to the server (git push, never forced)
 * @property {() => void} rememberDeviceAccount the device's logbook is now this account's
 */

/**
 * « Garder ce carnet » on the device's card: the device's logbook becomes the account's as a NEW version of the account's
 * logbook (the core's `adopt` brings the device's history into the account's repository, `restore` makes a commit with
 * the device's content on top of the account's branch, the push sends it). The old logbook is the version before it, in
 * « Sauvegarde et restauration ». If the push fails, the account's content is put back as a version of its own, so that a
 * later sync never sends the device's logbook without the diver's choice; then the error is thrown.
 * @param {KeepDeviceDeps} deps
 * @param {{ onStage?: (stage: 'connect'|'send') => void, message?: string }} [options]
 * @returns {Promise<void>}
 */
export async function keepDevice(deps, { onStage, message = 'Replace the logbook with the logbook of this device' } = {}) {
  onStage?.('connect');
  await deps.connectAccount();
  const before = (await deps.history('info'))?.head ?? null;
  const adopted = await deps.history('adopt', []);
  if (!adopted?.head) throw Object.assign(new Error('FAILED'), { code: 'FAILED' });
  onStage?.('send');
  await deps.history('restore', [adopted.head, message]);
  try {
    await deps.push();
  } catch (e) {
    if (before) await deps.history('restore', [before, 'Put back the logbook of the account']).catch(() => {});
    throw e;
  }
  deps.rememberDeviceAccount();
}
