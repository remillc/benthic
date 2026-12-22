// @ts-check
// Feedback (inbox task 2026-12-11-579, to-do #353): the « Signaler » tab and its dialog. Since 11 December 2026
// (Christian) the tab shows in every version of the app, free included, signed in or not. The pure rules, so that
// node:test checks them: what a feedback carries, how the queue of feedbacks written offline is kept and emptied, and
// what each answer of the server means. The server's contract is benthic-server, docs/feedback.md (`POST /v1/feedback`,
// with the session when signed in, anonymous otherwise). The reactive side is lib/feedback.svelte.js.
//
// Nothing from the logbook is ever sent: the text the tester types (required again since 22 December 2026, Christian), the type,
// the screenshot when the box is checked, the context below (app, system, model, language, the screen's name) and, since
// 12 December 2026, the app's log: exactly the lines an error report carries (lib/error-report.js, reportLog: the app's
// own log and the navigation trace, scrubbed by lib/error-scrub.js), at most 100 lines of 300 characters.
import { reportLog } from './error-report.js';

/** The four types, in the order of the dialog; the value is the one the server stores. */
export const FEEDBACK_TYPES = /** @type {const} */ (['bug', 'ui', 'suggestion', 'idea']);
/** @typedef {typeof FEEDBACK_TYPES[number]} FeedbackType */

/** The longest text the server keeps (characters, not bytes). */
export const FEEDBACK_TEXT_MAX = 5000;
/** The largest screenshot the server accepts, decoded. */
export const FEEDBACK_SCREENSHOT_MAX = 2 * 1024 * 1024;
/** The long side of the screenshot kept and sent (the server writes it again at 1600 px at most). */
export const FEEDBACK_SCREENSHOT_SIDE = 1600;
/** The most feedbacks kept for later (the server takes 20 a day). */
export const FEEDBACK_QUEUE_MAX = 20;

/** The device store's keys (lib/device-store.js). */
export const FEEDBACK_QUEUE_KEY = 'bc.feedbackQueue';

/** The keys of `context`, and the length each is cut to (docs/feedback.md). */
export const CONTEXT_LIMITS = Object.freeze({ appVersion: 40, appBuild: 20, platform: 24, osVersion: 80, deviceModel: 120, language: 35, screen: 80 });

/**
 * @typedef {Object} FeedbackContext
 * @property {string} [appVersion] « 0.8.0 »
 * @property {string} [appBuild] « 412 »
 * @property {string} [platform] `android`, `ios`, `desktop`
 * @property {string} [osVersion] « Android 15 », « iPadOS 18.2 », « Windows 11 »
 * @property {string} [deviceModel] « Pixel 8 », « iPad »
 * @property {string} [language] `fr`, `fr-CA`, `en`
 * @property {string} [screen] the name of the screen the tab was tapped on, as the tester sees it
 */

/**
 * @typedef {Object} FeedbackItem a feedback ready to send, or kept for later
 * @property {string} clientId a UUID made when « Envoyer » was tapped; the server stores one feedback per clientId
 * @property {FeedbackType} type
 * @property {string} text
 * @property {string} [screenshot] base64 of a JPEG or PNG, only when the box was checked
 * @property {FeedbackContext} context
 * @property {string[]} [log] the app's log and navigation trace when the tab was tapped, scrubbed (lib/error-report.js, reportLog)
 */

/** @param {unknown} v @param {number} max */
const cut = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/**
 * Whether a feedback goes with the session (else anonymous, with no Authorization header). A feedback remembers the
 * address signed in when it was written ('' when none); it goes with the session only when that same account is still
 * signed in. Written signed out, or the account signed out or changed since it was queued: anonymous. So a feedback is
 * never tied to an account it was not written under, and none waits for an account to come back.
 * @param {string|undefined} writer the address signed in when the feedback was written
 * @param {{ signedIn: boolean, email: string }} account the account now
 */
export const sendsWithSession = (writer, account) =>
  !!writer && !!account.signedIn && !!account.email && account.email.trim().toLowerCase() === writer.trim().toLowerCase();

/**
 * Whether « Envoyer » can be pressed: some text, not too long. Optional from 12 to 22 December 2026; required again since
 * (Christian, 22 December 2026): feedbacks with only a screenshot or a log could not be acted on.
 * @param {string} text
 */
export const canSendFeedback = (text) => typeof text === 'string' && text.trim().length > 0 && [...text.trim()].length <= FEEDBACK_TEXT_MAX;

/** A type the server knows, else the default (Bogue). @param {unknown} type @returns {FeedbackType} */
export const feedbackType = (type) => (FEEDBACK_TYPES.includes(/** @type {any} */ (type)) ? /** @type {FeedbackType} */ (type) : 'bug');

/**
 * The context, cleaned and cut: only the known keys, empty ones left out.
 * @param {Record<string, unknown>} input
 * @returns {FeedbackContext}
 */
export function feedbackContext(input) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [key, max] of Object.entries(CONTEXT_LIMITS)) {
    const v = cut(input?.[key], max);
    if (v) out[key] = v;
  }
  return out;
}

/** The base64 of a data: URL or of plain base64. @param {string} image */
export const base64Of = (image) => String(image ?? '').replace(/^data:image\/(?:png|jpeg);base64,/, '');

/** The size in bytes of the image the base64 holds. @param {string} b64 */
export function decodedSize(b64) {
  const s = base64Of(b64).replace(/\s+/g, '');
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  return Math.floor((s.length * 3) / 4) - pad;
}

/**
 * The feedback the dialog sends. The screenshot goes only when the box is checked and the image is small enough. The log
 * (the app's own lines, then the navigation trace's) is scrubbed and cut here again, as an error report's.
 * @param {{ clientId: string, type: unknown, text: string, attach: boolean, screenshot?: string|null, context: Record<string, unknown>, log?: string[], nav?: string[] }} input
 * @returns {FeedbackItem}
 */
