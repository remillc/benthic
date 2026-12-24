// @ts-check
// The dive computer's events on the profile (task 2026-12-21-639; bureau-profil-evenements,
// detail-zoom-plein-ecran-evenements-android, android-tablette-profil-plein-ecran-evenements-paysage):
// - every event the computer recorded (get_dive's computerEvents) is a dot on the depth curve at its time, its icon just
//   above it; the icon carries the meaning (one per kind), alerts in amber, the rest in near-black, never colour alone;
// - an event that lasts (a SAMPLE_FLAGS_BEGIN then a SAMPLE_FLAGS_END of the same type and name) colours the stretch of the
//   depth curve it covers in red, its mark in the middle of that stretch (as the boards draw it; Christian, 21 December 2026);
// - marks too close to be told apart become one amber badge with their count, which lists them;
// - what is skipped follows Subsurface for desktop (profile-widget/diveeventitem.cpp, isInteresting and setupPixmap): a gas
//   change at the start or at the surface, a « surface » event within 30 s of either end, an event whose severity is
//   « state » (the computer's internal bookkeeping), and the setpoint changes (the « Consigne » layer draws them).

// Pure: the texts and formats are handed in (node:test, tests/app/profile-events.test.mjs).

/** libdivecomputer's parser_sample_event_t (libdivecomputer/include/libdivecomputer/parser.h). */
const EV = /** @type {const} */ ({
  DECOSTOP: 1,
  RBT: 2,
  ASCENT: 3,
  CEILING: 4,
  WORKLOAD: 5,
  TRANSMITTER: 6,
  VIOLATION: 7,
  BOOKMARK: 8,
  SURFACE: 9,
  SAFETYSTOP: 10,
  GASCHANGE: 11,
  SAFETYSTOP_VOLUNTARY: 12,
  SAFETYSTOP_MANDATORY: 13,
  DEEPSTOP: 14,
  CEILING_SAFETYSTOP: 15,
  FLOOR: 16,
  DIVETIME: 17,
  MAXDEPTH: 18,
  OLF: 19,
  PO2: 20,
  AIRTIME: 21,
  RGBM: 22,
  HEADING: 23,
  TISSUELEVEL: 24,
  GASCHANGE2: 25,
});
const FLAG_BEGIN = 1;
const FLAG_END = 2;
/** SAMPLE_FLAGS_SEVERITY_*: bits 2 to 4. */
const severityOf = (/** @type {number} */ flags) => (flags >> 2) & 7;
const SEVERITY_STATE = 1;
const SEVERITY_WARN = 3;
const SEVERITY_ALARM = 4;
/** Subsurface's SURFACE_THRESHOLD (core/divecomputer.h): only below 75 cm is it diving. */
const SURFACE_MM = 750;
/** A dive's first gas change this soon after the first sample is its start gas (dive 1387: « Air » at a few seconds, 1.5 m). */
const START_GAS_SECONDS = 60;

/**
 * Each kind of event: its icon (Icon.svelte; icones-graphique, task 2026-12-24-672), whether it is an alert (amber), and
 * whether its stretch is drawn in red when it lasts. `other`: the computer's own words, an alert when its severity says so.
 * `mode` and `tissue` have no icon of their own: « i », with their own words.
 * @type {Record<string, { icon: string, alert: boolean, red?: boolean }>}
 */
export const EVENT_KINDS = {
  bookmark: { icon: 'eventBookmark', alert: false },
  gas: { icon: 'eventCylinder', alert: false },
  mode: { icon: 'eventInfo', alert: false },
  ascent: { icon: 'eventAscent', alert: true, red: true },
  violation: { icon: 'eventMissedStop', alert: true, red: true },
  ceiling: { icon: 'eventCeiling', alert: true, red: true },
  ppo2: { icon: 'eventExclaim', alert: true, red: true },
  deco: { icon: 'eventSafetyStop', alert: false },
  safetyStop: { icon: 'eventSafetyStop', alert: false },
  deepStop: { icon: 'eventDeepStop', alert: false },
  battery: { icon: 'eventBattery', alert: true },
  ndl: { icon: 'eventNdl', alert: true },
  depth: { icon: 'eventDepth', alert: true },
  time: { icon: 'eventClock', alert: true },
  rbt: { icon: 'eventRbt', alert: true },
  oxygen: { icon: 'eventGauge', alert: true },
  transmitter: { icon: 'eventSignal', alert: true },
  workload: { icon: 'eventWorkload', alert: true },
  tissue: { icon: 'eventInfo', alert: true },
  heading: { icon: 'eventHeading', alert: false },
  surface: { icon: 'eventSurface', alert: false },
  other: { icon: 'eventInfo', alert: false },
};

