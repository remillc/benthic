// @ts-check
// The app itself, started by main.js once the settings of this device are loaded
// (lib/device-store.js): every module below may read them as it loads.
import { mount } from 'svelte';
import Framework7 from './framework7.js';
import Framework7Svelte, { f7 } from 'framework7-svelte';
import App from './App.svelte';
import { mark, observePaints } from './lib/perf.js';
import { boot, logbook } from './lib/logbook.svelte.js';
import { benthicPlusSubscriber } from './lib/benthic-plus-state.svelte.js';
import { releaseLaunchScreen } from './lib/launch.js';
import { deviceStore } from './lib/device-store.js';
import { installRippleFix } from './lib/ripple-fix.js';
import { installTolerantTaps, CLICK_WAIT_MS, CLICK_WAIT_IOS_MS } from './lib/tap.js';
import { ios, sideWindow } from './lib/layout.svelte.js';
import { startErrorReports } from './lib/error-reports.svelte.js';

observePaints();
mark('main');
// The core starts on the logbook now, on its own thread, while the screens are
// built: the settings of this device first, then the account and the device's
// copy of the log (on a first launch, nothing is loaded until a choice).
// The Mac's profile window shows the profile only: the main window owns the logbook.
// The first-open date once asked for by the review request is no longer used (1 January 2027).
deviceStore.removeItem('bc.firstOpen');
// The paper grain trial's choice (task 2026-11-13-108): the grain is now always on (task 109).
deviceStore.removeItem('bc.paperGrain');
if (!sideWindow) boot();
// « Abonnements ouverts » (lib/subscriptions-open.js): read at launch on a phone or a tablet, asked again before each purchase.
if (!sideWindow) void import('./lib/benthic-plus-purchase.js').then((m) => m.readSubscriptionsOpenAtLaunch()).catch(() => {});
installRippleFix();
// A tap whose finger slid a little still clicks, on every control (lib/tap.js).
installTolerantTaps(window, ios ? CLICK_WAIT_IOS_MS : CLICK_WAIT_MS);
// Error reports (task #102): the catchers start with the app; a report is sent on its own, only with the diver's consent
// (task 2026-12-06-528). The plan and the number of dives are all it says of the account and the logbook.
startErrorReports({
  app: () => ({ plan: benthicPlusSubscriber() ? 'plus' : 'free', diveCount: logbook.dives.length }),
  route: () => {
    try {
      // The view on screen: each section has its own, and the logbook's (the main view) keeps its page behind the others.
      return (f7.views.current ?? f7.views.main)?.router?.currentRoute?.path ?? '';
    } catch {
      return '';
    }
  },
});

Framework7.use(Framework7Svelte);

/**
 * Resolves once the page's stylesheet applies. This module can run before it
 * has loaded (seen on iOS, about one start in three after an install), and the
 * app reads --bc-action from it for Framework7, which then fails and leaves the
 * screen white. At most 3 seconds, so that a stylesheet that never loads does
 * not stop the app.
 * @returns {Promise<unknown>}
 */
function stylesApplied() {
  if (getComputedStyle(document.documentElement).getPropertyValue('--bc-action').trim()) return Promise.resolve();
  const pending = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .filter((link) => !(/** @type {HTMLLinkElement} */ (link).sheet))
    .map((link) => new Promise((done) => {
      link.addEventListener('load', done, { once: true });
      link.addEventListener('error', done, { once: true });
    }));
  if (!pending.length && document.readyState !== 'complete') {
    pending.push(new Promise((done) => window.addEventListener('load', done, { once: true })));
  }
  return Promise.race([Promise.all(pending), new Promise((done) => setTimeout(done, 3000))]);
}

stylesApplied().then(() => {
  mount(App, { target: /** @type {HTMLElement} */ (document.getElementById('app')) });
  mark('mounted');
  releaseLaunchScreen();
});
