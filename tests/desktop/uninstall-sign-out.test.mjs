// SPDX-License-Identifier: GPL-2.0
// Signing the device out at uninstall (to-do #369): the switch, the call to a fake local server, the credentials removed,
// the logbook and the data key kept, no wait longer than the limit. No real account, no real data folder.
// Run: node --test tests/desktop/uninstall-sign-out.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const so = require('../../desktop/uninstall-sign-out.cjs');
const here = path.dirname(fileURLToPath(import.meta.url));

const session = { email: 'a@example.invalid', sessionToken: 'tok-fake-123', repositoryUrl: 'x', branch: 'b', gitUsername: 'u', gitToken: 'g' };
const decrypt = (bytes) => bytes.toString('utf8'); // the fake "encryption": the file holds the JSON

/** A data folder with a session, the other credentials, a logbook and the data key. */
function dataFolder() {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-uninstall-'));
  writeFileSync(path.join(dir, 'server-session.bin'), JSON.stringify(session));
  writeFileSync(path.join(dir, 'server-session.bin.tmp'), 'x');
  writeFileSync(path.join(dir, 'git-remote.bin'), '{}');
  writeFileSync(path.join(dir, 'cloud-account.bin'), '{}');
  writeFileSync(path.join(dir, 'data-key.bin'), 'key');
  mkdirSync(path.join(dir, 'carnet'));
  writeFileSync(path.join(dir, 'carnet', 'dives.xml'), 'unsynced dives');
  return dir;
}

/** A fake server; `handler(req, res)`. @returns {Promise<{url: string, calls: any[], close: () => Promise<void>}>} */
async function fakeServer(handler) {
  const calls = [];
  const server = createServer((req, res) => {
    calls.push({ method: req.method, url: req.url, auth: req.headers.authorization });
    handler(req, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }),
  };
}

function assertSignedOutLocally(dir) {
  for (const name of so.FILES) assert.ok(!existsSync(path.join(dir, name)), `${name} removed`);
  assert.ok(!existsSync(path.join(dir, 'server-session.bin.tmp')));
  assert.equal(readFileSync(path.join(dir, 'carnet', 'dives.xml'), 'utf8'), 'unsynced dives', 'the logbook is untouched');
  assert.ok(existsSync(path.join(dir, 'data-key.bin')), 'the data key stays, as after « Se déconnecter »');
}

test('the switch is the only argument that starts it', () => {
  assert.equal(so.requested(['app.exe', '--benthic-uninstall-sign-out']), true);
  assert.equal(so.requested(['app.exe']), false);
  assert.equal(so.requested(['app.exe', '--sign-out', 'x.benthic']), false);
  assert.equal(so.requested([so.SWITCH]), false, 'argv[0] is the program');
});

