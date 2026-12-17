// @ts-check
// The phone's folding header (components/FoldingSearch.svelte): when it folds and how it moves.
//
// The header has two states, unfolded (the search box in the band) and folded (the magnifier or the pill on the title row).
// The scroll only chooses the state, with two thresholds around half of the fold distance T, so that a finger that stops
// at the threshold does not make it flicker:
//  - scrolling down, it folds once the scroll passes T / 2;
//  - scrolling up, it unfolds once the scroll is back under T / 2 - GAP;
//  - in between, it keeps the state it has.
// The way from one state to the other then plays on its own, as a spring: Android, the Material 3 Expressive
// `spatial-default` spring (lib/motion.js); iPhone, a critically damped spring of 0.35 s response, the curve of iOS's
// own "smooth" spring. With reduced motion the header jumps to the state.

import { SPRINGS } from './motion.js';

/** The gap between the two thresholds (px): the fold at T / 2, the unfold at T / 2 - GAP. */
export const FOLD_GAP = 20;

/** Android: Material 3 Expressive `spatial-default`. */
export const ANDROID_SPRING = SPRINGS['spatial-default'];
/** iPhone: a spring of 0.35 s response with no bounce, as iOS's "smooth" spring: stiffness (2π / response)². */
export const IOS_SPRING = { stiffness: Math.round((2 * Math.PI / 0.35) ** 2), damping: 1 };

/**
 * The two thresholds for a fold distance.
 * @param {number} travel the fold distance T (px)
 * @returns {{ fold: number, unfold: number }}
 */
export function foldThresholds(travel) {
  const fold = Math.max(1, travel) / 2;
  return { fold, unfold: Math.max(0, fold - FOLD_GAP) };
}

/**
 * The state the header must have for a scroll position, from the state it has.
 * @param {boolean} folded the current state
 * @param {number} scroll the scroll position (px)
 * @param {number} travel the fold distance T (px)
 * @returns {boolean} folded or not
 */
export function nextFolded(folded, scroll, travel) {
  const { fold, unfold } = foldThresholds(travel);
  if (scroll <= 0) return false;
  if (!folded && scroll > fold) return true;
  if (folded && scroll < unfold) return false;
  return folded;
}

/**
 * One step of a damped spring of unit mass from `p` to `target`.
 * @param {{ p: number, v: number }} state position (0 unfolded, 1 folded) and speed (per second); changed in place
 * @param {number} target 0 or 1
 * @param {number} dt seconds since the last step
 * @param {{ stiffness: number, damping: number }} spring stiffness and damping ratio
 * @returns {boolean} true once the spring has settled on the target (then `p` is the target)
 */
export function stepSpring(state, target, dt, spring) {
  const k = spring.stiffness;
  const c = 2 * spring.damping * Math.sqrt(k);
  // Small fixed steps: stable whatever the frame rate; a frame late after a pause counts as at most 1/20 s.
  let left = Math.min(Math.max(0, dt), 0.05);
  while (left > 0) {
    const h = Math.min(left, 1 / 480);
    state.v += (-k * (state.p - target) - c * state.v) * h;
    state.p += state.v * h;
    left -= h;
  }
  if (Math.abs(state.p - target) < 0.002 && Math.abs(state.v) < 0.05) {
    state.p = target;
    state.v = 0;
    return true;
  }
  return false;
}
