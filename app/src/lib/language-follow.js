// @ts-check
// What follows the interface language outside the screens when it changes while the app runs (lib/i18n.js,
// setLanguage): the screens draw themselves again, but Framework7's own dialog buttons and the notifications already
// handed to the system keep the texts they were given. Framework7 gets the new texts here, and the notifications are
// planned again in the new language (the same calls as when another device changes their settings,
// lib/settings-account.js).
import { onLanguageChange, t } from './i18n.js';

/** Framework7's dialog buttons (f7.dialog.alert, confirm, prompt): read by Framework7 each time a dialog opens. */
export const dialogTexts = () => ({ buttonOk: t('dialog.ok'), buttonCancel: t('dialog.cancel') });

/** Plans the notifications again: their titles, texts, channels and actions are in the language. */
export function replanNotifications() {
  import('./inventory.svelte.js').then((m) => m.scheduleNotifications()).catch((/** @type {unknown} */ e) => console.error('Maintenance notifications', e));
  import('./document-notify.js').then((m) => m.scheduleDocumentNotifications()).catch((/** @type {unknown} */ e) => console.error('Document notifications', e));
  import('./flight-reminder.svelte.js').then((m) => m.refreshFlightReminder()).catch((/** @type {unknown} */ e) => console.error('Flight reminder', e));
  import('./push-notifications.svelte.js').then((m) => m.registerAnswerAction()).catch((/** @type {unknown} */ e) => console.error('Access request action', e));
}

/**
 * Starts following the language; once, from App.svelte.
 * @param {() => any} app Framework7's app (read when the language changes)
 * @param {{ notifications: boolean }} options whether this window plans the notifications (not the Mac's Réglages window)
 */
export function startLanguageFollow(app, { notifications }) {
  return onLanguageChange(() => {
    const f7 = app();
    if (f7?.params) f7.params.dialog = { ...f7.params.dialog, ...dialogTexts() };
    if (notifications) replanNotifications();
  });
}
