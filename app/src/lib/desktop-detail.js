// @ts-check
// Pure logic of the desktop detail pane's tabs (task 2026-11-16-262; mock-ups bureau-carnet-colonnes,
// -onglet-equipement, -onglet-gaz, -onglet-notes, -onglet-carte): the weight chips and their total, the
// gas cards and the consumption figures, the typed gas mix and pressures.
// What is written to the core is decided in desktop-edit.js; this file only prepares what is shown.

import { cylinderSwitches, fillLevels } from './gas-summary.js';
import { gasKind, gasName, pressureUsed, typeHelper } from './cylinder-card.js';
import { depthUnit, formatCylinderSize, formatNumber, formatPressure, formatSac, formatWeight } from './format.js';
import { t, tIfExists } from './i18n.js';
import { cylinderTypeLabel } from './cylinder-types.js';
import { rebreatherLayout } from './rebreather-gas.js';


/** The five stars of « Visibilité »: the words read out for a value (0: « Non notée »). @param {number} n */
export const visibilityText = (n) => (n > 0 ? t('desktopDetail.starsLabel', { label: t('desktopDetail.label.visibility'), n }) : t('desktopDetail.notRated'));

/** The name of a weight's place: translated when it is one of Subsurface's, as stored otherwise, « Lest » when empty. @param {string} description */
export const weightPlaceName = (description) => (description ? (tIfExists(`detail.weightPlaces.${description}`) ?? description) : t('detail.weights'));

/**
 * The chips of the « Lest » field (several weights are allowed: « Ceinture 5 kg », « Intégré 3 kg ») and
 * the total at the right. `index` is the weight's place in the dive's list, as the edit path expects.
 * A weight of 0 is not shown. The total is empty when no weight is set.
 * @param {{ grams: number, description: string }[]|undefined} weights
 * @param {{ weight: string }} prefs
 * @returns {{ chips: { index: number, description: string, place: string, weight: string, grams: number }[], total: string, totalGrams: number }}
 */
export function weightChips(weights, prefs) {
  const chips = (weights ?? [])
    .map((w, index) => ({ index, description: w.description, place: weightPlaceName(w.description), weight: formatWeight(w.grams, prefs), grams: w.grams }))
    .filter((c) => c.grams > 0);
  const totalGrams = chips.reduce((sum, c) => sum + c.grams, 0);
  return { chips, total: totalGrams > 0 ? formatWeight(totalGrams, prefs) : '', totalGrams };
}

/** The label of the nth dive computer: « Principal », « Deuxième », « Troisième », then « Ordinateur n ». @param {number} index */
export const computerRole = (index) => (index < 3 ? t(`desktopDetail.computerRole.${index}`) : t('desktopDetail.computerRole.n', { n: index + 1 }));

/** The span the cylinder was breathed (first and last sample on it), in whole minutes; null when never. @param {{ timeSeconds: number[], cylinder: number[] }|undefined} samples @param {number} index */
export function cylinderSpan(samples, index) {
  if (!samples?.cylinder?.length) return null;
  let first = -1;
  let last = -1;
  for (let i = 0; i < samples.cylinder.length; i++) {
    if (samples.cylinder[i] !== index) continue;
    if (first < 0) first = i;
    last = i;
  }
  if (first < 0) return null;
  return { fromMin: Math.round(samples.timeSeconds[first] / 60), toMin: Math.round(samples.timeSeconds[last] / 60) };
}

/** A volume of gas at the surface in the diver's unit: « 1 798 L », « 63,5 cuft ». @param {number} ml @param {{ volume: string }} prefs */
export const volumeText = (ml, prefs) => (prefs.volume === 'cuft' ? `${formatNumber(ml / 28316.8466, 1)} ${t('units.cubicFeet')}` : `${formatNumber(ml / 1000, 0)} ${t('units.liters')}`);

/**
 * The switches to a cylinder during the dive, as the Gaz tab writes them (task 2026-12-21-640): the depth and the minute.
 * @param {{ events?: import('benthic-core').DiveDetail['events'], samples?: { timeSeconds: number[], depthMm: number[] } }|undefined} dive
 * @param {number} index
 * @param {{ length: string }} prefs
 * @returns {{ depth: string, time: string }[]}
 */
