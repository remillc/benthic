// @ts-check
// Beta testers' feedback (inbox task 2026-12-11-579, to-do #353), the reactive side: whether the « Signaler » tab shows,
// the screenshot taken when it is tapped, the dialog's draft, the sending, and the queue of feedbacks written offline.
// The rules are in lib/feedback.js; the server's contract is benthic-server, docs/feedback.md. The tab and the dialog are
// components/FeedbackHost.svelte, FeedbackTab.svelte and FeedbackDialog.svelte.
import { BenthicCore } from 'benthic-core';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { f7 } from 'framework7-svelte';
import { benthicPlusAccount } from './benthic-plus-state.svelte.js';
import { accountOverview, refreshAccountName } from './diver-name.svelte.js';
import { connection } from './online.svelte.js';
import { deviceStore } from './device-store.js';
import { createServerApi } from './server-api.js';
import { serverTransport } from './server-transport.js';
import { serverUrl } from './server-url.js';
import { currentDevice } from './device-session.js';
import { currentLanguage, t } from './i18n.js';
import { LANGUAGE_NAMES } from './language-menu.js';
import { navigation } from './navigation.svelte.js';
import { desktopApp, ios, layout } from './layout.svelte.js';
import { showSnackbar } from './snackbar.js';
import {
  FEEDBACK_BETA_KEY,
  FEEDBACK_QUEUE_KEY,
  FEEDBACK_SCREENSHOT_SIDE,
  betaTesterValue,
  enqueue,
  feedbackBody,
  feedbackItem,
  feedbackOutcome,
  flushQueue,
  newClientId,
  readQueue,
  rememberedBetaTester,
  showsFeedbackTab,
  systemName,
} from './feedback.js';

/**
 * @typedef {Object} FeedbackDraft what the tester chose and typed; kept after a failure (« Votre texte est gardé »)
 * @property {import('./feedback.js').FeedbackType} type
 * @property {string} text
 * @property {boolean} attach
 */

export const feedback = $state({
  /** The server's flag for the account signed in (or the one remembered for it, offline at start). */
  betaTester: false,
  /** The tab is hidden while the screen is captured. */
  capturing: false,
  /** The dialog is open. */
  open: false,
  /** The screenshot taken before the dialog opened: a data: URL kept in memory only, with its size; null when none. */
  /** @type {{ url: string, width: number, height: number }|null} */
  capture: null,
  /** The name of the screen the tab was tapped on (« Carnet »). */
  screen: '',
  /** What goes with the feedback (lib/feedback.js, FeedbackContext), read when the dialog opens. */
  /** @type {import('./feedback.js').FeedbackContext} */
  context: {},
  /** @type {FeedbackDraft} */
  draft: { type: 'bug', text: '', attach: false },
  /** A feedback is on its way. */
  sending: false,
});

/** Whether the tab shows now (FeedbackHost.svelte). */
export const feedbackTabShown = () => showsFeedbackTab(benthicPlusAccount, feedback.betaTester);

/** The look of the dialog: Android phone full screen, Android tablet and desktop Material, iPad form sheet, iPhone sheet. */
export const feedbackLook = () => (desktopApp ? 'md' : ios ? (layout.phone ? 'sheet' : 'form') : layout.phone ? 'full' : 'md');

// --- The flag ---------------------------------------------------------------------------------------------------------

/** Keeps the server's answer for the account, so that the tab shows at the next start without a network. @param {boolean} on */
function keepBetaTester(on) {
  feedback.betaTester = on;
  const email = benthicPlusAccount.email;
  if (email) deviceStore.setItem(FEEDBACK_BETA_KEY, betaTesterValue(email, on));
}

/**
 * Follows the account (FeedbackHost.svelte runs it in an effect): signed out, no tab; signed in, the remembered answer for
 * that account until the server's own answer (`betaTester` in GET /v1/account, read with each refresh of the account).
 */
export function followBetaTester() {
  if (!benthicPlusAccount.signedIn) {
    feedback.betaTester = false;
    return;
  }
  const remembered = rememberedBetaTester(deviceStore.getItem(FEEDBACK_BETA_KEY), benthicPlusAccount.email);
  const overview = accountOverview();
  if (overview && typeof overview.betaTester === 'boolean') {
    if (overview.betaTester !== feedback.betaTester || overview.betaTester !== remembered) keepBetaTester(overview.betaTester);
    return;
  }
  feedback.betaTester = remembered;
}

let lastRefresh = 0;
/** Reads the account again when the app comes back to the front (a tag added or removed in the console), at most every 2 minutes. */
export function refreshWhenShown() {
  if (!benthicPlusAccount.signedIn || !connection.online) return;
  const now = Date.now();
  if (now - lastRefresh < 120_000) return;
  lastRefresh = now;
  void refreshAccountName();
}

