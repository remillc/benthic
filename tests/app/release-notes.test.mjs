// SPDX-License-Identifier: GPL-2.0
// The release notes (app/src/release-notes.js, task 2026-12-14-600): one source for the app's « Nouveautés » and the site's
// pages. The file itself (versions, languages, labels, markers), what each platform sees, and the app's list compared with
// the pages of the built site.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RELEASE_NOTES } from '../../app/src/release-notes.js';
import { LABELS, NOTE_LANGUAGES, highlights, releaseNotes, shortVersion } from '../../app/src/lib/release-notes.js';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const { version } = JSON.parse(read('app/package.json'));
const AUDIENCES = /** @type {const} */ (['mobile', 'plus', 'desktop']);

test('the notes hold the version of the app and the one being prepared, nothing else', () => {
  assert.deepEqual(Object.keys(RELEASE_NOTES).sort(), [version, 'next'].sort());
  for (const audience of AUDIENCES) assert.ok(releaseNotes(version, audience, 'fr').length, `${version}: no line for ${audience}`);
});

test('every line is in every note language, with an allowed label and marker', () => {
  for (const [v, groups] of Object.entries(RELEASE_NOTES)) {
    for (const { title, lines } of groups) {
      assert.deepEqual(Object.keys(title).sort(), [...NOTE_LANGUAGES].sort());
      assert.ok(lines.length, `${v}, ${title.en}: empty group`);
      for (const line of lines) {
        const { label, only, ...texts } = line;
        const where = `${v}, ${title.en}: ${line.en}`;
        assert.ok(LABELS.includes(label), where);
        if ('only' in line) assert.ok(AUDIENCES.includes(only), where);
        assert.deepEqual(Object.keys(texts).sort(), [...NOTE_LANGUAGES].sort(), where);
        for (const text of Object.values(texts)) assert.match(text, /^\S.*[^\s.。](\.|。)$/, where);
        assert.doesNotMatch(texts.fr, /;/, 'docs/ui-writing.md, rule 8: no semicolon in French');
      }
    }
    assert.equal(new Set(groups.map((g) => g.title.en)).size, groups.length, `${v}: a group twice`);
  }
});

test('the labels have their words in every note language, and the former list is gone', () => {
  for (const lang of NOTE_LANGUAGES) {
    const { about } = JSON.parse(read(`app/src/i18n/${lang}.json`));
    assert.deepEqual(Object.keys(about.releaseLabels), [...LABELS]);
    assert.equal(about.releaseNotes, undefined);
  }
});

const texts = (text) => ({ fr: text, en: text, de: text, es: text });
const SAMPLE = {
  1: [
    { title: texts('A'), lines: [{ label: 'fixed', ...texts('a fixed') }, { label: 'improved', only: 'plus', ...texts('a plus') }, { label: 'new', ...texts('a new') }, { label: 'improved', only: 'mobile', ...texts('a mobile') }, { label: 'new', only: 'desktop', ...texts('a desktop') }] },
    { title: texts('B'), lines: [{ label: 'new', only: 'desktop', ...texts('b « desktop »') }] },
  ],
};
const shown = (audience) => releaseNotes('1', audience, 'en', /** @type {any} */ (SAMPLE)).map((g) => [g.title, ...g.lines.map((l) => l.text)]);

test('the markers filter, the labels sort, a group without a line is not there', () => {
  assert.deepEqual(shown('mobile'), [['A', 'a new', 'a mobile', 'a fixed']]);
  assert.deepEqual(shown('desktop'), [['A', 'a new', 'a desktop', 'a fixed'], ['B', 'b «\u00a0desktop\u00a0»']]);
  assert.deepEqual(shown('plus'), [['A', 'a new', 'a desktop', 'a plus', 'a mobile', 'a fixed'], ['B', 'b «\u00a0desktop\u00a0»']]);
});

test('the Benthic+ page starts with the account and sync, the others keep the order of the version', () => {
  const titles = (audience) => releaseNotes(version, audience, 'fr').map((g) => g.title);
  const plus = titles('plus');
  if (plus.includes('Compte et synchro')) assert.equal(plus[0], 'Compte et synchro');
  assert.ok(!plus.includes('Compte'));
  for (const audience of ['mobile', 'desktop']) assert.ok(!titles(audience).includes('Compte et synchro'));
  assert.equal(plus.length, RELEASE_NOTES[version].length);
});

