// @ts-check
// One definition of a tap, for the whole app (docs/architecture.md, section 13, « Taps »).
//
// 1. Taps that survive a sliding fingertip. The WebView sends no click once the finger has moved past its own small slop
//    (measured on an Android tablet, WebView 159: a click up to 6 px, none from 9 px, which is 1.4 mm there), even where
//    nothing scrolls: a button then did nothing, now and then. A native Android button clicks as long as the finger is
//    lifted on it. So a touch lifted less than TAP_SLOP px from where it started, on a control, is a tap: the browser's own
//    click goes through when it comes, and when it does not come, the app clicks the element itself, a moment later.
//    Never when the touch scrolled something, stopped a scroll that was still gliding, lasted as long as a long press, had
//    a second finger, or was refused by the code (preventDefault on its start or its end).
//
// 2. Framework7 remembers the element a touch began on and drops the next click when it is on any other element. That
//    memory outlives its touch: a touch that gave no click (a scroll) made it drop the next click of a mouse or of the code,
//    and a control drawn again under the finger lost its click. Its verdict is asked only for the click of the touch it
//    remembers, on another control than the one touched (guardFrameworkClicks).

/** How far a finger may slide during a tap, in px (also Framework7's threshold, App.svelte, and where a swipe back starts). */
export const TAP_SLOP = 12;

/**
 * How long to wait for the browser's own click before giving it, in ms. The browser's click follows the end of the touch
 * at once (8 to 12 ms on the tablet); a late one is dropped (see `click`).
 */
export const CLICK_WAIT_MS = 120;

/**
 * The same wait on iPhone and iPad: the 300 ms their navigation entries have had since November 2026. Their click was
 * not measured (no device at hand on 21 December 2026), and a click given too early there would be given by the code,
 * without the system's own gesture.
 */
export const CLICK_WAIT_IOS_MS = 300;

/** A touch held this long is a long press, never a tap (Android's own long press: 400 ms). */
export const TAP_MAX_MS = 400;

/** A scroll that moved this short a time before the touch was still gliding: the touch stops it and clicks nothing. */
export const GLIDE_MS = 150;

/** What a tap acts on: the controls, and what the app marks as pressable (`bc-press`). */
export const TAPPABLE =
  "a, button, label, summary, [role='button'], [role='link'], [role='tab'], [role='option'], [role='menuitem'], [role='menuitemradio'], [role='menuitemcheckbox'], [role='checkbox'], [role='radio'], [role='switch'], .item-link, .bc-press";

/** A control that takes no tap. */
const DISABLED = ':disabled, [aria-disabled="true"], .disabled';

/**
 * The control a touch on `origin` acts on, if any.
 * @param {EventTarget|null} origin
 * @returns {Element|null}
 */
export function tapControl(origin) {
  const el = /** @type {Element|null} */ (origin && typeof (/** @type {any} */ (origin).closest) === 'function' ? origin : null);
  const control = el?.closest(TAPPABLE) ?? null;
  return control && !control.closest(DISABLED) ? control : null;
}

/**
 * Whether a finished touch is a tap the app may click for.
 * @param {{ far: number, ms: number, fingers: number, scrolled: boolean, gliding: boolean, refused: boolean }} touch
 *   `far`: the farthest the finger went from where it started, px; `ms`: how long it stayed down; `fingers`: the most
 *   fingers down at once; `scrolled`: something scrolled since it started; `gliding`: a scroll was still moving when it
 *   started; `refused`: the code prevented the default of its start or its end.
 */
export function isTap({ far, ms, fingers, scrolled, gliding, refused }) {
  return far <= TAP_SLOP && ms < TAP_MAX_MS && fingers === 1 && !scrolled && !gliding && !refused;
}

/**
 * The latest touch, for Framework7's click filter.
 * @type {{ origin: EventTarget|null, control: Element|null, endedAt: number }}
 */
const latest = { origin: null, control: null, endedAt: -Infinity };

/**
 * Whether Framework7's filter decides for this click. It does for the click of the touch it remembers when that click is
 * on another control than the one touched (something opened under the finger), and for its own clicks.
 * @param {{ isTrusted: boolean, detail?: unknown, pointerType?: string, target: EventTarget|null }} click
 * @param {{ origin: EventTarget|null, control: { contains(node: any): boolean }|null, endedAt: number }} touch the latest touch
 * @param {number} now
 */
export function frameworkJudges(click, touch, now) {
  // Framework7's own clicks (a segmented control, an overswipe) say what they are in `detail`.
  if (typeof click.detail === 'string') return true;
  // A click the code gives is never the touch's.
  if (!click.isTrusted) return false;
  // Old WebViews do not say what the click came from: a click right after a touch is that touch's.
  const fromTouch = click.pointerType === undefined ? now - touch.endedAt < 700 : click.pointerType === 'touch';
  if (!fromTouch || !touch.origin) return false;
  if (click.target === touch.origin) return true;
  return !(touch.control && click.target && touch.control.contains(click.target));
}

/**
 * Puts Framework7's click filter under `frameworkJudges`. Its handler is the listener of the app's `click` event that
 * knows `f7Overswipe` (framework7/modules/touch/touch.js; tests/app/tap.test.mjs checks that it still does).
 * @param {any} f7 the Framework7 app
 * @returns {boolean} whether the filter was found (there is none without a touch screen)
 */
