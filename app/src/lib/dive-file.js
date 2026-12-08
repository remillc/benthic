// @ts-check
// « Partager › Fichier » of one dive (task 2026-12-08-556): the dive as a file, in one of four formats, handed to the
// system's share sheet (the desktop's save dialog for the .benthic archive).
//   .benthic  the full export (lib/full-export.js) limited to this dive and what it refers to: the logbook holds this dive
//             and its site; the Benthic data holds what the dive used (its equipment record, those pieces, its kit and the
//             kit's pieces, their photos) and the list of its photos and videos (`media/`), whose files go in `dive-media/`
//             with their thumbnails. No diver profile, no certifications, no trips, no settings of the device;
//   UDDF      the core's export of this one dive;
//   .ssrf     the same, in the XML logbook format;
//   CSV       one file in two sections (decided here): a header row and one summary row (date, time, site, maximum
//             depth, duration, gases, water temperature), an empty line, then a header row and the profile samples (time,
//             depth, temperature). UTF-8 with a byte order mark, comma separated, RFC 4180 quoting, CRLF.
// Pure parts first (the tests run them), then the share itself.
import { diveKeyOf, recordKey, undersuitIdsOf } from './inventory.js';
import { formatGas } from './format.js';
import { itemsOf, mediaPathOf } from './dive-media.js';

/** @typedef {import('benthic-core').DiveDetail} DiveDetail */
/** @typedef {import('benthic-core').Prefs} Prefs */
/** @typedef {import('./file-store.js').FileStore} FileStore */

/** The formats of the step « Choisir le format », in order. */
export const DIVE_FILE_FORMATS = /** @type {const} */ (['benthic', 'uddf', 'ssrf', 'csv']);
/** @typedef {typeof DIVE_FILE_FORMATS[number]} DiveFileFormat */

/** The name each format shows: a file extension or a standard's name, the same in every language. */
export const FORMAT_NAMES = /** @type {Record<DiveFileFormat, string>} */ ({ benthic: '.benthic', uddf: 'UDDF', ssrf: '.ssrf', csv: 'CSV' });

/** The file extension of each format. */
export const FORMAT_EXTENSIONS = /** @type {Record<DiveFileFormat, string>} */ ({ benthic: 'benthic', uddf: 'uddf', ssrf: 'ssrf', csv: 'csv' });

/** The MIME type of each file, for the share sheet. */
export const FORMAT_MIME = /** @type {Record<DiveFileFormat, string>} */ ({ benthic: 'application/zip', uddf: 'application/xml', ssrf: 'application/xml', csv: 'text/csv' });

/**
 * The file name: « Benthic-plongee-5-2014-04-02.uddf » (`share.filePrefix`, the number when the dive has one, its day).
 * @param {{ number: number, date: string }} dive @param {string} prefix @param {string} ext
 */
export function diveFileName(dive, prefix, ext) {
  return `${prefix}${dive.number ? `-${dive.number}` : ''}-${String(dive.date).slice(0, 10)}.${ext}`;
}

/**
 * The files of the Benthic data a dive refers to: the list of its photos and videos, its equipment record, the pieces it
 * used, its kit and the kit's pieces, and the photos of those pieces. Paths of the store, sorted.
 * @param {FileStore} store @param {{ date: string, benthicId?: string }} dive
 * @returns {Promise<string[]>}
 */
export async function diveDataPaths(store, dive) {
  const key = diveKeyOf(dive);
  /** @type {Set<string>} */
  const paths = new Set();
  const media = mediaPathOf(key);
  if (itemsOf(await store.read(media)).length) paths.add(media);
  const record = (await store.readAll('dive-equipment/')).find((/** @type {any} */ r) => recordKey(r.diveKey) === key);
  if (!record) return [...paths].sort();
  paths.add(`dive-equipment/${record.id}.json`);
  /** @type {Set<string>} */
  const gear = new Set([record.suitGearId, ...undersuitIdsOf(record), ...(record.gearIds ?? [])].filter((id) => typeof id === 'string' && id));
  if (record.kitId) {
    const kit = await store.read(`kits/${record.kitId}.json`);
    if (kit) {
      paths.add(`kits/${record.kitId}.json`);
      for (const id of kit.gearIds ?? []) if (typeof id === 'string' && id) gear.add(id);
    }
  }
  for (const id of gear) {
    const piece = await store.read(`gear/${id}.json`);
    if (!piece) continue;
    paths.add(`gear/${id}.json`);
    if (piece.photoId && (await store.read(`gear-photos/${piece.photoId}.json`))) paths.add(`gear-photos/${piece.photoId}.json`);
  }
  return [...paths].sort();
}

/**
 * A view of the store that shows only some of its files, for the export: `list` and `read` as the store's.
 * @param {FileStore} store @param {string[]} paths
 * @returns {FileStore}
 */
export function scopedStore(store, paths) {
  const kept = new Set(paths);
  return /** @type {any} */ ({
    list: async (/** @type {string} */ prefix) => [...kept].filter((p) => p.startsWith(prefix)).sort(),
    read: async (/** @type {string} */ path) => (kept.has(path) ? store.read(path) : null),
    readAll: async (/** @type {string} */ folder) => {
      const out = [];
      for (const p of [...kept].filter((x) => x.startsWith(folder)).sort()) {
        const v = await store.read(p);
        if (v != null) out.push(v);
      }
      return out;
    },
  });
}

