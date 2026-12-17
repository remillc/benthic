// Dives noted by hand merged with downloaded ones (task 2026-12-17-614), through the real core (benthic-host): the list marks
// the noted dives, the merge takes the measurements of the computer's dive and keeps the hand's fields, number and Benthic id,
// one undoable step; the merged logbook, written and read again by Subsurface's own code, holds the same dive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findHost, startCore, XSLT_DIR } from './core-host.mjs';

const host = findHost();
const skip = !host || !XSLT_DIR ? 'no core helper (set BENTHIC_HOST) or no Subsurface XSLT' : false;

// The logbook: a dive logged by a computer before the trip, two dives noted by hand on the boat (Subsurface's "manually added
// dive", as Benthic's entry makes them), and a plan.
const LOGBOOK = `<divelog program='subsurface' version='3'>
<settings></settings>
<divesites>
<site uuid='1a2b3c4d' name='Mary&apos;s Place' gps='16.300000 -86.600000'/>
<site uuid='2b3c4d5e' name='Spooky Channel'/>
</divesites>
<dives>
<dive number='40' date='2026-11-01' time='09:00:00' duration='40:00 min'>
  <divecomputer model='Suunto D5' deviceid='0a0b0c0d'>
  <depth max='12.0 m' mean='8.0 m' />
  <sample time='0:00 min' depth='0.0 m' />
  <sample time='20:00 min' depth='12.0 m' />
  <sample time='40:00 min' depth='0.0 m' />
  </divecomputer>
</dive>
<dive number='41' rating='4' visibility='3' tags='Reef, Turtle' divesiteid='1a2b3c4d' date='2026-11-08' time='12:00:00' duration='45:00 min'>
  <buddy>Julie</buddy>
  <divemaster>Carlos</divemaster>
  <notes>A turtle at the wall.</notes>
  <suit>Shorty 3 mm</suit>
  <cylinder size='11.1 l' workpressure='207.0 bar' description='AL80' />
  <weightsystem weight='4.0 kg' description='belt' />
  <divecomputer model='manually added dive'>
  <depth max='15.0 m' mean='10.0 m' />
  <extradata key='Benthic id' value='a1b2c3d4e5' />
  <extradata key='Benthic gear' value='gear/k0k1k2k3k4' />
  <sample time='0:00 min' depth='0.0 m' />
  <sample time='5:00 min' depth='15.0 m' />
  <sample time='40:00 min' depth='15.0 m' />
  <sample time='45:00 min' depth='0.0 m' />
  </divecomputer>
</dive>
<dive number='42' divesiteid='2b3c4d5e' date='2026-11-08' time='12:01:00' duration='40:00 min'>
  <buddy>Julie</buddy>
  <divecomputer model='manually added dive'>
  <depth max='15.0 m' />
  <extradata key='Benthic id' value='b2c3d4e5f6' />
  </divecomputer>
</dive>
<dive date='2026-11-09' time='10:00:00' duration='30:00 min'>
  <divecomputer model='planned dive'>
  <depth max='30.0 m' />
  <sample time='0:00 min' depth='0.0 m' />
  <sample time='15:00 min' depth='30.0 m' />
  <sample time='30:00 min' depth='0.0 m' />
  </divecomputer>
</dive>
</dives>
</divelog>
`;

// The evening's download: the same two dives, from the computer.
const DOWNLOAD = `<divelog program='subsurface' version='3'>
<dives>
<dive date='2026-11-08' time='08:05:00' duration='52:00 min'>
  <cylinder o2='32.0%' start='200.0 bar' end='60.0 bar' />
  <divecomputer model='Shearwater Perdix 2' deviceid='12345678' diveid='abcdef01'>
  <depth max='25.0 m' mean='15.0 m' />
  <temperature water='26.0 C' />
  <extradata key='Benthic id' value='c3d4e5f6g7' />
  <sample time='0:00 min' depth='0.0 m' />
  <sample time='2:00 min' depth='10.0 m' />
  <sample time='26:00 min' depth='25.0 m' />
  <sample time='50:00 min' depth='5.0 m' />
  <sample time='52:00 min' depth='0.0 m' />
  </divecomputer>
</dive>
<dive date='2026-11-08' time='10:42:00' duration='61:00 min'>
  <divecomputer model='Shearwater Perdix 2' deviceid='12345678' diveid='abcdef02'>
  <depth max='18.0 m' mean='12.0 m' />
  <sample time='0:00 min' depth='0.0 m' />
  <sample time='30:00 min' depth='18.0 m' />
  <sample time='61:00 min' depth='0.0 m' />
  </divecomputer>
</dive>
</dives>
</divelog>
`;

