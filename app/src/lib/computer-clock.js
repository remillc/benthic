// @ts-check
// The dive computer's clock after a download (task 2026-12-01-473). With « Mettre l’ordinateur à l’heure » on, the
// download asks the core to set the computer's clock to the device's (Subsurface's own step, `syncTime`); the result's
// `clock` says what the computer answered, and the « Téléchargement terminé » screen shows one card above the dives:
//  - set: « Horloge du Petrel 3 mise à l’heure », with how far it was when the computer gave its time; none under a minute;
//  - unsupported: said once per computer (model and serial number), then never again: remembered on this device,
//    like the other remembered computers (device-store.js, `bc.clockUnsupported`, a JSON list of keys);
//  - failed: the dives are kept all the same; the card says the clock was not set.
// Setting off: nothing is sent, nothing is written to the computer, no card.
import { deviceStore } from './device-store.js';
import { t } from './i18n.js';

export const UNSUPPORTED_KEY = 'bc.clockUnsupported';

/**
 * One dive computer, as the result names it: model and serial number.
 * @param {{ vendor?: string, product?: string, serial?: number }} result
 */
export function clockComputerKey(result) {
  return `${result.vendor ?? ''}|${result.product ?? ''}|${result.serial ?? 0}`;
}

/** @param {{ getItem: (key: string) => string|null }} store @returns {string[]} */
export function unsupportedComputers(store = deviceStore) {
  try {
    const list = JSON.parse(store.getItem(UNSUPPORTED_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((k) => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * The card to show for a download's result, or null. Pure: what to remember is returned, not stored.
 * @param {{ vendor?: string, product?: string, serial?: number, clock?: import('benthic-core').DownloadClock }|null|undefined} result
 * @param {{ enabled: boolean, unsupported: string[] }} where `enabled`: the setting; `unsupported`: the computers already told
 * @returns {{ kind: 'set', minutes: number, ahead: boolean }|{ kind: 'unsupported', remember: string }|{ kind: 'failed' }|null}
 *   `minutes`: 0 when the computer did not give its time before (no line about the difference)
 */
export function clockCard(result, { enabled, unsupported }) {
  const clock = result?.clock;
  if (!enabled || !clock) return null;
  if (clock.status === 'set') {
    const offset = clock.offsetSeconds;
    if (typeof offset !== 'number' || !Number.isFinite(offset)) return { kind: 'set', minutes: 0, ahead: false };
    // Under one minute the clock was right: nothing to say.
    if (Math.abs(offset) < 60) return null;
    return { kind: 'set', minutes: Math.round(Math.abs(offset) / 60), ahead: offset > 0 };
  }
  if (clock.status === 'unsupported') {
    const key = clockComputerKey(/** @type {any} */ (result));
    return unsupported.includes(key) ? null : { kind: 'unsupported', remember: key };
  }
  if (clock.status === 'failed') return { kind: 'failed' };
  return null;
}

/**
 * The card for a result on this device: an « unsupported » card is remembered at once, so it shows only once.
 * @param {Parameters<typeof clockCard>[0]} result
 * @param {boolean} enabled
 * @param {{ getItem: (key: string) => string|null, setItem: (key: string, value: string) => void }} store
 */
export function takeClockCard(result, enabled, store = deviceStore) {
  const unsupported = unsupportedComputers(store);
  const card = clockCard(result, { enabled, unsupported });
  if (card?.kind === 'unsupported') store.setItem(UNSUPPORTED_KEY, JSON.stringify([...unsupported, card.remember]));
  return card;
}

/** « 4 min », « 1 h 15 min »: how far the clock was. @param {number} minutes */
function gapText(minutes) {
  return minutes < 60 ? t('download.clock.minutes', { n: minutes }) : t('download.clock.hours', { h: Math.floor(minutes / 60), m: minutes % 60 });
}

/**
 * The card's texts. `product`: the computer's model as the screen names it ('' when unknown).
 * @param {NonNullable<ReturnType<typeof clockCard>>} card
 * @param {string} product
 * @returns {{ title: string, text: string }}
 */
export function clockTexts(card, product) {
  const named = (/** @type {string} */ key) => (product ? t(key, { product }) : t(`${key}NoName`));
  if (card.kind === 'set')
    return { title: named('download.clock.set'), text: card.minutes ? t(card.ahead ? 'download.clock.ahead' : 'download.clock.behind', { gap: gapText(card.minutes) }) : '' };
  if (card.kind === 'unsupported') return { title: named('download.clock.unsupported'), text: t('download.clock.unsupportedText') };
  return { title: named('download.clock.failed'), text: '' };
}
