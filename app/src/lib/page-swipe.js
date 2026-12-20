// @ts-check
// A swipe left or right between neighbour pages of one list, on a phone (the certifications of « Brevets et documents »,
// Christian's request of 20 December 2026): the dive page's side-by-side swipe (DiveDetail.svelte, `sideBySide`) for a
// page whose neighbours are reached by their address.
//
// As soon as the finger moves sideways, the neighbour's page opens without animation beside this one and both follow
// the finger (--bc-push-dx of theme.css, `bc-pushing`). Lifted past a fifth of the width or flicked, the neighbour stays
// and this page leaves the history, so Back still goes to the list; else Back to this page, without animation. Without
// a neighbour on that side (the first or last of the list) the page only gives a little. The router is held from the
// first move to the end (lib/router-guard.js); when the system takes the touch (its own Back gesture from the edge),
// everything is put back at once (`cancel`, docs/architecture.md, section 13).
//
// The page carries `no-swipeback`: a swipe to the right goes to the previous page of the list, not Back.
import { horizontalSwipe, settle, swipeGoesThrough } from './swipe.js';
import { dropPreviousPage, heldBack, heldNavigate, lockRouter } from './router-guard.js';
import { trace } from './nav-trace.js';

/**
 * @param {HTMLElement} pageEl the page (`.page`), its `.page-content` is where the touches are read
 * @param {any} router the page's guarded router
 * @param {{
 *   neighbour: (dx: number) => string|undefined,
 *   accept?: (e: TouchEvent) => boolean,
 *   why?: string,
 * }} options `neighbour`: the address of the page on the side of a swipe of `dx` (negative: the next one), or
 *   undefined. `accept`: whether a touch may start a swipe (e.g. not while the page shows something over it).
 */
export function swipeBetweenPages(pageEl, router, { neighbour, accept = () => true, why = 'page-swipe' }) {
  const content = /** @type {HTMLElement|null} */ (pageEl.querySelector(':scope > .page-content'));
  if (!content) return;
  /** @type {null|{ view: HTMLElement, dir: -1|1, width: number }} */
  let push = null;
  let busy = false;
  /** The page only gives a little (no neighbour on that side): a third of the finger's move. */
  let resisting = false;
  let unlock = () => {};
  const clamp = (/** @type {number} */ dx) => (push ? (push.dir < 0 ? Math.min(dx, 0) : Math.max(dx, 0)) : dx);

  /**
   * The end of the swipe: the history takes its final shape and the view is given back to the router.
   * @param {HTMLElement} view
   * @param {boolean} through the neighbour stays
   */
  function settled(view, through) {
    try {
      // The history is rewritten only when it still is what the swipe made: the neighbour on top, this page just
      // under it, and this page still in the document.
      const intact = pageEl.isConnected && router.history.length >= 2;
      if (through && intact) dropPreviousPage(router, pageEl);
      else if (!through && intact) heldBack(router, { animate: false });
    } finally {
      view.classList.remove('bc-pushing', 'bc-pushing-back', 'bc-push-settle');
      for (const p of ['--bc-push-dx', '--bc-push-ease', '--bc-push-ms']) view.style.removeProperty(p);
      pageEl.classList.remove('bc-push-from');
      unlock();
      trace('swipe-end', `${why} ${through ? 'through' : 'reset'}`);
    }
    push = null;
    busy = false;
  }

  /** @param {number} shown px */
  function resist(shown) {
    if (!content) return;
    content.style.transform = shown ? `translateX(${shown}px)` : '';
    content.style.opacity = shown ? String(1 - Math.min(Math.abs(shown) / content.clientWidth, 1) / 2) : '';
  }

  horizontalSwipe(content, {
    accept: (e) => !busy && !push && accept(e),
    move(dx) {
      if (busy) return;
      if (!push && !resisting) {
        const url = neighbour(dx);
        const view = /** @type {HTMLElement|null} */ (pageEl.parentElement);
        if (url === undefined || !view) {
          resisting = true;
        } else {
          push = { view, dir: dx < 0 ? -1 : 1, width: view.clientWidth };
          // Until this swipe has settled, a Back or a link waits (or is ignored): the history is rewritten at the end.
          unlock = lockRouter(router, why);
          trace('swipe', why);
          pageEl.classList.add('bc-push-from');
          view.style.setProperty('--bc-push-dx', '0px');
          view.classList.add('bc-pushing');
          if (push.dir > 0) view.classList.add('bc-pushing-back');
          heldNavigate(router, url, { animate: false });
        }
      }
      if (push) {
        push.view.style.setProperty('--bc-push-dx', `${clamp(dx)}px`);
        return;
      }
      content.style.transition = '';
      resist(dx / 3);
    },
    /** The system took the touch: back to this page at once, no animation. */
    cancel() {
      if (resisting) {
        resisting = false;
        content.style.transition = '';
        resist(0);
      }
      if (push && !busy) settled(push.view, false);
    },
    end(dx, velocity) {
      if (resisting) {
        resisting = false;
        const { easing, ms } = settle(dx / 3, 0, velocity / 3);
        content.style.transition = `transform ${ms}ms ${easing}, opacity ${ms}ms ease-out`;
        resist(0);
        return;
      }
      if (!push) return;
      const { view, dir, width } = push;
      const x = clamp(dx);
      const through = x !== 0 && swipeGoesThrough(x, velocity, width);
      const target = through ? dir * width : 0;
      const { easing, ms } = settle(x, target, x !== 0 ? velocity : 0);
      busy = true;
      view.style.setProperty('--bc-push-ease', easing);
      view.style.setProperty('--bc-push-ms', `${ms}ms`);
      view.classList.add('bc-push-settle');
      view.style.setProperty('--bc-push-dx', `${target}px`);
      setTimeout(() => settled(view, through), ms);
    },
  });
}