/**
 * The kind of an event, from libdivecomputer's type and Subsurface's name (core/libdivecomputer.cpp, get_event_name: « deco
 * stop », « rbt », « ceiling (safety stop) », « OLF », …) or the computer's own text (type 26, SAMPLE_EVENT_STRING: « Low
 * battery », « Approaching NDL », …); null for what is never drawn as an event (a setpoint change).
 * @param {import('benthic-core').ComputerEvent} ev
 * @returns {keyof typeof EVENT_KINDS|null}
 */
export function eventKind(ev) {
  const name = (ev.name ?? '').toLowerCase();
  const t = ev.type;
  if (name === 'sp change') return null;
  if (t === EV.GASCHANGE || t === EV.GASCHANGE2 || name === 'gaschange') return 'gas';
  if (name === 'modechange') return 'mode';
  if (t === EV.BOOKMARK || name === 'bookmark' || name === 'marker') return 'bookmark';
  if (t === EV.ASCENT || /ascen|speed/.test(name)) return 'ascent';
  if (t === EV.VIOLATION || /violation|missed/.test(name)) return 'violation';
  if (t === EV.CEILING || t === EV.CEILING_SAFETYSTOP || /ceiling/.test(name)) return 'ceiling';
  if (t === EV.PO2 || /p\s?o₂|ppo2|po2/.test(name)) return 'ppo2';
  if (/batter/.test(name)) return 'battery';
  if (t === EV.TRANSMITTER || /transmitter|tank pressure|tank data/.test(name)) return 'transmitter';
  if (t === EV.SAFETYSTOP || t === EV.SAFETYSTOP_VOLUNTARY || t === EV.SAFETYSTOP_MANDATORY || /safety stop/.test(name)) return 'safetyStop';
  if (t === EV.DEEPSTOP || /deep ?stop/.test(name)) return 'deepStop';
  if (/\bndl\b|no[- ]?deco|no[- ]?stop/.test(name)) return 'ndl';
  if (t === EV.DECOSTOP || t === EV.FLOOR || /deco|below floor/.test(name)) return 'deco';
  if (t === EV.RBT || t === EV.AIRTIME || /\brgt\b|\brbt\b|airtime/.test(name)) return 'rbt';
  if (t === EV.DIVETIME || /dive ?time/.test(name)) return 'time';
  if (t === EV.MAXDEPTH || /depth/.test(name)) return 'depth';
  if (t === EV.OLF || /\bolf\b|\bcns\b|\botu\b/.test(name)) return 'oxygen';
  if (t === EV.WORKLOAD || /workload/.test(name)) return 'workload';
  if (t === EV.TISSUELEVEL || t === EV.RGBM || /tissue/.test(name)) return 'tissue';
  if (t === EV.HEADING || name === 'heading') return 'heading';
  if (t === EV.SURFACE || name === 'surface') return 'surface';
  return 'other';
}

/**
 * @typedef {{
 *   key: string,
 *   kind: keyof typeof EVENT_KINDS,
 *   icon: string,
 *   alert: boolean,
 *   red: boolean,
 *   timeSeconds: number,
 *   durationSeconds: number,
 *   depthMm: number,
 *   drawSeconds: number,
 *   drawDepthMm: number,
 *   event: import('benthic-core').ComputerEvent,
 * }} ProfileEvent
 * `timeSeconds` and `depthMm` are the event's own (its start); `drawSeconds` and `drawDepthMm` where its mark sits: the middle
 * of its red stretch for an alert that lasts, else the event itself.
 */

/**
 * The depth at a time, between the two samples around it.
 * @param {ArrayLike<number>} times
 * @param {ArrayLike<number>} depths
 * @param {number} at seconds
 */
export function depthAt(times, depths, at) {
  const n = times.length;
  if (!n) return 0;
  if (at <= times[0]) return depths[0];
  if (at >= times[n - 1]) return depths[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= at) lo = mid;
    else hi = mid;
  }
  const span = times[hi] - times[lo];
  return span > 0 ? depths[lo] + ((depths[hi] - depths[lo]) * (at - times[lo])) / span : depths[lo];
}

/**
 * The events the profile draws, in time order, each with its kind, its depth and its duration (a begin joined to its end).
 * @param {import('benthic-core').ComputerEvent[]|undefined|null} events get_dive's computerEvents
 * @param {{ timeSeconds: ArrayLike<number>, depthMm: ArrayLike<number> }} samples
 * @returns {ProfileEvent[]}
 */
