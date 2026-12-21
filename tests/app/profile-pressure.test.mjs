// The profile's « Pression » layer (task 2026-12-21-636, app/src/lib/profile-pressure.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cylinderNames, pressureAxis, pressureLabelPlaces, pressureReadout, pressureSeries } from '../../app/src/lib/profile-pressure.js';
import { readoutItems } from '../../app/src/lib/profile-readout.js';

const numbered = (/** @type {number} */ n) => `Bouteille ${n}`;
const PSI = 68.947572932;

test('cylinder names: the dive sheet tile titles, roles on a rebreather, numbered when two read alike', () => {
  const oc = [
    { kind: 'cylinder', indexes: [0], title: 'Air', parts: [] },
    { kind: 'cylinder', indexes: [1], title: 'Nitrox 50', parts: [] },
  ];
  assert.deepEqual(cylinderNames(2, oc, numbered), ['Air', 'Nitrox 50']);
  const twins = [
    { kind: 'cylinder', indexes: [0], title: 'Air', parts: [] },
    { kind: 'cylinder', indexes: [1], title: 'Air', parts: [] },
  ];
  assert.deepEqual(cylinderNames(2, twins, numbered), ['Bouteille 1', 'Bouteille 2']);
  const ccr = [
    { kind: 'ccr', indexes: [1, 0], title: 'Recycleur', parts: [{ title: 'Oxygène', card: { index: 1 } }, { title: 'Diluant', card: { index: 0 } }] },
    { kind: 'cylinder', indexes: [2], title: 'Secours', parts: [] },
  ];
  assert.deepEqual(cylinderNames(3, ccr, numbered), ['Diluant', 'Oxygène', 'Secours']);
  // Freedive: no tiles, the numbers.
  assert.deepEqual(cylinderNames(1, [], numbered), ['Bouteille 1']);
});

test('series: only the cylinders with one, in cylinder order, solid then dashed then dotted', () => {
  const samples = /** @type {any} */ ({ cylinderPressureMbar: [[200000, 150000], null, [0, 0], [210000, 205000], [100000, 90000], [5, 4]] });
  const list = pressureSeries(samples, ['A', 'B', 'C', 'D', 'E', 'F']);
  assert.deepEqual(list.map((s) => [s.cylinder, s.name, s.style]), [[0, 'A', 'solid'], [3, 'D', 'dashed'], [4, 'E', 'dotted'], [5, 'F', 'solid']]);
  assert.deepEqual(pressureSeries(/** @type {any} */ ({ cylinderPressureMbar: null }), []), []);
  assert.deepEqual(pressureSeries(/** @type {any} */ ({}), []), [], 'an older core without the field');
});

test('axis in psi: 0 at the bottom, 1000 psi steps, the highest pressure a tenth under the top', () => {
  const series = /** @type {any} */ ([{ mbar: [3000 * PSI, 1690 * PSI] }, { mbar: [2900 * PSI] }]);
  const axis = pressureAxis(series, 'psi', 700, 'psi');
  assert.ok(axis);
  assert.ok(Math.abs(axis.topMbar - 3300 * PSI) < 1);
  assert.deepEqual(axis.ticks.map((x) => x.label), ['0\u00A0psi', '1000', '2000', '3000']);
  assert.ok(Math.abs(axis.ticks[3].mbar - 3000 * PSI) < 1e-6);
});

test('axis in bar: 50 bar steps, wider when the scale is short', () => {
  const series = /** @type {any} */ ([{ mbar: [232000, 50000] }]);
  const tall = pressureAxis(series, 'bar', 400, 'bar');
  assert.deepEqual(tall?.ticks.map((x) => x.label), ['0\u00A0bar', '50', '100', '150', '200', '250']);
  // 255 bar over 60 px: 50 bar would be 11.8 px apart; 100 bar, 23.5 px.
  const short = pressureAxis(series, 'bar', 60, 'bar');
  assert.deepEqual(short?.ticks.map((x) => x.label), ['0\u00A0bar', '100', '200']);
  assert.equal(pressureAxis(/** @type {any} */ ([{ mbar: [0, 0] }]), 'bar', 100, 'bar'), null);
});

test('readout: one item per cylinder with a value at the cursor, after the temperature and before the ppO₂', () => {
  const series = /** @type {any} */ ([
    { cylinder: 0, name: 'Air', mbar: [200000, 116500] },
    { cylinder: 2, name: 'Nitrox 50', mbar: [206800, 0] },
  ]);
  const format = (/** @type {number} */ mbar) => `${Math.round(mbar / PSI)} psi`;
  assert.deepEqual(pressureReadout(series, 0, format).map((x) => `${x.key} ${x.label} ${x.value}`), ['pressure0 Air 2901 psi', 'pressure2 Nitrox 50 2999 psi']);
  const pressures = pressureReadout(series, 1, format);
  assert.deepEqual(pressures.map((x) => x.label), ['Air'], 'no value there: left out');
  const samples = /** @type {any} */ ({ timeSeconds: [0, 60], depthMm: [0, 19507], ppo2Mbar: [210, 1270], temperatureMk: [0, 278950], ndlSeconds: null, cnsPercent: null });
  const texts = /** @type {Record<string, string>} */ ({ 'profile.depth': 'Profondeur', 'profile.ppo2': 'ppO₂' });
  const items = readoutItems(samples, 1, {
    t: (k) => texts[k],
    depth: () => '64 ft',
    temperature: () => '5,8 °C',
    pressure: (bar) => bar.toFixed(2),
    temperatureLabel: 'Température',
    ppo2: true,
    pressures,
  });
  assert.deepEqual(items.map((x) => x.key), ['depth', 'temperature', 'pressure0', 'ppo2']);
});

test('curve names: just above the line, under it along the top, never overlapping', () => {
  const size = 10;
  const [a] = pressureLabelPlaces([100], 6, 200, size);
  assert.equal(a, 100 - 4 - size + size * 0.8, 'baseline 6 px above the line');
  const [b] = pressureLabelPlaces([8], 6, 200, size);
  assert.ok(b > 8, 'along the top: under the line');
  const [c, d] = pressureLabelPlaces([100, 103], 6, 200, size);
  assert.ok(Math.abs(c - d) >= size + 2, 'two names apart');
  assert.ok(c < 100 && d - size > 103, 'ends close together: the upper name above its line, the lower one under its own');
  const [e, f] = pressureLabelPlaces([199, 199], 6, 200, size);
  assert.ok(e <= 200 && f <= 200 && Math.abs(e - f) >= size + 2, 'kept above the bottom');
});
