// The dive computer's events on the profile (task 2026-12-21-639): what is drawn, where, how long, grouped, and in words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_KINDS, ascentRate, depthAt, eventBadgeIndex, eventKind, eventText, eventsAt, groupEvents, profileEvents, redStretches, stretchPath } from '../../app/src/lib/profile-events.js';

// A dive of 10 minutes, a sample a minute: down to 30 m at 3 min, up to 6 m at 8 min, out at 10 min.
const samples = {
  timeSeconds: [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600],
  depthMm: [0, 10000, 20000, 30000, 30000, 24000, 18000, 12000, 6000, 3000, 0],
};
const ev = (type, name, timeSeconds, flags = 0, value = 0, extra = {}) => ({ type, name, flags, timeSeconds, value, ...extra });

test('each kind of event has its own icon; alerts are told apart by kind, not by colour alone', () => {
  assert.equal(eventKind(ev(8, 'bookmark', 0)), 'bookmark');
  assert.equal(eventKind(ev(25, 'gaschange', 0)), 'gas');
  assert.equal(eventKind(ev(3, 'ascent', 0)), 'ascent');
  assert.equal(eventKind(ev(26, 'Ascent speed critical', 0)), 'ascent');
  assert.equal(eventKind(ev(0, 'Speed Alarm', 0)), 'ascent');
  assert.equal(eventKind(ev(7, 'violation', 0)), 'violation');
  assert.equal(eventKind(ev(0, 'Safety Stop Violation', 0)), 'violation');
  assert.equal(eventKind(ev(20, 'pO₂', 0)), 'ppo2');
  assert.equal(eventKind(ev(26, 'Low battery', 0)), 'battery');
  assert.equal(eventKind(ev(10, 'safety stop', 0)), 'safetyStop');
  assert.equal(eventKind(ev(1, 'deco stop', 0)), 'deco');
  // Task 2026-12-24-672: remaining gas time has the RBT icon (a cylinder with « ! »), no longer the clock of dive time.
  assert.equal(eventKind(ev(0, 'RGT Alert', 0)), 'rbt');
  assert.equal(eventKind(ev(0, 'depth alarm', 0)), 'depth');
  // Task 2026-12-24-672: the no-deco limit has its own icon (an hourglass), no longer « i ».
  assert.equal(eventKind(ev(26, 'Approaching NDL', 0)), 'ndl');
  // The setpoint changes belong to the « Consigne » layer.
  assert.equal(eventKind(ev(20, 'SP change', 0)), null);
  for (const k of ['ascent', 'violation', 'ppo2', 'battery']) assert.equal(EVENT_KINDS[k].alert, true, k);
  for (const k of ['bookmark', 'gas', 'safetyStop']) assert.equal(EVENT_KINDS[k].alert, false, k);
});

test('every libdivecomputer event type has the icon of icones-graphique (task 2026-12-24-672)', () => {
  // [type, Subsurface's name (core/libdivecomputer.cpp, get_event_name), icon, alert]
  const table = [
    [8, 'bookmark', 'eventBookmark', false],
    [11, 'gaschange', 'eventCylinder', false],
    [25, 'gaschange', 'eventCylinder', false],
    [3, 'ascent', 'eventAscent', true],
    [20, 'pO₂', 'eventExclaim', true],
    [0, 'battery', 'eventBattery', true],
    [10, 'safety stop', 'eventSafetyStop', false],
    [12, 'safety stop (voluntary)', 'eventSafetyStop', false],
    [13, 'safety stop (mandatory)', 'eventSafetyStop', false],
    [14, 'deepstop', 'eventDeepStop', false],
    [7, 'violation', 'eventMissedStop', true],
    [26, 'Deco stop missed', 'eventMissedStop', true],
    [4, 'ceiling', 'eventCeiling', true],
    [15, 'ceiling (safety stop)', 'eventCeiling', true],
    [26, 'NDL reached', 'eventNdl', true],
    [18, 'maxdepth', 'eventDepth', true],
    [17, 'divetime', 'eventClock', true],
    [2, 'rbt', 'eventRbt', true],
    [21, 'airtime', 'eventRbt', true],
    [19, 'OLF', 'eventGauge', true],
    [26, 'CNS warning', 'eventGauge', true],
    [6, 'transmitter', 'eventSignal', true],
    [5, 'workload', 'eventWorkload', true],
    [23, 'heading', 'eventHeading', false],
    [9, 'surface', 'eventSurface', false],
    [26, 'Something new', 'eventInfo', false],
  ];
  for (const [type, name, icon, alert] of table) {
    const look = EVENT_KINDS[eventKind(ev(type, name, 0))];
    assert.deepEqual([look.icon, look.alert], [icon, alert], name);
  }
  // An unknown type: « i », and its bubble shows the computer's own name.
  const [m] = profileEvents([ev(26, 'Something new', 120)], samples);
  assert.equal(m.icon, 'eventInfo');
  assert.equal(eventText(m, { t: (k) => k, depth: String, ppo2: String, minutes: String, times: samples.timeSeconds, depths: samples.depthMm, cylinders: [] }).title, 'Something new');
});

