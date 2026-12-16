// SPDX-License-Identifier: GPL-2.0
// « Partager le site », « Fichier » (task 2026-12-08-555): one site as a file of another program. Pure text, no DOM, so
// that the tests run in Node; the file is written and shared by lib/site-share.js.
//   - UDDF: the site as a <divesite> entry, laid out as Subsurface's uddf-export.xslt writes it (name, geography with
//     location, latitude and longitude, notes), with the address and the depths of its dives; read back by readUddfSites;
//   - GPX: one waypoint (lib/site-gpx.js, the desktop's « Exporter le site (.gpx) »);
//   - KML: one placemark;
//   - CSV: a header row and one row, UTF-8;
//   - GeoJSON: a FeatureCollection with one Point feature, the CSV's columns as its properties.
// The QR code carries the site as Subsurface's <divesites> document (lib/shared-file.js), which the receiver merges as a
// shared sites file.
import { siteGpx, siteFileName } from './site-gpx.js';
import { readSites, siteXml } from './shared-file.js';
export { isUddfSitesOnly, readUddfSites } from './site-uddf.js';

/**
 * The site as the files write it.
 * @typedef {{ uuid: number, name: string, hasLocation: boolean, latUdeg: number, lonUdeg: number, description: string,
 *   notes: string, country: string, region: string, city: string, shallowestMm: number, deepestMm: number, dives: number }} ExportSite
 * shallowestMm, deepestMm: the shallowest and the deepest maximum depth of its dives; 0 without a dive.
 */

/** @typedef {'uddf'|'gpx'|'kml'|'csv'|'geojson'} SiteFormat */

/**
 * The rows of « Choisir le format », in order. `map`: the format is only a position on a map, so it needs coordinates.
 * @type {{ id: SiteFormat, mime: string, map: boolean }[]}
 */
export const SITE_FORMATS = [
  { id: 'uddf', mime: 'application/xml', map: false },
  { id: 'gpx', mime: 'application/gpx+xml', map: true },
  { id: 'kml', mime: 'application/vnd.google-earth.kml+xml', map: true },
  { id: 'csv', mime: 'text/csv', map: false },
  { id: 'geojson', mime: 'application/geo+json', map: true },
];

/** @param {string} text */
const escapeXml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** @param {number} udeg */
const degrees = (udeg) => (udeg / 1e6).toFixed(6);

/**
 * The site of the core (siteQuery), as the files write it.
 * @param {import('benthic-core').SiteDetail} site
 * @returns {ExportSite}
 */
export function exportSite(site) {
  const depths = site.diveList.map((d) => d.maxDepthMm).filter((mm) => mm > 0);
  return {
    uuid: site.uuid,
    name: site.name ?? '',
    hasLocation: !!site.hasLocation,
    latUdeg: site.latUdeg,
    lonUdeg: site.lonUdeg,
    description: site.description ?? '',
    notes: site.notes ?? '',
    country: site.country || site.countryTaxonomy?.value || '',
    region: site.region?.value ?? '',
    city: site.city?.value ?? '',
    shallowestMm: depths.length ? Math.min(...depths) : 0,
    deepestMm: depths.length ? Math.max(...depths) : 0,
    dives: site.diveList.length,
  };
}

/** Description and notes as one text, as a map program shows one description. @param {ExportSite} site */
const fullText = (site) => [site.description, site.notes].map((s) => (s ?? '').trim()).filter(Boolean).join('\n\n');

/**
 * The depth columns' unit and value: the diver's depth unit, one decimal.
 * @param {number} mm @param {'m'|'ft'} unit
 */
const depthIn = (mm, unit) => (mm ? (unit === 'ft' ? mm / 304.8 : mm / 1000).toFixed(1) : '');

/** @param {ExportSite} site @param {'m'|'ft'} unit @returns {[string, string][]} column name and value */
function columns(site, unit) {
  return [
    ['name', site.name],
    ['latitude', site.hasLocation ? degrees(site.latUdeg) : ''],
    ['longitude', site.hasLocation ? degrees(site.lonUdeg) : ''],
    [`min_depth_${unit}`, depthIn(site.shallowestMm, unit)],
    [`max_depth_${unit}`, depthIn(site.deepestMm, unit)],
    ['country', site.country],
    ['notes', fullText(site)],
  ];
}

/** One CSV field (RFC 4180): quoted when it holds a comma, a quote or a line break. @param {string} value */
const csvField = (value) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/**
 * CSV: a header row, then the site's row; UTF-8 with a byte order mark (a spreadsheet then reads the accents), CRLF.
 * @param {ExportSite} site @param {'m'|'ft'} [unit] the diver's depth unit
 */
export function siteCsv(site, unit = 'm') {
  const cols = columns(site, unit);
  return `﻿${cols.map(([k]) => csvField(k)).join(',')}\r\n${cols.map(([, v]) => csvField(v)).join(',')}\r\n`;
}

/**
 * GeoJSON (RFC 7946): one Point feature, longitude first; the CSV's columns as its properties (numbers as numbers).
 * Null when the site has no coordinates.
 * @param {ExportSite} site @param {'m'|'ft'} [unit]
 */
