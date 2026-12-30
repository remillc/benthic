// @ts-check
// The whole Wikipedia article of a species (task 2026-12-30-692, Benthic+): the sections after its lead, asked from the Benthic
// server (GET /v1/species/article, benthic-server task 693) only while the device is online, and kept in memory only while the
// species' page is open: never on disk. The app never contacts a Wikipedia host itself; the article's pictures come from the
// server too. Pure: the screens give the network state and the language.
//
// The server answers { article: { lang, title, url, revision, license, fetchedAt, sections: [{ heading, level, blocks }] } }, each
// block { type: 'p', html } (sanitised by the server: a[href], i, b, em, strong, sub, sup, br) or { type: 'img', src, width,
// height, caption, credit }. The app checks every field again and sanitises the html once more before showing it.

/**
 * @typedef {{ type: 'p', html: string }} ArticleParagraph
 * @typedef {{ type: 'img', src: string, width: number, height: number, caption: string, credit: string }} ArticleImage
 * @typedef {ArticleParagraph|ArticleImage} ArticleBlock
 * @typedef {{ heading: string, level: 2|3, blocks: ArticleBlock[] }} ArticleSection
 * @typedef {{ lang: string, title: string, url: string, license: string, sections: ArticleSection[] }} SpeciesArticle
 */

/** The only pages the attribution may open: an article on a Wikipedia. */
const WIKIPEDIA_URL = /^https:\/\/[a-z-]+\.(m\.)?wikipedia\.org\//;
/** Hosts a picture must never come from: the app does not contact Wikipedia or Wikimedia (the server serves the pictures). */
const WIKI_HOST = /(^|\.)(wikipedia|wikimedia|wikidata|mediawiki|wikimediafoundation)\.org$/i;

/** The tags a paragraph keeps; anything else is dropped, its text kept. */
const INLINE_TAGS = new Set(['a', 'i', 'b', 'em', 'strong', 'sub', 'sup', 'br']);
/** Tags dropped with everything inside them. */
const DROPPED_WITH_CONTENT = new Set(['script', 'style', 'template', 'iframe', 'object', 'noscript', 'svg', 'math', 'textarea', 'title']);

/** @param {string} s */
const escapeAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Text between tags: kept as written, its entities too; a bare « & » or « > » escaped. @param {string} s */
const escapeText = (s) => s.replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The few entities an href may carry. @param {string} s */
function decodeAttr(s) {
  return s.replace(/&(amp|quot|apos|lt|gt|#39|#x27);/g, (/** @type {string} */ _, /** @type {string} */ e) => ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'", '#x27': "'" })[e] ?? '');
}

/** An absolute https address, or ''. @param {string} raw */
export function safeHttpsUrl(raw) {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
}

/**
 * A paragraph's HTML reduced to the tags the app shows: i, b, em, strong, sub, sup, br, and a with an absolute https href, which
 * opens outside the app (class « external », a new window). Every other tag goes, its text stays (script, style and the like go
 * with their content); attributes go, except that href. Tags are balanced. Never throws.
 * @param {unknown} html @returns {string}
 */
export function sanitizeArticleHtml(html) {
  if (typeof html !== 'string') return '';
  let out = '';
  /** The open tags, in order; « #a » for an « a » whose href was refused (its closing tag is dropped too). @type {string[]} */
  const open = [];
  /** Inside a tag dropped with its content: its name. */
  let skipping = '';
  const token = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|<[!?][^>]*>?/g;
  let at = 0;
  for (let m = token.exec(html); m; m = token.exec(html)) {
    if (!skipping) out += escapeText(html.slice(at, m.index));
    at = token.lastIndex;
    if (!m[2]) continue;   // a comment, a doctype, a processing instruction
    const closing = m[1] === '/';
    const name = m[2].toLowerCase();
    if (skipping) {
      if (closing && name === skipping) skipping = '';
      continue;
    }
    if (DROPPED_WITH_CONTENT.has(name)) {
      if (!closing && !/\/\s*$/.test(m[3])) skipping = name;
      continue;
    }
    if (!INLINE_TAGS.has(name)) continue;
    if (name === 'br') {
      if (!closing) out += '<br>';
      continue;
    }
    if (closing) {
      const i = name === 'a' ? Math.max(open.lastIndexOf('a'), open.lastIndexOf('#a')) : open.lastIndexOf(name);
      if (i < 0) continue;
      // Closes what was opened after it too, so the tags stay balanced.
      for (const t of open.splice(i).reverse()) if (t[0] !== '#') out += `</${t}>`;
      continue;
    }
    if (name === 'a') {
      if (open.includes('a') || open.includes('#a')) continue;   // no link inside a link
      const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(m[3]);
      const url = href ? safeHttpsUrl(decodeAttr(href[1] ?? href[2] ?? href[3] ?? '')) : '';
      if (!url) {
        open.push('#a');
        continue;
      }
      out += `<a href="${escapeAttr(url)}" class="external" target="_blank" rel="noopener noreferrer">`;
      open.push('a');
      continue;
    }
    out += `<${name}>`;
    open.push(name);
  }
  if (!skipping) out += escapeText(html.slice(at));
  for (const t of open.reverse()) if (t[0] !== '#') out += `</${t}>`;
  return out;
}

/** A picture's address: http(s), and never on a Wikipedia or Wikimedia host. @param {unknown} src */
export function articleImageSrc(src) {
  if (typeof src !== 'string' || !src.trim()) return '';
  try {
    const u = new URL(src.trim());
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || WIKI_HOST.test(u.hostname)) return '';
    return u.href;
  } catch {
    return '';
  }
}

/** @param {unknown} s */
const text = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');
/** @param {unknown} n */
const size = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Math.round(Number(n)) : 0);

