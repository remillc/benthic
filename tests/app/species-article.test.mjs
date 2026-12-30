// The whole Wikipedia article of a species (task 2026-12-30-692, Benthic+): the server's answer checked field by field, its
// paragraphs sanitised again, what the « Description » tab shows offline, while loading, after a failure and with an article in
// another language, and that the app neither keeps the article on disk nor contacts Wikipedia (read from the sources).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sanitizeArticleHtml, speciesArticleOf, articleImageSrc, articleView, articleOtherLang } from '../../app/src/lib/species-article.js';
import { speciesDescriptionOf } from '../../app/src/lib/species.js';
import { createServerApi } from '../../app/src/lib/server-api.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');

const ARTICLE = {
  lang: 'fr', title: 'Truite brune', url: 'https://fr.wikipedia.org/wiki/Truite_brune', revision: 123, license: 'CC BY-SA 4.0',
  fetchedAt: '2026-12-30T17:00:00Z',
  sections: [
    { heading: 'Description', level: 2, blocks: [
      { type: 'p', html: 'Le corps est <i>fuselé</i>, voir <a href="https://fr.wikipedia.org/wiki/Nageoire">nageoire</a>.' },
      { type: 'img', src: 'https://media.benthicdivelog.app/species/article/abc.webp', width: 800, height: 533, caption: 'Truite  dans un ruisseau', credit: 'E. Engbretson, domaine public' },
    ] },
    { heading: 'Mœurs', level: 3, blocks: [{ type: 'p', html: 'H<sub>2</sub>O' }] },
    { heading: 'Vide', level: 2, blocks: [] },
  ],
};

test('sanitising keeps a[href https], i, b, em, strong, sub, sup and br only, balanced, links opening outside the app', () => {
  assert.equal(sanitizeArticleHtml('A <i>b</i> <b>c</b> <em>d</em> <strong>e</strong> x<sub>2</sub> y<sup>3</sup><br/>z'),
    'A <i>b</i> <b>c</b> <em>d</em> <strong>e</strong> x<sub>2</sub> y<sup>3</sup><br>z');
  assert.equal(sanitizeArticleHtml('<a href="https://fr.wikipedia.org/wiki/X" onclick="evil()" style="color:red">X</a>'),
    '<a href="https://fr.wikipedia.org/wiki/X" class="external" target="_blank" rel="noopener noreferrer">X</a>');
  // a link that is not an absolute https address: its text only
  assert.equal(sanitizeArticleHtml('<a href="javascript:alert(1)">x</a> <a href="/wiki/Y">y</a> <a href="http://a.b/">z</a>'), 'x y z');
  // attributes go from every tag; unknown tags go, their text stays; scripts and styles go with their content
  assert.equal(sanitizeArticleHtml('<span class="s"><i title="t">a</i></span><div>b</div><img src=x onerror=alert(1)>'), '<i>a</i>b');
  assert.equal(sanitizeArticleHtml('a<script>alert(1)</script>b<style>p{}</style>c<iframe src="x"></iframe>d'), 'abcd');
  assert.equal(sanitizeArticleHtml('<!-- c -->x<table><tr><td>y</td></tr></table>'), 'xy');
  // balanced: a tag left open is closed, a stray closing tag dropped, crossed tags closed in order
  assert.equal(sanitizeArticleHtml('<b>open'), '<b>open</b>');
  assert.equal(sanitizeArticleHtml('close</i>'), 'close');
  assert.equal(sanitizeArticleHtml('<b><i>x</b>y</i>'), '<b><i>x</i></b>y');
  // no link inside a link
  assert.equal(sanitizeArticleHtml('<a href="https://a.org/">1<a href="https://b.org/">2</a>3</a>'),
    '<a href="https://a.org/" class="external" target="_blank" rel="noopener noreferrer">12</a>3');
  // text: entities kept, bare < > & escaped; an attribute cannot break out
  assert.equal(sanitizeArticleHtml('3 < 4 &amp; 5 > 2 & co &eacute;'), '3 &lt; 4 &amp; 5 &gt; 2 &amp; co &eacute;');
  assert.equal(sanitizeArticleHtml('<a href="https://x.org/?a=1&amp;b=&quot;2">q</a>'),
    '<a href="https://x.org/?a=1&amp;b=%222" class="external" target="_blank" rel="noopener noreferrer">q</a>');
  assert.equal(sanitizeArticleHtml('<svg><a href="https://x.org/">s</a></svg>t'), 't');
  assert.equal(sanitizeArticleHtml(null), '');
});

