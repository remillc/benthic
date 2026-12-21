// @ts-check
// The values at the profile's cursor (task 2026-12-20-635): what the bar above the chart shows, in its order (time apart):
// Profondeur, the running average depth (« Moy. 21,4 m », task 2026-12-21-640), each other dive computer's depth when the « Autres ordinateurs » layer is on
// (« Petrel 3 97 ft », task 2026-12-21-641), Température, each cylinder's pressure when the « Pression » layer is on (task 2026-12-21-636), ppO₂ when its layer is on,
// the O₂ cells (« Cellules C1 1,30 · C2 1,33 ») and the setpoint (« Consigne 1,3 ») when theirs are (task 2026-12-21-638), then what the dive computer recorded at that point: in deco an
// « En déco » badge, its stop (« Palier 20 ft · 3 min ») and the time to surface (« TTS 14 min »), otherwise its no-deco
// limit (« NDL 12 min »); then the CNS. A value the dive does not have is left out. Only the computer's logged values
// (get_dive's samples: ndlSeconds, ttsSeconds, stopDepthMm, stopSeconds, inDeco, cnsPercent), never ones Benthic computes.

/**
 * @typedef {{ key: 'depth'|'mean'|`other${number}`|'temperature'|'ppo2'|'cells'|'setpoint'|'deco'|'stop'|'tts'|'ndl'|'cns'|`pressure${number}`, label: string, value: string,
 *   parts?: { name: string, colour: number, value: string }[] }} ReadoutItem `parts`: the cells, each name in its colour
 */

/** Whole minutes, rounded up as Subsurface shows them (« NDL: %umin », div_up). @param {number} seconds */
export const upMinutes = (seconds) => Math.ceil(seconds / 60);

/**
 * @param {import('benthic-core').DiveSamples} samples
 * @param {number} i the sample at the cursor
 * @param {{
 *   t: (key: string, params?: Record<string, string>) => string,
 *   depth: (mm: number) => string,
 *   temperature: (mk: number) => string,
 *   pressure: (bar: number) => string,
 *   temperatureLabel: string,
 *   ppo2: boolean,
 *   pressures?: ReadoutItem[],
 *   cells?: { name: string, colour: number, value: string }[],
 *   setpoint?: string,
 *   mean?: string,
 *   others?: { index: number, name: string, value: string }[],
 * }} o the app's texts and formats; `temperatureLabel` empty: the temperature left out (its layer is off); `ppo2`: the ppO₂ layer is on;
 *   `pressures`: the cylinders' items when the « Pression » layer is on (profile-pressure.js, pressureReadout); `cells`: the
 *   cells' values when « Cellules O₂ » is on (profile-o2.js, cellReadout); `setpoint`: the setpoint when « Consigne » is on;
 *   `mean`: the average depth from the start to the cursor (mean-depth.js), left out when empty; `others`: each other computer's depth at
 *   that time (profile-computers.js), when « Autres ordinateurs » is on
 * @returns {ReadoutItem[]}
 */
export function readoutItems(samples, i, o) {
  /** @type {ReadoutItem[]} */
  const items = [];
  const minutes = (/** @type {number} */ s) => o.t('profile.minutesValue', { m: String(upMinutes(s)) });
  items.push({ key: 'depth', label: o.t('profile.depth'), value: o.depth(samples.depthMm[i]) });
  if (o.mean) items.push({ key: 'mean', label: o.t('profile.meanShort'), value: o.mean });
  for (const c of o.others ?? []) items.push({ key: `other${c.index}`, label: c.name, value: c.value });
  const mk = samples.temperatureMk?.[i] ?? 0;
  if (mk > 0 && o.temperatureLabel) items.push({ key: 'temperature', label: o.temperatureLabel, value: o.temperature(mk) });
  if (o.pressures) items.push(...o.pressures);
  if (o.ppo2 && samples.ppo2Mbar?.[i] > 0) items.push({ key: 'ppo2', label: o.t('profile.ppo2'), value: o.pressure(samples.ppo2Mbar[i] / 1000) });
  if (o.cells?.length) items.push({ key: 'cells', label: o.t('profile.cells'), value: o.cells.map((c) => `${c.name} ${c.value}`).join(' · '), parts: o.cells });
  if (o.setpoint) items.push({ key: 'setpoint', label: o.t('profile.setpoint'), value: o.setpoint });
  const inDeco = samples.inDeco?.[i] === 1;
  if (inDeco) {
    items.push({ key: 'deco', label: '', value: o.t('profile.inDeco') });
    const stop = samples.stopDepthMm?.[i] ?? 0;
    if (stop > 0) {
      const time = samples.stopSeconds?.[i] ?? 0;
      items.push({ key: 'stop', label: o.t('profile.stop'), value: time > 0 ? `${o.depth(stop)} · ${minutes(time)}` : o.depth(stop) });
    }
    const tts = samples.ttsSeconds?.[i] ?? -1;
    if (tts > 0) items.push({ key: 'tts', label: o.t('profile.tts'), value: minutes(tts) });
  } else {
    const ndl = samples.ndlSeconds?.[i] ?? -1;
    if (ndl >= 0) items.push({ key: 'ndl', label: o.t('profile.ndl'), value: minutes(ndl) });
  }
  const cns = samples.cnsPercent?.[i] ?? -1;
  if (cns >= 0) items.push({ key: 'cns', label: o.t('profile.cns'), value: `${cns}\u00A0%` });
  return items;
}

