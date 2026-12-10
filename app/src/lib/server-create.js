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
 * The screen an upload that stopped ends on (FirstLaunchServerCreate). « Serveur injoignable » (`createOffline`) only when the
 * server did not answer before the logbook was made; a server that answered and refused (`REFUSED`, `NOT_EMPTY`) or a
 * failure on the device (`FAILED`) is « Envoi interrompu » (`createInterrupted`), its snackbar saying why (10 December 2026:
 * a refused creation showed « Serveur injoignable » with the server reachable).
 * @param {'UNREACHABLE'|'REFUSED'|'NOT_EMPTY'|'FAILED'} code
 * @param {boolean} deviceReady the logbook was already made on the server
 * @returns {'createInterrupted'|'createOffline'}
 */
export function stopScreen(code, deviceReady) {
  return deviceReady || code !== 'UNREACHABLE' ? 'createInterrupted' : 'createOffline';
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
