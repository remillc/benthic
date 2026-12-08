// Task 2026-12-08-552: « Scanner un code QR » in the empty logbook, under divelogs.de, only where the device has a camera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('the scan row sits between divelogs.de and the manual entry, with a camera and not on the desktop', () => {
  const src = read('app/src/pages/Logbook.svelte');
  const at = (key) => src.indexOf(`key: '${key}', icon:`, src.indexOf('const emptyChoices'));
  assert.ok(at('divelogs') < at('scan') && at('scan') < at('manual'));
  assert.match(src, /camera\.present && !desktopApp \? \[\{ key: 'scan', icon: \/\*\* @type \{'qr'\} \*\/ \('qr'\), text: t\('logbook\.addScan'\), note: t\('logbook\.emptyScanNote'\) \}\]/);
  assert.match(src, /else if \(key === 'scan'\) scanQr\(\);/);
});

test('the subtitle exists in every language of the launch', () => {
  for (const l of ['fr', 'en', 'de', 'es']) assert.ok(JSON.parse(read(`app/src/i18n/${l}.json`)).logbook.emptyScanNote, l);
});

test('hasCamera: a video input, none, and a platform that cannot tell', async () => {
  globalThis.navigator ??= /** @type {any} */ ({});
  const src = read('app/src/lib/camera.svelte.js');
  const fn = new Function(`${src.slice(src.indexOf('export async function hasCamera')).split('\n/** What the screens')[0].replace('export ', '')}; return hasCamera;`)();
  assert.equal(await fn({ enumerateDevices: async () => [{ kind: 'audioinput' }, { kind: 'videoinput' }] }), true);
  assert.equal(await fn({ enumerateDevices: async () => [{ kind: 'audioinput' }] }), false);
  assert.equal(await fn({}), true);
  assert.equal(await fn({ enumerateDevices: async () => { throw new Error('denied'); } }), true);
});

test('the empty-logbook subtitle and the replace dialog follow tasks 549 and 550', () => {
  const fr = JSON.parse(read('app/src/i18n/fr.json'));
  for (const l of ['fr', 'en', 'de', 'es']) assert.match(JSON.parse(read(`app/src/i18n/${l}.json`)).logbook.emptyImportNote, /^\.benthic, \.ssrf, \.xml /, l);
  assert.equal(fr.benthicImport.replace.text, '« {file} » remplacera « {logbook} » sur cet appareil. Il apporte {contents}. {removed}');
  assert.equal(fr.benthicImport.replace.removed.other, 'Les {n} plongées de « {logbook} » seront retirées de cet appareil.');
  assert.equal(fr.benthicImport.replace.personal, 'Benthic chiffre les informations personnelles du fichier sur cet appareil.');
});
