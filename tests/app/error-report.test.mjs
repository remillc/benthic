import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReport, clearLog, clearPending, CONSENT_KEY, contextFields, CRASH_WINDOW_MS, crashesLast30Days, deviceFromUserAgent, describeError, dropReport,
  forgetReportData, hasConsent, installIdOf, LOG_LINES, MAX_PENDING, NAV_LINES, noteCrash, noteLog, pendingReports, queueReport, recentLog,
  reportKey, SAME_REPORT_MS, sendReport, takeReport, noteBusy, busyUntil, BUSY_DEFAULT_S, RETRY_KEY,
} from '../../app/src/lib/error-report.js';
import { readFileSync } from 'node:fs';

const info = { appVersion: '0.3.0', edition: /** @type {const} */ ('beta'), platform: 'android', osVersion: 'Android 15', device: 'Pixel 8' };

/** A store in memory, as the device store answers. */
function memoryStore() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k), map };
}

test('a report keeps its fields, scrubbed, and carries no more than the contract', () => {
  const report = buildReport({
    kind: 'js',
    message: 'TypeError: cannot read x for marie@example.org',
    stack: "at f (/Users/marie/app/a.js:1:2)",
    route: '/dive/42?name=Blue Hole',
    log: ['12:00:00 error site at 43.296482, 5.369780'],
    info,
  });
  assert.deepEqual(Object.keys(report).sort(), ['appVersion', 'device', 'edition', 'kind', 'log', 'message', 'occurredAt', 'osVersion', 'platform', 'route', 'stack']);
  assert.equal(report.message, 'TypeError: cannot read x for [email]');
  assert.equal(report.stack, "at f (/Users/[user]/app/a.js:1:2)");
  assert.equal(report.route, '/dive/42');
  assert.deepEqual(report.log, ['12:00:00 error site at [coordinate], [coordinate]']);
  assert.ok(!Number.isNaN(Date.parse(report.occurredAt)));
  assert.ok(!JSON.stringify(report).includes('marie'));
});

test('the log is a ring of the last lines', () => {
  clearLog();
  for (let i = 0; i < LOG_LINES + 10; i++) noteLog('warn', `line ${i}`);
  const log = recentLog();
  assert.equal(log.length, LOG_LINES);
  assert.match(log[0], /line 10$/);
  noteLog('error', new TypeError('bad'), { a: 1 });
  assert.match(recentLog().at(-1), /error TypeError: bad \{"a":1\}$/);
  clearLog();
  assert.deepEqual(recentLog(), []);
});

test('the system and the model come from the user agent', () => {
  assert.deepEqual(deviceFromUserAgent('Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A) AppleWebKit/537.36', 'android'), { osVersion: 'Android 15', device: 'Pixel 8' });
  assert.deepEqual(deviceFromUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)', 'ios'), { osVersion: 'iOS 17.4', device: 'iPhone' });
  assert.deepEqual(deviceFromUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Electron/33.2.0 Safari/537.36', 'desktop'), { osVersion: 'Windows NT 10.0', device: 'Electron/33.2.0' });
  assert.deepEqual(deviceFromUserAgent('curl/8', 'web'), { osVersion: '', device: '' });
});

test('whatever was thrown becomes a message and a stack', () => {
  const e = new RangeError('too far');
  assert.equal(describeError(e).message, 'RangeError: too far');
  assert.ok(describeError(e).stack.includes('too far'));
  assert.equal(describeError({ code: 'CORE_ERROR', message: 'x' }).message, 'CORE_ERROR: x');
  assert.equal(describeError('plain').message, 'plain');
  assert.equal(describeError({ a: 1 }).message, '{"a":1}');
});

test('the queue keeps a fault once, at most MAX_PENDING, and drops what was answered', () => {
  const store = memoryStore();
  const make = (m) => buildReport({ kind: 'js', message: m, info });
  assert.equal(queueReport(store, make('a')), true);
  assert.equal(queueReport(store, make('a')), false);
  for (const m of ['b', 'c', 'd', 'e', 'f']) queueReport(store, make(m));
  const list = pendingReports(store);
  assert.equal(list.length, MAX_PENDING);
  assert.equal(list[0].message, 'b');
  dropReport(store, make('b'));
  assert.equal(pendingReports(store).length, MAX_PENDING - 1);
  for (const r of pendingReports(store)) dropReport(store, r);
  assert.equal(store.map.size, 0);
  store.setItem('bc.errorReports', 'not json');
  assert.deepEqual(pendingReports(store), []);
  assert.equal(reportKey(make('x')), reportKey(make('x')));
});

test('sending: sent, offline (kept) and refused (dropped)', async () => {
  const report = buildReport({ kind: 'js', message: 'boom', info });
  const calls = [];
  const apiError = '{"error":{"code":"INVALID_REQUEST","message":"x"}}';
  const answer = (status, text = status >= 400 ? apiError : '{}') => async (request) => (calls.push(request), { status, text });
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer(200) }), 'sent');
  assert.equal(calls[0].url, 'http://s/v1/error-reports');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].body, report);
  assert.equal(calls[0].headers, undefined);
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer(429) }), 'offline');
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer(503) }), 'offline');
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer(400) }), 'refused');
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer(413) }), 'refused');
  // Not the API judging the report: kept, never dropped as if refused.
  for (const status of [301, 401, 403, 404, 405, 0, undefined]) {
    assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer(status, '<html>blocked</html>') }), 'offline', `status ${status}`);
  }
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer(400, '<html>Bad Request</html>') }), 'offline');
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: async () => { throw new Error('network'); } }), 'offline');
  assert.equal(await sendReport(report, { baseUrl: '', transport: answer(200) }), 'offline');
});

