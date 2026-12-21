// @ts-check
// Several dive computers on one dive (task 2026-12-21-641): the profile's computer selector and its « Autres ordinateurs »
// layer. get_dive gives the main computer's profile (events, computerEvents, samples) and, in computerProfiles, the same for
// each other computer, whose times count from its own start (diveComputers[i].startSeconds after the main one's). Choosing
// another computer only changes the profile drawn: the dive's values (its maximum depth, duration, gas use) stay the main
// computer's, and the choice is not kept.
import { runningMeanDepth } from './mean-depth.js';

/**
 * @typedef {{
 *   index: number,
 *   name: string,
 *   short: string,
 *   main: boolean,
 *   maxDepthMm: number,
 *   durationSeconds: number,
 *   startSeconds: number,
 * }} ProfileComputer
 * `index`: the core's index (0 is the main computer); `name`: its nickname, else its model (« Shearwater Petrel 3 »);
 * `short`: the name without its brand (« Petrel 3 »), unless a nickname names it
 */

/**
 * @typedef {{ index: number, name: string, timeSeconds: number[], depthMm: number[] }} OtherCurve
 * An other computer's depths, its times moved onto the shown computer's clock.
 */

/**
 * The computer's name without its brand: « Perdix AI » for « Shearwater Perdix AI ». A nickname is kept whole.
 * @param {{ model?: string, nickname?: string }} c
 * @param {readonly string[]} vendors the brands libdivecomputer knows (dc-images.js, DC_BRANDS.vendors)
 */
export function shortComputerName(c, vendors) {
  const model = (c.model ?? '').trim();
  const nickname = (c.nickname ?? '').trim();
  if (nickname && nickname !== model) return nickname;
  const lower = model.toLowerCase();
  let cut = 0;
  for (const v of vendors) {
    const prefix = `${v.toLowerCase()} `;
    if (lower.startsWith(prefix) && prefix.length > cut && model.length > prefix.length) cut = prefix.length;
  }
  return model.slice(cut).trim() || model;
}

/**
 * The computers the selector lists: the main one, then each other one whose profile the core gave, in the dive's order.
 * Fewer than two: no selector, no « Autres ordinateurs ».
 * @param {Pick<import('benthic-core').DiveDetail, 'diveComputers'|'computerProfiles'|'maxDepthMm'|'durationSeconds'>} dive
 * @param {readonly string[]} vendors
 * @returns {ProfileComputer[]}
 */
export function profileComputers(dive, vendors) {
  const list = dive.diveComputers ?? [];
  /** @type {ProfileComputer[]} */
  const out = [];
  list.forEach((c, index) => {
    if (index > 0 && !dive.computerProfiles?.[index]?.samples?.timeSeconds?.length) return;
    const name = (c.nickname || c.model || '').trim();
    out.push({
      index,
      name,
      short: shortComputerName(c, vendors),
      main: index === 0,
      maxDepthMm: c.maxDepthMm ?? (index === 0 ? dive.maxDepthMm : 0),
      durationSeconds: c.durationSeconds ?? (index === 0 ? dive.durationSeconds : 0),
      startSeconds: c.startSeconds ?? 0,
    });
  });
  return out;
}

/**
 * The profile of one computer: the main one's at the top of get_dive, another one's in computerProfiles.
 * @param {import('benthic-core').DiveDetail} dive
 * @param {number} index
 * @returns {{ samples: import('benthic-core').DiveSamples, computerEvents: import('benthic-core').ComputerEvent[]|undefined,
 *   divemode: string, maxDepthMm: number, durationSeconds: number }}
 */
export function computerProfile(dive, index) {
  const other = index > 0 ? dive.computerProfiles?.[index] : null;
  if (!other) return { samples: dive.samples, computerEvents: dive.computerEvents, divemode: dive.divemode, maxDepthMm: dive.maxDepthMm, durationSeconds: dive.durationSeconds };
  const c = dive.diveComputers?.[index];
  return {
    samples: other.samples,
    computerEvents: other.computerEvents,
    divemode: c?.divemode || dive.divemode,
    maxDepthMm: c?.maxDepthMm || Math.max(0, ...other.samples.depthMm),
    durationSeconds: c?.durationSeconds || other.samples.timeSeconds[other.samples.timeSeconds.length - 1] || 0,
  };
}

/**
 * The other computers' depth curves on the shown computer's clock: a sample taken `t` seconds after its computer started
 * is drawn at `t + start - shownStart`.
 * @param {import('benthic-core').DiveDetail} dive
 * @param {ProfileComputer[]} computers
 * @param {number} shown the index of the computer drawn
 * @returns {OtherCurve[]}
 */
export function otherCurves(dive, computers, shown) {
  const base = computers.find((c) => c.index === shown)?.startSeconds ?? 0;
  return computers
    .filter((c) => c.index !== shown)
    .map((c) => {
      const samples = c.index === 0 ? dive.samples : dive.computerProfiles?.[c.index]?.samples;
      const shift = c.startSeconds - base;
      return { index: c.index, name: c.short, timeSeconds: (samples?.timeSeconds ?? []).map((s) => s + shift), depthMm: samples?.depthMm ?? [] };
    })
    .filter((c) => c.timeSeconds.length > 0);
}

/**
 * A curve's depth at a time, between its two nearest samples; null outside the time it covers.
 * @param {{ timeSeconds: number[], depthMm: number[] }} curve
 * @param {number} seconds
 * @returns {number|null}
 */
export function depthAt(curve, seconds) {
  const t = curve.timeSeconds;
  const n = t.length;
  if (!n || seconds < t[0] || seconds > t[n - 1]) return null;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= seconds) lo = mid;
    else hi = mid;
  }
  if (t[hi] === t[lo] || seconds <= t[lo]) return curve.depthMm[lo];
  if (seconds >= t[hi]) return curve.depthMm[hi];
  return Math.round(curve.depthMm[lo] + ((curve.depthMm[hi] - curve.depthMm[lo]) * (seconds - t[lo])) / (t[hi] - t[lo]));
}

/**
 * What the profile draws for the computer chosen (`wanted`, the main one when the dive has no such computer): the selector's
 * list, that computer's profile, its mean depth (the dive's for the main computer, else worked out from its samples) and the
 * other computers' curves.
 * @param {import('benthic-core').DiveDetail} dive
 * @param {number} wanted
 * @param {readonly string[]} vendors
 */
export function profileView(dive, wanted, vendors) {
  const computers = profileComputers(dive, vendors);
  const computer = computers.length > 1 && computers.some((c) => c.index === wanted) ? wanted : 0;
  const profile = computerProfile(dive, computer);
  const means = computer === 0 ? [] : runningMeanDepth(profile.samples.timeSeconds, profile.samples.depthMm);
  return {
    computers,
    computer,
    ...profile,
    meanDepthMm: computer === 0 ? dive.meanDepthMm : (means[means.length - 1] ?? 0),
    others: computers.length > 1 ? otherCurves(dive, computers, computer) : [],
  };
}