// --- The screen and the context ---------------------------------------------------------------------------------------

/** The name of the screen on show, as the tester sees it: the section's name at its first page, else the page's title. */
export function currentScreenName() {
  const section = t(`tabs.${navigation.section}`);
  if (typeof document === 'undefined') return section;
  if (navigation.page === 'settings') return t('settings.title');
  if (navigation.atRoot && !navigation.over) return section;
  const pages = document.querySelectorAll('.view.tab-active .page-current');
  const page = pages[pages.length - 1];
  const title = page?.querySelector('.navbar .title, h1')?.textContent?.replace(/\s+/g, ' ').trim();
  return title || section;
}

/** What goes with a feedback: the app, the system, the model, the language, the screen. @param {string} screen */
async function readContext(screen) {
  let appVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';
  let appBuild = '';
  if (!desktopApp) {
    try {
      const info = await CapacitorApp.getInfo();
      appVersion = info.version || appVersion;
      appBuild = info.build || '';
    } catch {
      // A browser: the web build's version.
    }
  }
  /** @type {import('./device-report.js').DeviceReport|null} */
  let device = null;
  try {
    device = await currentDevice();
  } catch {
    device = null;
  }
  return {
    appVersion,
    appBuild,
    platform: desktopApp ? 'desktop' : Capacitor.getPlatform(),
    osVersion: systemName(device),
    deviceModel: device?.model ?? '',
    language: currentLanguage(),
    screen,
  };
}

/** The language's name, in its own language (« Français »). */
export const languageName = () => LANGUAGE_NAMES[feedback.context.language ?? ''] ?? feedback.context.language ?? '';

// --- The screenshot ---------------------------------------------------------------------------------------------------

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/** @template T @param {Promise<T>} promise @param {number} ms @returns {Promise<T>} */
const within = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

/** Captures the screen without the tab: hidden first, two frames drawn, then the picture. Null when none can be taken. */
async function captureWithoutTab() {
  feedback.capturing = true;
  try {
    await frame();
    await frame();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const r = await within(BenthicCore.captureScreen({ maxSide: FEEDBACK_SCREENSHOT_SIDE }), 5000);
    if (!r?.image) return null;
    return { url: `data:image/jpeg;base64,${r.image}`, width: Number(r.width) || 0, height: Number(r.height) || 0 };
  } catch {
    return null;
  } finally {
    feedback.capturing = false;
  }
}

/**
 * The tab was tapped: the screen is captured (without the tab), then the dialog opens with the draft kept from a failure,
 * if any. The screenshot stays in memory; it is sent only when the box is checked.
 */
export async function openFeedback() {
  if (feedback.open || feedback.capturing) return;
  const screen = currentScreenName();
  const [capture, context] = await Promise.all([captureWithoutTab(), readContext(screen)]);
  feedback.capture = capture;
  feedback.screen = screen;
  feedback.context = context;
  if (!feedback.draft.text) feedback.draft = { type: 'bug', text: '', attach: false };
  feedback.open = true;
}

/** « Annuler », ✕, Back, Escape: the dialog closes; the screenshot is dropped, what was typed too. */
export function closeFeedback() {
  feedback.open = false;
  feedback.capture = null;
  feedback.draft = { type: 'bug', text: '', attach: false };
}

// --- Sending ----------------------------------------------------------------------------------------------------------

const api = () => createServerApi({ baseUrl: serverUrl(), transport: serverTransport });

/** The session token, '' when none. */
async function sessionToken() {
  try {
    return (await BenthicCore.serverSessionAccess()).sessionToken || '';
  } catch {
    return '';
  }
}

/** Sends one feedback; resolves with the HTTP status (undefined without an answer). @param {import('./feedback.js').FeedbackItem} item */
async function sendOne(item) {
  const token = await sessionToken();
  if (!token) return 401;
  const status = await api().sendFeedback(token, feedbackBody(item));
  // The account is no longer a beta tester (a tag removed in the console): the tab goes away.
  if (status === 403) keepBetaTester(false);
  return status;
}

/** @typedef {import('./feedback.js').FeedbackItem & { account?: string }} QueuedFeedback */

/** @returns {QueuedFeedback[]} */
const storedQueue = () => readQueue(deviceStore.getItem(FEEDBACK_QUEUE_KEY));
/** @param {QueuedFeedback[]} queue */
const storeQueue = (queue) => (queue.length ? deviceStore.setItem(FEEDBACK_QUEUE_KEY, JSON.stringify(queue)) : deviceStore.removeItem(FEEDBACK_QUEUE_KEY));

