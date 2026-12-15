// @ts-check
// What follows a sign-in to Benthic+ once the server has been looked at (Christian, 9 December 2026). The screen « Aucun
// carnet sur votre compte » and its choices are gone: the app decides by itself, except when the account and the device
// each hold a different logbook (10 December 2026, to-do #347). Pure, apart from reading the device's logbook.
import { localIsoOf, logbookSummary } from './two-logbooks.js';

/**
 * The four cases (Christian, 9 and 10 December 2026; case 1 changed on 15 December 2026, inbox task 603):
 *   1. no logbook on the server, a logbook with dives on this device: `send`. The desktop app sends it at once; phones and
 *      tablets first ask « Conserver votre carnet ? » (`Conserver` sends it, `Ne pas conserver` creates an empty logbook);
 *   2. no logbook on the server, none on this device (or one without dives): an empty logbook is created on the server (`blank`);
 *   3. a logbook on the server, none on this device, one without dives, or a device logbook last synced with this same
 *      account (`sameAccount`, lib/two-logbooks.js): the server's is downloaded and synced as before (`download`);
 *   4. a logbook on the server and another one with dives on this device: « Quel carnet gardez-vous ? » (`choose`,
 *      to-do #347, components/FirstLaunchTwoLogbooks.svelte).
 * @param {{ serverHasLogbook: boolean, deviceDives: number, sameAccount?: boolean }} state
 * @returns {'download'|'send'|'blank'|'choose'}
 */
export function afterServerLookup({ serverHasLogbook, deviceDives, sameAccount = false }) {
  if (serverHasLogbook) return deviceDives > 0 && !sameAccount ? 'choose' : 'download';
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
 * The logbook on this device, its name, its number of dives and sites, the date of its latest dive, and when it last
 * changed (`changed`, '' when the platform does not say); null when there is none or it cannot be read.
 * @param {{ listDives: () => Promise<{ exists: boolean, dives: { site?: string, date?: string }[] }>, deviceLog?: (o: { action: 'exists' }) => Promise<{ exists: boolean, changed?: number }> }} core
 * @param {string} name the logbook's name as the settings keep it, or the default name
 * @returns {Promise<{ name: string, dives: number, sites: number, last: string, changed: string }|null>}
 */
export async function readDeviceLogbook(core, name) {
  try {
    const listed = await core.listDives();
    if (!listed.exists) return null;
    const changed = core.deviceLog ? localIsoOf((await core.deviceLog({ action: 'exists' }).catch(() => null))?.changed) : '';
    return { name, ...logbookSummary(listed.dives ?? []), changed };
  } catch {
    return null;
  }
}
