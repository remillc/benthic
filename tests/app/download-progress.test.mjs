// The texts under the download's progress ring (task 2026-12-05-515): the time left (shown above 30 s only, once it
// can be estimated, rounded, without jumping), the hint that names the dive computer, no pill over USB.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TimeLeft, keepNearKey, overUsb, roundTimeLeft } from '../../app/src/lib/download-progress.js';

const json = (lang) => JSON.parse(readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8'));

/**
 * Runs a download whose fraction grows evenly over `totalMs`, with `dives` dives spread over it, ticking every 250 ms
 * (as the page does); returns every value seen with its time.
 */
function run(totalMs, dives, { from = 0 } = {}) {
  const t = new TimeLeft();
  const seen = [];
  for (let now = 250; now <= totalMs; now += 250) {
    const fraction = Math.min(1, now / totalMs);
    const received = Math.floor((now / totalMs) * dives);
    const v = t.update({ now: from + now, fraction, dives: received });
    seen.push({ now, v });
  }
  return seen;
}

test('rounding: less than a minute, about 1 min, about n min', () => {
  assert.deepEqual(roundTimeLeft(10_000), { unit: 'less' });
  assert.deepEqual(roundTimeLeft(59_999), { unit: 'less' });
  assert.deepEqual(roundTimeLeft(60_000), { unit: 'min', n: 1 });
  assert.deepEqual(roundTimeLeft(89_999), { unit: 'min', n: 1 });
  assert.deepEqual(roundTimeLeft(90_000), { unit: 'min', n: 2 });
  assert.deepEqual(roundTimeLeft(5 * 60_000 + 20_000), { unit: 'min', n: 5 });
});

test('a download of 30 s or less never shows a time', () => {
  for (const total of [8_000, 20_000, 30_000]) {
    for (const dives of [0, 1, 3, 10]) assert.ok(run(total, dives).every((s) => s.v === null), `${total} ms, ${dives} dives`);
  }
});

test('nothing before the first dive or 5 s of data', () => {
  const t = new TimeLeft();
  // About 1 % a second, from 1 s: a long download, but no dive yet and under 5 s of data.
  assert.equal(t.update({ now: 1_000, fraction: 0.01, dives: 0 }), null);
  assert.equal(t.update({ now: 4_000, fraction: 0.04, dives: 0 }), null);
  // The first dive allows an estimate.
  assert.deepEqual(t.update({ now: 4_500, fraction: 0.05, dives: 1 }), { unit: 'min', n: 1 });
  // Without a dive, 5 s of data allow it.
  const u = new TimeLeft();
  u.update({ now: 1_000, fraction: 0.01, dives: 0 });
  assert.equal(u.update({ now: 5_500, fraction: 0.05, dives: 0 }), null);
  assert.deepEqual(u.update({ now: 6_000, fraction: 0.07, dives: 0 }), { unit: 'min', n: 1 });
});

test('a long download shows the time after the first dive, rounded, changing at most every 5 s', () => {
  const seen = run(4 * 60_000, 8);
  const shown = seen.find((s) => s.v);
  assert.ok(shown, 'a time shows');
  // The first data at 250 ms, the first dive at 30 s: the time shows once 5 s of data are in.
  assert.equal(shown.now, 5_250);
  let last = shown;
  for (const s of seen) {
    if (s.now <= shown.now || JSON.stringify(s.v) === JSON.stringify(last.v)) continue;
    assert.ok(s.now - last.now >= 5_000, `changed after ${s.now - last.now} ms at ${s.now}`);
    last = s;
  }
  // Even pace: the minutes only go down.
  const minutes = seen.filter((s) => s.v).map((s) => (s.v.unit === 'less' ? 0 : s.v.n));
  for (let i = 1; i < minutes.length; i++) assert.ok(minutes[i] <= minutes[i - 1], 'never goes back up');
  // Near the end, « moins d’une minute »; done, nothing.
  assert.deepEqual(seen.find((s) => s.now === 4 * 60_000 - 10_000).v, { unit: 'less' });
  assert.equal(seen.at(-1).v, null);
});

test('reset starts a new estimate', () => {
  const t = new TimeLeft();
  t.update({ now: 1_000, fraction: 0.01, dives: 1 });
  assert.ok(t.update({ now: 2_000, fraction: 0.02, dives: 1 }));
  t.reset();
  assert.equal(t.shown, null);
  assert.equal(t.update({ now: 3_000, fraction: 0.5, dives: 0 }), null);
});

test('the hint names the dive computer; with no name the old sentences; over USB the cable pill (task 2026-12-16-612, android-telechargement-usb-encours)', () => {
  assert.equal(keepNearKey('phone', 'Perdix 2', false), 'download.keepNear.phone');
  assert.equal(keepNearKey('desktop', 'Perdix 2', false), 'download.keepNear.desktop');
  assert.equal(keepNearKey('tablet', '', false), 'download.keepNearNoName.tablet');
  assert.equal(keepNearKey('phone', 'Perdix 2', true), 'download.keepCable');
  assert.equal(keepNearKey('desktop', '', true), 'download.keepCable');
  assert.equal(overUsb({ transport: 'serial' }), true);
  assert.equal(overUsb({ transport: 'usbhid' }), true);
  assert.equal(overUsb({ transport: 'bluetooth' }), false);
  assert.equal(overUsb({}), false);
  assert.equal(overUsb(null), false);
});

test('the texts, French and English', () => {
  const fr = json('fr').download;
  const en = json('en').download;
  assert.equal(fr.keepNear.phone, 'Gardez le téléphone près du {product}');
  assert.equal(fr.keepNear.iphone, 'Gardez l’iPhone près du {product}');
  assert.equal(fr.keepNear.tablet, 'Gardez la tablette près du {product}');
  assert.equal(fr.keepNear.desktop, 'Gardez le {product} près de cet ordinateur');
  assert.equal(fr.keepNearNoName.phone, 'Gardez le téléphone près de l’ordinateur.');
  assert.equal(fr.keepNearNoName.desktop, 'Gardez l’ordinateur de plongée près de cet ordinateur.');
  assert.equal(en.keepNear.phone, 'Keep your phone near the {product}');
  assert.equal(en.keepNear.iphone, 'Keep your iPhone near the {product}');
  assert.equal(en.keepNear.tablet, 'Keep your tablet near the {product}');
  assert.equal(en.keepNear.desktop, 'Keep the {product} near this computer');
  assert.equal(fr.progress.timeLeft.less, 'moins d’une minute restante');
  assert.equal(fr.progress.timeLeft.min.one, 'environ {n} min restante');
  assert.equal(en.progress.timeLeft.less, 'less than a minute left');
  assert.equal(en.progress.timeLeft.min.one, 'about {n} min left');
  assert.equal(en.progress.timeLeft.min.other, 'about {n} min left');
  assert.equal(fr.progress.withTime, '{received} · {time}');
});

test('the numbers the received dives will take: after the last one, oldest first; none for an older dive', async () => {
  const { expectedNumbers } = await import('../../app/src/lib/download-progress.js');
  const rows = [{ date: '2026-11-08T10:42:00' }, { date: '2026-11-04T14:05:00' }];
  assert.deepEqual(expectedNumbers(rows, { number: 10, date: '2026-10-01T09:00:00' }), [12, 11]);
  assert.deepEqual(expectedNumbers(rows, { number: 0, date: '' }), [2, 1]);
  assert.deepEqual(expectedNumbers(rows, { number: 10, date: '2026-11-05T09:00:00' }), [11, undefined]);
  assert.deepEqual(expectedNumbers([{ date: '2026-11-08T10:42:00', number: 40 }], { number: 10, date: '' }), [40]);
});
