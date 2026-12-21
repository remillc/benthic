// @ts-check
// Sharing a dive (spec, section 4, "Dive detail", "Partager"): a one-page
// PDF sheet, or a short text with the profile image, through the system's
// share sheet. Everything is made on the device, without network: the sheet
// is HTML rendered to PDF by the system's print engine (htmlToPdf), the image
// is the profile chart drawn on a canvas.
import { Share } from '@capacitor/share';
import { useKey } from './cylinder-use.js';
import { BenthicCore } from 'benthic-core';
import {
  formatCylinderSize,
  formatDepth,
  formatDuration,
  formatFullDate,
  formatInstantDate,
  formatGas,
  formatGasLong,
  formatGasVolume,
  formatMixName,
  formatNumber,
  formatPressure,
  formatTemperature,
  formatTimeOfDay,
  formatWeight,
} from './format.js';
import { t, tIfExists, currentLocale, tValue } from './i18n.js';
import { deviceStore } from './device-store.js';
import { logbookExportName, localDay } from './logbook-name.js';
import { getLogbookName, settings } from './settings.svelte.js';
import { bottomVolumeKey, reserveLegendKey } from './reserve-factor.js';
import { visibleTags } from './weight-feedback.js';
import { diveComputerDeco } from './dc-data.js';

/** @typedef {import('benthic-core').DiveDetail} DiveDetail */
/** @typedef {import('benthic-core').Prefs} Prefs */

