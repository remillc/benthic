// « Importer un carnet… »: on iOS every format the import reads, so that a .uddf is not greyed out (10 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logbookAccept, importAccept, sendAccept } from '../../app/src/lib/import-formats.js';

test('the logbook import accepts every import format on iOS, anything on Android', () => {
  assert.equal(logbookAccept('ios'), importAccept('ios'));
  assert.match(logbookAccept('ios'), /\.uddf/);
  assert.match(logbookAccept('ios'), /\.benthic/);
  assert.equal(logbookAccept('android'), undefined);
});

test('every platform: « Importer un carnet… » takes what the other imports take; the desktop send takes all but .benthic', () => {
  for (const p of ['ios', 'android', 'web']) assert.equal(logbookAccept(p), importAccept(p));
  assert.match(sendAccept(), /\.uddf/);
  assert.match(sendAccept(), /\.ssrf/);
  assert.doesNotMatch(sendAccept(), /\.benthic/);
});
