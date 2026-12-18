// SPDX-License-Identifier: GPL-2.0
// Checks the head of every page of build/site for search engines and sharing, after `node site/build.mjs`:
//   node site/check-seo.mjs
// Every indexed page: a canonical link to itself, absolute hreflang alternates with x-default that all lead to a page
// of build/site, a title of 50 to 60 characters and a description of 140 to 160 (CJK languages: LENGTHS), unique, Open Graph and Twitter card
// tags whose picture is in build/site, JSON-LD that parses with the expected schema.org types. The sitemap lists every
// indexed page and nothing else, each address leading to the page whose canonical it is. Exit code 1 on any problem.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'build', 'site');
const SITE = 'https://benthicdivelog.app';
const problems = [];
const fail = (/** @type {string} */ where, /** @type {string} */ what) => problems.push(`${where}: ${what}`);

/** The file of build/site an absolute address of the site leads to, or null. @param {string} url */
function fileOf(url) {
  if (!url.startsWith(`${SITE}/`)) return null;
  const path = new URL(url).pathname;
  const file = path.endsWith('/') ? join(out, path, 'index.html') : join(out, `${path}.html`);
  return existsSync(file) ? file : null;
}
/** @param {string} dir @returns {string[]} */
const htmlFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? htmlFiles(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []));
const attr = (/** @type {string} */ head, /** @type {RegExp} */ re) => [...head.matchAll(re)].map((m) => m[1]);

/**
 * The title's and the description's lengths, in characters, of a language whose words are not spaced like Latin ones:
 * a CJK character is about twice as wide in a search result, and Google cuts a title near 600 px. Japanese 25-32 and
 * 80-120, Korean (spaced words, wide syllables) 25-40 and 70-110, Simplified Chinese (Baidu cuts near 30 and 80) 20-30
 * and 60-80. Every other language: 50-60 and 140-160.
 */
const LENGTHS = { ja: [25, 32, 80, 120], ko: [25, 40, 70, 110], zh: [20, 30, 60, 80] };
const lengthsOf = (/** @type {string} */ name) => LENGTHS[/** @type {keyof typeof LENGTHS} */ (name.split('/')[0])] ?? [50, 60, 140, 160];

const indexed = new Map();
const seen = new Map();
for (const file of htmlFiles(out)) {
  const name = relative(out, file).replace(/\\/g, '/');
  if (name === '404.html' || name === 'open.html') continue;
  const head = readFileSync(file, 'utf8').split('</head>')[0];
  const noindex = /<meta name="robots" content="noindex">/.test(head);
  const hreflang = [...head.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)];
  if (!hreflang.some((m) => m[1] === 'x-default')) fail(name, 'no x-default');
  for (const [, lang, url] of hreflang) if (!fileOf(url)) fail(name, `hreflang ${lang} leads nowhere: ${url}`);
  const og = Object.fromEntries([...head.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)">/g)].map((m) => [m[1], m[2]]));
  for (const k of ['og:title', 'og:description', 'og:url', 'og:type', 'og:locale', 'og:image', 'og:site_name', 'twitter:card', 'twitter:image']) if (!og[k]) fail(name, `no ${k}`);
  if (og['twitter:card'] !== 'summary_large_image') fail(name, 'twitter:card is not summary_large_image');
  if (og['og:image:width'] !== '1200' || og['og:image:height'] !== '630') fail(name, 'og:image is not 1200 × 630');
  if (og['og:image'] && !existsSync(join(out, new URL(og['og:image']).pathname))) fail(name, `og:image missing: ${og['og:image']}`);
  if (noindex) continue;
  const canonical = attr(head, /<link rel="canonical" href="([^"]+)">/g);
  if (canonical.length !== 1) { fail(name, 'no canonical'); continue; }
  if (fileOf(canonical[0]) !== file) fail(name, `canonical is not the page itself: ${canonical[0]}`);
  if (og['og:url'] !== canonical[0]) fail(name, 'og:url is not the canonical');
  if (!hreflang.some((m) => m[2] === canonical[0])) fail(name, 'the page is not among its own hreflang alternates');
  indexed.set(canonical[0], file);
  const title = attr(head, /<title>([^<]*)<\/title>/g)[0] ?? '';
  const description = attr(head, /<meta name="description" content="([^"]*)">/g)[0] ?? '';
  const [tMin, tMax, dMin, dMax] = lengthsOf(name);
  if (title.length < tMin || title.length > tMax) fail(name, `title of ${title.length} characters: ${title}`);
  if (description.length < dMin || description.length > dMax) fail(name, `description of ${description.length} characters`);
  if (!/Benthic/.test(title)) fail(name, 'no brand in the title');
  for (const t of [title, description]) {
    if (seen.has(t)) fail(name, `same text as ${seen.get(t)}: ${t}`);
    seen.set(t, name);
  }
  const ld = attr(head, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
  if (ld.length !== 1) { fail(name, 'no JSON-LD'); continue; }
  let data;
  try { data = JSON.parse(ld[0]); } catch (e) { fail(name, `JSON-LD does not parse: ${e.message}`); continue; }
  if (data['@context'] !== 'https://schema.org') fail(name, 'JSON-LD @context');
  const types = data['@graph'].map((n) => n['@type']);
  const expected = ['Organization', ...(/(^|\/)index\.html$/.test(name) ? ['MobileApplication'] : ['BreadcrumbList'])];
  if (/^(desktop|fr\/bureau|de\/desktop|es\/escritorio|(ja|it|ko|zh)\/desktop)\.html$/.test(name)) expected.push('SoftwareApplication');
  if (/^(help|fr\/aide|de\/hilfe|es\/ayuda|it\/aiuto|(ja|ko|zh)\/help)\.html$/.test(name)) expected.push('FAQPage');
  for (const t of expected) if (!types.includes(t)) fail(name, `JSON-LD has no ${t}`);
  for (const n of data['@graph']) {
    if (n.offers && !(n.offers['@type'] === 'Offer' && /^\d+(\.\d{2})?$/.test(n.offers.price) && n.offers.priceCurrency === 'USD')) fail(name, `${n['@type']}: bad offer`);
    if (n['@type'] === 'FAQPage' && !n.mainEntity.every((q) => q['@type'] === 'Question' && q.name && q.acceptedAnswer?.['@type'] === 'Answer' && q.acceptedAnswer.text && !/[<>]/.test(q.acceptedAnswer.text))) fail(name, 'FAQPage: a bad question');
    if (n['@type'] === 'BreadcrumbList') for (const i of n.itemListElement) if (!fileOf(i.item)) fail(name, `breadcrumb leads nowhere: ${i.item}`);
  }
}

const sitemap = readFileSync(join(out, 'sitemap.xml'), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const loc of locs) if (!indexed.has(loc)) fail('sitemap.xml', `not an indexed page: ${loc}`);
for (const url of indexed.keys()) if (!locs.includes(url)) fail('sitemap.xml', `missing: ${url}`);
for (const [, url] of sitemap.matchAll(/<xhtml:link rel="alternate" hreflang="[^"]+" href="([^"]+)"\/>/g)) if (!fileOf(url)) fail('sitemap.xml', `alternate leads nowhere: ${url}`);
if (!readFileSync(join(out, 'robots.txt'), 'utf8').includes(`Sitemap: ${SITE}/sitemap.xml`)) fail('robots.txt', 'no Sitemap line');

if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log(`SEO check: ${indexed.size} indexed pages, ${locs.length} in the sitemap, no problem.`);
