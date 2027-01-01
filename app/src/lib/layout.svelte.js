// @ts-check
import { keyboardUp, layoutSize } from './keyboard.js';
// Width decides the layout, not the type of device (spec, section 3): below
// 768 px (Android: 600 dp), phone layout. A foldable therefore changes layout without restarting.

/** Debug override of the platform look: `?theme=ios` or `?theme=md`. */
const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('theme') : null;

/** The iOS look is used on iPhone and iPad, the Material look elsewhere. */
export const ios =
  forced === 'ios' ||
  (forced !== 'md' &&
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)));

/**
 * The desktop app (Electron, task 2026-11-15-169): its preload script gives the interface
 * `window.benthicDesktop`. Material 3 Expressive on every system (docs/system-design.md, section 7).
 */
export const desktopApp = typeof window !== 'undefined' && !!(/** @type {any} */ (window).benthicDesktop);

/** The Mac's desktop app: its menu bar, ⌘ in shortcuts. */
export const desktopMac = desktopApp && /** @type {any} */ (window).benthicDesktop.platform === 'darwin';

/**
 * The Mac's separate « Mon profil de plongeur » window (task 2026-11-18-277, desktop/main.cjs): the same app, loaded at
 * `?profile-window=1`, which shows the profile only and does not load the logbook (the main window owns it).
 */
export const profileWindow = desktopApp && new URLSearchParams(location.search).has('profile-window');

/** A window that shows one screen of the app and leaves the logbook to the main window. */
export const sideWindow = profileWindow;

/**
 * The Mac's main window (task 2026-12-14-594): no title bar, its three buttons lie over the app (desktop/windows.cjs). The
 * side windows keep the system's title bar. The class brings the room the buttons need and the strip that moves the window
 * (theme.css).
 */
export const macWindow = desktopMac && !sideWindow;
if (macWindow) document.documentElement.classList.add('bc-mac-window');

/** From this width the desktop app shows the logbook as a table beside the detail; below, the tablet layout. */
export const desktopBreakpoint = 1200;

/** Width of the tablet navigation, in px: the iPad sidebar, the Android rail (spec, section 3). */
export const navWidth = ios ? 220 : 96;

// Read by the rail and by the views (App.svelte).
if (typeof document !== 'undefined') document.documentElement.style.setProperty('--bc-nav-width', `${navWidth}px`);

// The desktop app's own rules in CSS (the first-launch panel stays a row in any window shape, task 2026-11-16-242).
if (desktopApp) document.documentElement.classList.add('bc-desktop-app');

/**
 * From this width the desktop app's « Voyages » shows its list and a trip side by side (task 2026-12-13-592): the rail, the
 * profile's pane (330 px), the list (400 px) and at least 640 px for the trip.
 */
export const tripPanesBreakpoint = navWidth + 330 + 400 + 640;

/** Width of the list pane of a list and detail pair (spec, section 3). */
export const listWidth = 340;

/**
 * An Android tablet: a device whose smaller screen side is at least 600 dp. Read from the screen, not the window, so
 * that turning the device or splitting its screen never changes its class (a tablet in split screen stays a tablet; a
 * phone held sideways stays a phone).
 */
const tabletScreen = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) >= 600;

/**
 * Android tablets follow Material 3's window classes (task 2026-12-01-472): the phone layout below 600 dp of window
 * width (split screen); from 600 dp the rail and one pane at a time (the list, or the open dive in full width with a
 * back arrow); the list and the dive side by side only from 840 dp wide on a window at least 680 dp tall (a large
 * tablet in landscape: a small tablet held sideways, about 960 x 600, keeps one pane, as its mock-ups show). Android
 * phones (held sideways too), iPad, iPhone and the desktop app keep the 768 px rule below.
 */
export const androidPanes = !ios && !desktopApp && tabletScreen;

/**
 * A tablet (Android or iPad), read from the screen like `tabletScreen`: `html.bc-tablet-screen`. The Carnet's wider list in
 * landscape (Christian, 15 December 2026, App.svelte) is for tablets only: a phone held sideways, which has the rail or the
 * sidebar too, and the desktop app keep their list width.
 */
export const tabletDevice = !desktopApp && tabletScreen;

/**
 * A phone (Android or iPhone), read from the screen too: it stays one when held sideways, where its window is wide enough for
 * the tablet layout. Turning it to landscape opens a dive's profile full screen (task 2026-12-18-626).
 */
