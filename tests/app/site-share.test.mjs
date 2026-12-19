// SPDX-License-Identifier: GPL-2.0
// Tasks 2026-12-08-554 and 555: « Partager le site » offers « Fiche PDF », « Fichier » and « Code QR » (no « Lien »; order of task 631); the
// five files of « Choisir le format », the site in a QR code, and a UDDF file of sites read back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SITE_FORMATS, exportSite, readTransferSites, siteCsv, siteFile, siteGeoJson, siteKml, siteTransferXml, siteUddf } from '../../app/src/lib/site-files.js';
import { isUddfSitesOnly, readUddfSites } from '../../app/src/lib/site-uddf.js';
import { decodeTexts, encodeTransfer, parseChunk } from '../../app/src/lib/qr-transfer.js';
import { importSitesUddf, receiveSite, sameSite } from '../../app/src/lib/site-receive.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

/** A site as the core gives it (siteQuery). */
const detail = (over = {}) => ({
  uuid: 0x1a2b3c4d,
  name: 'Cap-de-Bon-Désir',
  hasLocation: true,
  latUdeg: 48250000,
  lonUdeg: -69570000,
  country: 'Canada',
  dives: 2,
  lastDate: '',
  maxDepthMm: 24100,
  description: 'Entrée « nord » & mur',
  notes: 'Courant fort, 2 nœuds',
  countryTaxonomy: { value: 'Canada', manual: false },
  region: { value: 'Québec', manual: false },
  city: { value: 'Les Bergeronnes', manual: false },
  diveList: [
    { id: 1, number: 4, date: '2026-07-01T10:00:00', durationSeconds: 2400, maxDepthMm: 18300 },
    { id: 2, number: 5, date: '2026-07-02T10:00:00', durationSeconds: 3000, maxDepthMm: 24100 },
  ],
  ...over,
});
const site = exportSite(/** @type {any} */ (detail()));
const nowhere = exportSite(/** @type {any} */ (detail({ hasLocation: false, latUdeg: 0, lonUdeg: 0, diveList: [] })));

test('the site as the files write it: depths from its dives, place from its taxonomy', () => {
  assert.equal(site.shallowestMm, 18300);
  assert.equal(site.deepestMm, 24100);
  assert.equal(site.region, 'Québec');
  assert.equal(site.city, 'Les Bergeronnes');
  assert.equal(nowhere.deepestMm, 0);
});

test('GPX: one waypoint with name, position and description', () => {
  const file = siteFile(site, 'gpx');
  assert.equal(file?.name, 'cap-de-bon-desir.gpx');
  assert.match(file?.text ?? '', /^<\?xml version="1.0" encoding="UTF-8"\?>\n<gpx version="1.1"/);
  assert.equal((file?.text.match(/<wpt /g) ?? []).length, 1);
  assert.match(file?.text ?? '', /<wpt lat="48\.250000" lon="-69\.570000">/);
  assert.match(file?.text ?? '', /<desc>Entrée « nord » &amp; mur\n\nCourant fort, 2 nœuds<\/desc>/);
});

test('KML: one placemark, longitude first', () => {
  const kml = siteKml(site) ?? '';
  assert.match(kml, /<kml xmlns="http:\/\/www\.opengis\.net\/kml\/2\.2">/);
  assert.equal((kml.match(/<Placemark>/g) ?? []).length, 1);
  assert.match(kml, /<coordinates>-69\.570000,48\.250000,0<\/coordinates>/);
  assert.match(kml, /<description>Entrée « nord » &amp; mur/);
  assert.equal(siteFile(site, 'kml')?.name, 'cap-de-bon-desir.kml');
});

test('GeoJSON: a valid FeatureCollection with one Point feature', () => {
  const json = JSON.parse(siteGeoJson(site) ?? '');
  assert.equal(json.type, 'FeatureCollection');
  assert.equal(json.features.length, 1);
  const [f] = json.features;
  assert.equal(f.type, 'Feature');
  assert.deepEqual(f.geometry, { type: 'Point', coordinates: [-69.57, 48.25] });
  assert.deepEqual(f.properties, { name: 'Cap-de-Bon-Désir', min_depth_m: 18.3, max_depth_m: 24.1, country: 'Canada', notes: 'Entrée « nord » & mur\n\nCourant fort, 2 nœuds' });
  assert.equal(siteFile(site, 'geojson')?.name, 'cap-de-bon-desir.geojson');
  assert.equal(JSON.parse(siteGeoJson(site, 'ft') ?? '').features[0].properties.max_depth_ft, 79.1);
});