test('the server’s article is checked field by field', () => {
  const a = speciesArticleOf(ARTICLE);
  assert.ok(a);
  assert.deepEqual(Object.keys(a).sort(), ['lang', 'license', 'sections', 'title', 'url']);
  assert.equal(a.sections.length, 2);                                                    // the empty section goes
  assert.deepEqual(a.sections.map((s) => [s.heading, s.level]), [['Description', 2], ['Mœurs', 3]]);
  assert.deepEqual(a.sections[0].blocks[1], { type: 'img', src: 'https://media.benthicdivelog.app/species/article/abc.webp', width: 800, height: 533, caption: 'Truite dans un ruisseau', credit: 'E. Engbretson, domaine public' });
  assert.match(a.sections[0].blocks[0].html, /class="external" target="_blank"/);
  // not a Wikipedia address, no sections, nothing in them: no article
  assert.equal(speciesArticleOf({ ...ARTICLE, url: 'https://evil.example/wiki/x' }), null);
  assert.equal(speciesArticleOf({ ...ARTICLE, sections: 'x' }), null);
  assert.equal(speciesArticleOf({ ...ARTICLE, sections: [{ heading: 'a', blocks: [{ type: 'p', html: '<b> </b>' }, { type: 'table' }] }] }), null);
  assert.equal(speciesArticleOf(null), null);
  // a picture without its size, or from Wikipedia's own hosts (the app never contacts them): dropped
  const pics = speciesArticleOf({ ...ARTICLE, sections: [{ heading: 'P', level: 2, blocks: [
    { type: 'img', src: 'https://upload.wikimedia.org/a.jpg', width: 1, height: 1 },
    { type: 'img', src: 'https://fr.wikipedia.org/a.jpg', width: 1, height: 1 },
    { type: 'img', src: 'https://media.example/a.jpg', width: 0, height: 1 },
    { type: 'img', src: 'javascript:alert(1)', width: 1, height: 1 },
    { type: 'p', html: 'ok' },
  ] }] });
  assert.deepEqual(pics?.sections[0].blocks, [{ type: 'p', html: 'ok' }]);
  assert.equal(articleImageSrc('https://commons.wikimedia.org/x.png'), '');
  assert.equal(articleImageSrc('http://localhost:8080/v1/species/article-image/1'), 'http://localhost:8080/v1/species/article-image/1');
  // a language the app cannot use as an attribute: none; no licence: Wikipedia's
  assert.equal(speciesArticleOf({ ...ARTICLE, lang: '"><x', license: '' })?.lang, '');
  assert.equal(speciesArticleOf({ ...ARTICLE, license: '' })?.license, 'CC BY-SA 4.0');
});

test('the article call: its address, the session, the answer checked; a failure is thrown for « Réessayer »', async () => {
  const calls = [];
  const answers = [
    { status: 200, text: JSON.stringify({ article: ARTICLE }) },
    { status: 200, text: JSON.stringify({ article: null }) },
    { status: 200, text: JSON.stringify({ nothing: 1 }) },
    { status: 502, text: JSON.stringify({ error: { code: 'UPSTREAM', message: 'Wikipedia down' } }) },
  ];
  const api = createServerApi({ baseUrl: 'https://server.example', transport: async (r) => (calls.push(r), answers.shift()) });
  const { article } = await api.speciesArticle('tok', { id: 'worms:127186', lang: 'fr' });
  assert.match(calls[0].url, /^https:\/\/server\.example\/v1\/species\/article\?id=worms%3A127186&lang=fr$/);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.Authorization, 'Bearer tok');
  assert.equal(article?.sections.length, 2);
  assert.deepEqual(await api.speciesArticle('tok', { id: 'worms:1', lang: 'fr' }), { article: null });
  await assert.rejects(api.speciesArticle('tok', { id: 'worms:1', lang: 'fr' }));
  await assert.rejects(api.speciesArticle('tok', { id: 'worms:1', lang: 'fr' }));
});

test('what follows the summary: offline, loading, failure, the article; an article read stays when the network goes', () => {
  const a = speciesArticleOf(ARTICLE);
  assert.equal(articleView({ online: false, status: 'idle', article: null }), 'offline');
  assert.equal(articleView({ online: false, status: 'failed', article: null }), 'offline');
  assert.equal(articleView({ online: true, status: 'idle', article: null }), 'loading');
  assert.equal(articleView({ online: true, status: 'loading', article: null }), 'loading');
  assert.equal(articleView({ online: true, status: 'failed', article: null }), 'failed');
  assert.equal(articleView({ online: true, status: 'ready', article: a }), 'article');
  assert.equal(articleView({ online: false, status: 'ready', article: a }), 'article');
  assert.equal(articleView({ online: true, status: 'ready', article: null }), 'none');
});

