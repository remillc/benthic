// Profile curves, thin on every platform (task 2026-11-15-190): 1.25 dp, 2 dp in high contrast,
// the average-depth line 1 dp, the dark halo twice the line.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const theme = readFileSync(new URL('../../app/src/theme.css', import.meta.url), 'utf8');
const profile = readFileSync(new URL('../../app/src/components/DiveProfile.svelte', import.meta.url), 'utf8');

/** @param {string} selector */
const rule = (selector) => profile.match(new RegExp(selector.replaceAll('.', '\\.') + String.raw` \{([^}]*)\}`))?.[1] ?? '';

test('the line widths of the theme', () => {
  const widths = [...theme.matchAll(/--bc-profile-line-width: ([\d.]+);/g)].map((m) => m[1]);
  assert.deepEqual(widths, ['1.25', '2', '2'], 'base, then the two high-contrast themes');
  const halos = [...theme.matchAll(/--bc-profile-halo-width: ([\d.]+);/g)].map((m) => m[1]);
  assert.deepEqual(halos, ['2.5', '4.5', '4.5']);
});

test('every curve of the profile uses the line width', () => {
  assert.match(rule('.bc-dive-profile--ppo2'), /stroke-width: var\(--bc-profile-line-width\);/);
  // Task 2026-12-20-635 (bureau-profil-couche-deco): the computer's deco steps 1.5 px, Benthic's calculated ceiling 2 px,
  // as the mock-up draws them; they replace the ceiling line that took the line width.
  assert.match(rule('.bc-dive-profile--deco-line'), /stroke-width: 1.5;/);
  assert.match(rule('.bc-dive-profile--ceiling-calc'), /stroke-width: 2;/);
  // Task 2026-11-16-238: the depth line and the temperature curve take a tablet width when there is one.
  for (const cls of ['.bc-dive-profile--trace', '.bc-dive-profile--temperature']) {
    assert.match(rule(cls), /stroke-width: var\(--bc-profile-main-width, var\(--bc-profile-line-width\)\);/, cls);
  }
  const css = readFileSync(new URL('../../app/src/theme.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(min-width: 768px\) \{\s*:root:not\(\.bc-high-contrast\) \{\s*--bc-profile-main-width: 1;/);
  assert.match(rule('.bc-dive-profile--trace-outline'), /stroke-width: var\(--bc-profile-halo-width\);/);
  assert.match(rule('.bc-dive-profile--mean'), /stroke-width: 1;/);
});

test('the « Plafond calculé » and « Déco » areas are translucent, so they mix', () => {
  // Task 2026-12-22-646 (bureau-profil-couche-deco): the computed ceiling is filled up to the surface in its violet at the
  // Déco fill's 14 %, drawn over the red fill and under both lines.
  assert.match(rule('.bc-dive-profile--ceiling-calc-area'), /fill: var\(--bc-calc-ceiling\);\s*fill-opacity: 0.14;/);
  assert.match(rule('.bc-dive-profile--deco-area'), /fill: var\(--bc-alarm\);\s*fill-opacity: 0.14;/);
  const order = ['deco-area', 'ceiling-calc-area', 'ceiling-calc', 'deco-line'].map((name) => profile.indexOf(`class="bc-dive-profile--${name}"`));
  assert.ok(order.every((at, k) => at > 0 && (k === 0 || at > order[k - 1])), `drawing order: ${order}`);
});

test('the ppO2 curve leaves out samples with no ppO2 instead of drawing them at 0', () => {
  const body = profile.slice(profile.indexOf('const ppo2Path'), profile.indexOf('const CELL_LABEL_SIZE'));
  assert.match(body, /drawn\(v, \(k\) => v\[k\] > 0, switches\)/);
  assert.match(body, /if \(!\(v\[i\] > 0\)\) \{\s*pen = false;/);
});
