// SPDX-License-Identifier: GPL-2.0
// Dives that come into the logbook join the trip whose dates hold them (task 2026-12-16-610), run by tests/e2e/navigation.mjs
// (`--trip-arrivals-only`). The core is the real one (the desktop host); only the dive computer is replaced: its dives go into
// the core as a download would leave them (in no trip, one undoable step), then the app's own end of a download runs
// (`afterDownload`). An import and a hand entry go through the app's own functions. A dive already in the logbook is never
// placed by them, even when its date falls within a trip's.

/** @param {object} h the harness of navigation.mjs, with openPlusTab */
export async function tripArrivalFlows(h) {
  const { openPlusTab, sleep, expect } = h;
  console.log('Trip arrivals: desktop 1280x800');
  const tab = await openPlusTab(1280, 800, false, false, true, { theme: 'md' });

  const ready = await tab.run(async () => {
    const { tripFilesWritable } = await import('/src/lib/trips.svelte.js');
    for (let i = 0; i < 100 && !tripFilesWritable(); i++) await new Promise((r) => setTimeout(r, 100));
    return tripFilesWritable();
  });
  expect('trip arrivals: the logbook can hold trip files', { ready: true }, { ready });
  if (!ready) {
    tab.ws.close();
    return;
  }

  // A dated trip with no dive yet, a trip with no dates, and a dive already in the logbook (synced from another device)
  // within the dated trip's days.
  const setup = await tab.run(async () => {
    const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /benthic-core[^/]*(\/core-api)?\.js|core-api\.js/.test(n));
    const { BenthicCore: core } = await import(url);
    const { logbook } = await import('/src/lib/logbook.svelte.js');
    const { saveTrip, loadTrips } = await import('/src/lib/trips.svelte.js');
    const { newId } = await import('/src/lib/short-id.js');
    window.__arrivals = { core };
    const dated = await saveTrip({ id: null, trip: { dives: [] }, fields: { location: 'Roatan e2e', arrivesOn: '2028-04-10', leavesOn: '2028-04-15', timeZone: 'America/Tegucigalpa', timeZoneChecked: true } });
    const undated = await saveTrip({ id: null, trip: { dives: [] }, fields: { location: 'Undated e2e' } });
    await core.createDive({ fields: { benthicId: newId(), date: '2028-04-11T09:00', durationSeconds: 2400, maxDepthMm: 15000 } });
    logbook.dives = await core.listLoadedDives();
    await loadTrips();
    return { dated: dated.id, undated: undated.id };
  });

  /** The dives of 2028 and their trip's place ('' when in no trip). */
  const placed = () =>
    tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      const { logTrips } = await import('/src/lib/trips.svelte.js');
      const where = new Map();
      for (const t of logTrips()) for (const d of t.dives) where.set(d.benthicId, t.location);
      return Object.fromEntries(
        logbook.dives
          .filter((d) => d.date.startsWith('2028-'))
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((d) => [d.date.slice(0, 10), where.get(d.benthicId) ?? '']),
      );
    });
  /** The dates of the dated trip's dives the time-zone offer is made for (lib/trips.js, zoneUnchecked). */
  const unchecked = () =>
    tab.run(async () => {
      const { tripsState, loadTrips, logTrips, filesByTrip } = await import('/src/lib/trips.svelte.js');
      const { zoneUnchecked } = await import('/src/lib/trips.js');
      await loadTrips();
      const byTrip = filesByTrip();
      const trip = logTrips().find((t) => byTrip.get(t.key)?.location === 'Roatan e2e' || t.location === 'Roatan e2e');
      const file = trip ? byTrip.get(trip.key) : null;
      return trip && file ? zoneUnchecked(trip.dives, file).map((d) => d.date.slice(0, 10)).sort().join(' ') : null;
    });
  /** The diver answers the time-zone offer (dismissed): the dives it was made for are checked. */
  const answer = () =>
    tab.run(async () => {
      const { saveTrip, loadTrips, logTrips, filesByTrip } = await import('/src/lib/trips.svelte.js');
      const { zoneUnchecked } = await import('/src/lib/trips.js');
      await loadTrips();
      const byTrip = filesByTrip();
      const trip = logTrips().find((t) => t.location === 'Roatan e2e');
      const file = byTrip.get(trip.key);
      const ids = [...(file.zoneCheckedDives ?? []), ...zoneUnchecked(trip.dives, file).map((d) => d.benthicId)];
      await saveTrip({ id: file.id, trip, fields: { ...file, timeZoneChecked: false, zoneCheckedDives: ids } });
      return 1;
    });
  /** A small Subsurface file with one dive per date, in no trip. */
  const ssrf = (dates) =>
    `<divelog program='subsurface' version='3'><settings></settings><divesites></divesites><dives>${dates
      .map(
        (d) =>
          `<dive number='0' date='${d}' time='10:00:00' duration='40:00 min'><divecomputer model='Simulated computer' deviceid='e2e00001'><depth max='18.0 m' mean='10.0 m' /><sample time='0:00 min' depth='0.0 m' /><sample time='20:00 min' depth='18.0 m' /><sample time='40:00 min' depth='0.0 m' /></divecomputer></dive>`,
      )
      .join('')}</dives></divelog>`;

  // 1. A download brings three dives: the day before the trip, inside it, and its last day.
  const downloaded = await tab.run(async (xml) => {
    const { afterDownload } = await import('/src/lib/logbook.svelte.js');
    const r = await window.__arrivals.core.importDives({ name: 'simulated-computer.ssrf', data: btoa(xml) });
    await afterDownload({ downloaded: 3, undo: r.undo, diveComputerList: [] });
    return 1;
  }, ssrf(['2028-04-09', '2028-04-12', '2028-04-15']));
  await sleep(500);
  let now = await placed();
  expect(
    'trip arrivals: a download joins the dives within the dates, and only them',
    { done: 1, '2028-04-09': '', '2028-04-11': '', '2028-04-12': 'Roatan e2e', '2028-04-15': 'Roatan e2e' },
    { done: downloaded, ...now },
  );

  // The trip's file was an older one, answered for the whole trip: the offer is now made for the downloaded dives, and them only.
  expect('trip arrivals: the time-zone offer is made for the downloaded dives', { dates: '2028-04-12 2028-04-15' }, { dates: await unchecked() });
  await answer();
  expect('trip arrivals: once answered, no dive is left to offer', { dates: '' }, { dates: await unchecked() });

  // 2. An imported file and a hand entry join the trip too.
  await tab.run(async (xml) => {
    const { importData, addDive } = await import('/src/lib/logbook.svelte.js');
    await importData('imported.ssrf', btoa(xml));
    await addDive({ date: '2028-04-13T14:00', durationSeconds: 2700, maxDepthMm: 12000 });
    return 1;
  }, ssrf(['2028-04-14']));
  await sleep(500);
  now = await placed();
  expect('trip arrivals: the offer comes back for the new dives only', { dates: '2028-04-13 2028-04-14' }, { dates: await unchecked() });
  expect('trip arrivals: an import and a hand entry join the trip', { imported: 'Roatan e2e', entered: 'Roatan e2e' }, { imported: now['2028-04-14'], entered: now['2028-04-13'] });

  // 3. The dive already in the logbook stays out, also after the list is read again (a sync), and the trip with no dates
  // took nothing.
  await tab.run(async () => {
    const { logbook } = await import('/src/lib/logbook.svelte.js');
    logbook.dives = await window.__arrivals.core.listLoadedDives();
    return 1;
  });
  await sleep(2000);
  now = await placed();
  const undatedEmpty = await tab.run(async (id) => {
    const { tripsState, loadTrips } = await import('/src/lib/trips.svelte.js');
    const { isEmptyTrip } = await import('/src/lib/trips.js');
    await loadTrips();
    const file = tripsState.files.find((f) => f.id === id);
    return !!file && isEmptyTrip(file);
  }, setup.undated);
  expect('trip arrivals: a dive already in the logbook is not placed', { earlier: '', before: '' }, { earlier: now['2028-04-11'], before: now['2028-04-09'] });
  expect('trip arrivals: a trip with no dates takes nothing', { empty: true }, { empty: undatedEmpty });
  tab.ws.close();
}

