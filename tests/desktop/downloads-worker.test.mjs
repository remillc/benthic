// The downloads Worker (desktop/downloads-worker): the fixed addresses /desktop/latest/<system>
// redirect to the installer named by electron-builder's update file of that system.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { installerFromFeed } from '../../desktop/downloads-worker/src/index.js';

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
