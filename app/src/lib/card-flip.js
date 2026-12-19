// @ts-check
// A certification card turned over (Recto / Verso, on its page and full screen): a turn about the vertical axis, the
// other face shown at mid-turn. The first half accelerates to the edge; the second half lands on Material 3
// Expressive's fast spatial spring on Android (a slight overshoot) and on an iOS ease on iOS, about 450 ms in all.
// With « Supprimer les animations » / Reduce Motion (prefers-reduced-motion), a short cross-fade instead.

import { motionSpring } from './motion.js';
import { reducedMotion } from './reduced-motion.js';
import { ios } from './layout.svelte.js';

/** The transform of a card turned by `deg` degrees about the vertical axis. @param {number} deg */
export const cardTurn = (deg) => `perspective(1200px) rotateY(${deg}deg)`;

/** The duration of the first half, from a flat card to its edge (ms). */
const HALF = 130;

/** The landing of the second half. @returns {{ easing: string, duration: number }} */
function landing() {
  if (ios) return { easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', duration: 280 };
  const { css, ms } = motionSpring('spatial-fast');
  return { easing: css, duration: ms };
}

/**
 * Turns `el` over: `dir` 1 turns it towards the right, -1 towards the left. `swap` shows the other face; it is called
 * when the card is on its edge and awaited. `from`: the angle the card already has (a swipe that followed the finger).
 * @param {HTMLElement|null|undefined} el
 * @param {1|-1} dir
 * @param {() => unknown} swap
 * @param {number} [from]
 */
export async function flipCard(el, dir, swap, from = 0) {
  if (!el || typeof el.animate !== 'function') {
    await swap();
    return;
  }
  if (reducedMotion()) {
    const out = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, easing: 'linear', fill: 'forwards' });
    await out.finished.catch(() => {});
    await swap();
    const back = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' });
    out.cancel();
    await back.finished.catch(() => {});
    return;
  }
  const edge = 90 * dir;
  const left = Math.max(0, Math.min(1, 1 - Math.abs(from) / 90));
  const out = el.animate([{ transform: cardTurn(from) }, { transform: cardTurn(edge) }], {
    duration: Math.max(40, HALF * left),
    easing: 'cubic-bezier(0.4, 0, 1, 1)',
    fill: 'forwards',
  });
  await out.finished.catch(() => {});
  await swap();
  const back = el.animate([{ transform: cardTurn(-edge) }, { transform: cardTurn(0) }], landing());
  out.cancel();
  await back.finished.catch(() => {});
}
