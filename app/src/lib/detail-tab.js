// @ts-check
// The tabs of the dive's detail (desktop and tablets). Every dive opens on Informations, on every device (Christian,
// 9 December 2026; the desktop used to keep the last tab chosen, task 2026-11-15-191).

export const DETAIL_TABS = /** @type {const} */ (['info', 'equipment', 'gas', 'notes', 'map']);
/** @typedef {typeof DETAIL_TABS[number]} DetailTab */

/**
 * The tab an arrow key leads to (← →, wrapping round).
 * @param {DetailTab} tab @param {'ArrowLeft'|'ArrowRight'} key
 * @returns {DetailTab}
 */
export function stepTab(tab, key) {
  const at = DETAIL_TABS.indexOf(tab);
  return DETAIL_TABS[(at + (key === 'ArrowRight' ? 1 : DETAIL_TABS.length - 1)) % DETAIL_TABS.length];
}
