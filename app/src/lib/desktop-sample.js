// @ts-check
// The sample logbook of the desktop app (task 2026-12-03-483; mock-ups docs/mockups/bureau-carnet-exemple.dc.html and
// bureau-carnet-exemple-macos.dc.html). « Essayer avec un carnet d'exemple » opens it without an account: the window with no
// logbook loads itself again with `sample` in its address, and the core reads the bundled sample in a folder that is new at each
// opening (plugins/benthic-core/desktop.js, the same test). Nothing of it is kept: the main process empties that folder when the
// app starts. It never mixes with the diver's own logbook: it has no account, and leaving it loads the window without a logbook.

/** The window's logbook while the sample is open (the same as plugins/benthic-core/desktop.js SAMPLE_LOGBOOK). */
export const SAMPLE_LOGBOOK = Object.freeze({ id: 'sample', kind: 'sample', name: '', location: '' });

/** The address parameter that asks for the sample, and the one that opens the sign-in step when the sample is left for it. */
const SAMPLE = 'sample';
const SIGN_IN = 'signIn';

const g = /** @type {any} */ (globalThis);
const params = () => new URLSearchParams(g.location?.search ?? '');

/** This window shows the sample logbook (a desktop window opened with `sample`, whether or not it has a logbook of its own). */
// A window that has a logbook (read only, with no plan) opens the sample too: the sample replaces it until « Quitter l’exemple ».
export const desktopSample = !!g.benthicDesktop && params().has(SAMPLE);

/** The window was loaded again from the sample's « Se connecter »: the sign-in step opens at once. */
export const signInAsked = g.benthicDesktop?.logbook === null && !desktopSample && params().has(SIGN_IN);

/**
 * The window's address with the sample on or off (the other parameters kept: the theme of the tests, for one).
 * @param {string} search the current `location.search`
 * @param {{ sample: boolean, signIn?: boolean }} next
 * @returns {string} the new search part, with its « ? » when not empty
 */
export function sampleSearch(search, { sample, signIn = false }) {
  const p = new URLSearchParams(search);
  p.delete(SAMPLE);
  p.delete(SIGN_IN);
  if (sample) p.set(SAMPLE, '1');
  if (signIn) p.set(SIGN_IN, '1');
  const text = p.toString();
  return text ? `?${text}` : '';
}

/** « Essayer avec un carnet d'exemple »: the window loads itself again on the sample. */
export function openSample() {
  g.location.search = sampleSearch(g.location.search, { sample: true });
}

/**
 * Leaves the sample: the window loads itself again with no logbook; `signIn` opens the sign-in step (the banner's « Se connecter »).
 * @param {{ signIn?: boolean }} [options]
 */
export function leaveSample({ signIn = false } = {}) {
  g.location.search = sampleSearch(g.location.search, { sample: false, signIn });
}
