// @ts-check
// The pressed state on Android (to-do #342; docs/system-design.md, section 5, « Pressed state »): Material 3's ripple,
// drawn by Framework7's touch ripple in its `md` theme (never on iOS, which keeps its own highlights).
//
// Framework7 puts the ripple on its own controls and on every <button>. The app's other pressable elements (the options
// of its menus and lists, its tabs, its shared buttons when they are links) get it too: their roles and classes are added
// to Framework7's list once the app exists (extendRippleElements); a component asks for it on any other element with the
// class `bc-press`. The navigation bar and rail show it on their indicator instead (`bc-press-indicator`, theme.css).
//
// The wave goes in, as the first child of the pressed element, with `position: absolute`. An element that is not positioned
// (most of the app's own buttons: « Fusionner », « Ce ne sont pas des doublons » in Nettoyer les sites) then gives the wave
// to its nearest positioned ancestor, and the wave shows at the top of the screen instead of on the button (todo 92). The
// element becomes the wave's box, and clips it, just before Framework7 creates the wave.

/** The pressable elements Framework7 does not know, added to its touch ripple elements. */
export const PRESS_ELEMENTS =
  "[role='option'], [role='menuitem'], [role='menuitemradio'], [role='menuitemcheckbox'], [role='tab'], [role='button'], .bc-tonal-button, .bc-outlined-button, .bc-text-button, .bc-icon-button, .bc-press";

/** What a touch looks for before Framework7 does: every <button> until the app's list is known. */
let rippleSelector = 'button';

/**
 * Adds the app's pressable elements to Framework7's touch ripple; Framework7 reads its list at each touch.
 * @param {{ params: { touch?: { touchRippleElements?: string } } }} app the Framework7 app
 */
export function extendRippleElements(app) {
  const touch = app.params.touch;
  if (!touch) return;
  const own = touch.touchRippleElements ?? '';
  if (!own.includes(PRESS_ELEMENTS)) touch.touchRippleElements = own ? `${own}, ${PRESS_ELEMENTS}` : PRESS_ELEMENTS;
  rippleSelector = touch.touchRippleElements;
}

/**
 * Makes a pressed element a box for the ripple wave. Framework7 draws the wave under the element's content (z-index -1):
 * the element gets its own stacking context, else a positioned element with a background (« Centrer sur ma position »
 * over the map) hid the wave behind that background. A static element is also positioned and clips the wave; a positioned
 * one clips it only when nothing of it overflows its box (a badge, a tooltip stays whole).
 * @param {Element|null} el the element of the touch that gets the wave, if any
 */
export function prepareRippleTarget(el) {
  if (!(el instanceof HTMLElement) || el.classList.contains('no-ripple')) return;
  const style = getComputedStyle(el);
  if (style.position === 'static') {
    el.style.position = 'relative';
    el.style.overflow = 'hidden';
    el.style.isolation = 'isolate';
    return;
  }
  if (style.isolation !== 'isolate' && style.zIndex === 'auto') el.style.isolation = 'isolate';
  if (style.overflow === 'visible' && !overflows(el)) el.style.overflow = 'hidden';
}

/** Whether a descendant of the element shows outside its box. @param {HTMLElement} el */
function overflows(el) {
  const box = el.getBoundingClientRect();
  for (const child of el.querySelectorAll('*')) {
    const r = child.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    if (r.left < box.left - 0.5 || r.top < box.top - 0.5 || r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5) return true;
  }
  return false;
}

/**
 * The element of a touch that gets the wave: the nearest one Framework7 ripples (it looks the same way).
 * @param {EventTarget|null} target
 */
export function rippleTargetOf(target) {
  return target instanceof Element ? target.closest(rippleSelector) : null;
}

/** Listens to the touches before Framework7 does (capture phase on the window). */
export function installRippleFix() {
  const press = (/** @type {Event} */ e) => prepareRippleTarget(rippleTargetOf(e.target));
  window.addEventListener('touchstart', press, { capture: true, passive: true });
  window.addEventListener('mousedown', press, { capture: true, passive: true });
}
