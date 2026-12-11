// Beta testers' feedback (task 2026-12-11-579): who sees the « Signaler » tab, what a feedback carries, the queue of the
// feedbacks written offline (sent later, once each), and the server's answers (benthic-server, docs/feedback.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_QUEUE_MAX,
  FEEDBACK_SCREENSHOT_MAX,
  FEEDBACK_TYPES,
  appLine,
  betaTesterOf,
  betaTesterValue,
  canSendFeedback,
  decodedSize,
  deviceLine,
  enqueue,
  feedbackBody,
  feedbackContext,
  feedbackItem,
  feedbackOutcome,
  flushQueue,
  newClientId,
  readQueue,
  rememberedBetaTester,
  showsFeedbackTab,
  systemName,
  thumbnailSize,
} from '../../app/src/lib/feedback.js';
import { createServerApi, overviewOf } from '../../app/src/lib/server-api.js';

const context = { appVersion: '0.8.0', appBuild: '412', platform: 'android', osVersion: 'Android 15', deviceModel: 'Pixel 8', language: 'fr', screen: 'Carnet' };

test('the tab shows only for a signed-in Benthic+ account the server calls a beta tester', () => {
  assert.equal(showsFeedbackTab({ signedIn: true, subscribed: true }, true), true);
  assert.equal(showsFeedbackTab({ signedIn: true, subscribed: true }, false), false, 'another subscriber');
  assert.equal(showsFeedbackTab({ signedIn: true, subscribed: false }, true), false, 'the free version');
  assert.equal(showsFeedbackTab({ signedIn: false, subscribed: false }, true), false, 'local mode');
});

test('the flag: the server says it in GET /v1/account; it is remembered per account', () => {
  assert.equal(betaTesterOf({ betaTester: true }), true);
  assert.equal(betaTesterOf({ betaTester: 'yes' }), false);
  assert.equal(betaTesterOf({}), false);
  assert.equal(overviewOf({ betaTester: true }).betaTester, true);
  assert.equal(overviewOf({ betaTester: false }).betaTester, false);
  assert.equal('betaTester' in overviewOf({}), false);
  const stored = betaTesterValue('Tester@Example.com', true);
  assert.equal(rememberedBetaTester(stored, 'tester@example.com'), true);
  assert.equal(rememberedBetaTester(stored, 'other@example.com'), false, 'another account does not inherit it');
  assert.equal(rememberedBetaTester(betaTesterValue('tester@example.com', false), 'tester@example.com'), false);
  assert.equal(rememberedBetaTester('not json', 'tester@example.com'), false);
  assert.equal(rememberedBetaTester(null, 'tester@example.com'), false);
});

test('Envoyer stays off until the description has text, and up to 5000 characters', () => {
  assert.equal(canSendFeedback(''), false);
  assert.equal(canSendFeedback('   \n  '), false);
  assert.equal(canSendFeedback('Le total est faux.'), true);
  assert.equal(canSendFeedback('é'.repeat(5000)), true, 'characters, not bytes');
  assert.equal(canSendFeedback('a'.repeat(5001)), false);
});

test('each type is sent with the server’s value; an unknown one becomes Bogue', () => {
  assert.deepEqual(FEEDBACK_TYPES, ['bug', 'ui', 'suggestion', 'idea']);
  for (const type of FEEDBACK_TYPES) assert.equal(feedbackBody(feedbackItem({ clientId: 'c', type, text: 'x', attach: false, context })).type, type);
  assert.equal(feedbackItem({ clientId: 'c', type: 'rant', text: 'x', attach: false, context }).type, 'bug');
});

test('the screenshot goes only when the box is checked, without its data: prefix, and never over 2 MB', () => {
  const shot = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  assert.equal(feedbackItem({ clientId: 'c', type: 'bug', text: 'x', attach: false, screenshot: shot, context }).screenshot, undefined);
  assert.equal(feedbackItem({ clientId: 'c', type: 'bug', text: 'x', attach: true, screenshot: shot, context }).screenshot, '/9j/4AAQSkZJRg==');
  assert.equal(feedbackItem({ clientId: 'c', type: 'bug', text: 'x', attach: true, screenshot: null, context }).screenshot, undefined);
  const big = 'A'.repeat(Math.ceil((FEEDBACK_SCREENSHOT_MAX + 3) / 3) * 4);
  assert.ok(decodedSize(big) > FEEDBACK_SCREENSHOT_MAX);
  assert.equal(feedbackItem({ clientId: 'c', type: 'bug', text: 'x', attach: true, screenshot: big, context }).screenshot, undefined);
  assert.equal(decodedSize('QUJD'), 3);
  assert.equal(decodedSize('QUI='), 2);
});

test('the body carries exactly the contract’s fields: nothing from the logbook', () => {
  const item = feedbackItem({ clientId: '6f1c2a4e-1b0d-4c9a-9a57-2f7c1d3e8b10', type: 'ui', text: '  Le total.\nLa liste.  ', attach: false, context: { ...context, dives: 9, site: 'Lac' } });
  const body = feedbackBody(item);
  assert.deepEqual(Object.keys(body).sort(), ['clientId', 'context', 'text', 'type']);
  assert.equal(body.text, 'Le total.\nLa liste.', 'trimmed, line breaks kept');
  assert.deepEqual(Object.keys(/** @type {any} */ (body.context)).sort(), ['appBuild', 'appVersion', 'deviceModel', 'language', 'osVersion', 'platform', 'screen']);
});

test('the context is cleaned and cut to the server’s lengths', () => {
  const c = feedbackContext({ appVersion: 'v'.repeat(60), screen: '  Carnet\n ', deviceModel: '', unknown: 'x' });
  assert.equal(c.appVersion.length, 40);
  assert.equal(c.screen, 'Carnet');
  assert.equal('deviceModel' in c, false);
  assert.equal('unknown' in c, false);
});

