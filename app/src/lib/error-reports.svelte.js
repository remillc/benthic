// @ts-check
// The error reports as the app sends them (task #102; no dialog since task 2026-12-06-528): which errors are caught, and
// how a report goes to the server by itself, in the background, only with the diver's consent (« Envoyer les rapports
// d’erreurs », off by default: first launch, the Benthic+ conditions, Réglages › Avancé). Without consent nothing is
// sent and nothing is kept. Offline or refused for a while, a report waits (at most MAX_PENDING) and goes at the next
// start or when the network comes back. The pure parts (building, scrubbing, queue, sending) are in error-report.js and
// error-scrub.js.
import { Capacitor } from '@capacitor/core';
import { BenthicCore, setCoreErrorHook } from 'benthic-core';
import { deviceStore } from './device-store.js';
import { edition } from './edition.js';
import { serverUrl } from './server-url.js';
import { serverTransport } from './server-transport.js';
import { sideWindow } from './layout.svelte.js';
import {
  CONSENT_KEY, busyUntil, buildReport, crashesLast30Days, describeError, deviceFromUserAgent, dropReport, forgetReportData, hasConsent, installIdOf,
  noteBusy, noteCrash, noteLog, pendingReports, queueReport, recentLog, sendReport, takeReport,
} from './error-report.js';
import { traceLines } from './nav-trace.js';

/** The diver's choice, as the screens show it (device store `bc.errorReports.consent`, not synced). */
export const reportConsent = $state({ on: hasConsent(deviceStore) });

/** Rejections that are an expected answer, not a fault. */
const EXPECTED = new Set([
  'CORE_ERROR', 'CANCELLED', 'USER_CANCELLED', 'UNAVAILABLE', 'NOT_AVAILABLE', 'PERMISSION', 'NO_BLUETOOTH', 'BLUETOOTH_OFF', 'NO_ACCOUNT',
  'NOT_SIGNED_IN', 'NETWORK', 'UNREACHABLE', 'NOT_FOUND', 'BAD_ARGUMENT', 'CREDENTIALS_NOT_SAVED', 'TOO_BIG', 'NO_DIVES',
]);
const IGNORED_MESSAGES = /ResizeObserver loop|^Script error\.?$|Load failed|The operation was aborted/i;
/** At most this many reports built in one session: a loop of errors must not become a loop of requests. */
const MAX_PER_SESSION = 20;

const openedAt = Date.now();
let built = 0;
let started = false;
let flushing = false;
/** @type {() => string} */
let routeNow = () => '';
/** @type {() => { plan?: 'free'|'plus', diveCount?: number }} */
let appNow = () => ({});
/** The dive computer of the download running or just failed (Download page), null otherwise. @type {{ model: string, firmware?: string }|null} */
let computerNow = null;
/** The firmware the core read from each model in this session. @type {Map<string, string>} */
const firmwareOf = new Map();
/** The one timer that tries again once the server's wait is over. @type {ReturnType<typeof setTimeout>|null} */
let retryTimer = null;
/** @type {{ memoryFree?: number, memoryTotal?: number, storageFree?: number, installedAt?: number }|null} */
let deviceInfo = null;

/**
 * Turns the consent on or off. Off forgets the waiting reports and the installation's id (on again gives a new one).
 * @param {boolean} on
 */
export function setReportConsent(on) {
  reportConsent.on = on;
  try {
    deviceStore.setItem(CONSENT_KEY, on ? 'true' : 'false');
  } catch {
    // Not fatal: the choice holds for this session.
  }
  if (on) void flushReports();
  else forgetReportData(deviceStore);
}

/**
 * The dive computer in use on the download path, for the reports of that path: its model, and its firmware once the core
 * read it in this session. '' when the Download page is left.
 * @param {string} model « Vendor Product »
 * @param {string|number} [firmware] as the core's download result gives it (0 or '' when unknown)
 */
export function setReportComputer(model, firmware) {
  if (model && firmware) firmwareOf.set(model, String(firmware));
  computerNow = model ? (firmwareOf.has(model) ? { model, firmware: firmwareOf.get(model) } : { model }) : null;
}

/** What the app knows of itself, for the report. */
function info() {
  const desktop = /** @type {any} */ (globalThis).benthicDesktop;
  const platform = desktop ? 'desktop' : Capacitor.getPlatform();
  return {
    appVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
    // The release edition is the beta until the public release (docs/architecture.md, section 11.9).
    edition: /** @type {'alpha'|'beta'} */ (edition === 'alpha' ? 'alpha' : 'beta'),
    platform,
    ...deviceFromUserAgent(globalThis.navigator?.userAgent ?? '', platform),
  };
}

/** The numbers the report adds (error-report.js, ReportContext). @returns {import('./error-report.js').ReportContext} */
function context() {
  /** @type {{ plan?: 'free'|'plus', diveCount?: number }} */
  let app = {};
  try {
    app = appNow();
  } catch {
    // The logbook or the account not ready: left out.
  }
  return {
    buildCommit: typeof __BUILD_COMMIT__ === 'string' ? __BUILD_COMMIT__ : undefined,
    coreVersion: typeof __CORE_VERSION__ === 'string' ? __CORE_VERSION__ : undefined,
    locale: globalThis.document?.documentElement.lang || globalThis.navigator?.language,
    utcOffset: -new Date().getTimezoneOffset(),
    memoryFree: deviceInfo?.memoryFree,
    memoryTotal: deviceInfo?.memoryTotal,
    storageFree: deviceInfo?.storageFree,
    sessionSeconds: (Date.now() - openedAt) / 1000,
    plan: app.plan,
    diveCount: app.diveCount,
    diveComputer: computerNow ?? undefined,
    installId: installIdOf(deviceStore, { installedAt: deviceInfo?.installedAt }),
    crashesLast30Days: crashesLast30Days(deviceStore),
  };
}

