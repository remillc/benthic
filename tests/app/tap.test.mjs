// One definition of a tap (app/src/lib/tap.js; docs/architecture.md, section 13, « Taps »): the taps the app clicks for
// when the browser gives no click, and the clicks Framework7's filter may drop. The real touches are in
// tests/e2e/first-tap.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, mock } from 'node:test';
import { TAP_SLOP, TAP_MAX_MS, CLICK_WAIT_MS, GLIDE_MS, isTap, frameworkJudges, guardFrameworkClicks, installTolerantTaps, tapControl } from '../../app/src/lib/tap.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const tap = { far: 0, ms: 80, fingers: 1, scrolled: false, gliding: false, refused: false };

test('a tap: one finger, lifted within the slop, shorter than a long press, nothing scrolled, not refused', () => {
  assert.equal(isTap(tap), true);
  assert.equal(isTap({ ...tap, far: TAP_SLOP }), true);
  assert.equal(isTap({ ...tap, far: TAP_SLOP + 0.5 }), false);
  assert.equal(isTap({ ...tap, ms: TAP_MAX_MS }), false);
  assert.equal(isTap({ ...tap, fingers: 2 }), false);
  assert.equal(isTap({ ...tap, scrolled: true }), false);
  assert.equal(isTap({ ...tap, gliding: true }), false);
  assert.equal(isTap({ ...tap, refused: true }), false);
});

test('a tap acts on a control that is not disabled', () => {
  const control = { closest: (/** @type {string} */ sel) => (sel.startsWith(':disabled') ? null : control) };
  const disabled = { closest: () => disabled };
  assert.equal(tapControl(control), control);
  assert.equal(tapControl(disabled), null);
  assert.equal(tapControl({ closest: () => null }), null);
  assert.equal(tapControl(null), null);
  assert.equal(tapControl({}), null);
});

test("Framework7's filter decides only for the click of the touch it remembers, on another control", () => {
  const label = {};
  const other = {};
  const button = { contains: (/** @type {unknown} */ n) => n === label || n === button };
  const touch = { origin: label, control: button, endedAt: 1000 };
  const trusted = { isTrusted: true, detail: 1, pointerType: 'touch' };
  // The touch's own click, on the element touched: Framework7 decides (it lets it through unless the finger moved away).
  assert.equal(frameworkJudges({ ...trusted, target: label }, touch, 1010), true);
  // On another part of the same control (drawn again, moved under the finger): never dropped.
  assert.equal(frameworkJudges({ ...trusted, target: button }, touch, 1010), false);
  // On another control (something opened under the finger): Framework7 decides, and drops it.
  assert.equal(frameworkJudges({ ...trusted, target: other }, touch, 1010), true);
  assert.equal(frameworkJudges({ ...trusted, target: other }, { origin: other, control: null, endedAt: 1000 }, 1010), true);
  // A mouse, a pen, the keyboard, the code: not the touch's click, whatever Framework7 remembers.
  for (const pointerType of ['mouse', 'pen', '']) assert.equal(frameworkJudges({ ...trusted, pointerType, target: other }, touch, 99999), false, pointerType);
  assert.equal(frameworkJudges({ isTrusted: false, detail: 1, pointerType: 'touch', target: other }, touch, 1010), false);
  // An old WebView does not say where a click comes from: right after a touch it is the touch's.
  assert.equal(frameworkJudges({ isTrusted: true, detail: 1, target: other }, touch, 1300), true);
  assert.equal(frameworkJudges({ isTrusted: true, detail: 1, target: other }, touch, 5000), false);
  // Framework7's own clicks stay its own.
  assert.equal(frameworkJudges({ isTrusted: false, detail: 'f7Segmented', target: other }, touch, 1010), true);
});

test("Framework7's click filter is still the listener that knows f7Overswipe, and the app puts it under its rule", () => {
  const touch = read('app/node_modules/framework7/modules/touch/touch.js');
  const handler = touch.slice(touch.indexOf('function handleClick(e)'), touch.indexOf('function emitAppTouchEvent'));
  assert.match(handler, /f7Overswipe/);
  assert.match(handler, /targetElement && e\.target !== targetElement/);
  assert.match(touch, /app\.on\('click', handleClick\)/);
  assert.match(read('app/src/App.svelte'), /guardFrameworkClicks\(f7\)/);

  let asked = 0;
  const other = function () {};
  const filter = function (/** @type {any} */ e) { asked++; return e && e.detail === 'f7Overswipe'; };
  const f7 = { eventsListeners: { click: [other, filter] } };
  assert.equal(guardFrameworkClicks(f7), true);
  assert.equal(f7.eventsListeners.click[0], other);
  f7.eventsListeners.click[1]({ isTrusted: false, detail: 0, target: {} });
  assert.equal(asked, 0, "a click of the code does not reach Framework7's filter");
  f7.eventsListeners.click[1]({ isTrusted: false, detail: 'f7Segmented', target: {} });
  assert.equal(asked, 1);
  assert.equal(guardFrameworkClicks({ eventsListeners: { click: [other] } }), false);
  assert.equal(guardFrameworkClicks({}), false);
});

