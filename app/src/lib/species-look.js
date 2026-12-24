// @ts-check
// How the screens of « Faune et flore » show (the *-faune-* boards of each device): a dialog on an Android tablet and the desktop
// (android-tablette-faune-*, bureau-faune-*), a full page on an Android phone (faune-*-android), an iOS sheet on an iPhone
// (ios-faune-*: the page sheet, from under the status bar to the bottom) and an iOS form sheet on an iPad (tablette-faune-*: 540 px,
// centred). Read from the width, as every layout of the app: resizing a window only redraws the same screen in its other look.
import { ios, desktopApp, layout } from './layout.svelte.js';

/** @typedef {'dialog'|'page'|'ios-phone'|'ios-pad'} SpeciesLook */

/** @returns {SpeciesLook} */
export function speciesLook() {
  if (desktopApp) return 'dialog';
  if (ios) return layout.phone ? 'ios-phone' : 'ios-pad';
  return layout.phone ? 'page' : 'dialog';
}

/** @param {SpeciesLook} look */
export const isIosLook = (look) => look === 'ios-phone' || look === 'ios-pad';
