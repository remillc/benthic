// « Télécharger mes plongées » on the desktop (task 2026-11-16-243): the empty logbook's main action uses the short
// label. Task 2026-11-22-323: the macOS File menu no longer has the item (downloading from the dive computer is in
// the « + » menu of the logbook, as on the other platforms), nor « Enregistrer une copie… » (saving is automatic;
// a copy is made with the export, in the .benthic format).
import assert from 'node:assert/strict';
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
  assert.match(menu, /item\(l\.newLogbook, 'newLogbook', 'Shift\+Cmd\+N'\),\s*item\(l\.renameLogbook, 'renameLogbook'\),\s*\{ type: 'separator' \},\s*\{ label: l\.closeLogbook, accelerator: 'Cmd\+W'[^\n]*\},\s*\{ type: 'separator' \},\s*item\(m\.newDive, 'new', 'Cmd\+N'\),\s*item\(m\.import, 'import', 'Cmd\+I'\),\s*item\(m\.export, 'export', 'Shift\+Cmd\+E'\),\s*\{ type: 'separator' \},\s*item\(m\.print, 'print', 'Cmd\+P'\),/);
  assert.doesNotMatch(menu, /openLogbook|recentLogbooks|clearRecent/);
  for (const lang of ['fr', 'en']) {
    const texts = json(lang);
    assert.equal(texts.desktop.macMenu.download, undefined);
    assert.equal(texts.desktopLogbooks.menu.saveCopy, undefined);
    assert.equal(texts.desktopLogbooks.selector, undefined);
    assert.equal(texts.desktopLogbooks.copy, undefined);
  }
});

test('Windows and Linux: the logbook commands are in the « Mon carnet ▾ » menu (task 2026-12-12-589), « Exporter le carnet… » once, no save-a-copy', () => {
  const desktop = source('app/src/pages/DesktopLogbook.svelte');
  assert.match(desktop, /\{:else\}<DesktopLogbookSelector onimport=\{\(\) => choose\('import'\)\} onexport=\{\(\) => \(\(exportWhole = true\), \(exporting = true\)\)\} \/>/);
  assert.doesNotMatch(desktop, /saveCopy|label: 'desktop\.export\.logbook'/, 'the ⋮ menu no longer holds the logbook commands');
  const selector = source('app/src/components/DesktopLogbookSelector.svelte');
  assert.equal((selector.match(/t\('desktop\.export\.logbook'\)/g) ?? []).length, 1);
  assert.match(selector, /\{t\('desktop\.export\.logbook'\)\}<\/span><kbd>Ctrl\+Maj\+E<\/kbd>/, 'Exporter le carnet… (Ctrl+Maj+E)');
  assert.doesNotMatch(selector, /saveCopy|exportWhole/);
  assert.doesNotMatch(source('desktop/preload.cjs') + source('desktop/windows.cjs') + source('desktop/bridge.cjs'), /saveCopy/);
});
