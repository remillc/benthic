// @ts-check
// A Benthic Desktop buyer subscribes to Benthic+ (task 2026-12-14-598): the logbook document becomes the account's logbook
// (« Conserver »), or the account's logbook opens in its place (« Ne pas conserver »). This file holds the order of the work, pure apart
// from what it is given, so that node:test drives both ways; the questions are lib/document-ui.svelte.js `offerTransfer`.
//
// The order is the safety. The answer is written on the disk first (`begin`), then the account's repository is connected, then the
// logbook is sent as a new version of the account's (lib/two-logbooks.js `keepDevice`: never a forced push, the account's former
// logbook stays in its history), and only then does the window leave the document (`leave`). Until then the document is the logbook of
// this computer: a failure or a stop changes nothing here, and the work is done again from the start without harm. The document's
// file, git repository or WebDAV file is neither written nor deleted.
import { keepDevice } from './two-logbooks.js';
import { ServerLogbookError } from './server-logbook.js';

/** The message of the account's new version. */
export const TRANSFER_MESSAGE = 'Replace the logbook with the one of Benthic Desktop';

/**
 * @typedef {{ repositoryUrl: string, branch: string, username: string, token: string }} Access
 * @typedef {Object} TransferDeps
 * @property {() => Promise<Access>} access the account's repository, as the session holds it
 * @property {(access: Access) => Promise<{ state: 'none' } | { state: 'ready', counts: { dives: number, sites: number } }>} open connects the account's repository and downloads its logbook
 * @property {(access: Access) => Promise<unknown>} create an empty logbook in the account's repository
 * @property {(answer: { keep: boolean, replace: boolean }) => Promise<unknown>} begin the answer written on the disk
 * @property {(action: string, args?: string[]) => Promise<any>} history the core's history calls
 * @property {() => Promise<unknown>} push sends the new version
 * @property {(repositoryUrl: string) => void} remember this computer's logbook is now this account's
 * @property {() => void} forget this computer's logbook is no account's
 * @property {(o: { keep: boolean }) => Promise<unknown>} leave the document is left; the window starts again
 */

/**
 * @param {{ keep: boolean, replace?: boolean }} answer `replace`: the diver agreed that the account's logbook is replaced
 * @param {TransferDeps} deps
 * @param {{ onStage?: (stage: 'connect'|'send'|'open') => void }} [o]
 * @returns {Promise<{ state: 'done' } | { state: 'taken', dives: number, sites: number }>} `taken`: the account holds a logbook with dives or sites:
 *   nothing was sent, the diver is asked
 */
export async function transferDocument({ keep, replace = false }, deps, { onStage } = {}) {
  onStage?.('connect');
  await deps.begin({ keep, replace });
  const access = await deps.access();
  const found = await deps.open(access);
  if (keep && !replace && found.state === 'ready' && (found.counts.dives || found.counts.sites)) return { state: 'taken', dives: found.counts.dives, sites: found.counts.sites };
  if (keep && !replace) await deps.begin({ keep, replace: true }); // What a try that stops leaves on the account is this logbook: not asked about.
  if (found.state === 'none') await deps.create(access);
  if (keep) {
    await keepDevice(
      { connectAccount: async () => {}, history: deps.history, push: deps.push, rememberDeviceAccount: () => deps.remember(access.repositoryUrl) },
      { onStage: (stage) => stage === 'send' && onStage?.('send'), message: TRANSFER_MESSAGE },
    );
  } else {
    onStage?.('open');
    deps.forget();
  }
  await deps.leave({ keep });
  return { state: 'done' };
}

/**
 * What the failure dialog says: the server's silence, its error, its refusal, or a failure on this computer.
 * @param {unknown} e @returns {'UNREACHABLE'|'SERVER'|'REFUSED'|'FAILED'}
 */
export function transferFailure(e) {
  if (!(e instanceof ServerLogbookError)) return 'FAILED';
  return e.code === 'NOT_EMPTY' ? 'SERVER' : e.code;
}

/**
 * The dives sent so far, from a message of the core's push (« Transfer to storage (30/80) » counts git objects): a share of the logbook's dives.
 * @param {string} message @param {number} dives @param {number} before
 */
export function divesSent(message, dives, before) {
  const m = /^Transfer to storage \((\d+)\/(\d+)\)/.exec(message);
  if (!m || !Number(m[2])) return before;
  return Math.max(before, Math.min(dives, Math.floor((Number(m[1]) / Number(m[2])) * dives)));
}

/**
 * What the texts name of the document's place: the file's name and where it is, or the repository.
 * @param {any} place `{ kind: 'file'|'git'|'webdav', … }` (desktop/document.cjs publicPlace); null: never saved
 * @returns {{ kind: 'file'|'webdav'|'git'|'none', file: string, host: string, repository: string }}
 */
export function placeWords(place) {
  if (place?.kind === 'git') return { kind: 'git', file: '', host: '', repository: String(place.url).replace(/^https?:\/\//, '').replace(/\.git$/, '') };
  if (place?.kind === 'webdav') return { kind: 'webdav', file: String(place.path).split('/').pop() ?? '', host: String(place.host), repository: '' };
  if (place?.kind === 'file') return { kind: 'file', file: String(place.fileName ?? ''), host: '', repository: '' };
  return { kind: 'none', file: '', host: '', repository: '' };
}