export function switchesOf(dive, index, prefs) {
  if (!dive?.events?.length || !dive.samples) return [];
  return cylinderSwitches(/** @type {any} */ (dive.events), dive.samples, index).map((s) => ({
    // In whole metres or feet, as a switch depth is planned (« 21 m »).
    depth: `${formatNumber(s.depthMm / (prefs.length === 'ft' ? 304.8 : 1000), 0)} ${depthUnit(prefs)}`,
    time: t('profile.minutesValue', { m: String(Math.round(s.timeSeconds / 60)) }),
  }));
}

/**
 * One card per cylinder of the Gaz tab: the gas, the type and size, the pressure from start to end, and the
 * levels drawn in the cylinder (the pale start band, the water gradient up to the end level). Under them (task
 * 2026-12-21-640) what the cylinder gave: the pressure used and the litres breathed (the core's `gasUsedMl`), « non
 * utilisée » for a cylinder carried but not breathed, and each switch to it during the dive (« Passage : 21 m, 44 min »).
 * @param {import('benthic-core').Cylinder[]} cylinders
 * @param {{ pressure: string, volume: string, length?: string }} prefs
 * @param {{ events?: import('benthic-core').DiveDetail['events'], samples?: { timeSeconds: number[], depthMm: number[] } }} [dive] the gas changes
 *   and the profile, for the switches
 */
export function gasCards(cylinders, prefs, dive) {
  const words = { air: t('edit.gasName.air'), oxygen: t('edit.gasName.oxygen'), nitrox: t('edit.gasName.nitrox'), trimix: t('edit.gasName.trimix') };
  return cylinders.map((c, index) => {
    const levels = fillLevels(c.startMbar, c.endMbar, c.workingPressureMbar);
    const size = typeHelper(formatCylinderSize(c.sizeMl, c.workingPressureMbar, prefs), c.workingPressureMbar);
    const gas = gasName(c.o2Permille || 210, c.hePermille, words);
    const type = [cylinderTypeLabel(c.description), size].filter(Boolean).join(' · ');
    const range = c.startMbar > 0 && c.endMbar > 0 ? t('detail.pressureRange', { start: pressureNumber(c.startMbar, prefs), end: formatPressure(c.endMbar, prefs) }) : c.startMbar > 0 ? formatPressure(c.startMbar, prefs) : c.endMbar > 0 ? formatPressure(c.endMbar, prefs) : '';
    const usedMbar = pressureUsed(c.startMbar, c.endMbar);
    const unused = c.used === false;
    return {
      index,
      gas,
      type,
      range,
      ratio: levels.end,
      startRatio: levels.start,
      hatched: levels.hatched,
      label: t('desktopDetail.gasCardLabel', { n: index + 1, gas, type: type || '—', range: range || '—' }),
      /** Carried but not breathed: « non utilisée ». */
      unused,
      /** The pressure used, « 162 bar »; empty when not known or not breathed. */
      usedPressure: !unused && usedMbar > 0 ? formatPressure(usedMbar, prefs) : '',
      /** The gas breathed at the surface, « 1 798 L »; empty when not known or not breathed. */
      usedVolume: !unused && c.gasUsedMl > 0 ? volumeText(c.gasUsedMl, prefs) : '',
      /** Each switch to this cylinder during the dive. */
      switches: unused ? [] : switchesOf(dive, index, /** @type {{ length: string }} */ (prefs)),
    };
  });
}

/** A pressure without its unit. @param {number} mbar @param {{ pressure: string }} prefs */
export const pressureNumber = (mbar, prefs) => formatNumber(mbar / (prefs.pressure === 'psi' ? 68.947572932 : 1000), 0);

/**
 * The Consommation card (task 2026-12-21-640, mock-up bureau-carnet-onglet-gaz): the SAC of the dive and what was
 * breathed in all (litres or cubic feet, the core's `gasUsedMl` summed over the cylinders, « respirés, deux bouteilles »),
 * then one row per cylinder breathed: the pressure used of the start pressure, the litres breathed, the SAC on that
 * cylinder (the core's per-cylinder `sacMlMin`, as Subsurface's Information tab), a bar from 0 to the start pressure with
 * the used part (from the end pressure) and the reserve mark, and each switch to it. A figure that is not known is empty.
 * @param {import('benthic-core').DiveDetail} dive
 * @param {{ pressure: string, volume: string, length?: string }} prefs
 * @param {number} reserveMbar the reserve of the planner's settings (0: none)
 */