/**
 * Without Benthic+ (task 2026-12-17-615), run by tests/e2e/navigation.mjs (`--trip-free-only`): a trip's own data is Benthic+.
 * A trip file already on the device (a logbook that had Benthic+) stays as it is: nothing writes one, the clean-up pass
 * included; a dive that comes into the logbook within its dates joins nothing; the form « Nouveau voyage » and a trip's form
 * are refused; a trip of the logbook opens on the free sheet.
 * @param {object} h the harness of navigation.mjs
 */
export async function tripFreeFlows(h) {
  const { openTab, sleep, expect, waitIn } = h;
  console.log('Trips without Benthic+: desktop 1280x800');
  const tab = await openTab(1280, 800, false, false, true, { theme: 'md' });
  await waitIn(tab, async () => {
    const { logbook } = await import('/src/lib/logbook.svelte.js');
    return !logbook.loading && logbook.dives.length > 0;
  }, null, 30000);

  // A file left by Benthic+, written under the gate (straight through the store), and a trip of the logbook to open.
  const before = await tab.run(async () => {
    const { tripStore, loadTrips, tripsPlus, tripsState } = await import('/src/lib/trips.svelte.js');
    const saved = await tripStore().save({ id: null, trip: { dives: [] }, fields: { location: 'Kept e2e', arrivesOn: '2029-05-10', leavesOn: '2029-05-15', timeZone: 'UTC', timeZoneChecked: true } });
    await loadTrips();
    const file = tripsState.files.find((f) => f.id === saved.id);
    window.__freeTrip = { id: saved.id, json: JSON.stringify(file) };
    return { plus: tripsPlus(), id: saved.id };
  });
  expect('trips free: the tab has no Benthic+', { plus: false }, { plus: before.plus });

  const writes = await tab.run(async () => {
    const T = await import('/src/lib/trips.svelte.js');
    const J = await import('/src/lib/trip-joins.svelte.js');
    const saveRefused = await T.saveTrip({ id: null, trip: { dives: [] }, fields: { location: 'Refused e2e' } }).then(() => false, (e) => String(e?.message) === 'TRIPS_PLUS_ONLY');
    const file = T.tripsState.files.find((f) => f.id === window.__freeTrip.id);
    const fillRefused = await J.fillEmptyTrip(file, [1]).then(() => false, (e) => String(e?.message) === 'TRIPS_PLUS_ONLY');
    return { saveRefused, fillRefused, writable: T.tripFilesWritable() };
  });
  expect('trips free: nothing writes a trip file', { saveRefused: true, fillRefused: true, writable: false }, writes);

  // A dive entered within the file's dates: it joins nothing. Then the clean-up pass runs, as after a sync.
  await tab.run(async () => {
    const { addDive } = await import('/src/lib/logbook.svelte.js');
    await addDive({ date: '2029-05-11T09:00', durationSeconds: 2400, maxDepthMm: 15000 });
    const { scheduleTripReconcile } = await import('/src/lib/trips.svelte.js');
    scheduleTripReconcile(0);
    return 1;
  });
  await sleep(2500);
  const after = await tab.run(async () => {
    const { logbook } = await import('/src/lib/logbook.svelte.js');
    const { loadTrips, tripsState } = await import('/src/lib/trips.svelte.js');
    await loadTrips();
    const file = tripsState.files.find((f) => f.id === window.__freeTrip.id);
    const dive = logbook.dives.find((d) => d.date.startsWith('2029-05-11'));
    return { same: !!file && JSON.stringify(file) === window.__freeTrip.json, joined: !!dive?.trip, files: tripsState.files.filter((f) => f.location === 'Refused e2e').length };
  });
  expect('trips free: the file stays as it was, the dive joins nothing', { same: true, joined: false, files: 0 }, after);

  // The forms are refused; a trip of the logbook opens on the free sheet.
  const routes = await tab.run(async () => {
    const { logTrips } = await import('/src/lib/trips.svelte.js');
    const view = [...document.querySelectorAll('.view')].map((v) => /** @type {any} */ (v).f7View).find((v) => v?.router?.routes?.some((r) => r.path === '/trips/:id'));
    const router = view.router;
    const wait = () => new Promise((r) => setTimeout(r, 1200));
    router.navigate('/trips/new');
    await wait();
    const afterNew = router.currentRoute.path;
    const key = logTrips()[0]?.key;
    router.navigate(`/trips/${key}/edit`);
    await wait();
    const afterEdit = router.currentRoute.path;
    router.navigate(`/trips/${key}`);
    await wait();
    return {
      newRefused: afterNew !== '/trips/new',
      editRefused: !/\/edit$/.test(afterEdit),
      free: router.currentRoute.path === `/trips/${key}` && !!router.currentPageEl?.classList.contains('bc-trip-free'),
      plusSheet: !!router.currentPageEl?.classList.contains('bc-trip'),
    };
  });
  expect('trips free: no trip form, the free sheet', { newRefused: true, editRefused: true, free: true, plusSheet: false }, routes);
  tab.ws.close();
}
