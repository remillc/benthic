// @ts-check
// The one Back dispatcher (spec, section 3: the system back works everywhere; docs/architecture.md, section 13).
// The Android Back key and gesture (Capacitor's `backButton`), the keyboard's Escape and the tests' « bc:back » all
// come here. Framework7 does not use the browser history and neither does the app: without this bridge, Back would
// close the application.
//
// Back closes the topmost thing that can close, one per press, in this order: a map's card or full screen, the dive profile's
// full screen, a row
// menu, a dropdown, a suggestion list, the side menu, the « + » choices, the topmost dialog, sheet, popup or popover
// (a form with unsaved changes asks first), a page shown as a bottom dialog, a tool open in the right pane of Outils (tablet), the logbook's or the equipment's selection, a search; then it goes back one page (through
// the router guard, lib/router-guard.js), then to the Logbook, then it sends the app to the background.
// Escape stops before the pages: it only closes what is open over them (and the tool pane of Outils), and only when nothing else answered the key.
// Each press is written to the navigation trace with what answered it (lib/nav-trace.js).
import { App as CapacitorApp } from '@capacitor/app';
import { f7 } from 'framework7-svelte';
import { backTarget, readPane } from './pane-history.js';
import { backThroughGuard } from './leave-guard.js';
import { welcomeBack } from './first-launch-back.js';
import { trace } from './nav-trace.js';
import { isBusy } from './router-guard.js';
import { settingsReturn } from './navigation.svelte.js';

/** @typedef {'system'|'escape'|'test'} BackSource */

export function enableBackButton() {
  // The same handler answers the page event « bc:back » (tests/e2e/navigation.mjs sends the Android Back key that way).
  window.addEventListener('bc:back', () => goBack('test'));
  CapacitorApp.addListener('backButton', () => goBack('system'));
  enableEscape();
}

/**
 * Back, from wherever it comes.
 * @param {BackSource} [source]
 * @returns {string} what answered it (for the trace and the tests)
 */
export function goBack(source = 'system') {
  let answered = 'error';
  try {
    answered = dispatch(source === 'escape');
  } finally {
    trace('sys-back', `${source} > ${answered}`);
  }
  return answered;
}

/** The app goes to the background (Android); elsewhere there is nothing to do. */
function minimize() {
  try {
    Promise.resolve(CapacitorApp.minimizeApp()).catch(() => {});
  } catch {
    // Not implemented outside Android.
  }
  return 'exit';
}

/** Sends « bc-cancel » to an element that closes itself. @param {Element} el @param {string} name */
function cancel(el, name) {
  el.dispatchEvent(new CustomEvent('bc-cancel'));
  return name;
}

/** The topmost open dialog, sheet, popup or popover (a snackbar is no modal: Back right after a save must go back). */
function topModal() {
  const modals = document.querySelectorAll('.modal-in:not(.toast)');
  return modals.length ? modals[modals.length - 1] : null;
}

/**
 * @param {boolean} layersOnly Escape: only what is open over the pages
 * @returns {string} what answered
 */
