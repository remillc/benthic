// @ts-check
// The pure rules of the snackbar (docs/ui-foundations.md, section 8): how long
// it stays and which classes it carries. No Framework7 here, so that the rules
// run under node:test; `snackbar.js` applies them.

/** A snackbar without an action stays at least 4 s. */
export const SNACKBAR_MIN_MS = 4000;
/** With an action ("Annuler"), at least 6 s. */
export const SNACKBAR_MIN_WITH_ACTION_MS = 6000;

/**
 * How long the snackbar stays. A caller may ask for longer (8 s for the
 * conflict choice, 10 s after deleting a dive), never for less than the floor.
 * @param {number|undefined} requested ms asked by the caller
 * @param {boolean} hasAction
 * @returns {number} ms
 */
export function snackbarTimeout(requested, hasAction) {
  const floor = hasAction ? SNACKBAR_MIN_WITH_ACTION_MS : SNACKBAR_MIN_MS;
  const asked = typeof requested === 'number' && Number.isFinite(requested) ? requested : 0;
  return Math.max(floor, asked);
}

/**
 * The CSS classes of the snackbar's element.
 * @param {{ hasFab?: boolean, undoable?: boolean, placement?: 'center'|'column'|'viewer'|'pane', long?: boolean }} [options]
 *   hasFab: the screen has a FAB, the snackbar floats above it;
 *   undoable: the undo history can clear it (see undo.js)
 *   placement 'center': on a tablet and the desktop, centred at the bottom, 560 dp wide (the « modifié sur deux appareils » notice, task 338)
 *   placement 'column': on a tablet, across the first launch's column, right of its blue panel (inbox task 2026-12-15-603)
 *   placement 'pane': on a tablet, centred over the pane right of the list, 560 dp wide, 32 dp from the bottom (the map of Sites,
 *   android-tablette-autorisation-localisation-refusee-paysage, task 2026-12-26-679)
 *   placement 'viewer': over a photo in full screen, light on the black ground and above its caption (inbox task 2026-12-23-659)
 *   long: up to three lines instead of two (the same notice, which names the item)
 * @returns {string}
 */
export function snackbarClasses({ hasFab = false, undoable = false, placement, long = false } = {}) {
  return ['bc-snackbar', hasFab ? 'bc-snackbar-above-fab' : '', undoable ? 'bc-undo-toast' : '', placement === 'center' ? 'bc-snackbar-center' : '', placement === 'column' ? 'bc-snackbar-column' : '', placement === 'viewer' ? 'bc-snackbar-viewer' : '', placement === 'pane' ? 'bc-snackbar-pane' : '', long ? 'bc-snackbar-long' : ''].filter(Boolean).join(' ');
}
