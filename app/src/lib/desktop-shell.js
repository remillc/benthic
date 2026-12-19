// @ts-check
// What the desktop app does in every section (task 2026-11-15-202): Ctrl+, opens Réglages,
// Ctrl++ / Ctrl+- / Ctrl+0 change « Taille du texte », and the Mac's menu bar commands « À propos
// d'Benthic », « Réglages… » and the text size. On the Mac, a change made in the separate profile window
// reaches this window through the shared storage.
import { desktopApp, desktopMac, macWindow, sideWindow } from './layout.svelte.js';
import { openSettings, openAbout, showSection } from './navigation.svelte.js';
import { onMenuCommand } from './menu-commands.js';
import { applyTextSize, stepSize } from './text-size.svelte.js';

/** @param {KeyboardEvent} e @returns {1|-1|0|null} */
export function zoomDirection(e) {
  if (e.key === '+' || e.key === '=') return 1;
  if (e.key === '-' || e.key === '_') return -1;
  if (e.key === '0') return 0;
  return null;
}

/**
 * The strip at the top of the Mac's main window that moves it, as a title bar does (theme.css, .bc-window-drag). First in the
 * page: the browser adds and takes away the areas in the order of the document, so the buttons, fields and maps that come
 * after it stay clickable.
 */
function addDragStrip() {
  const strip = document.createElement('div');
  strip.className = 'bc-window-drag';
  strip.setAttribute('aria-hidden', 'true');
  document.body.prepend(strip);
}

/** Starts the shortcuts and the menu commands; once, from App.svelte. */
export function startDesktopShell() {
  if (!desktopApp) return;
  applyTextSize();
  const bridge = /** @type {any} */ (window).benthicDesktop;
  if (macWindow) {
    addDragStrip();
    bridge.onFullScreen?.((/** @type {boolean} */ on) => document.documentElement.classList.toggle('bc-full-screen', on));
  }

  window.addEventListener('keydown', (e) => {
    if (!(desktopMac ? e.metaKey : e.ctrlKey) || e.altKey) return;
    if (e.key === ',' && !sideWindow) {
      e.preventDefault();
      openSettings();
      return;
    }
    // The Mac's menu bar owns ⌘+ and ⌘- (desktop/menu.cjs).
    if (desktopMac) return;
    const direction = zoomDirection(e);
    if (direction === null) return;
    e.preventDefault();
    stepSize(direction);
  });

  onMenuCommand((command) => {
    if (command === 'about' && !sideWindow) openAbout();
    else if (command === 'settings' && !sideWindow) openSettings();
    else if (command.startsWith('section:') && !sideWindow) showSection(/** @type {any} */ (command.slice('section:'.length)));
    else if (command === 'text:bigger') stepSize(1);
    else if (command === 'text:smaller') stepSize(-1);
    else if (command === 'text:actual') stepSize(0);
  });

  // Mac: the profile window writes to the device's store (Capacitor's Preferences are the web storage's
  // « CapacitorStorage.bc.* » keys); this window reads them again from a fresh start.
  if (desktopMac && !sideWindow) {
    /** @type {ReturnType<typeof setTimeout>|undefined} */
    let timer;
    window.addEventListener('storage', (e) => {
      if (!e.key?.startsWith('CapacitorStorage.bc.')) return;
      clearTimeout(timer);
      timer = setTimeout(() => location.reload(), 500);
    });
  }
}
