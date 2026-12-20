// @ts-check
// Deep links, the pure part (decided on 13 November 2026): what a link or a
// shared file address means, and the links the app shares. No router and no
// native call here; lib/open-link.js acts on the result.
//
// Two forms of the same address, both opening the app:
//   benthic://sites/12                 custom scheme
//   https://benthicdivelog.app/sites/12  verified link (https://opendives.app/... still opens too) (Android App Links, iOS Universal Links)
// They differ only by the prefix; the path is the table below. Only screens that
// are safe to land on are listed: never an editor, an account screen or a delete.
//
//   /                          Logbook
//   /dives/7k2m9q4x1d          a dive, by its Benthic id (the extra data `Benthic id`, lib/dive-id.js)
//   /dives/at/20121105T101500  the dive that began at that local date and time (see below); the links shared before the ids
//   /sites/                    Sites
//   /sites/12                  a site, by its uuid
//   /plan/new, /plans/         Planner, saved plans
//   /tools/, /tools/<tool>     Tools: desaturation, ead-mod, best-mix, blender
//   /statistics/               Statistics
//   /settings/, /settings/planner, /about
//
// The stable key of a dive. The core's dive id is a runtime id, numbered again
// at each load, and the dive number can be changed by renumbering. Subsurface
// itself names a dive in its git log by its start (Dive-<number>-<day>-<time>
// under the date folders), and the date and time to the second is what the cloud
// and the desktop app keep identical, so a link carries it: the local start time
// "YYYYMMDDTHHMMSS", the `date` of the core's dive list. Two dives starting in the
// same second (two computers) are the same dive for Subsurface's merge; the link
// opens the first. A site has a uuid, kept by the cloud, used as is (decimal).

import { IMPORT_FORMATS } from './import-formats.js';
import { xmlFormat } from './file-sniff.js';

/** The host of the verified links. */
export const LINK_HOST = 'benthicdivelog.app';

/** The host of the links shared before the rename: they keep opening the app. */
export const OLD_LINK_HOST = 'opendives.app';

/**
 * @typedef {'logbook'|'sites'|'statistics'|'tools'|'account'} LinkSection
 * @typedef {(
 *   { kind: 'route', section: LinkSection, path: string, over?: boolean } |
 *   { kind: 'dive', stamp: string, date: string, benthicId?: string } |
 *   { kind: 'site', uuid: number } |
 *   { kind: 'file', uri: string } |
 *   { kind: 'unknown' }
 * )} LinkTarget
 */

/** Screens that open as they are: path, section, opened over the section (Settings, About). @type {Record<string, { section: LinkSection, over?: boolean }>} */
const ROUTES = {
  '/': { section: 'logbook' },
  '/sites/': { section: 'sites' },
  '/statistics/': { section: 'statistics' },
  '/tools/': { section: 'tools' },
  '/tools/desaturation': { section: 'tools' },
  '/tools/ead-mod': { section: 'tools' },
  '/tools/best-mix': { section: 'tools' },
  '/tools/blender': { section: 'tools' },
  '/plan/new': { section: 'tools' },
  '/plans/': { section: 'tools' },
  '/settings/': { section: 'account', over: true },
  '/settings/planner': { section: 'account', over: true },
  '/about': { section: 'account', over: true },
};

/**
 * The path of a link: the part after benthic:// or after the host of an https link;
 * null for any other address.
 * @param {string} url
 * @returns {string|null} starting with "/", without query or fragment
 */
