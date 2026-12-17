// Dives noted by hand, completed by the dive computer (task 2026-12-17-614): which dives are candidates, the pairing day by day
// and in order, the picker's lists, the pairs chosen and the « À vérifier » check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkOf, chosenPairs, leftAlone, mergeCandidates, pickerChoices, planPairs, whenParts } from '../../app/src/lib/noted-merge.js';

/** A dive of the list: `noted` when no computer recorded it. */
const dive = (id, date, { noted = false, minutes = 50, depthM = 20 } = {}) => ({ id, number: id, date, durationSeconds: minutes * 60, maxDepthMm: depthM * 1000, ...(noted ? { noted: true } : {}) });

// Four dives noted on 8 November (with or without a time: the hand's default), four downloaded the same day.
const noted = [dive(41, '2026-11-08T12:00:00', { noted: true }), dive(42, '2026-11-08T12:01:00', { noted: true }), dive(43, '2026-11-08T12:02:00', { noted: true }), dive(44, '2026-11-08T12:03:00', { noted: true })];
const downloaded = [dive(101, '2026-11-08T16:35:00'), dive(102, '2026-11-08T08:05:00'), dive(103, '2026-11-08T14:10:00'), dive(104, '2026-11-08T10:42:00')];

test('the candidates: noted dives from the oldest downloaded day onward, never a dive that came in or one with computer data', () => {
  const older = dive(30, '2026-11-07T09:00:00', { noted: true });
  const logged = dive(31, '2026-11-08T07:00:00');
  const later = dive(50, '2026-11-20T18:00:00', { noted: true });
  const importedNoted = dive(105, '2026-11-08T09:00:00', { noted: true });
  const all = [older, logged, ...noted, later, ...downloaded, importedNoted];
  const { measured, noted: candidates } = mergeCandidates(all, [...downloaded, importedNoted]);
  assert.deepEqual(measured.map((d) => d.id), [102, 104, 103, 101]);
  assert.deepEqual(candidates.map((d) => d.id), [41, 42, 43, 44, 50]);
});

test('nothing is offered without a noted dive, or without a dive that came in with computer data', () => {
  assert.deepEqual(mergeCandidates(downloaded, downloaded), { measured: [], noted: [] });
  assert.deepEqual(mergeCandidates([...noted, ...downloaded], []), { measured: [], noted: [] });
  const hand = dive(200, '2026-11-08T09:00:00', { noted: true });
  assert.deepEqual(mergeCandidates([...noted, hand], [hand]), { measured: [], noted: [] });
});

test('as many noted dives as downloaded ones each day: paired in order, the automatic screen', () => {
  const two = [dive(45, '2026-11-09T12:00:00', { noted: true }), dive(46, '2026-11-09T12:01:00', { noted: true })];
  const more = [dive(106, '2026-11-09T13:40:00'), dive(105, '2026-11-09T09:15:00')];
  const { measured, noted: candidates } = mergeCandidates([...noted, ...two, ...downloaded, ...more], [...downloaded, ...more]);
  const plan = planPairs(measured, candidates);
  assert.equal(plan.automatic, true);
  assert.deepEqual(plan.days.map((d) => d.day), ['2026-11-08', '2026-11-09']);
  assert.deepEqual([...plan.guess], [[102, 41], [104, 42], [103, 43], [101, 44], [105, 45], [106, 46]]);
});

test('unequal counts on a day: the screen where the diver pairs them, from the in-order guesses', () => {
  // 10 November: two downloaded, one noted; 11 November: one downloaded, none noted; two noted later on 20 November.
  const n47 = dive(47, '2026-11-10T12:00:00', { noted: true });
  const n49 = dive(49, '2026-11-20T08:00:00', { noted: true });
  const n50 = dive(50, '2026-11-20T08:01:00', { noted: true });
  const d1 = dive(201, '2026-11-10T09:05:00');
  const d2 = dive(202, '2026-11-10T13:30:00');
  const d3 = dive(203, '2026-11-11T08:50:00');
  const { measured, noted: candidates } = mergeCandidates([n47, n49, n50, d1, d2, d3], [d1, d2, d3]);
  const plan = planPairs(measured, candidates);
  assert.equal(plan.automatic, false);
  assert.deepEqual([...plan.guess], [[201, 47]]);
  assert.deepEqual(plan.days.map((d) => [d.day, d.measured.length, d.noted.length]), [['2026-11-10', 2, 1], ['2026-11-11', 1, 0]]);
  // The picker of the 11 November dive: nothing that day, the 20 November notes under « Autres ».
  const choices = pickerChoices(d3, candidates);
  assert.deepEqual(choices.sameDay, []);
  assert.deepEqual(choices.others.map((d) => d.id), [47, 49, 50]);
  assert.deepEqual(pickerChoices(d1, candidates).sameDay.map((d) => d.id), [47]);
});

