// Task 2026-12-08-556: « Partager › Fichier » of a dive (app/src/lib/dive-file.js). The sheet offers « Fichier » first and its
// step « Choisir le format »; the .benthic file holds this dive and what it refers to, nothing personal, and is read back
// by the import with the same data; the CSV holds the summary and the profile in one file of two sections. The .ssrf and
// UDDF files are the core's: their round trip through the real core is tests/desktop/dive-file-share.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createFileStore, memoryBackend } from '../../app/src/lib/file-store.js';
import { createSecretBox, toBase64 } from '../../app/src/lib/secret-box.js';
import { createProfile } from '../../app/src/lib/profile.js';
import { buildExport } from '../../app/src/lib/full-export.js';
import { importBenthic, inspectBenthic } from '../../app/src/lib/benthic-import.js';
import { blobSource } from '../../app/src/lib/zip-read.js';
import { DIVE_FILE_FORMATS, diveCsv, diveDataPaths, diveExportDeps, diveFileName } from '../../app/src/lib/dive-file.js';
import { fakeStagedCore } from './fake-staged-core.mjs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const FIXED = new Date('2026-12-08T10:30:00Z');
const LANGS = ['fr', 'en', 'de', 'es'];

// --- The sheet ------------------------------------------------------------------------------------------------------

test('« Fichier » is the first option of the dive share sheet, before « Fiche PDF »', () => {
  const sheet = read('app/src/components/ShareSheet.svelte');
  const file = sheet.indexOf("t('share.file')");
  assert.ok(file > 0);
  assert.ok(file < sheet.indexOf("t('share.pdf')"));
  assert.ok(sheet.indexOf("t('share.pdf')") < sheet.indexOf('{summaryLabel}'));
  assert.ok(sheet.indexOf('{summaryLabel}') < sheet.indexOf("t('share.qr')"));
  assert.match(read('app/src/pages/DiveDetail.svelte'), /<ShareSheet onfile=\{\(format\) => share\(`file:\$\{format\}`\)\}/);
});

test('the step « Choisir le format » has a back arrow and the four formats, in order', () => {
  const sheet = read('app/src/components/ShareSheet.svelte');
  assert.match(sheet, /class="bc-share-sheet--back" aria-label=\{t\('share\.back'\)\}/);
  assert.match(sheet, /title=\{t\('share\.formatTitle'\)\}/);
  assert.deepEqual([...DIVE_FILE_FORMATS], ['benthic', 'uddf', 'ssrf', 'csv']);
});

test('the new texts exist in every language; only the .ssrf row names Subsurface', () => {
  for (const l of LANGS) {
    const share = JSON.parse(read(`app/src/i18n/${l}.json`)).share;
    for (const k of ['file', 'fileText', 'formatTitle', 'back']) assert.equal(typeof share[k], 'string', `${l} ${k}`);
    for (const f of DIVE_FILE_FORMATS) assert.equal(typeof share.formats[f], 'string', `${l} formats.${f}`);
    for (const k of ['date', 'time', 'site', 'maxDepth', 'duration', 'gases', 'waterTemperature', 'sampleTime', 'depth', 'temperature']) assert.equal(typeof share.csv[k], 'string', `${l} csv.${k}`);
    // The .ssrf row may name Subsurface, the program that reads it (docs/ui-writing.md, section 6, 8 December 2026); no other text.
    assert.match(share.formats.ssrf, /Subsurface/, l);
    const { ssrf: _ssrf, ...otherFormats } = share.formats;
    assert.doesNotMatch(JSON.stringify({ file: share.file, fileText: share.fileText, formatTitle: share.formatTitle, back: share.back, formats: otherFormats, csv: share.csv }), /subsurface/i, l);
  }
});

