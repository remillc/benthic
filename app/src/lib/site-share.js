// @ts-check
// « Partager le site » (task 2026-12-08-555; mock-ups android-tablette-site-partage-paysage and
// android-tablette-site-partage-fichier-paysage): a one-page PDF sheet, the QR code, or a file of another program
// (lib/site-files.js). The phone and the tablet hand the file to the system's share sheet; the desktop saves it where the
// diver chooses, as its other exports do.
import { Share } from '@capacitor/share';
import { BenthicCore } from 'benthic-core';
import { formatDepth, formatDuration, formatFullDate, formatInstantDate } from './format.js';
import { currentLocale, t } from './i18n.js';
import { desktopApp } from './layout.svelte.js';
import { letterPaper } from './share.js';
import { formatCoordinates } from './sites.svelte.js';
import { exportSite, siteFile, siteTransferXml } from './site-files.js';
import { siteFileName } from './site-gpx.js';
import { encodeTransfer } from './qr-transfer.js';
import { loadSiteMap } from './site-image.js';

/** @typedef {import('benthic-core').SiteDetail} SiteDetail */
/** @typedef {import('benthic-core').Prefs} Prefs */

/** @param {string} s */
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** The sheet's subtitle, « Cap-de-Bon-Désir · 48.2500, -69.5700 »; the name alone without coordinates. @param {SiteDetail} site */
export function siteShareSubtitle(site) {
  const name = site.name || t('sites.noName');
  return site.hasLocation ? `${name} · ${formatCoordinates(site.latUdeg, site.lonUdeg)}` : name;
}

/**
 * The depths line of the sheet: the shallowest and the deepest maximum depth of its dives, '' without a dive.
 * @param {SiteDetail} site @param {Prefs} prefs
 */
export function siteDepths(site, prefs) {
  const { shallowestMm, deepestMm } = exportSite(site);
  if (!deepestMm) return '';
  return shallowestMm === deepestMm ? formatDepth(deepestMm, prefs) : t('siteShare.depthRange', { min: formatDepth(shallowestMm, prefs), max: formatDepth(deepestMm, prefs) });
}

/**
 * The site sheet as HTML, the dive sheet's look (lib/share.js): name and place, the map with the site's pin when one
 * could be drawn, the coordinates, depths, description and notes, then its dives, the latest first.
 * @param {SiteDetail} site @param {Prefs} prefs @param {string} [map] a data: URL of the map picture, centred on the site
 */
