// « Voyages » (task 2026-12-06-523): the file of a trip follows its trip (split, merge, added and removed dives, clean-up), its
// fields are kept clean, and the screens' figures, list, emergency card and time-zone offer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignFiles, cleanFields, combineTrips, currentTripSafety, planReconcile, tripDays, tripFigures, tripPath, tripSitePoints, tripsByYear, tripsOf,
  utcLabel, writeTrip, zoneOffsetMinutes, zoneShiftOffer, zoneUnchecked,countryCodeOf, countryOptions, isBare, isEmptyTrip, planJoins, emptyTripOf, fileIdOfKey, emptyTripKey, tripKindOptions,
} from '../../app/src/lib/trips.js';

const NOW = '2026-12-06T10:00:00.000Z';
/** A dive of the logbook: `bid` its Benthic id, `trip` the core's trip id (0: none). */
const dive = (id, bid, date, trip, location = '') => ({ id, benthicId: bid, date, durationSeconds: 3000, maxDepthMm: 20000 + id * 100, site: `Site ${id}`, trip: trip ? { id: trip, location } : null });
const file = (id, dives, extra = {}) => ({ format: 1, id, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z', dives, ...extra });

test('tripsOf groups the dives by trip, in date order, the newest trip first', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7), dive(2, 'b', '2025-08-02T10:00:00', 8), dive(3, 'c', '2026-03-11T09:00:00', 7), dive(4, 'd', '2026-01-01T09:00:00', 0)]);
  assert.deepEqual(trips.map((t) => t.key), [7, 8]);
  assert.deepEqual(trips[0].dives.map((d) => d.benthicId), ['c', 'a']);
  assert.equal(trips[0].start, '2026-03-11T09:00:00');
});

test('a file follows dives added to and removed from its trip, keeping its updatedAt', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7), dive(3, 'c', '2026-03-13T09:00:00', 7)]);
  const plan = planReconcile([file('t1', ['a', 'b'], { region: 'Quintana Roo' })], trips);
  assert.deepEqual(plan.removes, []);
  assert.equal(plan.writes.length, 1);
  const [path, written] = plan.writes[0];
  assert.equal(path, tripPath('t1'));
  assert.deepEqual(written.dives, ['a', 'c']);
  assert.equal(written.updatedAt, '2026-01-02T00:00:00Z');
  assert.equal(written.region, 'Quintana Roo');
});

test('nothing to do when the files already fit', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7), dive(2, 'b', '2026-03-13T09:00:00', 7)]);
  assert.deepEqual(planReconcile([file('t1', ['a', 'b'])], trips), { writes: [], removes: [], mediaMoves: [], removedDocuments: [] });
});

test('split: the file follows the part with the most of its dives', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-10T09:00:00', 7), dive(2, 'b', '2026-03-11T09:00:00', 8), dive(3, 'c', '2026-03-12T09:00:00', 8)]);
  const { byTrip, follows } = assignFiles([file('t1', ['a', 'b', 'c'])], trips);
  assert.equal(byTrip.get(8)?.id, 't1');
  assert.equal(byTrip.has(7), false);
  assert.deepEqual(follows[0].dives, ['b', 'c']);
});

test('split with a tie: the file follows the older part', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-10T09:00:00', 7), dive(2, 'b', '2026-03-11T09:00:00', 7), dive(3, 'c', '2026-03-12T09:00:00', 8), dive(4, 'd', '2026-03-13T09:00:00', 8)]);
  const { byTrip } = assignFiles([file('t1', ['a', 'b', 'c', 'd'])], trips);
  assert.equal(byTrip.get(7)?.id, 't1');
  assert.equal(byTrip.has(8), false);
});

