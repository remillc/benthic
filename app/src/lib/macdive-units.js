// @ts-check
// MacDive's « Canadian » units. A MacDive XML export says its units in `<units>`: Metric, Imperial, or Canadian, which
// gives depths in feet, pressures in psi and tank sizes in cubic feet, as Imperial does, but temperatures in Celsius.
// Subsurface's MacDive.xslt knows only Imperial and reads every other value as metric, so a Canadian file came in with
// its feet taken as metres (a 54 m dive shown at 179.5 m) and its psi as bar. Subsurface is never modified: before the
// core reads such a file, Benthic marks it Imperial and gives its temperatures in Fahrenheit, which the stylesheet then
// converts back to Celsius. Every other file is left as it is.

/** The first bytes of a file are enough to tell a MacDive export: its doctype and `<units>` come before the first dive. */
export const MACDIVE_HEAD_BYTES = 4096;

/** The temperature elements MacDive.xslt reads (and the misspelt `tempair`/`temlow` it also accepts). */
const TEMPERATURES = ['tempAir', 'tempHigh', 'tempLow', 'tempair', 'temlow', 'temperature'];

/**
 * Whether the start of a file is a MacDive export in Canadian units.
 * @param {string} head the first bytes of the file, as text
 */
export function isCanadianMacDive(head) {
  return /<dives[\s>]/.test(head) && /<units>\s*Canadian\s*<\/units>/i.test(head);
}

/** @param {number} celsius */
const toFahrenheit = (celsius) => Math.round((celsius * 9 / 5 + 32) * 10000) / 10000;

/**
 * A MacDive export in Canadian units rewritten in Imperial units, for Subsurface's stylesheet; any other text unchanged.
 * Only `<units>` and the temperatures change: depths, pressures and sizes are already in Imperial units.
 * @param {string} xml
 * @returns {string}
 */
export function canadianToImperial(xml) {
  if (!isCanadianMacDive(xml.slice(0, MACDIVE_HEAD_BYTES * 4))) return xml;
  const pattern = new RegExp(`<(${TEMPERATURES.join('|')})>\\s*(-?\\d+(?:\\.\\d+)?)\\s*</\\1>`, 'g');
  return xml
    .replace(/<units>\s*Canadian\s*<\/units>/i, '<units>Imperial</units>')
    .replace(pattern, (_, name, value) => `<${name}>${toFahrenheit(Number(value))}</${name}>`);
}