export const phoneDevice = !desktopApp && typeof screen !== 'undefined' && !tabletScreen;
if (tabletDevice && typeof document !== 'undefined') document.documentElement.classList.add('bc-tablet-screen');

/** Width under which the phone layout shows: 600 dp on Android (Material 3 compact), 768 px elsewhere. */
export const phoneBreakpoint = androidPanes ? 600 : 768;

/**
 * Both panes of a list and detail pair show from 768 px, as soon as the
 * tablet layout starts (Christian's choice, 7 November 2026): iPad in
 * portrait included, the detail then narrower beside the navigation and the
 * list. Below, the phone layout: the detail replaces the list. Android: from 840 dp (see `androidPanes`).
 */
export const splitBreakpoint = androidPanes ? 840 : 768;

/** Android: the height under which a window wide enough for two panes still shows one (see `androidPanes`). */
export const splitMinHeight = 680;

/**
 * The navigation rail (Android) and the sidebar (iPad) show with the tablet layout, from 768 dp (Android: 600 dp),
 * in portrait too (task 2026-11-14-126, replacing the « no rail in portrait » rule of 10
 * November 2026).
 */
export const railBreakpoint = phoneBreakpoint;

/**
 * Framework7's `masterDetailBreakpoint` for the views with a list and a detail: it only reads the width, so on Android
 * a window too short for two panes gets a width no window reaches (App.svelte sets it again when `layout.split` changes).
 * @param {boolean} split `layout.split`
 * @returns {number}
 */
export const masterDetailWidth = (split) => (androidPanes && !split ? 100000 : splitBreakpoint);

/** The width query of the old phone layout (768 px on every platform), which the first launch's CSS still uses (lib/first-launch-phone.js). */
const NARROW_QUERY = '(max-width: 767.98px)';

const query = typeof matchMedia === 'function' ? matchMedia(`(max-width: ${phoneBreakpoint - 0.02}px)`) : null;
const narrowQuery = typeof matchMedia === 'function' ? matchMedia(NARROW_QUERY) : null;
const railQuery = typeof matchMedia === 'function' ? matchMedia(`(min-width: ${railBreakpoint}px)`) : null;
const splitQuery = typeof matchMedia === 'function' ? matchMedia(`(min-width: ${splitBreakpoint}px)`) : null;
const portraitQuery = typeof matchMedia === 'function' ? matchMedia('(orientation: portrait)') : null;
const desktopQuery = desktopApp && typeof matchMedia === 'function' ? matchMedia(`(min-width: ${desktopBreakpoint}px)`) : null;
const tripPanesQuery = desktopApp && typeof matchMedia === 'function' ? matchMedia(`(min-width: ${tripPanesBreakpoint}px)`) : null;

/**
 * iPad (to-do #431, Christian, 1 January 2027): from this width the sidebar stays open beside the views, as the rail of the
 * Android tablets in landscape; below it, it is folded behind its button (task 2026-12-01-470). 1180 pt: an 11-inch iPad in
 * landscape and wider; the iPad mini in landscape (1133) and every iPad in portrait keep the folded sidebar.
 */
export const sidebarDockBreakpoint = 1180;
const dockQuery = ios && !desktopApp && typeof matchMedia === 'function' ? matchMedia(`(min-width: ${sidebarDockBreakpoint}px)`) : null;

export const layout = $state({
  phone: query ? query.matches : true,
  /**
   * Below 768 px on every platform: the phone look of the first launch, whose CSS uses that width (PHONE_QUERY of
   * lib/first-launch-phone.js). Equal to `phone` except on an Android window from 600 to 767 dp.
   */
  narrow: narrowQuery ? narrowQuery.matches : true,
  /** Rail (Android) or sidebar (iPad) on screen; otherwise the ☰ button and the side menu. */
  rail: railQuery ? railQuery.matches : false,
  /** Tablet layout with room for the list and the detail side by side (Android: and the height of `splitMinHeight`). */
  split: splitQuery ? splitQuery.matches && (!androidPanes || window.innerHeight >= splitMinHeight) : false,
  /**
   * The window is taller than wide (the tablet's list opens its trips in portrait, folds them in landscape). Read with
   * the height before the keyboard opened (`readShape`), as `split`: html.bc-portrait for the CSS.
   */
  portrait: portraitQuery ? portraitQuery.matches : true,
  /** Desktop app, wide enough for the logbook's table and the detail pane. */
  desktop: desktopQuery ? desktopQuery.matches : false,
  /** Desktop app, wide enough for the trips' list beside the trip. */
  tripPanes: tripPanesQuery ? tripPanesQuery.matches : false,
  /** iOS, at least `sidebarDockBreakpoint` wide (see `sidebarDocked`). */
  dockWide: dockQuery ? dockQuery.matches : false,
});
dockQuery?.addEventListener('change', (e) => {
  layout.dockWide = e.matches;
});

