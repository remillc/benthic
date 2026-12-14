/**
 * The public site's address of a page, in the app's language (task 2026-12-08-559).
 * The site has English at its root, French under /fr/, German under /de/ and Spanish under /es/
 * (`languages` in site/build.mjs);
 * a language the site does not have yet gets the English page. Adding a site language
 * is one entry in SITE_PAGES.
 */

const SITE = 'https://benthicdivelog.app';

/** Each site language's path of each page. English is the fallback. */
const SITE_PAGES = {
  en: { home: '/', desktop: '/desktop', compare: '/compare', help: '/help' },
  fr: { home: '/fr/', desktop: '/fr/bureau', compare: '/fr/comparer', help: '/fr/aide' },
  de: { home: '/de/', desktop: '/de/desktop', compare: '/de/vergleich', help: '/de/hilfe' },
  es: { home: '/es/', desktop: '/es/escritorio', compare: '/es/comparar', help: '/es/ayuda' },
};

/**
 * @param {string} [language] the app's language (`fr`, `fr-CA`, `en`, `de`…)
 * @param {'home'|'desktop'|'compare'|'help'} [page]
 * @param {string} [section] the part of the page to show (`webdav`)
 * @returns {string}
 */
export function siteUrl(language = 'en', page = 'home', section = '') {
  const base = String(language).toLowerCase().split(/[-_]/)[0];
  const pages = SITE_PAGES[/** @type {keyof typeof SITE_PAGES} */ (base)] ?? SITE_PAGES.en;
  return SITE + pages[page] + (section ? `#${section}` : '');
}
