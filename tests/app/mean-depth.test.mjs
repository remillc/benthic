// The running average depth at the profile's cursor (task 2026-12-21-640, app/src/lib/mean-depth.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runningMeanDepth } from '../../app/src/lib/mean-depth.js';
import { readoutItems } from '../../app/src/lib/profile-readout.js';

test('the average is weighted by time, segment by segment', () => {
  // Down to 20 m in 2 min, 10 min at 20 m, up in 2 min.
  const times = [0, 120, 720, 840];
  const depths = [0, 20000, 20000, 0];
  const mean = runningMeanDepth(times, depths);
  assert.equal(mean[0], 0, 'nothing before any time under water');
  assert.equal(mean[1], 10000, 'the descent: half its depth');
  // 120 s at 10 m on average, then 600 s at 20 m: (1200 + 12000) / 720 s.
  assert.equal(mean[2], Math.floor((120 * 10000 + 600 * 20000 + 360) / 720));
  // The whole dive: (120 × 10 + 600 × 20 + 120 × 10) / 840 = 17,14 m.
  assert.equal(mean[3], Math.floor((120 * 10000 * 2 + 600 * 20000 + 420) / 840));
});

test('the surface is left out, as Subsurface does (fixup_dc_duration)', () => {
  // 60 s at 0,5 m (both ends above 75 cm), then down to 10 m.
  const mean = runningMeanDepth([0, 30, 60, 120], [500, 500, 500, 10000]);
  assert.equal(mean[1], 0);
  assert.equal(mean[2], 0);
  // Only the last minute counts: (500 + 10000) / 2.
  assert.equal(mean[3], 5250);
  // A depth below zero (none recorded) is skipped.
  assert.deepEqual(runningMeanDepth([0, 60, 120], [0, -1, 6000]), [0, 0, 3000]);
});

test('the values bar: « Moy. » right after Profondeur, only when given', () => {
  const t = (/** @type {string} */ k) => ({ 'profile.depth': 'Profondeur', 'profile.meanShort': 'Moy.' })[k] ?? k;
  const o = { t, depth: () => '30 m', temperature: () => '', pressure: () => '', temperatureLabel: '', ppo2: false };
  const samples = /** @type {any} */ ({ timeSeconds: [0, 60], depthMm: [0, 30000], cnsPercent: [-1, 4] });
  assert.deepEqual(readoutItems(samples, 1, { ...o, mean: '21,4 m' }).map((x) => `${x.label} ${x.value}`), ['Profondeur 30 m', 'Moy. 21,4 m', 'profile.cns 4\u00A0%']);
  assert.deepEqual(readoutItems(samples, 1, o).map((x) => x.key), ['depth', 'cns']);
});