test('a report carries the navigation trace after the log: scrubbed lines, at most NAV_LINES of them', () => {
  const nav = Array.from({ length: NAV_LINES + 5 }, (_, i) => `nav 10:27:42:${String(i).padStart(3, '0')} back logbook from /dives/${i} | +40 route logbook / (1)`);
  nav[nav.length - 1] = 'nav 10:27:50:000 route logbook /sites/ for marie@example.org';
  const report = buildReport({ kind: 'js', message: 'boom', log: ['12:00:00 route /dives/3'], nav, info });
  assert.equal(report.log.length, 1 + NAV_LINES);
  assert.equal(report.log[0], '12:00:00 route /dives/3');
  assert.ok(report.log.slice(1).every((line) => line.startsWith('nav ')));
  assert.equal(report.log[report.log.length - 1], 'nav 10:27:50:000 route logbook /sites/ for [email]');
  // The server takes up to 200 lines of 500 characters (docs/architecture.md, section 11.9).
  assert.ok(LOG_LINES + NAV_LINES <= 200);
});

/** A context with every field, as error-reports.svelte.js builds it. */
const fullContext = {
  buildCommit: 'a8af43c', coreVersion: '6.0.5738 258beb4', locale: 'fr-CA', utcOffset: -300, memoryFree: 1.5e9, memoryTotal: 8e9,
  storageFree: 42e9, sessionSeconds: 61.6, plan: /** @type {const} */ ('plus'), diveCount: 312, diveComputer: { model: 'Shearwater Perdix 2', firmware: '92' },
  installId: '3f0c9a52-6d1e-4b7a-9c43-2a1f5e8d7b10', crashesLast30Days: 2,
};

test('a report carries the new fields of the contract, and nothing else', () => {
  const report = buildReport({ kind: 'core', message: 'boom', info, context: fullContext });
  // The server refuses unknown fields (task 2026-12-06-529): exactly these names.
  assert.deepEqual(Object.keys(report).sort(), [
    'appVersion', 'buildCommit', 'coreVersion', 'crashesLast30Days', 'device', 'diveComputer', 'diveCount', 'edition', 'installId', 'kind', 'locale', 'log',
    'memoryFree', 'memoryTotal', 'message', 'occurredAt', 'osVersion', 'plan', 'platform', 'route', 'sessionSeconds', 'stack', 'storageFree', 'utcOffset',
  ]);
  assert.equal(report.buildCommit, 'a8af43c');
  assert.equal(report.coreVersion, '6.0.5738 258beb4');
  assert.equal(report.locale, 'fr-CA');
  assert.equal(report.utcOffset, -300);
  assert.equal(report.memoryFree, 1500000000);
  assert.equal(report.sessionSeconds, 62);
  assert.equal(report.plan, 'plus');
  assert.equal(report.diveCount, 312);
  assert.deepEqual(report.diveComputer, { model: 'Shearwater Perdix 2', firmware: '92' });
  assert.equal(report.crashesLast30Days, 2);
});

