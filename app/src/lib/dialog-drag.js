// @ts-check
// Moves a dialog of the desktop by its header (« Sauvegarde et restauration », Christian, 13 December 2026). The place is the
// CSS `translate` of the dialog: Framework7 animates its `transform`, which is left alone. The header always stays within the
// window, so the dialog can be taken again.

/** Kept free at the top: the window's title bar. */
const TOP = 40;
/** How much of the header stays within the window on each side. */
const KEEP = 160;

/**
 * The move that keeps the header reachable.
 * @param {{ x: number, y: number }} wanted
 * @param {{ left: number, top: number, width: number, head: number }} rest the dialog where it opens, and its header's height
 * @param {{ width: number, height: number }} view the window
 * @returns {{ x: number, y: number }}
 */
export function keepReachable(wanted, rest, view) {
  const clamp = (/** @type {number} */ v, /** @type {number} */ min, /** @type {number} */ max) => Math.max(Math.min(min, 0), Math.min(Math.max(max, 0), v));
  return {
    x: clamp(wanted.x, KEEP - rest.width - rest.left, view.width - KEEP - rest.left),
    y: clamp(wanted.y, TOP - rest.top, view.height - rest.head - rest.top),
  };
}

/**
 * Svelte action of the header. `selector`: the dialog around it; `open`: false puts the dialog back at its place.
 * @param {HTMLElement} head @param {{ selector: string, open: boolean }} options
 */
export function dragDialog(head, options) {
  let at = { x: 0, y: 0 };
  /** @type {{ x: number, y: number, from: { x: number, y: number } }|null} */
  let drag = null;
  const dialog = () => /** @type {HTMLElement|null} */ (head.closest(options.selector));
  /** @param {{ x: number, y: number }} wanted */
  function place(wanted) {
    const el = dialog();
    if (!el) return;
    const r = el.getBoundingClientRect();
    at = keepReachable(wanted, { left: r.left - at.x, top: r.top - at.y, width: r.width, head: head.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
    el.style.translate = at.x || at.y ? `${at.x}px ${at.y}px` : '';
  }
  /** @param {PointerEvent} e */
  function down(e) {
    if (e.button !== 0 || /** @type {Element} */ (e.target).closest('button, a, input')) return;
    drag = { x: e.clientX, y: e.clientY, from: at };
    head.setPointerCapture(e.pointerId);
    e.preventDefault(); // no text selection
  }
  /** @param {PointerEvent} e */
  const move = (e) => drag && place({ x: drag.from.x + e.clientX - drag.x, y: drag.from.y + e.clientY - drag.y });
  const up = () => (drag = null);
  const resize = () => (at.x || at.y) && place(at);
  head.addEventListener('pointerdown', down);
  head.addEventListener('pointermove', move);
  head.addEventListener('pointerup', up);
  head.addEventListener('pointercancel', up);
  window.addEventListener('resize', resize);
  return {
    /** @param {{ selector: string, open: boolean }} next */
    update(next) {
      options = next;
      const el = dialog();
      if (next.open || !el) return;
      drag = null;
      at = { x: 0, y: 0 };
      el.style.translate = '';
    },
    destroy() {
      window.removeEventListener('resize', resize);
    },
  };
}
