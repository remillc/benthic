// @ts-check
// High contrast (task 2026-11-14-149): when the system asks for more contrast, the
// class bc-high-contrast on the root element switches the --bc-* variables to their
// high-contrast values (theme.css). The system says so through the media query
// prefers-contrast: more (iOS « Augmenter le contraste », and Android's WebView if it
// reports it) or, on Android 14 and later, through its contrast level, read by the
// plugin: above 0.5 is « more ». No setting in the app; it follows the system while
// the app is open (the media query live, the level when the app comes back). The desktop has a setting,
// « Contraste élevé » (Réglages › Affichage): « Système » follows the system, « Activé » and « Désactivé » force it.
import { settings } from './settings.svelte.js';

/** The choices of « Contraste élevé », in the order of its segmented button (« Système » first). */
export const CONTRAST_CHOICES = /** @type {const} */ (['system', 'off', 'on']);

/** Above this system contrast level (0 to 1), the app turns to high contrast. */
export const HIGH_CONTRAST_LEVEL = 0.5;

/**
 * Whether the app is in high contrast.
 * @param {boolean} mediaMore prefers-contrast: more
 * @param {number} level the system contrast level, 0 when unknown
 * @param {'system'|'off'|'on'} [choice] the desktop setting "Contraste élevé": "system" follows the first two
 */
export function isHighContrast(mediaMore, level, choice = 'system') {
  if (choice === 'on') return true;
  if (choice === 'off') return false;
  return mediaMore || level > HIGH_CONTRAST_LEVEL;
}

/** Applies the class again after « Contraste élevé » changes (set by followContrast). */
let applyNow = () => {};
export function refreshContrast() {
  applyNow();
}

/**
 * Keeps the class on the root element in step with the system.
 * @param {{ readLevel: () => Promise<number>, onResume: (listener: () => void) => void }} system
 */
export function followContrast({ readLevel, onResume }) {
  const root = document.documentElement;
  const media = window.matchMedia?.('(prefers-contrast: more)');
  let level = 0;
  const apply = () => root.classList.toggle('bc-high-contrast', isHighContrast(!!media?.matches, level, settings.contrast));
  applyNow = apply;
  const read = () =>
    readLevel().then(
      (value) => {
        level = Number(value) || 0;
        apply();
      },
      () => apply(),
    );
  media?.addEventListener?.('change', apply);
  onResume(read);
  apply();
  read();
}
