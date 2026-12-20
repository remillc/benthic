// The format of an imported dive file named from its content (app/src/lib/file-sniff.js): a .xml is not always Subsurface's,
// a .db is one of several databases. Every sample of Subsurface (third_party/subsurface/dives) whose extension is shared,
// and the real MacDive export (tests/data/real-logs), named as the core will read it.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { databaseFormat, identifyImport, sniffFileFormat, uddfFormat, xmlFormat } from '../../app/src/lib/file-sniff.js';
import { fileCardDetail, fileKind, fileStepViews } from '../../app/src/lib/file-import-steps.js';
import { createImportProgress } from '../../app/src/lib/import-progress.js';

const dives = new URL('../../third_party/subsurface/dives/', import.meta.url);
const realLogs = new URL('../data/real-logs/', import.meta.url);

/** A reader over bytes in memory, as a File's or a staged file's. @param {Uint8Array} bytes */
const reader = (bytes) => async (offset, length) => bytes.slice(offset, offset + length);
/** @param {URL} url */
const sniff = (url) => sniffFileFormat(url.pathname.split('/').pop(), reader(new Uint8Array(readFileSync(url))));

/** Subsurface's samples that are not Subsurface XML, by name; every other .xml is Subsurface's own. */
const NOT_SUBSURFACE = {
  'Dive_2013-02-02-1614.xml': 'Suunto Dive Manager 4',
};

test('every .xml sample of Subsurface is named as the core reads it', async () => {
  const names = readdirSync(dives).filter((f) => /\.xml$/i.test(f));
  assert.ok(names.length > 80, 'the samples are there');
  for (const name of names) assert.equal(await sniff(new URL(name, dives)), NOT_SUBSURFACE[name] ?? 'Subsurface', name);
});

test('the real MacDive export is MacDive, not Subsurface', async () => {
  assert.equal(await sniff(new URL('macdive-imperial-gear.xml', realLogs)), 'MacDive');
});

test('the .uddf samples: the APD Inspiration\'s by its generator, the others plain UDDF', async () => {
  const names = readdirSync(dives).filter((f) => /\.uddf$/i.test(f));
  assert.ok(names.length >= 8);
  for (const name of names) assert.equal(await sniff(new URL(name, dives)), name === 'test-apd-inspiration.uddf' ? 'UDDF APD Inspiration' : 'UDDF', name);
});

test('the .db samples are named by their tables, in the core\'s order', async () => {
  const expected = {
    'TestDiveDM4.db': 'Suunto Dive Manager 4',
    'TestDiveDM5.db': 'Suunto Dive Manager 5',
    'TestDiveSeacSync.db': 'Seac Sync',
    'TestDiveShearwaterCloud.db': 'Shearwater Cloud',
    'TestDiveShearwaterCloudGpsError.db': 'Shearwater Cloud',
    // None of the core's tests takes this one (it has none of their tables): no name rather than a guess.
    'TestDiveShearwaterCloudAI.db': '',
  };
  const names = readdirSync(dives).filter((f) => /\.db$/i.test(f));
  assert.deepEqual(names.sort(), Object.keys(expected).sort());
  for (const name of names) assert.equal(await sniff(new URL(name, dives)), expected[name], name);
  // Diving Log's database (.sql) is read the same way; its extension names it already.
  assert.equal(await databaseFormat(reader(new Uint8Array(readFileSync(new URL('TestDivingLog4.1.1.sql', dives))))), 'Diving Log');
  assert.equal(await databaseFormat(reader(new TextEncoder().encode('not a database'))), '');
});

test('the other extensions keep their name, and an unreadable file is named from its extension', async () => {
  assert.equal(await sniff(new URL('suunto_ocean_air.json', dives)), 'Suunto, appli');
  assert.equal(await sniff(new URL('SampleDivesV2.ssrf', dives)), 'Subsurface');
  assert.equal(await sniff(new URL('test41.csv', dives)), 'CSV');
  const broken = async () => {
    throw new Error('EIO');
  };
  assert.equal(await sniffFileFormat('a.xml', broken), 'Subsurface');
  assert.equal(await sniffFileFormat('a.db', broken), '');
});

