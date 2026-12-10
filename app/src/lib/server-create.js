// @ts-check
// What follows a sign-in to Benthic+ once the server has been looked at (Christian, 9 December 2026). The screen « Aucun
// carnet sur votre compte » and its choices are gone: the app decides by itself. Pure, apart from reading the device's logbook.

/**
 * The four cases:
 *   1. no logbook on the server, a logbook with dives on this device: the device's logbook is sent (`send`);
 *   2. no logbook on the server, none on this device (or one without dives): an empty logbook is created on the server (`blank`);
 *   3. a logbook on the server, none on this device: it is downloaded (`download`);
 *   4. a logbook on the server and one on this device: unchanged, the server's is downloaded (`download`) until the mock-up of
 *      the screen that asks which logbook to keep (to-do #347).
 * @param {{ serverHasLogbook: boolean, deviceDives: number }} state
 * @returns {'download'|'send'|'blank'}
 */
export function afterServerLookup({ serverHasLogbook, deviceDives }) {
  if (serverHasLogbook) return 'download';
  return deviceDives > 0 ? 'send' : 'blank';
}

/**
 * The screen an upload that stopped ends on (FirstLaunchServerCreate). After the logbook was made on the server, « Envoi
 * interrompu » (`createInterrupted`, sending resumes later). Before: « Serveur injoignable » (`createOffline`) only when the
 * server could not be reached; when it answered and the creation failed (`SERVER`, `NOT_EMPTY`, `REFUSED`) or the device
 * failed (`FAILED`), « Carnet non créé » (`createFailed`) (Christian, 10 December 2026).
 * @param {'UNREACHABLE'|'REFUSED'|'NOT_EMPTY'|'SERVER'|'FAILED'} code
 * @param {boolean} deviceReady the logbook was already made on the server
 * @returns {'createInterrupted'|'createOffline'|'createFailed'}
 */
export function stopScreen(code, deviceReady) {
  if (deviceReady) return 'createInterrupted';
  return code === 'UNREACHABLE' ? 'createOffline' : 'createFailed';
}

/**
 * The logbook on this device, its name and its number of dives; null when there is none or it cannot be read.
 * @param {{ listDives: () => Promise<{ exists: boolean, dives: unknown[] }> }} core
 * @param {string} name the logbook's name as the settings keep it, or the default name
 * @returns {Promise<{ name: string, dives: number }|null>}
 */
export async function readDeviceLogbook(core, name) {
  try {
    const listed = await core.listDives();
    return listed.exists ? { name, dives: listed.dives.length } : null;
  } catch {
    return null;
  }
}