test('the core marks the noted dives, merges each pair in one undoable step, and Subsurface reads the result back', { skip, timeout: 120000 }, async () => {
  const work = path.join(tmpdir(), `bc-noted-${process.pid}-${Date.now()}`);
  mkdirSync(work, { recursive: true });
  const logbookFile = path.join(work, 'logbook.ssrf');
  writeFileSync(logbookFile, LOGBOOK);
  const a = await startCore(/** @type {string} */ (host), path.join(work, 'a'));
  try {
    await a.call('importFile', { source: logbookFile, repo: `${a.home}/carnet[main]` });
    const list = async () => JSON.parse(await a.call('listLoadedDives'));
    const before = await list();
    // The plan is not listed; the computer's dive is not noted; the two hand dives are.
    assert.deepEqual(before.map((d) => [d.number, !!d.noted]), [[40, false], [41, true], [42, true]]);

    const downloadFile = path.join(work, 'download.xml');
    writeFileSync(downloadFile, DOWNLOAD);
    await a.call('importDives', { file: downloadFile, source: 'download.xml' });
    const all = await list();
    assert.equal(all.length, 5);
    const [n41, n42] = [41, 42].map((n) => all.find((d) => d.number === n));
    const [d1, d2] = ['2026-11-08T08:05:00', '2026-11-08T10:42:00'].map((date) => all.find((d) => d.date === date));
    assert.ok(n41 && n42 && d1 && d2 && !d1.noted && !d2.noted);

    // A dive with computer data is never the noted side of a pair, and a noted dive never the downloaded side.
    await assert.rejects(a.call('mergeNotedDives', { ids: [d1.id, d2.id] }), /NOT_NOTED/);
    await assert.rejects(a.call('mergeNotedDives', { ids: [n41.id, n42.id] }), /NOT_NOTED/);
    await assert.rejects(a.call('mergeNotedDives', { ids: [n41.id, d1.id, n41.id, d2.id] }), /BAD_REQUEST/);

    await a.call('mergeNotedDives', { ids: [n41.id, d1.id, n42.id, d2.id] });
    const merged = await list();
    assert.deepEqual(merged.map((d) => [d.number, d.date, !!d.noted]), [[40, '2026-11-01T09:00:00', false], [41, '2026-11-08T08:05:00', false], [42, '2026-11-08T10:42:00', false]]);
    const m41 = JSON.parse(await a.call('getDive', { id: merged[1].id }));
    // The computer's measurements…
    assert.equal(m41.durationSeconds, 52 * 60);
    assert.equal(m41.maxDepthMm, 25000);
    assert.equal(m41.waterTempMk, 299150);
    // …and the hand's fields, number and id.
    assert.equal(m41.site, "Mary's Place");
    assert.deepEqual(m41.buddies, ['Julie']);
    assert.equal(m41.notes, 'A turtle at the wall.');
    assert.equal(m41.rating, 4);
    assert.equal(m41.benthicId, 'a1b2c3d4e5');
    assert.equal(merged[2].benthicId, 'b2c3d4e5f6');
    assert.equal(merged[2].site, 'Spooky Channel');

    // One undoable step: both dives of each pair come back, as they were.
    await a.call('undo', { redo: false });
    const undone = await list();
    assert.deepEqual(undone.map((d) => d.id).sort(), all.map((d) => d.id).sort());
    assert.deepEqual(undone.filter((d) => d.noted).map((d) => d.number), [41, 42]);
    await a.call('undo', { redo: true });
    assert.equal((await list()).length, 3);

    // Written as Subsurface writes it, then read by Subsurface's own parser in another core: the same merged dive.
    const out = path.join(work, 'merged.ssrf');
    await a.call('saveLogbookFile', { path: out });
    const xml = readFileSync(out, 'utf8');
    assert.match(xml, /model='Shearwater Perdix 2'/);
    assert.doesNotMatch(xml, /manually added dive/, 'the noted dives are gone');
    assert.match(xml, /key='Benthic gear' value='gear\/k0k1k2k3k4'/, 'the noted dive keeps its links to the equipment');
    assert.match(xml, /description='AL80'/, 'the cylinder type the computer left empty is the noted one');
    const b = await startCore(/** @type {string} */ (host), path.join(work, 'b'));
    try {
      await b.call('importFile', { source: out, repo: `${b.home}/carnet[main]` });
      const again = JSON.parse(await b.call('listLoadedDives'));
      assert.deepEqual(again.map((d) => [d.number, d.date, d.site, d.benthicId, d.durationSeconds, d.maxDepthMm]), [
        [40, '2026-11-01T09:00:00', '', again[0].benthicId, 2400, 12000],
        [41, '2026-11-08T08:05:00', "Mary's Place", 'a1b2c3d4e5', 3120, 25000],
        [42, '2026-11-08T10:42:00', 'Spooky Channel', 'b2c3d4e5f6', 3660, 18000],
      ]);
      const r41 = JSON.parse(await b.call('getDive', { id: again[1].id }));
      assert.deepEqual(r41.buddies, ['Julie']);
      assert.equal(r41.notes, 'A turtle at the wall.');
    } finally {
      b.close();
    }
  } finally {
    a.close();
  }
});
