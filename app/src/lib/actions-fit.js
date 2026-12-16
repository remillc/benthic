// @ts-check
// Action sheets (f7.actions): every choice shows in full on one line (Christian, 10 December 2026, iPhone SE:
// « Télécharger depuis l'ordinateur de plongée » was cut). Measured as the sheet opens: when a label does not fit,
// the whole sheet's text gets 1 px smaller, down to MIN_SIZE; past that the label keeps Framework7's ellipsis.

/** The smallest text size an action sheet may take, in px. */
export const MIN_SIZE = 15;
const SIZE = '--f7-actions-button-font-size';

/**
 * Whether one of the sheet's labels is cut.
 * @param {HTMLElement} el
 */
export function cut(el) {
  return [...el.querySelectorAll('.actions-button-text, .actions-button > a')]
    .some((t) => /** @type {HTMLElement} */ (t).scrollWidth > /** @type {HTMLElement} */ (t).clientWidth + 1);
}

/**
 * Makes the sheet's text smaller until every label fits, or MIN_SIZE is reached. Starts from the theme's size each
 * time, so that a sheet opened in a wider window keeps its usual size.
 * @param {HTMLElement} el the sheet (.actions-modal)
 */
export function fitActions(el) {
  el.style.removeProperty(SIZE);
  const button = /** @type {HTMLElement|null} */ (el.querySelector('.actions-button'));
  if (!button) return;
  let size = Math.floor(parseFloat(getComputedStyle(button).fontSize));
  while (size > MIN_SIZE && cut(el)) {
    size -= 1;
    el.style.setProperty(SIZE, `${size}px`);
  }
}

/**
 * Every action sheet of the app, measured as it opens.
 * @param {any} f7 the Framework7 app
 */
export function enableActionsFit(f7) {
  f7.on('actionsOpen', (/** @type {any} */ sheet) => {
    const el = /** @type {HTMLElement|undefined} */ (sheet?.el);
    if (el) fitActions(el);
  });
}
