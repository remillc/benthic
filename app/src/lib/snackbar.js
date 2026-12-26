// @ts-check
// The one snackbar of the app (docs/ui-foundations.md, section 8). It is
// Framework7's toast, styled by `.toast.bc-snackbar` in theme.css: every
// message of the app goes through `showSnackbar`, nothing else calls
// `f7.toast`. Framework7 already closes the open toast when another opens, so
// there is one snackbar at a time; the closing callback of the old one runs then.
import { f7 } from 'framework7-svelte';
import { snackbarClasses, snackbarTimeout } from './snackbar-logic.js';
import { horizontalSwipe, settle } from './swipe.js';

/**
 * A swipe to the right sends the snackbar away (Christian's request of 14 November 2026): it
 * follows the finger; past a quarter of its width, or with a quick flick, it leaves to the right
 * and closes (its onClosed runs, its action does not); otherwise it goes back. The `translate`
 * property is used, so that Framework7's own `transform` (its opening and closing) is untouched.
 * @param {any} toast
 */
function swipeToDismiss(toast) {
  const el = /** @type {HTMLElement} */ (toast.el);
  let width = 0;
  horizontalSwipe(el, {
    // Not from the action button: a tap there stays a tap.
    accept: (e) => !(/** @type {HTMLElement} */ (e.target).closest('.toast-button')),
    move(dx) {
      width = el.offsetWidth || 1;
      const x = Math.max(0, dx);
      el.style.transition = 'none';
      el.style.translate = `${x}px 0`;
      el.style.opacity = String(1 - Math.min(1, x / width) * 0.6);
    },
    end(dx, velocity) {
      const x = Math.max(0, dx);
      const away = x > width / 4 || (velocity > 0.25 && x > 16);
      const target = away ? width + 32 : 0;
      const { easing, ms } = settle(x, target, x > 0 ? velocity : 0);
      el.style.transition = `translate ${ms}ms ${easing}, opacity ${ms}ms ease-out`;
      el.style.translate = `${target}px 0`;
      el.style.opacity = away ? '0' : '';
      setTimeout(() => {
        if (away) toast.close();
        else el.style.transition = '';
      }, ms);
    },
  });
}

/**
 * @typedef {object} SnackbarOptions
 * @property {string} [action] the label of the one action ("Annuler")
 * @property {() => void} [onAction] the action was pressed (the snackbar then closes)
 * @property {() => void} [onClosed] the snackbar is gone, whatever the cause
 * @property {number} [timeout] ms; raised to the floor (4 s, 6 s with an action)
 * @property {boolean} [undoable] closed at once when the undo history is cleared
 * @property {'start'|'center'|'column'|'viewer'|'pane'} [placement] 'pane': over the pane right of the list (task 679); on a tablet, at the bottom left (the first launch), centred, 560 dp wide, or
 *   across the first launch's column (the blue panel left free); 'viewer': over a photo in full screen, light and above its caption
 * @property {boolean} [long] up to three lines instead of two
 * @property {boolean} [hasFab] force whether the snackbar floats above a FAB (default: the page has one);
 *   false when the page moves its FAB up itself while the snackbar shows
 * @property {'check'|'offline'|'error'} [icon] an icon before the text (« Signalement envoyé », « Hors réseau… », task 2026-12-11-579;
 *   `error`, in red: something failed, as « La connexion avec Google n’a pas abouti »)
 */

/** The icons a snackbar may show before its text: the `d` of each path (24-unit box, drawn with a stroke). */
const SNACKBAR_ICONS = {
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  offline: ['M3 3l18 18', 'M8 8a5 5 0 0 0-1 9.9h10M18.6 14.5A4 4 0 0 0 15 9h-1'],
  error: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 7.5v5.5', 'M12 16.5v.01'],
};

/**
 * @param {string} text
 * @param {SnackbarOptions} [options]
 */
export function showSnackbar(text, { action, onAction, onClosed, timeout, undoable, placement, long, hasFab: forcedFab, icon } = {}) {
  const hasFab = forcedFab ?? (typeof document !== 'undefined' && !!document.querySelector('.view.tab-active .page-current .fab'));
  /** @type {Record<string, () => void>} */
  const on = {};
  if (action && onAction) on.closeButtonClick = onAction;
  if (onClosed) on.closed = onClosed;
  const toast = f7.toast.create({
    text,
    cssClass: snackbarClasses({ hasFab, undoable, placement, long }),
    closeButton: !!action,
    closeButtonText: action,
    closeTimeout: snackbarTimeout(timeout, !!action),
    position: 'bottom',
    on,
  });
  // Across the first launch's column: in landscape the blue panel fills the left side, the snackbar starts after it.
  if (placement === 'column') {
    // The panel on screen (the first launch keeps others, hidden, in the pages behind): the full height, at the left edge.
    const rect = [...document.querySelectorAll('.bc-welcome-release--panel, .bc-first-launch-panel')]
      .map((el) => el.getBoundingClientRect())
      .find((r) => r.width > 0 && r.left <= 0 && r.right < window.innerWidth && r.height >= window.innerHeight - 1);
    if (rect) toast.el.style.setProperty('--bc-snackbar-column-left', `${Math.round(rect.right) + 16}px`);
  }
  // Over the pane right of the list on screen: the Sites map, else what follows the list of a list-detail page.
  if (placement === 'pane') {
    const visible = (/** @type {string} */ sel) => [...document.querySelectorAll(sel)].map((el) => el.getBoundingClientRect()).find((r) => r.width > 0 && r.height > 0);
    const map = visible('.view.tab-active .bc-sites--map-pane');
    const list = map ? null : visible('.view.tab-active .page-master');
    const left = map ? map.left : list ? list.right : 0;
    const right = map ? window.innerWidth - map.right : 0;
    toast.el.style.setProperty('--bc-snackbar-pane-left', `${Math.round(left)}px`);
    toast.el.style.setProperty('--bc-snackbar-pane-right', `${Math.round(right)}px`);
  }
  // Announced by screen readers without taking the focus.
  toast.el.setAttribute('role', 'status');
  if (icon && SNACKBAR_ICONS[icon]) {
    const content = toast.el.querySelector('.toast-content');
    const span = document.createElement('span');
    span.className = `bc-snackbar--icon bc-snackbar--icon-${icon}`;
    span.setAttribute('aria-hidden', 'true');
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('viewBox', '0 0 24 24');
    for (const d of SNACKBAR_ICONS[icon]) {
      const path = document.createElementNS(svgNs, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    span.append(svg);
    content?.prepend(span);
  }
  swipeToDismiss(toast);
  toast.open();
  return toast;
}
