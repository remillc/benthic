// The downloads Worker (desktop/downloads-worker): the fixed addresses /desktop/latest/<system>
// redirect to the installer named by electron-builder's update file of that system.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { installerFromFeed, versionFromFeed, BOT_AGENTS } from '../../desktop/downloads-worker/src/index.js';

const WIN = `version: 0.6.0
files:
  - url: Benthic-0.6.0-win.exe
    sha512: abc==
    size: 108026157
path: Benthic-0.6.0-win.exe
sha512: abc==
releaseDate: '2026-12-07T20:00:00.000Z'
`;
const MAC = `version: 0.6.0
files:
  - url: Benthic-0.6.0-mac.zip
    sha512: a==
    size: 1
  - url: Benthic-0.6.0-mac.dmg
    sha512: b==
    size: 2
path: Benthic-0.6.0-mac.zip
sha512: a==
`;

/** @param {Record<string, string>} files */
const env = (files) => ({ DOWNLOADS: { get: async (k) => (k in files ? { text: async () => files[k] } : null) } });
const get = (path, files) => worker.fetch(new Request(`https://downloads.benthicdivelog.app${path}`), env(files));

test('the installer is the file of the system\'s extension in the update file', () => {
  assert.equal(installerFromFeed(WIN, '.exe'), 'Benthic-0.6.0-win.exe');
  assert.equal(installerFromFeed(MAC, '.dmg'), 'Benthic-0.6.0-mac.dmg');
  assert.equal(installerFromFeed(MAC, '.exe'), null);
});

test('a name that leaves the folder is refused', () => {
  assert.equal(installerFromFeed('path: ../secret.exe\n', '.exe'), null);
  assert.equal(installerFromFeed('path: https://evil.example/x.exe\n', '.exe'), null);
});

test('/desktop/latest/<system> redirects to the latest installer, briefly cached', async () => {
  const r = await get('/desktop/latest/windows', { 'desktop/latest.yml': WIN });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'https://downloads.benthicdivelog.app/desktop/Benthic-0.6.0-win.exe');
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  const m = await get('/desktop/latest/mac', { 'desktop/latest-mac.yml': MAC });
  assert.equal(m.headers.get('location'), 'https://downloads.benthicdivelog.app/desktop/Benthic-0.6.0-mac.dmg');
});

test('no release yet, or another address, answers 404', async () => {
  assert.equal((await get('/desktop/latest/linux', {})).status, 404);
  assert.equal((await get('/desktop/latest/amiga', { 'desktop/latest.yml': WIN })).status, 404);
});

test('the version is the top-level one of the update file', () => {
  assert.equal(versionFromFeed(WIN), '0.6.0');
  assert.equal(versionFromFeed(WIN.replace(/\n/g, '\r\n')), '0.6.0');
  assert.equal(versionFromFeed("files:\n  version: 9.9.9\nversion: '1.0.0-rc.1'\n"), '1.0.0-rc.1');
  assert.equal(versionFromFeed('path: x.exe\n'), null);
});

test('robots and command-line tools are told apart from browsers', () => {
  for (const ua of ['Googlebot/2.1', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'facebookexternalhit/1.1', 'curl/8.4.0', 'Wget/1.21', 'Slackbot-LinkExpanding 1.0', 'Baiduspider', 'Yahoo! Slurp', 'SkypeUriPreview']) assert.ok(BOT_AGENTS.test(ua), ua);
  assert.ok(!BOT_AGENTS.test('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'));
});

const BROWSER = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';
const COUNT = { COUNT_URL: 'https://api.example/v1/desktop-downloads', COUNT_TOKEN: 'secret' };

/** One request to the Worker with `fetch` replaced: the answer, and the calls made to count it. */
async function counted(t, { method = 'GET', ua = BROWSER, vars = COUNT, answer = async () => new Response('{}') } = {}) {
  const calls = [], later = [];
  t.mock.method(globalThis, 'fetch', (url, init) => { calls.push({ url, init }); return answer(); });
  const request = new Request('https://downloads.benthicdivelog.app/desktop/latest/windows', { method, headers: { 'user-agent': ua } });
  const response = await worker.fetch(request, { ...env({ 'desktop/latest.yml': WIN }), ...vars }, { waitUntil: (p) => later.push(p) });
  await Promise.all(later);
  return { response, calls };
}

test('a redirected visitor is counted: the system and the version, with the token', async (t) => {
  const { response, calls } = await counted(t);
  assert.equal(response.status, 302);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, COUNT.COUNT_URL);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.authorization, 'Bearer secret');
  assert.deepEqual(JSON.parse(calls[0].init.body), { system: 'windows', version: '0.6.0' });
});

test('a robot, a HEAD request or a missing setting counts nothing', async (t) => {
  for (const options of [{ ua: 'Googlebot/2.1' }, { method: 'HEAD' }, { vars: { COUNT_URL: COUNT.COUNT_URL } }, { vars: { COUNT_TOKEN: 'secret' } }]) {
    const { response, calls } = await counted(t, options);
    assert.equal(response.status, 302);
    assert.equal(calls.length, 0, JSON.stringify(options));
    t.mock.restoreAll();
  }
});

test('a count that fails leaves the redirect as it is', async (t) => {
  t.mock.method(console, 'log', () => {});
  const { response } = await counted(t, { answer: async () => { throw new Error('unreachable'); } });
  assert.equal(response.status, 302);
});
