// The profile's rebreather layers (task 2026-12-21-638): « Cellules O₂ », « Consigne » and the ppO₂ scale's labels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CELL_LOOKS, cellReadout, cellSeries, hasSetpoint, heldSetpoints, ppo2Ticks, ppo2Top, setpointLabelAt, setpointText, setpointValues } from '../../app/src/lib/profile-o2.js';
import { readoutItems } from '../../app/src/lib/profile-readout.js';

const number = (v, d) => v.toFixed(d).replace('.', ',');

test('each cell that reported has a curve, named after its place, told apart by colour and line style', () => {
  const samples = { o2SensorMbar: [[1300, 1310], null, [0, 1220], [1280, 1290]] };
  const cells = cellSeries(/** @type {any} */ (samples));
  assert.deepEqual(
    cells.map((c) => [c.name, c.colour, c.style]),
    [
      ['C1', 1, 'solid'],
      ['C3', 3, 'dotted'],
      ['C4', 4, 'dashdot'],
    ],
  );
  // Never colour alone: no two looks alike among the six cells a computer can have.
  assert.equal(new Set(CELL_LOOKS.map((l) => `${l.colour}${l.style}`)).size, CELL_LOOKS.length);
  assert.deepEqual(cellSeries(/** @type {any} */ ({ o2SensorMbar: null })), []);
  assert.deepEqual(cellSeries(/** @type {any} */ ({ o2SensorMbar: [[0, 0]] })), []);
});

test('Consigne only on a closed-circuit dive with logged setpoints', () => {
  assert.equal(hasSetpoint(/** @type {any} */ ({ setpointMbar: [0, 1300] }), 'CCR'), true);
  assert.equal(hasSetpoint(/** @type {any} */ ({ setpointMbar: [0, 1300] }), 'PSCR'), false);
  assert.equal(hasSetpoint(/** @type {any} */ ({ setpointMbar: null }), 'CCR'), false);
  assert.equal(hasSetpoint(/** @type {any} */ ({ setpointMbar: [0, 0] }), 'CCR'), false);
});

test('a setpoint holds until the next one; the label goes to the longest stretch', () => {
  const held = heldSetpoints([0, 700, 0, 1300, 0, 0, 0, 700]);
  assert.deepEqual(held, [0, 700, 700, 1300, 1300, 1300, 1300, 700]);
  const times = [0, 10, 20, 30, 40, 50, 300, 310];
  assert.deepEqual(setpointLabelAt(times, held), { index: 3, mbar: 1300 });
  assert.equal(setpointLabelAt([0, 10], [0, 0]), null);
  assert.equal(setpointText(1300, number), '1,3');
  assert.equal(setpointText(1250, number), '1,25');
  assert.deepEqual(setpointValues([0, 700, 1300, 1300]), [0.7, 1.3]);
});

test('the ppO₂ scale tops at 1.6 bar, higher when a value is', () => {
  assert.equal(ppo2Top([[1290, 1400], null]), 1.6);
  assert.equal(ppo2Top([[1290], [1710]]), 1.8);
  assert.equal(ppo2Top([]), 1.6);
});

test('the ppO₂ labels keep away from the setpoints, where the cells sit', () => {
  // A 1.3 setpoint (bureau-profil-couche-cellules: 1,6 · 1,0 · 0,6).
  assert.deepEqual(ppo2Ticks(1.6, [1.3]).slice(0, 3), [1.6, 1.0, 0.6]);
  for (const v of ppo2Ticks(1.6, [1.3, 0.7])) if (v !== 1.6) assert.ok(Math.abs(v - 1.3) >= 0.2 && Math.abs(v - 0.7) >= 0.2, String(v));
  // No setpoint (open circuit): every 0.4 bar from the top.
  assert.deepEqual(ppo2Ticks(1.6, []), [1.6, 1.2, 0.8, 0.4, 0]);
});

test('the bar reads « Cellules C1 1,30 · C2 1,33 » and « Consigne 1,3 » after the ppO₂', () => {
  const cells = cellSeries(/** @type {any} */ ({ o2SensorMbar: [[1300], [1330], [0]] }));
  const parts = cellReadout(cells, 0, (bar) => number(bar, 2));
  assert.deepEqual(parts, [
    { name: 'C1', colour: 1, value: '1,30' },
    { name: 'C2', colour: 2, value: '1,33' },
  ]);
  const t = (/** @type {string} */ key) => ({ 'profile.ppo2': 'ppO₂', 'profile.cells': 'Cellules', 'profile.setpoint': 'Consigne', 'profile.depth': 'Profondeur' })[key] ?? key;
  const samples = /** @type {any} */ ({ depthMm: [30000], ppo2Mbar: [1290] });
  const items = readoutItems(samples, 0, { t, depth: () => '30 m', temperature: () => '', pressure: (bar) => number(bar, 2), temperatureLabel: '', ppo2: true, cells: parts, setpoint: '1,3' });
  assert.deepEqual(
    items.map((i) => [i.key, i.label, i.value]),
    [
      ['depth', 'Profondeur', '30 m'],
      ['ppo2', 'ppO₂', '1,29'],
      ['cells', 'Cellules', 'C1 1,30 · C2 1,33'],
      ['setpoint', 'Consigne', '1,3'],
    ],
  );
  // Layers off: neither.
  assert.deepEqual(
    readoutItems(samples, 0, { t, depth: () => '30 m', temperature: () => '', pressure: (bar) => number(bar, 2), temperatureLabel: '', ppo2: false }).map((i) => i.key),
    ['depth'],
  );
});
