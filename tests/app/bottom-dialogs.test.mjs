// SPDX-License-Identifier: GPL-2.0
// The four dialogs that were centred on a tablet or a desktop are bottom dialogs (decision of 29 November 2026, follow-up of
// task 2026-11-29-431): the shared bc-bottom-dialog class and the DialogHandle, the phone unchanged. The layout itself is
// checked in the browser by tests/e2e/navigation.mjs (--bottom-dialogs-only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../../app/src/${f}`, import.meta.url), 'utf8');
const SHEETS = ['MapStackSheet', 'SyncFailureSheet', 'ShareSheet', 'ComputersSheet'];

for (const name of SHEETS) {
  test(`${name} is a bottom dialog with the drag handle`, () => {
    const src = read(`components/${name}.svelte`);
    assert.match(src, /class="[^"]*bc-bottom-dialog/);
    assert.match(src, /<DialogHandle /);
    assert.doesNotMatch(src, /bc-sheet-dialog|--dialog['"` ]/, 'no centred dialog class is left');
    assert.doesNotMatch(src, /bottom: 50%/, 'nothing is centred vertically any more');
  });
}

test('the bottom dialog rule stays anchored at the bottom and 28 px at the top from 768 px', () => {
  const css = read('theme.css');
  const rule = css.slice(css.indexOf('.sheet-modal.bc-bottom-dialog'));
  assert.match(rule.slice(0, 300), /border-radius: 28px 28px 0 0/);
  assert.doesNotMatch(rule.slice(0, 300), /bottom:/);
});

test('the dive list cards have 20 px corners on iPhone too', () => {
  const src = read('components/DiveRow.svelte');
  assert.doesNotMatch(src, /\.ios\)[^{]*card-(first|last)[^{]*\{[^}]*10px/);
});
