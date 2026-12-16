// @ts-check
// The texts under the progress ring of a download from a dive computer (task 2026-12-05-515): the time left, and the
// hint that names the dive computer. Pure functions, tested in tests/app/download-progress.test.mjs.
//
// Time left: shown only when the whole download is estimated above 30 s, and only once there is enough to estimate it
// (a dive received, or 5 s of data). It is rounded (« moins d’une minute », « environ 1 min », « environ {n} min ») and
// changes at most every 5 s, so that it does not jump.

/** The shortest whole download that shows a time left, in ms. */
export const TIME_LEFT_THRESHOLD = 30_000;
/** Data needed before an estimate when no dive came yet, in ms. */
export const TIME_LEFT_WARMUP = 5_000;
/** The shortest time between two changes of the text, in ms. */
export const TIME_LEFT_STEP = 5_000;

/** @typedef {{ unit: 'less' } | { unit: 'min', n: number }} TimeLeftValue */

/**
 * Rounds a time left for the screen.
 * @param {number} ms
 * @returns {TimeLeftValue}
 */
export function roundTimeLeft(ms) {
  if (ms < 60_000) return { unit: 'less' };
  if (ms < 90_000) return { unit: 'min', n: 1 };
  return { unit: 'min', n: Math.round(ms / 60_000) };
}

/** The time left of one download. `reset()` when a download starts; `update()` at each report or tick. */
export class TimeLeft {
  /** Time of the first data (a fraction above 0), in ms; 0 before. */
  startedAt = 0;
  /** The value shown; null for none. @type {TimeLeftValue|null} */
  shown = null;
  /** When the value shown last changed, in ms. */
  changedAt = 0;

  reset() {
    this.startedAt = 0;
    this.shown = null;
    this.changedAt = 0;
  }

  /**
   * @param {{ now: number, fraction: number, dives: number }} p the time (ms), the fraction shown (0 to 1), the dives received
   * @returns {TimeLeftValue|null}
   */
  update({ now, fraction, dives }) {
    if (!(fraction > 0)) return this.shown;
    if (!this.startedAt) this.startedAt = now;
    if (fraction >= 1) return this.set(null, now, true);
    const elapsed = now - this.startedAt;
    if (dives < 1 && elapsed < TIME_LEFT_WARMUP) return this.shown;
    const total = elapsed / fraction;
    const next = total > TIME_LEFT_THRESHOLD ? roundTimeLeft(total - elapsed) : null;
    return this.set(next, now, false);
  }

  /**
   * @param {TimeLeftValue|null} next
   * @param {number} now
   * @param {boolean} force
   */
  set(next, now, force) {
    const same = JSON.stringify(next) === JSON.stringify(this.shown);
    if (same) return this.shown;
    // The first value shows at once; later changes wait for the step.
    if (!force && this.changedAt && now - this.changedAt < TIME_LEFT_STEP) return this.shown;
    this.shown = next;
    this.changedAt = now;
    return this.shown;
  }
}

/**
 * The key of the hint pill under the ring: over USB, « Gardez le câble branché jusqu’à la fin » (task 2026-12-16-612).
 * @param {'phone'|'iphone'|'tablet'|'desktop'} kind
 * @param {string} product the model's name, empty when unknown
 * @param {boolean} usb
 * @returns {string}
 */
export function keepNearKey(kind, product, usb) {
  if (usb) return 'download.keepCable';
  return product ? `download.keepNear.${kind}` : `download.keepNearNoName.${kind}`;
}

/**
 * Whether a download runs over a USB cable: the transport the USB download gives the request ('serial', 'usbhid').
 * @param {{ transport?: string }|null|undefined} computer
 */
export function overUsb(computer) {
  return computer?.transport === 'serial' || computer?.transport === 'usbhid';
}

/**
 * The numbers the dives being received will take in the logbook (« Plongée 12 », mock-ups *-telechargement-encours):
 * the dives after the logbook's last one follow its number, oldest first; a dive older than the logbook's last one
 * gets none here (its place is only known once it is in the logbook). `rows` are newest first, as on the screen.
 * @param {{ date: string, number?: number }[]} rows
 * @param {{ number: number, date: string }} last the logbook's highest number and its latest dive date before the download
 * @returns {(number|undefined)[]} a number per row, or undefined
 */
export function expectedNumbers(rows, last) {
  const newer = rows.filter((r) => !last.date || r.date > last.date).length;
  let next = last.number + newer;
  return rows.map((r) => {
    if (r.number) return r.number;
    if (last.date && r.date <= last.date) return undefined;
    return next--;
  });
}