export function consumption(dive, prefs, reserveMbar) {
  const rebreather = dive.divemode === 'CCR' || dive.divemode === 'PSCR';
  const gasMl = dive.cylinders.reduce((sum, x) => sum + (x.gasUsedMl > 0 ? x.gasUsedMl : 0), 0);
  const breathedCount = dive.cylinders.filter((x) => x.gasUsedMl > 0).length;
  const sac = dive.sacMlMin > 0 && !rebreather ? formatSac(dive.sacMlMin, prefs) : '';
  const breathed = gasMl > 0 ? volumeText(gasMl, prefs) : '';
  const breathedCaption = breathedCount === 1 ? t('desktopDetail.breathedOne') : breathedCount === 2 ? t('desktopDetail.breathedTwo') : breathedCount > 2 ? t('desktopDetail.breathedMany', { n: breathedCount }) : t('desktopDetail.breathed');
  const cards = gasCards(dive.cylinders, prefs, dive);
  let reserveShown = false;
  const rows = dive.cylinders
    .map((c, index) => ({ c, index }))
    .filter(({ c }) => c.used !== false && (pressureUsed(c.startMbar, c.endMbar) > 0 || c.gasUsedMl > 0))
    .map(({ c, index }) => {
      const used = pressureUsed(c.startMbar, c.endMbar);
      const barKnown = c.startMbar > 0 && c.endMbar > 0 && c.startMbar >= c.endMbar;
      const start = c.startMbar;
      const end = c.endMbar;
      const reserve = barKnown && reserveMbar > 0 && reserveMbar <= start ? reserveMbar : 0;
      if (reserve) reserveShown = true;
      return {
        index,
        /** « Air · AL80 ». */
        title: [cards[index].gas, cylinderTypeLabel(c.description)].filter(Boolean).join(' · '),
        used: used > 0 ? formatPressure(used, prefs) : '',
        usedOf: used > 0 ? pressureNumber(start, prefs) : '',
        litres: c.gasUsedMl > 0 ? volumeText(c.gasUsedMl, prefs) : '',
        sac: !rebreather && (c.sacMlMin ?? 0) > 0 ? formatSac(/** @type {number} */ (c.sacMlMin), prefs) : '',
        barKnown,
        /** The used part starts at this share of the bar, 0..1 (end over start). */
        usedFrom: barKnown ? end / start : 0,
        /** The reserve mark, 0..1; null without a reserve. */
        reserveAt: reserve ? reserve / start : null,
        startText: barKnown ? formatPressure(start, prefs) : '',
        endText: barKnown ? formatPressure(end, prefs) : '',
        switches: cards[index].switches,
      };
    });
  return {
    sac,
    breathed,
    breathedCaption,
    rows,
    /** The reserve under the rows, « Réserve en rouge (50 bar). »; empty when no bar shows it. */
    reserveText: reserveShown ? formatPressure(reserveMbar, prefs) : '',
    any: !!(sac || breathed || rows.length),
  };
}

/**
 * The mix as typed in the Mélange field: « 21 » or « 32 » (oxygen), « 18/45 » (oxygen/helium, « Tx 18/45 »,
 * « EAN32 » and the words « air » and « oxygen » also work). Null when it is not a mix.
 * @param {string} text
 * @returns {{ o2Permille: number, hePermille: number }|null}
 */
