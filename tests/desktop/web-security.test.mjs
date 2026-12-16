// SPDX-License-Identifier: GPL-2.0
// The desktop app's locks (desktop/web-security.cjs; security assessment of 6 December 2026, M2 and M3): a window
// stays on the app, only the app's frames reach the IPC handlers, the PDF window loads only its own file.
// Run: node --test tests/desktop/web-security.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { createAppUrlCheck, lockNavigation, guardIpc, lockPdfSession, pdfRequestAllowed } = require('../../desktop/web-security.cjs');

const isAppUrl = createAppUrlCheck({ devUrl: 'http://localhost:5180/', legacyHosts: ['opendives'] });

test('the app\'s addresses: app://benthic, the hand-over page\'s old origin, the development server', () => {
  assert.ok(isAppUrl('app://benthic/index.html?settings-window=1'));
  assert.ok(isAppUrl('app://opendives/legacy-migrate.html'));
  assert.ok(isAppUrl('http://localhost:5180/index.html'));
  for (const url of ['https://example.org/', 'app://benthic.evil/', 'app://media/abc', 'file:///etc/hostname', 'http://localhost:5181/', 'http://localhost:5180.evil.org/', '', undefined]) {
    assert.equal(isAppUrl(/** @type {any} */ (url)), false, String(url));
  }
  assert.equal(createAppUrlCheck()('http://localhost:5180/'), false, 'no development server: only app://benthic');
});

/** A webContents reduced to its events and its window-open handler. */
function fakeContents() {
  const on = new Map();
  return {
    on: (name, fn) => on.set(name, fn),
    setWindowOpenHandler(fn) {
      this.openHandler = fn;
    },
    fire(name, url) {
      let prevented = false;
      on.get(name)({ preventDefault: () => (prevented = true) }, url);
      return prevented;
    },
  };
}

test('a window cannot be navigated or redirected away from the app, nor open another', () => {
  const opened = [];
  const wc = fakeContents();
  lockNavigation(wc, { isAppUrl, openExternal: (url) => opened.push(url) });
  assert.equal(wc.fire('will-navigate', 'app://benthic/index.html'), false);
  assert.equal(wc.fire('will-navigate', 'https://example.org/'), true);
  assert.equal(wc.fire('will-navigate', 'file:///C:/Windows/win.ini'), true);
  assert.equal(wc.fire('will-redirect', 'https://example.org/'), true);
  assert.equal(wc.fire('will-redirect', 'app://benthic/index.html'), false);
  assert.deepEqual(wc.openHandler({ url: 'https://benthicdivelog.app/fr/privacy' }), { action: 'deny' });
  assert.deepEqual(wc.openHandler({ url: 'javascript:alert(1)' }), { action: 'deny' });
  assert.deepEqual(opened, ['https://example.org/', 'https://benthicdivelog.app/fr/privacy'], 'web links open in the browser, nothing else');
});

test('the IPC handlers answer the app\'s frames only', async () => {
  const handlers = new Map();
  const ipcMain = {
    handle: (channel, fn) => handlers.set(channel, fn),
    handleOnce: (channel, fn) => handlers.set(channel, fn),
    on: (channel, fn) => handlers.set(channel, fn),
    once: (channel, fn) => handlers.set(channel, fn),
  };
  const refused = [];
  guardIpc(ipcMain, isAppUrl, (text) => refused.push(text));
  guardIpc(ipcMain, isAppUrl); // once only
  ipcMain.handle('bc:credentials', (_event, op) => `secret for ${op}`);
  ipcMain.on('bc:paths', (event) => (event.returnValue = { platform: 'win32' }));

  const app = { senderFrame: { url: 'app://benthic/index.html' } };
  assert.equal(await handlers.get('bc:credentials')(app, 'get'), 'secret for get');
  const outside = { senderFrame: { url: 'https://example.org/' } };
  assert.throws(() => handlers.get('bc:credentials')(outside, 'get'), /FORBIDDEN/);
  assert.throws(() => handlers.get('bc:credentials')({ senderFrame: null }, 'get'), /FORBIDDEN/);

  const sync = { senderFrame: { url: 'https://example.org/' } };
  handlers.get('bc:paths')(sync);
  assert.equal(/** @type {any} */ (sync).returnValue, null, 'sendSync gets nothing: the preload exposes no bridge');
  const ok = { senderFrame: { url: 'app://benthic/index.html' } };
  handlers.get('bc:paths')(ok);
  assert.deepEqual(/** @type {any} */ (ok).returnValue, { platform: 'win32' });
  assert.equal(refused.length, 3);
});

test('the PDF window loads its own file and data: URLs, nothing else', () => {
  const source = path.join(tmpdir(), 'share', 'Plongée 12.html');
  let onBeforeRequest;
  const pdf = lockPdfSession({ webRequest: { onBeforeRequest: (fn) => (onBeforeRequest = fn) } });
  const release = pdf.allow(source);
  const ask = (url) => {
    let answer;
    onBeforeRequest({ url }, (a) => (answer = a));
    return !answer.cancel;
  };
  assert.equal(ask(pathToFileURL(source).toString()), true);
  assert.equal(ask('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(ask(pathToFileURL(path.join(tmpdir(), 'share', 'other.html')).toString()), false);
  assert.equal(ask('file:///etc/hostname'), false);
  assert.equal(ask('https://example.org/x.png'), false);
  release();
  assert.equal(ask(pathToFileURL(source).toString()), false, 'allowed only while printing');
  assert.equal(pdfRequestAllowed('file:///%zz', new Set()), false);
});

test('main.cjs installs the locks before any window or handler, and the preload exposes nothing without an answer', () => {
  const main = readFileSync(new URL('../../desktop/main.cjs', import.meta.url), 'utf8');
  const guard = main.indexOf('guardIpc(ipcMain, isAppUrl');
  assert.ok(guard > 0 && guard < main.indexOf('ipcMain.handle('), 'ipcMain is guarded before the first handler');
  assert.ok(guard < main.indexOf('setupBridge('), 'and before the bridge registers its handlers');
  assert.match(main, /app\.on\('web-contents-created', \(_event, contents\) => lockNavigation\(contents/);
  const preload = readFileSync(new URL('../../desktop/preload.cjs', import.meta.url), 'utf8');
  assert.match(preload, /if \(fromApp\) contextBridge\.exposeInMainWorld\('benthicDesktop'/);
  const bridge = readFileSync(new URL('../../desktop/bridge.cjs', import.meta.url), 'utf8');
  assert.match(bridge, /partition: 'bc-pdf'/);
  assert.match(bridge, /!app\?\.isPackaged/);
});

test('a packaged app ignores the development switches, and its fuses close Node\'s doors (F9)', () => {
  const main = readFileSync(new URL('../../desktop/main.cjs', import.meta.url), 'utf8');
  assert.match(main, /const devEnv = \(name\) => \(app\.isPackaged \? '' : process\.env\[name\] \|\| ''\);/);
  // BC_STAGE is read in the branch of an app run from the sources only.
  const direct = [...main.matchAll(/process\.env\.(BC_\w+)/g)].map((m) => m[1]);
  assert.deepEqual(direct, ['BC_STAGE']);
  assert.match(main, /: process\.env\.BC_STAGE \|\|/);
  const fuses = JSON.parse(readFileSync(new URL('../../desktop/package.json', import.meta.url), 'utf8')).build.electronFuses;
  assert.deepEqual(fuses, { runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, onlyLoadAppFromAsar: true, enableEmbeddedAsarIntegrityValidation: true });
});
