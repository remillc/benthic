// @ts-check
// The interface language while the app runs, as Svelte state: t() and the formats read it (lib/i18n.js), so that a
// screen showing them is drawn again when the diver picks another language, here or on another device (settings sync).
import { formatLocale, startLanguage } from './language.js';

/** navigator.language, the device's format region. */
export const deviceTag = typeof navigator !== 'undefined' ? navigator.language : undefined;

export const languageState = $state({
  /** Interface language: 'fr', 'fr-CA', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh'. */
  language: startLanguage,
  /** Locale of the numbers, dates and times (formatLocale). */
  locale: formatLocale(startLanguage, deviceTag),
});
