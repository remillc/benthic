// The logbook's lines on « Carnet fermé » and on the transition screen (task 2026-12-12-589; mock-ups
// docs/mockups/bureau-carnets-accueil.dc.html and bureau-transition-carnet-unique.dc.html): « 312 plongées · 48 sites ·
// sur cet ordinateur », and « 312 plongées · Documents · le dernier carnet ouvert ». The screens need Framework7 and
// Electron: their markup is read from the source, the logic runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closedDetail, transitionLine } from '../../app/src/lib/desktop-recents.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en', 'de', 'es'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));
const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
const tFor = (lang) => (key, params = {}) => String(get(langs[lang], key) ?? key).replace(/\{(\w+)\}/g, (_, k) => params[k]);
const t = tFor('fr');
const main = (dives, sites) => ({ id: 'main', kind: 'main', name: 'Mon carnet', location: '', dives, sites });

test('« Carnet fermé »: the counts saved when the logbook closed, then « sur cet ordinateur »', () => {
  assert.equal(closedDetail(main(312, 48), t), '312 plongées · 48 sites · sur cet ordinateur');
  assert.equal(closedDetail(main(1, 1), t), '1 plongée · 1 site · sur cet ordinateur');
  assert.equal(closedDetail(main(0, 0), t), '0 plongées · 0 sites · sur cet ordinateur');
  // Never counted (closed before 12 December 2026, or nothing read yet): only where it is.
  assert.equal(closedDetail(main(undefined, null), t), 'sur cet ordinateur');
  assert.equal(closedDetail(null, t), 'sur cet ordinateur');
  assert.equal(closedDetail(main(312, 48), tFor('en')), '312 dives · 48 sites · on this computer');
});

test('the transition line: the dives, the folder or the service, « le dernier carnet ouvert »', () => {
  assert.equal(transitionLine({ kind: 'file', folder: 'Documents', dives: 312 }, '', t), '312 plongées · Documents · le dernier carnet ouvert');
  assert.equal(transitionLine({ kind: 'cloud', folder: 'x', dives: 1 }, 'Google Drive', t), '1 plongée · Google Drive · le dernier carnet ouvert');
  // The git copy was not current: no count, never a wrong one.
  assert.equal(transitionLine({ kind: 'file', folder: 'Documents', dives: null }, '', t), 'Documents · le dernier carnet ouvert');
});

test('the texts of both screens exist in the four languages, with the same keys', () => {
  const keys = (lang, group) => Object.keys(langs[lang].desktopLogbooks[group]).sort();
  for (const group of ['closed', 'transition', 'new', 'menu']) {
    for (const lang of ['en', 'de', 'es']) assert.deepEqual(keys(lang, group), keys('fr', group), `${lang} ${group}`);
  }
  const fr = langs.fr.desktopLogbooks.transition;
  assert.equal(fr.title, 'Benthic garde maintenant votre carnet');
  assert.equal(fr.importOther, 'Importer un autre fichier');
  assert.equal(fr.empty, 'Commencer avec un carnet vide');
});

test('the screens read their lines from this module; « Carnets récents » is gone', () => {
  assert.match(read('components/DesktopLogbookClosed.svelte'), /closedDetail\(entry, t\)/);
  assert.match(read('components/DesktopTransition.svelte'), /transitionLine\(/);
  const store = read('lib/desktop-logbooks.svelte.js');
  assert.doesNotMatch(store, /recentRows|startMode/);
  for (const lang of ['fr', 'en', 'de', 'es']) assert.equal(langs[lang].desktopLogbooks.recents, undefined, lang);
});

test('the transition screen due: the first launch comes back once, so that no sample dives load before the answer', async () => {
  const { adoptLegacyStorage } = await import('../../app/src/lib/window-logbook.js');
  const { isRelease } = await import('../../app/src/lib/edition.js');
  const box = (/** @type {Record<string, string>} */ o) => ({ o, getItem: (/** @type {string} */ k) => o[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => void (o[k] = v), removeItem: (/** @type {string} */ k) => void delete o[k] });
  const welcome = isRelease ? 'bc.welcomeBeta' : 'bc.welcome';
  const store = box({ [welcome]: 'done' });
  const storage = box({ 'bc.logbookSnapshot': 'old' });
  const desktop = { logbook: { id: 'main', name: '' }, transitionPending: true };
  adoptLegacyStorage({ store, storage, desktop });
  assert.equal(store.o[welcome], 'show');
  assert.equal(storage.o['bc.logbookSnapshot'], undefined);
  // The logbook was made meanwhile (a first import that failed, a sign-in): it loads as usual at the next start.
  store.o[welcome] = 'done';
  adoptLegacyStorage({ store, storage, desktop });
  assert.equal(store.o[welcome], 'done');
});

test('the transition screen makes the logbook before it imports, and is answered only after', () => {
  const source = read('components/DesktopTransition.svelte');
  assert.match(source, /await makeLogbook\(\(\) => importData\([\s\S]*?await transitionDone\(\)/);
});

test('the key of the first-launch state is declared before the state that reads it', () => {
  // Declared after, the read failed silently: a first launch still to answer (« show ») started on the sample logbook.
  const source = read('lib/logbook.svelte.js');
  assert.ok(source.indexOf('const WELCOME_KEY') < source.indexOf('export const logbook = $state('));
});