export function profileEvents(events, samples) {
  const times = samples.timeSeconds;
  const depths = samples.depthMm;
  if (!events?.length || !times.length) return [];
  const first = times[0];
  const last = times[times.length - 1];
  const sorted = [...events].sort((a, b) => a.timeSeconds - b.timeSeconds);
  /** @type {ProfileEvent[]} */
  const list = [];
  /** An open « begin » per type and name, waiting for its end. @type {Map<string, ProfileEvent>} */
  const open = new Map();
  /** Whether a gas change came earlier: the first one, in the first minute, is the start gas, not a change. */
  let gasSeen = false;
  sorted.forEach((ev, n) => {
    const kind = eventKind(ev);
    if (!kind) return;
    const gas = kind === 'gas';
    // A gas change of type 25 keeps its cylinder in its flags: no severity nor begin / end there.
    const flags = gas ? 0 : ev.flags ?? 0;
    const at = ev.timeSeconds;
    if (at < first || at > last) return;
    const depth = depthAt(times, depths, at);
    const startGas = gas && !gasSeen && at - first <= START_GAS_SECONDS;
    if (gas) gasSeen = true;
    if (gas && (at === 0 || at === first || depth < SURFACE_MM || startGas)) return;
    if (kind === 'surface' && (at <= 30 || at + 30 >= last)) return;
    const pairKey = `${ev.type}\u0000${ev.name}`;
    if (flags & FLAG_END && !(flags & FLAG_BEGIN)) {
      const begin = open.get(pairKey);
      if (begin) {
        begin.durationSeconds = Math.max(0, at - begin.timeSeconds);
        open.delete(pairKey);
        return;
      }
    }
    const severity = severityOf(flags);
    if (severity === SEVERITY_STATE) return;
    const look = EVENT_KINDS[kind];
    const alert = look.alert || severity === SEVERITY_ALARM || (kind === 'other' && severity === SEVERITY_WARN);
    /** @type {ProfileEvent} */
    const mark = { key: `e${n}`, kind, icon: look.icon, alert, red: !!look.red, timeSeconds: at, durationSeconds: 0, depthMm: depth, drawSeconds: at, drawDepthMm: depth, event: ev };
    list.push(mark);
    if (flags & FLAG_BEGIN && !(flags & FLAG_END)) open.set(pairKey, mark);
  });
  for (const m of list) {
    if (!m.red || m.durationSeconds <= 0) continue;
    m.drawSeconds = m.timeSeconds + m.durationSeconds / 2;
    m.drawDepthMm = depthAt(times, depths, m.drawSeconds);
  }
  return list;
}

/**
 * The stretches of the depth curve drawn in red: an alert that lasts (ascent too fast, ppO₂ out of range, missed stop).
 * @param {ProfileEvent[]} marks
 * @returns {{ key: string, start: number, end: number }[]}
 */
export function redStretches(marks) {
  return marks.filter((m) => m.red && m.durationSeconds > 0).map((m) => ({ key: m.key, start: m.timeSeconds, end: m.timeSeconds + m.durationSeconds }));
}

/**
 * A stretch of the depth curve as a path: from its start to its end, through the samples between them.
 * @param {ArrayLike<number>} times
 * @param {ArrayLike<number>} depths
 * @param {number} start seconds
 * @param {number} end seconds
 * @param {(s: number) => number} x
 * @param {(mm: number) => number} y
 */
export function stretchPath(times, depths, start, end, x, y) {
  const f = (/** @type {number} */ v) => v.toFixed(1);
  let d = `M${f(x(start))},${f(y(depthAt(times, depths, start)))}`;
  for (let i = 0; i < times.length; i++) if (times[i] > start && times[i] < end) d += `L${f(x(times[i]))},${f(y(depths[i]))}`;
  return `${d}L${f(x(end))},${f(y(depthAt(times, depths, end)))}`;
}

/**
 * @typedef {{ key: string, marks: ProfileEvent[], timeSeconds: number, depthMm: number, alert: boolean }} EventGroup
 */

/**
 * The marks as drawn: one per event, or one badge for events whose marks would overlap (closer than `gapPx` on the screen to
 * the first of their group). A group sits at its first mark (`drawSeconds`: the middle of a red stretch).
 * @param {ProfileEvent[]} marks
 * @param {(s: number) => number} x the screen x of a time
 * @param {number} gapPx
 * @returns {EventGroup[]}
 */
export function groupEvents(marks, x, gapPx) {
  /** @type {EventGroup[]} */
  const groups = [];
  /** @type {number} */
  let anchor = -Infinity;
  for (const m of [...marks].sort((a, b) => a.drawSeconds - b.drawSeconds)) {
    const px = x(m.drawSeconds);
    const current = groups[groups.length - 1];
    if (current && px - anchor < gapPx) {
      current.marks.push(m);
      current.alert ||= m.alert;
      continue;
    }
    anchor = px;
    groups.push({ key: m.key, marks: [m], timeSeconds: m.drawSeconds, depthMm: m.drawDepthMm, alert: m.alert });
  }
  return groups;
}