test('no article in the app’s language: the original one, marked; the summary says it was machine-translated', () => {
  const en = speciesArticleOf({ ...ARTICLE, lang: 'en', title: 'Longfin eel', url: 'https://en.wikipedia.org/wiki/Longfin_eel' });
  assert.ok(en);
  assert.equal(articleOtherLang(en, 'fr-CA'), 'en');
  assert.equal(articleOtherLang(en, 'en'), '');
  const d = speciesDescriptionOf({ lang: 'fr', title: 'Longfin eel', text: 'L’anguille…', url: 'https://en.wikipedia.org/wiki/Longfin_eel', translatedFrom: 'en' });
  assert.equal(d?.translatedFrom, 'en');
  assert.ok(!('translatedFrom' in /** @type {object} */ (speciesDescriptionOf({ lang: 'fr', text: 'x', url: 'https://fr.wikipedia.org/wiki/x', translatedFrom: null }))));
  // the screens: « Article en anglais » after a divider, the article marked with its language, the attribution in that language
  const article = read('components/SpeciesArticle.svelte');
  assert.match(article, /\{#if otherLang\}\s*<p class="bc-species-article--lang">\{t\('species\.articleInLanguage'/);
  assert.match(article, /<div class="bc-species-article" lang=\{otherLang \? article\.lang : undefined\}>/);
  const desc = read('components/SpeciesDescription.svelte');
  assert.match(desc, /species\.articleSourceLinkInLanguage/);
  assert.match(desc, /species\.translatedFromEnglish/);
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const s = JSON.parse(read(`i18n/${lang}.json`)).species;
    for (const k of ['articleLoading', 'articleFailed', 'articleRetry', 'articleOffline', 'articleInLanguage', 'articleSourceLine', 'articleSourceLink', 'articleSourceLinkInLanguage', 'translatedFromEnglish', 'translatedFrom']) {
      assert.equal(typeof s[k], 'string', `${lang}: species.${k}`);
    }
    assert.match(s.articleSourceLine, /\{link\}/);
  }
  const fr = JSON.parse(read('i18n/fr.json')).species;
  assert.equal(fr.articleOffline, 'Article entier accessible en ligne');
  assert.equal(fr.articleFailed, 'Article entier indisponible');
  assert.equal(fr.articleLoading, 'Chargement de l’article…');
});

test('the article is never kept on disk, and the app never contacts Wikipedia', () => {
  const store = read('lib/species.svelte.js');
  const fn = store.slice(store.indexOf('export async function speciesArticle'), store.indexOf('let refreshedIn'));
  assert.ok(fn.length > 0);
  assert.doesNotMatch(fn, /cacheStorage|keepDescription|writeJson|Preferences|localStorage|deviceStore|\.put\(/);
  assert.match(fn, /api\(\)\.speciesArticle\(/);
  const page = read('components/SpeciesPage.svelte');
  assert.match(page, /let whole = \$state\(/);                                            // in the page's memory only
  assert.doesNotMatch(page, /localStorage|cacheStorage|device-store/);
  // no Wikipedia or Wikimedia host is ever fetched by the app's code (a link opened by the diver is the browser's)
  for (const f of ['lib/species-article.js', 'lib/species.svelte.js', 'lib/server-api.js', 'components/SpeciesArticle.svelte', 'components/SpeciesDescription.svelte', 'components/SpeciesPage.svelte']) {
    assert.doesNotMatch(read(f), /fetch\(\s*['"`]https?:\/\/[^'"`]*wiki(pedia|media)/, f);
  }
  // the paragraphs are shown through the sanitiser only
  assert.match(read('components/SpeciesArticle.svelte'), /\{@html b\.html\}/);
  assert.match(read('lib/species-article.js'), /html: sanitizeArticleHtml\(b\.html\)|const html = sanitizeArticleHtml\(b\.html\)/);
});

test('the species page shows the summary, then the state of the article, then the attribution', () => {
  const desc = read('components/SpeciesDescription.svelte');
  const order = ['bc-species-description--translated', "view === 'offline'", "view === 'loading'", "view === 'failed'", '<SpeciesArticle', 'bc-species-description--source"'];
  let at = 0;
  for (const k of order) {
    const i = desc.indexOf(k, at);
    assert.ok(i > at, `${k} in order`);
    at = i;
  }
  assert.match(desc, /role="status"/);
  assert.match(desc, /onclick=\{onretry\}>\{t\('species\.articleRetry'\)\}/);
  assert.match(read('components/SpeciesPage.svelte'), /<SpeciesDescription \{description\} \{view\} article=\{whole\.article\} onretry=\{loadArticle\} \/>/);
});
