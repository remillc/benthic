// @ts-check
// « Votre carnet est prêt » (task 2026-11-18-270; mock-up docs/mockups-release/android-odplus-pret.dc.html): the logo
// turns into the check mark in 2 s while the header's bubbles rise. The sequence plays once, the first time the
// screen is shown; coming back to it shows the end state (check mark, no bubbles, which have left long ago).

/** The wave (the app logo's line) and the check mark: same commands, so the path can be interpolated (24 × 24 box). */
export const WAVE_PATH = 'M5 13 Q8.5 10 12 13 Q15.5 16 19 13';
export const CHECK_PATH = 'M5 12.5 Q7.25 14.75 9.5 17 Q14.25 12.25 19 7.5';

/** The morph: still until 65 % (1.3 s), then 1.3 to 1.8 s (90 %) with an ease-out spline, then still. */
export const MORPH = {
  values: `${WAVE_PATH};${WAVE_PATH};${CHECK_PATH};${CHECK_PATH}`,
  keyTimes: '0;0.65;0.9;1',
  keySplines: '0 0 1 1;0.2 0.9 0.3 1;0 0 1 1',
  dur: '2s',
};

/**
 * The header's bubbles in the mock-up's 390 × 372 box. `dy`: how far each rises (px, negative, out of the header);
 * `duration`: ms, 1.6 to 2.5 s, the lowest the longest (speed is constant); `phase`: ms of the sway already done.
 * @type {ReadonlyArray<{ cx: number, cy: number, r: number, dy: number, duration: number, phase: number }>}
 */
export const BUBBLES = [
  { cx: 40, cy: 210, r: 5, dy: -250, duration: 1980, phase: 230 },
  { cx: 78, cy: 250, r: 3, dy: -290, duration: 2268, phase: 460 },
  { cx: 330, cy: 190, r: 6, dy: -230, duration: 1785, phase: 690 },
  { cx: 352, cy: 236, r: 3.5, dy: -276, duration: 2097, phase: 220 },
  { cx: 300, cy: 120, r: 4, dy: -160, duration: 1729, phase: 450 },
  { cx: 64, cy: 140, r: 3, dy: -180, duration: 1582, phase: 680 },
  { cx: 250, cy: 260, r: 2.5, dy: -300, duration: 2205, phase: 210 },
  { cx: 120, cy: 300, r: 4, dy: -340, duration: 2492, phase: 440 },
  { cx: 346, cy: 300, r: 3, dy: -340, duration: 2261, phase: 670 },
];

/**
 * The same bubbles over a tablet's or the desktop's blue panel (task 2026-11-18-275, bureau-odplus-pret): about fifteen,
 * spread across the panel's 700 × 900 box.
 * @type {ReadonlyArray<{ cx: number, cy: number, r: number, dy: number, duration: number, phase: number }>}
 */
export const BUBBLES_PANEL = [
  { cx: 70, cy: 700, r: 6, dy: -760, duration: 2400, phase: 230 },
  { cx: 140, cy: 800, r: 4, dy: -860, duration: 2500, phase: 460 },
  { cx: 230, cy: 620, r: 5, dy: -680, duration: 2200, phase: 690 },
  { cx: 310, cy: 760, r: 3, dy: -820, duration: 2450, phase: 220 },
  { cx: 380, cy: 560, r: 6, dy: -620, duration: 2000, phase: 450 },
  { cx: 450, cy: 700, r: 4, dy: -760, duration: 2350, phase: 680 },
  { cx: 520, cy: 610, r: 3.5, dy: -670, duration: 2150, phase: 210 },
  { cx: 600, cy: 780, r: 5, dy: -840, duration: 2480, phase: 440 },
  { cx: 650, cy: 520, r: 4, dy: -580, duration: 1900, phase: 670 },
  { cx: 100, cy: 480, r: 3, dy: -540, duration: 1800, phase: 100 },
  { cx: 200, cy: 420, r: 4, dy: -480, duration: 1700, phase: 340 },
  { cx: 340, cy: 400, r: 2.5, dy: -460, duration: 1650, phase: 560 },
  { cx: 560, cy: 440, r: 3, dy: -500, duration: 1750, phase: 120 },
  { cx: 420, cy: 840, r: 3, dy: -900, duration: 2500, phase: 380 },
  { cx: 40, cy: 580, r: 3.5, dy: -640, duration: 2100, phase: 600 },
];

/**
 * The bubbles of « Merci ! », Benthic Bureau bought in the Mac App Store (task 2026-12-12-587, bureau-mas-achat-reussi):
 * the mock-up's sixteen, in its panel's 700 × 864 box, each rising out through the top.
 * @type {ReadonlyArray<{ cx: number, cy: number, r: number, dy: number, duration: number, phase: number }>}
 */
export const BUBBLES_BUREAU = [
  { cx: 361, cy: 370, r: 5, dy: -410, duration: 1757, phase: 0 },
  { cx: 79, cy: 290, r: 6, dy: -330, duration: 1708, phase: 230 },
  { cx: 126, cy: 590, r: 6, dy: -630, duration: 2457, phase: 460 },
  { cx: 89, cy: 735, r: 3.5, dy: -775, duration: 2530, phase: 690 },
  { cx: 68, cy: 304, r: 5, dy: -344, duration: 1744, phase: 220 },
  { cx: 458, cy: 287, r: 3.5, dy: -327, duration: 1827, phase: 450 },
  { cx: 122, cy: 780, r: 5, dy: -820, duration: 2632, phase: 680 },
  { cx: 90, cy: 795, r: 3, dy: -835, duration: 2782, phase: 210 },
  { cx: 258, cy: 812, r: 3, dy: -852, duration: 2937, phase: 440 },
  { cx: 620, cy: 815, r: 5, dy: -855, duration: 2712, phase: 670 },
  { cx: 80, cy: 442, r: 3, dy: -482, duration: 2048, phase: 200 },
  { cx: 600, cy: 352, r: 4, dy: -392, duration: 1978, phase: 430 },
  { cx: 459, cy: 363, r: 6, dy: -403, duration: 1770, phase: 660 },
  { cx: 150, cy: 800, r: 4, dy: -840, duration: 2807, phase: 190 },
  { cx: 603, cy: 401, r: 3, dy: -441, duration: 2088, phase: 420 },
  { cx: 625, cy: 800, r: 7, dy: -840, duration: 2695, phase: 650 },
];

/** The screens that already played their sequence in this launch (« Votre carnet est prêt », « Merci ! »). */
const played = new Set();

/** @returns {boolean} the system asks for less motion */
export function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * What to show now; call once per display of the screen. The first call starts the sequence (it plays once per launch).
 * Reduced motion: nothing moves, the check mark is shown at once and the bubbles stay in place.
 * @param {boolean} [reduce]
 * @param {'ready' | 'bureau'} [screen] `bureau`: « Merci ! » of Benthic Bureau bought in the Mac App Store, which plays its own
 *   sequence once
 * @returns {{ play: boolean, bubbles: boolean, still: boolean }} `still`: the bubbles are shown but do not move
 */
export function claimReadyMotion(reduce = prefersReducedMotion(), screen = 'ready') {
  if (reduce) return { play: false, bubbles: true, still: true };
  const first = !played.has(screen);
  played.add(screen);
  return { play: first, bubbles: first, still: false };
}

/** For tests: the screen has not been shown yet. */
export function resetReadyMotion() {
  played.clear();
}
