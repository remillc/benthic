// @ts-check
// iPhone and iPad (task 2026-12-05-516): the status bar's icons stay readable over what lies under them. The four sections
// open with the blue band, which runs under the status bar: the icons are white there, and the system's own choice
// (dark on paper, white in dark mode) everywhere else. Read from the screen, not from the route: the logbook's selection
// bar, a sheet or a page change cover the band without changing the section, and on the iPad the band is only in the
// middle column, between the clock (over the sidebar) and the battery (over the detail).

/** What counts as the band: its top bar, its scrolling backdrop and the band itself. */
const BAND = '.bc-band-bar, .bc-band-backdrop--layer, .bc-section-band--band';

/** Where the icons are: 24 px in from each side, 3 px down. */
const SAMPLES = [24, -24];
const SAMPLE_Y = 3;

/**
 * Whether the screen under (x, y) is the band or another dark surface.
 * @param {Document} doc @param {number} x @param {number} y
 * @returns {boolean}
 */
export function darkUnder(doc, x, y) {
  for (const el of doc.elementsFromPoint(x, y)) {
    if (el.matches(BAND)) return true;
    const colour = parseColour(getComputedStyle(el).backgroundColor);
    if (colour && colour[3] >= 0.5) return luminance(colour) < 0.4;
  }
  return false;
}

/**
 * « rgb(…) » or « rgba(…) » as [r, g, b, a] (0-255, a 0-1); null when it cannot be read.
 * @param {string} text
 * @returns {number[]|null}
 */
export function parseColour(text) {
  const m = /^rgba?\(([^)]+)\)$/.exec(text.trim());
  if (!m) return null;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
}

/** Relative luminance (WCAG), 0 black to 1 white. @param {number[]} rgb */
export function luminance([r, g, b]) {
  const lin = (/** @type {number} */ c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Follows the screen and tells the system when the icons must change. Checked after each page change, sheet or popup,
 * and shortly after each touch (the selection bar, a tab); `setLight` is called only when the answer changes.
 * @param {{ win?: Window, setLight: (light: boolean) => unknown, on?: (event: string, listener: () => void) => void }} options
 * @returns {() => void} stops following
 */
export function followStatusBar({ win = window, setLight, on }) {
  const doc = win.document;
  /** @type {boolean|null} */
  let last = null;
  let timer = 0;
  const check = () => {
    timer = 0;
    const width = win.innerWidth;
    const light = SAMPLES.every((x) => darkUnder(doc, x < 0 ? width + x : x, SAMPLE_Y));
    if (light === last) return;
    last = light;
    setLight(light);
  };
  /** After the transitions of a page or a sheet (about 400 ms in Framework7's iOS theme). */
  const later = () => {
    if (timer) win.clearTimeout(timer);
    timer = win.setTimeout(check, 450);
  };
  for (const event of ['pageAfterIn', 'tabShow', 'popupOpened', 'popupClosed', 'sheetOpened', 'sheetClosed', 'panelOpened', 'panelClosed']) on?.(event, later);
  win.addEventListener('pointerup', later, { passive: true });
  win.addEventListener('resize', later);
  const scheme = win.matchMedia?.('(prefers-color-scheme: dark)');
  scheme?.addEventListener?.('change', later);
  later();
  return () => {
    if (timer) win.clearTimeout(timer);
    win.removeEventListener('pointerup', later);
    win.removeEventListener('resize', later);
    scheme?.removeEventListener?.('change', later);
  };
}