test('merge: the older trip keeps its file, the photos, wildlife, companions and documents of the other are combined', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-10T09:00:00', 9), dive(2, 'b', '2026-03-11T09:00:00', 9), dive(3, 'c', '2026-03-14T09:00:00', 9)]);
  const doc = (n) => ({ hash: String(n).repeat(64).slice(0, 64), mime: 'application/pdf', size: 10, name: `Doc ${n}`, sealId: '' });
  const older = file('old', ['a', 'b'], { wildlife: ['Tortue verte'], companions: ['Marc'], documents: [doc(1)], centre: 'Arrecife', updatedAt: '2026-02-01T00:00:00Z' });
  const newer = file('new', ['c'], { wildlife: ['tortue verte', 'Raie aigle'], companions: ['Julie'], documents: [doc(2)], coverHash: 'f'.repeat(64), centre: 'Autre', createdAt: '2025-12-01T00:00:00Z', updatedAt: '2026-03-01T00:00:00Z' });
  const plan = planReconcile([newer, older], trips);
  assert.deepEqual(plan.removes, [tripPath('new')]);
  assert.deepEqual(plan.mediaMoves, [{ from: 'new', to: 'old' }]);
  const [path, kept] = plan.writes[0];
  assert.equal(path, tripPath('old'));
  assert.deepEqual(kept.dives, ['a', 'b', 'c']);
  assert.deepEqual(kept.wildlife, ['Tortue verte', 'Raie aigle']);
  assert.deepEqual(kept.companions, ['Marc', 'Julie']);
  assert.deepEqual(kept.documents.map((d) => [d.name, d.sealId]), [['Doc 1', ''], ['Doc 2', 'new']]);
  assert.equal(kept.coverHash, 'f'.repeat(64), 'the keeper had no cover: the other one comes along');
  assert.equal(kept.centre, 'Arrecife', 'the other fields stay the keeper’s');
  assert.equal(kept.updatedAt, '2026-03-01T00:00:00Z');
});

test('two devices that run the same plan write the same files', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-10T09:00:00', 9), dive(3, 'c', '2026-03-14T09:00:00', 9)]);
  const files = [file('x', ['a'], { wildlife: ['A'] }), file('y', ['c'], { wildlife: ['B'] })];
  assert.deepEqual(planReconcile(files, trips), planReconcile([...files].reverse(), trips));
});

test('clean-up: a file whose dives are in no trip goes, with its documents', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-10T09:00:00', 0)]);
  const doc = { hash: 'a'.repeat(64), mime: 'image/jpeg', size: 1, name: 'Reçu', sealId: 'gone' };
  const plan = planReconcile([file('gone', ['a', 'zz'], { documents: [doc] })], trips, new Set(['a']));
  assert.deepEqual(plan.removes, [tripPath('gone')]);
  assert.deepEqual(plan.removedDocuments, [doc]);
  assert.deepEqual(plan.writes, []);
});

test('another logbook on screen: the files whose dives it does not hold all stay', () => {
  // The sample logbook opened over the account's data (15 December 2026): none of the files' dives is in it.
  const trips = tripsOf([dive(1, 's1', '2024-05-10T09:00:00', 3), dive(2, 's2', '2024-05-11T09:00:00', 3)]);
  const files = [file('mine1', ['a', 'b'], { region: 'Yucatan', country: 'MX' }), file('mine2', ['c'], { country: 'BQ' })];
  const plan = planReconcile(files, trips, new Set(['s1', 's2']));
  assert.deepEqual(plan.removes, []);
  assert.deepEqual(plan.writes, []);
  assert.deepEqual(planReconcile(files, [], undefined).removes, [], 'without the dives of the logbook, nothing goes');
});

test('a dive added in Subsurface desktop to the trip keeps the trip’s data', () => {
  const before = tripsOf([dive(1, 'a', '2026-03-10T09:00:00', 4), dive(2, 'b', '2026-03-11T09:00:00', 4)]);
  const f = file('t', ['a', 'b'], { country: 'MX', wildlife: ['Requin'] });
  assert.deepEqual(planReconcile([f], before).writes, []);
  // The next load of the logbook: a new dive in the trip, new core ids.
  const after = tripsOf([dive(10, 'a', '2026-03-10T09:00:00', 12), dive(11, 'b', '2026-03-11T09:00:00', 12), dive(12, 'n', '2026-03-12T09:00:00', 12)]);
  const [[, written]] = planReconcile([f], after).writes;
  assert.deepEqual(written.dives, ['a', 'b', 'n']);
  assert.equal(written.country, 'MX');
  assert.deepEqual(written.wildlife, ['Requin']);
});

test('cleanFields keeps only known, non-empty values', () => {
  assert.deepEqual(
    cleanFields({ region: '  Quintana Roo ', country: 'mx', kind: 'centre', rating: 7, wouldReturn: 'yes', arrivesOn: '2026-03-11', leavesOn: 'soon', wildlife: [' Tortue ', 'tortue', ''], centre: '', other: 1 }),
    { region: 'Quintana Roo', country: 'MX', kind: 'centre', arrivesOn: '2026-03-11', wildlife: ['Tortue'] },
  );
  assert.equal(cleanFields({ rating: 4 }).rating, 4);
  assert.equal(cleanFields({ kind: 'yacht' }).kind, undefined);
});

