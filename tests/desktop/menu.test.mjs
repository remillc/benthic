// SPDX-License-Identifier: GPL-2.0
// The macOS menu bar (desktop/menu.cjs; task 2026-12-14-594, docs/mockups/bureau-menus-macos.dc.html): its titles and items, no
// title inside a menu, and « Aide » without macOS's search field. Run: node --test tests/desktop/menu.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { menuTemplate } = createRequire(import.meta.url)('../../desktop/menu.cjs');
const texts = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8'));
const template = menuTemplate(texts, () => {});
const shown = template.filter((m) => m.visible !== false);
const names = (menu) => menu.submenu.filter((i) => i.type !== 'separator').map((i) => i.label);

test('the menus of the mock-up, in its order', () => {
  assert.deepEqual(shown.map((m) => m.label), ['Benthic Log', 'Fichier', 'Édition', 'Affichage', 'Plongée', 'Fenêtre', 'Aide']);
});

test('« Fenêtre » is translated', () => {
  assert.deepEqual(names(shown[5]), ['Réduire', 'Zoom', 'Tout ramener au premier plan']);
});

test('no menu opens on its own title', () => {
  for (const menu of shown.filter((m) => m.submenu)) assert.ok(!names(menu).includes(menu.label), menu.label);
});

test('« Aide » holds « À propos de Benthic » only, and is not the menu macOS puts its search field in', () => {
  const help = shown.at(-1);
  assert.deepEqual(names(help), ['À propos de Benthic']);
  assert.equal(help.role, undefined);
  // macOS chooses a menu itself when the app declares none: the declared one is hidden.
  const declared = template.filter((m) => m.role === 'help');
  assert.equal(declared.length, 1);
  assert.equal(declared[0].visible, false);
});