export function guardFrameworkClicks(f7) {
  /** @type {Function[]|undefined} */
  const listeners = f7?.eventsListeners?.click;
  const at = listeners ? listeners.findIndex((fn) => Function.prototype.toString.call(fn).includes('f7Overswipe')) : -1;
  if (!listeners || at < 0) return false;
  const filter = listeners[at];
  listeners[at] = function guardedClick(/** @type {any} */ e) {
    return frameworkJudges(e, latest, performance.now()) ? filter.call(this, e) : true;
  };
  return true;
}

/** The windows already followed. @type {WeakSet<object>} */
const followed = new WeakSet();

/**
 * Follows every touch of the window and clicks for the taps the browser gave no click for (once per window).
 * @param {Window} [win]
 * @param {number} [wait] how long to wait for the browser's own click, ms
 */
export function installTolerantTaps(win = window, wait = CLICK_WAIT_MS) {
  if (followed.has(win)) return;
  followed.add(win);
  /**
   * The touch being followed: one finger, on a control.
   * @type {null|{ id: number, x: number, y: number, at: number, far: number, fingers: number, gliding: boolean, origin: Element, start: TouchEvent }}
   */
  let touch = null;
  /**
   * A tap whose click has not come yet.
   * @type {null|{ origin: Element, x: number, y: number, at: number, gliding: boolean, start: TouchEvent, end: TouchEvent }}
   */
  let pending = null;
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let timer;
  /** When something last scrolled. */
  let scrolledAt = -Infinity;
  /** When the app last clicked by itself, until the next touch: a late click of the browser for that tap is dropped. */
  let clickedAt = -Infinity;

  /** Clicks for the waiting tap, unless it turned out to be something else meanwhile. */
  function give() {
    clearTimeout(timer);
    const tap = pending;
    pending = null;
    if (!tap || !tap.origin.isConnected || !tapControl(tap.origin)) return;
    const refused = tap.start.defaultPrevented || tap.end.defaultPrevented;
    if (refused || tap.gliding || scrolledAt >= tap.at) return;
    clickedAt = performance.now();
    const init = { bubbles: true, cancelable: true, composed: true, view: win, detail: 1, clientX: tap.x, clientY: tap.y };
    // On the element first touched, as the browser's own click would be.
    tap.origin.dispatchEvent(typeof PointerEvent === 'function' ? new PointerEvent('click', { ...init, pointerType: 'touch', isPrimary: true }) : new MouseEvent('click', init));
  }

  /** @param {TouchEvent} e */
  function down(e) {
    if (!e.isTrusted) return;
    // The browser's click for a tap comes before the next touch starts: a tap that still waits will get none.
    if (pending) give();
    clickedAt = -Infinity;
    if (e.touches.length > 1) {
      if (touch) touch.fingers = e.touches.length;
      return;
    }
    const origin = /** @type {Element} */ (e.target);
    latest.origin = origin;
    latest.control = tapControl(origin);
    const first = e.changedTouches[0];
    const now = performance.now();
    touch = latest.control ? { id: first.identifier, x: first.clientX, y: first.clientY, at: now, far: 0, fingers: 1, gliding: now - scrolledAt < GLIDE_MS, origin, start: e } : null;
  }

  /** @param {TouchEvent} e */
  function move(e) {
    const start = touch;
    if (!start) return;
    const t = [...e.touches].find((p) => p.identifier === start.id);
    if (t) start.far = Math.max(start.far, Math.hypot(t.clientX - start.x, t.clientY - start.y));
    start.fingers = Math.max(start.fingers, e.touches.length);
  }

  /** @param {TouchEvent} e */
  function up(e) {
    if (!e.isTrusted) return;
    const now = performance.now();
    latest.endedAt = now;
    const start = touch;
    const end = start && [...e.changedTouches].find((t) => t.identifier === start.id);
    if (!start || !end) return;
    touch = null;
    const far = Math.max(start.far, Math.hypot(end.clientX - start.x, end.clientY - start.y));
    // The scroll and the code's refusal are read when the wait is over.
    if (!isTap({ far, ms: now - start.at, fingers: start.fingers, scrolled: false, gliding: start.gliding, refused: false })) return;
    pending = { origin: start.origin, x: end.clientX, y: end.clientY, at: start.at, gliding: start.gliding, start: start.start, end: e };
    clearTimeout(timer);
    timer = setTimeout(give, wait);
  }

  /** The system took the touch, or a long press opened its menu: not a tap. */
  function forget() {
    touch = null;
  }

  /** @param {MouseEvent} e */
  function click(e) {
    if (!e.isTrusted) return;
    if (pending) {
      // The browser's own click came: it is the tap.
      pending = null;
      clearTimeout(timer);
    } else if (performance.now() - clickedAt < 800) {
      // The browser's late click for a tap the app already clicked for.
      clickedAt = -Infinity;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  const passive = { capture: true, passive: true };
  win.addEventListener('touchstart', down, passive);
  win.addEventListener('touchmove', move, passive);
  win.addEventListener('touchend', up, passive);
  win.addEventListener('touchcancel', forget, passive);
  win.addEventListener('contextmenu', forget, passive);
  win.addEventListener('scroll', () => (scrolledAt = performance.now()), passive);
  win.addEventListener('click', click, true);
}