function linkPath(url) {
  let rest;
  const custom = /^benthic:\/\/\/?([^?#]*)/i.exec(url);
  if (custom) rest = custom[1];
  else {
    const https = /^https:\/\/([^/?#:]+)(?::443)?([^?#]*)/i.exec(url);
    if (!https || ![LINK_HOST, OLD_LINK_HOST].includes(https[1].toLowerCase())) return null;
    rest = https[2].replace(/^\//, '');
  }
  return '/' + rest;
}

/**
 * The path in its canonical form: a resource has no trailing slash, a collection has
 * one (AGENTS.md); a link written the other way still finds its screen.
 * @param {string} path
 */
function canonical(path) {
  const clean = path.replace(/\/{2,}/g, '/');
  if (clean in ROUTES) return clean;
  if (clean.endsWith('/') && clean.slice(0, -1) in ROUTES) return clean.slice(0, -1);
  if (!clean.endsWith('/') && clean + '/' in ROUTES) return clean + '/';
  return clean;
}

/**
 * What a link or a file address is for.
 * @param {string} url the address received from the system
 * @returns {LinkTarget}
 */
export function parseLink(url) {
  const text = String(url ?? '').trim();
  // A file received from another app (Android content://, iOS file://).
  if (/^(content|file):\/\//i.test(text)) return { kind: 'file', uri: text };
  const raw = linkPath(text);
  if (raw === null) return { kind: 'unknown' };
  let path;
  try {
    path = canonical(decodeURIComponent(raw));
  } catch {
    return { kind: 'unknown' };
  }
  const dive = /^\/dives\/at\/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})\/?$/.exec(path);
  if (dive) {
    const [, y, mo, d, h, mi, s] = dive;
    return { kind: 'dive', stamp: `${y}${mo}${d}T${h}${mi}${s}`, date: `${y}-${mo}-${d}T${h}:${mi}:${s}` };
  }
  const byId = /^\/dives\/([0-9a-hjkmnp-tv-z]{10})\/?$/.exec(path);
  if (byId) return { kind: 'dive', stamp: '', date: '', benthicId: byId[1] };
  const site = /^\/sites\/(\d{1,10})$/.exec(path);
  if (site) return { kind: 'site', uuid: Number(site[1]) };
  const route = ROUTES[path];
  if (route) return { kind: 'route', path, section: route.section, ...(route.over ? { over: true } : {}) };
  return { kind: 'unknown' };
}

/**
 * The https link to a dive, from the `date` the core gives it.
 * @param {string} date e.g. 2012-11-05T10:15:00
 * @returns {string|null} null when the date has no seconds-precise form
 */
export function diveLink(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(date ?? '');
  return m ? `https://${LINK_HOST}/dives/at/${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}${m[6]}` : null;
}

/**
 * The https link to a dive, from its Benthic id (the dive keeps it whatever its start time becomes).
 * @param {string} benthicId
 * @returns {string|null} null when it is not a Benthic id
 */
export function diveIdLink(benthicId) {
  return /^[0-9a-hjkmnp-tv-z]{10}$/.test(benthicId ?? '') ? `https://${LINK_HOST}/dives/${benthicId}` : null;
}

// --- A file sent to the app -----------------------------------------------------

/** A logbook file is streamed into the app's cache and read by the core from there: nothing larger than this is opened. */
export const MAX_FILE_BYTES = 1024 * 1024 * 1024;

/**
 * Whether the beginning of a file is a Subsurface logbook: XML whose root element is
 * <divelog> (.ssrf, .xml export) or the older <dives>.
 * @param {string} head the first characters of the file, as text
 */
export function isSubsurfaceXml(head) {
  const text = head.replace(/^(\uFEFF|\xEF\xBB\xBF)/, '').replace(/<!--[\s\S]*?-->/g, '');
  if (!/^\s*<\?xml|^\s*<(divelog|dives)[\s>]/i.test(text)) return false;
  // The root is the first element that is not the declaration, a comment or a doctype.
  const root = /<(?![?!])([A-Za-z][\w:.-]*)/.exec(text);
  return !!root && /^(divelog|dives)$/i.test(root[1]);
}

/** Extensions the core reads by themselves (no column mapping), besides Subsurface XML: from the list « Importer un carnet » shows, and .zip (Garmin Connect's FIT archive). */
const OTHER_EXTENSIONS = new Set([...IMPORT_FORMATS.flatMap((f) => f.extensions), '.zip'].filter((e) => !['.ssrf', '.xml', '.csv', '.tsv'].includes(e)));

/**
 * Whether the beginning of a file is a Subsurface dive sites export (Subsurface-mobile's « dive sites » share):
 * XML whose root element is <divesites>.
 * @param {string} head the first characters of the file, as text
 */
export function isSitesXml(head) {
  const text = head.replace(/^(﻿|\xEF\xBB\xBF)/, '').replace(/<!--[\s\S]*?-->/g, '');
  const root = /<(?![?!])([A-Za-z][\w:.-]*)/.exec(text);
  return !!root && /^divesites$/i.test(root[1]);
}

/**
 * Decides whether a shared file is imported, and under which name for the core (which
 * reads the format from the extension). The mime type is never trusted: mail and
 * Drive send .ssrf as application/octet-stream or text/plain. Subsurface XML (a dive log, or a
 * dive sites export) is accepted by its contents, whatever its name ends in (a name that
 * does not end in .ssrf or .xml becomes .ssrf). So is every other XML the core reads (MacDive,
 * Suunto DM4, Diving Log, JDiveLog, divelogs.de, UDCF, UDDF…; lib/file-sniff.js `xmlFormat`): its
 * name is kept when it ends in .xml or an extension of the import list, else it gets .xml (.uddf
 * for UDDF), and the core picks the reader from the root element. Any other file is accepted by
 * an extension of the import list; a .csv needs its column mapping and is refused here (CSV).
 * @param {string} name display name of the file
 * @param {string} head the first characters of the file, as text
 * @param {number} size bytes
 * @returns {{ ok: true, name: string } | { ok: false, reason: 'EMPTY'|'TOO_BIG'|'NOT_A_LOGBOOK'|'CSV' }}
 */
export function checkSharedFile(name, head, size) {
  if (size <= 0) return { ok: false, reason: 'EMPTY' };
  if (size > MAX_FILE_BYTES) return { ok: false, reason: 'TOO_BIG' };
  const base = (name || '').split(/[\\/]/).pop() || '';
  const extension = (/\.[^.]*$/.exec(base)?.[0] ?? '').toLowerCase();
  const xml = /^\s*</.test(head.replace(/^(\uFEFF|\xEF\xBB\xBF)/, '')) ? xmlFormat(head) : '';
  const stem = base.replace(/\.[^.]*$/, '') || 'import';
  if (isSitesXml(head) || (isSubsurfaceXml(head) && xml !== 'MacDive')) {
    const ext = /\.(ssrf|xml)$/i.test(base);
    return { ok: true, name: ext ? base : `${stem}.ssrf` };
  }
  if (xml) {
    if (extension === '.xml' || OTHER_EXTENSIONS.has(extension)) return { ok: true, name: base };
    return { ok: true, name: `${stem}${xml.startsWith('UDDF') ? '.uddf' : '.xml'}` };
  }
  if (extension === '.csv' || extension === '.tsv') return { ok: false, reason: 'CSV' };
  if (OTHER_EXTENSIONS.has(extension)) return { ok: true, name: base };
  return { ok: false, reason: 'NOT_A_LOGBOOK' };
}

/**
 * The message key for a failed import, shared by "+" › Import a file and a file opened
 * from another app.
 * @param {string} code the core's error code (start of the message)
 */
export function importErrorKey(code) {
  if (code.startsWith('NO_NEW_DIVES')) return 'logbook.importNothingNew';
  if (code.startsWith('NO_DIVES')) return 'logbook.importNoDives';
  if (code.startsWith('WRITE_LOCKED')) return 'edit.writeLocked';
  return 'logbook.importFailed';
}
