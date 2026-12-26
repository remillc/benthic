// The empty logbook (task 2026-11-15-204): the title, the large pair button and
// the three option cards, read from the page's source and the translation files
// (the page itself needs Framework7 and a WebView). No drawing above the title
// since task 2026-12-07-546.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../app/src/', import.meta.url);
const page = readFileSync(new URL('pages/Logbook.svelte', root), 'utf8');
const release = readFileSync(new URL('components/ReleaseEmptyLogbook.svelte', root), 'utf8');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(readFileSync(new URL(`i18n/${l}.json`, root), 'utf8'))]));
const empty = page.slice(page.indexOf('<div class="bc-logbook--empty" '), page.indexOf('{:else if results && results.length === 0}'));

test('the empty logbook shows the title, the pair button and the options', () => {
  // The iPhone's look is a class of the same block (ios-etat-vide, task 2026-12-26-679).
  assert.match(empty, /^<div class="bc-logbook--empty" class:bc-logbook--empty-ios=\{iphoneEmpty\}>\s*<h2 class="bc-state-title bc-logbook--empty-title">/);
  assert.match(empty, /logbook\.emptyTitle/);
  assert.match(empty, /bc-logbook--empty-pair/);
  assert.match(empty, /<Icon name="diveComputer"[^>]*\/>\{t\('logbook\.emptyDownload'\)\}/);
  assert.doesNotMatch(empty, /logbook\.emptyPair|name="bluetooth"/);
  assert.match(empty, /<nav class="bc-logbook--empty-options" aria-label=\{t\('logbook\.emptyOthers'\)\}/);
});

test('the three cards are import, divelogs.de and manual entry, opening the old flows', () => {
  const keys = [...page.matchAll(/\{ key: '(\w+)', icon: '(\w+)', text: t\('logbook\.empty\w+'\), note/g)].map((m) => m[1]);
  assert.deepEqual(keys, ['import', 'divelogs', 'manual']);
  assert.match(page, /divelogs: '\/welcome\/import'/);
  assert.match(page, /manual: '\/dives\/new'/);
  assert.match(page, /if \(key === 'import'\) fileInput\?\.click\(\)/);
});

test('task 546: no profile drawing on the phone or the tablet, and the old note is gone', () => {
  assert.doesNotMatch(empty, /DecorativeProfile|bc-logbook--empty-illustration|bc-logbook--empty-bubble/);
  assert.doesNotMatch(page, /DecorativeProfile|emptyNote/);
  assert.doesNotMatch(release, /DecorativeProfile|bc-release-empty--profile/);
  assert.match(release, /<div class="bc-release-empty--column">\s*<h2 class="bc-release-empty--title">/);
  for (const l of Object.values(langs)) assert.equal(l.logbook.emptyNote, undefined);
});

test('task 546: on tablets the empty list area is a white card 12 dp from every edge, 16 dp corners (12 pt on iPad)', () => {
  assert.match(page, /\{#if releaseEmpty\}[\s\S]{0,200}<div class="bc-logbook--empty-card" aria-hidden="true"><\/div>\s*<ReleaseEmptyLogbook/);
  const css = page.slice(page.indexOf('.bc-logbook--empty-card {'));
  assert.match(css, /^\.bc-logbook--empty-card \{\s*flex: 1 0 auto;\s*margin: 12px;\s*border-radius: 16px;\s*background: var\(--bc-surface\);\s*:global\(\.ios\) & \{\s*border-radius: 12px;/);
  assert.match(page, /:global\(\.page-content:has\(> \.bc-logbook--empty-card\)\) \{\s*display: flex;\s*flex-direction: column;/);
});

test('task 546: the iPad empty logbook has no search field and the look of ipad-carnet-vide', () => {
  assert.match(page, /const hasSearch = \$derived\(logbook\.dives\.length > 0 \|\| logbook\.loading\)/);
  const ios = release.slice(release.indexOf(':global(.ios) {'));
  assert.match(ios, /\.bc-release-empty--title \{\s*font-size: 28px;\s*line-height: 34px;\s*font-weight: 700;/);
  assert.match(ios, /\.bc-release-empty--download \{\s*height: 50px;\s*border-radius: 14px;/);
  assert.match(ios, /\.bc-release-empty--paper \{\s*margin-top: 16px;\s*border-radius: 12px;/);
  assert.match(ios, /\.bc-release-empty--tile \{\s*width: 36px;\s*height: 36px;/);
  // The empty pane's own page keeps the column (the last dive deleted).
  assert.match(release, /:global\(\.view-master-detail:has\(\.page-master-detail:not\(\.bc-pane-empty\)\)\) \.bc-release-empty \{\s*display: none;/);
});

test('every text of the screen exists in French and English', () => {
  const used = [...empty.matchAll(/logbook\.(empty\w+)/g)].map((m) => m[1]);
  const choices = [...page.matchAll(/t\('logbook\.(empty\w+)'\)/g)].map((m) => m[1]);
  for (const k of new Set([...used, ...choices])) {
    for (const l of Object.values(langs)) assert.ok(l.logbook[k], k);
  }
  assert.equal(langs.fr.logbook.emptyTitle, "Aucune plongée pour l'instant");
  assert.equal(langs.en.logbook.emptyOthers, 'Other ways to add dives');
});

test('task 220: « Télécharger mes plongées », the dive computer icon, the iPhone help text', () => {
  const fr = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../app/src/i18n/en.json', import.meta.url), 'utf8'));
  assert.equal(fr.logbook.emptyDownload, 'Télécharger mes plongées');
  assert.equal(en.logbook.emptyDownload, 'Download my dives');
  assert.equal(fr.logbook.emptyPair, undefined);
  assert.match(fr.logbook.emptyTextIos, /^Téléchargez vos plongées depuis votre ordinateur de plongée\./);
  const icon = readFileSync(new URL('../../app/src/components/Icon.svelte', import.meta.url), 'utf8');
  assert.match(icon, /diveComputer: 'M9 5\.5V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2\.5M9 18\.5V21[^']*M7\.5 9\.5h1l1\.8 4\.5h2\.4l1\.3-2h1\.2l1\.3-2\.5M19 10\.5h1\.5'/);
});

test('the empty band names the iPad on an iPad (mock-up ipad-carnet-vide), the tablet elsewhere', () => {
  assert.match(page, /t\(ipad\(\) \? 'welcomeSteps\.keptDeviceIpad' : 'welcomeSteps\.keptDevice'\)/);
  assert.equal(langs.fr.welcomeSteps.keptDeviceIpad, 'sur cet iPad');
  assert.equal(langs.en.welcomeSteps.keptDeviceIpad, 'on this iPad');
});