/** @param {any} b @returns {ArticleBlock|null} */
function blockOf(b) {
  if (!b || typeof b !== 'object') return null;
  if (b.type === 'p') {
    const html = sanitizeArticleHtml(b.html);
    return html.replace(/<[^>]*>/g, '').trim() ? { type: 'p', html } : null;
  }
  if (b.type === 'img') {
    const src = articleImageSrc(b.src);
    const width = size(b.width);
    const height = size(b.height);
    return src && width && height ? { type: 'img', src, width, height, caption: text(b.caption), credit: text(b.credit) } : null;
  }
  return null;
}

/**
 * The article of the server's answer (`answer.article`), checked field by field, or null: no article, or one the app cannot show
 * (no Wikipedia address, no section with something in it).
 * @param {any} a @returns {SpeciesArticle|null}
 */
export function speciesArticleOf(a) {
  if (!a || typeof a !== 'object' || typeof a.url !== 'string' || !WIKIPEDIA_URL.test(a.url) || !Array.isArray(a.sections)) return null;
  /** @type {ArticleSection[]} */
  const sections = [];
  for (const s of a.sections) {
    if (!s || typeof s !== 'object') continue;
    const blocks = (Array.isArray(s.blocks) ? s.blocks : []).map(blockOf).filter((b) => b !== null);
    const heading = text(s.heading);
    if (!blocks.length) continue;
    sections.push({ heading, level: s.level === 3 ? 3 : 2, blocks: /** @type {ArticleBlock[]} */ (blocks) });
  }
  if (!sections.length) return null;
  const lang = typeof a.lang === 'string' && /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(a.lang) ? a.lang : '';
  return { lang, title: text(a.title), url: a.url, license: text(a.license) || 'CC BY-SA 4.0', sections };
}

/**
 * What the « Description » tab shows under the summary:
 * `offline` « Article entier accessible en ligne »; `loading` the progress line; `failed` « Article entier indisponible » and
 * « Réessayer »; `article` the sections; `none` nothing (no article, or none to ask for).
 * An article already read stays shown when the network goes: it is in memory.
 * @param {{ online: boolean, status: 'idle'|'loading'|'ready'|'failed', article: SpeciesArticle|null }} s
 * @returns {'offline'|'loading'|'failed'|'article'|'none'}
 */
export function articleView({ online, status, article }) {
  if (status === 'ready') return article ? 'article' : 'none';
  if (!online) return 'offline';
  if (status === 'failed') return 'failed';
  return 'loading';
}

/** The article's language when it is not the app's (« Article en anglais »), else ''. @param {SpeciesArticle} a @param {string} appLang */
export function articleOtherLang(a, appLang) {
  const lang = (a.lang ?? '').split('-')[0].toLowerCase();
  return lang && lang !== appLang.split('-')[0].toLowerCase() ? lang : '';
}
