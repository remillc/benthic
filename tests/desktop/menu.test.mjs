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
  assert.deepEqual(shown.map((m) => m.label), ['Benthic', 'Fichier', 'Édition', 'Affichage', 'Plongée', 'Fenêtre', 'Aide']);
});

test('« Fichier » of a Benthic Desktop buyer: the logbook is a document (task 2026-12-14-596); nobody else has those items', () => {
  const sent = [];
  const file = menuTemplate(texts, (c) => sent.push(c), { documents: { on: true, recents: [{ id: 'f-1', name: 'Club' }] } })[1];
  assert.deepEqual(names(file).slice(0, 6), ['Nouveau carnet', 'Ouvrir…', 'Ouvrir un carnet récent', 'Enregistrer', 'Enregistrer sous…', 'Fermer le carnet']);
  const recent = file.submenu.find((i) => i.submenu);
  recent.submenu[0].click();
  assert.deepEqual(sent, ['openRecent:f-1']);
  for (const menu of [template[1], menuTemplate(texts, () => {}, { documents: { on: false, recents: [] } })[1]]) assert.deepEqual(names(menu).slice(0, 2), ['Nouveau carnet…', 'Fermer le carnet']);
  // « Renommer le carnet… » is in the logbook's ⋮ menu only (task 2026-12-16-611).
  assert.ok(![file, template[1]].some((m) => JSON.stringify(m).includes('Renommer')));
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

test('« Colonnes » is in « Affichage » only while the window is wide (task 2026-12-18-621), with one separator less', () => {
  const view = (logbooks) => menuTemplate(texts, () => {}, logbooks)[3].submenu;
  const wide = view({ wide: true });
  const narrow = view({ wide: false });
  assert.ok(names({ submenu: wide }).includes('Colonnes…'));
  assert.ok(!names({ submenu: narrow }).includes('Colonnes…'));
  assert.equal(wide.length - narrow.length, 2);
  assert.ok(narrow.every((i, k) => i.type !== 'separator' || narrow[k - 1]?.type !== 'separator'));
  assert.ok(names({ submenu: view({}) }).includes('Colonnes…'));
});
