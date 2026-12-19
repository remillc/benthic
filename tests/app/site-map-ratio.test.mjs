import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');

test('SiteMap sets an aspect ratio instead of a fixed height when given a ratio', () => {
  const s = read('components/SiteMap.svelte');
  assert.match(s, /style:aspect-ratio=\{!full && ratio/);
  assert.match(s, /ratio \? 'auto' : height/);
  assert.match(s, /new ResizeObserver\(\(\) => map\?\.resize/);
});

test('site card, edit screen and desktop maps use 2.1 : 1', () => {
  // An Android tablet in landscape: 320 dp high instead (task 2026-12-19-629).
  assert.match(read('pages/SiteSheet.svelte'), /<SiteMap[^>]*ratio=\{androidTabletLandscape\(\) \? 0 : 2\.1\} height=\{androidTabletLandscape\(\) \? '320px' : undefined\}/);
  // The form of a new site opened from a dive (task 2026-11-27-412) has a square map on a phone (nouveau-site-plongee-android: 358 x 360) and a 1128 x 400 one on a tablet.
  // A tablet in landscape: « Nouveau site »'s map is 320 px high instead (task 2026-11-27-420).
  assert.match(read('pages/SiteEdit.svelte'), /<SiteMap[^>]*ratio=\{flatMap \? 0 : mapRatio\} height=\{flatMap \? '320px' : undefined\}/);
  assert.match(read('pages/SiteEdit.svelte'), /!editing \? \(layout\.phone \? 1 : 2\.8\) : 2\.1/);
  // « Modifier le site » on an Android tablet in landscape: 320 dp high too (task 2026-12-19-629).
  assert.match(read('pages/SiteEdit.svelte'), /const flatMap = \$derived\(\(!editing && !layout\.phone && !layout\.portrait\) \|\| androidTabletLandscape\(\)\)/);
  const d = read('components/DesktopSitePosMap.svelte');
  assert.match(d, /aspect-ratio: 2\.1 \/ 1/);
  assert.doesNotMatch(d, /style:height/);
  assert.match(d, /new ResizeObserver\(\(\) => m\.resize/);
});

test('the Android tablet landscape rule leaves phones, iPad and the desktop app out', () => {
  assert.match(read('lib/layout.svelte.js'), /export const androidTabletLandscape = \(\) => androidPanes && !layout\.phone && !layout\.portrait;/);
  assert.match(read('lib/layout.svelte.js'), /export const androidPanes = !ios && !desktopApp && tabletScreen;/);
});

test('« Nouveau site » from a dive on an Android tablet in landscape has no cards (task 2026-12-19-629)', () => {
  const s = read('pages/SiteEdit.svelte');
  assert.match(s, /const plainForm = \$derived\(!editing && forDive > 0 && androidTabletLandscape\(\)\)/);
  // Two sections, each with a heading TalkBack reads; the cards come back everywhere else.
  assert.equal((s.match(/<section class=\{plainForm \? 'bc-site-edit--section' : 'bc-form-surface'\}/g) ?? []).length, 2);
  assert.match(s, /<h2 class="bc-site-edit--section-title" id="bc-site-edit-location">\{t\('sites\.sectionLocation'\)\}<\/h2>/);
  assert.match(s, /<h2 class="bc-site-edit--section-title" id="bc-site-edit-notes">\{t\('sites\.sectionDescriptionNotes'\)\}<\/h2>/);
  // Coordinates 320 dp wide at most; Pays and Région in two equal columns.
  assert.match(s, /\.bc-site-edit--coords-field \{\s*max-width: calc\(320px \+ 2 \* var\(--bc-field-margin\)\);/);
  assert.match(s, /\.bc-site-edit--pair \{\s*display: flex;\s*gap: 12px;/);
  assert.match(s, /<div class:bc-site-edit--pair=\{plainForm\}>\s*<SuggestField label=\{t\('sites\.country'\)\}[^>]*\/>\s*<SuggestField label=\{t\('sites\.region'\)\}/);
});
