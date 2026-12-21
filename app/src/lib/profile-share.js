// @ts-check
// « Partager » of the full-screen profile (task 2026-12-21-638, bureau-profil-plein-ecran): « PDF », the chart as it shows
// (its time window and layers) and the values at the cursor on a page; « Image », the chart as a WebP picture. Through the
// system's share sheet on a phone or a tablet, the save dialog on the desktop, as the dive's « Fiche PDF » (share.js).
import { Share } from '@capacitor/share';
import { BenthicCore } from 'benthic-core';
import { desktopBridge, esc, letterPaper, profilePicture, standaloneSvg } from './share.js';
import { currentLocale, t } from './i18n.js';

/**
 * The file's name: « Benthic-profil-5-2014-04-02.webp » (no number: « Benthic-profil-2014-04-02.pdf »).
 * @param {string} prefix share.profileFilePrefix
 * @param {number|null|undefined} number the dive's number
 * @param {string} date the dive's date, ISO
 * @param {string} ext
 */
export function profileFileName(prefix, number, date, ext) {
  return `${prefix}${number ? `-${number}` : ''}-${date.slice(0, 10)}.${ext}`;
}

/**
 * The page of « PDF »: the title, the chart, then the values at the cursor, one per line.
 * @param {string} title « Nº 5 · Lake Coleridge · profil »
 * @param {string} svg the chart, standalone SVG markup
 * @param {string[]} values « 30 min 00 s », « Profondeur 101 ft »…
 * @param {string} lang
 */
export function profileSheetHtml(title, svg, values, lang) {
  return `<!DOCTYPE html><html lang="${esc(lang)}"><head><meta charset="utf-8"><style>
body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1F2124; margin: 0; }
h1 { font-size: 18px; margin: 0 0 12px; }
svg { width: 100%; height: auto; display: block; }
ul { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 20px; font-size: 13px; font-variant-numeric: tabular-nums; }
</style></head><body><h1>${esc(title)}</h1>${svg}${values.length ? `<ul>${values.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>` : ''}</body></html>`;
}

/**
 * A data URL's type and its base64 part.
 * @param {string} url
 * @returns {{ mime: string, base64: string }}
 */
export function splitDataUrl(url) {
  const m = /^data:([^;,]+)[^,]*,(.*)$/s.exec(url);
  return m ? { mime: m[1], base64: m[2] } : { mime: '', base64: '' };
}

/**
 * Hands a written file over: the save dialog on the desktop, else the system's share sheet.
 * @param {string} uri @param {string} name @param {string} mime @param {string} title
 */
async function deliver(uri, name, mime, title) {
  if (desktopBridge()) {
    await desktopBridge().saveAs({ path: uri, name });
    return;
  }
  await BenthicCore.grantShareFile({ uri, mime });
  await Share.share({ title, files: [uri], dialogTitle: t('share.title') });
}

/**
 * « PDF »: the chart and the values on a page.
 * @param {{ svg: SVGSVGElement, title: string, values: string[], number?: number|null, date: string }} o
 */
export async function shareProfilePdf(o) {
  const name = profileFileName(t('share.profileFilePrefix'), o.number, o.date, 'pdf');
  const html = profileSheetHtml(o.title, new XMLSerializer().serializeToString(standaloneSvg(o.svg)), o.values, currentLocale());
  const { uri } = await BenthicCore.htmlToPdf({ html, name, letter: letterPaper() });
  await deliver(uri, name, 'application/pdf', o.title);
}

/**
 * « Image »: the chart as a WebP picture (a PNG where the web view cannot write WebP: iOS's).
 * @param {{ svg: SVGSVGElement, title: string, number?: number|null, date: string }} o
 */
export async function shareProfileImage(o) {
  const { mime, base64 } = splitDataUrl(await profilePicture(o.svg, 2, 'image/webp'));
  const webp = mime === 'image/webp';
  const name = profileFileName(t('share.profileFilePrefix'), o.number, o.date, webp ? 'webp' : 'png');
  const { uri } = await BenthicCore.writeShareFile({ name, base64 });
  await deliver(uri, name, webp ? 'image/webp' : 'image/png', o.title);
}