test('a mark sits at its time on the depth curve; a begin and its end make one event that lasts', () => {
  const marks = profileEvents(
    [
      ev(8, 'bookmark', 90),
      ev(3, 'ascent', 300, 1),
      ev(3, 'ascent', 420, 2),
      ev(25, 'gaschange', 360, 3, 50, { cylinder: 2 }),
    ],
    samples,
  );
  assert.deepEqual(
    marks.map((m) => [m.kind, m.timeSeconds, Math.round(m.depthMm), m.durationSeconds]),
    [
      ['bookmark', 90, 15000, 0],
      ['ascent', 300, 24000, 120],
      // A gas change's flags hold its cylinder, never a begin or an end.
      ['gas', 360, 18000, 0],
    ],
  );
  assert.deepEqual(redStretches(marks), [{ key: marks[1].key, start: 300, end: 420 }]);
});

test('the mark of an alert that lasts sits in the middle of its red stretch; the others at their event', () => {
  const marks = profileEvents([ev(8, 'bookmark', 90), ev(3, 'ascent', 300, 1), ev(3, 'ascent', 420, 2)], samples);
  assert.deepEqual(
    marks.map((m) => [m.kind, m.drawSeconds, Math.round(m.drawDepthMm)]),
    [
      ['bookmark', 90, 15000],
      // From 300 s (24 m) to 420 s (12 m): drawn at 360 s, 18 m; the event keeps its own time for its words.
      ['ascent', 360, 18000],
    ],
  );
  assert.equal(marks[1].timeSeconds, 300);
  const groups = groupEvents(marks, (s) => s, 20);
  assert.deepEqual(
    groups.map((g) => [g.timeSeconds, Math.round(g.depthMm)]),
    [
      [90, 15000],
      [360, 18000],
    ],
  );
});

test('what Subsurface leaves out is left out', () => {
  const marks = profileEvents(
    [
      // The first gas, at the start, and a switch at the surface.
      ev(25, 'gaschange', 0, 1),
      ev(25, 'gaschange', 600, 2),
      // Surface events within 30 s of either end.
      ev(9, 'surface', 20),
      ev(9, 'surface', 580),
      // The computer's bookkeeping (severity « state »).
      ev(26, 'Alert timed out', 200, 4),
      ev(20, 'SP change', 100, 0, 1300),
      // After the last sample.
      ev(8, 'bookmark', 700),
    ],
    samples,
  );
  assert.deepEqual(marks, []);
  // A dive entered by hand: no events, nothing drawn.
  assert.deepEqual(profileEvents([], samples), []);
  assert.deepEqual(profileEvents(undefined, samples), []);
  assert.deepEqual(profileEvents([ev(8, 'bookmark', 60)], { timeSeconds: [], depthMm: [] }), []);
});

test('the severity makes an alert of the computer’s own words', () => {
  // Task 2026-12-24-672: « Approaching NDL » is now the no-deco limit kind, an alert by its kind; « Odd news » (severity info)
  // stays « i » in near-black.
  const marks = profileEvents([ev(26, 'Odd news', 120, 8), ev(26, 'Deco required', 180, 12), ev(26, 'Odd thing', 240, 12)], samples);
  assert.deepEqual(
    marks.map((m) => [m.kind, m.alert]),
    [
      ['other', false],
      ['deco', false],
      ['other', true],
    ],
  );
});

test('the depth between two samples is interpolated; the stretch follows the curve', () => {
  assert.equal(depthAt(samples.timeSeconds, samples.depthMm, 30), 5000);
  assert.equal(depthAt(samples.timeSeconds, samples.depthMm, -5), 0);
  assert.equal(depthAt(samples.timeSeconds, samples.depthMm, 900), 0);
  const d = stretchPath(samples.timeSeconds, samples.depthMm, 270, 330, (s) => s, (mm) => mm / 1000);
  assert.equal(d, 'M270.0,27.0L300.0,24.0L330.0,21.0');
});

test('marks closer than the gap become one group at its first event', () => {
  const marks = profileEvents([ev(8, 'bookmark', 60), ev(3, 'ascent', 70), ev(8, 'bookmark', 75), ev(8, 'bookmark', 300)], samples);
  const groups = groupEvents(marks, (s) => s, 20);
  assert.deepEqual(
    groups.map((g) => [g.timeSeconds, g.marks.length, g.alert]),
    [
      [60, 3, true],
      [300, 1, false],
    ],
  );
  // Wider on the screen: each mark on its own.
  assert.equal(groupEvents(marks, (s) => s * 10, 20).length, 4);
});

