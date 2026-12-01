// SPDX-License-Identifier: GPL-2.0
// The detail's star rows in a narrow card (Christian's report of 1 December 2026: on the iPad the fifth star left the
// Appréciation card). The geometry itself is measured at every tablet width by tests/e2e/rating-stars.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const row = read('app/src/components/DesktopStarsRow.svelte');
const fields = read('app/src/components/DesktopDiveFields.svelte');

test('an inline star row is a size container that puts its label above the stars below label + five 44 px targets', () => {
  assert.match(row, /\.bc-desktop-stars-row--inline \{\s*container-type: inline-size;/);
  // 76 px label + 4 px gap + 5 × 44 px = 300 px; 140 + 4 + 220 = 364 px for the Conditions card's names.
  assert.match(row, /@container \(width < 300px\) \{\s*\.bc-desktop-stars-row--inline \.bc-desktop-stars-row--body \{\s*flex-direction: column;/);
  assert.match(row, /@container \(width < 364px\) \{\s*\.bc-desktop-stars-row--inline\.bc-desktop-stars-row--wide-label \.bc-desktop-stars-row--body \{\s*flex-direction: column;/);
  // Narrower than the five targets: they reach into the card's 16 px padding before they shrink.
  assert.match(row, /@container \(width < 220px\) \{\s*\.bc-desktop-stars-row--inline \.bc-desktop-stars-row--stars \{\s*margin-inline: -8px -16px;/);
  assert.match(row, /flex: 0 1 44px;\s*min-width: 0;/);
  // « N sur 5 » wraps under the stars rather than pushing them out.
  assert.match(row, /& \.bc-desktop-stars-row--line \{\s*flex: 1 1 auto;\s*flex-wrap: wrap;/);
});

test('the Conditions card asks for the wide label through the component, not a custom property of the card', () => {
  assert.match(fields, /<DesktopStarsRow inline=\{!layout\.desktop\} wideLabel name=\{key\}/);
  assert.doesNotMatch(fields, /--bc-stars-label-width: 140px/);
  assert.match(row, /\.bc-desktop-stars-row--wide-label \{\s*--bc-stars-label-width: 140px;/);
});
