// Opening a .benthic file from the system (task 2026-12-11-572): the pure part of the dialog (app/src/lib/benthic-open.js),
// its texts in the four languages, and its wiring (App.svelte, open-link.js, the desktop, the Android manifest).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  addRows,
  diveSummary,
  errorKind,
  hasBenthicData,
  importOptions,
  listedMedia,
  openSteps,
  replaceConfirmText,
  replaceState,
} from '../../app/src/lib/benthic-open.js';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const t = (key, params) => (params ? `${key}${JSON.stringify(params)}` : key);

test('« Remplacer » is greyed for the Benthic+ logbook and a Subsurface cloud or git logbook, each with its line', () => {
  assert.deepEqual(replaceState('ok'), { allowed: true, lockKey: '' });
  assert.deepEqual(replaceState('server'), { allowed: false, lockKey: 'openBenthic.replaceLockedServer' });
  assert.deepEqual(replaceState('account'), { allowed: false, lockKey: 'openBenthic.replaceLockedAccount' });
});

test('each choice gives the engine its mode; without Benthic+ only the dives and the sites, no photo', () => {
  assert.deepEqual(importOptions('add', true), { mode: 'add', logbookOnly: false, withMedia: true });
  assert.deepEqual(importOptions('replace', true), { mode: 'replace', logbookOnly: false, withMedia: true });
  assert.deepEqual(importOptions('add', false), { mode: 'add', logbookOnly: true, withMedia: false });
  assert.deepEqual(importOptions('replace', false), { mode: 'replace', logbookOnly: true, withMedia: false });
});

test('« Ce qui est ajouté »: every part with Benthic+, the dives and the sites only without', () => {
  const counts = { dives: 12, sites: 4, gear: 3, kits: 1, maintenance: 0, certifications: 2, documents: 0, media: 5, mediaBytes: 3_000_000, profile: 1 };
  assert.deepEqual(
    addRows(counts, true, t).map((r) => r.key),
    ['dives', 'equipment', 'profile', 'media'],
  );
  assert.deepEqual(
    addRows(counts, false, t).map((r) => r.key),
    ['dives'],
  );
  assert.deepEqual(addRows({ ...counts, dives: 0 }, false, t), []);
});

