// @ts-check
// A long press on a row of a list starts a selection (task 341 for the logbook and the sites; to-do 227 for the equipment):
// the row is checked and the boxes show; while something is checked, touching a row checks or unchecks it instead of
// opening it. A Svelte action on the list's element.

const LONG_PRESS_MS = 500;
/** How far the finger may move before a press becomes a scroll, px. */
const PRESS_SLOP = 10;

/**
 * @param {HTMLElement} el the list
 * @param {{ row: string, active: () => boolean, onstart: (row: HTMLElement) => void, ontoggle: (row: HTMLElement) => void, skip?: string }} options
 *   `row`: the selector of a row (the closest one to the target is used); `active`: something is checked; `skip`: a selector of
 *   what inside a row keeps its own behaviour (a box).
 */
export function rowSelection(el, options) {
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let timer;
  let startX = 0;
  let startY = 0;
  let pressed = false;
  /** @param {Event} e */
  const rowOf = (e) => /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest(options.row));
  /** @param {Event} e */
  const skipped = (e) => !!options.skip && !!/** @type {HTMLElement} */ (e.target).closest(options.skip);
  const cancel = () => clearTimeout(timer);

  /** @param {PointerEvent} e */
  function down(e) {
    const row = rowOf(e);
    pressed = false;
    if (!row || skipped(e)) return;
    startX = e.clientX;
    startY = e.clientY;
    timer = setTimeout(() => {
      pressed = true;
      options.onstart(row);
    }, LONG_PRESS_MS);
  }
  /** @param {PointerEvent} e */
  function move(e) {
    if (Math.abs(e.clientX - startX) > PRESS_SLOP || Math.abs(e.clientY - startY) > PRESS_SLOP) cancel();
  }
  /**
   * On the window, in the capture phase: Framework7 and the rows' own handlers would open the piece.
   * @param {MouseEvent} e
   */
  function click(e) {
    if (!el.contains(/** @type {Node} */ (e.target))) return;
    const row = rowOf(e);
    if (!row || skipped(e)) return;
    if (pressed) {
      pressed = false;
    } else if (options.active()) {
      options.ontoggle(row);
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  }
  /** @param {Event} e The WebView's own long-press menu is not wanted. */
  const menu = (e) => rowOf(e) && e.preventDefault();

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  window.addEventListener('click', click, true);
  el.addEventListener('contextmenu', menu);
  return {
    /** @param {typeof options} next */
    update(next) {
      options = next;
    },
    destroy() {
      cancel();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', cancel);
      el.removeEventListener('pointercancel', cancel);
      window.removeEventListener('click', click, true);
      el.removeEventListener('contextmenu', menu);
    },
  };
}
