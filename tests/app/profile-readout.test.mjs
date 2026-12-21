// The values at the profile's cursor and the « Déco » layer (task 2026-12-20-635, app/src/lib/profile-readout.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bubbleAnchor, decoStopPath, readoutItems, spreadBubbles, upMinutes } from '../../app/src/lib/profile-readout.js';

const texts = {
  'profile.depth': 'Profondeur',
  'profile.ppo2': 'ppO₂',
  'profile.inDeco': 'En déco',
  'profile.stop': 'Palier',
  'profile.tts': 'TTS',
  'profile.ndl': 'NDL',
  'profile.cns': 'CNS',
};
const o = {
  t: (/** @type {string} */ k, /** @type {any} */ p) => (k === 'profile.minutesValue' ? `${p.m} min` : texts[k]),
  depth: (/** @type {number} */ mm) => `${Math.round(mm / 304.8)} ft`,
  temperature: (/** @type {number} */ mk) => `${(mk / 1000 - 273.15).toFixed(1)} °C`,
  pressure: (/** @type {number} */ bar) => bar.toFixed(2),
  temperatureLabel: 'Température',
  ppo2: false,
};
const base = { timeSeconds: [0, 60], depthMm: [0, 19507], cylinder: [0, 0], ppo2Mbar: [210, 1270], setpointMbar: null, temperatureMk: [0, 278950], tissues: null, decoStopMm: null, calcCeilingMm: null };

test('minutes are rounded up, as Subsurface shows them', () => {
  assert.equal(upMinutes(0), 0);
  assert.equal(upMinutes(1), 1);
  assert.equal(upMinutes(720), 12);
  assert.equal(upMinutes(721), 13);
});

test('out of deco: depth, temperature, NDL, CNS', () => {
  const s = { ...base, ndlSeconds: [-1, 540], ttsSeconds: null, stopDepthMm: null, stopSeconds: null, inDeco: null, cnsPercent: [-1, 21] };
  assert.deepEqual(readoutItems(/** @type {any} */ (s), 1, o).map((x) => `${x.label} ${x.value}`), ['Profondeur 64 ft', 'Température 5.8 °C', 'NDL 9 min', 'CNS 21\u00A0%']);
});

test('in deco: the badge, the stop, the TTS; ppO₂ only with its layer', () => {
  const s = { ...base, ndlSeconds: [-1, 0], ttsSeconds: [-1, 840], stopDepthMm: [0, 6096], stopSeconds: [0, 180], inDeco: [0, 1], cnsPercent: [-1, 24] };
  const items = readoutItems(/** @type {any} */ (s), 1, { ...o, ppo2: true });
  assert.deepEqual(items.map((x) => x.key), ['depth', 'temperature', 'ppo2', 'deco', 'stop', 'tts', 'cns']);
  assert.equal(items[3].value, 'En déco');
  assert.equal(items[4].value, '20 ft · 3 min');
  assert.equal(items[5].value, '14 min');
  assert.equal(items[2].value, '1.27');
});

test('a hand-entered dive: depth only', () => {
  const s = { ...base, temperatureMk: null, ndlSeconds: null, ttsSeconds: null, stopDepthMm: null, stopSeconds: null, inDeco: null, cnsPercent: null };
  assert.deepEqual(readoutItems(/** @type {any} */ (s), 1, { ...o, ppo2: true }).map((x) => x.key), ['depth', 'ppo2']);
  assert.deepEqual(readoutItems(/** @type {any} */ ({ ...s, ppo2Mbar: [0, 0] }), 1, { ...o, ppo2: true }).map((x) => x.key), ['depth']);
});

test('the Déco layer: stepped from the surface, back to it', () => {
  const x = (/** @type {number} */ s) => s;
  const y = (/** @type {number} */ mm) => mm / 1000;
  // 20 samples, 4 changes: rounded stops, drawn as steps.
  const times = Array.from({ length: 20 }, (_, i) => i * 10);
  const stops = [0, 0, 0, 0, 0, 3000, 3000, 3000, 3000, 6000, 6000, 6000, 6000, 3000, 3000, 3000, 3000, 0, 0, 0];
  const p = decoStopPath(times, stops, x, y);
  assert.ok(p);
  assert.ok(p.edge.startsWith('M0.0,0.0L0.0,0.0'));
  assert.ok(p.edge.includes('L50.0,0.0L50.0,3.0L60.0,3.0'), 'vertical where the stop deepens');
  assert.ok(p.edge.includes('L130.0,6.0L130.0,3.0'), 'vertical where it rises');
  assert.ok(p.edge.endsWith('L170.0,3.0L170.0,0.0L180.0,0.0L190.0,0.0'));
  assert.ok(p.area.endsWith('Z'));
  assert.equal(decoStopPath(times, times.map(() => 0), x, y), null);
});

test('the Déco layer: a continuous ceiling is a plain line, closed at the surface', () => {
  const x = (/** @type {number} */ s) => s;
  const y = (/** @type {number} */ mm) => mm;
  const p = decoStopPath([0, 1, 2, 3], [100, 200, 300, 400], x, y);
  assert.ok(p);
  assert.equal(p.edge, 'M0.0,0.0L0.0,100.0L1.0,200.0L2.0,300.0L3.0,400.0L3.0,0.0');
});

test('bubbles never overlap and stay inside', () => {
  const tops = spreadBubbles([{ y: 100, height: 32 }, { y: 110, height: 19 }, { y: 90, height: 19 }], 4, 0, 400);
  const boxes = tops.map((t, i) => ({ t, b: t + [32, 19, 19][i] })).sort((a, b) => a.t - b.t);
  for (let k = 1; k < boxes.length; k++) assert.ok(boxes[k].t >= boxes[k - 1].b + 4);
  assert.equal(tops[2], 90);
  const low = spreadBubbles([{ y: 390, height: 32 }, { y: 395, height: 19 }], 4, 0, 400);
  assert.ok(Math.max(low[0] + 32, low[1] + 19) <= 400);
  assert.ok(Math.abs(low[0] - low[1]) >= 23);
});

test('a bubble sits south-east of its dot, flipped near the right and bottom edges', () => {
  const chart = { right: 400, bottom: 200, offset: 8 };
  // Below and to the right of the dot.
  assert.deepEqual(bubbleAnchor({ dot: 50, px: 100, height: 20, width: 60 }, chart), { y: 58, left: false });
  // Near the right edge: to its left, still below.
  assert.deepEqual(bubbleAnchor({ dot: 50, px: 350, height: 20, width: 60 }, chart), { y: 58, left: true });
  // Near the bottom: above its dot.
  assert.deepEqual(bubbleAnchor({ dot: 190, px: 100, height: 20, width: 60 }, chart), { y: 162, left: false });
  // Exactly fitting stays south-east.
  assert.deepEqual(bubbleAnchor({ dot: 172, px: 332, height: 20, width: 60 }, chart), { y: 180, left: false });
});