export function siteGeoJson(site, unit = 'm') {
  if (!site.hasLocation) return null;
  /** @type {Record<string, string|number>} */
  const properties = {};
  for (const [k, v] of columns(site, unit)) {
    if (k === 'latitude' || k === 'longitude' || v === '') continue;
    properties[k] = k.startsWith('min_depth') || k.startsWith('max_depth') ? Number(v) : v;
  }
  const feature = {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Number(degrees(site.lonUdeg)), Number(degrees(site.latUdeg))] },
    properties,
  };
  return `${JSON.stringify({ type: 'FeatureCollection', features: [feature] }, null, 2)}\n`;
}

/** KML 2.2: one placemark. Null when the site has no coordinates. @param {ExportSite} site */
export function siteKml(site) {
  if (!site.hasLocation) return null;
  const text = fullText(site);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '  <Document>',
    `    <name>${escapeXml(site.name)}</name>`,
    '    <Placemark>',
    `      <name>${escapeXml(site.name)}</name>`,
    ...(text ? [`      <description>${escapeXml(text)}</description>`] : []),
    `      <Point><coordinates>${degrees(site.lonUdeg)},${degrees(site.latUdeg)},0</coordinates></Point>`,
    '    </Placemark>',
    '  </Document>',
    '</kml>',
    '',
  ].join('\n');
}

/** UDDF ids: the site's uuid in hex, as Subsurface writes it, after « site- » (an XML id starts with a letter). @param {number} uuid */
const uddfId = (uuid) => `site-${(uuid >>> 0).toString(16).padStart(8, '0')}`;

/**
 * UDDF 3.2: the site in <divesite>, as Subsurface's uddf-export.xslt writes a site (one divebase, then the site), with its
 * address and the depths of its dives (metres, the format's unit). Description and notes go in its notes.
 * @param {ExportSite} site @param {Date} [now]
 */
export function siteUddf(site, now = new Date()) {
  const address = [
    ['city', site.city],
    ['province', site.region],
    ['country', site.country],
  ].filter(([, v]) => v);
  const paras = [site.description, site.notes].map((s) => (s ?? '').trim()).filter(Boolean);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<uddf version="3.2.0" xmlns="http://www.streit.cc/uddf/3.2/">',
    '  <generator>',
    '    <name>Benthic</name>',
    '    <type>logbook</type>',
    `    <datetime>${now.toISOString().slice(0, 19)}</datetime>`,
    '  </generator>',
    '  <divesite>',
    '    <divebase id="allbase">',
    '      <name>Benthic</name>',
    '    </divebase>',
    `    <site id="${uddfId(site.uuid)}">`,
    `      <name>${escapeXml(site.name)}</name>`,
    '      <geography>',
    `        <location>${escapeXml(site.name)}</location>`,
    ...(address.length ? ['        <address>', ...address.map(([k, v]) => `          <${k}>${escapeXml(v)}</${k}>`), '        </address>'] : []),
    ...(site.hasLocation ? [`        <latitude>${degrees(site.latUdeg)}</latitude>`, `        <longitude>${degrees(site.lonUdeg)}</longitude>`] : []),
    '      </geography>',
    ...(site.deepestMm
      ? ['      <sitedata>', `        <maximumdepth>${(site.deepestMm / 1000).toFixed(1)}</maximumdepth>`, `        <minimumdepth>${(site.shallowestMm / 1000).toFixed(1)}</minimumdepth>`, '      </sitedata>']
      : []),
    ...(paras.length ? ['      <notes>', ...paras.map((p) => `        <para>${escapeXml(p)}</para>`), '      </notes>'] : []),
    '    </site>',
    '  </divesite>',
    '</uddf>',
    '',
  ].join('\n');
}

/**
 * The file of one format: its text, name and type. Null for a map format when the site has no coordinates.
 * @param {ExportSite} site @param {SiteFormat} format @param {'m'|'ft'} [unit] the diver's depth unit (CSV, GeoJSON)
 * @returns {{ text: string, name: string, mime: string }|null}
 */
export function siteFile(site, format, unit = 'm') {
  const entry = SITE_FORMATS.find((f) => f.id === format);
  if (!entry || (entry.map && !site.hasLocation)) return null;
  const text =
    format === 'uddf' ? siteUddf(site) : format === 'gpx' ? siteGpx(site) : format === 'kml' ? siteKml(site) : format === 'csv' ? siteCsv(site, unit) : siteGeoJson(site, unit);
  return text === null ? null : { text, name: siteFileName(site.name, 'site', format), mime: entry.mime };
}

// --- The QR code (lib/qr-transfer.js, kind "s") ---

/**
 * The site as Subsurface's dive sites document (the format of a shared sites file, lib/shared-file.js).
 * @param {ExportSite} site
 */
export function siteTransferXml(site) {
  const { uuid, name, hasLocation, latUdeg, lonUdeg, description, notes, country, region, city } = site;
  return `<divesites program='benthic' version='3'>\n${siteXml({ uuid, name, hasLocation, latUdeg, lonUdeg, description, notes, country, region, city })}</divesites>\n`;
}

/**
 * The sites of a received QR code (kind "s"); empty when it holds none.
 * @param {string} xml
 */
export const readTransferSites = (xml) => (/<divesites[\s>]/.test(xml) ? readSites(xml) : []);