test('the server ends the session with the stored token, then the credentials go', async () => {
  const dir = dataFolder();
  const server = await fakeServer((req, res) => { res.statusCode = 200; res.end('{}'); });
  try {
    const result = await so.signOutThisDevice({ userData: dir, serverUrl: server.url, decrypt, fetch });
    assert.deepEqual(result, { token: true, ended: true });
    assert.deepEqual(server.calls, [{ method: 'POST', url: '/v1/auth/sign-out', auth: 'Bearer tok-fake-123' }]);
    assertSignedOutLocally(dir);
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a server that refuses (401 already ended, 500) still leaves the device signed out locally', async () => {
  for (const status of [401, 500]) {
    const dir = dataFolder();
    const server = await fakeServer((req, res) => { res.statusCode = status; res.end(); });
    try {
      const result = await so.signOutThisDevice({ userData: dir, serverUrl: server.url, decrypt, fetch });
      assert.deepEqual(result, { token: true, ended: false });
      assertSignedOutLocally(dir);
    } finally {
      await server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('offline: nothing listens, the local session is removed', async () => {
  const dir = dataFolder();
  try {
    const result = await so.signOutThisDevice({ userData: dir, serverUrl: 'http://127.0.0.1:9', decrypt, fetch });
    assert.deepEqual(result, { token: true, ended: false });
    assertSignedOutLocally(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a server that never answers holds the uninstall no longer than the call limit', async () => {
  const dir = dataFolder();
  const server = await fakeServer(() => {});
  try {
    const t0 = Date.now();
    const result = await so.signOutThisDevice({ userData: dir, serverUrl: server.url, decrypt, fetch, callLimitMs: 300 });
    assert.ok(Date.now() - t0 < 2000);
    assert.equal(result.ended, false);
    assertSignedOutLocally(dir);
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a session that cannot be decrypted (another user, a restore) sends nothing and still removes the files', async () => {
  const dir = dataFolder();
  const server = await fakeServer((req, res) => res.end());
  try {
    const result = await so.signOutThisDevice({ userData: dir, serverUrl: server.url, decrypt: () => { throw new Error('bad key'); }, fetch });
    assert.deepEqual(result, { token: false, ended: false });
    assert.equal(server.calls.length, 0);
    assertSignedOutLocally(dir);
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('no session, no server address, an empty folder: nothing fails and nothing is sent', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-uninstall-'));
  try {
    assert.deepEqual(await so.signOutThisDevice({ userData: dir, serverUrl: '', decrypt, fetch }), { token: false, ended: false });
    assert.deepEqual(await so.signOutThisDevice({ userData: path.join(dir, 'absent'), serverUrl: 'https://x.invalid', decrypt, fetch }), { token: false, ended: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const dir2 = dataFolder();
  try {
    assert.deepEqual(await so.signOutThisDevice({ userData: dir2, serverUrl: '', decrypt, fetch }), { token: true, ended: false });
    assertSignedOutLocally(dir2);
  } finally {
    rmSync(dir2, { recursive: true, force: true });
  }
});

test('the token is never written to the console', async () => {
  const dir = dataFolder();
  const seen = [];
  const originals = ['log', 'warn', 'error'].map((k) => [k, console[k]]);
  for (const [k] of originals) console[k] = (...a) => seen.push(a.join(' '));
  try {
    await so.signOutThisDevice({ userData: dir, serverUrl: 'http://127.0.0.1:9', decrypt, fetch });
  } finally {
    for (const [k, f] of originals) console[k] = f;
    rmSync(dir, { recursive: true, force: true });
  }
  assert.ok(!seen.join('\n').includes('tok-fake-123'));
});

test('the address: https always, http to this machine only when not packaged, never with credentials', () => {
  assert.equal(so.allowedServer('https://api.benthicdivelog.app/', true), 'https://api.benthicdivelog.app');
  assert.equal(so.allowedServer('http://127.0.0.1:8080', false), 'http://127.0.0.1:8080');
  assert.equal(so.allowedServer('http://127.0.0.1:8080', true), '');
  assert.equal(so.allowedServer('http://example.com', false), '');
  assert.equal(so.allowedServer('https://u:p@example.com', true), '');
  assert.equal(so.allowedServer('', true), '');
});

test('the address is read from the resources written by the build', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bc-uninstall-res-'));
  try {
    assert.equal(so.readServerUrl(dir, true), '');
    writeFileSync(path.join(dir, 'server-url.json'), JSON.stringify({ url: 'https://api.benthicdivelog.app' }));
    assert.equal(so.readServerUrl(dir, true), 'https://api.benthicdivelog.app');
    assert.equal(so.readServerUrl(dir, true, 'http://127.0.0.1:1'), '', 'a packaged app ignores a loopback http override');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('wiring: main.cjs handles the switch before the single-instance lock, the uninstaller passes it, the build ships the address', () => {
  const main = readFileSync(path.join(here, '../../desktop/main.cjs'), 'utf8');
  assert.ok(main.indexOf('uninstallSignOut.requested') > 0);
  assert.ok(main.indexOf('uninstallSignOut.requested') < main.indexOf('requestSingleInstanceLock'));
  const nsh = readFileSync(path.join(here, '../../desktop/nsis/uninstall.nsh'), 'utf8');
  assert.ok(nsh.includes(`--benthic-uninstall-sign-out`));
  assert.equal(so.SWITCH, '--benthic-uninstall-sign-out');
  const signOut = nsh.indexOf('--benthic-uninstall-sign-out');
  assert.ok(signOut > nsh.indexOf('${ifNot} ${isUpdated}'), 'an update never signs out');
  assert.ok(signOut < nsh.indexOf('MessageBox'), 'before the question about the data');
  assert.ok(readFileSync(path.join(here, '../../desktop/package.json'), 'utf8').includes('"server-url.json"'));
});