/** Properties copied from the page's styles into a standalone SVG. */
const SVG_STYLES = ['fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'font-size', 'font-family', 'font-weight', 'opacity', 'stop-color', 'fill-opacity', 'stroke-opacity', 'stroke-dasharray'];

/**
 * The profile chart as a standalone SVG: the classes and CSS variables of
 * the page resolved into attributes, so that it draws the same alone.
 * The gas band and the finger cursor of the screen are left out.
 * @param {SVGSVGElement} svg
 */
export function standaloneSvg(svg) {
  const copy = /** @type {SVGSVGElement} */ (svg.cloneNode(true));
  const from = [svg, ...svg.querySelectorAll('*')];
  const to = [copy, ...copy.querySelectorAll('*')];
  from.forEach((el, i) => {
    const style = getComputedStyle(el);
    const target = /** @type {SVGElement} */ (to[i]);
    for (const p of SVG_STYLES) {
      const v = style.getPropertyValue(p);
      if (v) target.style.setProperty(p, v);
    }
  });
  // The chart only: its height without the gas band below it.
  const band = copy.querySelector('.bc-dive-profile--gas rect');
  // The desktop's chart is drawn in a viewBox and scaled to its frame (task 2026-12-10-571): its drawing size is the viewBox's.
  const box = svg.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  const w = box ? String(box[2]) : (svg.getAttribute('width') ?? String(svg.clientWidth));
  const h = band ? String(Number(band.getAttribute('y')) - 2) : box ? String(box[3]) : (svg.getAttribute('height') ?? String(svg.clientHeight));
  for (const el of copy.querySelectorAll('.bc-dive-profile--gas, .bc-dive-profile--cursor, .bc-dive-profile--cursor-halo')) el.remove();
  for (const el of [copy, ...copy.querySelectorAll('*')]) el.removeAttribute('class');
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.style.removeProperty('height');
  copy.setAttribute('width', w);
  copy.setAttribute('height', h);
  copy.setAttribute('viewBox', `0 0 ${w} ${h}`);
  return copy;
}

/**
 * The profile chart as a PNG, base64, on a white or dark block.
 * @param {SVGSVGElement} svg
 * @param {number} [scale]
 */
export async function profilePng(svg, scale = 3) {
  return (await profilePicture(svg, scale, 'image/png')).split(',')[1];
}

/**
 * The profile chart as a picture on a white or dark block: its data URL, in `mime` when the web view can write it (a web
 * view that cannot write WebP gives a PNG: read the URL's type).
 * @param {SVGSVGElement} svg
 * @param {number} scale
 * @param {string} mime
 * @returns {Promise<string>}
 */
export async function profilePicture(svg, scale, mime) {
  const copy = standaloneSvg(svg);
  const w = Number(copy.getAttribute('width'));
  const h = Number(copy.getAttribute('height'));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    const pad = 12;
    canvas.width = (w + pad * 2) * scale;
    canvas.height = (h + pad * 2) * scale;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    ctx.fillStyle = getComputedStyle(svg).getPropertyValue('--bc-block').trim() || '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, pad * scale, pad * scale, w * scale, h * scale);
    return canvas.toDataURL(mime, 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The breathing gases of the dive, as the detail names them. @param {DiveDetail} dive */
function gases(dive) {
  const names = dive.cylinders.filter((c) => c.used).map((c) => formatGas(c.o2Permille, c.hePermille));
  return [...new Set(names)].join(', ');
}

/**
 * The short text shared with the image: site, date, maximum depth, duration,
 * gas, in the diver's units.
 * @param {DiveDetail} dive @param {Prefs} prefs
 */
export function summaryText(dive, prefs) {
  const title = [dive.number ? t('detail.number', { number: String(dive.number) }) : '', dive.site].filter(Boolean).join(' · ');
  const facts = [formatDepth(dive.maxDepthMm, prefs), formatDuration(dive.durationSeconds), gases(dive)].filter(Boolean).join(' · ');
  return [title, formatFullDate(dive.date), facts].filter(Boolean).join('\n');
}

/** File names: Benthic-plongee-5-2014-04-02.pdf. @param {DiveDetail} dive @param {string} ext */
function fileName(dive, ext) {
  const day = dive.date.slice(0, 10);
  return `${t('share.filePrefix')}${dive.number ? `-${dive.number}` : ''}-${day}.${ext}`;
}

/** The desktop's bridge (desktop/preload.cjs), on the desktop only. @returns {any} */
export const desktopBridge = () => /** @type {any} */ (globalThis).window?.benthicDesktop ?? null;

/**
 * "Résumé et image": the system's share sheet; on the desktop (bureau-partage.dc.html), the text and the profile image
 * copied to the clipboard. Resolves true when they were copied.
 * @param {DiveDetail} dive @param {Prefs} prefs @param {SVGSVGElement|null} svg @returns {Promise<boolean>}
 */
export async function shareSummary(dive, prefs, svg) {
  const text = summaryText(dive, prefs);
  const desktop = desktopBridge();
  if (desktop?.clipboard) {
    await desktop.clipboard.write({ text, png: svg ? await profilePng(svg) : '' });
    return true;
  }
  /** @type {string[]} */
  const files = [];
  if (svg) {
    const { uri } = await BenthicCore.writeShareFile({ name: fileName(dive, 'png'), base64: await profilePng(svg) });
    await BenthicCore.grantShareFile({ uri, mime: 'image/png' });
    files.push(uri);
  }
  await Share.share({ title: shareTitle(dive), text, files, dialogTitle: t('share.title') });
  return false;
}

/** The subject of a mail: the site, else "Plongée n° 5". @param {DiveDetail} dive */
export function shareTitle(dive) {
  return dive.site || (dive.number ? t('share.sheetNumber', { number: String(dive.number) }) : t('share.sheetDive'));
}

/**
 * The regions whose paper is US Letter (Unicode CLDR, paperSize "US-Letter");
 * A4 everywhere else.
 */
const LETTER_REGIONS = new Set(['US', 'CA', 'MX', 'BZ', 'CL', 'CO', 'CR', 'GT', 'NI', 'PA', 'PH', 'PR', 'SV', 'VE']);

/** Whether the device's region uses US Letter (from its language, e.g. fr-CA). */
export function regionUsesLetter() {
  let region = (navigator.language.split('-')[1] ?? '').toUpperCase();
  if (!region) {
    try {
      region = new Intl.Locale(navigator.language).maximize().region ?? '';
    } catch {
      region = '';
    }
  }
  return LETTER_REGIONS.has(region);
}

/**
 * The paper of every printable PDF (the dive sheet, the plan sheet, the water slate): the
 * setting (Settings, "Format du papier"), else the region's. True for US Letter.
 */
export function letterPaper() {
  return settings.paperSize === 'system' ? regionUsesLetter() : settings.paperSize === 'letter';
}

/** @param {string} s */
export const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** @param {number} n */
const stars = (n) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));

/**
 * The dive sheet as HTML (docs/mockups/partage-pdf-fiche.dc.html); rows
 * without a value are left out, as on screen.
 * The profile: the chart of the screen, or one drawn from the samples (a
 * string) when the dive is not shown. Anonymized (the logbook's export), the
 * people and the notes are left out, as Subsurface's anonymize option does.
 * The validations by a buddy or an instructor (task 2026-11-19-309) close the sheet; the anonymized export leaves them out
 * with the people.
 * @param {DiveDetail} dive @param {Prefs} prefs @param {SVGSVGElement|string|null} svg @param {boolean} [anonymize]
 * @param {import('./validation.js').ValidationItem[]} [validations] the confirmed ones
 * @param {string} [diverName] the diver's full name, in the header before « Plongée n° » (task 2026-11-19-312); '' leaves it out
 */
export function sheetHtml(dive, prefs, svg, anonymize = false, validations = [], diverName = '') {
  if (anonymize) {
    dive = { ...dive, guides: [], buddies: [], notes: '' };
    validations = [];
    diverName = '';
  }
  const validationRows = validations
    .filter((v) => !v.pending)
    .map((v) => {
      const role = (tIfExists(`validation.roles.${v.role}`) ?? v.role).toLocaleLowerCase(currentLocale());
      const detail = [tValue('validation.method', v.method), v.at ? formatInstantDate(new Date(v.at)) : '', v.instructorNumber].filter(Boolean).join(' · ');
      const image = v.signature ? `<img class="sig" src="${esc(v.signature)}" alt="">` : '';
      const modified = v.modified ? `<div class="modified">${esc(t('validation.modified'))}</div>` : '';
      return `<div class="validation"><div><b>${esc(t('validation.itemName', { name: v.name, role }))}</b><div class="legend">${esc(detail)}</div>${modified}</div>${image}</div>`;
    })
    .join('');
  const time = formatTimeOfDay(dive.date);
  const end = new Date(new Date(dive.date).getTime() + dive.durationSeconds * 1000);
  const endText = end.toLocaleTimeString(currentLocale(), { timeStyle: 'short' });
  const minWater = dive.waterTempMk ? formatTemperature(dive.waterTempMk, prefs) : '';
  const place = [dive.siteLocation.city, dive.siteLocation.region, dive.siteLocation.country].filter(Boolean).join(', ');
  const trip = dive.trip?.location ? t('detail.tripLine', { name: dive.trip.location }) : '';
  const figures = [
    [formatDepth(dive.maxDepthMm, prefs), t('detail.figureMaxDepth')],
    [formatDuration(dive.durationSeconds), t('detail.figureDuration')],
    minWater ? [minWater, t('detail.figureWaterMin')] : null,
  ].filter(Boolean);
  const facts = [
    [t('detail.entry'), time],
    [t('detail.exit'), endText],
    [t('detail.meanDepth'), dive.meanDepthMm ? formatDepth(dive.meanDepthMm, prefs) : ''],
    [t('detail.airTemperature'), dive.airTempMk ? formatTemperature(dive.airTempMk, prefs) : ''],
    [t('detail.water'), dive.waterType ? (tIfExists(`detail.waterTypes.${dive.waterType}`) ?? '') : ''],
    [t('detail.surfacePressure'), dive.surfacePressureMbar ? `${formatNumber(dive.surfacePressureMbar, 0)} mbar` : ''],
    [t('detail.mode'), tIfExists(`detail.modes.${dive.divemode}`) ?? dive.divemode],
    [t('detail.cns'), dive.cns ? `${dive.cns} %` : ''],
    [t('detail.otu'), dive.otu ? String(dive.otu) : ''],
  ]
    .map(([k, v]) => [k, v ?? ''])
    .filter(([, v]) => v);
  // The computer's own deco model and GF across the whole width, as on the sheet (task 2026-12-20-634, partage-pdf-fiche).
  const computerDeco = diveComputerDeco(dive);
  const cylinders = dive.cylinders.filter((c) => c.used || c.startMbar);
  const weightTotal = dive.weights.reduce((s, w) => s + w.grams, 0);
  const weights = dive.weights
    .filter((w) => w.grams)
    .map((w) => `${formatWeight(w.grams, prefs)}, ${(tIfExists(`detail.weightPlaces.${w.description}`) ?? w.description).toLocaleLowerCase()}`)
    .join(' ; ');
  const equipment = [
    [t('detail.suitRow'), dive.suit],
    [t('detail.weights'), weights || (weightTotal ? formatWeight(weightTotal, prefs) : '')],
    [t('detail.computer'), dive.diveComputers.map((c) => c.model).join(', ')],
  ].filter(([, v]) => v);
  const people = [
    [t('edit.guides'), dive.guides.join(', ')],
    [t('edit.buddies'), dive.buddies.join(', ')],
    [t('edit.tags'), visibleTags(dive.tags).join(', ')],
  ].filter(([, v]) => v);
  const conditions = [
    [t('edit.rating'), dive.rating ? stars(dive.rating) : ''],
    [t('detail.conditionNames.visibility'), dive.visibility ? stars(dive.visibility) : ''],
    ...['current', 'wavesize', 'surge', 'chill'].map((k) => [
      t(`detail.conditionNames.${k}`),
      /** @type {Record<string, number>} */ (dive.conditions ?? {})[k] ? stars(/** @type {Record<string, number>} */ (dive.conditions)[k]) : '',
    ]),
  ].filter(([, v]) => v);
  const profile = typeof svg === 'string' ? svg : svg ? new XMLSerializer().serializeToString(standaloneSvg(svg)) : '';
  const rows = (/** @type {(string|null)[][]} */ list) =>
    list.map(([k, v]) => `<div class="kv"><dt>${esc(k ?? '')}</dt><dd>${esc(v ?? '')}</dd></div>`).join('');
  const created = formatInstantDate(new Date());

  return `<!DOCTYPE html><html lang="${esc(currentLocale())}"><head><meta charset="utf-8"><style>
@page { size: ${letterPaper() ? 'letter' : 'A4'}; margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: sans-serif; color: #1F2124; font-size: 10pt; line-height: 1.35; }
header { display: flex; justify-content: space-between; gap: 16px; border-bottom: 1px solid #DADAD6; padding-bottom: 10px; }
.over { font-size: 10pt; color: #4B4A47; } .over b { color: #1F2124; }
h1 { margin: 2px 0 2px; font-size: 22pt; line-height: 1.1; }
.place { color: #4B4A47; }
.figures { display: flex; gap: 18px; text-align: right; }
.figure b { display: block; font-size: 16pt; } .figure span { color: #4B4A47; font-size: 9pt; }
h2 { font-size: 11pt; margin: 14px 0 6px; }
.legend { color: #4B4A47; font-size: 9pt; margin-top: 2px; }
svg { width: 78%; height: auto; display: block; }
.facts { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px 12px; margin: 0; }
.kv { border-bottom: 1px solid #ECECEA; padding: 3px 0; } .kv.wide { grid-column: 1 / -1; } dt { color: #4B4A47; font-size: 8.5pt; } dd { margin: 0; font-weight: 600; }
table { width: 100%; border-collapse: collapse; } th { text-align: left; color: #4B4A47; font-weight: normal; font-size: 8.5pt; border-bottom: 1px solid #DADAD6; padding: 3px 4px; }
td { padding: 3px 4px; border-bottom: 1px solid #ECECEA; } td.n { font-variant-numeric: tabular-nums; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 0 24px; }
.list { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; margin: 6px 0 0; }
.notes { white-space: pre-wrap; }
.validation { display: flex; justify-content: space-between; align-items: center; gap: 12px; border-bottom: 1px solid #ECECEA; padding: 4px 0; break-inside: avoid; } .sig { height: 34px; width: auto; border: 1px solid #DADAD6; border-radius: 3px; } .modified { color: #9C2B1A; font-size: 9pt; }
footer { margin-top: 16px; border-top: 1px solid #DADAD6; padding-top: 6px; color: #4B4A47; font-size: 8.5pt; }
</style></head><body>
<header><div>
<div class="over">${diverName ? `${esc(diverName)} · ` : ''}<b>${esc(dive.number ? t('share.sheetNumber', { number: String(dive.number) }) : t('share.sheetDive'))}</b> · ${esc(formatFullDate(dive.date))}</div>
<h1>${esc(dive.site || t('dive.siteNotSet'))}</h1>
<div class="place">${esc([place, trip].filter(Boolean).join(' · '))}</div>
</div><div class="figures">${figures.map((f) => `<div class="figure"><b>${esc(/** @type {string[]} */ (f)[0])}</b><span>${esc(/** @type {string[]} */ (f)[1])}</span></div>`).join('')}</div></header>
${profile ? `<h2>${esc(t('share.profile'))}</h2>${profile}<div class="legend">${esc(t(typeof svg !== 'string' && dive.samples.temperatureMk ? 'share.legendTemperature' : 'share.legend'))}</div>` : ''}
<dl class="facts" style="margin-top:10px">${rows(facts)}${computerDeco ? `<div class="kv wide"><dt>${esc(t('detail.computerDeco'))}</dt><dd>${esc(computerDeco)}</dd></div>` : ''}</dl>
${cylinders.length || equipment.length ? `<h2>${esc(t('detail.gasAndEquipment'))}</h2>` : ''}
${cylinders.length ? `<table><thead><tr><th>${esc(t('share.cylinder'))}</th><th>${esc(t('edit.size'))}</th><th>${esc(t('edit.use'))}</th><th>${esc(t('share.gas'))}</th><th>${esc(t('edit.start'))}</th><th>${esc(t('edit.end'))}</th></tr></thead><tbody>${cylinders
    .map(
      (c) =>
        `<tr><td>${esc(c.description && c.description !== 'unknown' ? c.description : '–')}</td><td class="n">${esc(formatCylinderSize(c.sizeMl, c.workingPressureMbar, prefs) ?? '')}</td><td>${esc(tIfExists(useKey(c.use, dive.divemode)) ?? c.use)}</td><td>${esc(formatGas(c.o2Permille, c.hePermille))}</td><td class="n">${c.startMbar ? esc(formatPressure(c.startMbar, prefs)) : ''}</td><td class="n">${c.endMbar ? esc(formatPressure(c.endMbar, prefs)) : ''}</td></tr>`,
    )
    .join('')}</tbody></table>` : ''}
${equipment.length ? `<dl class="list">${rows(equipment)}</dl>` : ''}
${people.length || conditions.length ? `<div class="two"><div>${people.length ? `<h2>${esc(t('detail.people'))}</h2><dl class="list" style="grid-template-columns:1fr">${rows(people)}</dl>` : ''}</div><div>${conditions.length ? `<h2>${esc(t('detail.conditions'))}</h2><dl class="list" style="grid-template-columns:1fr">${rows(conditions)}</dl>` : ''}</div></div>` : ''}
${dive.notes ? `<h2>${esc(t('detail.notes'))}</h2><div class="notes">${esc(dive.notes)}</div>` : ''}
${validationRows ? `<h2>${esc(t('validation.pdfSection'))}</h2>${validationRows}` : ''}
<footer>${esc(t('share.footer', { date: created }))}</footer>
</body></html>`;
}

/**
 * A dive's depth profile drawn from its samples, for a sheet whose dive is not
 * on screen: the water column from the surface to the depth line, a depth
 * scale on the left, minutes at the bottom.
 * @param {DiveDetail} dive @param {Prefs} prefs
 */
export function profileSvgFromSamples(dive, prefs) {
  const times = dive.samples.timeSeconds;
  const depths = dive.samples.depthMm;
  if (times.length < 2) return '';
  const W = 330, H = 150, L = 30, B = 22;
  const tMax = times[times.length - 1] || 1;
  const dMax = Math.max(1, ...depths);
  const x = (/** @type {number} */ s) => L + (s / tMax) * (W - L - 6);
  const y = (/** @type {number} */ mm) => 4 + (mm / dMax) * (H - B - 8);
  let line = '';
  times.forEach((s, i) => (line += `${i ? 'L' : 'M'}${x(s).toFixed(1)},${y(depths[i]).toFixed(1)}`));
  const water = `${line}L${x(tMax).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`;
  const minutes = Math.round(tMax / 60);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D4E2F2"/><stop offset="1" stop-color="#9EBAD8"/></linearGradient></defs>
<path d="${water}" fill="url(#w)"/><path d="${line}" fill="none" stroke="#1F2124" stroke-width="1.25" stroke-linejoin="round"/>
<line x1="${L}" x2="${W - 6}" y1="${H - B + 4}" y2="${H - B + 4}" stroke="#4B4A47"/>
<text x="${L - 4}" y="12" font-size="10" text-anchor="end" fill="#4B4A47">0</text>
<text x="${L - 4}" y="${(y(dMax) + 4).toFixed(1)}" font-size="10" text-anchor="end" fill="#4B4A47">${esc(formatDepth(dMax, prefs))}</text>
<text x="${L}" y="${H - 6}" font-size="10" fill="#4B4A47">0</text>
<text x="${W - 6}" y="${H - 6}" font-size="10" text-anchor="end" fill="#4B4A47">${minutes} min</text>
</svg>`;
}

/**
 * "Exporter au format…" of the logbook's selection (spec, section 4,
 * "Logbook selection and export"): the checked dives in a file, shared. The
 * Subsurface formats come from the core; "pdf" is one sheet per dive.
 * @param {number[]} ids
 * @param {'ssrf'|'uddf'|'csv'|'csvProfiles'|'pdf'} format
 * @param {boolean} anonymize
 * @param {Prefs} prefs
 * @param {boolean} [whole] the whole logbook in .ssrf: named after the logbook (« carnet-de-roger-2026-11-19.ssrf »)
 * @param {boolean} [showName] « Mon nom dans l’en-tête » of a PDF
 */
export async function exportDives(ids, format, anonymize, prefs, whole = false, showName = true) {
  const day = localDay();
  const ext = format === 'csvProfiles' ? 'csv' : format;
  const name =
    whole && format === 'ssrf'
      ? logbookExportName(getLogbookName() || t('welcomeSteps.defaultName'), day, t('desktop.export.fileLogbook'))
      : `${t('share.exportPrefix', { n: String(ids.length) })}-${day}.${ext}`;
  const { uri, mime } = await exportFile(ids, format, anonymize, prefs, name, showName, whole);
  await BenthicCore.grantShareFile({ uri, mime });
  await Share.share({ title: name, files: [uri], dialogTitle: t('share.title') });
}

/**
 * The export file of the dives, in the app's share folder: its URI and type. The phone shares
 * it (exportDives); the desktop saves it where the diver chooses (task 2026-11-15-189).
 * @param {number[]} ids
 * @param {'ssrf'|'uddf'|'csv'|'csvProfiles'|'pdf'} format
 * @param {boolean} anonymize
 * @param {any} prefs
 * @param {string} name the file's name
 * @param {boolean} [showName] « Mon nom dans l’en-tête » (PDF only; « Anonymiser » removes the name anyway)
 * @param {boolean} [whole] the whole logbook: a UDDF file then carries the whole inventory and the diver's profile (lib/uddf-export.js)
 * @returns {Promise<{uri: string, mime: string}>}
 */
export async function exportFile(ids, format, anonymize, prefs, name, showName = true, whole = false) {
  let uri;
  if (format === 'pdf') {
    const pages = [];
    for (const id of ids) {
      const dive = await BenthicCore.getDive({ id });
      pages.push(sheetHtml(dive, prefs, profileSvgFromSamples(dive, prefs), anonymize, await validationItems(dive), await diverNameFor(anonymize, showName)));
    }
    // One document: the style of the first sheet, each sheet's body on its own page.
    const head = pages[0].slice(0, pages[0].indexOf('<body>') + 6);
    const bodies = pages.map((p) => p.slice(p.indexOf('<body>') + 6, p.lastIndexOf('</body>')));
    const html = `${head}${bodies.join('<div style="break-after: page"></div>')}</body></html>`;
    ({ uri } = await BenthicCore.htmlToPdf({ html, name, letter: letterPaper() }));
  } else {
    ({ uri } = await BenthicCore.exportDives({ ids, format, anonymize, name }));
    // UDDF: what Benthic keeps and the core's export leaves out, added (to-do #175).
    if (format === 'uddf') uri = await (await import('./uddf-export.js')).completeUddfFile(ids, anonymize, name, whole, uri);
  }
  const mime = { ssrf: 'application/xml', uddf: 'application/xml', csv: 'text/csv', csvProfiles: 'text/csv', pdf: 'application/pdf' }[format];
  return { uri, mime };
}

/**
 * The confirmed validations of a dive, for its sheet. Loaded when the screens have not (the export of a selection).
 * @param {DiveDetail} dive
 * @returns {Promise<import('./validation.js').ValidationItem[]>}
 */
async function validationItems(dive) {
  try {
    const v = await import('./validation.svelte.js');
    if (!v.validations.ready) await v.loadValidations();
    return v.validationsOf(dive).filter((i) => !i.pending);
  } catch (e) {
    console.error('Validations for the sheet', e);
    return [];
  }
}

/**
 * The diver's full name for the header of a PDF sheet: the one name (the account's, else the profile's; '' without one), left out when
 * the export is anonymized or the switch « Mon nom dans l’en-tête » is off (task 2026-11-19-312).
 * @param {boolean} anonymize @param {boolean} show
 */
export async function diverNameFor(anonymize, show) {
  if (anonymize || !show) return '';
  try {
    const p = await import('./profile.svelte.js');
    if (!p.diver.ready) await p.loadProfile();
    // The diver's one name: the account's with an account (lib/diver-name.svelte.js).
    return (await import('./diver-name.svelte.js')).diverName();
  } catch (e) {
    console.error('The name for the sheet', e);
    return '';
  }
}

/** "Fiche PDF": the system's share sheet; the save dialog on the desktop. @param {DiveDetail} dive @param {Prefs} prefs @param {SVGSVGElement|null} svg */
export async function sharePdf(dive, prefs, svg) {
  const name = fileName(dive, 'pdf');
  const { uri } = await BenthicCore.htmlToPdf({ html: sheetHtml(dive, prefs, svg, false, await validationItems(dive), await diverNameFor(false, true)), name, letter: letterPaper() });
  if (desktopBridge()) {
    await desktopBridge().saveAs({ path: uri, name });
    return;
  }
  await BenthicCore.grantShareFile({ uri, mime: 'application/pdf' });
  await Share.share({ title: shareTitle(dive), files: [uri], dialogTitle: t('share.title') });
}

/**
 * « Fichier » (task 2026-12-08-556): the dive as a file in the chosen format (lib/dive-file.js), then the system's share
 * sheet; the desktop's save dialog on the desktop.
 * @param {DiveDetail} dive @param {import('./dive-file.js').DiveFileFormat} format @param {Prefs} prefs
 */
export async function shareDiveFile(dive, format, prefs) {
  const { diveCsv, diveExportDeps, diveFileName, diveMediaObjects, FORMAT_EXTENSIONS, FORMAT_MIME } = await import('./dive-file.js');
  const name = diveFileName(dive, t('share.filePrefix'), FORMAT_EXTENSIONS[format]);
  const desktop = !!(/** @type {any} */ (globalThis).window?.benthicDesktop);
  if (format === 'benthic') {
    const { buildExport, defaultDeps, deliverExport, openStagedLogbook } = await import('./full-export.js');
    const base = await defaultDeps();
    const deps = await diveExportDeps(base, dive, () => openStagedLogbook(BenthicCore, [dive.id]), () => diveMedia(base.store, dive, diveMediaObjects));
    const { file } = await buildExport({ fileName: name, scope: 'dive', withMedia: true }, deps);
    await deliverExport(file);
    return;
  }
  let uri;
  if (format === 'csv') {
    const bytes = new TextEncoder().encode(diveCsv(dive, prefs, t));
    const { toBase64 } = await import('./zip-fit.js');
    ({ uri } = await BenthicCore.writeShareFile({ name, base64: toBase64(bytes) }));
  } else {
    ({ uri } = await BenthicCore.exportDives({ ids: [dive.id], format, anonymize: false, name }));
  }
  if (desktop) {
    await /** @type {any} */ (window).benthicDesktop.saveAs({ path: uri, name });
    return;
  }
  await BenthicCore.grantShareFile({ uri, mime: FORMAT_MIME[format] });
  await Share.share({ title: shareTitle(dive), files: [uri], dialogTitle: t('share.title') });
}

/**
 * The photos and videos of a dive for its .benthic file: each original and thumbnail read from the device's media folder; an
 * original kept only on the Benthic server is downloaded first, and left out (`skipped` in the manifest) when it cannot be.
 * @param {import('./file-store.js').FileStore} store @param {DiveDetail} dive
 * @param {typeof import('./dive-file.js').diveMediaObjects} objectsOf
 * @returns {Promise<import('./full-export.js').MediaItem[]>}
 */
async function diveMedia(store, dive, objectsOf) {
  const objects = await objectsOf(store, dive);
  if (!objects.length) return [];
  const core = /** @type {any} */ (BenthicCore);
  const { mediaSrc, openOriginal } = await import('./dive-media.svelte.js');
  /** @type {import('./full-export.js').MediaItem[]} */
  const out = [];
  for (const o of objects) {
    let stat = await core.mediaStat({ hash: o.hash }).catch(() => null);
    if (!stat?.exists && !o.thumb) {
      try {
        await openOriginal(/** @type {any} */ ({ hash: o.hash, mime: o.mime }));
        stat = await core.mediaStat({ hash: o.hash }).catch(() => null);
      } catch {
        // Offline, or not on the server: left out.
      }
    }
    const src = stat?.exists ? mediaSrc({ hash: o.hash, path: stat.path, mime: o.mime }) : '';
    out.push({
      name: o.name,
      size: stat?.exists ? Number(stat.size) : o.size,
      onDevice: !!stat?.exists,
      ...(src
        ? {
            open: async function* () {
              const blob = await (await fetch(src)).blob();
              const piece = 3 * 1024 * 1024;
              for (let at = 0; at < blob.size; at += piece) yield new Uint8Array(await blob.slice(at, at + piece).arrayBuffer());
            },
          }
        : {}),
    });
  }
  return out;
}

// --- A plan (spec, "Planner, redesigned", "Partager le plan") -----------------

/** @typedef {import('benthic-core').PlanResult} PlanResult */
/** @typedef {import('benthic-core').PlanRequest} PlanRequest */

/** @param {number} o2 @param {number} he */
export const planGas = (o2, he) => (he === 0 && o2 >= 1000 ? formatGasLong(o2, he) : formatMixName(o2, he));

/** @param {number} seconds */
const planMinutes = (seconds) => `${formatNumber(Math.floor((seconds + 30) / 60), 0)}\u00A0${t('units.minutes')}`;

/**
 * What a shared plan says, in the diver's units.
 * @param {PlanResult} result @param {PlanRequest} request @param {Prefs} prefs
 */
function planFacts(result, request, prefs) {
  const bottomIndex = result.minimumGas?.cylinder ?? 0;
  return {
    levels: (request.levels ?? []).map((l) => `${formatDepth(l.depthMm, prefs)} · ${planMinutes(l.durationSeconds)}`),
    stops: result.stops.map((s) => ({
      depth: formatDepth(s.depthMm, prefs),
      duration: planMinutes(s.durationSeconds),
      runtime: planMinutes(s.runtimeSeconds),
      gas: planGas(result.cylinders[s.cylinder].o2Permille, result.cylinders[s.cylinder].hePermille),
    })),
    gases: result.cylinders.map((c, i) => ({
      name: planGas(c.o2Permille, c.hePermille),
      total: formatGasVolume(c.gasUsedMl + c.reserveMl, prefs),
      detail: t(i === bottomIndex ? bottomVolumeKey(settings.reserveDivers) : 'plan.volumeDeco', {
        divers: String(settings.reserveDivers),
        used: formatGasVolume(c.gasUsedMl, prefs),
        reserve: formatGasVolume(c.reserveMl, prefs),
      }),
      // The bar and its legend, as in the planner (task 2026-11-13-93).
      used: formatGasVolume(c.gasUsedMl, prefs),
      reserve: c.reserveMl > 0 ? formatGasVolume(c.reserveMl, prefs) : '',
      reserveLegend: t(reserveLegendKey(settings.reserveDivers, i === bottomIndex), { divers: String(settings.reserveDivers) }),
      usedPercent: c.gasUsedMl + c.reserveMl > 0 ? (c.gasUsedMl / (c.gasUsedMl + c.reserveMl)) * 100 : 0,
    })),
    total: planMinutes(result.runtimeSeconds),
    decoFigure: result.stops.length
      ? t('plan.decoStopsValue', { n: String(result.stops.length), time: planMinutes(result.stops.reduce((sum, st) => sum + st.durationSeconds, 0)) })
      : '0',
    deepest: formatDepth(result.maxDepthMm, prefs),
    oxygen: t('plan.oxygenValue', { cns: result.cns, otu: result.otu }),
  };
}

/** @param {PlanResult} result */
function planFileName(result) {
  const day = new Date(result.when * 1000).toISOString().slice(0, 10);
  return `${t('plan.filePrefix')}-${day}`;
}

/** The profile of a plan as an SVG text, for the sheet. @param {PlanResult} result */
function planSvg(result) {
  const points = result.points;
  if (points.length < 2) return '';
  const W = 720;
  const H = 180;
  const tMax = points[points.length - 1][0] || 1;
  const dMax = result.maxDepthMm || 1;
  const xy = (/** @type {number} */ s, /** @type {number} */ mm) => `${((s / tMax) * W).toFixed(1)} ${(4 + (mm / dMax) * (H - 8)).toFixed(1)}`;
  const line = 'M' + points.map(([s, mm]) => xy(s, mm)).join(' L');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><path d="${line} L${W} 0 L0 0 Z" fill="#D4E2F2"/><path d="${line}" fill="none" stroke="#1F2124" stroke-width="1.25"/></svg>`;
}

/**
 * The plan as a text: levels, stops, gases, volumes.
 * @param {PlanResult} result @param {PlanRequest} request @param {Prefs} prefs @param {string} title
 */
export function planSummaryText(result, request, prefs, title) {
  const f = planFacts(result, request, prefs);
  return [
    title,
    t('plan.shareHeadline', { depth: f.deepest, time: f.total }),
    ...(f.levels.length ? [`${t('plan.levels')} : ${f.levels.join(', ')}`] : []),
    f.stops.length ? `${t('plan.stop')} : ${f.stops.map((s) => `${s.depth} ${s.duration} (${s.gas})`).join(', ')}` : t('plan.noStop'),
    ...f.gases.map((g) => `${g.name} : ${g.total}, ${g.detail}`),
    `${t('plan.oxygen')} : ${f.oxygen}`,
    t('plan.note'),
  ].join('\n');
}

/** @param {PlanResult} result @param {PlanRequest} request @param {Prefs} prefs @param {string} title */
export async function sharePlanSummary(result, request, prefs, title) {
  await Share.share({ title, text: planSummaryText(result, request, prefs, title), dialogTitle: t('share.title') });
}

/**
 * The plan as a one-page sheet.
 * @param {PlanResult} result @param {PlanRequest} request @param {Prefs} prefs @param {string} title
 */
export function planSheetHtml(result, request, prefs, title) {
  const f = planFacts(result, request, prefs);
  const created = formatInstantDate(new Date());
  return `<!DOCTYPE html><html lang="${esc(currentLocale())}"><head><meta charset="utf-8"><style>
@page { size: ${letterPaper() ? 'letter' : 'A4'}; margin: 14mm; }
body { margin: 0; font-family: sans-serif; color: #1F2124; font-size: 10pt; line-height: 1.35; }
h1 { margin: 0 0 2px; font-size: 20pt; } h2 { font-size: 11pt; margin: 14px 0 6px; }
.sub { color: #4B4A47; } svg { width: 100%; height: auto; display: block; }
table { width: 100%; border-collapse: collapse; } th { text-align: left; color: #4B4A47; font-weight: normal; font-size: 8.5pt; border-bottom: 1px solid #DADAD6; padding: 3px 4px; }
td { padding: 3px 4px; border-bottom: 1px solid #ECECEA; }
footer { margin-top: 16px; border-top: 1px solid #DADAD6; padding-top: 6px; color: #4B4A47; font-size: 8.5pt; }
.vol { margin: 0 0 10px; break-inside: avoid; }
.tiles { display: flex; gap: 8px; margin: 10px 0 4px; } .tile { flex: 1; background: #F5F4F0; border-radius: 8px; padding: 6px 10px; } .tile span { display: block; color: #4B4A47; font-size: 8.5pt; } .tile b { font-size: 16pt; }
mark { background: #D4E2F2; color: #0B2440; border-radius: 4px; padding: 0 4px; } .ok { color: #2E7D32; }
.vol-head { display: flex; justify-content: space-between; align-items: baseline; }
.vol-total { font-size: 14pt; }
.vol-bar { display: flex; height: 7px; margin-top: 4px; border-radius: 4px; overflow: hidden; background: #FBE3B2; }
.vol-used { background: #B4530F; } .vol-gap { width: 1.5px; background: #FFFFFF; }
.vol-reserve, .sw-reserve { flex: 1; background: repeating-linear-gradient(135deg, #FBE3B2 0 3px, #EDC691 3px 6px); }
.vol-legend { margin-top: 4px; color: #4B4A47; font-size: 9pt; } .vol-legend span { margin-right: 14px; } .vol-legend b { color: #1F2124; }
.sw { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 4px; vertical-align: middle; } .sw-used { background: #B4530F; }
</style></head><body>
<h1>${esc(title)}</h1><div class="sub">${esc(t('plan.shareHeadline', { depth: f.deepest, time: f.total }))}</div>
<div class="tiles"><div class="tile"><span>${esc(t('plan.totalTime'))}</span><b>${esc(f.total)}</b></div><div class="tile"><span>${esc(t('plan.decoStops'))}</span><b>${esc(f.decoFigure)}</b></div></div>
<h2>${esc(t('share.profile'))}</h2>${planSvg(result)}
${f.levels.length ? `<h2>${esc(t('plan.levels'))}</h2><div>${esc(f.levels.join(', '))}</div>` : ''}
<h2>${esc(t('plan.stop'))}</h2>
${f.stops.length ? `<table><thead><tr><th>${esc(t('plan.stop'))}</th><th>${esc(t('plan.duration'))}</th><th>${esc(t('plan.runtime'))}</th><th>${esc(t('plan.gasColumn'))}</th></tr></thead><tbody>${f.stops.map((s, i, all) => `<tr><td>${esc(s.depth)}</td><td>${esc(s.duration)}</td><td>${esc(s.runtime)}</td><td>${i === 0 || s.gas !== all[i - 1].gas ? `<mark>${esc(s.gas)}</mark>` : esc(s.gas)}</td></tr>`).join('')}</tbody></table>` : `<div class="ok">✓ ${esc(t('plan.noStopShort'))}</div>`}
<h2>${esc(t('plan.volumes'))}</h2>
${f.gases
  .map(
    (g) => `<div class="vol"><div class="vol-head"><span>${esc(g.name)}</span><b class="vol-total">${esc(g.total)}</b></div>
<div class="vol-bar"><span class="vol-used" style="width:${g.usedPercent.toFixed(1)}%"></span>${g.reserve ? '<span class="vol-gap"></span><span class="vol-reserve"></span>' : ''}</div>
<div class="vol-legend"><span><i class="sw sw-used"></i>${esc(t('plan.legendUsed'))} <b>${esc(g.used)}</b></span>${g.reserve ? `<span><i class="sw sw-reserve"></i>${esc(g.reserveLegend)} <b>${esc(g.reserve)}</b></span>` : ''}</div></div>`,
  )
  .join('')}
<div class="vol"><div class="vol-head"><h2 style="margin:0">${esc(t('plan.oxygen'))}</h2><b class="vol-total">${esc(t('plan.cnsValue', { cns: result.cns }))}</b></div>
<div class="vol-bar"><span class="vol-used" style="width:${Math.min(result.cns, 100)}%"></span></div>
<div class="vol-legend" style="display:flex;justify-content:flex-end"><span>${esc(t('plan.otuLabel'))} <b>${esc(String(result.otu))}</b></span></div></div>
<footer>${esc(t('plan.note'))} ${esc(t('share.footer', { date: created }))}</footer>
</body></html>`;
}

/** @param {PlanResult} result @param {PlanRequest} request @param {Prefs} prefs @param {string} title */
export async function sharePlanPdf(result, request, prefs, title) {
  const { uri } = await BenthicCore.htmlToPdf({ html: planSheetHtml(result, request, prefs, title), name: `${planFileName(result)}.pdf`, letter: letterPaper() });
  await BenthicCore.grantShareFile({ uri, mime: 'application/pdf' });
  await Share.share({ title, files: [uri], dialogTitle: t('share.title') });
}
