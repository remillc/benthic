// The steps of the first download of a Benthic+ logbook (app/src/lib/server-download-progress.js), fed with the messages
// the core sent while it cloned a 1400-dive logbook (desktop core host over HTTPS, 7 December 2026): the objects in
// sixtieths, then the deltas counted up to 80, then the reading of the dives, which said nothing for about a quarter
// of the time on a desktop computer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOWNLOAD_START, downloadFinished, downloadRows, serverDownloadProgress } from '../../app/src/lib/server-download-progress.js';
import { nextProgress } from '../../app/src/lib/sync-progress.js';

const recorded = [
  'Synchronising data file',
  ...Array.from({ length: 61 }, (_, n) => `Transfer from storage (${n}/60)`),
  ...Array.from({ length: 20 }, (_, i) => `Transfer from storage (${61 + i}/80)`),
  'Transfer from storage (80/80)',
  'Load dives from local cache',
  'Successfully opened dive data',
];

/** Every state the screen goes through, message by message. */
function run(messages, start = DOWNLOAD_START) {
  const states = [];
  let p = start;
  for (const m of messages) states.push((p = serverDownloadProgress(p, m)));
  return states;
}

test('before any transfer: the repository is looked at, nothing received', () => {
  assert.deepEqual(serverDownloadProgress(DOWNLOAD_START, 'Synchronising data file'), DOWNLOAD_START);
  assert.deepEqual(downloadRows(DOWNLOAD_START), { download: 'current', copy: 'waiting', bar: 'download', percent: 0 });
});

test('the download is the objects received: n of 60 of Subsurface’s score, as a percentage', () => {
  let p = serverDownloadProgress(DOWNLOAD_START, 'Transfer from storage (0/60)');
  assert.deepEqual(p, { step: 'download', received: 0 });
  p = serverDownloadProgress(p, 'Transfer from storage (30/60)');
  assert.deepEqual(p, { step: 'download', received: 0.5 });
  assert.equal(downloadRows(p).percent, 50);
  p = serverDownloadProgress(p, 'Transfer from storage (59/60)');
  assert.equal(downloadRows(p).percent, 98);
  assert.equal(downloadRows(p).download, 'current');
});

test('every object received: the download is done and the copy on the device runs, without a value', () => {
  const p = serverDownloadProgress({ step: 'download', received: 0.98 }, 'Transfer from storage (60/60)');
  assert.deepEqual(p, { step: 'copy', received: 1 });
  assert.deepEqual(downloadRows(p), { download: 'done', copy: 'current', bar: 'copy', percent: 100 });
  // The deltas are counted out of 80 once every object is there: local work, still the copy.
  assert.deepEqual(serverDownloadProgress(p, 'Transfer from storage (70/80)'), p);
  assert.deepEqual(serverDownloadProgress({ step: 'download', received: 0.5 }, 'Transfer from storage (61/80)'), p);
});

test('the reading of the dives is the copy too, even when no transfer was reported', () => {
  assert.equal(serverDownloadProgress(DOWNLOAD_START, 'Load dives from local cache').step, 'copy');
  assert.equal(serverDownloadProgress({ step: 'download', received: 0.4 }, 'Successfully opened dive data').step, 'copy');
});

test('the recorded clone of a 1400-dive logbook: never back, never a fixed number for the reading, done at the end', () => {
  const states = run(recorded);
  for (let i = 1; i < states.length; i++) {
    const order = ['listing', 'download', 'copy', 'done'];
    assert.ok(order.indexOf(states[i].step) >= order.indexOf(states[i - 1].step), `step went back at ${recorded[i]}`);
    assert.ok(states[i].received >= states[i - 1].received, `received went back at ${recorded[i]}`);
  }
  // Every sixtieth of the objects moves the percentage: no steps of 10.
  const percents = states.filter((s) => s.step === 'download').map((s) => downloadRows(s).percent);
  assert.deepEqual(percents.slice(0, 4), [0, 2, 3, 5]);
  assert.equal(new Set(percents).size, 60);
  // From the last object on, the copy runs with an indeterminate bar: no count is shown while the dives are read.
  const copyFrom = recorded.indexOf('Transfer from storage (60/60)');
  for (const s of states.slice(copyFrom)) assert.deepEqual(downloadRows(s), { download: 'done', copy: 'current', bar: 'copy', percent: 100 });
  // The logbook is ready: every step done, no bar.
  assert.deepEqual(downloadRows(downloadFinished()), { download: 'done', copy: 'done', bar: null, percent: 100 });
});

test('a message without a usable count, or another message, keeps the progress', () => {
  const p = { step: 'download', received: 0.25 };
  assert.equal(serverDownloadProgress(p, 'Transfer from storage (3/0)'), p);
  assert.equal(serverDownloadProgress(p, 'Transfer to storage (1/2)'), p);
  assert.equal(serverDownloadProgress(p, 'Done syncing with cloud storage'), p);
  assert.equal(serverDownloadProgress(p, ''), p);
  // A lower count (a second transfer in the same run) never moves the bar back.
  assert.deepEqual(serverDownloadProgress(p, 'Transfer from storage (6/60)'), p);
});

test('the sync progress: the reading after a clone moves the bar past the transfer, to the end', () => {
  let p = null;
  for (const m of recorded) p = nextProgress(m, p);
  assert.equal(p.stage, 'read');
  assert.ok(p.fraction >= 0.98, `fraction ${p.fraction}`);
  // Before the reading, the transfer alone stops at 65 %.
  let q = null;
  for (const m of recorded.slice(0, -2)) q = nextProgress(m, q);
  assert.equal(q.fraction, 0.65);
  assert.equal(nextProgress('Load dives from local cache', q).stage, 'read');
});

test('the screen uses these steps, a percentage and the copy’s indeterminate bar, not the core’s score', () => {
  const src = readFileSync(new URL('../../app/src/components/FirstLaunchServer.svelte', import.meta.url), 'utf8');
  assert.match(src, /serverDownloadProgress\(d\.progress, message\)/);
  assert.match(src, /t\('serverSteps\.progressPercent', \{ n: rows\.percent \}\)/);
  assert.match(src, /<LinearWavyProgress indeterminate /);
  assert.doesNotMatch(src, /serverSteps\.progressCount/);
  for (const lang of ['fr', 'en']) {
    const json = JSON.parse(readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8'));
    assert.equal(json.serverSteps.progressPercent.replace('{n}', '45'), '45 %');
  }
});
