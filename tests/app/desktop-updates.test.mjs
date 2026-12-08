// The desktop's updates as the interface shows them (task 2026-12-08-558; mock-ups bureau-maj-*): the version line of
// « À propos » for each state, the notice « Mise à jour prête », and their texts in the four languages.
// Run: node --test tests/app/desktop-updates.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { agoText, updateLine, updateNotice } from '../../app/src/lib/desktop-updates.js';

const json = (lang) => JSON.parse(readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8'));
const source = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

/** A t() over one catalogue, as the app's (parameters put in place). */
const tFor = (lang) => {
  const catalog = json(lang);
  return (key, params = {}) => {
    const text = key.split('.').reduce((o, k) => o?.[k], catalog);
    assert.equal(typeof text, 'string', `${lang}: ${key}`);
    return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
  };
};
const t = tFor('fr');
const now = Date.UTC(2026, 11, 8, 12, 0, 0);
const line = (state) => updateLine(state, { t, now, locale: 'fr' });

test('no line in a store package nor in a development build', () => {
  assert.equal(line({ status: 'off' }), null);
  assert.equal(line(null), null);
  assert.equal(updateNotice({ status: 'off' }, t), null);
});

test('up to date: « Benthic est à jour », when it was checked, « Rechercher maintenant »', () => {
  const l = line({ status: 'current', checkedAt: now - 12 * 60000 });
  assert.equal(l.kind, 'current');
  assert.equal(l.title, 'Benthic est à jour');
  assert.equal(l.text, 'Vérifié il y a 12 minutes. Benthic vérifie au démarrage, puis toutes les heures.');
  assert.deepEqual(l.action, { op: 'check', label: 'Rechercher maintenant', style: 'text', shield: false });
  assert.equal(line({ status: 'current', checkedAt: now - 5000 }).text, 'Vérifié à l’instant. Benthic vérifie au démarrage, puis toutes les heures.');
});

test('checking: the spinner, « Dernière vérification il y a … », no action', () => {
  const l = line({ status: 'checking', checkedAt: now - 12 * 60000 });
  assert.equal(l.title, 'Recherche d’une mise à jour…');
  assert.equal(l.text, 'Dernière vérification il y a 12 minutes.');
  assert.equal(l.action, null);
  assert.equal(line({ status: 'checking', checkedAt: null }).text, '', 'the first check has no « dernière vérification »');
});

test('downloading: the version, the percentage and the sizes in Mo, the bar', () => {
  const l = line({ status: 'downloading', version: '0.2.0', percent: 46.7, transferred: 52_300_000, total: 112_000_000 });
  assert.equal(l.title, 'Téléchargement de la version 0.2.0');
  assert.equal(l.text, '46 % · 52 Mo sur 112 Mo. Vous pouvez continuer à travailler.');
  assert.equal(l.progress, 46);
  assert.equal(l.action, null);
});

test('ready: « Redémarrer maintenant », filled; the shield and the administrator line when installed for all users', () => {
  const l = line({ status: 'ready', version: '0.2.0', perMachine: false });
  assert.equal(l.title, 'La version 0.2.0 est prête');
  assert.equal(l.text, 'Elle s’installe au prochain démarrage de Benthic.');
  assert.deepEqual(l.action, { op: 'restart', label: 'Redémarrer maintenant', style: 'filled', shield: false });
  const admin = line({ status: 'ready', version: '0.2.0', perMachine: true });
  assert.equal(admin.text, 'Benthic est installé pour tous les utilisateurs : Windows demandera l’autorisation d’un administrateur.');
  assert.equal(admin.action.shield, true);
});

test('failed: download, check and installation, each with « Réessayer »', () => {
  const d = line({ status: 'failed', phase: 'download', version: '0.2.0' });
  assert.equal(d.title, 'La mise à jour a échoué');
  assert.equal(d.text, 'Benthic n’a pas pu télécharger la version 0.2.0. Votre version actuelle fonctionne toujours.');
  assert.deepEqual(d.action, { op: 'retry', label: 'Réessayer', style: 'tonal', shield: false });
  assert.equal(line({ status: 'failed', phase: 'check', version: null }).text, 'Benthic n’a pas pu vérifier les mises à jour. Votre version actuelle fonctionne toujours.');
  assert.equal(line({ status: 'failed', phase: 'install', version: '0.2.0' }).text, 'Benthic n’a pas pu installer la version 0.2.0. Votre version actuelle fonctionne toujours.');
});

test('the notice: shown while not answered, its text for all users, the shield', () => {
  assert.deepEqual(updateNotice({ status: 'ready', version: '0.2.0', notice: true }, t), {
    text: 'La version 0.2.0 de Benthic est prête. Elle s’installe au prochain démarrage.',
    later: 'Plus tard',
    restart: 'Redémarrer maintenant',
    shield: false,
  });
  const admin = updateNotice({ status: 'ready', version: '0.2.0', notice: true, perMachine: true }, t);
  assert.equal(admin.text, 'La version 0.2.0 de Benthic est prête. Windows demandera l’autorisation d’un administrateur pour l’installer.');
  assert.equal(admin.shield, true);
  assert.equal(updateNotice({ status: 'ready', version: '0.2.0', notice: false }, t), null, 'answered');
  assert.equal(updateNotice({ status: 'downloading', version: '0.2.0', percent: 3 }, t), null);
});

test('every state has its texts in French, English, German and Spanish, without naming the provider or the server', () => {
  const states = [
    { status: 'current', checkedAt: now - 3 * 3600000 },
    { status: 'current', checkedAt: now },
    { status: 'checking', checkedAt: now - 60000 },
    { status: 'checking', checkedAt: now },
    { status: 'downloading', version: '0.2.0', percent: 1, transferred: 1, total: 2 },
    { status: 'ready', version: '0.2.0', perMachine: true, notice: true },
    { status: 'ready', version: '0.2.0', perMachine: false, notice: true },
    { status: 'failed', phase: 'check', version: null },
    { status: 'failed', phase: 'download', version: '0.2.0' },
    { status: 'failed', phase: 'install', version: '0.2.0' },
  ];
  for (const lang of ['fr', 'en', 'de', 'es']) {
    const tl = tFor(lang);
    for (const state of states) {
      const l = updateLine(state, { t: tl, now, locale: lang });
      const n = updateNotice(state, tl);
      for (const text of [l.title, l.text, l.action?.label ?? '', n?.text ?? '', n?.later ?? '']) {
        assert.doesNotMatch(text, /undefined|\{|electron|github|cloudflare|downloads\.benthic|R2\b/i, `${lang}: ${text}`);
      }
    }
  }
  assert.equal(agoText(now - 3 * 3600000, now, 'en'), '3 hours ago');
  assert.equal(agoText(now - 2 * 86400000, now, 'de'), 'vor 2 Tagen');
});

test('the line is in the desktop « À propos », the notice in every logbook window', () => {
  assert.match(source('app/src/pages/About.svelte'), /\{#if dialog\}<DesktopUpdateLine \/>\{\/if\}/);
  const app = source('app/src/App.svelte');
  assert.match(app, /\{#if desktopApp && !sideWindow\}<DesktopUpdateNotice \/>\{\/if\}/);
  assert.match(app, /if \(desktopApp\) watchUpdates\(\);/);
});
