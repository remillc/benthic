// SPDX-License-Identifier: GPL-2.0
// The first script of index.html, in plain old JavaScript: an Android System WebView older than what the build needs
// (Vite's default target, Chrome 111) cannot start the app (the styles need cascade layers, :has() and color-mix();
// error reports of December 2026: Android 11, Chrome 85 to 92). It shows webview-update.html instead, and main.js stops.
// Every other system, and the desktop app, go on: their user agent has no « Android ».
(function () {
  var MIN_WEBVIEW = 111; // tests/app/webview-check.test.mjs checks it against Vite's target
  var ua = navigator.userAgent;
  var chrome = /Android.*Chrome\/(\d+)/.exec(ua);
  if (!chrome || Number(chrome[1]) >= MIN_WEBVIEW) return;
  window.bcWebViewTooOld = true;
  location.replace('webview-update.html');
})();