test('the file name: the prefix, the number, the day, the extension', () => {
  assert.equal(diveFileName({ number: 5, date: '2014-04-02T10:00:00' }, 'Benthic-plongee', 'uddf'), 'Benthic-plongee-5-2014-04-02.uddf');
  assert.equal(diveFileName({ number: 0, date: '2014-04-02T10:00:00' }, 'Benthic-plongee', 'csv'), 'Benthic-plongee-2014-04-02.csv');
});

// --- CSV ------------------------------------------------------------------------------------------------------------

const KEYS = {
  'units.meters': 'm',
  'units.feet': 'ft',
  'units.celsius': '°C',
  'units.fahrenheit': '°F',
  'share.csv.date': 'Date',
  'share.csv.time': 'Time',
  'share.csv.site': 'Site',
  'share.csv.maxDepth': 'Max depth ({unit})',
  'share.csv.duration': 'Duration (min)',
  'share.csv.gases': 'Gases',
  'share.csv.waterTemperature': 'Water temperature ({unit})',
  'share.csv.sampleTime': 'Time (s)',
  'share.csv.depth': 'Depth ({unit})',
  'share.csv.temperature': 'Temperature ({unit})',
};
const tr = (key, values = {}) => (KEYS[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');

const dive = {
  id: 7,
  number: 5,
  date: '2014-04-02T10:00:00',
  site: 'Lake Coleridge, "north" shore',
  maxDepthMm: 39012,
  durationSeconds: 4680,
  waterTempMk: 283150,
  cylinders: [
    { used: true, o2Permille: 0, hePermille: 0 },
    { used: true, o2Permille: 500, hePermille: 0 },
    { used: false, o2Permille: 1000, hePermille: 0 },
  ],
  samples: { timeSeconds: [0, 60, 120], depthMm: [0, 10500, 39012], temperatureMk: [0, 284150, 283150] },
};

/** RFC 4180 rows of one section. */
function parse(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\r') continue;
    else if (c === '\n') row.push(cell), rows.push(row), (row = []), (cell = '');
    else cell += c;
  }
  return rows;
}

test('CSV: one file, a summary section and a profile section separated by an empty line, in metric', () => {
  const text = diveCsv(dive, { length: 'm', temperature: 'C' }, tr);
  assert.ok(text.startsWith('﻿'));
  assert.match(text, /\r\n$/);
  const rows = parse(text.slice(1));
  assert.deepEqual(rows[0], ['Date', 'Time', 'Site', 'Max depth (m)', 'Duration (min)', 'Gases', 'Water temperature (°C)']);
  assert.equal(rows[1][0], '2014-04-02');
  assert.equal(rows[1][1], '10:00');
  assert.equal(rows[1][2], 'Lake Coleridge, "north" shore');
  assert.equal(rows[1][3], '39.01');
  assert.equal(rows[1][4], '78');
  assert.equal(rows[1][5].split(', ').length, 2, 'the two gases breathed, not the unused one');
  assert.equal(rows[1][6], '10');
  assert.deepEqual(rows[2], ['']);
  assert.deepEqual(rows[3], ['Time (s)', 'Depth (m)', 'Temperature (°C)']);
  assert.deepEqual(rows.slice(4), [
    ['0', '0', ''],
    ['60', '10.5', '11'],
    ['120', '39.01', '10'],
  ]);
});

test('CSV: feet and Fahrenheit in the diver’s units; read back, the profile is the dive’s within rounding', () => {
  const rows = parse(diveCsv(dive, { length: 'ft', temperature: 'F' }, tr).slice(1));
  assert.equal(rows[0][3], 'Max depth (ft)');
  assert.equal(rows[1][3], '128');
  assert.equal(rows[1][6], '50');
  const back = rows.slice(4).map(([s, d]) => [Number(s), Math.round(Number(d) * 304.8)]);
  back.forEach(([s, mm], i) => {
    assert.equal(s, dive.samples.timeSeconds[i]);
    assert.ok(Math.abs(mm - dive.samples.depthMm[i]) <= 31, `${mm} vs ${dive.samples.depthMm[i]}`);
  });
});

test('CSV: a dive without temperatures leaves the cells empty', () => {
  const rows = parse(diveCsv({ ...dive, waterTempMk: 0, samples: { ...dive.samples, temperatureMk: null } }, { length: 'm', temperature: 'C' }, tr).slice(1));
  assert.equal(rows[1][6], '');
  assert.deepEqual(rows.slice(4).map((r) => r[2]), ['', '', '']);
});

// --- .benthic --------------------------------------------------------------------------------------------------------

const jpeg = (n, seed) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + seed) & 255);

