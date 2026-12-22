// @ts-check
// A `.benthic` file opened from the system (task 2026-12-11-572: a double click, « Open with », a drop on the desktop window;
// « Open with Benthic » or a share on a phone and a tablet), the pure part: what the dialog offers for the open logbook, what
// each choice imports, the rows and the texts that depend on the file. The screen is components/BenthicOpenDialog.svelte, its
// state lib/benthic-open.svelte.js; the engine lib/benthic-import.js. node:test checks this file (tests/app/benthic-open.test.mjs).
import { sizeText } from './benthic-import-text.js';

/** @typedef {(key: string, params?: Record<string, string|number>) => string} T */

/**
 * What « Remplacer » is for the open logbook: allowed, or greyed with its reason. Only a logbook of this device (or of this
 * desktop window, a file) is replaced from a file; the Benthic+ logbook (`server`) and a Subsurface cloud or git logbook
 * (`account`) are not (replaceEligibility, lib/replace-logbook.js).
 * @param {'ok'|'server'|'account'} eligibility
 * @returns {{ allowed: boolean, lockKey: string }} `lockKey`: the line under the greyed row, empty when allowed
 */
export function replaceState(eligibility) {
  if (eligibility === 'server') return { allowed: false, lockKey: 'openBenthic.replaceLockedServer' };
  if (eligibility === 'account') return { allowed: false, lockKey: 'openBenthic.replaceLockedAccount' };
  return { allowed: true, lockKey: '' };
}

/**
 * The options of the engine (importBenthic) for a choice. Without Benthic+ only the dives and the sites are imported: the file's
 * Benthic data and its photos and videos are verified and left out, whatever the choice.
 * @param {'add'|'replace'} choice
 * @param {boolean} plus the diver has Benthic+ (Benthic Desktop on the desktop does not)
 * @returns {{ mode: 'add'|'replace', logbookOnly: boolean, withMedia: boolean }}
 */
export function importOptions(choice, plus) {
  return { mode: choice === 'replace' ? 'replace' : 'add', logbookOnly: !plus, withMedia: plus };
}

/**
 * The rows of « Ce qui est ajouté » (the confirmation of « Ajouter »): each part of the file and what happens to it. Without
 * Benthic+, the dives and the sites only.
 * @param {import('./benthic-import.js').Counts} counts
 * @param {boolean} plus
 * @param {T} t
 * @param {(n: number) => string} [format]
 * @returns {{ key: 'dives'|'equipment'|'profile'|'media', title: string, text: string }[]}
 */
export function addRows(counts, plus, t, format = (n) => String(n)) {
  /** @type {{ key: 'dives'|'equipment'|'profile'|'media', title: string, text: string }[]} */
  const rows = [];
  if (counts.dives > 0) {
    const dives = t('welcomeSteps.summaryDives', { n: counts.dives });
    const title = counts.sites ? t('benthicImport.rowDivesSites', { dives, sites: t('welcomeSteps.summarySites', { n: counts.sites }) }) : dives;
    rows.push({ key: 'dives', title, text: t('openBenthic.addDives') });
  }
  if (!plus) return rows;
  if (counts.gear || counts.kits || counts.maintenance) rows.push({ key: 'equipment', title: t('benthicImport.rowEquipment'), text: t('openBenthic.addEquipment') });
  if (counts.certifications || counts.documents) rows.push({ key: 'profile', title: t('openBenthic.addCertsTitle'), text: t('openBenthic.addCerts') });
  if (counts.media > 0) rows.push({ key: 'media', title: t('benthicImport.rowMedia'), text: t('openBenthic.addMedia', { size: sizeText(counts.mediaBytes, t, format) }) });
  return rows;
}

/**
 * The text of « Remplacer « Mon carnet » ? »: what leaves the device (or this computer). Without Benthic+ the dives and the
 * sites only.
 * @param {{ logbook: string, dives: number, plus: boolean, desktop: boolean }} o
 * @param {T} t
 */
export function replaceConfirmText({ logbook, dives, plus, desktop }, t) {
  const key = `openBenthic.replaceConfirm${plus ? '' : 'Free'}${desktop ? 'Desktop' : ''}`;
  return t(key, { logbook, n: dives });
}

/**
 * What is wrong with a file that cannot be opened, as the error sheet says it: incomplete or damaged (the usual case: a download
 * that stopped), written by a newer version, or not a Benthic file at all.
 * @param {unknown} error a BenthicImportError (its `code`), or anything else
 * @returns {'damaged'|'tooNew'|'notBenthic'}
 */
export function errorKind(error) {
  const code = /** @type {any} */ (error)?.code;
  if (code === 'TOO_NEW') return 'tooNew';
  if (code === 'NOT_BENTHIC') return 'notBenthic';
  return 'damaged';
}

