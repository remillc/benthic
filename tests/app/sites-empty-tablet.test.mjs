// Sites with no site and no dive on an Android tablet (mock-up docs/mockups/android-tablette-sites-vide-paysage.dc.html):
// « Aucun site · aucune plongée » in the band, no search button, an empty white card under the band, and the world map
// on the right, a card 16 dp clear of every edge but the list's. Read from the page's source (it needs Framework7 and a WebView).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../app/src/', import.meta.url);
const page = readFileSync(new URL('pages/Sites.svelte', root), 'utf8');
const lang = (l) => JSON.parse(readFileSync(new URL(`i18n/${l}.json`, root), 'utf8'));

test('the empty state is a tablet (Android and iPad, task 2026-12-07-548) with no site and no dive', () => {
  assert.match(page, /const emptyTablet = \$derived\(!layout\.narrow && sites\.length === 0 && logbook\.dives\.length === 0\);/);
});

test('the band says « Aucun site · aucune plongée » and the search button is gone', () => {
  assert.match(page, /summary=\{common \? '' : emptyTablet \? t\('sites\.bandEmpty'\) :/);
  assert.match(page, /\{:else if !ipad\(\) && !emptyTablet\}\s*<Link iconOnly onClick=\{openSearch\}>/);
  assert.equal(lang('fr').sites.bandEmpty, 'Aucun site · aucune plongée');
  for (const l of ['en', 'de', 'es']) assert.ok(lang(l).sites.bandEmpty, l);
});

test('the list pane holds only the band and the white card; the map shows with no site', () => {
  assert.match(page, /\{@render band\(false\)\}\{#if !emptyTablet\}\{@render panel\(\)\}\{\/if\}\{#if emptyTablet\}<div class="bc-sites--empty-card" aria-hidden="true"><\/div>\{\/if\}/);
  assert.match(page, /\{#if located\.length \|\| canCommon \|\| emptyTablet\}/);
  assert.match(page, /\.bc-sites--empty-card \{\s*flex: 1 0 auto;\s*margin: 12px 12px calc\(12px \+ var\(--bc-safe-bottom\)\);\s*border-radius: 16px;\s*background: var\(--bc-surface\);\s*:global\(\.ios\) & \{\s*border-radius: 12px;/);
  assert.match(page, /\.bc-sites--split-empty:not\(\.ios\) \.bc-sites--map-pane \{\s*margin-top: calc\(16px \+ var\(--f7-safe-area-top\)\);\s*border-radius: 16px;/);
});
