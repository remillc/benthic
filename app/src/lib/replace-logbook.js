// @ts-check
// « Remplacer ce carnet » (decided on 18 November 2026): a phone or a tablet keeps ONE logbook at a time, and moving
// to another logbook goes through files: export the current one, then replace it with a file. Pure functions and one
// guarded flow over `deps`, so that node:test can drive them; the dialogs are in lib/replace-logbook-ui.js and the
// core calls in lib/logbook.svelte.js (replaceDeviceLogbook).
import { filesInZip, isZipName, MAX_ZIP_BYTES } from './zip-fit.js';
import { stageBytes, stageFile } from './staged-file.js';
import { isSubsurfaceXml } from './deep-link.js';

/**
 * Whether the open logbook may be replaced from a file.
 * - `ok`: the logbook of this device, no account;
 * - `server`: the Benthic+ server logbook: never deleted or overwritten from here;
 * - `account`: a Subsurface cloud or git logbook: removing its dives would be sent to the shared log.
 * @param {{ email?: string, benthicPlus?: boolean, repository?: string }} open
 * @returns {'ok'|'server'|'account'}
 */
export function replaceEligibility(open) {
  if (open.benthicPlus) return 'server';
  if (open.email || open.repository) return 'account';
  return 'ok';
}

/**
 * The logbook a file holds, when it holds several: only one is taken.
 * - a `.ssrf` file or a Subsurface `.xml` file holds one logbook (the dives of the file; Subsurface's format has no
 *   notion of several);
 * - a `.zip` archive may hold several `.ssrf` logbook files: the main one is `logbook/logbook.ssrf` (the layout of
 *   Benthic's own export), otherwise the first by name.
 * @param {string} name the file's name
 * @param {Uint8Array} bytes
 * @returns {Promise<{ count: number, main: { name: string, data: Uint8Array }, names: string[] }|null>} null when the file
 *   is not an archive with a logbook inside
 */
export async function logbooksInFile(name, bytes) {
  if (!isZipName(name)) return null;
  const found = await filesInZip(bytes, /\.ssrf$/i);
  if (!found.length) return null;
  const sorted = [...found].sort((a, b) => a.path.localeCompare(b.path));
  const main = sorted.find((f) => /(^|\/)logbook\/logbook\.ssrf$/i.test(f.path)) ?? sorted[0];
  return { count: found.length, main: { name: main.name, data: main.data }, names: sorted.map((f) => f.name) };
}

/** The label of a logbook file: its name without the extension. @param {string} fileName */
export function logbookLabel(fileName) {
  return (fileName || '').replace(/\.[^.]*$/, '') || fileName;
}

/**
 * @typedef {Object} ReplaceDeps what the screen and the core give
 * @property {(o: { logbook: string, file: string, pending: number, exported: boolean }) => Promise<'export'|'replace'|'cancel'>} explain
 *   « Remplacer le carnet X »: says the logbook leaves this device; the three answers
 * @property {() => Promise<boolean>} exportCurrent exports the open logbook as a Subsurface file through the share
 *   or save sheet; true when it was handed over
 * @property {(o: { logbook: string, pending: number }) => Promise<boolean>} confirmRemoval the second confirmation
 * @property {(suggested: string) => Promise<string|null>} askName the name step; null when the diver cancels
 * @property {(name: string, data: { path: string }) => Promise<number>} replace the core: the logbook of this device becomes the
 *   file's (a staged file in the app's cache), the dives added are counted
 * @property {(name: string, n: number) => void} done
 * @property {(e: unknown) => void} failed
 */

/**
 * The guarded flow. The explanation comes first and offers « Exporter d'abord ce carnet » (as often as the diver
 * wants); « Remplacer » asks a second time when the logbook was not exported, or when changes are not synced.
 * Nothing is removed before the name step is confirmed.
 * @param {ReplaceDeps} deps
 * @param {{ logbook: string, file: string, data: { path: string }, pending?: number }} what
 * @returns {Promise<'cancelled'|'replaced'|'failed'>}
 */
export async function runReplace(deps, what) {
  const pending = what.pending ?? 0;
  let exported = false;
  for (;;) {
    const answer = await deps.explain({ logbook: what.logbook, file: what.file, pending, exported });
    if (answer === 'cancel') return 'cancelled';
    if (answer === 'export') {
      try {
        if (await deps.exportCurrent()) exported = true;
      } catch (e) {
        deps.failed(e);
      }
      continue;
    }
    break;
  }
  if ((!exported || pending > 0) && !(await deps.confirmRemoval({ logbook: what.logbook, pending }))) return 'cancelled';
  const name = await deps.askName(logbookLabel(what.file));
  if (name === null) return 'cancelled';
  try {
    const n = await deps.replace(name, what.data);
    deps.done(name, n);
    return 'replaced';
  } catch (e) {
    deps.failed(e);
    return 'failed';
  }
}

