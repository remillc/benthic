// Task 2026-12-05-516: on iPhone and iPad the status bar's icons are white over the blue band, the system's elsewhere.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { darkUnder, followStatusBar, luminance, parseColour } from '../../app/src/lib/status-bar.js';

/** A stand-in element: the band's classes it matches and its background colour. */
const el = (/** @type {string[]} */ classes, background = 'rgba(0, 0, 0, 0)') => ({
  classes,
  background,
  matches: (/** @type {string} */ sel) => sel.split(',').some((s) => classes.includes(s.trim().slice(1))),
});

/** A window whose screen is `layers(x)` from the top (the first element is on top). */
function fakeWindow(/** @type {(x: number) => any[]} */ layers, width = 390) {
  const timers = [];
  const win = {
    innerWidth: width,
    document: { elementsFromPoint: (/** @type {number} */ x) => layers(x) },
    setTimeout: (/** @type {() => void} */ fn) => timers.push(fn),
    clearTimeout: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    run: () => timers.splice(0).forEach((fn) => fn()),
  };
  globalThis.getComputedStyle = (/** @type {any} */ e) => /** @type {any} */ ({ backgroundColor: e.background });
  return win;
}

test('colours are read and weighed', () => {
  assert.deepEqual(parseColour('rgb(245, 244, 240)'), [245, 244, 240, 1]);
  assert.deepEqual(parseColour('rgba(0, 0, 0, 0)'), [0, 0, 0, 0]);
  assert.equal(parseColour('transparent'), null);
  assert.ok(luminance([255, 255, 255]) > 0.99);
  assert.ok(luminance([17, 68, 119]) < 0.1, 'the band’s deep blue is dark');
  assert.ok(luminance([245, 244, 240]) > 0.8, 'paper is light');
});

test('the band, a dark surface or paper under the icons', () => {
  const band = fakeWindow(() => [el(['navbar-inner']), el(['bc-band-bar'])]);
  assert.equal(darkUnder(/** @type {any} */ (band.document), 24, 3), true);
  // The logbook's selection bar covers the band: its grey surface wins.
  const selection = fakeWindow(() => [el(['bc-logbook--selection-bar'], 'rgb(236, 234, 228)'), el(['bc-band-bar'])]);
  assert.equal(darkUnder(/** @type {any} */ (selection.document), 24, 3), false);
  // A photo viewer: black.
  const viewer = fakeWindow(() => [el(['bc-photo-viewer'], 'rgb(0, 0, 0)')]);
  assert.equal(darkUnder(/** @type {any} */ (viewer.document), 24, 3), true);
});

test('white icons only when both sides are dark (iPad: the band is in the middle column only)', () => {
  const calls = [];
  const iphone = fakeWindow(() => [el(['bc-band-bar'])]);
  followStatusBar({ win: /** @type {any} */ (iphone), setLight: (l) => calls.push(l) });
  iphone.run();
  iphone.run();
  assert.deepEqual(calls, [true], 'told once, not again while nothing changes');

  const ipadCalls = [];
  const ipad = fakeWindow((x) => (x < 300 ? [el(['bc-sidebar'], 'rgb(245, 244, 240)')] : [el(['bc-band-bar'])]), 1180);
  followStatusBar({ win: /** @type {any} */ (ipad), setLight: (l) => ipadCalls.push(l) });
  ipad.run();
  assert.deepEqual(ipadCalls, [false]);
});

test('the app follows it on iOS only, through the plugin', () => {
  const app = readFileSync(new URL('../../app/src/App.svelte', import.meta.url), 'utf8');
  assert.match(app, /Capacitor\.getPlatform\(\) === 'ios'[\s\S]{0,200}followStatusBar/);
  for (const file of ['ios/Plugin/BenthicCorePlugin.swift', 'android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt', 'desktop.js', 'core-api.js']) {
    assert.match(readFileSync(new URL(`../../plugins/benthic-core/${file}`, import.meta.url), 'utf8'), /statusBarStyle/, file);
  }
});
