// The menu bar of Windows and Linux (task 2026-12-14-597; docs/mockups/bureau-menus.dc.html, bureau-menus-btplus.dc.html): what each
// menu holds for each offer, what is dimmed, and the keys that go with it (app/src/lib/menu-bar.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findItem, keysText, letterItem, menuBar, menuKey, menuLetters, nextItem } from '../../app/src/lib/menu-bar.js';

const texts = (lang) => {
  const all = JSON.parse(fs.readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8'));
  return (key) => {
    const text = key.split('.').reduce((o, k) => o?.[k], all);
    assert.equal(typeof text, 'string', `${lang}: ${key}`);
    return text;
  };
};
const fr = texts('fr');
const state = { documents: true, profile: false, logbook: true, readOnly: false, wide: true, blocked: false, section: 'logbook', selected: 1, mergeable: false, typing: false, recents: [{ id: 'a', name: 'Voyages' }] };
const plus = { ...state, documents: false, profile: true, recents: [] };
const labels = (menu) => menu.items.map((i) => (i ? i.label : '-'));

test('Benthic Desktop: the menus of bureau-menus, in their order, without a title inside', () => {
  const [file, , view, , help] = menuBar(state, fr);
  assert.deepEqual(menuBar(state, fr).map((m) => m.label), ['Fichier', 'Édition', 'Affichage', 'Plongée', 'Aide']);
  assert.deepEqual(labels(file), [
    'Nouveau carnet', 'Ouvrir…', 'Ouvrir un carnet récent', '-', 'Enregistrer', 'Enregistrer sous…', 'Fermer le carnet', '-',
    'Nouvelle plongée', 'Importer…', 'Exporter…', '-', 'Imprimer…', '-', 'Réglages…', '-', 'Quitter',
  ]);
  assert.equal(labels(view).includes('Mon profil de plongeur'), false);
  assert.deepEqual(labels(help), ['À propos de Benthic']);
  assert.deepEqual(findItem(menuBar(state, fr), 'openRecent:a')?.label, 'Voyages');
});

test('Benthic+: no document command, and « Mon profil de plongeur » in Affichage', () => {
  const [file, , view] = menuBar(plus, fr);
  assert.deepEqual(labels(file), ['Nouvelle plongée', 'Importer…', 'Exporter…', '-', 'Imprimer…', '-', 'Réglages…', '-', 'Quitter']);
  assert.ok(labels(view).includes('Mon profil de plongeur'));
  for (const command of ['save', 'saveAs', 'openLogbook', 'newLogbook', 'closeLogbook']) assert.equal(findItem(menuBar(plus, fr), command), undefined, command);
  for (const key of ['s', 'o', 'w']) assert.equal(menuKey({ key, ctrlKey: true, shiftKey: false, altKey: false, metaKey: false }, { documents: false, profile: true }), '', key);
});

test('read only (a lost right): nothing writes the logbook, « Enregistrer sous… » stays', () => {
  const menus = menuBar({ ...state, readOnly: true }, fr);
  for (const command of ['save', 'new', 'import', 'edit', 'merge', 'addToTrip', 'delete', 'undo', 'paste']) assert.equal(findItem(menus, command)?.disabled, true, command);
  for (const command of ['saveAs', 'openLogbook', 'closeLogbook', 'export', 'print', 'copy']) assert.equal(findItem(menus, command)?.disabled, false, command);
});

test('what cannot be done now is dimmed', () => {
  const at = (more, command) => findItem(menuBar({ ...state, ...more }, fr), command)?.disabled;
  assert.equal(at({ selected: 0 }, 'edit'), true);
  assert.equal(at({ selected: 2, mergeable: true }, 'merge'), false);
  assert.equal(at({}, 'merge'), true);
  assert.equal(at({ section: 'tools' }, 'find'), true);
  assert.equal(at({ section: 'sites' }, 'find'), false);
  assert.equal(at({ logbook: false, canOpen: true }, 'save'), true);
  assert.equal(at({ logbook: false, canOpen: true }, 'openLogbook'), false);
  assert.equal(at({ canOpen: false }, 'openLogbook'), true);
  for (const command of ['save', 'settings', 'about', 'openLogbook', 'section:sites']) assert.equal(at({ blocked: true }, command), true, command);
  assert.equal(at({ blocked: true }, 'quit'), false);
  assert.equal(at({ typing: true, section: 'tools' }, 'paste'), false);
  assert.equal(findItem(menuBar({ ...state, recents: [] }, fr), '')?.disabled, true);
});

test('the keys, as each language writes them, and the commands they give', () => {
  assert.equal(keysText('Ctrl+Shift+S', fr), 'Ctrl+Maj+S');
  assert.equal(keysText('Ctrl+Shift+S', texts('de')), 'Strg+Umschalt+S');
  const key = (k, o = {}) => menuKey({ key: k, ctrlKey: true, shiftKey: false, altKey: false, metaKey: false, ...o }, { documents: true, profile: true });
  assert.equal(key('s'), 'save');
  assert.equal(key('S', { shiftKey: true }), 'saveAs');
  assert.equal(key('o'), 'openLogbook');
  assert.equal(key('p'), 'print');
  assert.equal(key('P', { shiftKey: true }), 'section:profile');
  assert.equal(key('&', { code: 'Digit1' }), 'section:logbook');
  assert.equal(key('F11', { ctrlKey: false }), 'fullScreen');
  assert.equal(key('s', { altKey: true }), '');
  // The pages keep theirs.
  for (const k of ['n', 'e', 'z', 'c', 'v', 'f', 'a']) assert.equal(key(k), '', k);
});

test('Alt and a letter: one letter for each menu in the four languages, and the letters of an open menu', () => {
  const letters = (lang) => menuLetters(menuBar(state, texts(lang)).map((m) => m.label)).map((l) => l.letter);
  assert.equal(letters('fr').join(''), 'feapi');
  for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) assert.equal(new Set(letters(lang)).size, 5, `${lang}: ${letters(lang).join('')}`);
  const { items } = menuBar(state, fr)[0];
  const at = (from, letter) => items[letterItem(items, from, letter)]?.label;
  assert.equal(at(-1, 'e'), 'Enregistrer');
  assert.equal(at(4, 'E'), 'Enregistrer sous…');
  assert.equal(at(5, 'e'), 'Exporter…');
  assert.equal(at(-1, 'z'), undefined);
});

