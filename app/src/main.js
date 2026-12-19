// @ts-check
// Entry point. The settings of this device are loaded first (lib/device-store.js:
// the system's preferences, one call per value, a few milliseconds), then the app
// starts (start.js), so that every module reads them as it loads.
// Framework7's CSS is imported by theme.css, in the "framework7" layer: loaded now,
// with the page, not after the settings.
import './theme.css';
import { loadDeviceStore } from './lib/device-store.js';
import { Capacitor } from '@capacitor/core';
import { installSafeArea } from './lib/safe-area.js';
import { installKeyboard } from './lib/keyboard.js';
import { installListRipple } from './lib/list-ripple.js';

// Android: the window's insets, before anything is laid out (lib/safe-area.js).
installSafeArea();
// The on-screen keyboard: the page ends at its top edge, the focused field stays in view (lib/keyboard.js).
installKeyboard(Capacitor.getPlatform());
// The press ripple of the rows of the dive and site lists (lib/list-ripple.js).
installListRipple();

// The catalogs of the language load first, then the app's code (lib/language.js).
loadDeviceStore().then(async () => {
  // An Android WebView too old for the app: webview-update.html takes its place (public/webview-check.js).
  if (/** @type {any} */ (globalThis).bcWebViewTooOld) return;
  // The desktop app: what an older version kept for the logbook that became the single one (lib/window-logbook.js).
  if (/** @type {any} */ (globalThis).benthicDesktop) (await import('./lib/window-logbook.js')).adoptLegacyStorage();
  // One after the other, never together: lib/language.js waits for its catalog at the top of the module, and iOS's WebKit runs
  // a second import of the same file without waiting for it (a blank screen at start, 13 December 2026). Both files are
  // preloaded by index.html, so nothing is fetched later.
  await import('./lib/language.js');
  return import('./start.js');
});
