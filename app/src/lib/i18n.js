// @ts-check
// Interface languages (docs/ui-specification.md, section 2, "Langues").
// No visible text is hard-coded in a component: every text has a key, and its
// translations live in src/i18n/<language>.json. French is the reference
// language; an untranslated language falls back to English.
// Diver data (site names, notes, tags) never goes through this module.
import { keepUnits } from './nbsp.js';

import { catalogs, catalogChain, deviceLanguage, formatLocale, languageOf, loadCatalogs, pickLanguage } from './language.js';
import { deviceTag, languageState } from './language-state.svelte.js';

export { catalogChain, deviceLanguage, formatLocale, pickLanguage };

/**
 * The `lang` of the page: Simplified Chinese says its script, so that a WebView on a Traditional Chinese device still
 * draws Simplified glyphs (and the CJK fallback font is chosen from it).
 * @param {string} language
 */
function htmlLang(language) {
  return language === 'zh' ? 'zh-Hans' : language;
}

/**
 * Interface language ('fr', 'fr-CA', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh'). It can change while the app runs (setLanguage): read it when it is used,
 * never once into a constant. In a component, `const language = $derived(currentLanguage())`.
 */
export function currentLanguage() {
  return languageState.language;
}

/**
 * Locale of every number, date and time the app formats (formatLocale). Like the language, read it when it is used;
 * in a component, `const locale = $derived(currentLocale())`.
 */
export function currentLocale() {
  return languageState.locale;
}

/** @type {{ locale: string, format: Intl.NumberFormat }|undefined} number format of the parameters: the device's ("1 353" in French) */
let numbers;
/** @type {{ language: string, rules: Intl.PluralRules }|undefined} */
let plurals;

/** @param {string} locale */
function numberFormat(locale) {
  if (numbers?.locale !== locale) numbers = { locale, format: new Intl.NumberFormat(locale) };
  return numbers.format;
}

/** @param {string} language */
function pluralRules(language) {
  if (plurals?.language !== language) plurals = { language, rules: new Intl.PluralRules(language.split('-')[0]) }; // fr-CA follows French
  return plurals.rules;
}

/** @type {Set<(previous: string) => void>} */
const changeListeners = new Set();

/**
 * Called after the interface language changed (setLanguage), with the language before: for what is not drawn by a
 * screen (Framework7's own texts, the notifications already planned).
 * @param {(previous: string) => void} listener
 * @returns {() => void}
 */
export function onLanguageChange(listener) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

let changeCount = 0;

/**
 * Applies the "App language" setting at once, without a restart: its catalogs are loaded, then the language changes,
 * every screen that reads t() or the formats is drawn again, and the listeners run. Several changes in a row: the
 * last one wins.
 * @param {string|undefined} choice 'system', 'fr', 'fr-CA', 'en', 'de', 'es'
 * @returns {Promise<boolean>} whether the language changed
 */
export async function setLanguage(choice) {
  const next = languageOf(choice);
  const mine = ++changeCount;
  await loadCatalogs(next);
  if (mine !== changeCount) return false;
  const previous = languageState.language;
  if (next === previous) return false;
  languageState.language = next;
  languageState.locale = formatLocale(next, deviceTag);
  if (typeof document !== 'undefined') document.documentElement.lang = htmlLang(next);
  for (const listener of changeListeners) {
    try {
      listener(previous);
    } catch (e) {
      console.error('After the language changed', e);
    }
  }
  return true;
}

/**
 * @param {Record<string, any>} catalog
 * @param {string} key e.g. "logbook.title"
 */
function lookup(catalog, key) {
  // Own properties only: a value from outside (`constructor`, `toString`) is not a text.
  return key.split('.').reduce((node, part) => (node != null && typeof node === 'object' && Object.hasOwn(node, part) ? node[part] : undefined), /** @type {any} */ (catalog));
}

/** @param {string} key */
function find(key) {
  for (const name of catalogChain(languageState.language)) {
    const value = lookup(catalogs[name], key);
    if (value != null) return value;
  }
  return undefined;
}

/**
 * Translated text. Parameters replace the {names}; the numeric parameter `n`
 * selects the plural form (Intl.PluralRules) and is shown in the device's
 * number format.
 * @param {string} key
 * @param {Record<string, string|number>} [params]
 * @returns {string}
 */
export function t(key, params = {}) {
  let value = find(key);
  if (value == null) {
    console.warn(`Missing text: ${key}`);
    return key;
  }
  if (typeof value === 'object') {
    const n = typeof params.n === 'number' ? params.n : 0;
    value = value[pluralRules(languageState.language).select(n)] ?? value.other;
  }
  // A number and its unit never part (docs/ui-writing.md): « 9 plongées », « 302 Mo ».
  return keepUnits(
    String(value).replace(/\{(\w+)\}/g, (whole, name) => {
      if (!(name in params)) return whole;
      const v = params[name];
      // A year is a name, not a quantity: « 2026 », never « 2 026 ».
      return typeof v === 'number' && !/^year/i.test(name) ? numberFormat(languageState.locale).format(v) : String(v);
    }),
  );
}

/**
 * Optional translated text: undefined when the key does not exist (e.g. an
 * unknown dive mode, then shown as the core gives it).
 * @param {string} key
 */
export function tIfExists(key) {
  const value = find(key);
  return typeof value === 'string' ? value : undefined;
}

/** @param {unknown} value a text, or a plural object (`one`, `other`…) */
const isText = (value) => typeof value === 'string' || (value != null && typeof value === 'object' && typeof (/** @type {any} */ (value)).other === 'string');

/**
 * The text of one value of a family of keys, `<prefix>.<value>`, when the value comes from outside the code: synced data
 * written by a newer version, a stored setting, the server, the core. An empty or unknown value gives the text of
 * `<prefix>.<fallback>` when a fallback is given, else '' (never « Missing text »).
 * @param {string} prefix e.g. "gear.inventory.type"
 * @param {unknown} value e.g. a piece's type
 * @param {string} [fallback] a value of the family, e.g. "other"
 * @param {Record<string, string|number>} [params]
 * @returns {string}
 */
export function tValue(prefix, value, fallback = '', params = {}) {
  const name = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  if (name && !name.includes('.') && isText(find(`${prefix}.${name}`))) return t(`${prefix}.${name}`, params);
  return fallback ? t(`${prefix}.${fallback}`, params) : '';
}

if (typeof document !== 'undefined') document.documentElement.lang = htmlLang(languageState.language);
