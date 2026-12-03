// The ⋮ menu of a remembered dive computer (Réglages › Ordinateurs et téléchargement) opens under its button, its right
// edge on the button's (Christian's report of 3 December 2026): Framework7 alone opened it above, centred on the button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const settings = readFileSync(new URL('../../app/src/pages/Settings.svelte', import.meta.url), 'utf8');
const menu = readFileSync(new URL('../../app/src/lib/popup-menu.js', import.meta.url), 'utf8');

test('the computer menu opens below its ⋮ and is aligned on its right edge', () => {
  assert.match(settings, /targetEl: target,\s*\/\/ Under the ⋮[^\n]*\n\s*verticalPosition: 'bottom',/);
  assert.ok(settings.includes('alignUnderButton(popover, target);\n    popover.open();'));
  assert.ok(menu.includes('const left = rtl ? r.left : r.right - width;'));
});