export function siteSheetHtml(site, prefs, map = '') {
  const place = [site.city?.value, site.region?.value, site.country || site.countryTaxonomy?.value].filter(Boolean).join(', ');
  const facts = [
    [t('sites.coordinates'), site.hasLocation ? formatCoordinates(site.latUdeg, site.lonUdeg) : t('siteShare.noCoordinates')],
    [t('siteShare.depths'), siteDepths(site, prefs)],
    [t('siteShare.dives'), t('sites.diveCount', { n: site.diveList.length })],
  ].filter(([, v]) => v);
  const dives = [...site.diveList].sort((a, b) => b.date.localeCompare(a.date));
  const created = formatInstantDate(new Date());
  return `<!DOCTYPE html><html lang="${esc(currentLocale())}"><head><meta charset="utf-8"><style>
@page { size: ${letterPaper() ? 'letter' : 'A4'}; margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: sans-serif; color: #1F2124; font-size: 10pt; line-height: 1.35; }
header { border-bottom: 1px solid #DADAD6; padding-bottom: 10px; }
.over { font-size: 10pt; color: #4B4A47; }
h1 { margin: 2px 0 2px; font-size: 22pt; line-height: 1.1; }
.place { color: #4B4A47; }
h2 { font-size: 11pt; margin: 14px 0 6px; }
.map { position: relative; margin-top: 12px; height: 62mm; overflow: hidden; border-radius: 4px; background: #ECECEA; }
.map img { width: 100%; height: 100%; object-fit: cover; display: block; }
.pin { position: absolute; left: 50%; top: 50%; width: 22px; height: 30px; margin: -30px 0 0 -11px; }
.credits { color: #4B4A47; font-size: 7.5pt; margin-top: 2px; }
.facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px 12px; margin: 10px 0 0; }
.kv { border-bottom: 1px solid #ECECEA; padding: 3px 0; } dt { color: #4B4A47; font-size: 8.5pt; } dd { margin: 0; font-weight: 600; }
.text { white-space: pre-wrap; }
table { width: 100%; border-collapse: collapse; } th { text-align: left; color: #4B4A47; font-weight: normal; font-size: 8.5pt; border-bottom: 1px solid #DADAD6; padding: 3px 4px; }
td { padding: 3px 4px; border-bottom: 1px solid #ECECEA; } td.n { font-variant-numeric: tabular-nums; }
footer { margin-top: 16px; border-top: 1px solid #DADAD6; padding-top: 6px; color: #4B4A47; font-size: 8.5pt; }
</style></head><body>
<header>
<div class="over">${esc(t('siteShare.sheetOver'))}</div>
<h1>${esc(site.name || t('sites.noName'))}</h1>
${place ? `<div class="place">${esc(place)}</div>` : ''}
</header>
${map ? `<div class="map"><img src="${esc(map)}" alt=""><svg class="pin" viewBox="0 0 22 30" aria-hidden="true"><path d="M11 29s-10-9-10-17a10 10 0 0 1 20 0c0 8-10 17-10 17z" fill="#1F5C99" stroke="#FFFFFF" stroke-width="2"/><circle cx="11" cy="12" r="3.5" fill="#FFFFFF"/></svg></div><div class="credits">${esc(t('sites.mapCredits'))}</div>` : ''}
<dl class="facts">${facts.map(([k, v]) => `<div class="kv"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
${site.description?.trim() ? `<h2>${esc(t('sites.description'))}</h2><div class="text">${esc(site.description.trim())}</div>` : ''}
${site.notes?.trim() ? `<h2>${esc(t('sites.notes'))}</h2><div class="text">${esc(site.notes.trim())}</div>` : ''}
<h2>${esc(t('sites.divesHere'))}</h2>
${dives.length ? `<table><thead><tr><th>${esc(t('siteShare.columnNumber'))}</th><th>${esc(t('siteShare.columnDate'))}</th><th>${esc(t('siteShare.columnDepth'))}</th><th>${esc(t('siteShare.columnDuration'))}</th></tr></thead><tbody>${dives
    .map((d) => `<tr><td class="n">${d.number ? esc(String(d.number)) : ''}</td><td>${esc(formatFullDate(d.date))}</td><td class="n">${d.maxDepthMm ? esc(formatDepth(d.maxDepthMm, prefs)) : ''}</td><td class="n">${d.durationSeconds ? esc(formatDuration(d.durationSeconds)) : ''}</td></tr>`)
    .join('')}</tbody></table>` : `<div>${esc(t('sites.noDive'))}</div>`}
<footer>${esc(t('share.footer', { date: created }))}</footer>
</body></html>`;
}

/** The map picture as a data: URL, '' when it cannot be had (offline and never drawn on this device). @param {SiteDetail} site */
async function mapPicture(site) {
  if (!site.hasLocation) return '';
  try {
    const url = await loadSiteMap(site.latUdeg, site.lonUdeg);
    try {
      const blob = await (await fetch(url)).blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (e) {
    console.info('Site sheet without its map', String(/** @type {any} */ (e)?.message ?? e));
    return '';
  }
}

/**
 * Hands a file of the share folder over: the system's share sheet, or on the desktop the save dialog.
 * @param {string} uri @param {string} name @param {string} mime @param {string} title
 */
async function deliver(uri, name, mime, title) {
  if (desktopApp) {
    await /** @type {any} */ (window).benthicDesktop.saveAs({ path: uri, name });
    return;
  }
  await BenthicCore.grantShareFile({ uri, mime });
  await Share.share({ title, files: [uri], dialogTitle: t('siteShare.title') });
}

/** « Fiche PDF ». @param {SiteDetail} site @param {Prefs} prefs */
export async function shareSitePdf(site, prefs) {
  const name = siteFileName(site.name, 'site', 'pdf');
  const { uri } = await BenthicCore.htmlToPdf({ html: siteSheetHtml(site, prefs, await mapPicture(site)), name, letter: letterPaper() });
  await deliver(uri, name, 'application/pdf', site.name || t('sites.noName'));
}

/** @param {string} text */
function base64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/**
 * « Choisir le format », one row: the file, then the share sheet.
 * @param {SiteDetail} site @param {import('./site-files.js').SiteFormat} format @param {Prefs} prefs
 */
export async function shareSiteFile(site, format, prefs) {
  const file = siteFile(exportSite(site), format, prefs.length === 'ft' ? 'ft' : 'm');
  if (!file) throw new Error('NO_COORDINATES');
  const { uri } = await BenthicCore.writeShareFile({ name: file.name, base64: base64Utf8(file.text) });
  await deliver(uri, file.name, file.mime, site.name || t('sites.noName'));
}

/** The QR code texts of a site (lib/qr-transfer.js, kind "s"). @param {SiteDetail} site @returns {Promise<string[]>} */
export async function siteTransfer(site) {
  const { chunks } = await encodeTransfer({ kind: 's', label: site.name || t('sites.noName'), xml: siteTransferXml(exportSite(site)) });
  return chunks;
}