export function parseGas(text) {
  const s = text.trim().toLowerCase().replace(',', '.').replace(/^(ean|nx|nitrox|tx|trimix)\s*/, '');
  if (!s) return null;
  if (s === 'air') return { o2Permille: 210, hePermille: 0 };
  if (s === 'o2' || s === 'oxygen' || s === 'oxygène') return { o2Permille: 1000, hePermille: 0 };
  const m = /^(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?\s*%?$/.exec(s);
  if (!m) return null;
  const o2 = Math.round(Number(m[1]) * 10);
  const he = Math.round(Number(m[2] ?? 0) * 10);
  if (!(o2 >= 10 && o2 <= 1000) || !(he >= 0 && he <= 990) || o2 + he > 1000) return null;
  return { o2Permille: o2, hePermille: he };
}

/** A mix as the Mélange field holds it when editing: « 21 », « 18/45 ». @param {number} o2Permille @param {number} hePermille */
export const gasText = (o2Permille, hePermille) => {
  const pct = (/** @type {number} */ p) => String(Number((p / 10).toFixed(1))).replace('.', ',');
  return hePermille > 0 ? `${pct(o2Permille || 210)}/${pct(hePermille)}` : pct(o2Permille || 210);
};

/**
 * The pressures as typed in the Pression field of a dive logged by hand: « 232 → 70 », « 232-70 », « 232 70 ».
 * One number is the start pressure. Null when it is not a pair of pressures (the end never above the start).
 * @param {string} text
 * @returns {{ start: number, end: number }|null} in the diver's unit; end is 0 when not typed
 */
export function parsePressurePair(text) {
  const parts = text.trim().replace(/,/g, '.').split(/\s*(?:→|->|-|\/|\s)\s*/).filter(Boolean);
  if (parts.length < 1 || parts.length > 2) return null;
  const numbers = parts.map((p) => (/^\d+(?:\.\d+)?$/.test(p) ? Number(p) : NaN));
  if (numbers.some((n) => Number.isNaN(n))) return null;
  const [start, end = 0] = numbers;
  if (end > start) return null;
  return { start, end };
}

// --- Gaz tab: the dive type and the cards that follow it (task 2026-11-24-382) ------------------------------------


/** The dive modes in the order of the « Type de plongée » selector (the core's `divemode` values). */
export const DIVE_MODES = /** @type {const} */ (['OC', 'CCR', 'PSCR', 'Freedive']);

/**
 * The options of the « Type de plongée » segmented button. `short` is for the narrow layouts (portrait tablet, phone):
 * « Ouvert, CCR, pSCR, Apnée ».
 * @param {boolean} [short]
 */
export const diveTypeOptions = (short = false) => DIVE_MODES.map((value) => ({ value, label: t(`desktopDetail.diveType.${short ? 'short' : 'long'}.${value}`) }));

/** The core's mode of a dive, one of DIVE_MODES (an unknown value reads as open circuit). @param {string} mode */
export const knownMode = (mode) => (/** @type {readonly string[]} */ (DIVE_MODES).includes(mode) ? /** @type {typeof DIVE_MODES[number]} */ (mode) : 'OC');

/**
 * The tiles of the Gaz tab for the dive's mode.
 * - open circuit: one tile per cylinder (`kind: 'cylinder'`), titled with its gas;
 * - CCR: one wide tile (`kind: 'ccr'`) holding the diluent and the oxygen, then the other cylinders as ordinary tiles
 *   titled « Secours »;
 * - pSCR: one tile (`kind: 'pscr'`) with the mix, then the others as bailout tiles;
 * - freedive: none (the cylinders stay in the dive, they are only not shown).
 * `key` is `unit` for the rebreather tile and `c<index>` for a cylinder; `indexes` are the cylinders a tile stands for.
 * @param {import('benthic-core').Cylinder[]} cylinders
 * @param {string} mode
 * @param {{ pressure: string, volume: string, length?: string }} prefs
 * @param {Parameters<typeof gasCards>[2]} [dive] the gas changes and the profile, for the switches
 * @returns {{ key: string, kind: 'cylinder'|'ccr'|'pscr', indexes: number[], title: string, lines: string[], label: string, card: ReturnType<typeof gasCards>[number]|null, parts: { role: 'diluent'|'oxygen'|'mix', title: string, lines: string[], card: ReturnType<typeof gasCards>[number] }[] }[]}
 */
export function gasTiles(cylinders, mode, prefs, dive) {
  const cards = gasCards(cylinders, prefs, dive);
  /**
   * The gas and the cylinder type, « Air · ALU 3L »; the size when the cylinder has no type name. Pure oxygen is « O₂ », short
   * enough under a rebreather (« O₂ · Faber FX15 (2 L) », 26 November 2026). @param {number} i
   */
  const gasLine = (i) => [gasKind(cylinders[i].o2Permille || 210, cylinders[i].hePermille).kind === 'oxygen' ? t('desktopDetail.cylinderDialog.badgeOxygen') : cards[i].gas, cylinderTypeLabel(cylinders[i].description) || formatCylinderSize(cylinders[i].sizeMl, cylinders[i].workingPressureMbar, prefs)].filter(Boolean).join(' · ');
  /** @param {number} i */
  const tile = (i) => ({ key: `c${i}`, kind: /** @type {const} */ ('cylinder'), indexes: [i], title: cards[i].gas, lines: [cards[i].type, cards[i].range].filter(Boolean), label: cards[i].label, card: cards[i], parts: [] });
  /** @param {number} i */
  const bailout = (i) => ({ ...tile(i), title: t('detail.cylinderUseNames.bailout'), lines: [gasLine(i), cards[i].range].filter(Boolean) });
  if (mode === 'Freedive') return [];
  if (mode === 'CCR' || mode === 'PSCR') {
    const layout = rebreatherLayout(cylinders);
    const pscr = mode === 'PSCR';
    // A semi-closed dive has one mix: the diluent, else the first cylinder; the oxygen is only for a closed circuit.
    const diluent = layout.diluent >= 0 ? layout.diluent : pscr && cylinders.length ? 0 : -1;
    const oxygen = pscr ? -1 : layout.oxygen;
    const others = cylinders.map((_, i) => i).filter((i) => i !== diluent && i !== oxygen);
    /** @type {ReturnType<typeof gasTiles>} */
    const out = [];
    if (diluent >= 0 || oxygen >= 0) {
      // Oxygen first (task 2026-11-26-403): the unit is drawn with the oxygen cylinder on the left and every list names it first.
      const used = [oxygen, diluent].filter((i) => i >= 0);
      const named = (/** @type {string} */ role, /** @type {number} */ i) => (i >= 0 ? `${role} ${gasLine(i)}${cards[i].range ? `, ${cards[i].range}` : ''}` : '');
      out.push({
        key: 'unit',
        kind: pscr ? 'pscr' : 'ccr',
        indexes: used,
        title: t(pscr ? 'desktopDetail.mixTile' : 'desktopDetail.rebreatherTile'),
        lines: [],
        label: pscr ? t('desktopDetail.pscrTileLabel', { mix: named('', diluent).trim() }) : t('desktopDetail.ccrTileLabel', { oxygen: named(t('desktopDetail.role.oxygen').toLocaleLowerCase(), oxygen), diluent: named(t('desktopDetail.role.diluent').toLocaleLowerCase(), diluent) }),
        card: null,
        parts: [
          ...(oxygen >= 0 ? [{ role: /** @type {const} */ ('oxygen'), title: t('desktopDetail.role.oxygen'), lines: [gasLine(oxygen), cards[oxygen].range].filter(Boolean), card: cards[oxygen] }] : []),
          ...(diluent >= 0 ? [{ role: /** @type {const} */ (pscr ? 'mix' : 'diluent'), title: t(pscr ? 'desktopDetail.mixTile' : 'desktopDetail.role.diluent'), lines: [gasLine(diluent), cards[diluent].range].filter(Boolean), card: cards[diluent] }] : []),
        ],
      });
    }
    for (const i of others) out.push(bailout(i));
    return out;
  }
  return cylinders.map((_, i) => tile(i));
}

/**
 * The dive's low and high setpoints (bar), from the setpoint data the dive holds: the setpoints its computer logged in
 * the samples and its setpoint changes. The measured or computed ppO₂ is not a setpoint and is never read. Some
 * computers log the setpoint as it ramps from one value to the next: of the logged values (rounded to 0.1 bar), only
 * those held by at least 5 % of the samples count. Each setpoint change counts; the one at 0:00 only beside other
 * setpoint data: alone, it is what changing the dive mode to a rebreather writes, with the default setpoint, on a dive
 * that recorded none. The lowest value is the low one, the highest the high one, one value alone is both. Null when
 * the dive has no setpoint data.
 * @param {{ setpointMbar?: number[]|null }|null|undefined} samples
 * @param {{ type: string, timeSeconds: number, mbar?: number }[]|null|undefined} events
 * @returns {{ low: number, high: number }|null}
 */
export function setpointsOf(samples, events) {
  const bar = (/** @type {number} */ mbar) => Math.round(mbar / 100) / 10;
  const logged = (samples?.setpointMbar ?? []).filter((v) => v > 0);
  /** @type {Map<number, number>} */
  const counts = new Map();
  for (const v of logged) counts.set(bar(v), (counts.get(bar(v)) ?? 0) + 1);
  const held = [...counts].filter(([, n]) => n >= logged.length * 0.05).map(([value]) => value);
  const changes = (events ?? []).filter((e) => e.type === 'setpoint' && (e.mbar ?? 0) > 0);
  const counted = logged.length || changes.some((e) => e.timeSeconds > 0) ? changes : [];
  const values = [...held, ...counted.map((e) => bar(/** @type {number} */ (e.mbar)))];
  if (!values.length) return null;
  return { low: Math.min(...values), high: Math.max(...values) };
}
