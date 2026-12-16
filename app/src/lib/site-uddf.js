// SPDX-License-Identifier: GPL-2.0
// A UDDF file that holds dive sites and no dive (a site shared by « Partager le site », « Fichier », UDDF; task
// 2026-12-08-555): Subsurface's UDDF import (uddf.xslt) reads a site only through the dives that use it, so such a file is
// read here and its sites merged as a shared sites file (lib/shared-file.js). Pure text, no DOM.

/** @param {string} text */
const unescapeXml = (text) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, code) => {
    const c = String(code).toLowerCase();
    const named = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[c];
    if (named) return named;
    const n = c.startsWith('#x') ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
    return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
  });

/** The text of the first element `name` (any namespace prefix) in `xml`, '' when none. @param {string} xml @param {string} name */
function textOf(xml, name) {
  const m = new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${name}>`).exec(xml);
  return m ? unescapeXml(m[1].replace(/<[^>]*>/g, '')).trim() : '';
}

/**
 * Whether a document is a UDDF file with dive sites and no dive.
 * @param {string} text
 */
export function isUddfSitesOnly(text) {
  return /<(?:\w+:)?uddf[\s>]/.test(text) && /<(?:\w+:)?divesite[\s>]/.test(text) && /<(?:\w+:)?site[\s>]/.test(text) && !/<(?:\w+:)?dive[\s>]/.test(text);
}

/**
 * The sites of a UDDF file, as lib/shared-file.js merges them: name, position, notes, country, region, city. The uuid
 * is the site's id when it is one Benthic (« site-» and 8 hex digits) or Subsurface (8 hex digits) wrote, else 0 (a site
 * of another program, matched by name and position only).
 * @param {string} text
 * @returns {import('./shared-file.js').SharedSite[]}
 */
export function readUddfSites(text) {
  const block = /<(?:\w+:)?divesite[\s>][\s\S]*?<\/(?:\w+:)?divesite>/.exec(text)?.[0] ?? '';
  /** @type {import('./shared-file.js').SharedSite[]} */
  const sites = [];
  for (const m of block.matchAll(/<(?:\w+:)?site\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?site>/g)) {
    const id = /\bid\s*=\s*["']([^"']*)["']/.exec(m[1])?.[1] ?? '';
    const body = m[2];
    const geography = /<(?:\w+:)?geography[\s>][\s\S]*?<\/(?:\w+:)?geography>/.exec(body)?.[0] ?? '';
    const lat = parseFloat(textOf(geography, 'latitude'));
    const lon = parseFloat(textOf(geography, 'longitude'));
    const hasLocation = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    const notesBlock = /<(?:\w+:)?notes[\s>][\s\S]*?<\/(?:\w+:)?notes>/.exec(body)?.[0] ?? '';
    const paras = [...notesBlock.matchAll(/<(?:\w+:)?para(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?para>/g)].map((p) => unescapeXml(p[1]).trim()).filter(Boolean);
    const name = textOf(body, 'name') || textOf(geography, 'location');
    if (!name && !hasLocation) continue;
    sites.push({
      uuid: /^(?:site-)?[0-9a-f]{8}$/i.test(id) ? parseInt(id.replace(/^site-/i, ''), 16) : 0,
      name,
      hasLocation,
      latUdeg: hasLocation ? Math.round(lat * 1e6) : 0,
      lonUdeg: hasLocation ? Math.round(lon * 1e6) : 0,
      description: '',
      notes: paras.length ? paras.join('\n\n') : textOf(notesBlock, 'notes'),
      country: textOf(geography, 'country'),
      region: textOf(geography, 'province'),
      city: textOf(geography, 'city'),
    });
  }
  return sites;
}