/**
 * What the dialog of a file with a logbook open can offer on a device that holds one logbook.
 * @param {{ email?: string, benthicPlus?: boolean, repository?: string }} open
 * @returns {{ replace: boolean, why: '' | 'server' | 'account' }}
 */
export function replaceOffer(open) {
  const e = replaceEligibility(open);
  return { replace: e === 'ok', why: e === 'ok' ? '' : e };
}

/**
 * A file picked for « + › Importer un fichier » is replaceable when it is a Subsurface logbook (XML) or an archive
 * with a `.ssrf` inside; a dive computer file or a CSV only adds dives.
 * Nothing is staged until the diver chooses « Remplacer »: `stage()` then writes the logbook to the app's cache in
 * pieces (a logbook is never one string), the archive's own logbook when it is one.
 * @param {import('./staged-file.js').StagedCore} core
 * @param {File} file
 * @returns {Promise<{ name: string, stage: (onProgress?: (done: number, total: number) => void) => Promise<{ path: string }>, several: { count: number, main: string }|null }|null>}
 */
export async function replacementFromFile(core, file) {
  const name = file.name;
  const head = (await file.slice(0, 4096).text()).replace(/^﻿/, '');
  if (/\.(ssrf|xml)$/i.test(name) && isSubsurfaceXml(head)) {
    return { name, stage: (onProgress) => stageFile(core, file, undefined, onProgress), several: null };
  }
  // An archive is small next to what it holds: read whole (up to 64 MB), its logbook goes to the cache in pieces.
  if (!isZipName(name) || file.size > MAX_ZIP_BYTES) return null;
  const inside = await logbooksInFile(name, new Uint8Array(await file.arrayBuffer()));
  if (!inside) return null;
  const main = inside.main;
  return {
    name: main.name,
    stage: (onProgress) => stageBytes(core, main.name, main.data, onProgress),
    several: inside.count > 1 ? { count: inside.count, main: logbookLabel(main.name) } : null,
  };
}

// --- « Nouveau carnet » and « Importer un carnet… » of the logbook's menu (task 2026-12-07-535) ---------------------------

/**
 * What « Remplacer le carnet ? » says before the logbook's menu replaces the open logbook: nothing when it has no dives (both
 * actions go straight on); the text of a logbook kept on this device only (it will be lost); or the text of the Benthic+
 * logbook (replaced on every device, the previous version stays in « Sauvegarde et restauration »).
 * @param {{ email?: string, benthicPlus?: boolean, repository?: string, dives: number }} open
 * @returns {''|'device'|'plus'}
 */
export function replaceQuestion(open) {
  if (!open.dives) return '';
  // An account's logbook (only the alpha opens a cloud or git one) is a git repository too: its versions are kept.
  return replaceEligibility(open) === 'ok' ? 'device' : 'plus';
}

/**
 * The dialog « Remplacer le carnet ? » as keys and values, for f7.dialog (task 2026-12-29-689). Android and the desktop: « Remplacer »
 * is the filled primary button after « Annuler »; on a tablet and the desktop « Exporter d’abord » stands alone at the start, the
 * Android phone has none (its text still says to export first). iOS: an alert with its buttons stacked, « Exporter d’abord »,
 * « Remplacer » (destructive), « Annuler » in bold. The Benthic+ logbook has no « Exporter d’abord ».
 * @param {{ kind: 'device'|'plus', name: string, n: number, device: 'phone'|'tablet'|'iphone'|'ipad'|'desktop', ios: boolean }} o
 * @param {(key: string, params?: Record<string, unknown>) => string} t
 * @returns {{ title: string, text: string, vertical: boolean, buttons: ReplaceButton[] }}
 */