test('every label and key exists in the four languages, and the arrows skip what is dimmed', () => {
  for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) {
    const t = texts(lang);
    for (const s of [state, plus]) for (const menu of menuBar(s, t)) for (const item of menu.items) if (item?.keys) assert.ok(keysText(item.keys, t));
  }
  const items = [{ command: 'a', label: 'a', disabled: true }, null, { command: 'b', label: 'b' }, { command: 'c', label: 'c' }];
  assert.equal(nextItem(items, -1, 1), 2);
  assert.equal(nextItem(items, 3, 1), 2);
  assert.equal(nextItem(items, 2, -1), 3);
  assert.equal(nextItem([null, { command: 'a', label: 'a', disabled: true }], -1, 1), -1);
});

test('below 1200 px (task 2026-12-18-621): Importer, Exporter and Imprimer work, « Colonnes » is left out with one separator', () => {
  const narrow = menuBar({ ...state, wide: false, selected: 0 }, fr);
  for (const command of ['import', 'export', 'print']) assert.equal(findItem(narrow, command)?.disabled, false, command);
  assert.equal(findItem(narrow, 'columns'), undefined);
  const view = narrow.find((m) => m.key === 'view').items;
  assert.ok(view.every((item, i) => item !== null || (view[i - 1] !== null && view[i + 1] !== null && i > 0 && i < view.length - 1)), 'no separator at an end or twice in a row');
  const wide = menuBar(state, fr).find((m) => m.key === 'view').items;
  assert.equal(wide.length - view.length, 2);
  assert.equal(findItem(menuBar(state, fr), 'columns')?.disabled, false);
  // Still dimmed when no logbook is shown, or a dialog is open.
  assert.equal(findItem(menuBar({ ...state, wide: false, blocked: true }, fr), 'export')?.disabled, true);
});