test('the events at the cursor: within its stretch or near its time, alerts first', () => {
  const marks = profileEvents([ev(8, 'bookmark', 330), ev(3, 'ascent', 300, 1), ev(3, 'ascent', 420, 2)], samples);
  assert.deepEqual(
    eventsAt(marks, 330, 5).map((m) => m.kind),
    ['ascent', 'bookmark'],
  );
  assert.deepEqual(
    eventsAt(marks, 400, 5).map((m) => m.kind),
    ['ascent'],
  );
  assert.deepEqual(eventsAt(marks, 500, 5), []);
});

test('an event in words: name, value and how long', () => {
  const t = (key, p = {}) =>
    ({
      'profile.event.ascent': 'Remontée trop rapide',
      'profile.event.gas': 'Changement de gaz',
      'profile.event.mode': 'Changement de mode',
      'profile.event.ppo2': 'ppO₂ hors limites',
      'profile.event.bookmark': 'Signet',
      'profile.event.rate': `${p.depth}/min`,
      'profile.event.during': `pendant ${p.duration}`,
      'profile.ppo2': 'ppO₂',
      'detail.modes.OC': 'Circuit ouvert',
      'gas.air': 'Air',
    })[key] ?? key;
  const o = {
    t,
    depth: (mm) => `${Math.round(mm / 1000)} m`,
    ppo2: (bar) => bar.toFixed(2).replace('.', ','),
    minutes: (s) => `${Math.round(s / 60)} min`,
    times: samples.timeSeconds,
    depths: samples.depthMm,
    ppo2Mbar: [0, 0, 0, 0, 0, 0, 1650, 0, 0, 0, 0],
    cylinders: [{ gas: 'air' }, { gas: 'EAN50' }],
  };
  const [ascent, gas, unknownGas, mode, ppo2, odd, bookmark] = profileEvents(
    [
      ev(3, 'ascent', 300, 1),
      ev(3, 'ascent', 420, 2),
      ev(25, 'gaschange', 330, 2, 50, { cylinder: 1 }),
      ev(25, 'gaschange', 340, 0, 21 + (35 << 16), { cylinder: -1 }),
      ev(0, 'modechange', 350, 0, 0),
      ev(20, 'pO₂', 360, 0),
      ev(26, 'Odd thing', 370, 12, 7),
      ev(8, 'bookmark', 380, 0, 3),
    ],
    samples,
  );
  // 12 m in 2 min.
  assert.equal(ascentRate(samples.timeSeconds, samples.depthMm, ascent), 6000);
  assert.deepEqual(eventText(ascent, o), { title: 'Remontée trop rapide', value: '6 m/min', during: 'pendant 2 min' });
  assert.deepEqual(eventText(gas, o), { title: 'Changement de gaz', value: 'EAN50', during: '' });
  assert.equal(eventText(unknownGas, o).value, '21/35');
  assert.equal(eventText(mode, o).value, 'Circuit ouvert');
  assert.equal(eventText(ppo2, o).value, 'ppO₂ 1,65');
  // The computer's own words and raw value, as Subsurface shows them.
  assert.deepEqual(eventText(odd, o), { title: 'Odd thing', value: '7', during: '' });
  assert.equal(eventText(bookmark, o).value, '');
});

test('the event badge goes between the diver’s values and the computer’s', () => {
  assert.equal(eventBadgeIndex([{ key: 'depth' }, { key: 'temperature' }, { key: 'ndl' }, { key: 'cns' }]), 2);
  assert.equal(eventBadgeIndex([{ key: 'depth' }, { key: 'deco' }, { key: 'stop' }]), 1);
  assert.equal(eventBadgeIndex([{ key: 'depth' }]), 1);
});

test('the first gas change in the first minute is the start gas, a later one a change', () => {
  // Dive 1387: « Air » a few seconds after the first sample, about 1.5 m down, is the gas the dive starts on.
  assert.deepEqual(profileEvents([ev(25, 'gaschange', 20, 1)], samples), []);
  // The same gas change after the first minute is a change; so is a second one in the first minute.
  assert.deepEqual(profileEvents([ev(25, 'gaschange', 90, 1)], samples).map((m) => m.timeSeconds), [90]);
  assert.deepEqual(profileEvents([ev(25, 'gaschange', 20, 1), ev(25, 'gaschange', 50, 2)], samples).map((m) => m.timeSeconds), [50]);
});
