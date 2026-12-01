// The dive computer's clock after a download (task 2026-12-01-473): the card of « Téléchargement terminé », its texts,
// the one-minute rule, the « unsupported » message shown on the first download from a computer only, the setting off,
// and what the download screen sends to the core.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { clockCard, clockComputerKey, clockTexts, takeClockCard, unsupportedComputers, UNSUPPORTED_KEY } from '../../app/src/lib/computer-clock.js';
import { settings } from '../../app/src/lib/settings.svelte.js';

const text = (url) => readFileSync(url, 'utf8').split(String.fromCharCode(13)).join('');
const src = (path) => text(new URL(`../../app/src/${path}`, import.meta.url));
const fr = JSON.parse(src('i18n/fr.json'));
const en = JSON.parse(src('i18n/en.json'));

/** A device store in memory. */
function store(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), map };
}

/** The texts with ordinary spaces (t() puts no-break spaces before units and inside names). */
const plain = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.replace(/[  ]/g, ' ')]));
const texts = (card, product) => plain(clockTexts(card, product));

const petrel = { vendor: 'Shearwater', product: 'Petrel 3', serial: 1234, downloaded: 2 };

test('the setting is on by default', () => {
  assert.equal(settings.syncComputerClock, true);
});

test('setting off: no card, whatever the core says', () => {
  for (const status of ['set', 'unsupported', 'failed'])
    assert.equal(clockCard({ ...petrel, clock: { status } }, { enabled: false, unsupported: [] }), null);
});

test('no clock answer (not asked, or the step did not run): no card', () => {
  assert.equal(clockCard(petrel, { enabled: true, unsupported: [] }), null);
  assert.equal(clockCard(null, { enabled: true, unsupported: [] }), null);
});

test('clock set, its time unknown: the card without the difference', () => {
  const card = clockCard({ ...petrel, clock: { status: 'set' } }, { enabled: true, unsupported: [] });
  assert.deepEqual(card, { kind: 'set', minutes: 0, ahead: false });
  assert.deepEqual(texts(card, 'Petrel 3'), { title: 'Horloge du Petrel 3 mise à l’heure', text: '' });
});

test('clock set, behind or ahead: the difference in minutes, then in hours and minutes', () => {
  const behind = clockCard({ ...petrel, clock: { status: 'set', offsetSeconds: -240 } }, { enabled: true, unsupported: [] });
  assert.deepEqual(behind, { kind: 'set', minutes: 4, ahead: false });
  assert.equal(texts(behind, 'Petrel 3').text, 'Elle retardait de 4 min.');
  const ahead = clockCard({ ...petrel, clock: { status: 'set', offsetSeconds: 4 * 60 + 20 } }, { enabled: true, unsupported: [] });
  assert.equal(texts(ahead, 'Petrel 3').text, 'Elle avançait de 4 min.');
  const far = clockCard({ ...petrel, clock: { status: 'set', offsetSeconds: -(75 * 60) } }, { enabled: true, unsupported: [] });
  assert.equal(texts(far, 'Petrel 3').text, 'Elle retardait de 1 h 15 min.');
});

test('under one minute: no card', () => {
  for (const offsetSeconds of [0, 59, -59, 59.9])
    assert.equal(clockCard({ ...petrel, clock: { status: 'set', offsetSeconds } }, { enabled: true, unsupported: [] }), null, String(offsetSeconds));
  assert.notEqual(clockCard({ ...petrel, clock: { status: 'set', offsetSeconds: 60 } }, { enabled: true, unsupported: [] }), null);
});

test('unsupported: the message on the first download from that computer only (model and serial number)', () => {
  const s = store();
  const result = { ...petrel, product: 'Perdix 2', clock: { status: 'unsupported' } };
  const first = takeClockCard(result, true, s);
  assert.equal(first?.kind, 'unsupported');
  assert.deepEqual(texts(first, 'Perdix 2'), {
    title: 'Le Perdix 2 ne permet pas de régler son horloge depuis l’app',
    text: 'Réglez l’heure sur l’ordinateur même. Ce message ne reviendra pas.',
  });
  assert.deepEqual(unsupportedComputers(s), [clockComputerKey(result)]);
  assert.equal(takeClockCard(result, true, s), null, 'never again for the same computer');
  // Another computer of the same model is another computer.
  assert.equal(takeClockCard({ ...result, serial: 99 }, true, s)?.kind, 'unsupported');
  assert.equal(unsupportedComputers(s).length, 2);
});

test('unsupported with the setting off: nothing shown, nothing remembered', () => {
  const s = store();
  assert.equal(takeClockCard({ ...petrel, clock: { status: 'unsupported' } }, false, s), null);
  assert.equal(s.map.has(UNSUPPORTED_KEY), false);
});

test('a broken memory counts as empty', () => {
  assert.deepEqual(unsupportedComputers(store({ [UNSUPPORTED_KEY]: 'not json' })), []);
  assert.deepEqual(unsupportedComputers(store({ [UNSUPPORTED_KEY]: '{"a":1}' })), []);
});

test('a failed write: the card says so, the dives are not touched', () => {
  const card = clockCard({ ...petrel, clock: { status: 'failed' } }, { enabled: true, unsupported: [] });
  assert.deepEqual(card, { kind: 'failed' });
  assert.deepEqual(texts(card, 'Petrel 3'), { title: 'L’horloge du Petrel 3 n’a pas pu être mise à l’heure', text: '' });
  assert.equal(texts(card, '').title, 'L’horloge de l’ordinateur n’a pas pu être mise à l’heure');
});

test('the download screen sends the setting and shows the card above the dives', () => {
  const page = src('pages/Download.svelte');
  assert.match(page, /const syncTime = settings\.syncComputerClock;/);
  assert.match(page, /downloadDives\(\{[^}]*syncTime \}\)/);
  assert.match(page, /clockCard = takeClockCard\(result, syncTime\);/);
  // A failed download never reaches the card: it is taken only from a result.
  const failed = page.slice(page.indexOf('} catch (e) {', page.indexOf('async function download(')));
  assert.doesNotMatch(failed.slice(0, failed.indexOf('/** Cancelled after some dives')), /takeClockCard/);
  const done = page.slice(page.indexOf("{:else if phase === 'finished'}\n        <div class=\"bc-download--center\">"));
  assert.ok(done.indexOf('{@render clock()}') < done.indexOf('{@render diveList('), 'the card comes before the dives');
});

test('the Réglages row: first of « Téléchargement », its text names the device', () => {
  const page = src('pages/Settings.svelte');
  const group = page.slice(page.indexOf("id: 'download',"), page.indexOf("id: 'display',"));
  assert.ok(group.indexOf("id: 'syncComputerClock'") < group.indexOf("id: 'showAllBluetooth'"));
  for (const [lang, phone] of [
    [fr, 'Après chaque téléchargement, règle son horloge sur celle du téléphone, s’il le permet'],
    [en, 'After each download, sets its clock to the phone’s, if it allows it'],
  ]) {
    assert.ok(lang.settings.computers.syncClock);
    assert.equal(lang.settings.computers.syncClockText.phone, phone);
    for (const kind of ['tablet', 'desktop']) assert.ok(lang.settings.computers.syncClockText[kind]);
  }
  assert.equal(fr.settings.computers.syncClock, 'Mettre l’ordinateur à l’heure');
  assert.match(fr.settings.computers.syncClockText.tablet, /de la tablette/);
  assert.match(fr.settings.computers.syncClockText.desktop, /de l’ordinateur/);
});

test('every card text exists in English too', () => {
  for (const key of Object.keys(fr.download.clock)) assert.ok(en.download.clock[key], key);
});
