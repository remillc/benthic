// SPDX-License-Identifier: GPL-2.0
// The planner's time axis (task 2026-12-04-496): a tick every 10 minutes, « 0 » first, the unit on the last label.
import test from 'node:test';
import assert from 'node:assert/strict';
import { timeAxis } from '../../app/src/lib/plan-profile.js';

test('61 minutes: ticks 0 to 60, unit on the last label', () => {
  const axis = timeAxis(61 * 60, 'min');
  assert.deepEqual(axis.map((a) => a.text), ['0', '10', '20', '30', '40', '50', '60 min']);
  assert.equal(axis[0].edge, 'start');
  assert.equal(axis[6].edge, 'end');
  assert.ok(Math.abs(axis[6].left - (3600 / 3660) * 100) < 1e-9);
});

test('48 minutes ends at 40 min', () => {
  assert.equal(timeAxis(48 * 60, 'min').at(-1).text, '40 min');
});

test('a long plan drops every other label but keeps « 0 »', () => {
  const axis = timeAxis(120 * 60, 'min');
  assert.equal(axis.length, 13);
  assert.equal(axis[0].text, '0');
  assert.equal(axis[1].text, '');
  assert.equal(axis[2].text, '20');
  assert.equal(axis.at(-1).text, '120 min');
});