function device() {
  const store = createFileStore(memoryBackend());
  let key = '';
  const box = createSecretBox({ read: async () => key, write: async (k) => void (key = k) });
  const profile = createProfile(store, box, { now: () => FIXED });
  return { store, box, profile };
}

function folderSink(dir) {
  return async (name) => {
    const file = path.join(dir, name);
    writeFileSync(file, '');
    return { write: async (b) => appendFileSync(file, b), close: async () => ({ name, path: file, size: statSync(file).size }), abort: async () => rmSync(file, { force: true }) };
  };
}

const ONE_DIVE = '<divelog program="subsurface" version="3"><settings/><divesites><site uuid="1" name="Lake Coleridge"/></divesites><dives><dive number="5" date="2014-04-02" time="10:00:00"/></dives></divelog>';

async function sourceDevice() {
  const d = device();
  const { store, profile } = d;
  await store.write('gear/g1.json', { format: 1, id: 'g1', name: 'Regulator', type: 'regulator', photoId: 'p1' });
  await store.write('gear/g2.json', { format: 1, id: 'g2', name: 'Drysuit', type: 'suit' });
  await store.write('gear/g3.json', { format: 1, id: 'g3', name: 'Undersuit', type: 'undersuit' });
  await store.write('gear/g4.json', { format: 1, id: 'g4', name: 'Hood', type: 'hood' });
  await store.write('gear/g9.json', { format: 1, id: 'g9', name: 'Not on this dive', type: 'mask', photoId: 'p9' });
  await store.write('kits/k1.json', { format: 1, id: 'k1', name: 'Cold', gearIds: ['g2', 'g4'] });
  await store.write('kits/k9.json', { format: 1, id: 'k9', name: 'Warm', gearIds: ['g9'] });
  await store.write('maintenance/m1.json', { format: 1, id: 'm1', gearId: 'g1', history: [] });
  await store.write('dive-equipment/e1.json', { format: 1, id: 'e1', diveKey: { benthicId: 'abcdefghjk' }, suitGearId: 'g2', undersuitGearIds: ['g3'], undersuitGearId: 'g3', gearIds: ['g1'], adhoc: [], kitId: 'k1' });
  await store.write('dive-equipment/e9.json', { format: 1, id: 'e9', diveKey: { benthicId: 'zzzzzzzzzz' }, suitGearId: '', gearIds: ['g9'], adhoc: [], kitId: 'k9' });
  await store.write('gear-photos/p1.json', { format: 1, id: 'p1', createdAt: 'x', dataUrl: `data:image/jpeg;base64,${toBase64(jpeg(300, 1))}` });
  await store.write('gear-photos/p9.json', { format: 1, id: 'p9', createdAt: 'x', dataUrl: `data:image/jpeg;base64,${toBase64(jpeg(300, 2))}` });
  await store.write('trips/t1.json', { format: 1, id: 't1', name: 'NZ' });
  await profile.saveInfo({ fullName: 'Sam Diver', dateOfBirth: '1980-05-17', emergency: { name: 'Alex', relation: 'Sister', phone: { country: 'CA', number: '5145551234' } }, bloodGroup: 'O+' });
  await profile.saveCertification({ agency: 'padi', level: 'Advanced', number: 'A1', issuedOn: '2019-06-01', photos: { front: jpeg(900, 3) } });
  return d;
}

