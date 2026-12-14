// The desktop app's logbook (one logbook, one window, decided on 12 December 2026): the pure logic of « Renommer le carnet »
// and the keyboard. The start-up choice, the « Cet ordinateur » line and « ouvert maintenant » left with « Carnets récents »
// (task 2026-12-12-589): the app always opens its logbook.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  displayName,
  validLogbookName,
  creationErrorKey,
  logbookShortcut,
} from '../../app/src/lib/desktop-logbooks.js';

const texts = { 'desktopLogbooks.mainName': 'Mon carnet' };
const t = (key, params = {}) => (texts[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => params[k]);

test('the module keeps no start-up choice and no source line', async () => {
  const lib = await import('../../app/src/lib/desktop-logbooks.js');
  for (const name of ['STARTUP_MODES', 'sourceKind', 'sourceText', 'whenText']) assert.equal(lib[name], undefined, name);
});

test('the name shown: the diver\'s, else « Mon carnet »', () => {
  assert.equal(displayName({ name: 'Club' }, t), 'Club');
  assert.equal(displayName({ name: '' }, t), 'Mon carnet');
});

test('the name of a logbook', () => {
  assert.ok(validLogbookName('Mon carnet'));
  assert.ok(!validLogbookName('   '));
  assert.ok(!validLogbookName('x'.repeat(101)));
});

test('the error of a failed creation maps to a text key', () => {
  assert.equal(creationErrorKey({ code: 'DENIED' }), 'desktopLogbooks.new.errors.DENIED');
  assert.equal(creationErrorKey({ message: 'NETWORK: no answer' }), 'desktopLogbooks.new.errors.NETWORK');
  assert.equal(creationErrorKey({ message: 'EXISTS' }), 'desktopLogbooks.new.errors.other', 'no file is created any more, so nothing can exist');
  assert.equal(creationErrorKey({ message: 'surprise' }), 'desktopLogbooks.new.errors.other');
});

test('keyboard shortcuts of Windows and Linux: new and close, nothing opens a logbook', () => {
  const key = (k, o = {}) => ({ key: k, ctrlKey: true, shiftKey: false, altKey: false, metaKey: false, ...o });
  assert.equal(logbookShortcut(key('N', { shiftKey: true })), 'newLogbook');
  assert.equal(logbookShortcut(key('n')), '');
  assert.equal(logbookShortcut(key('o')), '', '« Ouvrir un carnet… » was removed on 12 December 2026');
  assert.equal(logbookShortcut(key('S', { shiftKey: true })), '', 'Save a copy is gone: saving is automatic');
  assert.equal(logbookShortcut(key('w')), 'closeLogbook');
  assert.equal(logbookShortcut(key('w', { ctrlKey: false })), '');
});

test('« Nouveau carnet… »: « Exporter d’abord… » opens the export dialog, then comes back with the name typed; « Remplacer » empties in place', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');
  const store = read('lib/desktop-logbooks.svelte.js');
  assert.match(store, /export async function exportBeforeNew\(name\) \{\s*if \(!layout\.desktop\) return exportOpenLogbook\(\);\s*logbooks\.newName = name;\s*logbooks\.newAfterExport = true;\s*logbooks\.newDialog = false;\s*requestExport\(\);/);
  assert.match(store, /export function exportClosed\(\) \{\s*if \(!logbooks\.newAfterExport\) return;\s*logbooks\.newAfterExport = false;\s*logbooks\.newDialog = true;/);
  assert.match(store, /await replaceOpenLogbook\(null\);/);
  assert.match(read('pages/DesktopLogbook.svelte'), /onclose=\{\(\) => \(\(exporting = false\), \(exportWhole = false\), \(exportFormat = ''\), exportClosed\(\)\)\}/);
  const app = read('App.svelte');
  assert.match(app, /initialName=\{logbooks\.newName \|\| t\('desktopLogbooks\.new\.defaultName'/);
  assert.match(app, /onexport=\{exportBeforeNew\} onreplace=\{replaceWithEmpty\} onclose=\{newDialogClosed\}/);
  const dialog = read('components/DesktopNewLogbook.svelte');
  assert.match(dialog, /await onexport\(name\.trim\(\)\)/);
  assert.match(dialog, /\{#if dives > 0\}<button[^>]*onclick=\{exportFirst\}>\{t\('desktopLogbooks\.new\.exportFirst'\)\}/);
});
