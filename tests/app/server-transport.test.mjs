import test from 'node:test';
import assert from 'node:assert/strict';
import { serverTransport } from '../../app/src/lib/server-transport.js';

// The desktop bridge sends the request over Electron's IPC, which uses structured clone: a Svelte $state proxy (the error
// report on screen) cannot be cloned, and « Envoyer » failed as if the network were missing.
test('the desktop transport sends a body that structured clone accepts, even from a proxy', async () => {
  /** @type {any} */
  let received;
  globalThis.benthicDesktop = { server: { request: async (options) => { received = structuredClone(options); return { status: 200, text: '{}' }; } } };
  try {
    const body = new Proxy({ kind: 'native', log: new Proxy(['a'], {}) }, {});
    assert.throws(() => structuredClone(body));
    const answer = await serverTransport({ method: 'POST', url: 'https://api.example/v1/error-reports', body, headers: { A: 'b' } });
    assert.equal(answer.status, 200);
    assert.deepEqual(received, { method: 'POST', url: 'https://api.example/v1/error-reports', body: { kind: 'native', log: ['a'] }, headers: { A: 'b' } });
  } finally {
    delete globalThis.benthicDesktop;
  }
});