test('CSV: UTF-8 with a byte order mark, a header row and one row, quoted where needed', () => {
  const csv = siteCsv(site);
  assert.ok(csv.startsWith('﻿'));
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines[0], 'name,latitude,longitude,min_depth_m,max_depth_m,country,notes');
  assert.equal(lines[1], 'Cap-de-Bon-Désir,48.250000,-69.570000,18.3,24.1,Canada,"Entrée « nord » & mur\n\nCourant fort, 2 nœuds"');
  assert.equal(lines.at(-1), '');
  assert.match(siteCsv(site, 'ft'), /min_depth_ft,max_depth_ft/);
  assert.equal(siteCsv(nowhere).slice(1).split('\r\n')[1].split(',').slice(0, 5).join(','), 'Cap-de-Bon-Désir,,,,');
  assert.equal(siteFile(site, 'csv')?.name, 'cap-de-bon-desir.csv');
});

test('UDDF: the site in <divesite> as Subsurface writes it, read back the same', () => {
  const uddf = siteUddf(site, new Date('2026-12-08T12:00:00Z'));
  assert.match(uddf, /<uddf version="3\.2\.0" xmlns="http:\/\/www\.streit\.cc\/uddf\/3\.2\/">/);
  assert.match(uddf, /<divebase id="allbase">/);
  assert.match(uddf, /<site id="site-1a2b3c4d">/);
  assert.match(uddf, /<latitude>48\.250000<\/latitude>\n {8}<longitude>-69\.570000<\/longitude>/);
  assert.match(uddf, /<maximumdepth>24\.1<\/maximumdepth>/);
  assert.ok(isUddfSitesOnly(uddf));
  const [back] = readUddfSites(uddf);
  assert.deepEqual(back, {
    uuid: 0x1a2b3c4d,
    name: 'Cap-de-Bon-Désir',
    hasLocation: true,
    latUdeg: 48250000,
    lonUdeg: -69570000,
    description: '',
    notes: 'Entrée « nord » & mur\n\nCourant fort, 2 nœuds',
    country: 'Canada',
    region: 'Québec',
    city: 'Les Bergeronnes',
  });
  assert.equal(siteFile(site, 'uddf')?.name, 'cap-de-bon-desir.uddf');
});

test('UDDF: a file with dives is not a file of sites; another program\'s site has no uuid', () => {
  assert.equal(isUddfSitesOnly('<uddf><divesite><site id="a"><name>X</name></site></divesite><profiledata><repetitiongroup><dive id="d1"/></repetitiongroup></profiledata></uddf>'), false);
  const [other] = readUddfSites('<u:uddf xmlns:u="x"><u:divesite><u:site id="s1"><u:name>Reef</u:name><u:geography><u:location>Reef</u:location></u:geography></u:site></u:divesite></u:uddf>');
  assert.equal(other.uuid, 0);
  assert.equal(other.name, 'Reef');
  assert.equal(other.hasLocation, false);
});

test('a site without coordinates: no GPX, KML or GeoJSON; UDDF and CSV stay', () => {
  for (const f of SITE_FORMATS) assert.equal(siteFile(nowhere, f.id) === null, f.map, f.id);
  assert.deepEqual(SITE_FORMATS.filter((f) => f.map).map((f) => f.id), ['gpx', 'kml', 'geojson']);
  assert.doesNotMatch(siteUddf(nowhere), /<latitude>|<sitedata>/);
  assert.equal(readUddfSites(siteUddf(nowhere))[0].hasLocation, false);
});