test('the XML roots of the core\'s stylesheets (core/parse-xml.cpp, xslt_files[])', () => {
  const xml = (body) => `<?xml version="1.0"?>\n<!-- <dives> in a comment -->\n${body}`;
  assert.equal(xmlFormat(xml('<SUUNTO><MSG>')), 'Suunto Dive Manager');
  assert.equal(xmlFormat(xml('<Dive xmlns="http://schemas.datacontract.org/2004/07/Suunto.Diving.Dal">')), 'Suunto Dive Manager 4');
  assert.equal(xmlFormat(xml('<dive version="2"><diveLog>')), 'Shearwater');
  assert.equal(xmlFormat(xml('<Dive><x/>')), '');
  assert.equal(xmlFormat(xml('<JDiveLog><JDive>')), 'JDiveLog');
  assert.equal(xmlFormat(xml('<!DOCTYPE dives SYSTEM "http://www.mac-dive.com/macdive_logbook.dtd">\n<dives>\n<units>Metric</units>')), 'MacDive');
  assert.equal(xmlFormat(xml('<dives><program name="subsurface" version="1"/>')), 'Subsurface');
  assert.equal(xmlFormat(xml('<DIVELOGSDATA><DIVELOGSDIVE>')), 'divelogs.de');
  assert.equal(xmlFormat(xml('<profile udcf="1">')), 'UDCF');
  assert.equal(xmlFormat(xml('<Divinglog version="4.0">')), 'Diving Log');
  assert.equal(xmlFormat(xml('<logbook><dive>')), 'DiveLog');
  assert.equal(xmlFormat(xml('<AV1><dive>')), 'AV1');
  assert.equal(xmlFormat(xml('<exportTrak><dive>')), 'Mares');
  assert.equal(xmlFormat(xml("<divelog program='subsurface' version='3'>")), 'Subsurface');
  assert.equal(xmlFormat(xml('<uddf xmlns="http://www.streit.cc/uddf/3.2/" version="3.2.0"><generator><name>X</name></generator>')), 'UDDF');
  assert.equal(xmlFormat('﻿<html><body>'), '');
  assert.equal(xmlFormat(''), '');
  assert.equal(uddfFormat('<uddf><generator><manufacturer id="ap_diving"/></generator>'), 'UDDF APD Inspiration');
});

test('the progress screen names the format read from the content, once', async () => {
  const fr = JSON.parse(readFileSync(new URL('../../app/src/i18n/fr.json', import.meta.url), 'utf8'));
  const t = (key, params = {}) => key.split('.').reduce((o, k) => o?.[k], fr).replace(/\{(\w+)\}/g, (_, k) => String(params[k]));
  const size = () => '170 Ko';
  const states = [];
  const progress = createImportProgress((s) => states.push(s));
  progress.begin(['copy', 'import', 'save'], 'example-MacDive.xml', { name: 'example-MacDive.xml', size: 174000, dives: 0 });
  // Before it is read, the extension names it.
  assert.equal(fileKind(progress.state.file), 'Subsurface');
  const bytes = new Uint8Array(readFileSync(new URL('macdive-imperial-gear.xml', realLogs)));
  await identifyImport(progress, 'example-MacDive.xml', reader(bytes));
  assert.equal(progress.state.file?.format, 'MacDive');
  assert.equal(fileCardDetail(progress.state.file, t, size), 'MacDive, 170 Ko');
  progress.phase('copy', 10);
  progress.phase('import');
  const read = fileStepViews(progress.state, t, String, size).find((v) => v.key === 'read');
  assert.equal(read?.detail, t('fileImport.readFormat', { format: 'MacDive' }));
  // Read once: the staged copy that follows is not read again.
  let calls = 0;
  await identifyImport(progress, 'example-MacDive.xml', async () => (calls++, new Uint8Array()));
  assert.equal(calls, 0);
  // A content that names nothing shows no format, rather than the extension's.
  progress.identify('');
  assert.equal(fileCardDetail(progress.state.file, t, size), '170 Ko');
  progress.end();
  // Without a file card, nothing is read.
  progress.begin(['import', 'save'], 'logbook.ssrf');
  await identifyImport(progress, 'logbook.ssrf', async () => (calls++, new Uint8Array()));
  assert.equal(calls, 0);
});
