// The offline species list kept on the device (25 December 2026): when to download it, its thumbnails' archive, the large photos on
// Wi-Fi, the names in the app's language else English else the scientific name (app/src/lib/species-offline.js, species.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  OFFLINE_REFRESH_MS, archiveDue, archiveThumbs, largePhotosAllowed, listLang, offlineListDue, photoPlan, readTar, sha256Hex, srcOf,
} from '../../app/src/lib/species-offline.js';
import { catalogueNotice, offlineNameOf, searchOffline } from '../../app/src/lib/species.js';
import { readFileSync } from 'node:fs';

const NOW = Date.UTC(2026, 11, 25);
const DAY = 24 * 3600 * 1000;

test('the list is asked for when the device has none, the language changed, or it is a week old', () => {
  assert.equal(offlineListDue(null, 'fr', NOW), 'missing');
  assert.equal(offlineListDue({ askedLang: 'fr' }, 'fr', NOW), 'missing');
  assert.equal(offlineListDue({ askedLang: 'fr', fetchedAt: NOW - DAY }, 'fr-CA', NOW), null);         // fr-CA reads fr
  assert.equal(offlineListDue({ askedLang: 'fr', fetchedAt: NOW - DAY }, 'de', NOW), 'language');
  assert.equal(offlineListDue({ askedLang: 'fr', fetchedAt: NOW - OFFLINE_REFRESH_MS + 1000 }, 'fr', NOW), null);
  assert.equal(offlineListDue({ askedLang: 'fr', fetchedAt: NOW - OFFLINE_REFRESH_MS }, 'fr', NOW), 'stale');
  assert.equal(offlineListDue({ askedLang: 'fr', fetchedAt: NOW + DAY }, 'fr', NOW), 'stale');          // a clock set back
  assert.equal(OFFLINE_REFRESH_MS, 7 * DAY);
  assert.equal(listLang('zh-Hans'), 'zh');
  assert.equal(listLang(''), 'en');
});

test('the thumbnails archive is downloaded only when the server offers another one', () => {
  const offered = { url: 'https://species.example/species/offline/thumbs-ab.tar', size: 10, sha256: 'ab' };
  assert.equal(archiveDue(null, offered), true);
  assert.equal(archiveDue('ab', offered), false);
  assert.equal(archiveDue('aa', offered), true);
  assert.equal(archiveDue('ab', null), false);                                                           // an older server: no archive
  assert.equal(archiveDue(null, { url: '', size: 1, sha256: 'x' }), false);
});

test('large photos: Wi-Fi only on a phone or tablet; the desktop unless metered; a browser unless cellular', () => {
  assert.equal(largePhotosAllowed({ native: true, connectionType: 'wifi' }), true);
  assert.equal(largePhotosAllowed({ native: true, connectionType: 'cellular' }), false);
  assert.equal(largePhotosAllowed({ native: true, connectionType: 'unknown' }), false);
  assert.equal(largePhotosAllowed({ native: true, connected: false, connectionType: 'wifi' }), false);
  assert.equal(largePhotosAllowed({ desktop: true }), true);
  assert.equal(largePhotosAllowed({ desktop: true, metered: true }), false);
  assert.equal(largePhotosAllowed({ browserType: 'cellular' }), false);
  assert.equal(largePhotosAllowed({}), true);
});

const photo = (id, v = 'a') => ({ url: `https://s.example/species/${id}/${v}.webp?sig=1`, thumbUrl: `https://s.example/species/${id}/${v}-t.webp?sig=1` });

test('photo plan: missing files come down, changed ones are replaced, large ones on Wi-Fi only', () => {
  const species = [{ id: 'worms:1', photo: photo('worms-1') }, { id: 'worms:2', photo: photo('worms-2', 'b') }, { id: 'worms:3', photo: null }];
  const kept = {
    'worms:1': { thumb: srcOf(photo('worms-1').thumbUrl), full: srcOf(photo('worms-1').url) },        // up to date
    'worms:2': { thumb: srcOf(photo('worms-2', 'a').thumbUrl) },                                    // its photo changed
    'worms:3': { thumb: 'https://s.example/old-t.webp' },                                           // its photo went
    'worms:4': { thumb: 'x', full: 'y' },                                                            // left the list
    'worms:5': { thumb: 'z' },                                                                       // left the list, in the logbook
  };
  const cell = photoPlan(species, kept, { wifi: false, keep: new Set(['worms:5']) });
  assert.deepEqual(cell.remove, [
    { id: 'worms:2', size: 'thumb' }, { id: 'worms:3', size: 'thumb' }, { id: 'worms:4', size: 'thumb' }, { id: 'worms:4', size: 'full' },
  ]);
  assert.deepEqual(cell.thumbs, [{ id: 'worms:2', url: photo('worms-2', 'b').thumbUrl, src: 'https://s.example/species/worms-2/b-t.webp' }]);
  assert.deepEqual(cell.fulls, []);
  const wifi = photoPlan(species, kept, { wifi: true, keep: new Set(['worms:5']) });
  assert.deepEqual(wifi.fulls.map((f) => f.id), ['worms:2']);
  assert.equal(wifi.fulls[0].src, 'https://s.example/species/worms-2/b.webp');                       // a signed address's query is ignored
  assert.deepEqual(photoPlan(species, {}, { wifi: true }).thumbs.map((t) => t.id), ['worms:1', 'worms:2']);
});