test('what each answer means for the queue', () => {
  assert.equal(feedbackOutcome(200), 'sent');
  assert.equal(feedbackOutcome(201), 'sent');
  for (const s of [400, 401, 403, 413]) assert.equal(feedbackOutcome(s), 'refused', String(s));
  for (const s of [429, 500, 502, 503]) assert.equal(feedbackOutcome(s), 'retry', String(s));
  assert.equal(feedbackOutcome(undefined), 'retry', 'no answer: the network');
});

test('offline: queued with its clientId and screenshot, sent later once, in order', async () => {
  let queue = readQueue(null);
  const a = feedbackItem({ clientId: 'a', type: 'bug', text: 'one', attach: true, screenshot: 'QUJD', context });
  const b = feedbackItem({ clientId: 'b', type: 'idea', text: 'two', attach: false, context });
  queue = enqueue(enqueue(queue, a), b);
  queue = enqueue(queue, a);
  assert.deepEqual(queue.map((i) => i.clientId), ['b', 'a'], 'the same clientId is kept once');
  queue = readQueue(JSON.stringify(queue));
  assert.equal(queue[1].screenshot, 'QUJD');

  // No network: nothing leaves the queue.
  let r = await flushQueue(queue, async () => undefined);
  assert.deepEqual(r.queue.map((i) => i.clientId), ['b', 'a']);
  assert.deepEqual(r.sent, []);

  // The first goes, the server is busy for the second: it waits, with the same clientId.
  const seen = [];
  r = await flushQueue(queue, async (item) => {
    seen.push(item.clientId);
    return item.clientId === 'b' ? 200 : 503;
  });
  assert.deepEqual(r.sent, ['b']);
  assert.deepEqual(r.queue.map((i) => i.clientId), ['a']);

  // Back again: sent, then the queue is empty; a refused one is dropped.
  r = await flushQueue(r.queue, async (item) => {
    seen.push(item.clientId);
    return 200;
  });
  assert.deepEqual(r.queue, []);
  assert.deepEqual(seen, ['b', 'a', 'a'], 'each sent until the server took it, never after');
  r = await flushQueue([b], async () => 400);
  assert.deepEqual(r.refused, ['b']);
  assert.deepEqual(r.queue, []);
  // A send that throws counts as no answer.
  r = await flushQueue([b], async () => {
    throw new Error('offline');
  });
  assert.deepEqual(r.queue.map((i) => i.clientId), ['b']);
});

test('the queue keeps the latest feedbacks when full, and survives a bad value', () => {
  let queue = [];
  for (let i = 0; i < FEEDBACK_QUEUE_MAX + 3; i++) queue = enqueue(queue, { clientId: String(i), type: 'bug', text: 't', context: {} });
  assert.equal(queue.length, FEEDBACK_QUEUE_MAX);
  assert.equal(queue[0].clientId, '3');
  assert.deepEqual(readQueue('{oops'), []);
  assert.deepEqual(readQueue('[{"text":"no id"}]'), []);
});

test('the « Envoyé avec » lines', () => {
  assert.equal(appLine(context), 'Benthic 0.8.0 (412)');
  assert.equal(appLine({ appVersion: '0.8.0' }), 'Benthic 0.8.0');
  assert.equal(deviceLine(context), 'Pixel 8 · Android 15');
  assert.equal(deviceLine({ platform: 'desktop', osVersion: 'Windows 11' }), 'Windows 11');
  assert.equal(systemName({ os: 'android', osVersion: '15', type: 'phone' }), 'Android 15');
  assert.equal(systemName({ os: 'ios', osVersion: '18.2', type: 'tablet' }), 'iPadOS 18.2');
  assert.equal(systemName({ os: 'ios', osVersion: '18.2', type: 'phone' }), 'iOS 18.2');
  assert.equal(systemName({ os: 'windows', osVersion: '11', type: 'desktop' }), 'Windows 11');
  assert.equal(systemName(null), '');
});

test('the thumbnail keeps the screenshot’s shape: 60 × 130 for a phone, 160 × 100 for a tablet', () => {
  assert.deepEqual(thumbnailSize(390, 844), { width: 60, height: 130 });
  assert.deepEqual(thumbnailSize(1280, 800), { width: 160, height: 100 });
  assert.deepEqual(thumbnailSize(0, 0), { width: 0, height: 0 });
});

test('clientId: a version 4 UUID', () => {
  let n = 0;
  const id = newClientId(() => ((n++ * 7) % 16) / 16);
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(newClientId(), /^[0-9a-f-]{36}$/);
});

test('POST /v1/feedback: the route, the session, the body; the status, never a throw', async () => {
  const calls = [];
  const api = createServerApi({
    baseUrl: 'https://api.example',
    transport: async (request) => {
      calls.push(request);
      return { status: 200, text: '{"ok":true,"id":"12","duplicate":false}' };
    },
  });
  const body = feedbackBody(feedbackItem({ clientId: 'c', type: 'bug', text: 'x', attach: false, context }));
  assert.equal(await api.sendFeedback('tok', body), 200);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].url, 'https://api.example/v1/feedback');
  assert.equal(calls[0].headers.Authorization, 'Bearer tok');
  assert.deepEqual(calls[0].body, body);
  const offline = createServerApi({ baseUrl: 'https://api.example', transport: async () => { throw new Error('no network'); } });
  assert.equal(await offline.sendFeedback('tok', body), undefined);
  assert.equal(await createServerApi({ baseUrl: '', transport: async () => ({ status: 200, text: '' }) }).sendFeedback('tok', body), undefined);
});
