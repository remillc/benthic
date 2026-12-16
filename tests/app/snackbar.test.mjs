// The snackbar (ui-foundations, section 8): durations, classes, contrast, and
// the guarantee that nothing opens a toast around lib/snackbar.js.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { snackbarClasses, snackbarTimeout } from '../../app/src/lib/snackbar-logic.js';

test('a message without action stays at least 4 s, with an action at least 6 s', () => {
  assert.equal(snackbarTimeout(undefined, false), 4000);
  assert.equal(snackbarTimeout(undefined, true), 6000);
  assert.equal(snackbarTimeout(2000, false), 4000);
  assert.equal(snackbarTimeout(3000, true), 6000);
  assert.equal(snackbarTimeout(NaN, true), 6000);
});

test('longer durations are kept: 6 s message, 8 s conflict, 10 s dive deletion', () => {
  assert.equal(snackbarTimeout(6000, false), 6000);
  assert.equal(snackbarTimeout(8000, true), 8000);
  assert.equal(snackbarTimeout(10000, true), 10000);
});

test('classes: always bc-snackbar, above the FAB and undoable on request', () => {
  assert.equal(snackbarClasses(), 'bc-snackbar');
  assert.equal(snackbarClasses({ hasFab: true }), 'bc-snackbar bc-snackbar-above-fab');
  assert.equal(snackbarClasses({ undoable: true }), 'bc-snackbar bc-undo-toast');
  assert.equal(snackbarClasses({ hasFab: true, undoable: true }), 'bc-snackbar bc-snackbar-above-fab bc-undo-toast');
});

/** @param {string} hex */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** @param {string} a @param {string} b */
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const css = readFileSync('app/src/theme.css', 'utf8');
/** @param {string} block @param {string} name */
const token = (block, name) => new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(block)?.[1] ?? '';
const darkAt = css.indexOf('html.dark {');
const light = css.slice(0, darkAt);
const dark = css.slice(darkAt);

test('the snackbar tokens meet WCAG AA (4.5:1) for the text and the action, light and dark', () => {
  for (const [mode, block] of [['light', light], ['dark', dark]]) {
    const surface = token(block, '--bc-inverse-surface');
    assert.ok(surface, `${mode}: --bc-inverse-surface is declared`);
    assert.ok(contrast(token(block, '--bc-inverse-on-surface'), surface) >= 4.5, `${mode}: text`);
    assert.ok(contrast(token(block, '--bc-inverse-primary'), surface) >= 4.5, `${mode}: action`);
  }
});

test('no code opens a Framework7 toast except lib/snackbar.js', () => {
  /** @param {string} dir @returns {string[]} */
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.(js|svelte)$/.test(e.name) ? [join(dir, e.name)] : []));
  for (const file of walk('app/src')) {
    if (file.endsWith('snackbar.js')) continue;
    const source = readFileSync(file, 'utf8');
    assert.ok(!/f7\.toast\.(create|show)/.test(source), `${file} opens a toast itself`);
  }
});

test('the two-device notice is centred and may take three lines', () => {
  assert.equal(snackbarClasses({ placement: 'center', long: true }), 'bc-snackbar bc-snackbar-center bc-snackbar-long');
});

test('« Carnet exporté » on the first launch spans the column, right of the blue panel (inbox task 2026-12-15-603)', () => {
  assert.equal(snackbarClasses({ placement: 'column' }), 'bc-snackbar bc-snackbar-column');
  const theme = readFileSync('app/src/theme.css', 'utf8');
  assert.match(theme, /&\.bc-snackbar-column \{\s*left: var\(--bc-snackbar-column-left, 16px\);\s*right: 16px;\s*bottom: calc\(76px \+ var\(--f7-safe-area-bottom\)\);/);
  assert.match(readFileSync('app/src/components/FirstLaunchServer.svelte', 'utf8'), /showSnackbar\(t\('twoLogbooks\.exported', \{ file: result\.name \}\), \{ placement: 'column' \}\)/);
});

test('a failure can show the red error icon: its colour is set for both themes', () => {
  const src = readFileSync(new URL('../../app/src/lib/snackbar.js', import.meta.url), 'utf8');
  const theme = readFileSync(new URL('../../app/src/theme.css', import.meta.url), 'utf8');
  assert.match(src, /error: \['M12 3a9 9 0 1 0 0 18/);
  assert.equal([...theme.matchAll(/--bc-inverse-alarm: #/g)].length, 2);
  assert.match(theme, /\.bc-snackbar--icon-error \{\s*color: var\(--bc-inverse-alarm\);/);
  const signIn = readFileSync(new URL('../../app/src/components/FirstLaunchBenthicPlus.svelte', import.meta.url), 'utf8');
  for (const call of signIn.match(/showSnackbar\(t\('benthicPlus\.providerFailed'[^\n]*/g) ?? []) assert.match(call, /icon: 'error'/);
});
