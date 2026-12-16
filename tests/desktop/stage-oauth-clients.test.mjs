// SPDX-License-Identifier: GPL-2.0
// The OAuth clients of a packaged desktop app (desktop/scripts/stage-oauth-clients.cjs): staged from the environment or the
// developer's file, packaged next to the resources (desktop/package.json), read there by main.cjs. Without them a packaged
// app answered « not available » for « Continuer avec Google », Google Drive, OneDrive and Dropbox.
// Run: node --test tests/desktop/stage-oauth-clients.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { stageOAuthClients, FILE } = require('../../desktop/scripts/stage-oauth-clients.cjs');
const { loadSignInClient } = require('../../desktop/provider-sign-in.cjs');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const CLIENTS = { googleSignIn: { clientId: 'sign-in.apps.googleusercontent.com', clientSecret: 'GOCSPX-test' }, microsoft: { clientId: 'ms' }, dropbox: { appKey: 'db' }, google: { clientId: '' } };

/** A fake repository root with (or without) desktop/oauth-clients.local.json, and an empty stage. */
function tree(/** @type {object | null} */ local) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-oauth-'));
  fs.mkdirSync(path.join(root, 'desktop'));
  if (local) fs.writeFileSync(path.join(root, 'desktop', FILE), JSON.stringify(local));
  return { root, stage: path.join(root, 'stage'), logs: /** @type {string[]} */ ([]) };
}

test('the developer\'s file is staged, and main.cjs\'s reader finds the Google sign-in client in it', () => {
  const t = tree(CLIENTS);
  const out = stageOAuthClients({ root: t.root, stage: t.stage, env: {}, log: (s) => t.logs.push(s) });
  assert.deepEqual(out, { source: 'file', clients: ['googleSignIn', 'microsoft', 'dropbox'] });
  assert.deepEqual(loadSignInClient(path.join(t.stage, FILE)), CLIENTS.googleSignIn);
  // The names only: no id or secret in the build's output.
  assert.ok(t.logs.every((s) => !s.includes('GOCSPX') && !s.includes('sign-in.apps')));
});

test('BC_OAUTH_CLIENTS_JSON (the workflow\'s secret) wins over the file', () => {
  const t = tree({ microsoft: { clientId: 'file' } });
  const out = stageOAuthClients({ root: t.root, stage: t.stage, env: { BC_OAUTH_CLIENTS_JSON: JSON.stringify(CLIENTS) }, log: () => {} });
  assert.equal(out.source, 'environment');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(t.stage, FILE), 'utf8')), CLIENTS);
});

test('no source: a warning, and no file left from an earlier stage', () => {
  const t = tree(null);
  fs.mkdirSync(t.stage);
  fs.writeFileSync(path.join(t.stage, FILE), '{}');
  const out = stageOAuthClients({ root: t.root, stage: t.stage, env: { BC_OAUTH_CLIENTS_JSON: '  ' }, log: (s) => t.logs.push(s) });
  assert.deepEqual(out, { source: null, clients: [] });
  assert.equal(fs.existsSync(path.join(t.stage, FILE)), false);
  assert.match(t.logs.join('\n'), /WARNING/);
});

test('a file without googleSignIn warns; one that is not JSON stops the build', () => {
  const t = tree({ microsoft: { clientId: 'ms' } });
  stageOAuthClients({ root: t.root, stage: t.stage, env: {}, log: (s) => t.logs.push(s) });
  assert.match(t.logs.join('\n'), /no googleSignIn client/);
  assert.throws(() => stageOAuthClients({ root: t.root, stage: t.stage, env: { BC_OAUTH_CLIENTS_JSON: '{nope' }, log: () => {} }), /not valid JSON/);
});

test('packaging: prepare.cjs stages the clients, electron-builder puts them next to the resources, main.cjs reads them there', () => {
  assert.match(fs.readFileSync(path.join(repo, 'desktop/scripts/prepare.cjs'), 'utf8'), /stageOAuthClients\(\{ root, stage \}\)/);
  const builder = JSON.parse(fs.readFileSync(path.join(repo, 'desktop/package.json'), 'utf8')).build;
  assert.ok(builder.extraResources.some((/** @type {any} */ r) => r.from === '../build/desktop/stage' && r.to === '.' && r.filter?.includes(FILE)));
  const main = fs.readFileSync(path.join(repo, 'desktop/main.cjs'), 'utf8');
  assert.match(main, /path\.join\(resources, 'oauth-clients\.local\.json'\)/);
  assert.match(main, /process\.resourcesPath/);
  assert.match(fs.readFileSync(path.join(repo, '.github/workflows/desktop.yml'), 'utf8'), /BC_OAUTH_CLIENTS_JSON: \$\{\{ secrets\.DESKTOP_OAUTH_CLIENTS \}\}/);
});
