// SPDX-License-Identifier: GPL-2.0
// A stand-in for Paddle.js v2, for tests/visual/site-purchase.mjs only: never served by the site. The capture script
// answers the request for https://cdn.paddle.com/paddle/v2/paddle.js with this file, so the purchase page
// (site/build.mjs, buyBody) runs its real code against Paddle's API shape and events. Inside the frame target it draws
// a sketch of Paddle's inline form, as the mock-ups (docs/mockups/site-bureau-achat*.dc.html) draw it.
// window.__paddleStubHold = true (set before the page loads) keeps it from sending checkout.loaded (the loading state).
// window.__paddleStub.go('payment' | 'declined' | 'inprogress') moves it on and sends the events Paddle would.
(function () {
  var cb = null, settings = null, frame = null;
  var CSS = "body{margin:0;font-family:'Source Sans 3',system-ui,sans-serif;color:#1F2124;background:#FFFFFF}" +
    '.f{position:relative;padding:' + (innerWidth < 600 ? '18px 16px' : '24px') + ';display:flex;flex-direction:column;gap:14px}' +
    '.label{font-size:14px;line-height:18px;color:#4A4D52}' +
    '.field{height:44px;border:1px solid #75787C;border-radius:8px;background:#FFF;box-sizing:border-box;padding:0 12px;display:flex;align-items:center;font-size:15px;color:#1F2124;gap:8px}' +
    '.empty{color:#75787C}.focus{outline:2px solid #1F5C99;outline-offset:1px}.invalid{border:2px solid #B3261E}' +
    '.msg{display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:8px;background:#FBE9E7;color:#8C1D18;font-size:14px;line-height:20px}' +
    '.row{display:flex;gap:12px}.row>div{flex:1;display:flex;flex-direction:column;gap:6px}.group{display:flex;flex-direction:column;gap:6px}' +
    '.button{height:48px;border-radius:24px;background:#1F2124;color:#FFF;display:flex;align-items:center;justify-content:center;gap:8px;font-size:16px;font-weight:600}' +
    '.wallets{display:flex;flex-direction:column;gap:8px}.wallet{height:44px;border-radius:22px;background:#1F2124;color:#FFF;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600}' +
    '.light{background:#FFF;color:#1F2124;border:1px solid #75787C}' +
    '.or{display:flex;align-items:center;gap:12px;font-size:13px;color:#5A5E66}.or::before,.or::after{content:"";flex:1;height:1px;background:#E3E4E7}' +
    '.who{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:6px;background:#F4F5F7;font-size:14px}.who span:last-child{color:#1F5C99;font-weight:600}' +
    '.small{font-size:12px;line-height:16px;color:#7A7E86;text-align:center}' +
    '.veil{position:absolute;inset:0;background:rgba(255,255,255,0.95);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;color:#4A4D52;font-size:15px;line-height:22px}' +
    '.spin{width:32px;height:32px;border-radius:50%;border:3px solid #E6EEF7;border-top-color:#1F5C99;box-sizing:border-box}';
  var lock = '<svg width="18" height="18" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  var field = function (label, value, cls) { return '<div class="group"><span class="label">' + label + '</span><div class="field ' + (cls || '') + '">' + value + '</div></div>'; };
  var CONTACT = field('Courriel', 'marie@exemple.com', 'focus') +
    '<div class="row"><div><span class="label">Pays</span><div class="field" style="justify-content:space-between">Canada<svg width="16" height="16" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>' +
    '<div><span class="label">Code postal</span><div class="field empty">Code postal</div></div></div>' +
    '<div class="button">Continuer</div><div class="small">Paiement traité par Paddle.com</div>';
  var payment = function (declined, veil) {
    return '<div class="who"><span>marie@exemple.com · Canada, H2X 1Y4</span><span>Modifier</span></div>' +
      '<div class="wallets"><div class="wallet">Apple Pay</div><div class="wallet light">Google Pay</div><div class="wallet light">PayPal</div></div>' +
      '<div class="or">ou payer par carte</div>' +
      (declined ? '<div class="msg"><svg width="24" height="24" viewBox="0 0 24 24" style="flex:none"><path d="M12 7v6 M12 17h.01" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>Carte refusée. Essayez une autre carte ou un autre moyen de paiement.</span></div>' : '') +
      field('Numéro de carte', declined ? '4000 0000 0000 0002' : '1234 1234 1234 1234', declined ? 'invalid' : 'empty') +
      '<div class="row"><div><span class="label">Expiration</span><div class="field empty">MM / AA</div></div><div><span class="label">CVC</span><div class="field empty">123</div></div></div>' +
      field('Nom sur la carte', 'Nom sur la carte', 'empty') +
      '<div class="button">' + lock + 'Payer 45,98 $ CA</div><div class="small">Paiement traité par Paddle.com</div>' +
      (veil ? '<div class="veil"><span class="spin"></span><strong style="color:#1F2124">Paiement en cours…</strong><span>Ne fermez pas cette page.</span><span style="max-width:300px;font-size:13px;line-height:18px">Une fois le paiement accepté, la page de remerciement s’ouvre.</span></div>' : '');
  };
  function draw(html) {
    var doc = '<!doctype html><html><head><style>@font-face{font-family:"Source Sans 3";font-weight:400 900;src:url(/assets/SourceSans3VF-Upright.ttf.woff2) format("woff2")}' + CSS + '</style></head><body><div class="f">' + html + '</div></body></html>';
    frame.onload = function () { frame.style.height = frame.contentDocument.body.firstChild.offsetHeight + 'px'; };
    frame.srcdoc = doc;
  }
  var data = function (withCountry) {
    return {
      transaction_id: 'txn_stub', currency_code: withCountry ? 'CAD' : 'USD',
      customer: withCountry ? { email: 'marie@exemple.com', address: { country_code: 'CA', postal_code: 'H2X 1Y4' } } : { email: null, address: null },
      totals: withCountry ? { subtotal: 39.99, tax: 5.99, total: 45.98, discount: 0 } : { subtotal: 29.99, tax: 0, total: 29.99, discount: 0 },
    };
  };
  var emit = function (name, withCountry) { if (cb) cb({ name: name, data: data(withCountry) }); };
  window.Paddle = {
    Environment: { set: function () {} },
    Initialize: function (o) { cb = o.eventCallback; },
    Update: function () {},
    Checkout: {
      open: function (o) {
        settings = o.settings;
        var target = document.querySelector('.' + settings.frameTarget);
        frame = document.createElement('iframe');
        frame.setAttribute('style', settings.frameStyle);
        frame.style.height = settings.frameInitialHeight + 'px';
        frame.style.display = 'block';
        target.appendChild(frame);
        draw(CONTACT);
        if (!window.__paddleStubHold) setTimeout(function () { emit('checkout.loaded', false); }, 50);
      },
      close: function () {},
    },
  };
  window.__paddleStub = {
    go: function (state) {
      if (state === 'payment') { draw(payment(false, false)); emit('checkout.customer.created', true); }
      if (state === 'inprogress') { draw(payment(false, true)); emit('checkout.payment.initiated', true); }
      if (state === 'declined') { emit('checkout.payment.initiated', true); draw(payment(true, false)); emit('checkout.payment.failed', true); }
      if (state === 'completed') emit('checkout.completed', true);
    },
  };
})();
