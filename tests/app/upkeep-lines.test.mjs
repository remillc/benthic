// SPDX-License-Identifier: GPL-2.0
// The two lines under « Entretien » (task 2026-11-29-429): the most overdue piece in red with its delay, « et n autres »,
// then what comes up soon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { upkeepLines, daysLate } from '../../app/src/lib/upkeep-lines.js';

const late = (gearId, since) => ({ item: { gearId }, status: 'overdue', overdueSince: since });
const soon = (gearId) => ({ item: { gearId }, status: 'soon' });
const names = { a: 'AL80 jaune', b: 'Apeks XTX50', c: 'Veste' };
const nameOf = (id) => names[id];
const today = '2026-11-29';
// The text keeps a number and its unit together with a no-break space.
const plain = (lines) => Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, v.replace(/[  ]/g, ' ')]));

test('one overdue piece: its name and its delay in days, then the others coming up', () => {
  const lines = plain(upkeepLines({ overdue: [late('a', '2026-10-14')], soon: [soon('b')] }, nameOf, { today }));
  assert.equal(lines.late, 'AL80 jaune · en retard de 46 jours');
  assert.equal(lines.soon, '1 autre bientôt');
  assert.equal(plain(upkeepLines({ overdue: [late('a', '2026-10-14')], soon: [soon('b')] }, nameOf, { today, long: true })).soon, '1 autre dans les 60 prochains jours');
});

test('several overdue: the most overdue, then « et n autres »', () => {
  const lines = plain(upkeepLines({ overdue: [late('b', '2026-11-20'), late('a', '2026-10-14'), late('c', '2026-11-28')], soon: [] }, nameOf, { today }));
  assert.equal(lines.late, 'AL80 jaune · en retard de 46 jours · et 2 autres');
  assert.equal(lines.soon, '');
});

test('a day late is singular, a count reached today has no days, nothing overdue leaves the first line empty', () => {
  assert.equal(plain(upkeepLines({ overdue: [late('a', '2026-11-28')], soon: [] }, nameOf, { today })).late, 'AL80 jaune · en retard de 1 jour');
  assert.equal(plain(upkeepLines({ overdue: [late('a', today)], soon: [] }, nameOf, { today })).late, 'AL80 jaune · en retard');
  const only = plain(upkeepLines({ overdue: [], soon: [soon('a'), soon('b')] }, nameOf, { today }));
  assert.deepEqual(only, { late: '', soon: '2 bientôt' });
  assert.equal(plain(upkeepLines({ overdue: [], soon: [soon('a')] }, nameOf, { today, long: true })).soon, '1 dans les 60 prochains jours');
  assert.equal(daysLate({ overdueSince: null }, today), 0);
});