export function replaceDialog(o, t) {
  const suffix = { phone: 'Phone', tablet: 'Tablet', iphone: 'Iphone', ipad: 'Ipad', desktop: 'Desktop' }[o.device];
  const device = o.kind === 'device';
  const text = device
    ? [t(`welcomeSteps.menuReplace.device${suffix}`, { name: o.name, n: o.n }), t('welcomeSteps.menuReplace.deviceHint')]
    : [t('welcomeSteps.menuReplace.plus', { name: o.name }), t('welcomeSteps.menuReplace.plusHint')];
  /** @type {ReplaceButton} */
  const cancel = { text: t('dialog.cancel'), value: 'cancel' };
  /** @type {ReplaceButton} */
  const exportFirst = { text: t('welcomeSteps.menuReplace.exportFirst'), value: 'export' };
  const replaceText = t('welcomeSteps.menuReplace.action');
  /** @type {ReplaceButton[]} */
  const buttons = o.ios
    ? [...(device ? [exportFirst] : []), { text: replaceText, value: 'replace', danger: true }, { ...cancel, bold: true }]
    : [...(device && o.device !== 'phone' ? [{ ...exportFirst, start: true }] : []), cancel, { text: replaceText, value: 'replace', primary: true }];
  return { title: t('welcomeSteps.menuReplace.title'), text: text.join('\n\n'), vertical: o.ios && buttons.length > 2, buttons };
}

/**
 * @typedef {{ text: string, value: 'cancel'|'export'|'replace', bold?: boolean, danger?: boolean, primary?: boolean, start?: boolean }} ReplaceButton
 *   `primary`: the filled primary button; `start`: alone at the start of the row; `danger`: iOS's destructive action
 */

/**
 * Asks « Remplacer le carnet ? » until the diver replaces or cancels: « Exporter d’abord » opens « Exporter le carnet » and the
 * question comes back once it is closed. Resolves at once with true when the logbook has no dives.
 * @param {{ kind: ''|'device'|'plus', ask: () => Promise<'cancel'|'export'|'replace'>, exportFirst: () => Promise<unknown> }} deps
 * @returns {Promise<boolean>} true: go on and replace
 */
export async function confirmReplace(deps) {
  if (!deps.kind) return true;
  for (;;) {
    const answer = await deps.ask();
    if (answer === 'replace') return true;
    if (answer === 'cancel') return false;
    await deps.exportFirst();
  }
}

/**
 * @typedef {Object} ContentsCore the core calls a replacement needs (plugins/benthic-core)
 * @property {() => Promise<{ id: number }[]>} listLoadedDives
 * @property {(o: { ids: number[], format: 'ssrf', anonymize: boolean, name: string, stage: boolean }) => Promise<{ path?: string }>} exportDives
 * @property {(o: { ids: number[] }) => Promise<unknown>} deleteDive
 * @property {(o: { kind: 'list' }) => Promise<unknown>} siteQuery
 * @property {(o: { action: 'delete', uuids: number[] }) => Promise<unknown>} siteAction
 * @property {(o: { name: string, path: string }) => Promise<unknown>} importDives
 * @property {(o: { path: string }) => Promise<unknown>} discardImport
 */

/** Every dive and every site of the open logbook is removed (the core's steps; nothing is saved here). @param {ContentsCore} core */
export async function wipeLogbook(core) {
  const ids = (await core.listLoadedDives()).map((d) => d.id);
  if (ids.length) await core.deleteDive({ ids });
  const sites = /** @type {{ uuid: number }[]} */ (await core.siteQuery({ kind: 'list' }));
  if (sites.length) await core.siteAction({ action: 'delete', uuids: sites.map((x) => x.uuid) });
}

/**
 * The open logbook replaced in place: its dives and sites removed, then what `bring` imports (nothing for « Nouveau carnet »),
 * then one save. The logbook stays where it is: on this device, or in the Benthic+ account's repository, where the save is one
 * more commit over the previous version (« Sauvegarde et restauration » lists it and brings it back), and the account's
 * other data (equipment, certifications, profile: the `benthic` branch) is not touched. If the import fails, the logbook is put
 * back from a copy the core wrote first, and the error is thrown.
 * @param {{ core: ContentsCore, bring: (() => Promise<unknown>)|null, save: () => Promise<unknown> }} deps `bring` imports into
 *   the open logbook (it may save itself: the first save then holds the removal and the new dives together); `save` saves
 *   and sends like any change
 * @returns {Promise<number>} the dives of the new logbook
 */
export async function replaceLogbookContents({ core, bring, save }) {
  const ids = (await core.listLoadedDives()).map((d) => d.id);
  const backup = ids.length ? ((await core.exportDives({ ids, format: 'ssrf', anonymize: false, name: 'replaced-logbook.ssrf', stage: true })).path ?? '') : '';
  await wipeLogbook(core);
  let dives = 0;
  try {
    if (bring) {
      await bring();
      dives = (await core.listLoadedDives()).length;
      if (!dives) throw new Error('NO_DIVES');
    } else await save();
  } catch (e) {
    await wipeLogbook(core);
    if (backup) await core.importDives({ name: 'replaced-logbook.ssrf', path: backup });
    await save();
    throw e;
  }
  if (backup) await core.discardImport({ path: backup }).catch(() => {});
  return dives;
}