/** A ustar archive as the server writes it (benthic-server api/src/species-offline-archive.js). */
function tar(files) {
  const parts = [];
  for (const { name, data } of files) {
    const h = Buffer.alloc(512);
    h.write(name, 0, 100);
    h.write('0000644\0', 100);
    h.write('0000000\0', 108);
    h.write('0000000\0', 116);
    h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.fill(0x20, 148, 156);
    h.write('0', 156);
    h.write('ustar\0', 257);
    h.write('00', 263);
    let sum = 0;
    for (const b of h) sum += b;
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    parts.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  parts.push(Buffer.alloc(1024));
  return new Uint8Array(Buffer.concat(parts));
}

test('the tar reader gives each file, checks the headers, and refuses a cut archive', () => {
  const big = Buffer.alloc(1300, 7);
  const bytes = tar([{ name: 'index.json', data: Buffer.from('{"version":1}') }, { name: 'worms-1.webp', data: big }, { name: 'empty', data: Buffer.alloc(0) }]);
  const files = readTar(bytes);
  assert.deepEqual([...files.keys()], ['index.json', 'worms-1.webp', 'empty']);
  assert.equal(new TextDecoder().decode(files.get('index.json')), '{"version":1}');
  assert.deepEqual(Buffer.from(files.get('worms-1.webp')), big);
  assert.equal(files.get('empty').length, 0);
  const broken = bytes.slice();
  broken[10] ^= 1;
  assert.throws(() => readTar(broken), /TAR_CHECKSUM/);
  assert.throws(() => readTar(bytes.slice(0, 1024 + 600)), /TAR_TRUNCATED/);
  assert.equal(readTar(new Uint8Array(0)).size, 0);
});

test('the archive is checked by its SHA-256; only thumbnails still matching the list are taken', async () => {
  const bytes = tar([{ name: 'a', data: Buffer.from('x') }]);
  assert.equal(await sha256Hex(bytes), createHash('sha256').update(bytes).digest('hex'));
  const index = { version: 1, files: {
    'worms:1': { name: 'worms-1.webp', thumbKey: 'species/worms-1/a-t.webp' },
    'worms:2': { name: 'worms-2.webp', thumbKey: 'species/worms-2/a-t.webp' },                      // its photo changed since
    'worms:9': { name: 'worms-9.webp', thumbKey: 'species/worms-9/a-t.webp' },                      // not in the list
  } };
  const species = [{ id: 'worms:1', photo: photo('worms-1') }, { id: 'worms:2', photo: photo('worms-2', 'b') }, { id: 'worms:3', photo: null }];
  assert.deepEqual(archiveThumbs(index, species), [{ id: 'worms:1', name: 'worms-1.webp', src: 'https://s.example/species/worms-1/a-t.webp' }]);
  assert.deepEqual(archiveThumbs({}, species), []);
});

test('offline names: the app language, else its genus or family tag, else English, else the scientific name', () => {
  const s = { id: 'w:1', scientificName: 'Sebastes sp', names: { en: 'Rockfish', fr: 'Sébaste' }, groupNames: { ko: { rank: 'genus', name: '볼락속' } } };
  assert.deepEqual(offlineNameOf(s, 'fr-CA'), { name: 'Sébaste' });
  assert.deepEqual(offlineNameOf(s, 'ko'), { name: '볼락속', nameSource: 'genus' });
  assert.deepEqual(offlineNameOf(s, 'de'), { name: 'Rockfish' });
  assert.deepEqual(offlineNameOf({ ...s, names: {} }, 'de'), { name: 'Sebastes sp' });
  // the search gives each result its photo, for the screens to show the one kept on the device
  const [hit] = searchOffline([{ ...s, photo: { ...photo('w-1'), author: 'A', license: 'CC0', source: 'commons' } }], 'séb', 'fr');
  assert.equal(hit.photo?.author, 'A');
  assert.equal(searchOffline([s], 'rock', 'fr')[0].photo, null);
});

test('« Ajouter une espèce »: no connection says « Sans réseau », a connected device whose server search failed says the server does not answer', () => {
  assert.equal(catalogueNotice({ online: false, answered: false }), 'offline');
  assert.equal(catalogueNotice({ online: true, answered: false }), 'server');
  assert.equal(catalogueNotice({ online: true, answered: true }), null);
  const add = readFileSync(new URL('../../app/src/components/SpeciesAddBody.svelte', import.meta.url), 'utf8');
  assert.match(add, /notice === 'server'\}<Icon name="offline" size=\{22\} \/><span>\{t\('species\.serverDown'\)\}/);   // cloud_off
  assert.match(add, /<Icon name="wifiOff" size=\{22\} weight=\{1\.8\} \/><span>\{t\('species\.offline'\)\}/);
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const species = JSON.parse(readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8')).species;
    assert.ok(species.serverDown && species.serverDown !== species.offline, lang);
  }
});
