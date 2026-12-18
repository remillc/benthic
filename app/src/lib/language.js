// @ts-check
// The interface language and its catalogs (see i18n.js). A module of its own so that main.js can start
// fetching the catalogs while the app's code loads, instead of after it.
import { deviceStore } from './device-store.js';

// Each catalog is its own chunk, loaded when the language needs it: the language chosen, English as the
// fallback, and French under fr-CA. Another language's catalogs are downloaded when the diver picks it (loadCatalogs).
/** @type {Record<string, () => Promise<{ default: Record<string, any> }>>} */
const loaders = {
  fr: () => import('../i18n/fr.json'),
  'fr-CA': () => import('../i18n/fr-CA.json'),
  en: () => import('../i18n/en.json'),
  de: () => import('../i18n/de.json'),
  es: () => import('../i18n/es.json'),
  ja: () => import('../i18n/ja.json'),
  it: () => import('../i18n/it.json'),
  ko: () => import('../i18n/ko.json'),
  zh: () => import('../i18n/zh.json'),
};
/** @type {Record<string, Record<string, any>>} the catalogs loaded so far */
export const catalogs = {};
export const FALLBACK = 'en';

/**
 * Catalogs searched for a key, in order. fr-CA holds only what differs from
 * fr (a plural object counts as one leaf), then fr, then English.
 * @param {string} lang
 */
export function catalogChain(lang) {
  return lang === 'fr-CA' ? ['fr-CA', 'fr', FALLBACK] : lang === FALLBACK ? [FALLBACK] : [lang, FALLBACK];
}

/**
 * Interface language for a list of device language tags: fr-CA for a tag
 * fr-CA (any case), fr for any other fr-*, else the first tag that has a
 * translation, else English.
 * @param {readonly string[]} tags
 */
export function pickLanguage(tags) {
  for (const tag of tags) {
    const lower = tag.toLowerCase();
    if (lower === 'fr-ca') return 'fr-CA';
    const code = lower.split('-')[0];
    if (code in loaders) return code;
  }
  return FALLBACK;
}

/** Device language that has a translation, or English. */
export const deviceLanguage = pickLanguage(typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []);

/**
 * Interface language for the "App language" setting: the language chosen, or the device's for 'system' (or a
 * language this version does not have).
 * @param {string|undefined} choice
 */
export function languageOf(choice) {
  return choice && choice in loaders ? choice : deviceLanguage;
}

/**
 * Interface language at start: the one chosen in Settings ("App language", kept by settings.svelte.js), else the
 * device's. It changes while the app runs through i18n.js, setLanguage.
 */
export const startLanguage = (() => {
  try {
    return languageOf(JSON.parse(deviceStore.getItem('bc.appSettings') ?? '{}').language);
  } catch {
    return deviceLanguage;
  }
})();

/**
 * Loads the catalogs a language reads (catalogChain), the ones not loaded yet.
 * @param {string} lang
 */
export async function loadCatalogs(lang) {
  await Promise.all(catalogChain(lang).filter((name) => !catalogs[name]).map(async (name) => (catalogs[name] = (await loaders[name]()).default)));
}

/**
 * Locale of the numbers, dates and times: the device's own ("10:44" in fr-FR,
 * "10 h 44" in fr-CA). When the interface is fr-CA (chosen in Settings, or
 * the device is fr-CA) and the device region says otherwise, fr-CA wins so
 * that the times read "10 h 44" with the "pi" of the unit labels.
 * @param {string} lang interface language
 * @param {string|undefined} deviceTag navigator.language
 */
export function formatLocale(lang, deviceTag) {
  if (lang === 'fr-CA') return 'fr-CA';
  // The Chinese interface is Simplified, for mainland China: without a device tag, or with a Traditional one
  // (zh-TW, zh-HK, zh-Hant…), the words Intl writes stay Simplified (zh-CN); any other device region is kept.
  if (lang === 'zh' && (!deviceTag || /^zh(-hant|-tw|-hk|-mo)/i.test(deviceTag))) return 'zh-CN';
  if (!deviceTag) return lang;
  // The device's region keeps its conventions (date order, separators), but the words Intl writes (months, weekdays,
  // « il y a 6 jours ») follow the interface language: English chosen on a French device is en-<region>, not fr-<region>.
  const [deviceBase, ...rest] = deviceTag.split('-');
  const base = lang.split('-')[0];
  if (deviceBase.toLowerCase() === base) return deviceTag;
  const region = rest.find((part) => /^([A-Za-z]{2}|d{3})$/.test(part));
  return region ? `${base}-${region.toUpperCase()}` : base;
}

// The catalogs of the start language are read before any module that uses t() runs (top-level await: the modules
// that import this one wait for it; their own files are fetched meanwhile).
await loadCatalogs(startLanguage);


