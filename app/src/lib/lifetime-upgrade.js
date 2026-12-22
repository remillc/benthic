// @ts-check
// A yearly subscriber who bought Benthic+ for life (task 2026-12-22-648; mock-ups compte-android-a-vie-annuler,
// compte-ios-a-vie-annuler): the store keeps renewing the yearly subscription until it is cancelled there, so right after the
// purchase « Benthic+ à vie est actif » says so, with « Gérer l’abonnement » (the store's subscriptions page) and « Plus tard ».
// Benthic never cancels a subscription itself: only the store can.
import { f7 } from 'framework7-svelte';
import { storeSubscriptionsUrl } from './account-sheet.js';
import { t } from './i18n.js';

export const APP_ID = 'app.benthicdivelog';

/**
 * Opens a store's page the way the app's external links do (an anchor with `target="_blank"`: the system opens the browser or
 * the store's app).
 * @param {string} url
 */
export function openStorePage(url) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.className = 'external';
  document.body.append(a);
  a.click();
  a.remove();
}

/**
 * « Benthic+ à vie est actif ». On iPhone and iPad the alert's buttons are stacked, « Gérer l’abonnement » first; on Android
 * « Plus tard », then « Gérer l’abonnement ».
 * @param {'apple'|'google'} store the store of the yearly subscription
 * @param {boolean} ios
 */
export function showLifetimeActive(store, ios) {
  const manage = { text: t('account.manage.lifetimeActiveManage'), cssClass: 'bc-lifetime-active--manage', onClick: () => openStorePage(storeSubscriptionsUrl(store, APP_ID)) };
  const later = { text: t('account.manage.lifetimeActiveLater') };
  f7.dialog
    .create({
      title: t('account.manage.lifetimeActiveTitle'),
      text: t(store === 'apple' ? 'account.manage.lifetimeActiveTextApple' : 'account.manage.lifetimeActiveTextGoogle'),
      verticalButtons: ios,
      cssClass: 'bc-lifetime-active',
      buttons: ios ? [manage, later] : [later, manage],
    })
    .open();
}
