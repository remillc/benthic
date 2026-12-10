// @ts-check
// The settings and the account data, in the app (decided on 30 November 2026; docs/account-sync.md, « Settings »): the
// device's settings (lib/settings.svelte.js) and the account's copy `settings/settings.json` in the account data store
// (the profile's store, lib/profile.svelte.js) are made to agree by lib/settings-sync.js. The account sync
// (lib/account-sync.svelte.js) calls `syncSettingsCopy` before each run, so that the copy it sends is current, and after
// each run that received something, so that what another device set is applied here. Without Benthic+ the copy stays in
// the device's store and nothing sends it: the settings stay on the device, as before.
import { SETTINGS_PATH, syncSettings, takenSettings } from './settings-sync.js';
import { accountDataDeps } from './profile.svelte.js';
import { signalAccountData } from './account-sync-signal.js';
import { applyIncomingSettings, applyLanguage, localSettingsState, onSettingsApplied, settings } from './settings.svelte.js';

/** One at a time: a change on screen and a sync run may ask together. @type {Promise<unknown>} */
let queue = Promise.resolve();

/**
 * Makes the device's settings and the account's copy agree.
 * @returns {Promise<{ wrote: boolean, applied: string[] }>}
 */
export function syncSettingsCopy() {
  const next = queue.then(() => syncSettings({ store: accountDataDeps().store, local: { state: localSettingsState, apply: applyIncomingSettings } }));
  queue = next.catch(() => {});
  return next;
}

/**
 * « Garder seulement les données de mon compte » (task 2026-12-06-520): the account's copy, just taken from the server, becomes the device's
 * settings as it is (lib/settings-sync.js, takenSettings); nothing of this device's own choices is sent afterwards.
 * @returns {Promise<string[]>} the keys applied
 */
export function takeAccountSettings() {
  const next = queue.then(async () => {
    const incoming = takenSettings(localSettingsState(), await accountDataDeps().store.read(SETTINGS_PATH));
    if (Object.keys(incoming).length) await applyIncomingSettings(incoming);
    return Object.keys(incoming);
  });
  queue = next.catch(() => {});
  return next;
}

/** After a change on this device: the copy is written and the account sync is told (it sends about 3 s later). */
export async function pushSettings() {
  const { wrote } = await syncSettingsCopy();
  if (wrote) signalAccountData('edit');
}

// What the screens show follows the settings another device set. The theme is set on Framework7 here, as Settings does;
// the language applies at once, as when picked here (the notifications then follow it, lib/language-follow.js); the
// notifications are planned again with the new choices (no permission is asked: that is the diver's own action).
onSettingsApplied((keys) => {
  if (keys.includes('app.language')) void applyLanguage();
  if (keys.includes('app.theme')) {
    import('framework7-svelte')
      .then(({ f7 }) => /** @type {any} */ (f7)?.setDarkMode?.(settings.theme === 'system' ? 'auto' : settings.theme === 'dark'))
      .catch((/** @type {unknown} */ e) => console.error('Theme from another device', e));
  }
  if (keys.some((k) => k.startsWith('app.maintenance'))) {
    import('./inventory.svelte.js').then((m) => m.scheduleNotifications()).catch((/** @type {unknown} */ e) => console.error('Maintenance notifications', e));
  }
  if (keys.includes('app.documentNotify')) {
    import('./document-notify.js').then((m) => m.scheduleDocumentNotifications()).catch((/** @type {unknown} */ e) => console.error('Document notifications', e));
  }
  if (keys.includes('app.flightNotify') || keys.includes('app.flightWait')) {
    import('./flight-reminder.svelte.js').then((m) => m.refreshFlightReminder()).catch((/** @type {unknown} */ e) => console.error('Flight reminder', e));
  }
});
