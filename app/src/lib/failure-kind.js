// @ts-check
// What a failure of a server flow is, for the screens that tell « Le serveur ne répond pas » from the rest (12 December
// 2026). The rule: a failure is the network only when a call to the server got no answer. Everything else is named for
// what it is: an error the server answered with, or a failure of the app on this device (a session that could not be
// kept, a file that could not be read, a bug). A failure the screen does not know is never the network by default: that
// default hid three different faults behind « Le serveur ne répond pas » (a request Electron's IPC could not clone, git
// errors the server answered with, a session the device's store refused).
import { ServerError } from './server-api.js';
import { ServerLogbookError } from './server-logbook.js';

/**
 * @typedef {'known'|'unreachable'|'server'|'local'} FailureKind
 * `known`: a code of the server the screen has its own text for (`code`); `unreachable`: the server gave no answer;
 * `server`: the server answered, with an error or with something the app cannot use; `local`: the app failed on this device.
 */

/**
 * @param {unknown} e what a flow caught
 * @returns {{ kind: FailureKind, code: string }} `code`: the error's own code, for the screen (`known`) and the log
 */
export function failureKind(e) {
  if (e instanceof ServerError) {
    if (e.code !== 'UNREACHABLE') return { kind: 'known', code: e.code };
    return { kind: /** @type {any} */ (e).answered === true ? 'server' : 'unreachable', code: e.code };
  }
  if (e instanceof ServerLogbookError) {
    if (e.code === 'UNREACHABLE') return { kind: 'unreachable', code: e.code };
    if (e.code === 'FAILED') return { kind: 'local', code: e.code };
    return e.code === 'SERVER' ? { kind: 'server', code: e.code } : { kind: 'known', code: e.code };
  }
  const code = /** @type {any} */ (e)?.code;
  return { kind: 'local', code: typeof code === 'string' && code ? code : 'FAILED' };
}

/**
 * Classifies a failure and writes it to the console with its cause, so that the fault behind a screen can be found. A
 * server that does not answer is the offline state, not a fault: it is logged as a warning, with what the transport said.
 * @param {string} what the step that failed, in a few words (« Signing in »)
 * @param {unknown} e
 * @param {{ error: (...args: unknown[]) => void, warn: (...args: unknown[]) => void }} [log]
 * @returns {{ kind: FailureKind, code: string }}
 */
export function failureOf(what, e, log = console) {
  const failure = failureKind(e);
  const cause = /** @type {any} */ (e)?.cause;
  if (failure.kind === 'unreachable') log.warn(`${what}: the server did not answer`, ...(cause ? [cause] : []));
  else if (failure.kind !== 'known') log.error(`${what}: ${failure.kind === 'server' ? 'the server answered with an error' : 'failed on this device'} (${failure.code})`, e, ...(cause ? [cause] : []));
  return failure;
}
