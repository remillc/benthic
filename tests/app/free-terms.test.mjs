// The terms of the free version (tasks 2026-12-09-565 and 566): when the dialog opens, what « Refuser » and « J’accepte »
// keep, and where the error reports' box lives.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FREE_TERMS_KEY, FREE_TERMS_VERSION, acceptFreeTerms, freeTermsAccepted, freeTermsFile, needsFreeTerms } from '../../app/src/lib/free-terms.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

/** A store in memory, as the device store answers. */
function memoryStore() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), map };
}

test('a new install asks for the terms on a phone or a tablet, never on the desktop app', () => {
  const store = memoryStore();
  assert.equal(needsFreeTerms(store, { desktop: false }), true);
  assert.equal(needsFreeTerms(store, { desktop: true }), false);
});

test('« J’accepte » keeps the version on the device: the dialog does not open again', () => {
  const store = memoryStore();
  /** @type {boolean[]} */
  const reports = [];
  acceptFreeTerms(store, false, (on) => reports.push(on));
  assert.equal(store.map.get(FREE_TERMS_KEY), FREE_TERMS_VERSION);
  assert.equal(freeTermsAccepted(store), true);
  assert.equal(needsFreeTerms(store, { desktop: false }), false);
  assert.deepEqual(reports, [false]);
});

test('the box goes to the switch of Réglages › Avancé on « J’accepte », checked or not', () => {
  for (const box of [true, false]) {
    /** @type {boolean[]} */
    const reports = [];
    acceptFreeTerms(memoryStore(), box, (on) => reports.push(on));
    assert.deepEqual(reports, [box]);
  }
});

test('another version of the terms opens the dialog again', () => {
  const store = memoryStore();
  store.setItem(FREE_TERMS_KEY, '2026-01-01');
  assert.equal(needsFreeTerms(store, { desktop: false }), true);
});

test('a store that fails counts as not accepted', () => {
  const store = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
  assert.equal(needsFreeTerms(store, { desktop: false }), true);
  /** @type {boolean[]} */
  const reports = [];
  acceptFreeTerms(store, true, (on) => reports.push(on));
  assert.deepEqual(reports, [true]);
});

test('the full text exists in every app language; other languages read English, fr-CA reads French', () => {
  assert.equal(freeTermsFile('fr-CA'), 'terms/free/fr.html');
  assert.equal(freeTermsFile('pt'), 'terms/free/en.html');
  for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) {
    const html = read(`app/public/${freeTermsFile(lang)}`);
    assert.equal((html.match(/<h2>/g) ?? []).length, 5, lang);
    assert.match(html, /<p class="bc-about-text--updated">/, lang);
  }
  assert.match(read('app/public/terms/free/fr.html'), /9 décembre 2026/);
  assert.equal(FREE_TERMS_VERSION, '2026-12-09');
});

test('the dialog: « Refuser » keeps nothing and runs nothing; it opens again; « J’accepte » keeps the box and runs the step', async () => {
  const { deviceStore } = await import('../../app/src/lib/device-store.js');
  const { reportConsent, setReportConsent } = await import('../../app/src/lib/error-reports.svelte.js');
  const { freeTerms, withFreeTerms, acceptTerms, refuseTerms } = await import('../../app/src/lib/free-terms.svelte.js');
  deviceStore.removeItem(FREE_TERMS_KEY);
  setReportConsent(false);
  let steps = 0;
  const step = () => void steps++;

  // « Commencer un carnet » on a new install: the dialog opens, the step waits.
  withFreeTerms(step);
  assert.deepEqual({ open: freeTerms.open, box: freeTerms.reports, steps }, { open: true, box: false, steps: 0 });

  // The box checked, then « Refuser » (or Back): nothing kept, no step, the box forgotten.
  freeTerms.reports = true;
  refuseTerms();
  assert.deepEqual({ open: freeTerms.open, box: freeTerms.reports, steps, kept: deviceStore.getItem(FREE_TERMS_KEY), consent: reportConsent.on }, { open: false, box: false, steps: 0, kept: null, consent: false });

  // Chosen again: the dialog opens again, the box unchecked.
  withFreeTerms(step);
  assert.deepEqual({ open: freeTerms.open, box: freeTerms.reports, steps }, { open: true, box: false, steps: 0 });

  // Checked, then « J’accepte »: the version and the switch of Réglages › Avancé are kept, the step opens.
  freeTerms.reports = true;
  acceptTerms();
  assert.deepEqual({ open: freeTerms.open, steps, kept: deviceStore.getItem(FREE_TERMS_KEY), consent: reportConsent.on }, { open: false, steps: 1, kept: FREE_TERMS_VERSION, consent: true });

  // Next time (a relaunch reads the same store): no dialog, the step runs at once.
  withFreeTerms(step);
  assert.deepEqual({ open: freeTerms.open, steps }, { open: false, steps: 2 });
  setReportConsent(false);
});