test('file names: the site\'s name cleaned, the format\'s extension; a nameless site is « site »', () => {
  const named = (name) => exportSite(/** @type {any} */ (detail({ name })));
  assert.equal(siteFile(named('Les Escoumins / Quai #2'), 'gpx')?.name, 'les-escoumins-quai-2.gpx');
  assert.equal(siteFile(named(''), 'csv')?.name, 'site.csv');
});

test('QR code: a site travels as kind "s" and comes back the same', async () => {
  const xml = siteTransferXml(site);
  const { chunks } = await encodeTransfer({ kind: 's', label: site.name, xml });
  const first = parseChunk(chunks[0]);
  assert.ok(first.ok && first.chunk.kind === 's');
  const back = await decodeTexts(chunks);
  assert.equal(back.kind, 's');
  const [received] = readTransferSites(back.xml);
  assert.equal(received.uuid, site.uuid);
  assert.equal(received.name, 'Cap-de-Bon-Désir');
  assert.equal(received.latUdeg, 48250000);
  assert.equal(received.lonUdeg, -69570000);
  assert.equal(received.description, 'Entrée « nord » & mur');
  assert.equal(received.notes, 'Courant fort, 2 nœuds');
  assert.equal(received.region, 'Québec');
  assert.deepEqual(readTransferSites('<divelog><dives/></divelog>'), []);
});

test('the native scanners accept the site kind', () => {
  assert.match(read('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/QrScanActivity.kt'), /kind != "d" && kind != "p" && kind != "s"/);
  assert.match(read('plugins/benthic-core/ios/Plugin/QrScanController.swift'), /\["d", "p", "s"\]\.contains\(parts\[1\]\)/);
  assert.match(read('app/src/lib/qr-receive.svelte.js'), /kindSite: t\('qr\.kindSite'\)/);
});

/** A logbook of sites for receiveSite: siteChange creates or edits. */
function fakeLogbook(initial) {
  const sites = initial.map((s) => ({ ...s }));
  let next = 100;
  return {
    sites,
    listSites: async () => sites.map((s) => ({ ...s })),
    siteChange: async (o) => {
      if (o.action === 'create') {
        const s = { uuid: next++, name: o.value, hasLocation: o.lat !== undefined, latUdeg: o.lat ?? 0, lonUdeg: o.lon ?? 0 };
        sites.push(s);
        return { site: s };
      }
      const s = sites.find((x) => x.uuid === o.uuid);
      if (o.field === 'name') s.name = o.value;
      else if (o.field === 'location') Object.assign(s, { hasLocation: true, latUdeg: o.lat, lonUdeg: o.lon });
      else s[o.field] = o.value;
      return {};
    },
  };
}

test('a received site is added, then found again instead of added twice', async () => {
  const book = fakeLogbook([{ uuid: 7, name: 'Other', hasLocation: false, latUdeg: 0, lonUdeg: 0 }]);
  const xml = siteTransferXml(site);
  const first = await receiveSite(xml, book);
  assert.equal(first?.status, 'added');
  assert.equal(first?.uuid, 100);
  assert.equal(book.sites.find((s) => s.uuid === 100)?.notes, 'Courant fort, 2 nœuds');
  const again = await receiveSite(xml, book);
  assert.deepEqual(again, { status: 'present', uuid: 100, name: 'Cap-de-Bon-Désir' });
  assert.equal(book.sites.length, 2);
});

test('a received site completes its placeholder (same uuid) and never overwrites the diver\'s own', async () => {
  const placeholder = fakeLogbook([{ uuid: site.uuid, name: 'Site 1a2b3c4d', hasLocation: false, latUdeg: 0, lonUdeg: 0 }]);
  assert.equal((await receiveSite(siteTransferXml(site), placeholder))?.status, 'completed');
  assert.equal(placeholder.sites[0].name, 'Cap-de-Bon-Désir');
  const own = fakeLogbook([{ uuid: site.uuid, name: 'Mon cap', hasLocation: false, latUdeg: 0, lonUdeg: 0 }]);
  assert.equal((await receiveSite(siteTransferXml(site), own))?.status, 'present');
  assert.equal(own.sites[0].name, 'Mon cap');
  assert.equal(sameSite({ ...readTransferSites(siteTransferXml(site))[0], uuid: 1 }, [{ uuid: 9, name: 'Cap-de-Bon-Désir', hasLocation: true, latUdeg: 48250000, lonUdeg: -69570000 }])?.uuid, 9);
});

