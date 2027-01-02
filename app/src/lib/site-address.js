/**
 * The public site's address of a page, in the app's language (task 2026-12-08-559).
 * The site has English at its root, French under /fr/, German under /de/, Spanish under /es/, Japanese under /ja/,
 * Italian under /it/, Korean under /ko/ and Simplified Chinese under /zh/
 * (`languages` in site/build.mjs);
 * a language the site does not have yet gets the English page. Adding a site language
 * is one entry in SITE_PAGES.
 */

const SITE = 'https://benthicdivelog.app';

/** Each site language's path of each page. English is the fallback. */
const SITE_PAGES = {
  en: { home: '/', desktop: '/desktop', compare: '/compare', help: '/help', terms: '/terms', privacy: '/privacy' },
  fr: { home: '/fr/', desktop: '/fr/bureau', compare: '/fr/comparer', help: '/fr/aide', terms: '/fr/terms', privacy: '/fr/privacy' },
  de: { home: '/de/', desktop: '/de/desktop', compare: '/de/vergleich', help: '/de/hilfe', terms: '/de/terms', privacy: '/de/datenschutz' },
  es: { home: '/es/', desktop: '/es/escritorio', compare: '/es/comparar', help: '/es/ayuda', terms: '/es/terms', privacy: '/es/privacidad' },
  ja: { home: '/ja/', desktop: '/ja/desktop', compare: '/ja/compare', help: '/ja/help', terms: '/ja/terms', privacy: '/ja/privacy' },
  it: { home: '/it/', desktop: '/it/desktop', compare: '/it/confronta', help: '/it/aiuto', terms: '/it/terms', privacy: '/it/informativa-privacy' },
  ko: { home: '/ko/', desktop: '/ko/desktop', compare: '/ko/compare', help: '/ko/help', terms: '/ko/terms', privacy: '/ko/privacy' },
  zh: { home: '/zh/', desktop: '/zh/desktop', compare: '/zh/compare', help: '/zh/help', terms: '/zh/terms', privacy: '/zh/privacy' },
};

/**
 * @param {string} [language] the app's language (`fr`, `fr-CA`, `en`, `de`…)
 * @param {'home'|'desktop'|'compare'|'help'|'terms'|'privacy'} [page] (terms: Benthic+'s terms of use)
 * @param {string} [section] the part of the page to show (`webdav`)
 * @returns {string}
 */
export function siteUrl(language = 'en', page = 'home', section = '') {
  const base = String(language).toLowerCase().split(/[-_]/)[0];
  const pages = SITE_PAGES[/** @type {keyof typeof SITE_PAGES} */ (base)] ?? SITE_PAGES.en;
  return SITE + pages[page] + (section ? `#${section}` : '');
}
