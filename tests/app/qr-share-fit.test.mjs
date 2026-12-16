// « Partager par code QR » fits on screen with no scrolling (8 December 2026): the phone's full-screen task shrinks its
// card, the tablet and the desktop use the share sheet's bottom dialog (android-tablette-partage-qr-paysage); the codes
// rotate eight times a second.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const qr = read('app/src/components/QrShare.svelte');
const css = qr.slice(qr.indexOf('<style>'));

test('the codes rotate eight times a second', () => {
  assert.match(qr, /const RATE = 8;/);
  assert.match(qr, /setInterval\([^\n]*1000 \/ RATE\)/);
});

test('the phone column is as tall as the page and never scrolls; its card shrinks first', () => {
  assert.match(css, /:global\(\.bc-qr-share \.page-content\) \{\s*overflow: hidden;/);
  assert.match(css, /\.bc-qr-share--column \{[^}]*height: 100%;[^}]*flex-direction: column;/);
  // The card's room shrinks (flex-shrink 1) down to a minimum, and the card is a square that fits it.
  assert.match(css, /\.bc-qr-share--fit \{[^}]*flex: 0 1 334px;[^}]*min-height: 184px;[^}]*container-type: size;/);
  assert.match(css, /width: min\(310px, calc\(100cqw - 48px\), calc\(100cqh - 24px\)\);/);
  // « Terminé » takes the room left at the bottom.
  assert.match(css, /\.bc-qr-share--actions \{\s*margin: auto 0 /);
});

test('the tablet and the desktop draw the share sheet with a 292 px card and no dots', () => {
  assert.match(qr, /const sheet = \$derived\(!layout\.narrow\);/);
  assert.match(qr, /<Sheet [^>]*class="bc-share-sheet bc-bottom-dialog bc-qr-share bc-qr-share--sheet /);
  for (const cls of ['bc-share-sheet--sheet', 'bc-share-sheet--title', 'bc-share-sheet--subtitle', 'bc-share-sheet--actions', 'bc-share-sheet--cancel']) assert.ok(qr.includes(cls), cls);
  assert.match(qr, /\{@render body\(false\)\}/);
  assert.match(qr, /\{#if dots && codes\.length <= MAX_DOTS\}/);
  assert.match(css, /\.bc-qr-share--frame \.bc-qr-share--card \{\s*width: clamp\(160px, calc\(100dvh - 380px\), 292px\);/);
  // The share sheet's frame classes are global, so that this dialog gets them.
  const share = read('app/src/components/ShareSheet.svelte');
  for (const cls of ['bc-share-sheet--sheet', 'bc-share-sheet--subtitle', 'bc-share-sheet--actions', 'bc-share-sheet--cancel']) assert.match(share, new RegExp(`:global\\(\\.${cls}\\) \\{`), cls);
});

test('the sheet help names « l’autre appareil », in every language', () => {
  for (const l of ['fr', 'en', 'de', 'es']) {
    const j = JSON.parse(read(`app/src/i18n/${l}.json`)).qr;
    assert.ok(j.helpDiveDevice && j.helpPlanDevice, l);
    assert.notEqual(j.helpDiveDevice, j.helpDive, l);
  }
  assert.match(JSON.parse(read('app/src/i18n/fr.json')).qr.helpDiveDevice, /^Sur l’autre appareil/);
});
