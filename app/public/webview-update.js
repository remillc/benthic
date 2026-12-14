// SPDX-License-Identifier: GPL-2.0
// The texts and the button of webview-update.html, in plain old JavaScript: the page runs in the old WebView.
(function () {
  var texts = JSON.parse(document.getElementById('texts').textContent);
  var lang = String(navigator.language || 'en').slice(0, 2).toLowerCase();
  if (!texts[lang]) lang = 'en';
  var t = texts[lang];
  // Android 7 to 9 take their WebView from Google Chrome; the others from Android System WebView.
  var android = /Android (\d+)/.exec(navigator.userAgent);
  var chrome = !!android && Number(android[1]) < 10;
  document.documentElement.lang = lang;
  document.getElementById('title').textContent = chrome ? t.chromeTitle : t.title;
  document.getElementById('text').textContent = chrome ? t.chromeText : t.text;
  var action = document.getElementById('action');
  action.textContent = t.action;
  // Capacitor hands every address that is not the app's to the system.
  action.href = 'market://details?id=' + (chrome ? 'com.android.chrome' : 'com.google.android.webview');
  // The launch screen goes away once this is drawn, as for the app's first screen (lib/launch.js).
  requestAnimationFrame(function () {
    try {
      var shown = window.Capacitor.nativePromise('BenthicCore', 'contentShown');
      if (shown && shown.catch) shown.catch(function () {});
    } catch (e) {
      // A plain browser, or the bridge is not there: the launch screen has its own limit (MainActivity).
    }
  });
})();
