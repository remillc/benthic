// @ts-check
// Error and crash reports (task #102, sent on their own since task 2026-12-06-528). Pure apart from what it is given (the
// store, the transport, the clock), so that node:test drives it. Nothing here decides to send: error-reports.svelte.js sends
// only with the diver's consent (off by default). What a report holds: the version, build and edition, the platform, the
// system and the model, the message and the stack of the error, the route at the time, the last lines of the app's own log
// and the navigation trace (how the diver got to that page: lib/nav-trace.js, paths only), and a few numbers about the
// device and the session (ReportContext). Never a dive, a site, a name, an address, an e-mail, an account, a position or a
// token: scrub() (error-scrub.js) is the last net on every text.
// The contract of the server (POST /v1/error-reports) is in docs/architecture.md, section 11.9.
import { scrub, scrubLines, scrubRoute } from './error-scrub.js';

/** @typedef {'js'|'core'|'native'} ReportKind */
/**
 * @typedef {Object} ErrorReport
 * @property {ReportKind} kind js: an error of the web layer; core: a failure returned by the core; native: a crash of Kotlin/Swift code
 * @property {string} appVersion
 * @property {'alpha'|'beta'} edition
 * @property {string} platform android, ios, desktop or web
 * @property {string} osVersion
 * @property {string} device
 * @property {string} route the page at the time, without its query
 * @property {string} occurredAt ISO date
 * @property {string} message
 * @property {string} stack
 * @property {string[]} log the last lines of the app's own log, then the navigation trace (lines that start with `nav `)
 * @property {string} [buildCommit] short git commit of the build
 * @property {string} [coreVersion] Subsurface's core: its version and pinned commit
 * @property {string} [locale] the app's language, e.g. fr-CA
 * @property {number} [utcOffset] minutes east of UTC
 * @property {number} [memoryFree] bytes, when the platform gives it
 * @property {number} [memoryTotal] bytes, when the platform gives it
 * @property {number} [storageFree] bytes free where the app keeps its data
 * @property {number} [sessionSeconds] since the app was opened
 * @property {'free'|'plus'} [plan] never the account
 * @property {number} [diveCount] dives in the open logbook, a number only
 * @property {{ model: string, firmware?: string }} [diveComputer] the computer in use, errors of the download path only
 * @property {string} [installId] random, made once per installation and consent, never tied to the account
 * @property {number} [crashesLast30Days] native crashes of this installation in the last 30 days
 */

/**
 * What the app adds to a report about itself, the device and the session. Every field is optional: one the platform does
 * not give is left out of the report.
 * @typedef {Object} ReportContext
 * @property {string} [buildCommit]
 * @property {string} [coreVersion]
 * @property {string} [locale]
 * @property {number} [utcOffset]
 * @property {number} [memoryFree]
 * @property {number} [memoryTotal]
 * @property {number} [storageFree]
 * @property {number} [sessionSeconds]
 * @property {'free'|'plus'} [plan]
 * @property {number} [diveCount]
 * @property {{ model: string, firmware?: string }} [diveComputer]
 * @property {string} [installId]
 * @property {number} [crashesLast30Days]
 */

/** Lines kept in the log of the app, and in a report. */
export const LOG_LINES = 40;
/** Lines of the navigation trace in a report (lib/nav-trace.js packs several events a line). */
export const NAV_LINES = 60;
/** Reports kept for a later try (offline, or refused for a while by the server); the oldest is dropped. */
export const MAX_PENDING = 5;
/** The same report (kind, message, top of the stack) is sent at most once in this time, per device. */
export const SAME_REPORT_MS = 10 * 60 * 1000;
/** The window of `crashesLast30Days`. */
export const CRASH_WINDOW_MS = 30 * 24 * 3600 * 1000;
const STORE_KEY = 'bc.errorReports';
/** The diver's consent: 'true' or 'false', unset = false (Quebec's Law 25, art. 9.1: the most private choice by default). */
export const CONSENT_KEY = 'bc.errorReports.consent';
/** { id, installedAt }: the installation's random id. */
export const INSTALL_KEY = 'bc.errorReports.install';
/** Report key -> time it was last taken, for SAME_REPORT_MS. */
export const RECENT_KEY = 'bc.errorReports.recent';
/** Times of the native crashes of the last 30 days. */
export const CRASHES_KEY = 'bc.errorReports.crashes';
/** When the server may be tried again after it answered 429 (ms since 1970). */
export const RETRY_KEY = 'bc.errorReports.retryAt';
/** The wait after a 429 without Retry-After, and the bounds of any wait. */
export const BUSY_DEFAULT_S = 15 * 60;
const BUSY_MIN_S = 60;
const BUSY_MAX_S = 6 * 3600;