test('a field the platform does not give, or a wrong one, is left out', () => {
  assert.deepEqual(contextFields({}), {});
  assert.deepEqual(contextFields({
    buildCommit: 'not a commit', locale: 'fr CA; drop', utcOffset: 5000, memoryFree: -1, memoryTotal: Number.NaN, storageFree: undefined,
    // @ts-expect-error a wrong plan
    plan: 'gold', diveCount: Infinity, installId: 'marie@example.org', diveComputer: { model: '' }, coreVersion: '',
  }), {});
  assert.deepEqual(Object.keys(buildReport({ kind: 'js', message: 'x', info })).length, 11);
});

test('the new text fields are scrubbed: no e-mail, path, token or position in the dive computer or the core version', () => {
  const report = buildReport({
    kind: 'core', message: 'x', info,
    context: { diveComputer: { model: 'Perdix of marie@example.org at 43.296482, 5.369780', firmware: 'token=abcdef123456' }, coreVersion: '6.0 /Users/marie/c' },
  });
  assert.deepEqual(report.diveComputer, { model: 'Perdix of [email] at [coordinate], [coordinate]', firmware: 'token=[token]' });
  assert.equal(report.coreVersion, '6.0 /Users/[user]/c');
  assert.ok(!JSON.stringify(report).includes('marie'));
});

test('a report holds none of the forbidden data, whatever the error says', () => {
  const report = buildReport({
    kind: 'js',
    message: 'Sync failed for marie.tremblay@example.org with Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig at lat=45.501689',
    stack: 'at sync (file:///C:/Users/marie/app.js:1:1)\nat /home/marie/x.js',
    route: '/dives/42?site=Blue%20Hole#buddy',
    log: ['12:00 warn token=s3cr3tvalue1234 site 45°30\'06"N', 'password: hunter2xyz'],
    info,
    context: fullContext,
  });
  const text = JSON.stringify(report);
  for (const forbidden of ['marie', 'example.org', 'eyJ', 's3cr3t', 'hunter2', '45.501689', '45°30', 'Blue', 'buddy']) assert.ok(!text.includes(forbidden), forbidden);
});

test('the same report is taken once every 10 minutes per device', () => {
  const store = memoryStore();
  const report = buildReport({ kind: 'js', message: 'boom', stack: 'at a\nat b\nat c\nat d', info });
  const t0 = Date.parse('2026-12-07T10:00:00Z');
  assert.equal(takeReport(store, report, t0), true);
  assert.equal(takeReport(store, report, t0 + 60_000), false);
  // Another stack below the third frame is the same report.
  assert.equal(takeReport(store, buildReport({ kind: 'js', message: 'boom', stack: 'at a\nat b\nat c\nat z', info }), t0 + 120_000), false);
  assert.equal(takeReport(store, buildReport({ kind: 'core', message: 'boom', stack: 'at a\nat b\nat c', info }), t0 + 120_000), true);
  assert.equal(takeReport(store, report, t0 + SAME_REPORT_MS - 1), false);
  assert.equal(takeReport(store, report, t0 + SAME_REPORT_MS), true);
});

test('crashes of the last 30 days are counted on the installation', () => {
  const store = memoryStore();
  const t0 = Date.parse('2026-12-07T10:00:00Z');
  assert.equal(crashesLast30Days(store, t0), 0);
  assert.equal(noteCrash(store, t0 - CRASH_WINDOW_MS - 1), 1);
  // The first one is more than 30 days before this one: it no longer counts.
  assert.equal(noteCrash(store, t0), 1);
  assert.equal(noteCrash(store, t0 + 1000), 2);
  assert.equal(crashesLast30Days(store, t0 + CRASH_WINDOW_MS + 500), 1);
});