test('writeTrip keeps unknown keys and the dives, stamps the change and the documents’ seal', () => {
  const existing = file('t', ['a'], { region: 'Old', future: { x: 1 } });
  const out = writeTrip({ existing, id: 't', dives: ['a', 'b'], fields: { region: 'New', documents: [{ hash: 'b'.repeat(64), mime: 'image/jpeg', size: 3, name: 'Billet' }] }, now: NOW });
  assert.equal(out.region, 'New');
  assert.deepEqual(out.future, { x: 1 });
  assert.deepEqual(out.dives, ['a', 'b']);
  assert.equal(out.updatedAt, NOW);
  assert.equal(out.createdAt, '2026-01-01T00:00:00Z');
  assert.equal(out.documents[0].sealId, 't');
  const fresh = writeTrip({ id: 'n', dives: ['c'], fields: {}, now: NOW });
  assert.deepEqual(fresh, { format: 1, id: 'n', createdAt: NOW, updatedAt: NOW, dives: ['c'] });
  assert.equal(isBare(fresh), true);
});

test('combineTrips keeps the keeper’s cover', () => {
  const k = combineTrips(file('k', [], { coverHash: 'a'.repeat(64) }), [file('o', [], { coverHash: 'b'.repeat(64) })]);
  assert.equal(k.coverHash, 'a'.repeat(64));
});

test('figures, sites in dive order and the list by year', () => {
  const dives = [dive(1, 'a', '2026-03-12T09:00:00', 7), dive(2, 'b', '2026-03-12T13:40:00', 7)];
  assert.deepEqual(tripFigures(dives), { count: 2, seconds: 6000, maxDepthMm: 20200, start: '2026-03-12T09:00:00', end: '2026-03-12T13:40:00' });
  const p = (lat, lon) => ({ latUdeg: lat, lonUdeg: lon });
  assert.deepEqual(
    tripSitePoints([{ site: 'Palancar', siteCoordinates: p(1, 2) }, { site: 'Colombia', siteCoordinates: p(3, 4) }, { site: 'Palancar', siteCoordinates: p(1, 2) }, { site: 'Sans', siteCoordinates: null }]),
    [{ n: 1, name: 'Palancar', latUdeg: 1, lonUdeg: 2 }, { n: 2, name: 'Colombia', latUdeg: 3, lonUdeg: 4 }],
  );
  const trips = tripsOf([...dives, dive(3, 'c', '2025-08-02T10:00:00', 8), dive(4, 'd', '2025-02-08T10:00:00', 9)]);
  const years = tripsByYear(trips, new Map([[7, file('f', ['a', 'b'])]]));
  assert.deepEqual(years.map((y) => [y.year, y.trips.map((t) => t.trip.key)]), [['2026', [7]], ['2025', [8, 9]]]);
  assert.equal(years[0].trips[0].file?.id, 'f');
  assert.equal(years[1].trips[0].file, null);
});

test('the emergency card shows the trip of today: arrival to departure, else first to last dive', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7), dive(2, 'b', '2026-03-19T09:00:00', 7)]);
  const withNumbers = file('f', ['a', 'b'], { emergencyNumber: '911', arrivesOn: '2026-03-11', leavesOn: '2026-03-20' });
  const byTrip = new Map([[7, withNumbers]]);
  assert.deepEqual(tripDays(trips[0], withNumbers), { from: '2026-03-11', to: '2026-03-20' });
  assert.equal(currentTripSafety(trips, byTrip, '2026-03-11')?.file.id, 'f');
  assert.equal(currentTripSafety(trips, byTrip, '2026-03-21'), null);
  const datesOnly = new Map([[7, file('f', ['a', 'b'], { chamber: 'Clinique' })]]);
  assert.equal(currentTripSafety(trips, datesOnly, '2026-03-11'), null, 'before the first dive');
  assert.equal(currentTripSafety(trips, datesOnly, '2026-03-15')?.file.chamber, 'Clinique');
  assert.equal(currentTripSafety(trips, new Map([[7, file('f', ['a', 'b'])]]), '2026-03-15'), null, 'no number: nothing to add');
});

