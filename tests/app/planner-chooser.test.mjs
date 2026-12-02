// The planner's « Changer » sheet opens at once (2 December 2026): it is built with the 10 latest dives on the tap
// (Christian's decision), the rest of the logbook follows in batches once the sheet is open, and nothing is built while
// it is closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const planner = readFileSync(new URL('../../app/src/pages/Planner.svelte', import.meta.url), 'utf8');

test('the chooser opens with 10 rows and grows once open', () => {
  assert.ok(planner.includes('const CHOOSER_FIRST = 10;'));
  assert.match(planner, /onclick=\{openChooser\}>\{t\('plan\.change'\)\}/);
  assert.match(planner, /function openChooser\(\) \{\s*chooserRows = CHOOSER_FIRST;\s*choosing = true;\s*\}/);
  assert.ok(planner.includes('<Popup class="bc-planner-chooser" opened={choosing} onPopupOpened={chooserOpened} onPopupClosed={chooserClosed}>'));
  // The drawn scrollbar (the WebView's thumb shrinks to a few pixels over a whole logbook), under the title bar.
  assert.ok(planner.includes('if (scroller) chooserBar = overlayScrollbar(scroller);'));
  assert.match(planner, /:global\(\.popup\.bc-planner-chooser \.page-content\) \{\s*height: calc\(100% - var\(--f7-navbar-height\) - 20px\);\s*margin-top: var\(--f7-navbar-height\);/);
  assert.match(planner, /\{#each choosing \? choices\.slice\(0, chooserRows\) : \[\] as dive \(dive\.id\)\}/);
});