test('first launch: only « Commencer un carnet » and « Importer un carnet » go through the terms; the sample logbook and sign-in do not', () => {
  const steps = read('app/src/components/FirstLaunchSteps.svelte');
  assert.match(steps, /help=\{t\('welcomeSteps\.localHelp'\)\} onclick=\{\(\) => withFreeTerms\(\(\) => go\('create'\)\)\}/);
  assert.match(steps, /help=\{t\('welcomeSteps\.importStartHelp'\)\} onclick=\{\(\) => withFreeTerms\(\(\) => go\('import'\)\)\}/);
  assert.match(steps, /onclick=\{\(\) => void tryDemo\(\)\}/);
  assert.match(steps, /onclick=\{\(\) => go\('signIn'\)\}/);
  assert.equal((steps.match(/withFreeTerms\(/g) ?? []).length, 2);
  assert.match(steps, /\{#if freeTerms\.open\}<FreeTermsDialog \/>\{\/if\}/);
  // The desktop app has no free-version terms (task 566).
  assert.doesNotMatch(read('app/src/components/DesktopFirstLaunch.svelte'), /FreeTerms|freeTerms/);
});

test('the error reports box: no longer on the first screen; in the free terms (held until « J’accepte ») and the Benthic+ terms', () => {
  assert.doesNotMatch(read('app/src/components/FirstLaunchSteps.svelte'), /ErrorReportConsent/);
  const dialog = read('app/src/components/FreeTermsDialog.svelte');
  assert.match(dialog, /<ErrorReportConsent card=\{phone\} plain=\{!phone\} bind:checked=\{freeTerms\.reports\} \/>/);
  assert.match(read('app/src/components/SharedSitesTerms.svelte'), /<ErrorReportConsent card \/>/);
  // Bound, the box changes only the parent's value: nothing is saved before « J’accepte ».
  const consent = read('app/src/components/ErrorReportConsent.svelte');
  assert.match(consent, /onchange=\{\(e\) => \(held \? \(checked = e\.currentTarget\.checked\) : setReportConsent\(e\.currentTarget\.checked\)\)\}/);
});

test('Android Back and Escape go through lib/back-button.js: the dialog cancels itself (« Refuser », or back to the short terms)', () => {
  assert.match(read('app/src/lib/back-button.js'), /modal\.classList\.contains\('bc-free-terms'\)/);
  const dialog = read('app/src/components/FreeTermsDialog.svelte');
  assert.match(dialog, /node\.addEventListener\('bc-cancel', onCancel\)/);
  assert.match(dialog, /function cancel\(\) \{\n    if \(full\) full = false;\n    else refuseTerms\(\);\n  \}/);
  assert.match(dialog, /class="bc-free-terms modal-in"/);
});

test('the texts exist in every language of the app, and the site publishes the full terms', () => {
  const keys = ['title', 'lead', 'freeTitle', 'freeText', 'yoursTitle', 'yoursText', 'warrantyTitle', 'warrantyText', 'readAll', 'fullTitle', 'accept', 'refuse'];
  for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) {
    const t = JSON.parse(read(`app/src/i18n/${lang}.json`)).freeTerms;
    for (const k of keys) assert.ok(t?.[k], `${lang} ${k}`);
  }
  const fr = JSON.parse(read('app/src/i18n/fr.json')).freeTerms;
  assert.equal(fr.accept, 'J’accepte les conditions');
  assert.equal(fr.refuse, 'Refuser');
  const site = read('site/build.mjs');
  assert.match(site, /join\(root, 'app', 'public', 'terms', 'free', `\$\{lang\}\.html`\)/);
});