test('time zones: offsets, labels, and the shift offer', () => {
  assert.equal(zoneOffsetMinutes('America/Cancun', Date.parse('2026-03-12T12:00:00Z')), -300);
  assert.equal(zoneOffsetMinutes('Asia/Kolkata', Date.parse('2026-03-12T12:00:00Z')), 330);
  assert.equal(zoneOffsetMinutes('Nowhere/City', 0), null);
  assert.equal(utcLabel(-300), 'UTC−5');
  assert.equal(utcLabel(330), 'UTC+5:30');
  assert.equal(utcLabel(0), 'UTC');
  // Dives read in Paris time (computer on home time) for a trip in Cancún: 15:00 and 19:00 in Paris are 9:00 and 13:00 there.
  const dives = [{ date: '2026-03-12T15:00:00' }, { date: '2026-03-12T19:00:00' }, { date: '2026-03-13T21:30:00' }];
  assert.deepEqual(zoneShiftOffer({ dives, timeZone: 'America/Cancun', homeZone: 'Europe/Paris' }), { seconds: -6 * 3600 });
  assert.equal(zoneShiftOffer({ dives, timeZone: 'America/Cancun', homeZone: 'Europe/Paris', timeZoneChecked: true }), null);
  assert.equal(zoneShiftOffer({ dives, timeZone: 'Europe/Paris', homeZone: 'Europe/Paris' }), null);
  // Times already in the day, moving them would put them at night: nothing offered.
  assert.equal(zoneShiftOffer({ dives: [{ date: '2026-03-12T09:00:00' }, { date: '2026-03-12T13:00:00' }], timeZone: 'Asia/Tokyo', homeZone: 'America/Toronto' }), null);
});

test('time zones: the offer is made once per dive, for the dives that came after it was answered', () => {
  const a = { benthicId: 'a', date: '2026-03-12T15:00:00' };
  const b = { benthicId: 'b', date: '2026-03-12T19:00:00' };
  const later = { benthicId: 'c', date: '2026-03-14T16:00:00' };
  const zone = { timeZone: 'America/Cancun', homeZone: 'Europe/Paris' };
  // Not answered yet: every dive.
  assert.deepEqual(zoneUnchecked([a, b], {}), [a, b]);
  // Answered for a and b (taken or dismissed): only the dive downloaded since, and the offer is made for it.
  const answered = { zoneCheckedDives: ['a', 'b'] };
  assert.deepEqual(zoneUnchecked([a, b, later], answered), [later]);
  assert.deepEqual(zoneShiftOffer({ dives: zoneUnchecked([a, b, later], answered), ...zone }), { seconds: -6 * 3600 });
  // Nothing new: nothing offered.
  assert.equal(zoneShiftOffer({ dives: zoneUnchecked([a, b], answered), ...zone }), null);
  // The dive came in after the computer's clock was set on the spot: its time is already right, nothing offered.
  const onTime = { benthicId: 'd', date: '2026-03-15T09:30:00' };
  assert.equal(zoneShiftOffer({ dives: zoneUnchecked([a, b, onTime], answered), ...zone }), null);
  // An older file answered once for the whole trip: no dive is offered (lib/trip-joins.svelte.js lists them when dives come in).
  assert.deepEqual(zoneUnchecked([a, b, later], { timeZoneChecked: true }), []);
  assert.deepEqual(zoneUnchecked([a, b, later], { timeZoneChecked: false, zoneCheckedDives: ['a', 'b'] }), [later]);
  // The file keeps the list, without empty or repeated ids.
  assert.deepEqual(cleanFields({ zoneCheckedDives: ['a', 'a', '', 3, 'b'] }).zoneCheckedDives, ['a', 'b']);
  assert.equal('zoneCheckedDives' in cleanFields({ zoneCheckedDives: [] }), false);
});

test('the countries are named in the interface’s language', () => {
  const fr = countryOptions('fr');
  assert.equal(fr.find((c) => c.value === 'MX')?.label, 'Mexique');
  assert.ok(fr.length > 200);
  assert.equal(countryOptions('en').find((c) => c.value === 'BQ')?.label.includes('Caribbean'), true);
});

test('a typed country gives its code, whatever its case and accents; any other text gives none', () => {
  const fr = countryOptions('fr');
  assert.equal(countryCodeOf('Mexique', fr), 'MX');
  assert.equal(countryCodeOf(' mexique ', fr), 'MX');
  assert.equal(countryCodeOf('egypte', fr), 'EG');
  assert.equal(countryCodeOf('Mexi', fr), '');
  assert.equal(countryCodeOf('', fr), '');
});

// ---- Trips made before their dives (task 2026-12-16-610) ----

