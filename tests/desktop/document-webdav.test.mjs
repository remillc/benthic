// SPDX-License-Identifier: GPL-2.0
// The WebDAV place of the logbook document (desktop/document-webdav.cjs) against a server of this computer.
// Run: node --test tests/desktop/document-webdav.test.mjs
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tempRoot, codeOf } from './document-harness.mjs';

const require = createRequire(import.meta.url);
const webdav = require('../../desktop/document-webdav.cjs');
const { startFakeWebdav } = require('./fake-webdav.cjs');

const root = tempRoot('webdav');
let server;
let access;
const file = path.join(root.dir, 'source');
before(async () => {
  server = await startFakeWebdav();
  access = await webdav.checkWebdav({ server: server.address, username: server.user, password: server.password });
  writeFileSync(file, 'the new content');
});
after(async () => {
  await server.close();
  root.remove();
});
beforeEach(() => {
  for (const key of Object.keys(server.trouble)) delete server.trouble[key];
});

test('the check finds the Nextcloud path of a bare address, and says what is wrong', async () => {
  assert.equal(access.baseUrl, `${server.address}/remote.php/dav/files/alice/`);
  const check = (o) => codeOf(webdav.checkWebdav({ server: server.address, username: 'alice', password: server.password, ...o }));
  assert.equal(await check({ password: 'wrong' }), 'BAD_CREDENTIALS');
  assert.equal(await check({ username: '' }), 'BAD_CREDENTIALS');
  assert.equal(await check({ server: 'http://dav.example.com' }), 'INSECURE_ADDRESS');
  assert.equal(await check({ server: 'ftp://localhost' }), 'BAD_ADDRESS');
  assert.equal(await check({ server: 'http://user:secret@localhost/' }), 'BAD_ADDRESS');
  assert.equal(await check({ server: 'http://127.0.0.1:1' }), 'NETWORK');
  server.trouble.PROPFIND = 500;
  assert.equal(await check({}), 'SERVER');
});

test('a server that is not a Nextcloud is used at its own address', async () => {
  const plain = await startFakeWebdav({ root: '/dav/' });
  try {
    const found = await webdav.checkWebdav({ server: `${plain.address}/dav`, username: plain.user, password: plain.password });
    assert.equal(found.baseUrl, `${plain.address}/dav/`);
    assert.equal(await codeOf(webdav.checkWebdav({ server: `${plain.address}/elsewhere/`, username: plain.user, password: plain.password })), 'BAD_ADDRESS');
  } finally {
    await plain.close();
  }
});

test('a new file makes its folder; a second « new » one is refused by the server', async () => {
  const seen = await webdav.upload(access, 'Dives/My log é.benthic', file, { expected: null });
  assert.ok(seen.etag);
  assert.equal(server.files.get('Dives/My log é.benthic').bytes.toString(), 'the new content');
  assert.equal(await codeOf(webdav.upload(access, 'Dives/My log é.benthic', file, { expected: null })), 'CONFLICT');
  assert.deepEqual(await webdav.list(access, ''), { folders: ['Dives'], files: [] });
  const { files } = await webdav.list(access, 'Dives');
  assert.deepEqual(files.map((f) => [f.name, f.size]), [['My log é.benthic', 15]]);
});

test('a file that changed is never written over unless it is asked', async () => {
  server.touch('a.benthic', 'one');
  const seen = await webdav.stat(access, 'a.benthic');
  server.touch('a.benthic', 'from elsewhere');
  assert.equal(await codeOf(webdav.upload(access, 'a.benthic', file, { expected: seen })), 'CONFLICT');
  assert.equal(server.files.get('a.benthic').bytes.toString(), 'from elsewhere');
  await webdav.upload(access, 'a.benthic', file, {});
  assert.equal(server.files.get('a.benthic').bytes.toString(), 'the new content');
});

test('a download gives the version it read, and leaves nothing when it fails', async () => {
  server.touch('b.benthic', 'content');
  const target = path.join(root.dir, 'down');
  const seen = await webdav.download(access, 'b.benthic', target);
  assert.equal(readFileSync(target, 'utf8'), 'content');
  assert.ok(webdav.sameVersion(seen, await webdav.stat(access, 'b.benthic')));
  const second = path.join(root.dir, 'down2');
  server.trouble.GET = 'lost';
  assert.equal(await codeOf(webdav.download(access, 'b.benthic', second)), 'NETWORK');
  assert.ok(!existsSync(second));
  delete server.trouble.GET;
  assert.equal(await codeOf(webdav.download(access, 'none.benthic', second)), 'NOT_FOUND');
});

test('the answers of the server become codes', async () => {
  for (const [status, code] of [[401, 'BAD_CREDENTIALS'], [403, 'DENIED'], [507, 'DISK_FULL'], [423, 'BUSY'], [502, 'SERVER'], ['cut', 'NETWORK']]) {
    server.trouble.PUT = status;
    assert.equal(await codeOf(webdav.upload(access, 'c.benthic', file, { expected: null })), code);
  }
  assert.ok(!server.files.has('c.benthic'));
});

test('a path never climbs out of the folder', () => {
  assert.equal(webdav.cleanPath('/a//b/'), 'a/b');
  for (const bad of ['../x', 'a/../../x', 'a\\b', 'a/./b']) assert.throws(() => webdav.cleanPath(bad), /BAD_ARGUMENT/);
});
