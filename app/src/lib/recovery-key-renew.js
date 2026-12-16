// @ts-check
// A new recovery key (inbox task 2026-12-06-521, TODO #322; docs/account-sync.md, « The recovery key »). « Gérer le compte » →
// « Clé de secours » makes one when the old one is lost, or the first one when the account has none. The new key is shown only
// once the server holds its file: when the push fails, the previous `keys/recovery.json` is committed back (or the new file
// removed when there was none), so the key that works stays the one the diver already holds, and a key nobody saw never reaches
// the server alone. Pure: the screens pass the account key and the engine's calls (lib/account-sync-flows.svelte.js).
import { createRecoveryKey, RECOVERY_PATH } from './account-keys.js';

/**
 * @typedef {{ path: string, json: any }} JsonFile
 * @typedef {{ writes?: JsonFile[], deletes?: string[], message?: string }} KeyChanges
 * @typedef {{ status: string, error?: string }} KeyResult
 */

/**
 * The « Clé de secours » row of « Gérer le compte »: hidden unless this device holds the account key and the encrypted data are
 * not locked; « Créer une nouvelle clé de secours » (asks first) when the account has a key, else « Créer une clé de secours ».
 * @param {{ signedIn: boolean, keyHeld: boolean, keyMissing: boolean, hasRecovery: boolean }} s
 * @returns {'' | 'new' | 'first'}
 */
export function recoveryRow({ signedIn, keyHeld, keyMissing, hasRecovery }) {
  if (!signedIn || !keyHeld || keyMissing) return '';
  return hasRecovery ? 'new' : 'first';
}

/**
 * Makes a new recovery key, commits `keys/recovery.json` and pushes it (nothing of the diver's data is read or sent).
 * @param {{
 *   account: { key: string, kid: string },
 *   fetchKeys: () => Promise<{ recovery: any }>,
 *   commitKeyFiles: (changes: KeyChanges) => Promise<KeyResult>,
 *   onServer?: (path: string, json: any) => Promise<boolean>,
 *   create?: typeof createRecoveryKey,
 * }} deps
 * @returns {Promise<{ recoveryKey: string, replaced: boolean }>} the key to show once; `replaced`: an older key stopped working
 * @throws the fetch's error (offline: nothing changed), or the push's status or error code once the previous file is back
 */
export async function renewRecoveryKey({ account, fetchKeys, commitKeyFiles, onServer = async () => false, create = createRecoveryKey }) {
  // The server's file as it is now: the one to put back if the new one cannot be sent.
  const before = (await fetchKeys()).recovery ?? null;
  const made = await create(account);
  /** @type {KeyResult} */
  let result;
  try {
    result = await commitKeyFiles({ writes: [made.file], message: 'Benthic: new recovery key' });
  } catch (e) {
    result = { status: 'error', error: /** @type {any} */ (e)?.message || 'GIT_ERROR' };
  }
  if (result.status === 'synced') return { recoveryKey: made.recoveryKey, replaced: !!before };
  // A push can reach the server and still report an error (the answer lost on the way): the server is asked first, and the
  // new key is kept when it holds the new file. Rolling back then would leave the diver with a key that no longer works.
  let arrived = false;
  try {
    arrived = await onServer(made.file.path, made.file.json);
  } catch (e) {
    console.warn('Checking the recovery key on the server', /** @type {any} */ (e)?.message ?? e);
  }
  if (arrived) return { recoveryKey: made.recoveryKey, replaced: !!before };
  // Not sent (offline, refused): the commit would go up with a later push. Put the previous file back in a second commit, so
  // that whatever reaches the server ends on the file it already had.
  try {
    await commitKeyFiles(before ? { writes: [{ path: RECOVERY_PATH, json: before }], message: 'Benthic: keep the recovery key' } : { deletes: [RECOVERY_PATH], message: 'Benthic: keep the recovery key' });
  } catch (e) {
    console.error('Putting the recovery key back', e);
  }
  throw new Error(result.error || result.status);
}