/** @type {string[]} */
const ring = [];

/**
 * Adds a line to the log of the app (its own messages only: warnings and errors, routes). Scrubbed when it is read.
 * @param {string} level
 * @param {unknown[]} parts
 */
export function noteLog(level, ...parts) {
  const text = parts.map((p) => (p instanceof Error ? `${p.name}: ${p.message}` : typeof p === 'string' ? p : safeJson(p))).join(' ');
  ring.push(`${new Date().toISOString().slice(11, 19)} ${level} ${text.slice(0, 300)}`);
  if (ring.length > LOG_LINES) ring.splice(0, ring.length - LOG_LINES);
}

/** @param {unknown} value */
function safeJson(value) {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** The log as a report carries it. @returns {string[]} */
export function recentLog() {
  return scrubLines(ring);
}

/** Empties the log (tests). */
export function clearLog() {
  ring.length = 0;
}

/**
 * The system and the model, from the user agent (the web view's, or Electron's).
 * @param {string} ua
 * @param {string} [platform] Capacitor's platform, or 'desktop'
 * @returns {{ osVersion: string, device: string }}
 */
export function deviceFromUserAgent(ua, platform = '') {
  const android = /Android ([\d.]+)/.exec(ua);
  if (android) {
    const model = /Android [\d.]+; ([^;)]+?)(?: Build|\))/.exec(ua)?.[1] ?? '';
    return { osVersion: `Android ${android[1]}`, device: model };
  }
  const ios = /(?:iPhone|CPU) OS ([\d_]+)/.exec(ua);
  if (ios) return { osVersion: `iOS ${ios[1].replace(/_/g, '.')}`, device: /iPad/.test(ua) ? 'iPad' : 'iPhone' };
  if (platform === 'desktop' || /Electron\//.test(ua)) {
    const os = /Windows NT ([\d.]+)/.exec(ua)?.[0] ?? /Mac OS X ([\d_.]+)/.exec(ua)?.[0]?.replace(/_/g, '.') ?? (/Linux/.test(ua) ? 'Linux' : '');
    return { osVersion: os, device: /Electron\/([\d.]+)/.exec(ua)?.[0] ?? '' };
  }
  return { osVersion: '', device: '' };
}

/**
 * The message and the stack of whatever was thrown.
 * @param {unknown} reason
 * @returns {{ message: string, stack: string }}
 */
export function describeError(reason) {
  if (reason instanceof Error) return { message: `${reason.name}: ${reason.message}`, stack: reason.stack ?? '' };
  if (reason && typeof reason === 'object') {
    const r = /** @type {any} */ (reason);
    if (typeof r.message === 'string') return { message: `${typeof r.code === 'string' ? `${r.code}: ` : ''}${r.message}`, stack: typeof r.stack === 'string' ? r.stack : '' };
    return { message: safeJson(reason), stack: '' };
  }
  return { message: String(reason), stack: '' };
}

/**
 * A whole number in the range the server accepts (task 529), or nothing.
 * @param {unknown} v @param {number} max @param {number} [min]
 * @returns {number|undefined}
 */
const count = (v, max, min = 0) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  const n = Math.round(v);
  return n >= min && n <= max && Number.isSafeInteger(n) ? n : undefined;
};
/** Bytes: up to 1 PiB, the server's limit. */
const MAX_BYTES = 2 ** 50;

/**
 * The dive computer as the server takes it: `{ model, firmware }`, both scrubbed and cut (120 and 60 characters), the
 * firmware left out when unknown.
 * @param {ReportContext['diveComputer']} dc
 */
