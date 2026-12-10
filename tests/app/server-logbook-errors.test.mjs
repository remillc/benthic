// SPDX-License-Identifier: GPL-2.0
// The errors of creating the logbook on the Benthic server: a stale local copy (an account deleted, then created
// again with the same address) is a failure on the device, never « Serveur injoignable ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asServerError, openServerLogbook, pushToServer } from '../../app/src/lib/server-logbook.js';
import { gitFailureCode } from '../../plugins/benthic-core/desktop.js';

test('asServerError: device-side core codes are FAILED, not UNREACHABLE', () => {
  assert.equal(asServerError({ code: 'LOCAL_COPY_EXISTS' }).code, 'FAILED');
  assert.equal(asServerError({ code: 'NO_REPOSITORY' }).code, 'FAILED');
  assert.equal(asServerError({ code: 'NETWORK' }).code, 'UNREACHABLE');
  assert.equal(asServerError({ code: 'DENIED' }).code, 'REFUSED');
  assert.equal(asServerError({ code: 'LOG_EXISTS' }).code, 'NOT_EMPTY');
});

test('gitConnect passes the core codes through on Android, iOS and the desktop', () => {
  const root = new URL('../../plugins/benthic-core/', import.meta.url);
  const sources = {
    kotlin: readFileSync(new URL('android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt', root), 'utf8'),
    swift: readFileSync(new URL('ios/Plugin/BenthicCorePlugin.swift', root), 'utf8'),
    desktop: readFileSync(new URL('desktop.js', root), 'utf8'),
  };
  for (const [name, source] of Object.entries(sources)) {
    for (const code of ['LOCAL_COPY_EXISTS', 'NO_REPOSITORY', 'CREATE_FAILED', 'LOG_EXISTS', 'NOT_EMPTY', 'SERVER_ERROR']) {
      assert.ok(source.includes(`"${code}"`) || source.includes(`'${code}'`), `${name} knows ${code}`);
    }
  }
});

// 10 December 2026 (Christian): when the server answered, the app never says it is unreachable. Only a server that could
// not be reached (name, connection, TLS, timeout: the core's raw libgit2 message) stays NETWORK / UNREACHABLE.
test('gitConnect: NETWORK only for a server that could not be reached', () => {
  assert.equal(gitFailureCode('NOT_EMPTY'), 'NOT_EMPTY');
  assert.equal(gitFailureCode('SERVER_ERROR'), 'SERVER_ERROR');
  assert.equal(gitFailureCode('SERVER'), 'SERVER_ERROR', 'the probe of a server that answered with an error');
  assert.equal(gitFailureCode('CORE_ERROR'), 'CORE_ERROR');
  assert.equal(gitFailureCode('WRITE_LOCKED'), 'CORE_ERROR', 'any other code of the core is not the network');
  assert.equal(gitFailureCode('NETWORK'), 'NETWORK');
  assert.equal(gitFailureCode('failed to resolve address for git.example'), 'NETWORK');
  assert.equal(gitFailureCode('Cannot connect'), 'NETWORK');
  const kotlin = readFileSync(new URL('../../plugins/benthic-core/android/src/main/java/app/benthicdivelog/core/BenthicCorePlugin.kt', import.meta.url), 'utf8');
  const swift = readFileSync(new URL('../../plugins/benthic-core/ios/Plugin/BenthicCorePlugin.swift', import.meta.url), 'utf8');
  assert.match(kotlin, /code == "SERVER" -> "SERVER_ERROR"/);
  assert.match(kotlin, /-> "CORE_ERROR"/);
  assert.match(swift, /code == "SERVER" \? "SERVER_ERROR"/);
  assert.match(swift, /\? "CORE_ERROR"/);
});

test('asServerError: a server that answered with an error is SERVER, never UNREACHABLE', () => {
  assert.equal(asServerError({ code: 'SERVER_ERROR' }).code, 'SERVER');
  assert.equal(asServerError({ code: 'CREATE_FAILED' }).code, 'SERVER');
  assert.equal(asServerError({ code: 'CORE_ERROR' }).code, 'FAILED');
  assert.equal(asServerError({ code: 'NOT_EMPTY' }).code, 'NOT_EMPTY');
});

const access = { repositoryUrl: 'https://git.example/od1/logbook.git', branch: 'main', username: 'od1', token: 't' };

test('the sign-in lookup: a server that answered with an error is SERVER', async () => {
  const core = { gitCheck: async () => ({ status: 'server', empty: false, branches: [] }), gitConnect: async () => ({}), listCloudDives: async () => ({ dives: [] }) };
  await assert.rejects(openServerLogbook(/** @type {any} */ (core), access), (e) => e.code === 'SERVER');
});

test('the push: offline is UNREACHABLE (or REFUSED for the token), stopped is SERVER', async () => {
  const push = (status) => pushToServer(/** @type {any} */ ({ syncChanges: async () => status }));
  await assert.rejects(push({ status: 'offline', offlineReason: 'server' }), (e) => e.code === 'UNREACHABLE');
  await assert.rejects(push({ status: 'offline', offlineReason: 'auth' }), (e) => e.code === 'REFUSED');
  await assert.rejects(push({ status: 'stopped' }), (e) => e.code === 'SERVER');
  await push({ status: 'pushed' });
});
