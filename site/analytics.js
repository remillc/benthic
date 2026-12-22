// Google Analytics on the public site, after « Accepter » only (task 2026-12-14-602). site/build.mjs puts this script in
// every page, after the banner (.bc-consent); nothing of it goes into the app.
//
// - The choice is kept 12 months in localStorage (`bc.analytics`), then asked again.
// - `?no-analytics` in an address turns the measurement off for the tab, without the banner: for our own visits (agents,
//   scripts, checks). The kept choice does not change.
// - Google gets the address of a page without its parameters (a link of the app can hold a dive's date or a plan), except utm_*, and the
//   site the visitor comes from without the page. Only the published site is measured, never a local copy or a preview.
// - The purchase of Benthic Desktop: `view_item` (its page), then from the purchase page (build.mjs, buyBody) `begin_checkout`,
//   `add_payment_info`, `purchase`, `checkout_error`; `desktop_download` on a click on an installer. Never a name, an
//   address or a card.
(function () {
  var ID = 'G-YLDTTJQ5FG';
  var KEY = 'bc.analytics';
  var MONTHS = 12;
  var HOST = 'benthicdivelog.app';
  var banner = document.querySelector('.bc-consent');
  var link = document.querySelector('.bc-site-footer--consent');
  if (!banner || !link) return;
  var measured = banner.getAttribute('data-measured') === 'yes';
  var fromFooter = false;
  var loaded = false;
  /** @type {[string, object][]} the events of this page before « Accepter »: sent after it, never without it. */
  var waiting = [];
  var ITEM = { item_id: 'benthic-bureau', item_name: 'Benthic Desktop', quantity: 1 };

  /** A storage the browser refuses (private mode, setting) reads as empty. */
  function read(store, key) { try { return window[store].getItem(key); } catch (e) { return null; } }
  function write(store, key, value) { try { window[store].setItem(key, value); } catch (e) { /* asked again on the next page */ } }

  if (new URLSearchParams(location.search).has('no-analytics')) write('sessionStorage', 'bc.noAnalytics', '1');
  var off = new URLSearchParams(location.search).has('no-analytics') || read('sessionStorage', 'bc.noAnalytics') === '1';

  /** 'yes', 'no', or '' before a choice and once it is 12 months old. */
  function choice() {
    var kept = (read('localStorage', KEY) || '').split(' ');
    var until = new Date(Number(kept[1]));
    until.setMonth(until.getMonth() + MONTHS);
    return (kept[0] === 'yes' || kept[0] === 'no') && until > new Date() ? kept[0] : '';
  }

  function address() {
    var kept = [];
    new URLSearchParams(location.search).forEach(function (v, k) { if (/^utm_/.test(k)) kept.push(k + '=' + encodeURIComponent(v)); });
    return location.origin + location.pathname + (kept.length ? '?' + kept.join('&') : '');
  }

  function start() {
    if (off || !measured || location.hostname !== HOST) return;
    window['ga-disable-' + ID] = false;
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    window.gtag('js', new Date());
    window.gtag('config', ID, {
      page_location: address(),
      page_referrer: document.referrer ? new URL(document.referrer).origin + '/' : '',
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: 365 * 24 * 3600,
    });
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(script);
    waiting.splice(0).forEach(function (e) { window.gtag('event', e[0], e[1]); });
  }

  /**
   * Measures a step, if the visitor accepted. `done` runs once Google has it, after 600 ms at most, or at once when nothing is sent:
   * for a page that leaves right after.
   */
  window.bcMeasure = function (name, params, done) {
    var on = loaded && window['ga-disable-' + ID] === false;
    if (!on) {
      if (!choice()) waiting.push([name, params]);
      if (done) done();
      return;
    }
    if (done) {
      var once = function () { if (done) { var f = done; done = null; f(); } };
      params = Object.assign({}, params, { event_callback: once });
      setTimeout(once, 600);
    }
    window.gtag('event', name, params);
  };
  /** The product, with a price. */
  window.bcMeasureItem = function (price) { return [Object.assign({}, ITEM, { price: price })]; };

  function stop() {
    window['ga-disable-' + ID] = true;
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!/^_ga/.test(name)) return;
      ['', '; domain=' + location.hostname, '; domain=.' + location.hostname].forEach(function (domain) {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + domain;
      });
    });
  }

  function choose(answer) {
    write('localStorage', KEY, answer + ' ' + Date.now());
    banner.hidden = true;
    if (fromFooter) link.focus({ preventScroll: true });
    if (answer === 'yes') start();
    else stop();
  }

  banner.querySelector('[data-choice="no"]').addEventListener('click', function () { choose('no'); });
  banner.querySelector('[data-choice="yes"]').addEventListener('click', function () { choose('yes'); });
  link.addEventListener('click', function () {
    fromFooter = true;
    banner.hidden = false;
    banner.querySelector('[data-choice="no"]').focus({ preventScroll: true });
  });

  document.addEventListener('click', function (e) {
    var installer = e.target.closest && e.target.closest('a[href*="/desktop/latest/"]');
    if (installer) window.bcMeasure('desktop_download', { system: installer.href.split('/').pop() });
  });

  if (choice() === 'yes') start();
  else if (!choice() && measured && !off) banner.hidden = false;

  var price = Number(banner.getAttribute('data-item-price'));
  if (price) window.bcMeasure('view_item', { currency: 'USD', value: price, items: window.bcMeasureItem(price) });
})();