/**
 * The deps of the full export (lib/full-export.js) for one dive: the logbook holds this dive only, the Benthic data what it
 * refers to; no profile, no trips, no settings.
 * @param {{ store: FileStore, appVersion: string, openFile: import('./full-export.js').ExportDeps['openFile'], now?: () => Date }} base
 * @param {{ id: number, date: string, benthicId?: string, site?: string }} dive
 * @param {() => Promise<import('./full-export.js').LogbookFile|null>} openLogbook the core's .ssrf of this dive (openStagedLogbook)
 * @param {() => Promise<import('./full-export.js').MediaItem[]>} [media] the dive's photos and videos and their thumbnails (diveMediaObjects)
 * @returns {Promise<import('./full-export.js').ExportDeps>}
 */
export async function diveExportDeps(base, dive, openLogbook, media) {
  return {
    mediaRefs: true,
    media,
    store: scopedStore(base.store, await diveDataPaths(base.store, dive)),
    profile: null,
    appVersion: base.appVersion,
    now: base.now,
    logbook: {
      diveCount: async () => 1,
      siteCount: async () => (dive.site ? 1 : 0),
      open: openLogbook,
    },
    settings: null,
    openFile: base.openFile,
  };
}

// --- CSV ----------------------------------------------------------------------------------------------------------

/** One cell, quoted when it must be (RFC 4180). @param {string|number} v */
const cell = (v) => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** @param {(string|number)[]} cells */
const line = (cells) => cells.map(cell).join(',');

/** A number with a point and at most `decimals` decimals, trailing zeros removed. @param {number} n @param {number} decimals */
const plain = (n, decimals) => String(Number(n.toFixed(decimals)));

/** @param {number} mm @param {Prefs} prefs */
const depthOf = (mm, prefs) => (prefs.length === 'ft' ? plain(mm / 304.8, 1) : plain(mm / 1000, 2));
/** @param {number} mk @param {Prefs} prefs */
const temperatureOf = (mk, prefs) => {
  if (!mk) return '';
  const c = (mk - 273150) / 1000;
  return plain(prefs.temperature === 'F' ? (c * 9) / 5 + 32 : c, 1);
};

/**
 * The CSV of a dive: the summary section, an empty line, the profile section. The headers are the diver's language and
 * carry the units; the values are plain numbers (a point for decimals) in the diver's depth and temperature units.
 * @param {DiveDetail} dive @param {Prefs} prefs
 * @param {(key: string, values?: Record<string, string>) => string} t the app's translations
 * @returns {string}
 */
export function diveCsv(dive, prefs, t) {
  const depthUnit = t(prefs.length === 'ft' ? 'units.feet' : 'units.meters');
  const tempUnit = t(prefs.temperature === 'F' ? 'units.fahrenheit' : 'units.celsius');
  const gases = [...new Set(dive.cylinders.filter((c) => c.used).map((c) => formatGas(c.o2Permille, c.hePermille)))].join(', ');
  const rows = [
    line([t('share.csv.date'), t('share.csv.time'), t('share.csv.site'), t('share.csv.maxDepth', { unit: depthUnit }), t('share.csv.duration'), t('share.csv.gases'), t('share.csv.waterTemperature', { unit: tempUnit })]),
    line([
      String(dive.date).slice(0, 10),
      String(dive.date).slice(11, 16),
      dive.site ?? '',
      depthOf(dive.maxDepthMm, prefs),
      plain(dive.durationSeconds / 60, 2),
      gases,
      temperatureOf(dive.waterTempMk, prefs),
    ]),
    '',
    line([t('share.csv.sampleTime'), t('share.csv.depth', { unit: depthUnit }), t('share.csv.temperature', { unit: tempUnit })]),
  ];
  const { timeSeconds, depthMm, temperatureMk } = dive.samples;
  timeSeconds.forEach((s, i) => rows.push(line([s, depthOf(depthMm[i] ?? 0, prefs), temperatureMk ? temperatureOf(temperatureMk[i] ?? 0, prefs) : ''])));
  return `﻿${rows.join('\r\n')}\r\n`;
}

// --- Photos and videos ----------------------------------------------------------------------------------------------

const MEDIA_EXTENSIONS = /** @type {Record<string, string>} */ ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/heif': 'heif', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/x-m4v': 'm4v' });

/**
 * The objects of a dive's photos and videos to put in its file: each original and each thumbnail, once, named by its hash
 * (« <hash>.jpg »): the import keeps them under the hash of their content, the same.
 * @param {FileStore} store @param {{ date: string, benthicId?: string }} dive
 * @returns {Promise<{ hash: string, mime: string, size: number, name: string, thumb: boolean }[]>}
 */
export async function diveMediaObjects(store, dive) {
  /** @type {Map<string, { hash: string, mime: string, size: number, name: string, thumb: boolean }>} */
  const out = new Map();
  for (const item of itemsOf(await store.read(mediaPathOf(diveKeyOf(dive))))) {
    if (!out.has(item.hash)) out.set(item.hash, { hash: item.hash, mime: item.mime, size: Number(item.size) || 0, name: `${item.hash}.${MEDIA_EXTENSIONS[item.mime] ?? 'bin'}`, thumb: false });
    if (item.thumb && !out.has(item.thumb)) out.set(item.thumb, { hash: item.thumb, mime: 'image/jpeg', size: 0, name: `${item.thumb}.jpg`, thumb: true });
  }
  return [...out.values()];
}