/**
 * The computer's stops as a path (the « Déco » layer): a stepped line, flat at each stop and vertical where the stop changes,
 * that starts and closes at the surface; a plain line when the computer stores a continuous ceiling (it changes at most
 * samples) rather than rounded stops. `area` closes it along the surface, for the light fill above it.
 * @param {number[]} times seconds
 * @param {number[]} stops mm, 0 where none
 * @param {(s: number) => number} x
 * @param {(mm: number) => number} y
 * @param {number[]} [indices] the samples to draw (decimated); all by default
 * @returns {{ edge: string, area: string }|null}
 */
export function decoStopPath(times, stops, x, y, indices) {
  const list = indices ?? times.map((_, i) => i);
  if (!list.length || !stops.some((v) => v > 0)) return null;
  let changes = 0;
  for (let k = 1; k < list.length; k++) if (stops[list[k]] !== stops[list[k - 1]]) changes++;
  const stepped = changes <= list.length / 4;
  const f = (/** @type {number} */ v) => v.toFixed(1);
  let edge = `M${f(x(times[list[0]]))},${f(y(0))}`;
  let previous = 0;
  for (const i of list) {
    const px = f(x(times[i]));
    if (stepped && stops[i] !== previous) edge += `L${px},${f(y(previous))}`;
    edge += `L${px},${f(y(stops[i]))}`;
    previous = stops[i];
  }
  const end = f(x(times[list[list.length - 1]]));
  if (previous !== 0) edge += `L${end},${f(y(0))}`;
  return { edge, area: `${edge}Z` };
}

/**
 * Where a curve's bubble wants to sit at the cursor (Christian, 21 December 2026): south-east of its dot, `offset` px
 * below it and to its right; to its left when it would run past the chart's right edge, above it when it would run past
 * the bottom. spreadBubbles() then moves the bubbles apart.
 * @param {{ dot: number, px: number, height: number, width: number }} bubble the dot's place (px), the bubble's size
 * @param {{ right: number, bottom: number, offset: number }} chart the chart's right and bottom edges (px), the offset
 * @returns {{ y: number, left: boolean }} the wanted top, and whether the bubble goes left of the dot
 */
export function bubbleAnchor(bubble, chart) {
  const below = bubble.dot + chart.offset;
  const y = below + bubble.height > chart.bottom ? bubble.dot - chart.offset - bubble.height : below;
  const left = bubble.px + chart.offset + bubble.width > chart.right;
  return { y, left };
}

/**
 * The bubbles of the curves at the cursor, moved apart vertically so that none overlaps another (task 635): sorted by
 * their wanted top, each pushed down under the one above, then the whole column pulled back up if it runs past `bottom`.
 * @param {{ y: number, height: number }[]} wanted each bubble's wanted top and its height, in px
 * @param {number} gap px between two bubbles
 * @param {number} top the highest top allowed
 * @param {number} bottom the lowest bottom allowed
 * @returns {number[]} each bubble's top, in the input's order
 */
export function spreadBubbles(wanted, gap, top, bottom) {
  const order = wanted.map((b, i) => ({ ...b, i })).sort((a, b) => a.y - b.y);
  /** @type {number[]} */
  const tops = new Array(wanted.length);
  let floor = top;
  for (const b of order) {
    const y = Math.max(b.y, floor);
    tops[b.i] = y;
    floor = y + b.height + gap;
  }
  // Too low: lift the column from its last bubble up, keeping the gaps.
  let ceiling = bottom;
  for (let k = order.length - 1; k >= 0; k--) {
    const b = order[k];
    const y = Math.min(tops[b.i], ceiling - b.height);
    tops[b.i] = y;
    ceiling = y - gap;
  }
  return tops;
}