/**
 * @typedef {Object} DiveSummary one dive shared as a file, as its card shows it
 * @property {number|null} number
 * @property {string} site the site's name, and its country when the file has one
 * @property {string} date ISO local date and time (« 2014-04-02T10:00:00 »), or ''
 * @property {number|null} maxDepthMm
 * @property {number|null} durationS
 */

/** A dive's duration as Subsurface writes it: « 78:00 min ». @param {string} text */
const seconds = (text) => {
  const m = /^\s*(\d+):(\d{2})/.exec(text || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** A depth as Subsurface writes it: « 39.0 m ». @param {string} text */
const millimetres = (text) => {
  const m = /^\s*([\d.]+)\s*m\b/.exec(text || '');
  return m ? Math.round(Number(m[1]) * 1000) : null;
};

/** The value of an attribute in a start tag. @param {string} tag @param {string} name */
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:'([^']*)'|"([^"]*)")`).exec(tag);
  const v = m ? (m[1] ?? m[2]) : '';
  return v.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
};

/**
 * The card of a dive file (« N° 5 · Lake Coleridge, Nouvelle-Zélande », its day, its depth and its time), read from the file's
 * logbook (one dive, in Subsurface's XML: small). Fields the file does not have stay empty.
 * @param {string} xml
 * @returns {DiveSummary}
 */
export function diveSummary(xml) {
  const tag = /<dive\s[^>]*>/.exec(xml)?.[0] ?? '';
  const number = Number(attr(tag, 'number'));
  const day = attr(tag, 'date');
  const time = attr(tag, 'time');
  let maxDepthMm = null;
  const depth = /<depth\s[^>]*max\s*=\s*['"]([^'"]*)['"]/.exec(xml);
  if (depth) maxDepthMm = millimetres(depth[1]);
  let site = '';
  const siteId = attr(tag, 'divesiteid');
  if (siteId) {
    const block = new RegExp(`<site\\s[^>]*uuid\\s*=\\s*['"]\\s*${siteId.trim()}\\s*['"][^>]*>([\\s\\S]*?)</site>|<site\\s[^>]*uuid\\s*=\\s*['"]\\s*${siteId.trim()}\\s*['"][^>]*/>`).exec(xml);
    if (block) {
      const open = /<site\s[^>]*>/.exec(block[0])?.[0] ?? block[0];
      const name = attr(open, 'name');
      // The country is the site's geographic entry of category 2 (Subsurface's taxonomy).
      const country = /<geo\s[^>]*cat\s*=\s*['"]2['"][^>]*>/.exec(block[1] ?? '');
      site = [name, country ? attr(country[0], 'value') : ''].filter(Boolean).join(', ');
    }
  }
  return {
    number: Number.isFinite(number) && number > 0 ? number : null,
    site,
    date: /^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day}T${/^\d{2}:\d{2}(:\d{2})?$/.test(time) ? (time.length === 5 ? `${time}:00` : time) : '00:00:00'}` : '',
    maxDepthMm,
    durationS: seconds(attr(tag, 'duration')),
  };
}

/** The number of photos and videos a dive file's lists (`benthic/media/*.json`) name. @param {unknown[]} lists */
export function listedMedia(lists) {
  let n = 0;
  for (const list of lists) {
    const items = /** @type {any} */ (list)?.items ?? /** @type {any} */ (list)?.media;
    if (Array.isArray(items)) n += items.length;
  }
  return n;
}

/**
 * The steps of the progress (`*-progres`) and where each stands: « Vérification du fichier », « Plongées et sites », the equipment
 * and the certifications, the photos and videos. A part the run does not bring is not listed. While the engine writes, the last
 * step stays current.
 * @param {'verify'|'logbook'|'data'|'media'|'write'} phase
 * @param {{ dives: boolean, data: boolean, media: boolean }} has
 * @returns {{ key: 'verify'|'logbook'|'data'|'media', state: 'done'|'current'|'waiting' }[]}
 */
export function openSteps(phase, has) {
  const order = ['verify', 'logbook', 'data', 'media', 'write'];
  const at = order.indexOf(phase);
  /** @type {('verify'|'logbook'|'data'|'media')[]} */
  const keys = ['verify'];
  if (has.dives) keys.push('logbook');
  if (has.data) keys.push('data');
  if (has.media) keys.push('media');
  return keys.map((key, i) => {
    if (phase === 'write' && i === keys.length - 1) return { key, state: 'current' };
    const index = order.indexOf(key);
    return { key, state: index < at ? 'done' : index === at ? 'current' : 'waiting' };
  });
}

/** Whether the file holds Benthic data the equipment step imports. @param {import('./benthic-import.js').Counts} counts */
export const hasBenthicData = (counts) => !!(counts.gear || counts.kits || counts.maintenance || counts.certifications || counts.documents || counts.profile);