query?.addEventListener('change', (e) => {
  layout.phone = e.matches;
});
narrowQuery?.addEventListener('change', (e) => {
  layout.narrow = e.matches;
});

/**
 * What the first-launch and account texts call the device: « ce téléphone », « cette tablette » or, in the desktop
 * app, « cet ordinateur » (lib/first-launch.js, `deviceKey`).
 * @returns {'phone'|'tablet'|'desktop'}
 */
export const deviceKind = () => (desktopApp ? 'desktop' : layout.phone ? 'phone' : 'tablet');

/**
 * Phones: the four sections are reached from the bottom navigation (Android: the Material bar,
 * task 2026-11-14-120; iPhone: the tab bar, task 2026-11-14-127), and the top bars of the
 * sections have no ☰. Tablets keep their sidebar (iPad) or rail (Android).
 * @returns {boolean}
 */
export const bottomNav = () => layout.phone;

/**
 * iPad (task 2026-12-01-470): the iOS look with the tablet layout. Its sidebar is folded behind a button, its list panes open
 * with the blue header and its dive page is in reading style (html.bc-ipad, set by App.svelte). iPhone, the Android tablets
 * and the desktop app are not concerned.
 * @returns {boolean}
 */
export const ipad = () => ios && !desktopApp && !layout.phone;

/**
 * iPad at least `sidebarDockBreakpoint` wide: the sidebar stays open beside the views, with no sidebar button (to-do #431;
 * html.bc-sidebar-docked, set by App.svelte).
 * @returns {boolean}
 */
export const sidebarDocked = () => ipad() && layout.dockWide;

/**
 * An Android tablet in landscape with the tablet layout (task 2026-12-19-629): the site maps are 320 dp high there, and
 * « Nouveau site » opened from a dive drops its cards. Phones, iPad and the desktop app are not concerned.
 * @returns {boolean}
 */
export const androidTabletLandscape = () => androidPanes && !layout.phone && !layout.portrait;

/**
 * iPhone (the Benthic — Téléphone mock-ups of 6 December 2026, ios-carnet and the other section boards): the sections open with
 * the blue header band of the Android phone, its title row, summary, folding search and month header (Logbook, Sites,
 * Statistiques, Outils); only the buttons, the lists and the tab bar keep the iOS look.
 * @returns {boolean}
 */
export const iphone = () => ios && !desktopApp && layout.phone;
railQuery?.addEventListener('change', (e) => {
  layout.rail = e.matches;
});
/**
 * The two panes and the orientation follow the window's size, but not the on-screen keyboard (bug of 20 December 2026: on an
 * Android tablet in landscape, a field of the dive page opened the keyboard, the window fell under the 680 dp of
 * `splitMinHeight` and the list of dives went away). While the keyboard is up, a height that drops at the same width
 * keeps the size before it (lib/keyboard.js, `layoutSize`); the desktop app has no on-screen keyboard.
 */
let shape = typeof window !== 'undefined' ? { width: window.innerWidth, height: window.innerHeight } : { width: 0, height: 0 };
const readShape = () => {
  shape = layoutSize(shape, { width: window.innerWidth, height: window.innerHeight }, !desktopApp && keyboardUp(document));
  layout.split = !!splitQuery?.matches && (!androidPanes || shape.height >= splitMinHeight);
  // (orientation: portrait) is a height at least equal to the width.
  layout.portrait = shape.height >= shape.width;
  document.documentElement.classList.toggle('bc-portrait', layout.portrait);
};
if (splitQuery && typeof window !== 'undefined') {
  splitQuery.addEventListener('change', readShape);
  portraitQuery?.addEventListener('change', readShape);
  window.addEventListener('resize', readShape);
  // The keyboard closed while the window kept its size (focus moved off a field): the held size is read again.
  document.addEventListener('focusout', () => setTimeout(readShape, 0));
}
if (typeof document !== 'undefined') document.documentElement.classList.toggle('bc-portrait', layout.portrait);
desktopQuery?.addEventListener('change', (e) => {
  layout.desktop = e.matches;
});
tripPanesQuery?.addEventListener('change', (e) => {
  layout.tripPanes = e.matches;
});
