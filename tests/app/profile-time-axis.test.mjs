// The time axis of the dive profile: the plot ends at the exit, the ticks on round minutes inside it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profileTimeAxis } from '../../app/src/lib/profile-time-axis.js';

/** About the axis font (11 px): 6.5 px a character. */
const labelWidth = (/** @type {string} */ text) => text.length * 6.5;
const axis = (minutes, plotWidth, everyUnit = false, rightRoom = 18) =>
  profileTimeAxis({ seconds: minutes * 60, plotWidth, rightRoom, everyUnit, unit: 'min', labelWidth });
const labels = (a) => a.list.filter((t) => t.label).map((t) => t.label.replace(/ /g, ' '));

test('the plot ends at the exit, not at the next round tick', () => {
  // Christian's two cases: a 67-minute dive on the tablet, a 41-minute dive on a phone.
  const tablet = axis(67, 700);
  assert.equal(tablet.axisSeconds, 67 * 60);
  assert.deepEqual(labels(tablet), ['0', '20', '40', '60 min']);
  assert.ok(tablet.list.every((t) => t.m <= 67));
  const phone = axis(41, 342);
  assert.equal(phone.axisSeconds, 41 * 60);
  assert.deepEqual(labels(phone), ['0', '20', '40 min']);
  assert.equal(phone.list[phone.list.length - 1].m, 40);
});

test('the mock-up: an 82:50 dive ends at 82:50 with « 80 min » inside the plot', () => {
  const a = profileTimeAxis({ seconds: 4970, plotWidth: 300, rightRoom: 28, everyUnit: false, unit: 'min', labelWidth });
  assert.equal(a.axisSeconds, 4970);
  assert.deepEqual(labels(a), ['0', '20', '40', '60', '80 min']);
  assert.deepEqual(a.list.filter((t) => !t.major).map((t) => t.m), [10, 30, 50, 70]);
});

test('no tick past the exit, minor ticks halfway', () => {
  for (const minutes of [3, 7.5, 12, 25, 39.9, 41, 67, 78, 190, 300]) {
    for (const everyUnit of [false, true]) {
      const a = axis(minutes, 342, everyUnit);
      assert.ok(a.list.every((t) => t.m <= minutes + 1e-9), `${minutes} min`);
      assert.ok(a.list.every((t, i) => t.major === (i % 2 === 0)));
      assert.ok(a.list.every((t, i) => Math.abs(t.m - (i * a.step) / 2) < 1e-9));
    }
  }
});

test('the usual steps: 20, 10 or 5 min on phone and tablet, 10 or 5 min on the desktop, 1 under 5 min', () => {
  assert.equal(axis(78, 700).step, 20);
  assert.equal(axis(25, 700).step, 10);
  assert.equal(axis(12, 700).step, 5);
  assert.equal(axis(3, 700).step, 1);
  assert.equal(axis(78, 900, true).step, 10);
  assert.equal(axis(12, 900, true).step, 5);
  assert.deepEqual(labels(axis(12, 900, true)), ['0 min', '5 min', '10 min']);
  assert.deepEqual(labels(axis(3, 700)), ['0', '1', '2', '3 min']);
});

test('a wider step when the labels would come closer than 12 px', () => {
  const a = axis(300, 320);
  const px = (320 * a.step) / 300;
  assert.ok(px >= labelWidth(`${a.lastMajor} min`) + 12, `step ${a.step}`);
  assert.ok(a.step > 20);
});

test('the last label never crosses the chart\'s right edge', () => {
  // A 60:12 dive on a phone: « 60 min » would be centred 1 px before the plot's end, its right half (19.5 px) past
  // the 18 px margin; the tick stays, its label goes and the unit moves to « 40 min ».
  const a = axis(60.2, 342);
  assert.deepEqual(labels(a), ['0', '20', '40 min']);
  assert.equal(a.lastMajor, 40);
  assert.ok(a.list.some((t) => t.m === 60 && t.major && !t.label));
  // With the room, it stays.
  assert.deepEqual(labels(axis(62, 342)), ['0', '20', '40', '60 min']);
  for (const minutes of [20.2, 40.3, 60.1, 80.4, 100, 120.2]) {
    for (const [w, room, every] of [[342, 18, false], [342, 28, false], [700, 18, false], [900, 18, true]]) {
      const b = profileTimeAxis({ seconds: minutes * 60, plotWidth: w, rightRoom: room, everyUnit: every, unit: 'min', labelWidth });
      for (const t of b.list.filter((t) => t.label)) {
        const right = (w * t.m * 60) / b.axisSeconds + labelWidth(t.label) / 2;
        assert.ok(right <= w + room + 1e-9, `${minutes} min, ${w} px: « ${t.label} » ends at ${right}`);
      }
    }
  }
});