test('a trip with no dive yet keeps its file: never an orphan, never followed', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7)]);
  const empty = file('roatan', [], { location: 'Roatán', arrivesOn: '2027-04-12', leavesOn: '2027-04-19' });
  assert.ok(isEmptyTrip(empty));
  assert.deepEqual(planReconcile([empty], trips), { writes: [], removes: [], mediaMoves: [], removedDocuments: [] });
  assert.deepEqual(planReconcile([empty], []), { writes: [], removes: [], mediaMoves: [], removedDocuments: [] });
  // A file whose dives left their trip is still an orphan: its list is not empty.
  // (« zz » is still in the logbook, in no trip: the clean-up takes a file only then, since the 15 December 2026 guard.)
  assert.deepEqual(planReconcile([file('gone', ['zz'])], trips, new Set(['a', 'zz'])).removes, [tripPath('gone')]);
  assert.equal(assignFiles([empty], trips).byTrip.size, 0);
  assert.equal(cleanFields({ location: '  Roatán ' }).location, 'Roatán');
});

test('the list shows a trip with no dive yet by its arrival, else the day it was made', () => {
  const trips = tripsOf([dive(1, 'a', '2026-03-12T09:00:00', 7)]);
  const dated = file('roatan', [], { location: 'Roatán', arrivesOn: '2027-04-12', leavesOn: '2027-04-19' });
  const undated = file('later', [], { location: 'Bonaire', createdAt: '2025-06-01T08:00:00Z' });
  const years = tripsByYear(trips, new Map(), [file('t', ['a']), dated, undated]);
  assert.deepEqual(years.map((y) => [y.year, y.trips.map((t) => t.trip.key)]), [['2027', ['f-roatan']], ['2026', [7]], ['2025', ['f-later']]]);
  assert.deepEqual(emptyTripOf(dated), { key: 'f-roatan', location: 'Roatán', autogen: false, dives: [], start: '2027-04-12', end: '2027-04-19' });
  assert.equal(fileIdOfKey(emptyTripKey('abc')), 'abc');
  assert.equal(fileIdOfKey(7), '');
});

test('dates take the dives in no trip within them, both days included, never one in a trip', () => {
  const dives = [
    dive(1, 'a', '2027-04-11T23:30:00', 0), // the day before
    dive(2, 'b', '2027-04-12T08:00:00', 0),
    dive(3, 'c', '2027-04-19T22:00:00', 0),
    dive(4, 'd', '2027-04-15T09:00:00', 9), // in another trip: never moved
    dive(5, 'e', '2027-04-20T07:00:00', 0), // the day after
  ];
  const empty = file('roatan', [], { arrivesOn: '2027-04-12', leavesOn: '2027-04-19' });
  assert.deepEqual(planJoins([empty], new Map(), dives), [{ file: empty, tripKey: null, diveIds: [2, 3] }]);
  // Without dates, nothing joins by itself.
  assert.deepEqual(planJoins([file('nodates', [])], new Map(), dives), []);
  // A trip with dives takes them too, by its own key.
  const withDives = file('t9', ['d'], { arrivesOn: '2027-04-12', leavesOn: '2027-04-19' });
  assert.deepEqual(planJoins([withDives], new Map([[9, withDives]]), dives), [{ file: withDives, tripKey: 9, diveIds: [2, 3] }]);
  // A file not matched to a trip of the logbook (its dives left) takes nothing.
  assert.deepEqual(planJoins([withDives], new Map(), dives), []);
  // Two trips whose dates overlap: the one that arrives first takes a dive both hold.
  const later = file('later', [], { arrivesOn: '2027-04-19', leavesOn: '2027-04-25' });
  assert.deepEqual(planJoins([later, empty], new Map(), dives).map((j) => [j.file.id, j.diveIds]), [['roatan', [2, 3]], ['later', [5]]]);
  // A departure before the arrival counts as the arrival day only.
  assert.deepEqual(planJoins([file('odd', [], { arrivesOn: '2027-04-12', leavesOn: '2027-04-01' })], new Map(), dives)[0].diveIds, [2]);
});

test('the trip types are offered in the alphabetical order of their names, in every language', async () => {
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const names = (await import(`../../app/src/i18n/${lang}.json`)).default.trips.kinds;
    const labels = tripKindOptions((k) => names[k], lang).map((o) => o.label);
    assert.equal(labels.length, 5);
    assert.deepEqual(labels, [...labels].sort(new Intl.Collator(lang, { sensitivity: 'base' }).compare), lang);
  }
  assert.deepEqual(tripKindOptions((k) => ({ cruise: 'Croisière', centre: 'Séjour en centre de plongée', shore: 'Plongée du bord', expedition: 'Expédition', certification: 'Certification' })[k], 'fr').map((o) => o.value),
    ['certification', 'cruise', 'expedition', 'shore', 'centre']);   // Certification, Croisière, Expédition, Plongée du bord, Séjour…
});