test('« Importer un fichier » with a site\'s UDDF file adds the site; other files go to the core', async () => {
  const book = fakeLogbook([]);
  const file = (name, text) => ({ name, size: text.length, text: async () => text });
  const done = await importSitesUddf(file('cap.uddf', siteUddf(site)), book);
  assert.deepEqual(done, { added: 1, completed: 0, present: 0 });
  assert.equal(book.sites[0].name, 'Cap-de-Bon-Désir');
  assert.deepEqual(await importSitesUddf(file('cap.uddf', siteUddf(site)), book), { added: 0, completed: 0, present: 1 });
  assert.equal(await importSitesUddf(file('dives.uddf', '<uddf><divesite><site id="a"/></divesite><dive id="1"/></uddf>'), book), null);
  assert.equal(await importSitesUddf(file('cap.ssrf', siteUddf(site)), book), null);
});

test('the shared file flow reads a UDDF file of sites as a sites file', () => {
  const src = read('app/src/lib/shared-file.js');
  assert.match(src, /if \(\/\\\.uddf\$\/i\.test\(name\) && current\.size <= MAX_SITES_FILE\)/);
  assert.match(src, /if \(isUddfSitesOnly\(text\)\) return offerSites\(readUddfSites\(text\)\);/);
});

test('the site share sheet: PDF, File, QR code (task 2026-12-19-631), then the five formats; no link', () => {
  const share = read('app/src/components/SiteShare.svelte');
  const ids = [...share.matchAll(/\{ id: '(\w+)', icon: '(\w+)', title: t\('([\w.]+)'\)/g)].map((m) => m[1]);
  // One list for every device (site sheet and desktop card), read in this order by TalkBack and VoiceOver.
  assert.deepEqual(ids, ['pdf', 'file', 'qr']);
  assert.match(share, /text: f\.map && !site\.hasLocation \? t\('siteShare\.noCoordinates'\)/);
  assert.match(share, /disabled: f\.map && !site\.hasLocation/);
  assert.match(share, /onback=\{step === 'formats' \?/);
  const sheet = read('app/src/pages/SiteSheet.svelte');
  assert.match(sheet, /<SiteShare \{site\} onclose=/);
  assert.doesNotMatch(sheet, /shareLink|siteLink|'link'/);
  assert.match(read('app/src/components/DesktopSiteCard.svelte'), /<SiteShare \{site\} onclose=/);
  assert.doesNotMatch(read('app/src/lib/share.js'), /export async function shareLink/);
  assert.doesNotMatch(read('app/src/lib/deep-link.js'), /export function siteLink/);
  // The PDF row keeps the app's « picture_as_pdf » glyph (ShareSheet.svelte, icon 'pdf').
  assert.match(share, /\{ id: 'pdf', icon: 'pdf'/);
});

test('the new texts exist in every language, and the link texts are gone', () => {
  for (const l of ['fr', 'en', 'de', 'es']) {
    const j = JSON.parse(read(`app/src/i18n/${l}.json`));
    for (const k of ['title', 'pdfText', 'file', 'fileText', 'formatTitle', 'noCoordinates', 'sheetOver', 'depths', 'depthRange', 'dives', 'columnNumber', 'columnDate', 'columnDepth', 'columnDuration']) assert.ok(j.siteShare[k], `${l} siteShare.${k}`);
    for (const f of SITE_FORMATS) {
      assert.ok(j.siteShare.formats[f.id], `${l} formats.${f.id}`);
      assert.ok(j.siteShare.formatTexts[f.id], `${l} formatTexts.${f.id}`);
    }
    for (const k of ['kindSite', 'addedSite', 'sitePresent', 'unreadableSite', 'addSiteFailed']) assert.ok(j.qr[k], `${l} qr.${k}`);
    assert.equal(j.share.siteLinkText, undefined, l);
    assert.equal(j.share.link, undefined, l);
  }
});
