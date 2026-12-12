// The desktop app's logbook (one logbook, one window, decided on 12 December 2026): the pure logic of the start screen's
// row, « Renommer le carnet » and the keyboard.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  STARTUP_MODES,
  sourceKind,
  sourceText,
  whenText,
  displayName,
  validLogbookName,
  creationErrorKey,
  logbookShortcut,
} from '../../app/src/lib/desktop-logbooks.js';

const texts = {
  'desktopLogbooks.source.device': 'Cet ordinateur',
  'desktopLogbooks.mainName': 'Mon carnet',
  'desktopLogbooks.when.openNow': 'ouvert maintenant',
  'desktopLogbooks.when.closedNow': 'à l\'instant',
  'desktopLogbooks.when.closedMinutes': 'fermé il y a {n} min',
  'desktopLogbooks.when.closedHours': 'fermé il y a {n} h',
  'desktopLogbooks.when.openedOn': 'ouvert le {date}',
};
const t = (key, params = {}) => (texts[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => params[k]);
const MAIN = { id: 'main', kind: 'main', name: '', location: '' };

test('the start-up choices', () => {
  assert.deepEqual([...STARTUP_MODES], ['last', 'ask']);
});

test('the logbook is kept on this computer: its icon and its second line say so', () => {
  assert.equal(sourceKind(MAIN), 'device');
  assert.equal(sourceText(MAIN, t), 'Cet ordinateur');
});

test('when the logbook was open', () => {
  const now = 10_000_000_000;
  const e = (openedAt, open = false) => ({ ...MAIN, openedAt, open });
  const date = () => '2 nov.';
  assert.equal(whenText(e(now - 5, true), now, t, date), 'ouvert maintenant');
  assert.equal(whenText(e(now - 5_000), now, t, date), 'à l\'instant');
  assert.equal(whenText(e(now - 120_000), now, t, date), 'fermé il y a 2 min');
  assert.equal(whenText(e(now - 3 * 3_600_000), now, t, date), 'fermé il y a 3 h');
  assert.equal(whenText(e(now - 3 * 86_400_000), now, t, date), 'ouvert le 2 nov.');
  assert.equal(whenText(e(undefined), now, t, date), '');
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
