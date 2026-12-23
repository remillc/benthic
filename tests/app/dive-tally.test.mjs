// SPDX-License-Identifier: GPL-2.0
// « 312 plongées depuis 2014 » (task 2026-12-23-660): the highest dive number, since the year of the lowest-numbered dive.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { diveTally } from '../../app/src/lib/dive-tally.js';

const dive = (number, date) => ({ number, date });

test('dives numbered 250 to 312: 312 dives since the year of dive 250', () => {
  const dives = [];
  for (let n = 312; n >= 250; n--) dives.push(dive(n, `${2014 + Math.floor((n - 250) / 10)}-06-01`));
  assert.equal(dives.length, 63);
  assert.deepEqual(diveTally(dives), { total: 312, since: 2014 });
});

test('the year is that of the lowest number, not the earliest date', () => {
  // Dive 250 was logged with a later date than dive 251 (a dive entered by hand afterwards).
  assert.deepEqual(diveTally([dive(251, '2013-02-01'), dive(250, '2015-03-01'), dive(260, '2016-01-01')]), { total: 260, since: 2015 });
});

test('an empty logbook', () => {
  assert.deepEqual(diveTally([]), { total: 0, since: 9999 });
});

test('unnumbered dives: the count of dives, since the earliest year', () => {
  assert.deepEqual(diveTally([dive(0, '2019-01-01'), dive(0, '2017-05-05')]), { total: 2, since: 2017 });
});

test('never fewer dives than the logbook holds', () => {
  assert.deepEqual(diveTally([dive(1, '2020-01-01'), dive(0, '2021-01-01'), dive(0, '2021-02-01')]), { total: 3, since: 2020 });
});

test('the profile pages read the tally', () => {
  const frame = readFileSync(new URL('../../app/src/lib/profile-frame.js', import.meta.url), 'utf8');
  const diver = readFileSync(new URL('../../app/src/pages/ProfileDiver.svelte', import.meta.url), 'utf8');
  assert.match(frame, /diveTally\(book\.dives\)/);
  assert.match(diver, /diveTally\(logbook\.dives\)/);
});