test('a forgotten note: the day keeps a noted dive with no downloaded dive (the dashed card)', () => {
  const n47 = dive(47, '2026-11-10T12:00:00', { noted: true });
  const n48 = dive(48, '2026-11-10T12:01:00', { noted: true });
  const d1 = dive(201, '2026-11-10T09:05:00');
  const plan = planPairs([d1], [n47, n48]);
  assert.equal(plan.automatic, false);
  assert.deepEqual(leftAlone(plan.days[0].noted, plan.guess).map((d) => d.id), [48]);
});

test('the pairs chosen: noted first, « Aucune » leaves a dive out, a note chosen twice goes once', () => {
  const choice = new Map([[201, 47], [202, 0], [203, 47], [204, 49]]);
  const measured = [201, 202, 203, 204].map((id) => dive(id, `2026-11-10T0${id - 200}:00:00`));
  assert.deepEqual(chosenPairs(measured, choice), [{ noted: 47, measured: 201 }, { noted: 49, measured: 204 }]);
});

test('« À vérifier » above 30 %: the duration first, then the depth; nothing for a value not noted', () => {
  const measured = dive(1, '2026-11-09T09:15:00', { minutes: 72, depthM: 20 });
  assert.deepEqual(checkOf(dive(2, '2026-11-09T12:00:00', { minutes: 45 }), measured), { kind: 'duration', noted: 2700, measured: 4320 });
  // 30 % exactly is not called out; just above is.
  assert.equal(checkOf(dive(3, '', { minutes: 72, depthM: 14 }), measured), null);
  assert.deepEqual(checkOf(dive(4, '', { minutes: 72, depthM: 13.9 }), measured), { kind: 'depth', noted: 13900, measured: 20000 });
  assert.equal(checkOf({ ...dive(5, ''), durationSeconds: 0, maxDepthMm: 0 }, measured), null);
  assert.equal(checkOf(dive(6, '', { minutes: 60, depthM: 18 }), measured), null);
});

test('« Autres plongées notées à la main »: the three closest in time, before or after, and the one chosen even when farther', () => {
  const d = dive(301, '2026-11-15T09:00:00');
  const far = [
    dive(60, '2026-11-01T09:00:00', { noted: true }),
    dive(61, '2026-11-13T09:00:00', { noted: true }),
    dive(62, '2026-11-14T20:00:00', { noted: true }),
    dive(63, '2026-11-16T08:00:00', { noted: true }),
    dive(64, '2026-11-28T09:00:00', { noted: true }),
    dive(65, '2026-11-15T12:00:00', { noted: true }),
  ];
  const choices = pickerChoices(d, far);
  assert.deepEqual(choices.sameDay.map((n) => n.id), [65]);
  assert.deepEqual(choices.others.map((n) => n.id), [61, 62, 63]);
  assert.deepEqual(pickerChoices(d, far, 64).others.map((n) => n.id), [61, 62, 63, 64]);
  // A noted dive with no date (none can be made today) comes last and breaks nothing.
  assert.deepEqual(pickerChoices(d, [...far, dive(66, '', { noted: true })]).others.map((n) => n.id), [61, 62, 63]);
});

test('the date and time as the mock-ups draw them: the parts of « 2026-11-08 » and « 8 h 05 »', () => {
  assert.deepEqual(whenParts('2026-11-08T08:05:00'), { y: '2026', m: '11', d: '08', h: '8', hh: '08', mm: '05', h12: '8', ampm: 'AM' });
  assert.deepEqual(whenParts('2026-11-08T13:30:00'), { y: '2026', m: '11', d: '08', h: '13', hh: '13', mm: '30', h12: '1', ampm: 'PM' });
  assert.equal(whenParts('2026-11-08T00:10:00').h12, '12');
});

test('a file shared from another app offers the merge as an import from the logbook does', async () => {
  const { readFileSync } = await import('node:fs');
  const link = readFileSync(new URL('../../app/src/lib/open-link.js', import.meta.url), 'utf8');
  assert.match(link, /imported: async \([^)]*\) => \{\s*const view = await freshView\('logbook'\);\s*await afterImport\(/);
});
