// @ts-check
// « Correction du lest suggéré » (task 2026-12-18-625): how much « trop lourd » or « trop léger » moves the next weight
// suggestion (lib/weight-suggestion.js). The setting is kept in grams, the one canonical unit (app setting
// `weightCorrectionGrams`, synced with the account's settings); 0 means the default, 2 lb or 1 kg after the weight unit
// of Réglages › Unités. Shown and applied in the weight unit, rounded to 0.5, so that switching units keeps the amount.

export const G_PER_LB = 453.59237;

/** @param {'kg'|'lbs'} unit grams per unit */
const per = (unit) => (unit === 'lbs' ? G_PER_LB : 1000);

/** The values of the list, in the unit. @param {'kg'|'lbs'} unit */
export const presets = (unit) => (unit === 'lbs' ? [1, 2, 3, 4] : [0.5, 1, 1.5, 2]);

/** The default, in the unit: 2 lb or 1 kg (the amount before the setting existed). @param {'kg'|'lbs'} unit */
export const defaultAmount = (unit) => (unit === 'lbs' ? 2 : 1);

/** Rounded to 0.5. @param {number} v */
const half = (v) => Math.round(v * 2) / 2;

/**
 * The amount in the unit, as shown and applied: the stored grams converted and rounded to 0.5, or the default.
 * @param {number|null|undefined} grams the setting, 0 or absent for the default
 * @param {'kg'|'lbs'} unit
 */
export function correctionAmount(grams, unit) {
  if (!(typeof grams === 'number' && Number.isFinite(grams) && grams > 0)) return defaultAmount(unit);
  const v = half(grams / per(unit));
  return v > 0 ? v : 0.5;
}

/**
 * The amount applied to the suggestion, in grams.
 * @param {number|null|undefined} grams the setting
 * @param {'kg'|'lbs'} unit
 */
export const correctionGrams = (grams, unit) => correctionAmount(grams, unit) * per(unit);

/**
 * A typed value, in grams: a number greater than 0 (a comma or a point for the decimals), rounded to 0.5 in the unit;
 * null when empty or invalid, the field then goes back to the previous value.
 * @param {string} text
 * @param {'kg'|'lbs'} unit
 * @returns {number|null}
 */
export function parseCorrection(text, unit) {
  const clean = String(text ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  const v = half(Number(clean));
  if (!(v > 0) || v > 100) return null;
  return v * per(unit);
}