test('the installation id: random, kept, new after a reinstall or after the consent was turned off', () => {
  const store = memoryStore();
  let n = 0;
  const random = () => `00000000-0000-4000-8000-00000000000${n++}`;
  const first = installIdOf(store, { installedAt: 1000, random });
  assert.equal(installIdOf(store, { installedAt: 1000, random }), first);
  assert.equal(installIdOf(store, { random }), first, 'a platform without an install time keeps the id');
  const reinstalled = installIdOf(store, { installedAt: 2000, random });
  assert.notEqual(reinstalled, first);
  forgetReportData(store);
  assert.notEqual(installIdOf(store, { installedAt: 2000, random }), reinstalled);
  assert.match(installIdOf(memoryStore()), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('the consent is off unless the diver turned it on; turning it off forgets what waits', () => {
  const store = memoryStore();
  assert.equal(hasConsent(store), false);
  store.setItem(CONSENT_KEY, 'false');
  assert.equal(hasConsent(store), false);
  store.setItem(CONSENT_KEY, 'true');
  assert.equal(hasConsent(store), true);
  queueReport(store, buildReport({ kind: 'js', message: 'a', info }));
  installIdOf(store);
  noteCrash(store);
  takeReport(store, buildReport({ kind: 'js', message: 'b', info }));
  forgetReportData(store);
  assert.deepEqual([...store.map.keys()], [CONSENT_KEY]);
  queueReport(store, buildReport({ kind: 'js', message: 'c', info }));
  clearPending(store);
  assert.deepEqual(pendingReports(store), []);
});

test('no dialog: the report sheet and its texts are gone, the app sends only with consent', () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  assert.ok(!read('app/src/App.svelte').includes('ErrorReportHost'));
  for (const lang of ['fr', 'en']) assert.equal(JSON.parse(read(`app/src/i18n/${lang}.json`)).errorReport, undefined, lang);
  const src = read('app/src/lib/error-reports.svelte.js');
  assert.match(src, /const canSend = \(\) => reportConsent\.on && !!serverUrl\(\);/);
  assert.match(src, /if \(!canSend\(\) \|\| built >= MAX_PER_SESSION\) return;/);
  assert.match(src, /else forgetReportData\(deviceStore\);/);
});

test('the device information of a report comes from every platform: Kotlin, Swift and the desktop', () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  assert.match(read('plugins/benthic-core/core-api.js'), /reportDeviceInfo: \(\) => native\.reportDeviceInfo\(\)/);
  assert.match(read('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt'), /fun reportDeviceInfo\(call: PluginCall\)/);
  assert.match(read('plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/CrashReporter.kt'), /firstInstallTime/);
  const swift = read('plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift');
  assert.match(swift, /CAPPluginMethod\(name: "reportDeviceInfo"/);
  assert.match(swift, /@objc func reportDeviceInfo\(_ call: CAPPluginCall\)/);
  assert.match(read('plugins/benthic-core/desktop.js'), /async reportDeviceInfo\(\)/);
  assert.match(read('desktop/preload.cjs'), /deviceInfo: \(\) => invoke\('bc:crash', 'deviceInfo'\)/);
});

test('the fields follow the rules of the server (task 529): a value it would refuse is left out, never sent', () => {
  // UTC−5 is -300 minutes (east of UTC); the server takes -840 to 840.
  assert.equal(contextFields({ utcOffset: -300 }).utcOffset, -300);
  assert.equal(contextFields({ utcOffset: 840 }).utcOffset, 840);
  assert.equal(contextFields({ utcOffset: 841 }).utcOffset, undefined);
  // installId: 6 to 64 of [A-Za-z0-9_-].
  assert.equal(contextFields({ installId: 'abc-12' }).installId, 'abc-12');
  assert.equal(contextFields({ installId: 'abc12' }).installId, undefined);
  assert.equal(contextFields({ installId: 'x'.repeat(65) }).installId, undefined);
  assert.equal(contextFields({ installId: 'a b c d e f' }).installId, undefined);
  // buildCommit: 4 to 40 hexadecimal characters.
  assert.equal(contextFields({ buildCommit: 'a8af' }).buildCommit, 'a8af');
  assert.equal(contextFields({ buildCommit: 'A8AF43C' }).buildCommit, 'a8af43c');
  assert.equal(contextFields({ buildCommit: 'a8a' }).buildCommit, undefined);
  assert.equal(contextFields({ buildCommit: 'f'.repeat(41) }).buildCommit, undefined);
  // plan: free or plus only.
  assert.equal(contextFields({ plan: 'free' }).plan, 'free');
  // @ts-expect-error a wrong plan
  assert.equal(contextFields({ plan: 'Plus' }).plan, undefined);
  // diveComputer: an object { model, firmware }, the firmware left out when unknown (0 in the core's result).
  assert.deepEqual(contextFields({ diveComputer: { model: 'Suunto D5', firmware: 0 } }).diveComputer, { model: 'Suunto D5' });
  assert.deepEqual(contextFields({ diveComputer: { model: 'Suunto D5', firmware: 1234 } }).diveComputer, { model: 'Suunto D5', firmware: '1234' });
  // Ranges: whole numbers, bytes up to 1 PiB, dives up to a million, crashes up to 100 000, a session up to ten years.
  assert.equal(contextFields({ memoryFree: 2 ** 51 }).memoryFree, undefined);
  assert.equal(contextFields({ diveCount: 1_000_001 }).diveCount, undefined);
  assert.equal(contextFields({ crashesLast30Days: 100_001 }).crashesLast30Days, undefined);
  assert.equal(contextFields({ sessionSeconds: 11 * 366 * 86400 }).sessionSeconds, undefined);
  assert.equal(contextFields({ coreVersion: 'x'.repeat(50) }).coreVersion?.length, 41, '40 characters and the ellipsis of scrub()');
});

test('429: the report is kept, the Retry-After of the server is noted, nothing is tried before it, and the app never loops', async () => {
  const store = memoryStore();
  const report = buildReport({ kind: 'js', message: 'boom', info });
  let calls = 0;
  /** @type {(number|undefined)[]} */
  const busy = [];
  const answer = (text) => async () => (calls++, { status: 429, text });
  const onBusy = (s) => busy.push(s);
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer('{"error":{"code":"TOO_MANY_REPORTS","message":"x","retryAfterSeconds":1200}}'), onBusy }), 'offline');
  assert.equal(await sendReport(report, { baseUrl: 'http://s', transport: answer('<html>busy</html>'), onBusy }), 'offline');
  assert.deepEqual(busy, [1200, undefined]);
  assert.equal(calls, 2, 'one request per call: no retry loop inside sendReport');
  // Not a 429: onBusy is not called.
  await sendReport(report, { baseUrl: 'http://s', transport: async () => ({ status: 503, text: '' }), onBusy });
  assert.equal(busy.length, 2);
  const t0 = Date.parse('2026-12-07T10:00:00Z');
  assert.equal(busyUntil(store, t0), 0);
  assert.equal(noteBusy(store, 1200, t0), t0 + 1_200_000);
  assert.equal(busyUntil(store, t0 + 60_000), t0 + 1_200_000);
  assert.equal(busyUntil(store, t0 + 1_200_000), 0, 'tried again once the wait is over');
  assert.equal(noteBusy(store, undefined, t0), t0 + BUSY_DEFAULT_S * 1000);
  assert.equal(noteBusy(store, 1, t0), t0 + 60_000, 'at least a minute');
  assert.equal(noteBusy(store, 10 ** 9, t0), t0 + 6 * 3600 * 1000, 'at most six hours');
  forgetReportData(store);
  assert.equal(store.getItem(RETRY_KEY), null, 'consent off forgets the wait too');
  // The flush stops at the first report the server does not take, and waits for the timer of the Retry-After.
  const src = readFileSync(new URL('../../app/src/lib/error-reports.svelte.js', import.meta.url), 'utf8');
  assert.ok(src.includes('const wait = busyUntil(deviceStore);') && src.includes('retryLater(wait);'), 'no try before the wait is over');
  assert.ok(src.includes("if (result === 'offline') return;"), 'the flush stops at the first report not taken');
});
