// Several dive computers on one dive (task 2026-12-21-641): the selector's list, the profile drawn, the other computers'
// curves on its clock, and their depth at the cursor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computerProfile, depthAt, namePlace, otherCurves, profileComputers, profileView, shortComputerName } from '../../app/src/lib/profile-computers.js';
import { readoutItems } from '../../app/src/lib/profile-readout.js';
import { LAYERS } from '../../app/src/lib/profile-layers.js';

const vendors = ['Shearwater', 'Heinrichs Weikamp', 'Suunto'];
const samples = (times, depths) => ({ timeSeconds: times, depthMm: depths, cylinder: times.map(() => 0), ppo2Mbar: times.map(() => 0) });
const main = samples([0, 60, 120, 180], [0, 20000, 30000, 0]);
const petrel = samples([0, 60, 120, 180], [0, 19000, 29000, 0]);
const dive = {
  maxDepthMm: 30000,
  meanDepthMm: 18000,
  durationSeconds: 180,
  divemode: 'OC',
  samples: main,
  computerEvents: [{ type: 8, name: 'bookmark', flags: 0, timeSeconds: 60, value: 0 }],
  diveComputers: [
    { model: 'Shearwater Perdix AI', nickname: 'Shearwater Perdix AI', divemode: 'OC', serial: '1', maxDepthMm: 30000, durationSeconds: 180, startSeconds: 0 },
    { model: 'Shearwater Petrel 3', nickname: 'Shearwater Petrel 3', divemode: 'CCR', serial: '2', maxDepthMm: 29000, durationSeconds: 170, startSeconds: 30 },
  ],
  computerProfiles: [null, { events: [], computerEvents: [], samples: petrel }],
};

test('a computer is named without its brand, the longest brand first; a nickname stays whole', () => {
  assert.equal(shortComputerName({ model: 'Shearwater Perdix AI' }, vendors), 'Perdix AI');
  assert.equal(shortComputerName({ model: 'Heinrichs Weikamp OSTC 4' }, [...vendors, 'Heinrichs']), 'OSTC 4');
  assert.equal(shortComputerName({ model: 'Shearwater', nickname: 'Shearwater' }, vendors), 'Shearwater');
  assert.equal(shortComputerName({ model: 'Suunto D5', nickname: 'My wrist' }, vendors), 'My wrist');
  assert.equal(shortComputerName({ model: 'Unknown Thing' }, vendors), 'Unknown Thing');
});

test('the selector lists the main computer first, then the others that have a profile', () => {
  const list = profileComputers(dive, vendors);
  assert.deepEqual(
    list.map((c) => [c.index, c.short, c.main, c.maxDepthMm, c.durationSeconds, c.startSeconds]),
    [
      [0, 'Perdix AI', true, 30000, 180, 0],
      [1, 'Petrel 3', false, 29000, 170, 30],
    ],
  );
  // A computer without samples (entered by hand) is left out: one computer, no selector.
  assert.equal(profileComputers({ ...dive, computerProfiles: [null, { events: [], computerEvents: [], samples: samples([], []) }] }, vendors).length, 1);
  // An older core without computerProfiles: the main computer alone.
  assert.equal(profileComputers({ ...dive, computerProfiles: undefined }, vendors).length, 1);
});

test('another computer changes the profile drawn, never the dive', () => {
  const p = computerProfile(dive, 1);
  assert.equal(p.samples, petrel);
  assert.deepEqual(p.computerEvents, []);
  assert.equal(p.divemode, 'CCR');
  assert.equal(p.maxDepthMm, 29000);
  assert.equal(computerProfile(dive, 0).samples, main);
  assert.equal(computerProfile(dive, 5).samples, main);
  assert.equal(dive.maxDepthMm, 30000);
});

test('the other curves are moved onto the shown computer clock', () => {
  const list = profileComputers(dive, vendors);
  const fromMain = otherCurves(dive, list, 0);
  assert.deepEqual(fromMain.map((c) => [c.index, c.name, c.timeSeconds]), [[1, 'Petrel 3', [30, 90, 150, 210]]]);
  const fromPetrel = otherCurves(dive, list, 1);
  assert.deepEqual(fromPetrel.map((c) => [c.index, c.name, c.timeSeconds]), [[0, 'Perdix AI', [-30, 30, 90, 150]]]);
});

test('a curve depth at a time is read between its samples, none outside it', () => {
  const curve = { timeSeconds: [30, 90, 150, 210], depthMm: [0, 19000, 29000, 0] };
  assert.equal(depthAt(curve, 60), 9500);
  assert.equal(depthAt(curve, 90), 19000);
  assert.equal(depthAt(curve, 210), 0);
  assert.equal(depthAt(curve, 10), null);
  assert.equal(depthAt(curve, 211), null);
  assert.equal(depthAt({ timeSeconds: [0, 0, 10], depthMm: [0, 0, 1000] }, 0), 0);
});

test('the view falls back to the main computer and works out another one mean depth', () => {
  const v0 = profileView(dive, 0, vendors);
  assert.equal(v0.computer, 0);
  assert.equal(v0.meanDepthMm, 18000);
  assert.equal(v0.others.length, 1);
  const v1 = profileView(dive, 1, vendors);
  assert.equal(v1.computer, 1);
  assert.ok(v1.meanDepthMm > 0 && v1.meanDepthMm !== 18000);
  assert.equal(profileView(dive, 7, vendors).computer, 0);
  const single = profileView({ ...dive, diveComputers: dive.diveComputers.slice(0, 1), computerProfiles: [null] }, 1, vendors);
  assert.equal(single.computer, 0);
  assert.deepEqual(single.others, []);
});

test('« Autres ordinateurs » comes after « Déco », and its depths come after « Moy. » in the values bar', () => {
  assert.equal(LAYERS.indexOf('computers'), LAYERS.indexOf('deco') + 1);
  const items = readoutItems(main, 1, {
    t: (k) => k,
    depth: (mm) => `${mm / 1000} m`,
    temperature: () => '',
    pressure: (b) => String(b),
    temperatureLabel: '',
    ppo2: false,
    mean: '10 m',
    others: [{ index: 1, name: 'Petrel 3', value: '19 m' }],
  });
  assert.deepEqual(
    items.map((i) => [i.key, i.label, i.value]),
    [
      ['depth', 'profile.depth', '20 m'],
      ['mean', 'profile.meanShort', '10 m'],
      ['other1', 'Petrel 3', '19 m'],
    ],
  );
});

test('the other computer\'s name never lies over a curve', () => {
  const plot = { left: 40, top: 8, right: 400, bottom: 300 };
  // A curve ending flat at the surface: the name sits under its end, ending 4 px before it.
  const flat = [[300, 100], [350, 20], [400, 20]];
  assert.deepEqual(namePlace({ x: 400, y: 20 }, 40, 12, [flat], plot), { x: 396, y: 20 + 4 + 12 * 0.8 });
  // A curve ending in a steep ascent: under and above the end the ascent crosses the box; the name slides left of it.
  const steep = [[100, 250], [360, 250], [400, 10]];
  const at = namePlace({ x: 400, y: 10 }, 40, 12, [steep], plot);
  assert.ok(at.x < 396, `moved left: ${at.x}`);
  // Its box clears the ascent: at the box's bottom the ascent is right of the box.
  const bottom = at.y + 12 * 0.2;
  const ascentX = 360 + ((250 - bottom) / 240) * 40;
  assert.ok(at.x + 2 <= ascentX, `${at.x} left of ${ascentX}`);
});
