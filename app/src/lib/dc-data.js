// @ts-check
// The read-only data a dive computer (or the software a dive was imported from) stored with a dive (task 2026-12-20-634):
// the computer's own deco model and gradient factors, « Déco de l'ordinateur » in the dive's figures, and the other
// name : value pairs, « Données de l'ordinateur » under each computer. They come from get_dive's `diveComputers[i].extraData`
// (Subsurface's extra data, without Benthic's own keys). The computer's GF are not Benthic's GF of Réglages (the computed
// ceiling, the planner: lib/format.js decoSummary): nothing here reads or writes those.

/** @typedef {[string, string][]} ExtraData */

/**
 * The keys that make « Déco de l'ordinateur »: libdivecomputer's « Deco model » (Shearwater « GF 30/70 », « VPM-B +2 »,
 * Garmin « Buhlmann ZHL-16C 30/70 », OSTC with its « Deco model info »), and « GF Low » / « GF High » (Subsurface's
 * imports, Benthic's MacDive and UDDF stylesheets). They are shown in the figures, so not again in the computer's list.
 */
const DECO_KEYS = new Set(['Deco model', 'Deco model info', 'GF Low', 'GF High']);

/** @param {ExtraData|undefined} pairs @param {string} key */
const valueOf = (pairs, key) => (pairs ?? []).find(([k]) => k === key)?.[1]?.trim() ?? '';

/** A gradient factor in percent, as written (« 30 », « 30.0 », « 0.3 » from a fraction); null when it is not one. */
function percent(/** @type {string} */ text) {
  const n = Number(text.replace(',', '.'));
  if (!text || !Number.isFinite(n) || n <= 0) return null;
  const value = n <= 1 ? n * 100 : n;
  return value > 100 ? null : Math.round(value);
}

/**
 * The computer's deco model and gradient factors in one line, e.g. « ZHL-16C · GF 50/75 », « GF 30/70 », « VPM-B +2 »:
 * the model as written, its gradient factors (from the model's text, else from « GF Low » / « GF High ») as « GF low/high ».
 * Only what is known; '' when nothing is.
 * @param {ExtraData|undefined} pairs
 */
export function computerDecoText(pairs) {
  let model = valueOf(pairs, 'Deco model');
  const info = valueOf(pairs, 'Deco model info');
  /** @type {string} */
  let gf = '';
  // Gradient factors at the end of the model's text: « GF 30/70 », « ZHL-16C GF 50/75 », « Buhlmann ZHL-16C 30/70 ».
  const inModel = model.match(/^(.*?)\s*(?:GF\s*)?(\d{1,3})\s*\/\s*(\d{1,3})$/i);
  if (inModel) {
    model = inModel[1].trim();
    gf = `GF ${inModel[2]}/${inModel[3]}`;
  } else {
    const low = percent(valueOf(pairs, 'GF Low'));
    const high = percent(valueOf(pairs, 'GF High'));
    if (low !== null && high !== null) gf = `GF ${low}/${high}`;
  }
  // OSTC's « Deco model info » may already hold the gradient factors: not twice.
  return [model, gf && info.includes(gf) ? '' : info, gf].filter(Boolean).join(' · ');
}

/**
 * « Déco de l'ordinateur » of a dive: that of its main computer, else of the first other computer that has one; '' when no
 * computer of the dive recorded one (a dive entered by hand, most imports).
 * @param {{ diveComputers?: { extraData?: ExtraData }[] }|null|undefined} dive
 */
export function diveComputerDeco(dive) {
  for (const dc of dive?.diveComputers ?? []) {
    const text = computerDecoText(dc.extraData);
    if (text) return text;
  }
  return '';
}

/**
 * « Données de l'ordinateur »: the pairs a computer stored, in its order, names and values as written (not translated),
 * without the deco keys (shown in the figures) and without pairs that have no name or no value.
 * @param {{ extraData?: ExtraData }|null|undefined} dc
 * @returns {{ name: string, value: string }[]}
 */
export function computerDataPairs(dc) {
  return (dc?.extraData ?? [])
    .filter(([key, value]) => key?.trim() && value?.trim() && !DECO_KEYS.has(key))
    .map(([key, value]) => ({ name: key.trim(), value: value.trim() }));
}
