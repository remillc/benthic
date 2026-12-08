// SPDX-License-Identifier: GPL-2.0
// « Exporter le site (.gpx) » (desktop Sites, task 2026-11-29-437): one site as a GPX 1.1 file with one waypoint, which
// a map or a GPS app opens. Pure text; the file is written and saved by the caller.

/** @param {string} text */
const escapeXml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The GPX text of a site that has a position.
 * @param {{ name: string, latUdeg: number, lonUdeg: number, description?: string, notes?: string }} site
 * @returns {string}
 */
export function siteGpx(site) {
  const lat = (site.latUdeg / 1e6).toFixed(6);
  const lon = (site.lonUdeg / 1e6).toFixed(6);
  const text = [site.description, site.notes].map((s) => (s ?? '').trim()).filter(Boolean).join('\n\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Benthic" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <wpt lat="${lat}" lon="${lon}">`,
    `    <name>${escapeXml(site.name)}</name>`,
    ...(text ? [`    <desc>${escapeXml(text)}</desc>`] : []),
    '  </wpt>',
    '</gpx>',
    '',
  ].join('\n');
}

/** A file name from the site's name: letters and digits kept, the rest a dash. @param {string} name @param {string} fallback */
export function siteGpxName(name, fallback) {
  return siteFileName(name, fallback, 'gpx');
}

/**
 * A site's file name, in every format (« Partager le site », task 2026-12-08-555): the name without accents, in lower
 * case, letters and digits kept and the rest a dash, then the format's extension.
 * @param {string} name @param {string} fallback when nothing is left of the name @param {string} ext without the dot
 */
export function siteFileName(name, fallback, ext) {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || fallback}.${ext}`;
}