test('the highlights: the new lines first, completed with the others', () => {
  assert.deepEqual(highlights(releaseNotes('1', 'plus', 'en', /** @type {any} */ (SAMPLE))), ['a new', 'a desktop', 'b «\u00a0desktop\u00a0»']);
  assert.deepEqual(highlights(releaseNotes('1', 'mobile', 'en', /** @type {any} */ (SAMPLE))), ['a new', 'a mobile', 'a fixed']);
});

test('Canadian French reads French, another language English; the version without a zero patch', () => {
  assert.deepEqual(releaseNotes(version, 'mobile', 'fr-CA'), releaseNotes(version, 'mobile', 'fr'));
  assert.deepEqual(releaseNotes(version, 'mobile', 'pt-BR'), releaseNotes(version, 'mobile', 'en'));
  assert.deepEqual(['0.11.0', '0.11.2', '1.0.0'].map(shortVersion), ['0.11', '0.11.2', '1.0']);
});

test('the app shows the lines of its platform for its own version, whatever the plan', () => {
  const page = read('app/src/pages/AboutText.svelte');
  assert.match(page, /releaseNotes\(__APP_VERSION__, desktopApp \? 'desktop' : 'mobile', language\)/);
});

// --- The built site ----------------------------------------------------------------------
const PAGES = {
  en: ['', 'whats-new'],
  fr: ['fr/', 'quoi-de-neuf'],
  de: ['de/', 'neuheiten'],
  es: ['es/', 'novedades'],
  ja: ['ja/', 'whats-new'],
  it: ['it/', 'novita'],
  ko: ['ko/', 'whats-new'],
  zh: ['zh/', 'whats-new'],
};
const OFFERS = { mobile: 'benthic', plus: 'benthic-plus', desktop: 'benthic-bureau' };
// A folder of its own: another test builds build/site at the same time.
const site = mkdtempSync(join(tmpdir(), 'bc-site-'));
const html = (path) => readFileSync(join(site, path), 'utf8');
const text = (s) => s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

before(() => void execFileSync(process.execPath, [fileURLToPath(new URL('site/build.mjs', root))], { stdio: 'ignore', env: { ...process.env, SITE_OUT: site } }));
after(() => rmSync(site, { recursive: true, force: true }));

test('the pages of the site show the same groups, labels and words as the app', () => {
  for (const lang of NOTE_LANGUAGES.filter((l) => PAGES[l])) { // the site's pages in a language exist once site/ has it
    const labels = JSON.parse(read(`app/src/i18n/${lang}.json`)).about.releaseLabels;
    for (const audience of AUDIENCES) {
      const page = html(`${PAGES[lang][0]}${PAGES[lang][1]}/${OFFERS[audience]}.html`);
      const groups = page.split('<section class="bc-notes--group">').slice(1).map((g) => ({
        title: text(g.match(/<h2>(.*?)<\/h2>/)[1]),
        lines: [...g.matchAll(/<li><span class="bc-notes--label" data-label="(\w+)">(.*?)<\/span> (.*?)<\/li>/g)].map(([, label, word, t]) => {
          assert.equal(word, labels[label]);
          return { label, text: text(t) };
        }),
      }));
      assert.deepEqual(groups, releaseNotes(version, audience, lang), `${lang}, ${audience}`);
      assert.match(page, /href="https:\/\/github\.com\/remillc\/benthic\/blob\/main\/CHANGELOG\.md"/);
    }
  }
});

test('« Quoi de neuf ? » is in the header of every page, and current on its four pages', () => {
  const files = readdirSync(site, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.html') && !/^(404|open)\.html$/.test(f));
  for (const file of files) {
    const lang = file.match(/^(fr|de|es|ja|it|ko|zh)\//)?.[1] ?? 'en';
    const [folder, news] = PAGES[lang];
    const link = html(file).match(new RegExp(`<a class="bc-site-header--link"([^>]*) href="/${folder}${news}">`));
    assert.ok(link, file);
    assert.equal(link[1].includes('aria-current="page"'), file.startsWith(`${folder}${news}`), file);
  }
});

test('the download page offers one installer for a known computer, the three for any other device', () => {
  const page = html('fr/telecharger.html');
  for (const system of ['windows', 'mac', 'linux']) {
    const hero = page.split(`data-system="${system}" hidden>`)[1].split('</div>\n  <div')[0];
    assert.match(hero, new RegExp(`class="bc-site-button" href="https://downloads\\.benthicdivelog\\.app/desktop/latest/${system}"`));
  }
  assert.equal(page.match(/class="bc-download-card"/g).length, 3);
  assert.match(page, /\/assets\/images\/desktop-fr-1200\.webp/);
});