test('one place: the whole window is followed from the start, no component has its own tap rule', () => {
  assert.match(read('app/src/start.js'), /^installTolerantTaps\(window, ios \? CLICK_WAIT_IOS_MS : CLICK_WAIT_MS\);$/m);
  for (const file of ['app/src/components/NavRail.svelte', 'app/src/components/NavMenu.svelte']) assert.doesNotMatch(read(file), /tolerantTaps|lib\/tap\.js/, file);
  // The backdrop of a closing dialog, sheet, popup or menu takes no touch.
  assert.match(read('app/src/theme.css'), /:is\(\.actions-backdrop, \.custom-modal-backdrop, \.dialog-backdrop, \.fab-backdrop, \.popover-backdrop, \.popup-backdrop, \.sheet-backdrop\):not\(\.backdrop-in\) \{\s*pointer-events: none;/);
});

/** A window that keeps its listeners, and a button that keeps its clicks. */
function fakeWindow() {
  /** @type {Record<string, Function>} */
  const on = {};
  /** @type {any[]} */
  const clicks = [];
  const button = { isConnected: true, closest: (/** @type {string} */ sel) => (sel.startsWith(':disabled') ? null : button), dispatchEvent: (/** @type {any} */ e) => clicks.push(e) };
  const win = { addEventListener: (/** @type {string} */ type, /** @type {Function} */ fn) => (on[type] = fn) };
  const point = (/** @type {number} */ x) => ({ identifier: 1, clientX: x, clientY: 50 });
  const start = (x = 100) => { const e = { isTrusted: true, target: button, touches: [point(x)], changedTouches: [point(x)], defaultPrevented: false }; on.touchstart(e); return e; };
  const move = (/** @type {number} */ x) => on.touchmove({ touches: [point(x)] });
  const end = (x = 100) => { const e = { isTrusted: true, touches: [], changedTouches: [point(x)], defaultPrevented: false }; on.touchend(e); return e; };
  return { on, clicks, button, win, start, move, end };
}

test('the app clicks for a tap the browser gave no click for, once, on the element touched', () => {
  globalThis.MouseEvent = /** @type {any} */ (class { constructor(/** @type {string} */ type, /** @type {object} */ init) { Object.assign(this, { type }, init); } });
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const w = fakeWindow();
    installTolerantTaps(/** @type {any} */ (w.win));
    installTolerantTaps(/** @type {any} */ (w.win));

    // The finger slid 10 px and the browser gave no click.
    w.start(100);
    w.move(109);
    w.end(110);
    mock.timers.tick(CLICK_WAIT_MS - 1);
    assert.equal(w.clicks.length, 0);
    mock.timers.tick(1);
    assert.equal(w.clicks.length, 1);
    assert.deepEqual([w.clicks[0].type, w.clicks[0].bubbles, w.clicks[0].clientX], ['click', true, 110]);
    // The browser's click, late: dropped.
    let stopped = 0;
    w.on.click({ isTrusted: true, preventDefault: () => stopped++, stopImmediatePropagation: () => stopped++ });
    assert.equal(stopped, 2);

    // The browser's own click came: the app adds none, and lets it through.
    w.start();
    w.end();
    w.on.click({ isTrusted: true, preventDefault: () => stopped++, stopImmediatePropagation: () => stopped++ });
    mock.timers.tick(CLICK_WAIT_MS);
    assert.deepEqual([w.clicks.length, stopped], [1, 2]);

    // Not taps: the finger went further and came back, a second finger, the code refused the touch, something scrolled.
    w.start(100); w.move(130); w.end(105);
    w.start(); w.on.touchmove({ touches: [{ identifier: 1, clientX: 100, clientY: 50 }, { identifier: 2, clientX: 200, clientY: 50 }] }); w.end();
    w.start(); (w.end().defaultPrevented = true);
    mock.timers.tick(CLICK_WAIT_MS);
    w.start(); w.end(); w.on.scroll({});
    mock.timers.tick(CLICK_WAIT_MS);
    // The system took the touch.
    w.start(); w.on.touchcancel({}); w.end();
    mock.timers.tick(CLICK_WAIT_MS);
    assert.equal(w.clicks.length, 1);

    // A tap that still waits when the next touch starts gets its click then; the next tap gets its own.
    w.button.isConnected = true;
    const later = performance.now() + GLIDE_MS + 1;
    while (performance.now() < later);
    w.start(); w.end();
    w.start(); w.end();
    assert.equal(w.clicks.length, 2);
    mock.timers.tick(CLICK_WAIT_MS);
    assert.equal(w.clicks.length, 3);

    // The control left the screen meanwhile: nothing to click.
    w.start(); w.end();
    w.button.isConnected = false;
    mock.timers.tick(CLICK_WAIT_MS);
    assert.equal(w.clicks.length, 3);
  } finally {
    mock.timers.reset();
  }
});
