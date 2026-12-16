// The page's Content-Security-Policy (app/src/lib/csp.js, written into index.html by vite.config.js; security
// assessment of 6 December 2026, M1): strict on scripts, open to what the app really loads (the map, its workers,
// the device's pictures, the desktop's media folder).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contentSecurityPolicy, MAP_HOST } from '../../app/src/lib/csp.js';

/** @param {string} policy */
const parse = (policy) => Object.fromEntries(policy.split(';').map((d) => d.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));

test('scripts: the app\'s own files only, no inline script, no eval', () => {
  const p = parse(contentSecurityPolicy({ serverUrl: 'https://api.benthicdivelog.app' }));
  assert.deepEqual(p['script-src'], ["'self'"]);
  assert.deepEqual(p['default-src'], ["'self'"]);
  for (const [name, sources] of Object.entries(p)) {
    assert.ok(!sources.includes("'unsafe-eval'"), name);
    if (name !== 'style-src') assert.ok(!sources.includes("'unsafe-inline'"), name);
    assert.ok(!sources.includes('*') && !sources.includes('https:') && !sources.includes('http:'), `${name}: no wildcard`);
  }
  assert.deepEqual(p['object-src'], ["'none'"]);
  assert.deepEqual(p['base-uri'], ["'none'"]);
  assert.deepEqual(p['frame-src'], ["'none'"]);
  assert.deepEqual(p['form-action'], ["'none'"]);
});

test('what the app needs: the map and its workers, pictures, the desktop media, the server', () => {
  const p = parse(contentSecurityPolicy({ serverUrl: 'https://api.benthicdivelog.app/v1/' }));
  assert.ok(p['connect-src'].includes(MAP_HOST) && p['img-src'].includes(MAP_HOST));
  assert.ok(p['worker-src'].includes('blob:'), 'MapLibre starts its workers from a blob: URL');
  for (const src of ['data:', 'blob:', 'app://media']) assert.ok(p['img-src'].includes(src) && p['media-src'].includes(src), src);
  assert.ok(p['connect-src'].includes('https://api.benthicdivelog.app'), 'the server\'s origin');
  assert.ok(!p['connect-src'].includes('ws:'), 'no WebSocket outside the development server');
  assert.ok(parse(contentSecurityPolicy({ dev: true }))['connect-src'].includes('ws:'), 'Vite\'s hot reload in development');
  assert.doesNotThrow(() => contentSecurityPolicy({ serverUrl: 'not an address' }));
  // The test servers of the e2e on this machine: on the development server only.
  for (const d of ['connect-src', 'img-src', 'media-src']) {
    assert.ok(parse(contentSecurityPolicy({ dev: true }))[d].includes('http://127.0.0.1:*'), d);
    assert.ok(!parse(contentSecurityPolicy({}))[d].includes('http://127.0.0.1:*'), d);
  }
});

test('index.html carries the policy right after its charset, filled in by vite.config.js', () => {
  const html = readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta charset="utf-8" \/>\s*<!--[^>]*-->\s*<meta http-equiv="Content-Security-Policy" content="%BC_CSP%" \/>/);
  // The app, and the check of the Android WebView before it (webview-check.js), both files of the app.
  const own = /<script (?:type="module" src="\/src\/main\.js"|src="\.\/webview-check\.js")><\/script>/g;
  assert.doesNotMatch(html.replace(own, ''), /<script/, 'no other script, none inline');
  const config = readFileSync(new URL('../../app/vite.config.js', import.meta.url), 'latin1');
  assert.match(config, /contentSecurityPolicyMeta\(env\.VITE_SERVER_URL/);
});
