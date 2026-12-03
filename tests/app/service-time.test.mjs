// Years of service on a retired piece (task 2026-12-02-479, to-do #300).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serviceTime, serviceText } from '../../app/src/lib/service-time.js';
import { setLanguage, t } from '../../app/src/lib/i18n.js';

test('whole years and months from purchase to retirement', () => {
  assert.deepEqual(serviceTime('2016-06-04', '2024-03-04'), { years: 7, months: 9 });
  assert.deepEqual(serviceTime('2016-06-04', '2024-03-03'), { years: 7, months: 8 });
  assert.deepEqual(serviceTime('2023-06-10', '2024-02-10'), { years: 0, months: 8 });
  assert.deepEqual(serviceTime('2023-06-10', '2023-07-09'), { years: 0, months: 0 });
  assert.deepEqual(serviceTime('2023-06-10', '2023-06-10'), { years: 0, months: 0 });
  assert.deepEqual(serviceTime('2023-06-10', '2023-07-10T12:00:00Z'), { years: 0, months: 1 });
});

test('year boundaries', () => {
  assert.deepEqual(serviceTime('2023-12-31', '2024-01-01'), { years: 0, months: 0 });
  assert.deepEqual(serviceTime('2023-12-15', '2024-01-15'), { years: 0, months: 1 });
  assert.deepEqual(serviceTime('2020-03-01', '2021-02-28'), { years: 0, months: 11 });
  assert.deepEqual(serviceTime('2020-03-01', '2021-03-01'), { years: 1, months: 0 });
  assert.deepEqual(serviceTime('2019-11-20', '2022-01-19'), { years: 2, months: 1 });
});

test('end-of-month dates', () => {
  // A month bought on the 31st ends on the last day of a shorter month.
  assert.deepEqual(serviceTime('2023-01-31', '2023-02-28'), { years: 0, months: 1 });
  assert.deepEqual(serviceTime('2023-01-31', '2023-02-27'), { years: 0, months: 0 });
  assert.deepEqual(serviceTime('2024-01-31', '2024-02-29'), { years: 0, months: 1 });
  assert.deepEqual(serviceTime('2024-01-31', '2024-02-28'), { years: 0, months: 0 });
  assert.deepEqual(serviceTime('2023-01-31', '2023-04-30'), { years: 0, months: 3 });
  assert.deepEqual(serviceTime('2020-02-29', '2021-02-28'), { years: 1, months: 0 });
  assert.deepEqual(serviceTime('2023-02-28', '2023-03-28'), { years: 0, months: 1 });
});

test('no purchase date, unreadable dates or a retirement before the purchase give nothing', () => {
  assert.equal(serviceTime(undefined, '2024-03-02'), null);
  assert.equal(serviceTime('', '2024-03-02'), null);
  assert.equal(serviceTime('2016-06-04', undefined), null);
  assert.equal(serviceTime('juin 2016', '2024-03-02'), null);
  assert.equal(serviceTime('2024-03-02', '2016-06-04'), null);
});

// A number and its unit never part: compare with plain spaces.
const plain = (text) => text.replace(/[\u00a0\u202f]/g, ' ');

test('the service text in French and English', async () => {
  await setLanguage('fr');
  assert.equal(plain(serviceText({ years: 7, months: 9 }, t)), '7 ans et 9 mois de service');
  assert.equal(plain(serviceText({ years: 1, months: 1 }, t)), '1 an et 1 mois de service');
  assert.equal(plain(serviceText({ years: 0, months: 8 }, t)), '8 mois de service');
  assert.equal(plain(serviceText({ years: 2, months: 0 }, t)), '2 ans de service');
  assert.equal(plain(serviceText({ years: 0, months: 0 }, t)), '');
  assert.equal(plain(serviceText(null, t)), '');
  assert.equal(t('gear.retire.serviceSince', { date: '2016-06-04' }), 'depuis l’achat le 2016-06-04');
  await setLanguage('en');
  assert.equal(plain(serviceText({ years: 7, months: 9 }, t)), '7 years and 9 months of service');
  assert.equal(plain(serviceText({ years: 1, months: 1 }, t)), '1 year and 1 month of service');
  assert.equal(plain(serviceText({ years: 0, months: 1 }, t)), '1 month of service');
  assert.equal(plain(serviceText({ years: 1, months: 0 }, t)), '1 year of service');
});