export function feedbackItem({ clientId, type, text, attach, screenshot, context, log = [], nav = [] }) {
  /** @type {FeedbackItem} */
  const item = { clientId, type: feedbackType(type), text: String(text ?? '').trim(), context: feedbackContext(context) };
  if (attach && screenshot && decodedSize(screenshot) <= FEEDBACK_SCREENSHOT_MAX) item.screenshot = base64Of(screenshot);
  const lines = reportLog(Array.isArray(log) ? log : [], Array.isArray(nav) ? nav : []);
  if (lines.length) item.log = lines;
  return item;
}

/** The body of `POST /v1/feedback`: exactly the fields of the contract. @param {FeedbackItem} item */
export function feedbackBody(item) {
  /** @type {Record<string, unknown>} */
  const body = { clientId: item.clientId, type: item.type, text: item.text };
  if (item.screenshot) body.screenshot = item.screenshot;
  if (item.context && Object.keys(item.context).length) body.context = item.context;
  if (Array.isArray(item.log) && item.log.length) body.log = item.log;
  return body;
}

/**
 * What an answer means for a feedback (docs/feedback.md, « For the app's queue »):
 *  - 'sent': a 2xx, with or without `duplicate` (the item is done);
 *  - 'refused': 400, 401, 403, 413 (a retry would get the same answer: the item is dropped from the queue; the sender
 *    turns a 401 into an anonymous retry first, lib/feedback.svelte.js);
 *  - 'retry': 429, a 5xx, or no answer at all (`status` undefined: the network).
 * @param {number|undefined} status
 * @returns {'sent'|'refused'|'retry'}
 */
export function feedbackOutcome(status) {
  if (typeof status !== 'number') return 'retry';
  if (status >= 200 && status < 300) return 'sent';
  if (status === 429 || status >= 500) return 'retry';
  if (status >= 400) return 'refused';
  return 'retry';
}

/** The queue kept in the device store, never broken by a bad value. @param {string|null|undefined} stored @returns {FeedbackItem[]} */
export function readQueue(stored) {
  if (!stored) return [];
  try {
    const list = JSON.parse(stored);
    return Array.isArray(list) ? list.filter((i) => i && typeof i.clientId === 'string' && typeof i.text === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * The queue with one more feedback; the same clientId is kept once, the oldest go first when it is full.
 * @param {FeedbackItem[]} queue @param {FeedbackItem} item
 */
export function enqueue(queue, item) {
  const rest = queue.filter((i) => i.clientId !== item.clientId);
  return [...rest, item].slice(-FEEDBACK_QUEUE_MAX);
}

/**
 * Sends every feedback of the queue, in order, once. A feedback the server took or refused leaves the queue; one that
 * must wait (no network, 429, a 5xx) stays with the ones after it, for the next time.
 * @param {FeedbackItem[]} queue
 * @param {(item: FeedbackItem) => Promise<number|undefined>} send resolves with the HTTP status, undefined without an answer
 * @returns {Promise<{ queue: FeedbackItem[], sent: string[], refused: string[] }>}
 */
export async function flushQueue(queue, send) {
  /** @type {string[]} */
  const sent = [];
  /** @type {string[]} */
  const refused = [];
  let i = 0;
  for (; i < queue.length; i++) {
    let status;
    try {
      status = await send(queue[i]);
    } catch {
      status = undefined;
    }
    const outcome = feedbackOutcome(status);
    if (outcome === 'retry') break;
    (outcome === 'sent' ? sent : refused).push(queue[i].clientId);
  }
  return { queue: queue.slice(i), sent, refused };
}

/**
 * The « Appareil » (phone, tablet) or « Système » (desktop) line: « Pixel 8 · Android 15 », « Windows 11 ».
 * @param {FeedbackContext} context
 */
export function deviceLine(context) {
  if (context.platform === 'desktop') return context.osVersion ?? '';
  return [context.deviceModel, context.osVersion].filter(Boolean).join(' · ');
}

/** « Benthic 0.8.0 (412) ». @param {FeedbackContext} context */
export const appLine = (context) => `Benthic ${context.appVersion ?? ''}${context.appBuild ? ` (${context.appBuild})` : ''}`.trim();

/**
 * The system's name and version, as the tester knows it: « Android 15 », « iOS 18.2 », « iPadOS 18.2 », « Windows 11 »,
 * « macOS 15.1 », « Linux ».
 * @param {{ os?: string, osVersion?: string, type?: string }|null} device lib/device-report.js
 */
export function systemName(device) {
  if (!device) return '';
  const v = device.osVersion ? ` ${device.osVersion}` : '';
  switch (device.os) {
    case 'android': return `Android${v}`;
    case 'ios': return `${device.type === 'tablet' ? 'iPadOS' : 'iOS'}${v}`;
    case 'windows': return `Windows${v}`;
    case 'macos': return `macOS${v}`;
    case 'linux': return 'Linux';
    default: return '';
  }
}

/**
 * The size of the thumbnail in the dialog: the screenshot's shape, inside 160 × 130 (a phone's screen gives 60 × 130, a
 * tablet's 160 × 100).
 * @param {number} width @param {number} height
 */
export function thumbnailSize(width, height) {
  if (!(width > 0 && height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(160 / width, 130 / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** A version 4 UUID. @param {() => number} [random] */
export function newClientId(random = Math.random) {
  const c = /** @type {any} */ (globalThis).crypto;
  if (c?.randomUUID && random === Math.random) return c.randomUUID();
  const hex = [...Array(32)].map(() => Math.floor(random() * 16).toString(16));
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
