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
  // The fake divelogs.de of the e2e: listed on the development server only.
  assert.ok(parse(contentSecurityPolicy({ dev: true, devHosts: ['http://127.0.0.1:6541/x'] }))['connect-src'].includes('http://127.0.0.1:6541'));
  assert.ok(!parse(contentSecurityPolicy({ devHosts: ['http://127.0.0.1:6541'] }))['connect-src'].includes('http://127.0.0.1:6541'));
});

test('index.html carries the policy right after its charset, filled in by vite.config.js', () => {
  const html = readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta charset="utf-8" \/>\s*<!--[^>]*-->\s*<meta http-equiv="Content-Security-Policy" content="%BC_CSP%" \/>/);
  assert.doesNotMatch(html.replace(/<script type="module" src="\/src\/main\.js"><\/script>/, ''), /<script/, 'no other script, none inline');
  const config = readFileSync(new URL('../../app/vite.config.js', import.meta.url), 'latin1');
  assert.match(config, /contentSecurityPolicyMeta\(env\.VITE_SERVER_URL/);
});
