// The progress screen of a dive file's import (task 2026-12-16-609): the steps drawn from the import's phases
// (app/src/lib/file-import-steps.js), the flow that carries the file (app/src/lib/import-progress.js), « Annuler » during the
// core's import (undone, nothing saved: app/src/lib/logbook.svelte.js), and where each platform draws it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CANCELLED, createImportProgress } from '../../app/src/lib/import-progress.js';
import { fileCardDetail, fileFormat, fileHasSites, fileImportSteps, fileStepViews } from '../../app/src/lib/file-import-steps.js';

const read = (path) => readFileSync(new URL(`../../app/src/${path}`, import.meta.url), 'utf8');
const fr = JSON.parse(read('i18n/fr.json'));
/** The French texts, as the app's t() gives them (plural by `n`). */
const t = (key, params = {}) => {
  let value = key.split('.').reduce((o, k) => o?.[k], fr);
  if (value && typeof value === 'object') value = params.n === 1 ? value.one : value.other;
  assert.equal(typeof value, 'string', key);
  return value.replace(/\{(\w+)\}/g, (_, k) => String(params[k]));
};
const size = (bytes) => `${(bytes / 1024 ** 2).toFixed(1).replace('.', ',')} Mo`;
const format = (n) => String(n);

test('the format on the card comes from the extension; a shared extension (.db) names none', () => {
  assert.equal(fileFormat('plongees.ssrf'), 'Subsurface');
  assert.equal(fileFormat('Export.UDDF'), 'UDDF');
  assert.equal(fileFormat('dives.dld'), 'divelogs.de');
  // MacDive's .xml is named from the content only: the extension still says Subsurface.
  assert.equal(fileFormat('Export.xml'), 'Subsurface');
  assert.equal(fileFormat('Shearwater.db'), '');
  assert.equal(fileFormat('notes'), '');
  assert.equal(fileCardDetail({ name: 'plongees.ssrf', size: 3.4 * 1024 ** 2, dives: 0 }, t, size), 'Subsurface, 3,4 Mo');
  assert.equal(fileCardDetail({ name: 'plongees.ssrf', size: 0, dives: 0 }, t, size), 'Subsurface');
  assert.equal(fileCardDetail({ name: 'a.db', size: 1024 ** 2, dives: 0 }, t, size), '1,0 Mo');
});

test('three steps follow the phases: the copy, the core’s import, the save', () => {
  assert.deepEqual(fileImportSteps('copy').map((s) => s.state), ['current', 'waiting', 'waiting']);
  assert.deepEqual(fileImportSteps('').map((s) => s.state), ['current', 'waiting', 'waiting']);
  assert.deepEqual(fileImportSteps('import').map((s) => s.state), ['done', 'current', 'waiting']);
  assert.deepEqual(fileImportSteps('save').map((s) => s.state), ['done', 'done', 'current']);
  assert.ok(fileHasSites('a.ssrf') && fileHasSites('b.uddf') && !fileHasSites('c.fit'));
});

test('the steps say what is known: the bytes copied, the format and the dives once read, the pieces of a big file', () => {
  const base = { active: true, visible: true, fraction: 0, cancellable: true, cancelling: false, segment: 1, subject: 'plongees.ssrf' };
  const file = { name: 'plongees.ssrf', size: 4 * 1024 ** 2, dives: 312 };
  const copy = fileStepViews({ ...base, file, phase: 'copy', done: 1024 ** 2, total: 4 * 1024 ** 2, indeterminate: false }, t, format, size);
  assert.equal(copy[0].title, 'Lecture du fichier');
  assert.equal(copy[0].line?.count, '1,0 Mo sur 4,0 Mo');
  assert.equal(copy[1].title, 'Plongées et sites');
  assert.equal(copy[2].title, 'Enregistrement du carnet');

  const whole = fileStepViews({ ...base, file, phase: 'import', done: 0, total: 0, indeterminate: true }, t, format, size);
  assert.equal(whole[0].detail, 'Format Subsurface reconnu, 312 plongées');
  assert.equal(whole[1].indeterminate, true);
  assert.equal(whole[1].detail, 'Lecture des plongées…');
  assert.equal(whole[1].line, null);

  const uddf = { name: 'export.uddf', size: 9 * 1024 ** 2, dives: 200 };
  const pieces = fileStepViews({ ...base, file: uddf, phase: 'import', done: 3, total: 6, indeterminate: false }, t, format, size);
  assert.equal(pieces[1].line?.count, '100 sur 200');
  assert.equal(pieces[1].fraction, 0.5);

  const unknown = fileStepViews({ ...base, file: { ...uddf, dives: 0 }, phase: 'import', done: 3, total: 6, indeterminate: false }, t, format, size);
  assert.equal(unknown[0].detail, 'Format UDDF reconnu');
  assert.equal(unknown[1].line?.count, '50 %');

  const fit = fileStepViews({ ...base, file: { name: 'dive.fit', size: 2000, dives: 0 }, phase: 'save', done: 0, total: 0, indeterminate: true }, t, format, size);
  assert.equal(fit[1].title, 'Plongées');
  assert.equal(fit[2].detail, 'Enregistrement…');
});