test('the replace confirmation: four texts, by Benthic+ and by device, with the logbook name and the dive count', () => {
  assert.equal(replaceConfirmText({ logbook: 'Mon carnet', dives: 7, plus: true, desktop: false }, t), 'openBenthic.replaceConfirm{"logbook":"Mon carnet","n":7}');
  assert.match(replaceConfirmText({ logbook: 'A', dives: 1, plus: true, desktop: true }, t), /^openBenthic\.replaceConfirmDesktop/);
  assert.match(replaceConfirmText({ logbook: 'A', dives: 1, plus: false, desktop: false }, t), /^openBenthic\.replaceConfirmFree\{/);
  assert.match(replaceConfirmText({ logbook: 'A', dives: 1, plus: false, desktop: true }, t), /^openBenthic\.replaceConfirmFreeDesktop/);
});

test('an error is damaged unless the engine says the file is newer or not a Benthic file', () => {
  assert.equal(errorKind(new Error('x')), 'damaged');
  assert.equal(errorKind({ code: 'INCOMPLETE' }), 'damaged');
  assert.equal(errorKind({ code: 'TOO_NEW' }), 'tooNew');
  assert.equal(errorKind({ code: 'NOT_BENTHIC' }), 'notBenthic');
  assert.equal(errorKind(undefined), 'damaged');
});

test('a shared dive’s card is read from its XML', () => {
  const xml = `<divelog><divesites><site uuid='  1a2b' name='Lake Coleridge'><geo cat='2' origin='0' value='Nouvelle-Zélande' /></site></divesites>
  <dives><dive number='5' divesiteid='1a2b' date='2014-04-02' time='10:00' duration='78:00 min'><divecomputer><depth max='39.0 m' mean='20 m' /></divecomputer></dive></dives></divelog>`;
  assert.deepEqual(diveSummary(xml), { number: 5, site: 'Lake Coleridge, Nouvelle-Zélande', date: '2014-04-02T10:00:00', maxDepthMm: 39000, durationS: 4680 });
  assert.deepEqual(diveSummary('<divelog/>'), { number: null, site: '', date: '', maxDepthMm: null, durationS: null });
});

test('photos listed, steps of the progress, Benthic data', () => {
  assert.equal(listedMedia([{ items: [1, 2] }, { media: [3] }, null]), 3);
  assert.deepEqual(openSteps('verify', { dives: true, data: true, media: true }), [
    { key: 'verify', state: 'current' },
    { key: 'logbook', state: 'waiting' },
    { key: 'data', state: 'waiting' },
    { key: 'media', state: 'waiting' },
  ]);
  assert.deepEqual(
    openSteps('data', { dives: true, data: true, media: false }).map((s) => s.state),
    ['done', 'done', 'current'],
  );
  assert.deepEqual(
    openSteps('write', { dives: true, data: false, media: false }).map((s) => s.state),
    ['done', 'current'],
  );
  assert.equal(hasBenthicData({ dives: 3, sites: 1 }), false);
  assert.equal(hasBenthicData({ dives: 3, certifications: 1 }), true);
});

test('the dialog’s texts exist in French, English, German and Spanish, with the same keys', () => {
  const keys = (lang) => Object.keys(JSON.parse(read(`app/src/i18n/${lang}.json`)).openBenthic).sort();
  const fr = keys('fr');
  for (const key of ['title', 'question', 'add', 'replace', 'replaceLockedServer', 'replaceLockedAccount', 'freeNote', 'exportFirst', 'replaceConfirm', 'progressNote', 'errorTitle', 'errorDamaged', 'otherFile', 'diveTitle']) assert.ok(fr.includes(key), key);
  for (const lang of ['en', 'de', 'es']) assert.deepEqual(keys(lang), fr, lang);
});

test('the wiring: the dialog is mounted once, open-link.js hands it the shared files, Android takes a shared .benthic', () => {
  assert.match(read('app/src/App.svelte'), /<BenthicOpenDialog \/>/);
  const link = read('app/src/lib/open-link.js');
  assert.match(link, /replaceBenthic:[\s\S]*?showBenthicFile\(/);
  assert.match(link, /confirmDive:[\s\S]*?showBenthicFile\(/);
  assert.match(link, /showBenthicProblem\(/);
  assert.match(read('app/android/app/src/main/AndroidManifest.xml'), /application\/vnd\.benthic\+zip/);
});

test('desktop: the system’s .benthic files reach the dialog (double click, « Open with », the import chooser; a drop does nothing), a staged copy parked as it is', async () => {
  const { createRequire } = await import('node:module');
  const { isBenthicFile } = createRequire(import.meta.url)('../../desktop/logbooks.cjs');
  assert.equal(isBenthicFile('C:\\Users\\x\\Carnet complet 2026-11-20.benthic'), true);
  assert.equal(isBenthicFile('/home/x/CARNET.BENTHIC'), true);
  assert.equal(isBenthicFile('/home/x/carnet.ssrf'), false);
  const main = read('desktop/main.cjs');
  // One logbook since 12 December 2026: only a .benthic file is taken from the system (to import), never a .ssrf.
  assert.match(main, /isOpenableFile = \(file\) => isBenthicFile\(file\);/);
  assert.doesNotMatch(main, /isLogbookFile/);
  assert.match(main, /second-instance[\s\S]*?isOpenableFile\(arg\)/);
  assert.match(main, /process\.argv\.slice\(1\)\) if \(isOpenableFile\(arg\)\)/);
  assert.match(main, /'benthic', 'import'\)[\s\S]*?`import-\$\{Date\.now\(\)\}-/, 'copied where the plugin reads import files');
  assert.match(main, /webContents\.send\('bc:open-benthic'/);
  assert.match(read('desktop/preload.cjs'), /onOpenBenthic\(callback\)[\s\S]*?openBenthicQueue\.splice\(0\)/);
  assert.match(read('app/src/App.svelte'), /onOpenBenthic\?\.\(openBenthicInWindow\)/);
  const page = read('app/src/pages/DesktopLogbook.svelte');
  assert.match(page, /if \(await isBenthicFile\(file\)\) return openBenthicFromFile\(file\);/);
  // One logbook since 12 December 2026 (task 589): a file dropped on the window is only kept from the window, never imported.
  assert.match(page, /window\.addEventListener\('drop', ignore\)/);
  assert.doesNotMatch(page, /dataTransfer\.files/);
  const { pendingFromSource } = await import('../../app/src/lib/desktop-first-launch.js');
  const parked = await pendingFromSource(
    { kind: 'benthic', file: { name: 'a.benthic' }, stagedPath: '/tmp/benthic/import/import-1-a.benthic' },
    async () => assert.fail('already staged'),
  );
  assert.deepEqual(parked, { files: [{ path: '/tmp/benthic/import/import-1-a.benthic', name: 'a.benthic' }], benthic: true });
});