/**
 * The events at the cursor: the ones that last and cover its time, and the others within `toleranceSeconds` of it; alerts
 * first.
 * @param {ProfileEvent[]} marks
 * @param {number} at seconds
 * @param {number} toleranceSeconds
 */
export function eventsAt(marks, at, toleranceSeconds) {
  return marks
    .filter((m) => (m.durationSeconds > 0 && at >= m.timeSeconds - toleranceSeconds && at <= m.timeSeconds + m.durationSeconds) || Math.abs(at - m.timeSeconds) <= toleranceSeconds)
    .sort((a, b) => Number(b.alert) - Number(a.alert));
}

/**
 * The ascent rate over an event (its stretch, else the 30 s after it), in mm per minute; 0 when the diver did not go up.
 * @param {ArrayLike<number>} times
 * @param {ArrayLike<number>} depths
 * @param {ProfileEvent} m
 */
export function ascentRate(times, depths, m) {
  const span = m.durationSeconds > 0 ? m.durationSeconds : 30;
  const rise = depthAt(times, depths, m.timeSeconds) - depthAt(times, depths, m.timeSeconds + span);
  return rise > 0 ? (rise / span) * 60 : 0;
}

/**
 * An event's words: its name (« Remontée trop rapide »), its value (« 18 m/min », « EAN50 », « ppO₂ 1,65 ») and how long
 * it lasted (« pendant 2 min »). The computer's own text (kind `other`) is shown as it is: computer data, never translated.
 * @param {ProfileEvent} m
 * @param {{
 *   t: (key: string, params?: Record<string, string>) => string,
 *   depth: (mm: number) => string,
 *   ppo2: (bar: number) => string,
 *   minutes: (seconds: number) => string,
 *   times: ArrayLike<number>,
 *   depths: ArrayLike<number>,
 *   ppo2Mbar?: ArrayLike<number>|null,
 *   cylinders: { gas: string }[],
 * }} o
 * @returns {{ title: string, value: string, during: string }}
 */
export function eventText(m, o) {
  const ev = m.event;
  const title = m.kind === 'other' ? ev.name || o.t('profile.event.other') : o.t(`profile.event.${m.kind}`);
  let value = '';
  if (m.kind === 'gas') {
    const cylinder = ev.cylinder ?? -1;
    value = cylinder >= 0 ? (o.cylinders[cylinder]?.gas ?? '') : gasName(ev.value, o.t);
  } else if (m.kind === 'mode') {
    value = o.t(`detail.modes.${['OC', 'CCR', 'PSCR', 'Freedive'][ev.value] ?? 'OC'}`);
  } else if (m.kind === 'ascent') {
    const rate = ascentRate(o.times, o.depths, m);
    if (rate > 0) value = o.t('profile.event.rate', { depth: o.depth(rate) });
  } else if (m.kind === 'ppo2') {
    const at = nearest(o.times, m.timeSeconds);
    const mbar = at >= 0 ? (o.ppo2Mbar?.[at] ?? 0) : 0;
    if (mbar > 0) value = `${o.t('profile.ppo2')} ${o.ppo2(mbar / 1000)}`;
  } else if (ev.value && m.kind !== 'bookmark' && m.kind !== 'surface') {
    // As Subsurface for desktop shows it: the computer's raw value, without a unit it does not give.
    value = String(ev.value);
  }
  const during = m.durationSeconds > 0 ? o.t('profile.event.during', { duration: o.minutes(m.durationSeconds) }) : '';
  return { title, value, during };
}

/** A gas change's mix from its value (O₂ % in the low 16 bits, He % in the high ones), when its cylinder is unknown. */
function gasName(/** @type {number} */ value, /** @type {(key: string) => string} */ t) {
  const o2 = value & 0xffff;
  const he = value >>> 16;
  if (!o2) return '';
  if (he) return `${o2}/${he}`;
  if (o2 === 21) return t('gas.air');
  return `EAN${o2}`;
}

/** The sample nearest a time. @param {ArrayLike<number>} times @param {number} at */
function nearest(times, at) {
  let best = -1;
  let gap = Infinity;
  for (let i = 0; i < times.length; i++) {
    const d = Math.abs(times[i] - at);
    if (d < gap) {
      gap = d;
      best = i;
    } else if (times[i] > at) break;
  }
  return best;
}

/**
 * Where the event badge goes in the values bar: after the diver's values (depth, average, temperature, pressures, ppO₂,
 * cells, setpoint), before what the computer recorded (deco, stop, TTS, NDL, CNS).
 * @param {{ key: string }[]} items profile-readout.js's readoutItems
 */
export function eventBadgeIndex(items) {
  const at = items.findIndex((item) => ['deco', 'stop', 'tts', 'ndl', 'cns'].includes(item.key));
  return at < 0 ? items.length : at;
}
