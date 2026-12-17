// The photo tile sends events that read the state it writes. Called inside an $effect without `untrack`, the effect depends
// on its own output and Svelte stops it with effect_update_depth_exceeded, which froze the Download screen under the
// error report sheet. The effects that call `send` must run it untracked. The start must not ask for the device copy of
// a cloud log when no account is remembered.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('DcTile runs its state events untracked inside effects', () => {
  const src = read('app/src/components/DcTile.svelte');
  assert.match(src, /import \{ untrack \} from 'svelte'/);
  const effects = src.split('$effect(() => {').slice(1);
  for (const body of effects) {
    const block = body.slice(0, body.indexOf('\n  });'));
    if (/\bsend\(/.test(block)) assert.match(block, /untrack\(/, 'an effect calls send without untrack');
  }
});

test('the start asks for the cached cloud log only when an account is remembered', () => {
  const src = read('app/src/lib/logbook.svelte.js');
  assert.match(src, /deviceStore\.getItem\(ACCOUNT_HINT\) \? BenthicCore\.listCloudDives\(\{ cached: true \}\) : null/);
});

test('expected core rejections are not offered as reports', async () => {
  const src = read('app/src/lib/error-reports.svelte.js');
  for (const code of ['CORE_ERROR', 'NO_ACCOUNT', 'CANCELLED', 'NETWORK', 'PERMISSION']) assert.ok(src.includes(`'${code}'`), code);
});

test('a core failure that only says « account not configured » is not a report', async () => {
  const { isExpectedCoreMessage } = await import('../../plugins/benthic-core/core-api.js');
  assert.ok(isExpectedCoreMessage('Cloud account not configured'));
  assert.ok(isExpectedCoreMessage('Repository not configured'));
  assert.ok(!isExpectedCoreMessage('Out of memory'));
  assert.ok(!isExpectedCoreMessage(undefined));
});

test('divelogs.de refusing the sign-in or out of reach is an answer, not a report; a file it damaged still reports', async () => {
  const { isExpectedCoreMessage } = await import('../../plugins/benthic-core/core-api.js');
  for (const message of ['LOGIN_FAILED', 'NETWORK']) assert.ok(isExpectedCoreMessage(message), message);
  for (const message of ['INVALID_RESPONSE', 'INVALID_ARCHIVE', 'IMPORT_FAILED', 'NETWORKED']) assert.ok(!isExpectedCoreMessage(message), message);
});

test('the report of a core failure carries the JS caller', () => {
  assert.match(read('plugins/benthic-core/core-api.js'), /new Error\(\)\.stack/);
  assert.match(read('app/src/lib/error-reports.svelte.js'), /called from/);
});

test('an unreachable server is the offline state, not a report; a refused certificate still reports', async () => {
  const { isExpectedCoreMessage, isUnreachableCoreMessage } = await import('../../plugins/benthic-core/core-api.js');
  for (const message of [
    'probeCloud: Error: failed to connect to 127.0.0.1: Connection refused',
    'failed to resolve address for ssrf-cloud.example: Name or service not known',
    'Connection timed out',
    'Network is unreachable',
  ]) {
    assert.ok(isUnreachableCoreMessage(message), message);
    assert.ok(isExpectedCoreMessage(message), message);
  }
  for (const message of ['the SSL certificate is invalid: 0x08 - The certificate is not correctly signed by the trusted CA', 'Authentication failed', 'Out of memory']) {
    assert.ok(!isExpectedCoreMessage(message), message);
  }
});

test('DcTile falls back to the logo, then to the bundled silhouette (task 2026-12-17-619)', () => {
  const src = read('app/src/components/DcTile.svelte');
  assert.match(src, /import silhouette from '\.\.\/\.\.\/\.\.\/tools\/dc-images\/silhouette\.svg'/);
  assert.match(src, /onerror=\{\(\) => \(photo \? undefined : send\(\{ type: 'broken'/);
  assert.match(src, /class="bc-dc-tile--image bc-dc-tile--silhouette" src=\{silhouette\} alt=""/);
  assert.match(read('app/vite.config.js'), /__DC_BRANDS__: JSON\.stringify\(dcBrands\(\)\)/);
});
