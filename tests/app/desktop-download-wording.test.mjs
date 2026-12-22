// « Télécharger mes plongées » on the desktop (task 2026-11-16-243): the empty logbook's main action uses the short
// label. Task 2026-11-22-323: the macOS File menu no longer has the item (downloading from the dive computer is in
// the « + » menu of the logbook, as on the other platforms), nor « Enregistrer une copie… » (saving is automatic;
// a copy is made with the export, in the .benthic format).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const json = (lang) => JSON.parse(readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8'));
const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the new logbook\'s ready screen says « Télécharger mes plongées »', () => {
  assert.equal(json('fr').desktopLogbooks.ready.download, 'Télécharger mes plongées');
  assert.equal(json('en').desktopLogbooks.ready.download, 'Download my dives');
});

test('the macOS File menu has neither « Télécharger mes plongées… » nor « Enregistrer une copie… »', () => {
  const menu = source('desktop/menu.cjs');
  assert.doesNotMatch(menu, /saveCopy|m\.download|'download'/);
  assert.match(menu, /item\(m\.export, 'export', 'Shift\+Cmd\+E'\)/, 'Exporter… (⇧⌘E) stays');
  // The Fichier menu of bureau-carnets-menu-fichier-macos (task 2026-12-12-589), in its order and groups.
  // « Renommer le carnet… » left it for the logbook's ⋮ menu (task 2026-12-16-611).
  // Read from the template itself since the menu has a second Fichier menu, that of Benthic Desktop (task 2026-12-14-596).
  const { menuTemplate } = createRequire(import.meta.url)('../../desktop/menu.cjs');
  const file = menuTemplate(json('fr'), () => {}).find((m) => m.label === 'Fichier').submenu.map((i) => (i.type === 'separator' ? '-' : `${i.label} ${i.accelerator ?? ''}`.trim()));
  assert.deepEqual(file, ['Nouveau carnet… Shift+Cmd+N', '-', 'Fermer le carnet Cmd+W', '-', 'Nouvelle plongée Cmd+N', 'Importer… Cmd+I', 'Exporter… Shift+Cmd+E', '-', 'Imprimer… Cmd+P']);
  for (const lang of ['fr', 'en']) {
    const texts = json(lang);
    assert.equal(texts.desktop.macMenu.download, undefined);
    assert.equal(texts.desktopLogbooks.menu.saveCopy, undefined);
    assert.equal(texts.desktopLogbooks.selector, undefined);
    assert.equal(texts.desktopLogbooks.copy, undefined);
  }
});

test('Windows and Linux: the logbook commands are in the menu bar (task 2026-12-14-597), « Exporter… » once, no logbook selector', () => {
  const desktop = source('app/src/pages/DesktopLogbook.svelte');
  assert.doesNotMatch(desktop, /DesktopLogbookSelector|saveCopy|label: 'desktop\.export\.logbook'/);
  const bar = source('app/src/lib/menu-bar.js');
  assert.equal((bar.match(/item\('export', m\('export'\), 'Ctrl\+Shift\+E'/g) ?? []).length, 1);
  assert.doesNotMatch(source('desktop/preload.cjs') + source('desktop/windows.cjs') + source('desktop/bridge.cjs'), /saveCopy/);
});