function diveComputerField(dc) {
  const model = dc && typeof dc.model === 'string' ? scrub(dc.model, 120).trim() : '';
  if (!model) return undefined;
  const firmware = dc && dc.firmware != null && String(dc.firmware) !== '' && String(dc.firmware) !== '0' ? scrub(String(dc.firmware), 60).trim() : '';
  return firmware ? { model, firmware } : { model };
}

/**
 * The context as a report carries it: whole numbers, scrubbed and cut texts, nothing for what is missing or wrong.
 * @param {ReportContext} [context]
 * @returns {Partial<ErrorReport>}
 */
export function contextFields(context = {}) {
  /** @type {Record<string, unknown>} */
  const out = {
    // The server's rules (benthic-server, api/src/error-reports.js): a value out of them is left out, never sent to be refused.
    buildCommit: /^[0-9a-f]{4,40}$/i.test(context.buildCommit ?? '') ? context.buildCommit?.toLowerCase() : undefined,
    coreVersion: context.coreVersion ? scrub(context.coreVersion, 40).trim() : undefined,
    locale: /^[A-Za-z]{2,8}(?:[-_][A-Za-z0-9]{1,8}){0,4}$/.test(context.locale ?? '') && (context.locale ?? '').length <= 35 ? context.locale : undefined,
    // Minutes east of UTC: UTC−5 is -300.
    utcOffset: count(context.utcOffset, 840, -840),
    memoryFree: count(context.memoryFree, MAX_BYTES),
    memoryTotal: count(context.memoryTotal, MAX_BYTES),
    storageFree: count(context.storageFree, MAX_BYTES),
    sessionSeconds: count(context.sessionSeconds, 10 * 366 * 86400),
    plan: context.plan === 'free' || context.plan === 'plus' ? context.plan : undefined,
    diveCount: count(context.diveCount, 1_000_000),
    diveComputer: diveComputerField(context.diveComputer),
    installId: /^[A-Za-z0-9_-]{6,64}$/.test(context.installId ?? '') ? context.installId : undefined,
    crashesLast30Days: count(context.crashesLast30Days, 100_000),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && v !== ''));
}

/**
 * The `log` of a report, and of a feedback (lib/feedback.js, since 12 December 2026): the last LOG_LINES lines of the app's
 * own log, then the last NAV_LINES lines of the navigation trace, each scrubbed and cut to 300 characters. So at most 100
 * lines and 30 000 characters, within the server's limits for both (200 lines of 500 characters, 30 000 in all).
 * @param {string[]} [log] the app's log (recentLog)
 * @param {string[]} [nav] the navigation trace, packed (lib/nav-trace.js, traceLines)
 * @returns {string[]}
 */
export function reportLog(log = [], nav = []) {
  return [...scrubLines(log.slice(-LOG_LINES), 300), ...scrubLines(nav.slice(-NAV_LINES), 300)];
}

/**
 * @param {Object} input
 * @param {ReportKind} input.kind
 * @param {string} input.message
 * @param {string} [input.stack]
 * @param {string} [input.route]
 * @param {string[]} [input.log]
 * @param {string[]} [input.nav] the navigation trace, packed (lib/nav-trace.js, traceLines)
 * @param {string} [input.occurredAt]
 * @param {{ appVersion: string, edition: 'alpha'|'beta', platform: string, osVersion: string, device: string }} input.info
 * @param {ReportContext} [input.context]
 * @returns {ErrorReport} every text scrubbed and cut
 */
export function buildReport({ kind, message, stack = '', route = '', log = [], nav = [], occurredAt, info, context }) {
  const stamp = occurredAt && !Number.isNaN(Date.parse(occurredAt)) ? new Date(occurredAt).toISOString() : new Date().toISOString();
  return {
    kind,
    appVersion: scrub(info.appVersion, 40),
    edition: info.edition,
    platform: scrub(info.platform, 24),
    osVersion: scrub(info.osVersion, 80),
    device: scrub(info.device, 120),
    route: scrubRoute(route),
    occurredAt: stamp,
    message: scrub(message, 2000),
    stack: scrub(stack, 12000),
    log: reportLog(log, nav),
    ...contextFields(context),
  };
}

/** Same error, same place: the key that stops one fault from being sent twice. @param {ErrorReport} report */
export function reportKey(report) {
  return `${report.kind}|${report.message}|${report.stack.split('\n').slice(0, 3).join('|')}`;
}