function dispatch(layersOnly) {
  // 0. The card of a selected pin on the Sites map closes (pages/Sites.svelte), then
  // a map shown full screen (components/SiteMap.svelte) goes back to its place.
  const siteCard = document.querySelector('.bc-map-site-card');
  if (siteCard && siteCard.getClientRects().length && !document.querySelector('.modal-in:not(.toast)')) return cancel(siteCard, 'map-card');
  const fullMap = document.querySelector('.bc-map-fullscreen');
  if (fullMap) return cancel(fullMap, 'map-fullscreen');
  // 0'. The list of a profile's event badge (components/DiveProfile.svelte, task 2026-12-21-639) closes first, then the dive
  // profile shown full screen (components/ProfileFullscreen.svelte) returns to the dive (task 2026-12-18-626).
  // The profile's computer list (components/ProfileComputerPicker.svelte, task 2026-12-21-641) closes the same way.
  const computerMenu = document.querySelector('.bc-profile-computer--menu');
  if (computerMenu) return cancel(computerMenu, 'profile-computers');
  const eventList = document.querySelector('.bc-dive-profile--event-list');
  if (eventList) return cancel(eventList, 'profile-events');
  const fullProfile = document.querySelector('.bc-profile-fullscreen');
  if (fullProfile) return cancel(fullProfile, 'profile-fullscreen');
  // 0a'. The image menu of « Nouvelle espèce » (components/SpeciesImageChoice.svelte, task 2026-12-24-673) closes before its dialog.
  const imageMenu = document.querySelector('.bc-species-image-choice--menu');
  if (imageMenu) return cancel(imageMenu, 'species-image-menu');
  // 0a. An open Settings row menu (components/RowMenu.svelte) closes first.
  const rowMenu = document.querySelector('.bc-row-menu');
  if (rowMenu) return cancel(rowMenu, 'row-menu');
  // 0b. An open dropdown menu (components/SelectField.svelte) closes first.
  const dropdown = document.querySelector('.bc-select-field--open');
  if (dropdown) return cancel(dropdown, 'dropdown');
  // 0c. An open suggestion list (lib/float-menu.js, in the browser's top layer) closes: its field loses the focus.
  const suggestions = document.querySelector('[data-bc-float-menu]');
  if (suggestions) {
    const field = suggestions.parentElement;
    const active = /** @type {HTMLElement|null} */ (document.activeElement);
    if (active && field?.contains(active)) active.blur();
    suggestions.dispatchEvent(new CustomEvent('bc-cancel'));
    return 'suggestions';
  }
  // 1. The side menu closes.
  if (document.querySelector('.panel.panel-in')) {
    f7.panel.close();
    return 'panel';
  }
  // 2. The choices of the "+" button close.
  const fabMenu = document.querySelector('.bc-fab-menu--open');
  if (fabMenu) return cancel(fabMenu, 'fab-menu');
  if (document.querySelector('.fab-opened')) {
    f7.fab.close();
    return 'fab';
  }
  // 3. An open sheet or dialog closes: the topmost one (a dialog or a sheet opened over a popup comes later in the page).
  const modal = topModal();
  // 3a. The gallery of a dive's photos and videos with a selection: Back clears the selection first (components/DiveGallery.svelte).
  const gallerySelection = document.querySelector('.bc-dive-gallery--selecting');
  if (gallerySelection && modal?.classList.contains('bc-dive-gallery')) return cancel(gallerySelection, 'gallery-selection');
  // First launch waits for a choice: its steps are not router pages but a stack (lib/first-launch.svelte.js), so
  // Back goes to the previous step like « Retour » (lib/first-launch-steps.js, systemBack); from the first step
  // it sends the app to the background. Escape leaves it alone.
  if (modal?.classList.contains('bc-welcome')) {
    if (layersOnly) return 'nothing';
    return welcomeBack() ? 'welcome-step' : minimize();
  }
  // 3b. The Gas page of Edit dive (in the page, or in the tablet's popup) returns to the form.
  const gasPage = document.querySelector('.bc-edit-gas--open');
  if (gasPage && (!modal || modal.classList.contains('popup'))) return cancel(gasPage, 'gas-page');
  // 3b'. The account deletion wizard goes back one step (pages/DeleteAccount.svelte).
  const wizardStep = document.querySelector('.page-current .bc-delete-wizard--body:not([data-step="1"])');
  if (wizardStep && !modal && !layersOnly) return cancel(wizardStep, 'wizard-step');
  // The download's USB chooser (task 2026-12-16-612): one step back, the models to the makers, the makers to the list.
  const usbPicker = document.querySelector('.page-current .bc-download--picker');
  if (usbPicker && !modal && !layersOnly) return cancel(usbPicker, 'download-picker');
  const gearStep = document.querySelector('.page-current .bc-piece-edit--stage[data-step="form"]');
  if (gearStep && !modal && !layersOnly) return cancel(gearStep, 'gear-type-step');
  // 3b''. The profile information edited in place stops editing, without saving (pages/ProfileInfo.svelte).
  const infoEditing = document.querySelector('.page-current .bc-profile-info--editing');
  if (infoEditing && !modal && !layersOnly) return cancel(infoEditing, 'profile-info-edit');
  // 3c. A form with unsaved changes (the full screen, or its popup on a tablet) asks
  // before it is left (lib/leave-guard.js); a sheet or dialog above it closed first.
  if ((modal ? modal.classList.contains('popup') : !layersOnly) && backThroughGuard(modal)) return 'leave-guard';
  if (modal) {
    const el = /** @type {HTMLElement} */ (modal);
    // Benthic's own dialogs (components/Md3Dialog.svelte; the free version's terms, FreeTermsDialog.svelte, where Back is
    // « Refuser ») cancel themselves.
    if (modal.classList.contains('bc-md3-dialog') || modal.classList.contains('bc-free-terms') || modal.classList.contains('bc-cylinder-sheet') || modal.classList.contains('bc-detail-sheet') || modal.classList.contains('bc-gauge-sheet')) return cancel(modal, 'bc-dialog');
    if (modal.classList.contains('actions-modal')) f7.actions.close(el);
    else if (modal.classList.contains('dialog')) f7.dialog.close(el);
    else if (modal.classList.contains('sheet-modal')) f7.sheet.close(el);
    else if (modal.classList.contains('popup')) f7.popup.close(el);
    else if (modal.classList.contains('popover')) f7.popover.close(el);
    else return 'nothing';
    return ['actions-modal', 'dialog', 'sheet-modal', 'popup', 'popover'].find((c) => modal.classList.contains(c)) ?? 'modal';
  }
  // 3d. A tool open in the right pane of Outils (tablet) closes first, back to the list alone (pages/Tools.svelte).
  // Only the view shown: on the iPad the Tools view keeps its planner open in a view that is not on screen.
  const toolPane = f7.views.current?.el?.querySelector('.page-current .bc-tools--pane') ?? null;
  if (toolPane) return cancel(toolPane, 'tools-pane');
  // 3e. A page that is a bottom dialog on a tablet or a desktop (« Noter un entretien », components/ProfileFrame.svelte) is a layer
  // too: Escape and Back close it and leave the screen it opened over.
  const pageDialog = document.querySelector('.page-current .bc-pf--box-bottom');
  if (pageDialog && f7.views.current && !isBusy(f7.views.current.router)) {
    f7.views.current.router.back();
    return 'page-dialog';
  }
  if (layersOnly) return 'nothing';
  // 4. The logbook's selection mode is left.
  const selection = document.querySelector('.bc-logbook--selection-bar');
  if (selection) return cancel(selection, 'selection');
  // 4a. The equipment's selection mode is left (components/GearSelectionBar.svelte).
  const gearSelection = document.querySelector('.bc-gear-selection-bar');
  if (gearSelection) return cancel(gearSelection, 'gear-selection');
  // 4b. The Sites search closes (pages/Sites.svelte).
  const sitesSearch = document.querySelector('.bc-sites--search.bc-sites--open');
  if (sitesSearch) return cancel(sitesSearch, 'sites-search');
  // 5. An active search of the screen shown closes. Only that screen's: the
  // Logbook's search stays active under an opened dive, and Back then
  // returns to the list with its search, like the back arrow.
  const view = f7.views.current;
  const search = view?.el?.querySelector(
    ':scope > .page-current .searchbar-enabled, :scope.view-master-detail > .page-master .searchbar-enabled',
  );
  if (search) {
    f7.searchbar.disable(/** @type {HTMLElement} */ (search));
    return 'search';
  }
  // 6. Back: one screen of the detail pane (tablet), one page of the section,
  // the Logbook, or the background (lib/pane-history.js).
  const target = backTarget({
    ...readPane(view?.el),
    historyLength: view?.router.history.length ?? 1,
    logbook: view?.el?.id === 'view-logbook' || !view,
  });
  if (target === 'pane' || target === 'page') {
    view.router.back();
    return target;
  }
  if (target === 'logbook') {
    // A press while the view still changes page is dropped, like the guard drops a page Back: hiding a view in the middle
    // of its page change leaves it with no current page (report 33).
    if (view && isBusy(view.router)) {
      trace('back-ignored', `${view.el?.id?.replace(/^view-/, '') ?? 'view'} changing`);
      return 'busy';
    }
    // Réglages opened over another section (a tablet's Account view): that section shows again, where the diver was.
    const from = settingsReturn(view);
    f7.tab.show(`#view-${from ?? 'logbook'}`);
    return 'logbook';
  }
  return minimize();
}

/**
 * Escape (a keyboard on the desktop or on a tablet) closes what is open over the pages, through the same dispatcher.
 * A component that answers the key itself comes first: the dispatcher only acts when, once the key has been handled
 * by everyone else, the same thing is still open on top.
 */
function enableEscape() {
  /** What is on top when the key goes down, before anyone answers it. */
  const top = () => document.querySelector('.bc-profile-fullscreen, .bc-row-menu, .bc-select-field--open, [data-bc-float-menu], .panel.panel-in, .bc-fab-menu--open, .fab-opened') ?? topModal() ?? document.querySelector('.page-current .bc-tools--pane') ?? document.querySelector('.page-current .bc-pf--box-bottom');
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      const before = top();
      if (!before) return;
      setTimeout(() => {
        if (e.defaultPrevented || !before.isConnected || top() !== before) return;
        goBack('escape');
      }, 0);
    },
    true,
  );
}