/** Keeps a feedback for later, with its clientId and screenshot. @param {import('./feedback.js').FeedbackItem} item */
function queueFeedback(item) {
  storeQueue(enqueue(storedQueue(), { ...item, account: benthicPlusAccount.email }));
}

let flushing = false;
/**
 * Sends the feedbacks kept offline, once each, without asking (when the network comes back, and at start). Only the signed-in
 * account's: another account's wait for it.
 */
export async function sendQueuedFeedbacks() {
  if (flushing || !connection.online || !benthicPlusAccount.signedIn) return;
  const all = storedQueue();
  const email = benthicPlusAccount.email.toLowerCase();
  const mine = all.filter((i) => (i.account ?? '').toLowerCase() === email);
  if (!mine.length) return;
  flushing = true;
  try {
    const { queue: left } = await flushQueue(mine, sendOne);
    const leftIds = new Set(left.map((i) => i.clientId));
    const mineIds = new Set(mine.map((i) => i.clientId));
    // Items queued meanwhile (another feedback written while these were sent) stay.
    storeQueue(storedQueue().filter((i) => !mineIds.has(i.clientId) || leftIds.has(i.clientId)));
  } finally {
    flushing = false;
  }
}

/** The snackbar's place: centred on a tablet and the desktop (tablette-feedback-envoye, bureau-feedback-*). */
const placement = () => (layout.phone ? undefined : /** @type {const} */ ('center'));
/** Above the Carnet's « + » when the page shows it (android-feedback-envoye). */
const aboveFab = () => typeof document !== 'undefined' && !!document.querySelector('.view.tab-active .page-current :is(.fab, .bc-fab-menu)');

/**
 * « Envoyer »: the dialog closes and the feedback goes. Offline it is kept and sent when the network comes back; a server that
 * does not answer, or refuses, shows « Envoi impossible » with « Réessayer » (the same feedback, the same clientId).
 */
export async function submitFeedback() {
  if (feedback.sending) return;
  const item = feedbackItem({
    clientId: newClientId(),
    type: feedback.draft.type,
    text: feedback.draft.text,
    attach: feedback.draft.attach,
    screenshot: feedback.capture?.url ?? null,
    context: feedback.context,
  });
  if (!item.text) return;
  const draft = { ...feedback.draft };
  feedback.open = false;
  feedback.capture = null;
  await deliver(item, draft);
}

/** @param {import('./feedback.js').FeedbackItem} item @param {FeedbackDraft} draft */
async function deliver(item, draft) {
  if (!connection.online) {
    queueFeedback(item);
    feedback.draft = { type: 'bug', text: '', attach: false };
    showSnackbar(t('feedback.offline'), { icon: 'offline', placement: placement(), hasFab: aboveFab() });
    return;
  }
  feedback.sending = true;
  let status;
  try {
    status = await sendOne(item);
  } finally {
    feedback.sending = false;
  }
  if (feedbackOutcome(status) === 'sent') {
    feedback.draft = { type: 'bug', text: '', attach: false };
    showSnackbar(t('feedback.sent'), { icon: 'check', placement: placement(), hasFab: aboveFab() });
    return;
  }
  // The text stays (« Votre texte est gardé »): the next tap of the tab opens the dialog with it.
  feedback.draft = draft;
  showFailure(item, draft);
}

/** « Envoi impossible »: Réessayer sends the same feedback again. @param {import('./feedback.js').FeedbackItem} item @param {FeedbackDraft} draft */
function showFailure(item, draft) {
  const retry = { text: t('feedback.retry'), bold: ios, onClick: () => void deliver(item, draft) };
  const cancel = { text: t('dialog.cancel') };
  f7.dialog
    .create({
      title: t('feedback.failedTitle'),
      text: t('feedback.failedText'),
      cssClass: 'bc-feedback-failure',
      verticalButtons: ios,
      buttons: ios ? [retry, cancel] : [cancel, retry],
    })
    .open();
}

// Development builds only: lets a headless check (tests/visual, tests/e2e) put the app in each state.
if (import.meta.env?.DEV && typeof window !== 'undefined') {
  /** @type {any} */ (window).__feedback = {
    feedback,
    openFeedback,
    submitFeedback,
    sendQueuedFeedbacks,
    showFailure: () => showFailure(feedbackItem({ clientId: newClientId(), type: 'bug', text: 'x', attach: false, context: {} }), { ...feedback.draft }),
    /** @param {boolean} on */
    setBetaTester: (on) => (feedback.betaTester = on),
    showSent: () => showSnackbar(t('feedback.sent'), { icon: 'check', placement: placement(), hasFab: aboveFab() }),
    showOffline: () => showSnackbar(t('feedback.offline'), { icon: 'offline', placement: placement(), hasFab: aboveFab() }),
  };
}