/**
 * @typedef {Object} ReportStore
 * @property {(key: string) => string|null} getItem
 * @property {(key: string, value: string) => void} setItem
 * @property {(key: string) => void} removeItem
 */

/** The reports waiting for the network or the server. @param {ReportStore} store @returns {ErrorReport[]} */
export function pendingReports(store) {
  try {
    const list = JSON.parse(store.getItem(STORE_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((r) => r && typeof r.message === 'string' && typeof r.kind === 'string') : [];
  } catch {
    return [];
  }
}

/** @param {ReportStore} store @param {ErrorReport[]} list */
function savePending(store, list) {
  try {
    if (list.length) store.setItem(STORE_KEY, JSON.stringify(list.slice(-MAX_PENDING)));
    else store.removeItem(STORE_KEY);
  } catch {
    // Storage unavailable: the report is only tried now.
  }
}

/**
 * Keeps a report until it is sent. The same fault is kept once; past MAX_PENDING the oldest is dropped.
 * @param {ReportStore} store
 * @param {ErrorReport} report
 * @returns {boolean} false when it was already waiting
 */
export function queueReport(store, report) {
  const list = pendingReports(store);
  if (list.some((r) => reportKey(r) === reportKey(report))) return false;
  savePending(store, [...list, report]);
  return true;
}

/** Forgets a report (sent, or refused by the server). @param {ReportStore} store @param {ErrorReport} report */
export function dropReport(store, report) {
  savePending(store, pendingReports(store).filter((r) => reportKey(r) !== reportKey(report)));
}

/** Forgets every waiting report (consent turned off). @param {ReportStore} store */
export function clearPending(store) {
  savePending(store, []);
}

/** @param {ReportStore} store @param {string} key @returns {any} */
function readJson(store, key) {
  try {
    return JSON.parse(store.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** @param {ReportStore} store @param {string} key @param {unknown} value */
function writeJson(store, key, value) {
  try {
    if (value == null) store.removeItem(key);
    else store.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable: not fatal.
  }
}

/**
 * Whether this report may be taken now: the same report (reportKey) at most once every SAME_REPORT_MS on this device.
 * Taking it notes the time.
 * @param {ReportStore} store
 * @param {ErrorReport} report
 * @param {number} [now]
 */
export function takeReport(store, report, now = Date.now()) {
  const recent = readJson(store, RECENT_KEY);
  /** @type {Record<string, number>} */
  const kept = {};
  if (recent && typeof recent === 'object') for (const [k, t] of Object.entries(recent)) if (typeof t === 'number' && now - t < SAME_REPORT_MS && t <= now) kept[k] = t;
  const key = reportKey(report);
  if (kept[key] !== undefined) return false;
  kept[key] = now;
  writeJson(store, RECENT_KEY, kept);
  return true;
}

/**
 * Notes a native crash and answers how many this installation had in the last 30 days, this one included.
 * @param {ReportStore} store
 * @param {number} [now]
 */
export function noteCrash(store, now = Date.now()) {
  const list = crashTimes(store, now);
  list.push(now);
  writeJson(store, CRASHES_KEY, list.slice(-200));
  return list.length;
}

/** The native crashes of the last 30 days. @param {ReportStore} store @param {number} [now] */
export function crashesLast30Days(store, now = Date.now()) {
  return crashTimes(store, now).length;
}

/** @param {ReportStore} store @param {number} now @returns {number[]} */
function crashTimes(store, now) {
  const list = readJson(store, CRASHES_KEY);
  return Array.isArray(list) ? list.filter((t) => typeof t === 'number' && t <= now && now - t < CRASH_WINDOW_MS) : [];
}

/**
 * The installation's random id: made once, kept on the device, never tied to the account. A new one when the app was
 * installed again (`installedAt`, from the system, differs from the one kept: Android's backup can bring the settings back
 * after a new install) or after the consent was turned off (forgetReportData).
 * @param {ReportStore} store
 * @param {{ installedAt?: number, random?: () => string }} [options]
 * @returns {string}
 */
export function installIdOf(store, { installedAt, random = randomId } = {}) {
  const kept = readJson(store, INSTALL_KEY);
  const same = kept && typeof kept.id === 'string' && (installedAt === undefined || kept.installedAt === undefined || kept.installedAt === installedAt);
  if (same) return kept.id;
  const id = random();
  writeJson(store, INSTALL_KEY, installedAt === undefined ? { id } : { id, installedAt });
  return id;
}

/** A random version 4 UUID. */
function randomId() {
  const c = /** @type {any} */ (globalThis).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * What the consent being turned off forgets: the waiting reports, the installation's id, the crash count and the
 * recent keys. Turning it on again starts with a new id.
 * @param {ReportStore} store
 */
export function forgetReportData(store) {
  for (const key of [STORE_KEY, INSTALL_KEY, RECENT_KEY, CRASHES_KEY, RETRY_KEY]) {
    try {
      store.removeItem(key);
    } catch {
      // Not fatal.
    }
  }
}

/** Whether the diver consented to sending error reports (unset: no). @param {ReportStore} store */
export function hasConsent(store) {
  try {
    return store.getItem(CONSENT_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Notes that the server asked to wait (429 TOO_MANY_REPORTS): no report is tried before then. The wait is the server's
 * `retryAfterSeconds` (its Retry-After), else BUSY_DEFAULT_S, kept between one minute and six hours.
 * @param {ReportStore} store
 * @param {number|undefined} seconds
 * @param {number} [now]
 * @returns {number} the time it may be tried again
 */
export function noteBusy(store, seconds, now = Date.now()) {
  const wait = Math.min(BUSY_MAX_S, Math.max(BUSY_MIN_S, typeof seconds === 'number' && Number.isFinite(seconds) ? seconds : BUSY_DEFAULT_S));
  const at = now + wait * 1000;
  writeJson(store, RETRY_KEY, at);
  return at;
}

/** When the server may be tried again: 0 when now. @param {ReportStore} store @param {number} [now] */
export function busyUntil(store, now = Date.now()) {
  const at = readJson(store, RETRY_KEY);
  // A time far ahead (a clock moved back) is not believed past the longest wait.
  return typeof at === 'number' && at > now && at - now <= BUSY_MAX_S * 1000 ? at : 0;
}

/** The server's `retryAfterSeconds` in its error body, if any. @param {string|undefined} text */
function retryAfterOf(text) {
  try {
    const s = JSON.parse(text ?? '')?.error?.retryAfterSeconds;
    return typeof s === 'number' ? s : undefined;
  } catch {
    return undefined;
  }
}

/** Whether a response body is the API's own error: { error: { code } }. @param {string|undefined} text */
function isApiError(text) {
  try {
    return typeof JSON.parse(text ?? '')?.error?.code === 'string';
  } catch {
    return false;
  }
}

/**
 * Sends one report to the server (POST /v1/error-reports). No account, no header but the content type.
 * @param {ErrorReport} report
 * @param {{ baseUrl: string, transport: import('./server-api.js').ServerTransport, onBusy?: (retryAfterSeconds: number|undefined) => void }} options
 *   `onBusy`: the server answered 429 (too many reports from this address or installation), with its Retry-After if it gave one
 * @returns {Promise<'sent'|'offline'|'refused'>} offline: the network or the server did not answer, or something else than the API
 *   answered (a proxy, a redirect), or it asked to wait (429): keep the report; refused: the API will not take this report
 *   (invalid, too big, an unknown field), drop it
 */
export async function sendReport(report, { baseUrl, transport, onBusy }) {
  if (!baseUrl) return 'offline';
  let response;
  try {
    response = await transport({ method: 'POST', url: `${baseUrl}/v1/error-reports`, body: report });
  } catch {
    return 'offline';
  }
  if (response.status >= 200 && response.status < 300) return 'sent';
  if (response.status === 429) onBusy?.(retryAfterOf(response.text));
  // Only the server's own answer about the report (400 invalid, 413 too big, 422) drops it, and only when it carries the API's
  // error code. Anything else (a proxy's 403 or 404, a redirect, a missing status, 429, 5xx) did not judge the report: keep it.
  return [400, 413, 422].includes(response.status) && isApiError(response.text) ? 'refused' : 'offline';
}
