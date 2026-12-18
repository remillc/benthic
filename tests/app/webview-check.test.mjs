// SPDX-License-Identifier: GPL-2.0
// An Android WebView too old for the app gets its own page (app/public/webview-check.js, webview-update.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (/** @type {string} */ file) => readFileSync(new URL(`../../app/${file}`, import.meta.url), 'utf8');
const android = (/** @type {string} */ chrome, release = '11') => `Mozilla/5.0 (Linux; Android ${release}; OnePlus8Pro Build/RP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/${chrome} Mobile Safari/537.36Benthic`;

/** @param {string} userAgent */
function check(userAgent) {
  const gone = /** @type {string[]} */ ([]);
  const window = /** @type {any} */ ({});
  vm.runInNewContext(read('public/webview-check.js'), { window, navigator: { userAgent }, location: { replace: (/** @type {string} */ to) => gone.push(to) } });
  return { gone, stopped: window.bcWebViewTooOld === true };
}

test('only an Android WebView below version 111 goes to the update page, and the app stops', () => {
  for (const old of ['83.0.4103.106', '91.0.4472.114', '110.0.5481.153']) assert.deepEqual(check(android(old)), { gone: ['webview-update.html'], stopped: true }, old);
  const others = [
    android('111.0.5563.116'),
    android('143.0.7499.34', '16'),
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148Benthic',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90.0.4430.0 Safari/537.36',
  ];
  for (const ua of others) assert.deepEqual(check(ua), { gone: [], stopped: false }, ua);
});

test('the minimum is the Chrome version the build targets', () => {
  const min = /MIN_WEBVIEW = (\d+)/.exec(read('public/webview-check.js'))?.[1];
  const vite = read('node_modules/vite/dist/node/chunks/node.js');
  assert.equal(min, /"chrome(\d+)"/.exec(vite)?.[1]);
  assert.doesNotMatch(read('vite.config.js'), /^\s*target:/m);
});

test('index.html runs the check before the app, and main.js stops', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('webview-check.js') > 0 && html.indexOf('webview-check.js') < html.indexOf('src/main.js'));
  assert.match(read('src/main.js'), /bcWebViewTooOld\) return;[\s\S]*import\('\.\/start\.js'\)/);
});

/** @param {string} userAgent @param {string} language */
function page(userAgent, language) {
  const texts = Object.fromEntries(['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh'].map((l) => [l, JSON.parse(read(`src/i18n/${l}.json`)).oldWebView]));
  const nodes = /** @type {Record<string, any>} */ ({ texts: { textContent: JSON.stringify(texts) }, title: {}, text: {}, action: {} });
  const document = { documentElement: /** @type {any} */ ({}), getElementById: (/** @type {string} */ id) => nodes[id] };
  vm.runInNewContext(read('public/webview-update.js'), { window: {}, document, navigator: { userAgent, language }, requestAnimationFrame: (/** @type {() => void} */ f) => f() });
  return { lang: document.documentElement.lang, title: nodes.title.textContent, text: nodes.text.textContent, action: nodes.action.textContent, href: nodes.action.href };
}

test('the page names what to update and opens it in Google Play', () => {
  const fr = page(android('83.0.4103.106'), 'fr-CA');
  assert.equal(fr.lang, 'fr');
  assert.equal(fr.title, 'Mettez à jour Android System WebView');
  assert.equal(fr.href, 'market://details?id=com.google.android.webview');
  const nine = page(android('83.0.4103.106', '9'), 'en-US');
  assert.equal(nine.title, 'Update Google Chrome');
  assert.equal(nine.href, 'market://details?id=com.android.chrome');
  assert.equal(page(android('83.0.4103.106'), 'pt-BR').lang, 'en');
  assert.equal(page(android('83.0.4103.106'), 'ja-JP').lang, 'ja');
  assert.equal(page(android('83.0.4103.106'), 'zh-TW').lang, 'zh');
  for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) for (const release of ['9', '11']) for (const value of Object.values(page(android('83.0.0.0', release), lang))) assert.ok(value);
});
