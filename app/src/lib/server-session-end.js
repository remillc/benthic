/**
 * Ending a Benthic server session this device drops. A session lives on the server until it is signed out or expires, and the
 * console lists each one as a device: a sign-in that replaces the saved session, « Continuer sans abonnement » after a sign-in and
 * a sign-out must each end theirs, or the same device is listed twice (9 December 2026).
 */

/**
 * Asks the server to end `token`. Waits at most `limitMs`, so a server that does not answer never holds the screen. Never throws.
 * @param {{ signOut: (sessionToken: string) => Promise<void> }} api
 * @param {string|null|undefined} token
 * @param {number} [limitMs]
 * @returns {Promise<void>}
 */
export async function endServerSession(api, token, limitMs = 4000) {
  if (!token) return;
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let timer;
  try {
    await Promise.race([api.signOut(token), new Promise((resolve) => (timer = setTimeout(resolve, limitMs)))]);
  } catch (e) {
    console.warn('Ending the server session', /** @type {any} */ (e)?.code ?? e);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Saves a new session in place of the one this device holds, then ends the old one on the server (not waited for).
 * @param {{ current: () => Promise<string|null>, save: () => Promise<void>, api: Parameters<typeof endServerSession>[0] }} deps
 * @param {string} newToken
 * @returns {Promise<void>}
 */
export async function replaceServerSession({ current, save, api }, newToken) {
  const old = await current().catch(() => null);
  await save();
  if (old && old !== newToken) void endServerSession(api, old);
}