const theDive = { id: 7, date: '2014-04-02T10:00:00', benthicId: 'abcdefghjk', site: 'Lake Coleridge' };

test('.benthic: what the dive refers to is its record, the pieces it used, its kit and the kit’s pieces, their photos', async () => {
  const src = await sourceDevice();
  assert.deepEqual(await diveDataPaths(src.store, theDive), ['dive-equipment/e1.json', 'gear-photos/p1.json', 'gear/g1.json', 'gear/g2.json', 'gear/g3.json', 'gear/g4.json', 'kits/k1.json']);
  assert.deepEqual(await diveDataPaths(src.store, { ...theDive, benthicId: 'nnnnnnnnnn' }), []);
});

test('.benthic: the file holds the one dive and what it used, nothing personal, and re-imports with the same data', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-dive-file-'));
  try {
    const src = await sourceDevice();
    const logbook = new TextEncoder().encode(ONE_DIVE);
    const deps = await diveExportDeps({ store: src.store, appVersion: '0.3.0', now: () => FIXED, openFile: folderSink(dir) }, theDive, async () => ({
      size: logbook.length,
      chunks: async function* () {
        yield logbook;
      },
      dispose: async () => {},
    }));
    const { file, manifest } = await buildExport({ fileName: 'Benthic-plongee-5-2014-04-02.benthic', scope: 'dive' }, deps);
    assert.equal(file.name, 'Benthic-plongee-5-2014-04-02.benthic');
    assert.equal(manifest.scope, 'dive');
    assert.equal(manifest.dives, 1);
    assert.equal(manifest.counts.sites, 1);
    assert.equal(manifest.containsSensitive, false);
    const paths = manifest.files.map((f) => f.path);
    assert.deepEqual(paths.filter((p) => p.startsWith('benthic/')).sort(), [
      'benthic/dive-equipment/e1.json',
      'benthic/gear-photos/p1.jpg',
      'benthic/gear/g1.json',
      'benthic/gear/g2.json',
      'benthic/gear/g3.json',
      'benthic/gear/g4.json',
      'benthic/kits/k1.json',
    ]);
    assert.ok(paths.includes('logbook/logbook.ssrf'));
    assert.ok(!paths.some((p) => /profile|certifications|settings|trips|maintenance/.test(p)), paths.join(' '));

    // Read back on a fresh device: the dive's logbook and the same records.
    const bytes = readFileSync(file.path);
    const inspection = await inspectBenthic(blobSource(new Blob([bytes])));
    assert.equal(inspection.counts.dives, 1);
    assert.equal(inspection.counts.gear, 4);
    assert.equal(inspection.counts.profile, false);
    assert.equal(inspection.counts.certifications, 0);
    const fresh = device();
    const staging = fakeStagedCore();
    const core = { ...staging.core, importCount: async ({ path: p }) => ({ dives: (staging.text(p).match(/<dive /g) ?? []).length }) };
    let applied = '';
    const result = await importBenthic(inspection, { core, store: fresh.store, box: fresh.box, now: () => FIXED, applyLogbook: async (l) => void (applied = staging.text(l.path)) });
    assert.equal(result.dives, 1);
    assert.equal(applied, ONE_DIVE);
    for (const p of ['dive-equipment/e1.json', 'gear/g1.json', 'gear/g2.json', 'gear/g3.json', 'gear/g4.json', 'kits/k1.json']) {
      const before = await src.store.read(p);
      const after = await fresh.store.read(p);
      for (const [k, v] of Object.entries(before)) if (k !== 'updatedAt') assert.deepEqual(after[k], v, `${p} ${k}`);
    }
    assert.equal(await fresh.store.read('gear/g9.json'), null);
    assert.equal(await fresh.store.read('kits/k9.json'), null);
    assert.equal((await fresh.profile.readInfo()).fullName, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