/** A server is the only place a report goes; without one, or without consent, nothing is kept. */
const canSend = () => reportConsent.on && !!serverUrl();

/** Reads the memory and the storage again (they change during a session); not fatal when the plugin has no answer. */
async function refreshDeviceInfo() {
  try {
    deviceInfo = await BenthicCore.reportDeviceInfo();
  } catch {
    // An older plugin, or the platform gives nothing.
  }
}

/**
 * Catches an error: builds its report, keeps it and sends it in the background, with the diver's consent only.
 * @param {import('./error-report.js').ReportKind} kind
 * @param {unknown} reason
 */
export function reportError(kind, reason) {
  try {
    const { message, stack } = describeError(reason);
    if (!message || IGNORED_MESSAGES.test(message)) return;
    const code = reason && typeof reason === 'object' ? /** @type {any} */ (reason).code : '';
    if (typeof code === 'string' && EXPECTED.has(code)) return;
    noteLog('error', message);
    if (!canSend() || built >= MAX_PER_SESSION) return;
    const report = buildReport({ kind, message, stack, route: routeNow(), log: recentLog(), nav: traceLines(), info: info(), context: context() });
    if (!takeReport(deviceStore, report)) return;
    built++;
    queueReport(deviceStore, report);
    void flushReports();
  } catch {
    // A fault in the reporting itself must never raise another one.
  }
}

/**
 * Sends the waiting reports, oldest first, until one finds no network or the server asks to wait (429): then nothing is tried
 * before its Retry-After (one timer, and the time is kept for the next start), never in a loop.
 */
export async function flushReports() {
  if (flushing || !canSend()) return;
  const wait = busyUntil(deviceStore);
  if (wait) {
    retryLater(wait);
    return;
  }
  flushing = true;
  try {
    for (const report of pendingReports(deviceStore)) {
      if (!reportConsent.on) return;
      /** @type {number} */
      let busy = 0;
      const result = await sendReport(report, { baseUrl: serverUrl(), transport: serverTransport, onBusy: (seconds) => (busy = noteBusy(deviceStore, seconds)) });
      if (busy) retryLater(busy);
      if (result === 'offline') return;
      dropReport(deviceStore, report);
    }
  } catch {
    // Kept: tried again at the next start or when the network comes back.
  } finally {
    flushing = false;
  }
}

/** Tries again once the server's wait is over (one timer). @param {number} at */
function retryLater(at) {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flushReports();
  }, Math.max(1000, at - Date.now()));
}

/** A crash that Kotlin, Swift or the desktop's main process saved before the app died: it becomes a report of its own. */
async function collectNativeCrash() {
  try {
    const saved = await BenthicCore.pendingCrashReport();
    if (!saved?.json) return;
    await BenthicCore.clearCrashReport();
    // Without consent the crash is not kept.
    if (!canSend()) return;
    const crash = JSON.parse(saved.json);
    const occurred = typeof crash.occurredAt === 'string' && !Number.isNaN(Date.parse(crash.occurredAt)) ? Date.parse(crash.occurredAt) : Date.now();
    noteCrash(deviceStore, Math.min(occurred, Date.now()));
    const base = info();
    const report = buildReport({
      kind: 'native',
      message: String(crash.message ?? 'Crash'),
      stack: String(crash.stack ?? ''),
      route: '',
      log: [],
      occurredAt: typeof crash.occurredAt === 'string' ? crash.occurredAt : undefined,
      info: { ...base, osVersion: String(crash.osVersion || base.osVersion), device: String(crash.device || base.device) },
      // The session and the computer of this run say nothing of the crashed one.
      context: { ...context(), sessionSeconds: undefined, diveComputer: undefined },
    });
    if (takeReport(deviceStore, report)) queueReport(deviceStore, report);
  } catch {
    // No such method (an older plugin) or nothing saved.
  }
}

/**
 * Installs the catchers, once. `route` returns the page the app is on; `app` the plan and the number of dives.
 * @param {{ route?: () => string, app?: () => { plan?: 'free'|'plus', diveCount?: number } }} [options]
 */
export function startErrorReports({ route, app } = {}) {
  if (started || sideWindow) return;
  started = true;
  if (route) routeNow = route;
  if (app) appNow = app;
  for (const level of /** @type {const} */ (['warn', 'error'])) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      noteLog(level, ...args);
      original(...args);
    };
  }
  globalThis.addEventListener('error', (event) => {
    // An error of a script or a resource of another origin says nothing useful; a failed image or file has no `error`.
    if (!event.error && !event.message) return;
    reportError('js', event.error ?? event.message);
  });
  globalThis.addEventListener('unhandledrejection', (event) => reportError('js', event.reason));
  // The network is back: the waiting reports go.
  globalThis.addEventListener('online', () => void flushReports());
  setCoreErrorHook((method, error, caller) => {
    const base = describeError(error);
    const e = new Error(`${method}: ${base.message}`);
    e.stack = [base.stack, caller ? `called from:\n${caller}` : ''].filter(Boolean).join('\n');
    reportError('core', e);
  });
  // A few seconds after the start: the memory and storage, the crash of the last run, then what waits (offline last time).
  setTimeout(async () => {
    await refreshDeviceInfo();
    await collectNativeCrash();
    await flushReports();
  }, 4000);
}