test('the flow carries the file; the core’s import can be cancelled only when its caller undoes it', () => {
  const states = [];
  const progress = createImportProgress((s) => states.push(s));
  progress.begin(['copy', 'import', 'save'], 'a.ssrf', { name: 'a.ssrf', size: 10, dives: 0 });
  assert.deepEqual(progress.state.file, { name: 'a.ssrf', size: 10, dives: 0 });
  progress.phase('import');
  assert.equal(progress.state.cancellable, false, 'by default the import cannot be stopped');
  progress.phase('import', 0, true);
  assert.equal(progress.state.cancellable, true);
  progress.cancel();
  assert.equal(progress.cancelled, true);
  assert.throws(() => progress.phase('save'), (e) => e.message === CANCELLED);
  progress.end();
  assert.equal(progress.state.file, null);

  // A flow already running is given the file by the import that joins it (a file shared with the app).
  progress.begin(['copy', 'check', 'import', 'save'], 'b.uddf');
  progress.describe({ name: 'b.uddf', size: 0, dives: 0 });
  assert.equal(progress.state.file?.name, 'b.uddf');
  progress.describe({ name: 'other', size: 0, dives: 0 });
  assert.equal(progress.state.file?.name, 'b.uddf');
  progress.end();
});

test('« Annuler » during the core’s import undoes its step and saves nothing; a dive file is never on the line', () => {
  const logbook = read('lib/logbook.svelte.js');
  const body = logbook.slice(logbook.indexOf('export function importData('), logbook.indexOf('export function importCsvFile('));
  assert.match(body, /importProgress\.phase\('import', 0, screen\)/);
  const cancelAt = body.indexOf('if (importProgress.cancelled) await dropCancelledImport()');
  assert.ok(cancelAt > 0 && cancelAt < body.indexOf('await persistChanges()'), 'undone before anything is saved');
  const drop = logbook.slice(logbook.indexOf('async function dropCancelledImport'), logbook.indexOf('export function importData('));
  assert.match(drop, /BenthicCore\.undo\(\{ redo: false \}\)/);
  assert.doesNotMatch(drop, /persistChanges|saveLocal/);
  assert.match(read('components/FileImportProgress.svelte'), /!importState\.file\}/);
});

test('each platform draws the screen as the .benthic import’s: the first launch’s step, the overlay, the iOS sheet', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /\{:else if step === 'importFile'\}\s*<FirstLaunchBenthic file \/>/);
  assert.match(steps, /go\('importing'\)/);
  assert.match(read('lib/first-launch-steps.js'), /'importNew:importing': 'importFile'/);
  const overlay = read('components/BenthicImportOverlay.svelte');
  assert.match(overlay, /!fileScreen\.inline && !ios && !benthicRun\.active/);
  const sheet = read('components/BenthicOpenDialog.svelte');
  assert.match(sheet, /const fileRun = \$derived\(ios && !!importState\.file/);
  assert.match(read('components/FirstLaunchBenthic.svelte'), /fileScreen\.inline\+\+/);
});
