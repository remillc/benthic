// SPDX-License-Identifier: GPL-2.0
// The errors of creating the logbook on the Benthic server: a stale local copy (an account deleted, then created
// again with the same address) is a failure on the device, never « Serveur injoignable ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asServerError } from '../../app/src/lib/server-logbook.js';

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
    for (const code of ['LOCAL_COPY_EXISTS', 'NO_REPOSITORY', 'CREATE_FAILED', 'LOG_EXISTS', 'NOT_EMPTY']) {
      assert.ok(source.includes(`"${code}"`) || source.includes(`'${code}'`), `${name} knows ${code}`);
    }
  }
});
