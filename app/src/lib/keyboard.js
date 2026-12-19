// @ts-check
// The on-screen keyboard on a phone or tablet: the page ends at its top edge, as Android's adjustResize used to do, so
// the focused field and every field below it can be brought above it, and the bottom buttons stay reachable.
//
//  - Android: edge to edge (forced from Android 15) the window is no longer resized; the native side gives the WebView
//    a bottom margin of the keyboard's height and sends that height with the insets (SafeAreaInsets.java,
//    lib/safe-area.js calls applyKeyboard).
//  - iOS: @capacitor/keyboard with `resize: 'native'` (capacitor.config.json) shrinks the WebView to the keyboard's
//    top edge; its events give the height.
//  - Desktop and browser: nothing (no on-screen keyboard to make room for).
//
// While it is open, <html> has the class bc-keyboard-open and --bc-keyboard-height (CSS pixels): theme.css hides the
// bottom navigation bar there, which the keyboard covered. Once the page has shrunk, the focused field is scrolled into
// view within its scroll area (Framework7 does it for .page-content on Android only; this covers sheets, dialogs and iOS).

/** Input types that open no text keyboard. */
const NO_KEYBOARD = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);

/** Room kept between the focused field and the keyboard, in CSS pixels. */
const MARGIN = 16;

/**
 * The keyboard's height in a native insets message (`keyboard`, CSS pixels).
 * @param {unknown} raw JSON text or an object
 * @returns {number} 0 when closed or not given
 */
export function parseKeyboard(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return 0;
    }
  }
  if (!value || typeof value !== 'object') return 0;
  const n = Number(/** @type {Record<string, unknown>} */ (value).keyboard);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Marks the document while the keyboard is open.
 * @param {number} height CSS pixels; 0 when closed
 * @param {any} [root]
 * @returns {boolean} whether it is open
 */
export function applyKeyboard(height, root = document.documentElement) {
  const open = height > 0;
  root.style.setProperty('--bc-keyboard-height', `${open ? height : 0}px`);
  if (open) root.classList.add('bc-keyboard-open');
  else root.classList.remove('bc-keyboard-open');
  return open;
}

/**
 * A field the keyboard types into.
 * @param {any} el
 * @returns {boolean}
 */
export function isTextField(el) {
  if (!el || typeof el !== 'object') return false;
  if (el.isContentEditable) return true;
  const tag = String(el.tagName || '').toLowerCase();
  if (tag === 'textarea') return !el.readOnly && !el.disabled;
  if (tag !== 'input') return false;
  return !NO_KEYBOARD.has(String(el.type || 'text').toLowerCase()) && !el.readOnly && !el.disabled;
}

/**
 * How far a scroll area moves to show a field within it.
 * @param {{ top: number, bottom: number }} field the field's box
 * @param {{ top: number, bottom: number }} area the part of the scroll area that is seen
 * @param {number} [margin]
 * @returns {number} the change of scrollTop (0: already in view)
 */
export function scrollDelta(field, area, margin = MARGIN) {
  const room = area.bottom - area.top;
  if (room <= 0) return 0;
  const below = field.bottom + margin - area.bottom;
  const above = area.top - (field.top - margin);
  // A field taller than the area shows its top.
  if (field.bottom - field.top + 2 * margin > room) return field.top - margin - area.top;
  if (below > 0) return below;
  if (above > 0) return -above;
  return 0;
}

/**
 * Scrolls the focused field into view within its nearest scroll area, above the keyboard. Only that area moves:
 * Element.scrollIntoView would also move Framework7's overflow-hidden views.
 * @param {any} [win]
 * @returns {boolean} whether it scrolled
 */
export function revealFocusedField(win = window) {
  const el = win.document.activeElement;
  if (!isTextField(el)) return false;
  let box = el.parentElement;
  while (box) {
    const style = win.getComputedStyle(box);
    if (/(auto|scroll)/.test(style.overflowY) && box.scrollHeight > box.clientHeight) break;
    box = box.parentElement;
  }
  if (!box) return false;
  const style = win.getComputedStyle(box);
  const rect = box.getBoundingClientRect();
  // Framework7's navbar lies over the top padding of .page-content.
  const top = Math.max(rect.top, 0) + (box.classList.contains('page-content') ? parseFloat(style.paddingTop) || 0 : 0);
  const bottom = Math.min(rect.bottom, win.visualViewport?.height ?? win.innerHeight);
  const delta = scrollDelta(el.getBoundingClientRect(), { top, bottom });
  if (!delta) return false;
  box.scrollTop += delta;
  return true;
}

/**
 * Installs the keyboard handling. Android's height arrives through lib/safe-area.js; on iOS it comes from
 * @capacitor/keyboard. Does nothing on the desktop and in a browser.
 * @param {string} platform Capacitor.getPlatform()
 * @param {any} [win]
 */
export function installKeyboard(platform, win = window) {
  if (platform !== 'android' && platform !== 'ios') return;
  const root = win.document.documentElement;
  const isOpen = () => root.classList.contains('bc-keyboard-open');
  // After the page has shrunk (resize) and when the focus moves to another field while the keyboard stays open.
  const reveal = () => {
    if (isOpen()) win.requestAnimationFrame(() => revealFocusedField(win));
  };
  win.addEventListener('resize', reveal);
  win.document.addEventListener('focusin', reveal);
  if (platform === 'ios') {
    import('@capacitor/keyboard').then(({ Keyboard }) => {
      Keyboard.addListener('keyboardWillShow', (info) => applyKeyboard(info.keyboardHeight, root));
      Keyboard.addListener('keyboardDidShow', reveal);
      Keyboard.addListener('keyboardWillHide', () => applyKeyboard(0, root));
    });
  }
}
