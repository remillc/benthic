// @ts-check
// The terms of the free version (tasks 2026-12-09-565 and 566): accepted once per version, on the device only (no server).
// The dialog opens at first launch when « Commencer un carnet » or « Importer un carnet » is picked, never for the sample
// logbook and never on the desktop app. « Refuser » keeps nothing; « J’accepte » keeps the version and the error reports'
// choice. The screen is components/FreeTermsDialog.svelte, the state lib/free-terms.svelte.js.

/** The version of the terms (app/public/terms/free/<language>.html): a new date opens the dialog again. */
export const FREE_TERMS_VERSION = '2026-12-09';
/** The device store key (lib/device-store.js) of the accepted version. */
export const FREE_TERMS_KEY = 'bc.freeTerms.accepted';

/**
 * @typedef {Object} TermsStore
 * @property {(key: string) => string|null} getItem
 * @property {(key: string, value: string) => void} setItem
 */

/** @param {TermsStore} store @returns {boolean} true when this version of the terms was accepted on this device */
export function freeTermsAccepted(store) {
  try {
    return store.getItem(FREE_TERMS_KEY) === FREE_TERMS_VERSION;
  } catch {
    return false;
  }
}

/**
 * Whether picking a free-version choice must open the dialog first.
 * @param {TermsStore} store
 * @param {{ desktop: boolean }} where the desktop app never shows it (task 566, point 3)
 */
export function needsFreeTerms(store, { desktop }) {
  return !desktop && !freeTermsAccepted(store);
}

/**
 * « J’accepte les conditions »: keeps the version, then the error reports' choice as the switch of Réglages › Avancé.
 * @param {TermsStore} store
 * @param {boolean} reports the box « Envoyer les rapports d’erreurs »
 * @param {(on: boolean) => void} setReports lib/error-reports.svelte.js, setReportConsent
 */
export function acceptFreeTerms(store, reports, setReports) {
  try {
    store.setItem(FREE_TERMS_KEY, FREE_TERMS_VERSION);
  } catch {
    // Not fatal: the dialog comes back at the next start.
  }
  setReports(reports);
}

/** The full text's file for a language: the languages it exists in (all the app's), English otherwise (fr-CA reads fr). @param {string} language */
export function freeTermsFile(language) {
  const lang = language.slice(0, 2);
  return `terms/free/${['en', 'fr', 'de', 'es', 'ja', 'it', 'ko', 'zh'].includes(lang) ? lang : 'en'}.html`;
}
