<script>
  // @ts-check
  // <DiveProfile> (spec, section 4, "Profil", "Axes" and "Temperature curve"):
  // depth over time, surface at the top; water column; graduated depth and
  // time axes; finger cursor; filter chips for the layers: water temperature
  // (off by default like the others, todo 124), gas, ppO2, ceiling
  // and tissues, each offered only when the dive has the data.
  import Icon from './Icon.svelte';
  import { waterBottomColor } from '../lib/water-column.js';
  import { depthUnit, depthValue, formatDepth, formatDuration, formatMinSec, formatNumber, formatPartialPressure, formatTemperature, formatTimeOfDay } from '../lib/format.js';
  import { entryExitTimes, meanLabelY } from '../lib/profile-times.js';
  import { profileTimeAxis } from '../lib/profile-time-axis.js';
  import { tissueColor } from '../lib/tissues.js';
  import { slide } from 'svelte/transition';
  import { reducedMotion } from '../lib/reduced-motion.js';
  import { t } from '../lib/i18n.js';
  import { layout, phoneDevice } from '../lib/layout.svelte.js';
  import { deviceStore } from '../lib/device-store.js';
  import { decimate, changesAt } from '../lib/profile-decimate.js';
  import { readLayers, saveLayers, sessionLayers, setLayer } from '../lib/profile-layers.js';
  import { depthRange, keptDepthRange, depthTicks, fullWindow, isWhole, nearestIndex, panBy, pinchWindow, timeTicks as zoomTimeTicks, zoomAt, STEP_FACTOR } from '../lib/profile-zoom.js';

  /**
   * @type {{
   *   samples: import('benthic-core').DiveSamples,
   *   cylinders: import('benthic-core').Cylinder[],
   *   divemode: string,
   *   maxDepthMm: number,
   *   durationSeconds: number,
   *   startIso?: string,
   *   meanDepthMm?: number,
   *   prefs: import('benthic-core').Prefs,
   * }}
   */
  // `hover` (desktop, task 2026-11-15-169): the mouse pointer reads the values without a press:
  // a dashed line, a dot on the curve and a dark tooltip next to it. Otherwise the chart is the Android tablet's
  // (task 2026-12-10-571): its hint line, axes, mean line and chips.
  // `onenlarge` (desktop, task 2026-11-15-194): « Agrandir le profil », a double click on the profile (Ctrl+P in the
  // detail pane). Desktop choices are kept between sessions; phone and tablet choices are shared between profiles
  // until the app closes.
  // `onfullscreen` (task 2026-12-18-626): the ⤢ button in the card's top right corner, and on a phone turning it to landscape,
  // open the full-screen view (components/ProfileFullscreen.svelte). That view draws this component with `big`: the chart fills
  // its frame (`overlay` drawn over it), shows the time window `view` (seconds) with the depth axis fitted to it, reports pinches, drags, double taps
  // and the wheel through `onview`, reads values in a tooltip, and hands its chips to `header`.
  let {
    samples,
    cylinders,
    divemode,
    maxDepthMm,
    durationSeconds,
    startIso,
    meanDepthMm = 0,
    prefs,
    hover = false,
    onenlarge = undefined,
    onfullscreen = undefined,
    big = false,
    view = null,
    onview = undefined,
    oninteract = undefined,
    header = undefined,
    overlay = undefined,
  } = $props();
  /** The desktop's detail draws the tablet's chart scaled down; its full-screen view does not. */
  const scaled = $derived(hover && !big);

  let desktopLayers = $state(readLayers(deviceStore));
  const layersOn = $derived(hover ? desktopLayers : $sessionLayers);
  /** @param {import('../lib/profile-layers.js').Layer} layer @param {boolean} on */
  function remember(layer, on) {
    if (hover) {
      desktopLayers = setLayer(desktopLayers, layer, on);
      saveLayers(deviceStore, desktopLayers);
    } else {
      sessionLayers.update((layers) => setLayer(layers, layer, on));
    }
  }

  const uid = $props.id();
  /** The frame's width, in px. */
  let frameWidth = $state(320);
  /** The frame's height (full screen only: the chart fills it). */
  let frameHeight = $state(300);
  /**
   * The drawing's width. Phone and tablet: the frame's. Desktop (task 2026-12-10-571, bureau-carnet-profil-droite): the
   * Android tablet's chart (811 wide, as in android-tablette-accueil-paysage) is drawn at the scale the mock-up shows it
   * in its 558 px pane, whatever the pane's width (decided on 16 December 2026): the curve stretches with the pane, the
   * text and the height stay at the mock-up's size.
   */
  const width = $derived(scaled ? frameWidth / DESK_SCALE : frameWidth);
  /** Frame pixels per drawing unit. */
  const drawScale = $derived(scaled ? DESK_SCALE : 1);
  let shown = $state(0);
  /**
   * Keeps the width state at the element's width. A ResizeObserver reports it after the browser has laid the page out, so
   * the width is not read (forced layout) in the middle of a change of the page, as bind:clientWidth does.
   * @param {HTMLElement} node
   */
  function widthOf(node) {
    const observer = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1].contentRect;
      const w = Math.round(box.width);
      if (w && w !== frameWidth) frameWidth = w;
      const h = Math.round(box.height);
      if (h && h !== frameHeight) frameHeight = h;
      // Shown again after being hidden (a pane, a tab): the labels can be measured now.
      if (w) shown++;
    });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
  /** The chart's height without the gas band: fixed in a card, the frame's in full screen. */
  const HEIGHT = $derived(big ? Math.max(120, frameHeight - (gasLayer ? BAND + 4 : 0)) : 184);
  /**
   * The desktop's scale: the mock-up draws the Android tablet's 811-wide chart (task 2026-12-10-571) in a 558 px pane
   * (bureau-carnet-profil-droite at 1440 px).
   */
  const DESK_SCALE = 558 / 811;
  // Full screen (detail-zoom-plein-ecran-android): 40 px for the depths, 8 above, 24 under the plot for the time axis alone.
  const MARGIN_LEFT = $derived(big ? 40 : 30);
  const MARGIN_TOP = $derived(big ? 8 : 6);
  // Under the plot: the time axis (21), then the row of entry and exit times (16).
  const MARGIN_BOTTOM = $derived(big ? 24 : 37);
  const BAND = 22;

  const times = $derived(samples.timeSeconds);
  const depths = $derived(samples.depthMm);
  const tMax = $derived(Math.max(1, times.length ? times[times.length - 1] : durationSeconds));
  /** The time window shown: the whole dive in a card, `view` in full screen. */
  const win = $derived(big && view ? view : fullWindow(tMax));
  const dMax = $derived.by(() => {
    // A loop, not Math.max(...depths): a spread of a very long dive overflows the call stack.
    let deepest = Math.max(1, maxDepthMm);
    for (let i = 0; i < depths.length; i++) if (depths[i] > deepest) deepest = depths[i];
    return deepest;
  });

  // Depth axis: a labelled graduation with a grid line every 40 ft (10 m),
  // the first label with the unit; a 5 px tick every 10 ft (2 m).
  const ticks = $derived.by(() => {
    const feet = prefs.length === 'ft';
    const mmPerUnit = feet ? 304.8 : 1000;
    const major = feet ? 40 : 10;
    const minor = feet ? 10 : 2;
    const end = Math.floor(dMax / mmPerUnit / minor) * minor;
    /** @type {{ value: number, mm: number, major: boolean }[]} */
    const list = [];
    for (let v = 0; v <= end + 1e-9; v += minor) list.push({ value: v, mm: v * mmPerUnit, major: v % major === 0 });
    return { list };
  });

  /** Width of a time label in the axis's font (a canvas, so that the axis can be chosen before it is drawn). */
  let measureCanvas = /** @type {CanvasRenderingContext2D|null} */ (null);
  /** @param {string} text */
  function labelWidth(text) {
    const sample = svgEl?.querySelector('.bc-dive-profile--time-label');
    if (typeof document !== 'undefined' && sample) {
      measureCanvas ??= document.createElement('canvas').getContext('2d');
      if (measureCanvas) {
        const style = getComputedStyle(sample);
        measureCanvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return measureCanvas.measureText(text).width;
      }
    }
    return text.length * 6.5;
  }

  // Time axis (lib/profile-time-axis.js): the plot ends at the exit, the ticks on round minutes inside it. A label every
  // 20 min (10 or 5 for short dives), the last one with the unit; the desktop too, as the tablet (task 2026-12-10-571). A
  // wider step when the labels would come closer than 12 px. Minor ticks halfway.
  const timeTicks = $derived.by(() => {
    void fontsLoaded;
    const axis = profileTimeAxis({ seconds: tMax, plotWidth, rightRoom: MARGIN_RIGHT, everyUnit: false, unit: t('units.minutes'), labelWidth });
    return { ...axis, everyUnit: false };
  });

  // Water temperature: the samples (0 where unknown) in the display unit,
  // on their own scale, labelled on the right.
  const temperature = $derived.by(() => {
    const mk = samples.temperatureMk;
    if (!mk || !mk.some((v) => v > 0)) return null;
    const fahrenheit = prefs.temperature === 'F';
    /** @param {number} v */
    const unit = (v) => {
      const c = v / 1000 - 273.15;
      return fahrenheit ? (c * 9) / 5 + 32 : c;
    };
    const values = mk.filter((v) => v > 0).map(unit);
    let lo = Math.floor(Math.min(...values));
    let hi = Math.ceil(Math.max(...values));
    if (hi - lo < 2) {
      lo -= 1;
      hi = lo + 2;
    }
    return { mk, unit, lo, hi, symbol: fahrenheit ? '°F' : '°C' };
  });
  const temperatureAvailable = $derived(temperature !== null);
  const temperatureLayer = $derived(layersOn.includes('temperature'));
  const showTemperature = $derived(temperatureAvailable && temperatureLayer);

  // ppO2: the samples in bar, on their own 0 to 1.6 bar scale on the right,
  // with the 1.4 and 1.6 bar limits as light dashed lines.
  const PPO2_MAX = 1.6;
  const ppo2Available = $derived(samples.ppo2Mbar.some((v) => v > 0));
  const ppo2Layer = $derived(layersOn.includes('ppo2'));
  const showPpo2 = $derived(ppo2Available && ppo2Layer);

  // Only one right-hand scale is drawn: the last one turned on.
  const rightScale = $derived(
    [...layersOn].reverse().find((l) => (l === 'temperature' && showTemperature) || (l === 'ppo2' && showPpo2)) ?? null,
  );

  const MARGIN_RIGHT = $derived(big ? 34 : rightScale ? 28 : 18);
  const plotWidth = $derived(Math.max(10, width - MARGIN_LEFT - MARGIN_RIGHT));
  const plotHeight = $derived(HEIGHT - MARGIN_TOP - MARGIN_BOTTOM);
  // The deepest point sits just above the time axis.
  const scaleHeight = $derived(big ? plotHeight : plotHeight - 1);
  /** Full screen: the depths of the window, with room above and below (lib/profile-zoom.js). */
  // Full screen: the depth axis fits the window on a zoom and stays put on a pan (lib/profile-zoom.js, keptDepthRange).
  /** @type {{ lo: number, hi: number }|null} */
  let keptDepth = null;
  /** @type {import('../lib/profile-zoom.js').TimeWindow|null} */
  let keptWin = null;
  const depthWindow = $derived.by(() => {
    if (!big) return { lo: 0, hi: dMax };
    const range = keptDepthRange(keptDepth, keptWin, win, depthRange(times, depths, win));
    keptDepth = range;
    keptWin = win;
    return range;
  });
  /** The time at the plot's left edge and the seconds its width shows. */
  const tStart = $derived(big ? win.start : 0);
  const tSpan = $derived(big ? Math.max(1, win.end - win.start) : timeTicks.axisSeconds);
  /** @param {number} s */
  const x = (s) => MARGIN_LEFT + ((s - tStart) / tSpan) * plotWidth;
  /** @param {number} mm */
  const y = (mm) => MARGIN_TOP + ((mm - depthWindow.lo) / (depthWindow.hi - depthWindow.lo)) * scaleHeight;
  /** Full screen: the labelled depths and times of the window. */
  const bigDepthTicks = $derived(big ? depthTicks(depthWindow.lo, depthWindow.hi, plotHeight, prefs.length === 'ft') : []);
  const bigTimeTicks = $derived(big ? zoomTimeTicks(win, plotWidth, t('units.minutes')) : []);

  // The samples each curve draws: all of them for a short profile, else a few per pixel column
  // (lib/profile-decimate.js). Worked out again when the plot's width changes, not at each cursor move.
  /** @param {ArrayLike<number>} values @param {(i: number) => boolean} [valid] @param {(i: number) => boolean} [must] */
  const drawn = (values, valid, must) =>
    decimate(times, values, { width: plotWidth, tMin: big ? win.start : 0, tMax: big ? win.end : tMax, valid, must }) ?? times.map((_, i) => i);
  const switches = $derived(changesAt(samples.cylinder));
  const depthIndices = $derived.by(() => {
    const ceiling = samples.ceilingMm;
    const violation = (/** @type {number} */ i) => !!ceiling && ceiling[i] > depths[i];
    return drawn(depths, undefined, (i) => switches(i) || (i > 0 && violation(i) !== violation(i - 1)));
  });

  const paths = $derived.by(() => {
    if (!times.length) return null;
    let line = '';
    for (const i of depthIndices) line += `${line ? 'L' : 'M'}${x(times[i]).toFixed(1)},${y(depths[i]).toFixed(1)}`;
    const last = times.length - 1;
    const water = `${line}L${x(times[last]).toFixed(1)},${y(0).toFixed(1)}L${x(times[0]).toFixed(1)},${y(0).toFixed(1)}Z`;
    return { line, water };
  });

  /** @param {number} millikelvin */
  function yTemperature(millikelvin) {
    if (!temperature) return MARGIN_TOP;
    const { unit, lo, hi } = temperature;
    return MARGIN_TOP + ((hi - unit(millikelvin)) / (hi - lo)) * scaleHeight;
  }

  const temperaturePath = $derived.by(() => {
    if (!temperature) return '';
    const { mk } = temperature;
    let d = '';
    let pen = false;
    for (const i of drawn(mk, (k) => mk[k] > 0, switches)) {
      if (!(mk[i] > 0)) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${x(times[i]).toFixed(1)},${yTemperature(mk[i]).toFixed(1)}`;
      pen = true;
    }
    return d;
  });
  /** @param {number} bar */
  const yPpo2 = (bar) => MARGIN_TOP + (1 - Math.min(bar, PPO2_MAX) / PPO2_MAX) * scaleHeight;
  const ppo2Path = $derived.by(() => {
    if (!ppo2Available) return '';
    let d = '';
    for (const i of drawn(samples.ppo2Mbar, undefined, switches)) d += `${d ? 'L' : 'M'}${x(times[i]).toFixed(1)},${yPpo2(samples.ppo2Mbar[i] / 1000).toFixed(1)}`;
    return d;
  });
  const ppo2Labels = $derived([
    { y: MARGIN_TOP + 4, text: formatNumber(1.6, 1) },
    { y: yPpo2(1.4) + 4, text: formatNumber(1.4, 1) },
    { y: MARGIN_TOP + scaleHeight + 4, text: '0' },
  ]);

  // Ceiling: the core's calculated ceiling (gradient factors of the settings),
  // an area from the surface down to it, as on the planner.
  const ceilingMm = $derived(samples.ceilingMm);
  // The computer's ceiling (or the computed one for a dive without deco data); with « Plafond
  // calculé » in Settings, the computed one is drawn beside it as a dashed line.
  const calcCeilingMm = $derived(samples.calcCeilingMm ?? null);
  const calcCeilingEdge = $derived.by(() => {
    if (!calcCeilingMm || !calcCeilingMm.some((v) => v > 0) || !times.length) return null;
    let edge = '';
    for (const i of drawn(calcCeilingMm)) edge += `${edge ? 'L' : 'M'}${x(times[i]).toFixed(1)},${y(calcCeilingMm[i]).toFixed(1)}`;
    return edge;
  });
  const ceilingAvailable = $derived((!!ceilingMm && ceilingMm.some((v) => v > 0)) || !!calcCeilingEdge);
  const ceilingLayer = $derived(layersOn.includes('ceiling'));
  const ceilingShape = $derived.by(() => {
    if (!ceilingAvailable || !ceilingMm || !times.length) return null;
    let edge = '';
    for (const i of drawn(ceilingMm)) edge += `${edge ? 'L' : 'M'}${x(times[i]).toFixed(1)},${y(ceilingMm[i]).toFixed(1)}`;
    const last = times.length - 1;
    return { edge, area: `${edge}L${x(times[last]).toFixed(1)},${y(0).toFixed(1)}L${x(times[0]).toFixed(1)},${y(0).toFixed(1)}Z` };
  });

  // Tissues: 16 compartments, flat in the samples; bars at the cursor, or at
  // the end of the dive.
  const tissueData = $derived(samples.tissues);
  const tissuesAvailable = $derived(!!tissueData && tissueData.length >= 16 && tissueData.length === times.length * 16);
  const tissuesLayer = $derived(layersOn.includes('tissues'));
  const T_HEIGHT = 56;
  const T_TOP = 4;
  const T_BOTTOM = 40;
  const T_GAP = 4;
  const tissuesWidth = $derived(Math.max(10, frameWidth - 24));
  const tissueBar = $derived((tissuesWidth - 15 * T_GAP) / 16);
  const tissueValues = $derived.by(() => {
    if (!tissuesAvailable || !tissueData) return [];
    const i = cursor ?? times.length - 1;
    return Array.from({ length: 16 }, (_, c) => tissueData[16 * i + c]);
  });
  /** @param {number} percent */
  const tissueHeight = (percent) => (Math.max(0, Math.min(percent, 110)) / 100) * (T_BOTTOM - T_TOP);

  const temperatureLabels = $derived.by(() => {
    if (!temperature) return [];
    const { lo, hi, symbol } = temperature;
    const mid = (lo + hi) / 2;
    return [
      { y: MARGIN_TOP + 4, text: `${hi}${symbol}` },
      { y: MARGIN_TOP + scaleHeight / 2 + 4, text: `${Number.isInteger(mid) ? mid : mid.toFixed(1)}°` },
      { y: MARGIN_TOP + scaleHeight + 4, text: `${lo}°` },
    ];
  });

  // Gas layer: one band per mix, from the cylinder being breathed.
  const gasSegments = $derived.by(() => {
    /** @type {{start: number, end: number, name: string, oxygen: boolean}[]} */
    const list = [];
    const rebreather = divemode === 'CCR' || divemode === 'PSCR';
    for (let i = 0; i < times.length; i++) {
      const c = samples.cylinder[i];
      const cyl = c >= 0 ? cylinders[c] : null;
      const name = cyl ? cyl.gas : rebreather ? t('profile.rebreather') : '';
      const oxygen = cyl ? cyl.o2Permille > 210 : false;
      const previous = list[list.length - 1];
      if (previous && previous.name === name) previous.end = times[i];
      else list.push({ start: times[i], end: times[i], name, oxygen });
    }
    return list.filter((s) => s.name);
  });
  const gasAvailable = $derived(gasSegments.length > 0);
  const gasLayer = $derived(layersOn.includes('gas'));

  // Cursor: a finger on the profile places a vertical line and shows time and depth.
  /** @type {number|null} */
  let cursor = $state(null);

  /** The time under a screen x, in seconds. @param {number} clientX */
  function timeAt(clientX) {
    const r = svgEl?.getBoundingClientRect();
    if (!r) return tStart;
    // In the drawing's units: the desktop's chart is scaled to its frame.
    const at = (clientX - r.left) * (r.width ? width / r.width : 1);
    return tStart + ((at - MARGIN_LEFT) / plotWidth) * tSpan;
  }

  /** @param {{ clientX: number }} e */
  function placeCursor(e) {
    if (big) {
      const span = win.end - win.start;
      guide = span > 0 ? Math.min(1, Math.max(0, (timeAt(e.clientX) - win.start) / span)) : 0.5;
      return;
    }
    const i = nearestIndex(times, Math.min(tMax, timeAt(e.clientX)));
    if (i >= 0) cursor = i;
  }

  // Full screen (Christian, 19 December 2026): the dashed guide is always there, so the diver sees how to read the
  // values. It keeps its place on the screen (`guide`, a share of the window's width, the middle at first): a pan or a
  // zoom slides the curve under it and its values follow. A press on it grabs it and a drag moves it; a tap elsewhere
  // puts it there.
  let guide = $state(0.5);
  $effect(() => {
    if (!big || !times.length) return;
    const i = nearestIndex(times, win.start + guide * (win.end - win.start));
    if (i >= 0) cursor = i;
  });
  /** Within this distance of the guide (px), a press grabs it. */
  const GRAB_PX = 24;
  /** The guide's x on the screen. */
  function guideClientX() {
    const r = svgEl?.getBoundingClientRect();
    if (!r || cursor === null) return NaN;
    return r.left + x(times[cursor]) * (r.width ? r.width / width : 1);
  }

  /** @param {PointerEvent} e */
  function move(e) {
    if (big) return gestureMove(e);
    if (e.buttons || e.pointerType === 'touch' || (hover && e.pointerType === 'mouse')) placeCursor(e);
  }

  /** Desktop: the mouse leaving the profile hides the reading. */
  function leave(/** @type {PointerEvent} */ e) {
    if (hover && e.pointerType === 'mouse' && !big) cursor = null;
  }

  // --- Full screen (task 2026-12-18-626): the gestures. One finger: a tap or a hold reads the values; a drag pans when zoomed
  // (reads them when the whole dive shows, as in the card); a double tap zooms ×2 there. Two fingers pinch (the time axis
  // around their middle). A mouse: the same with the button; its pointer alone reads the values; the wheel zooms.
  const HOLD_MS = 350;
  const SLOP_PX = 6;
  const DOUBLE_TAP_MS = 300;
  /** @type {Map<number, { x: number, y: number }>} */
  const pointers = new Map();
  let gesture = {
    /** @type {'none'|'pending'|'pan'|'read'|'pinch'} */
    mode: 'none',
    x: 0,
    y: 0,
    win: fullWindow(0),
    distance: 0,
    anchor: 0,
    /** @type {ReturnType<typeof setTimeout>|undefined} */
    hold: undefined,
  };
  let lastTap = { at: 0, x: 0, y: 0 };

  /** The plot's width on the screen, in px. */
  function plotPx() {
    const r = svgEl?.getBoundingClientRect();
    return r && r.width ? (plotWidth * r.width) / width : plotWidth;
  }

  function twoFingers() {
    const [a, b] = [...pointers.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), mid: (a.x + b.x) / 2 };
  }

  /** @param {PointerEvent} e */
  function gestureDown(e) {
    oninteract?.();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      /** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser no longer knows (a synthetic one): no capture.
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(gesture.hold);
    if (pointers.size === 2) {
      const { distance, mid } = twoFingers();
      gesture = { ...gesture, mode: 'pinch', win, distance, anchor: timeAt(mid), hold: undefined };
      return;
    }
    if (pointers.size > 2) return;
    // A press on the guide grabs it at once: the drag moves it, whatever the zoom.
    if (Math.abs(e.clientX - guideClientX()) <= GRAB_PX) {
      gesture = { ...gesture, mode: 'read', x: e.clientX, y: e.clientY, win, hold: undefined };
      return;
    }
    gesture = {
      ...gesture,
      mode: 'pending',
      x: e.clientX,
      y: e.clientY,
      win,
      hold: setTimeout(() => {
        if (gesture.mode !== 'pending') return;
        gesture.mode = 'read';
        placeCursor({ clientX: gesture.x });
      }, HOLD_MS),
    };
  }

  /** @param {PointerEvent} e */
  function gestureMove(e) {
    if (!pointers.has(e.pointerId)) {
      // A mouse without its button: it reads the values, as the desktop's card does.
      if (e.pointerType === 'mouse' && !e.buttons) placeCursor(e);
      return;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.mode === 'pinch' && pointers.size === 2) {
      const { distance, mid } = twoFingers();
      const r = svgEl?.getBoundingClientRect();
      const left = r ? r.left + (MARGIN_LEFT * r.width) / width : 0;
      onview?.(pinchWindow(gesture.win, gesture.distance, distance, gesture.anchor, (mid - left) / plotPx(), tMax));
      return;
    }
    if (gesture.mode === 'pending' && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > SLOP_PX) {
      clearTimeout(gesture.hold);
      gesture.mode = isWhole(win, tMax) ? 'read' : 'pan';
    }
    if (gesture.mode === 'pan') {
      const seconds = -((e.clientX - gesture.x) / plotPx()) * (gesture.win.end - gesture.win.start);
      onview?.(panBy(gesture.win, seconds, tMax));
    } else if (gesture.mode === 'read') placeCursor(e);
  }

  /** @param {PointerEvent} e */
  function gestureUp(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    clearTimeout(gesture.hold);
    if (gesture.mode === 'pending' && e.type === 'pointerup') {
      const now = e.timeStamp;
      if (now - lastTap.at < DOUBLE_TAP_MS && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        lastTap = { at: 0, x: 0, y: 0 };
        onview?.(zoomAt(win, STEP_FACTOR, timeAt(e.clientX), tMax));
      } else {
        lastTap = { at: now, x: e.clientX, y: e.clientY };
        placeCursor(e);
      }
    }
    // A pinch ends when its first finger lifts: the other one starts nothing.
    gesture.mode = 'none';
  }

  /**
   * The wheel zooms around the pointer (Ctrl + wheel too, which would otherwise zoom the page); a sideways wheel or
   * trackpad pans. A listener that may cancel the event, so not Svelte's `onwheel`.
   * @param {SVGSVGElement} node
   */
  function wheel(node) {
    /** @param {WheelEvent} e */
    const on = (e) => {
      if (!big) return;
      e.preventDefault();
      oninteract?.();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      if (Math.abs(dx) > Math.abs(dy) && !e.ctrlKey) onview?.(panBy(win, (dx / plotPx()) * (win.end - win.start), tMax));
      else if (dy) onview?.(zoomAt(win, Math.exp(-dy * 0.002), timeAt(e.clientX), tMax));
    };
    node.addEventListener('wheel', on, { passive: false });
    return { destroy: () => node.removeEventListener('wheel', on) };
  }

  /** The tooltip under the mouse (desktop): its place in the frame and its two lines. */
  const tip = $derived.by(() => {
    if ((!hover && !big) || cursor === null) return null;

    const px = x(times[cursor]);
    const py = y(depths[cursor]);
    const water = showTemperature && temperature && temperature.mk[cursor] > 0 ? formatTemperature(temperature.mk[cursor], prefs) : '';
    const whole = Math.max(0, Math.round(times[cursor]));
    return {
      left: px * drawScale,
      top: py * drawScale,
      flip: px > width * 0.62,
      // Full screen (detail-zoom-plein-ecran-android): under the dot, above it near the bottom.
      up: big && py > HEIGHT * 0.6,
      first: big ? t('profile.minSec', { m: String(Math.floor(whole / 60)), s: String(whole % 60) }) : `${formatMinSec(times[cursor])} · ${formatDepth(depths[cursor], prefs)}`,
      // The values of the curves turned on, as the phone's readout: on one line under the mouse, one value per line in
      // full screen (Christian, 19 December 2026).
      lines: [
        big ? formatDepth(depths[cursor], prefs) : '',
        water,
        showPpo2 ? `${t('profile.ppo2')} ${formatPartialPressure(samples.ppo2Mbar[cursor] / 1000, 2)}` : '',
        ceilingLayer && ceilingMm ? `${t('profile.ceiling')} ${formatDepth(ceilingMm[cursor], prefs)}` : '',
        ceilingLayer && calcCeilingMm ? `${t('profile.ceilingCalc')} ${formatDepth(calcCeilingMm[cursor], prefs)}` : '',
        gasLayer ? (gasSegments.find((g) => times[cursor] >= g.start && times[cursor] <= g.end)?.name ?? '') : '',
      ].filter(Boolean),
    };
  });

  // Entry and exit times (the exit is the last sample) and the average depth.
  const ends = $derived(entryExitTimes(startIso, tMax, formatTimeOfDay));

  // The row of entry and exit times (task 2026-11-30-456): « Entrée 10:00 » starts at the left edge of the time axis's
  // « 0 » label, « Sortie 11:23 » ends at the right edge of its last label (or at the plot's right edge, the exit, when
  // that label sits further left). Both edges are read from the rendered labels
  // (their width depends on the font, the language and the minutes shown), again whenever the axis or the fonts change.
  /** @type {SVGSVGElement|undefined} */
  let svgEl = $state();
  let rowEdges = $state({ start: MARGIN_LEFT - 3, end: 0 });
  let fontsLoaded = $state(0);
  $effect(() => {
    if (typeof document === 'undefined' || !document.fonts) return;
    const again = () => fontsLoaded++;
    document.fonts.ready.then(again);
    document.fonts.addEventListener('loadingdone', again);
    return () => document.fonts.removeEventListener('loadingdone', again);
  });
  $effect(() => {
    // Read so that the effect runs again when the axis is laid out anew.
    void [plotWidth, timeTicks, ends, fontsLoaded, shown, t('units.minutes')];
    const labels = svgEl?.querySelectorAll('.bc-dive-profile--time-label');
    if (!labels?.length) return;
    const first = /** @type {SVGTextElement} */ (labels[0]).getBBox();
    const last = /** @type {SVGTextElement} */ (labels[labels.length - 1]).getBBox();
    // Not laid out (a hidden pane): measured when it shows.
    if (!first.width || !last.width) return;
    const next = { start: first.x, end: last.x + last.width };
    if (next.start !== rowEdges.start || next.end !== rowEdges.end) rowEdges = next;
  });
  const showMean = $derived(!big && meanDepthMm > 0 && times.length > 0);
  const meanY = $derived(y(meanDepthMm));
  const meanLabel = $derived(
    meanLabelY(
      meanY,
      ticks.list.filter((tick) => tick.major).map((tick) => y(tick.mm)),
      MARGIN_TOP + 4,
      MARGIN_TOP + scaleHeight,
    ),
  );

  const description = $derived(
    [
      t('profile.description', { depth: formatDepth(maxDepthMm, prefs), duration: formatDuration(durationSeconds) }),
      ends && t('profile.descriptionTimes', ends),
      showMean && t('profile.descriptionMean', { depth: formatDepth(meanDepthMm, prefs) }),
    ]
      .filter(Boolean)
      .join(' '),
  );

  /** @type {HTMLElement|undefined} */
  let rootEl = $state();
  // A phone turned to landscape while this profile is on screen opens the full-screen view (task 2026-12-18-626); the view
  // closes itself when the phone turns back (ProfileFullscreen.svelte).
  $effect(() => {
    if (!onfullscreen || big || !phoneDevice || typeof matchMedia === 'undefined') return;
    const landscape = matchMedia('(orientation: landscape)');
    const turned = () => {
      const el = rootEl;
      // Only the profile of the page shown, with nothing open over it.
      if (!landscape.matches || !el || !el.getClientRects().length || !el.closest('.page-current') || el.closest('.page-previous, .page-next')) return;
      if (document.querySelector('.modal-in:not(.toast), .bc-map-fullscreen, .bc-profile-fullscreen')) return;
      onfullscreen();
    };
    landscape.addEventListener('change', turned);
    return () => landscape.removeEventListener('change', turned);
  });
</script>

<div class="bc-dive-profile bc-dive-profile--profile bc-block no-swipeback" class:bc-dive-profile--big={big} bind:this={rootEl}>
  {#if big}
    {@render header?.(chipRow)}
  {/if}
  {#if onfullscreen && !big}
    <!-- ⤢ (task 2026-12-18-626, detail3-android): the full-screen view, in the card's top right corner. -->
    <button type="button" class="bc-dive-profile--expand" aria-label={t('profile.fullscreen')} title={hover ? t('profile.fullscreen') : undefined} onclick={() => onfullscreen()}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5" /></svg>
    </button>
  {/if}
  <!-- Desktop: the tooltip under the mouse carries the values; the line above keeps the hint. -->
  {#if !big}
  <div class="bc-dive-profile--readout bc-value" aria-hidden="true">
    {#if hover}
      <span class="bc-dive-profile--hint">{t('profile.hintHover')}</span>
    {:else if cursor !== null}
      <span>{t('profile.time')} <strong>{formatMinSec(times[cursor])}</strong></span>
      <span>{t('profile.depth')} <strong>{formatDepth(depths[cursor], prefs)}</strong></span>
      {#if showTemperature && temperature && temperature.mk[cursor] > 0}
        <span>{t('profile.water')} <strong class="bc-dive-profile--water">{formatTemperature(temperature.mk[cursor], prefs)}</strong></span>
      {/if}
      {#if showPpo2}
        <span>{t('profile.ppo2')} <strong>{formatPartialPressure(samples.ppo2Mbar[cursor] / 1000, 2)}</strong></span>
      {/if}
      {#if ceilingLayer && ceilingMm}
        <span>{t('profile.ceiling')} <strong>{formatDepth(ceilingMm[cursor], prefs)}</strong></span>
      {/if}
      {#if ceilingLayer && calcCeilingMm}
        <span>{t('profile.ceilingCalc')} <strong>{formatDepth(calcCeilingMm[cursor], prefs)}</strong></span>
      {/if}
    {:else}
      <span class="bc-dive-profile--hint">{t('profile.hint')}</span>
    {/if}
  </div>
  {/if}

  <div class="bc-dive-profile--frame" use:widthOf>
    <!-- Desktop: the drawing is scaled by DESK_SCALE; geometricPrecision scales its text with it (no hinting), so « Sortie »
         stays aligned with the axis's end. -->
    <svg
      bind:this={svgEl}
      use:wheel
      width={scaled ? '100%' : width}
      height={scaled ? undefined : HEIGHT + (gasLayer ? BAND + 4 : 0)}
      style:height={scaled ? 'auto' : undefined}
      style:text-rendering={scaled ? 'geometricPrecision' : undefined}
      viewBox={scaled ? `0 0 ${width} ${HEIGHT + (gasLayer ? BAND + 4 : 0)}` : undefined}
      role="img"
      aria-label={description}
      onpointerdown={big ? gestureDown : placeCursor}
      onpointermove={move}
      onpointerup={big ? gestureUp : undefined}
      onpointercancel={big ? gestureUp : undefined}
      onpointerleave={leave}
      ondblclick={big ? undefined : onenlarge}
    >
      <defs>
        {#if big}
          <!-- Full screen: the mock-ups' lighter water, from the plot's top to its bottom. -->
          <linearGradient id="water-{uid}" x1="0" y1={MARGIN_TOP} x2="0" y2={MARGIN_TOP + plotHeight} gradientUnits="userSpaceOnUse">
            <stop offset="0" style="stop-color: var(--bc-profile-zoom-water-top)" />
            <stop offset="1" style="stop-color: var(--bc-profile-zoom-water-bottom)" />
          </linearGradient>
        {:else}
        <linearGradient id="water-{uid}" x1="0" y1={y(0)} x2="0" y2={y(dMax)} gradientUnits="userSpaceOnUse">
          <stop offset="0" style="stop-color: var(--bc-water-top)" />
          <stop offset="1" style="stop-color: {waterBottomColor(maxDepthMm)}" />
        </linearGradient>
        {/if}
        {#if big}
          <clipPath id="plot-{uid}"><rect x={MARGIN_LEFT} y={MARGIN_TOP} width={plotWidth} height={plotHeight} /></clipPath>
        {/if}
      </defs>

      {#if big}
        <!-- Full screen: a grid line and a label at each round depth of the window, the first with its unit. -->
        {#each bigDepthTicks as tick, i (tick.value)}
          <line class="bc-dive-profile--grid" x1={MARGIN_LEFT} x2={MARGIN_LEFT + plotWidth} y1={y(tick.mm)} y2={y(tick.mm)} />
          <text class="bc-dive-profile--tick bc-value" x={MARGIN_LEFT - 4} y={y(tick.mm) + 4} text-anchor="end">{i === 0 ? `${tick.value} ${depthUnit(prefs)}` : tick.value}</text>
        {/each}
      {/if}

      <g clip-path={big ? `url(#plot-${uid})` : undefined}>
      {#each big ? [] : ticks.list as tick (tick.value)}
        {#if tick.major}
          <line class="bc-dive-profile--grid" x1={MARGIN_LEFT} x2={MARGIN_LEFT + plotWidth} y1={y(tick.mm)} y2={y(tick.mm)} />
          <text class="bc-dive-profile--tick bc-value" x={MARGIN_LEFT - 4} y={y(tick.mm) + 4} text-anchor="end"
            >{tick.value === 0 ? `0\u00A0${depthUnit(prefs)}` : tick.value}</text
          >
        {:else}
          <line class="bc-dive-profile--axis" x1={MARGIN_LEFT} x2={MARGIN_LEFT + 5} y1={y(tick.mm)} y2={y(tick.mm)} />
        {/if}
      {/each}

      {#if paths}
        <path d={paths.water} fill="url(#water-{uid})" />
        {#if ceilingLayer && ceilingShape}
          <path d={ceilingShape.area} class="bc-dive-profile--ceiling-area" />
          <path d={ceilingShape.edge} class="bc-dive-profile--ceiling-line" />
        {/if}
        {#if ceilingLayer && calcCeilingEdge}
          <path d={calcCeilingEdge} class="bc-dive-profile--ceiling-line bc-dive-profile--ceiling-calc" />
        {/if}
        <path d={paths.line} class="bc-dive-profile--trace-outline" />
        <path d={paths.line} class="bc-dive-profile--trace" />
      {/if}
      </g>

      <line class="bc-dive-profile--axis" x1={MARGIN_LEFT} x2={MARGIN_LEFT + plotWidth} y1={MARGIN_TOP + plotHeight} y2={MARGIN_TOP + plotHeight} />
      {#each big ? [] : timeTicks.list as tick (tick.m)}
        {@const tx = x(tick.m * 60)}
        <line class="bc-dive-profile--axis" x1={tx} x2={tx} y1={MARGIN_TOP + plotHeight} y2={MARGIN_TOP + plotHeight + (tick.major ? 6 : 4)} />
        {#if tick.label}
          <text class="bc-dive-profile--tick bc-dive-profile--time-label bc-value" x={tx} y={MARGIN_TOP + plotHeight + 17} text-anchor="middle"
            >{tick.label}</text
          >
        {/if}
      {/each}

      {#each bigTimeTicks as tick (tick.seconds)}
        {@const tx = x(tick.seconds)}
        <line class="bc-dive-profile--axis" x1={tx} x2={tx} y1={MARGIN_TOP + plotHeight} y2={MARGIN_TOP + plotHeight + 5} />
        <text class="bc-dive-profile--tick bc-value" x={tx} y={MARGIN_TOP + plotHeight + 17} text-anchor="middle">{tick.label}</text>
      {/each}

      {#if showMean}
        <line class="bc-dive-profile--mean" x1={MARGIN_LEFT} x2={x(tMax)} y1={meanY} y2={meanY} />
        <text class="bc-dive-profile--mean-label bc-value" x={MARGIN_LEFT - 4} y={meanLabel + 3} text-anchor="end"
          >{t('profile.mean', { depth: depthValue(meanDepthMm, prefs) })}</text
        >
      {/if}

      {#if ends && !big}
        <!-- Second label row, 15 px under the axis labels: « Entrée 10:00 » from the left edge of the « 0 » label,
             « Sortie 11:23 » to the right edge of the last time label (rowEdges, measured above), or to the plot's right
             edge, the exit, when that label sits further left. -->
        {@const rowY = MARGIN_TOP + plotHeight + 32}
        <text class="bc-dive-profile--tick bc-dive-profile--entry bc-value" x={rowEdges.start} y={rowY}>{`${t('profile.entry')} ${ends.entry}`}</text>
        <text class="bc-dive-profile--tick bc-dive-profile--exit bc-value" x={Math.max(rowEdges.end, MARGIN_LEFT + plotWidth)} y={rowY} text-anchor="end"
          >{`${t('profile.exit')} ${ends.exit}`}</text
        >
      {/if}

      <g clip-path={big ? `url(#plot-${uid})` : undefined}>
      {#if showPpo2}
        {#each [1.4, 1.6] as limit (limit)}
          <line class="bc-dive-profile--ppo2-limit" x1={MARGIN_LEFT} x2={MARGIN_LEFT + plotWidth} y1={yPpo2(limit)} y2={yPpo2(limit)} />
        {/each}
        <path d={ppo2Path} class="bc-dive-profile--ppo2" />
      {/if}
      {#if showTemperature}
        <path d={temperaturePath} class="bc-dive-profile--temperature" />
      {/if}
      </g>
      <!-- Full screen: no right-hand scale (detail-zoom-plein-ecran-android); the tooltip carries the values. -->
      {#if !big && rightScale === 'temperature'}
        {#each temperatureLabels as label (label.y)}
          <text class="bc-dive-profile--temperature-label bc-value" x={MARGIN_LEFT + plotWidth + 2} y={label.y}>{label.text}</text>
        {/each}
      {:else if !big && rightScale === 'ppo2'}
        {#each ppo2Labels as label (label.y)}
          <text class="bc-dive-profile--ppo2-label bc-value" x={MARGIN_LEFT + plotWidth + 2} y={label.y}>{label.text}</text>
        {/each}
      {/if}

      {#if gasLayer}
        {#each gasSegments as s, i (i)}
          {@const x1 = big ? Math.max(MARGIN_LEFT, x(s.start)) : x(s.start)}
          {@const x2 = Math.max(big ? Math.min(MARGIN_LEFT + plotWidth, x(s.end)) : x(s.end), x1 + 1)}
          {#if !big || (x(s.end) > MARGIN_LEFT && x(s.start) < MARGIN_LEFT + plotWidth)}
          <g class="bc-dive-profile--gas" class:bc-dive-profile--oxygen={s.oxygen}>
            <rect x={x1} y={HEIGHT + 2} width={x2 - x1} height={BAND} rx="3" />
            {#if x2 - x1 > 44}
              <text x={x1 + 6} y={HEIGHT + 2 + BAND / 2 + 4}>{s.name}</text>
            {/if}
          </g>
          {/if}
        {/each}
      {/if}

      {#if cursor !== null && (!big || tip)}
        <line class="bc-dive-profile--cursor" class:bc-dive-profile--cursor-hover={hover || big} x1={x(times[cursor])} x2={x(times[cursor])} y1={MARGIN_TOP} y2={MARGIN_TOP + (big ? plotHeight : scaleHeight)} />
        {#if hover || big}<circle class="bc-dive-profile--depth-dot" cx={x(times[cursor])} cy={y(depths[cursor])} r={big ? 5 : 4} />{/if}
        {#if showTemperature && temperature && temperature.mk[cursor] > 0}
          <circle class="bc-dive-profile--temperature-dot" cx={x(times[cursor])} cy={yTemperature(temperature.mk[cursor])} r="4" />
        {/if}
      {/if}
    </svg>
    {@render overlay?.()}
    {#if tip}
      <div class="bc-dive-profile--tip bc-value" class:bc-dive-profile--tip-left={tip.flip} class:bc-dive-profile--tip-up={tip.up} style:left="{tip.left}px" style:top="{tip.top}px" aria-hidden="true">
        <span>{tip.first}</span>
        {#if big}
          {#each tip.lines as line, i (i)}<span>{line}</span>{/each}
        {:else if tip.lines.length}<span>{tip.lines.join(' · ')}</span>{/if}
      </div>
    {/if}
  </div>

  {#if tissuesLayer && tissuesAvailable}
    <!-- Tissues: a separate drawing under the chart, so that the PDF sheet keeps the chart alone. Its appearance is animated
         (to-do #296): the band slides open and its 16 bars grow from their base, fast compartments first; none of it when the
         system asks for reduced motion. -->
    <div class="bc-dive-profile--tissues-box" transition:slide={{ duration: reducedMotion() ? 0 : 260 }}>
    <svg
      class="bc-dive-profile--tissues"
      width={tissuesWidth}
      height={T_HEIGHT}
      role="img"
      aria-label={t('profile.tissuesLabel')}
    >
      <path class="bc-dive-profile--tissue-limit" d="M0 {T_TOP} H{tissuesWidth}" />
      {#each tissueValues as percent, c (c)}
        {@const h = tissueHeight(percent)}
        <rect class="bc-dive-profile--tissue-bar" x={c * (tissueBar + T_GAP)} y={T_BOTTOM - h} width={tissueBar} height={h} rx="2" style:fill={tissueColor(percent)} style:animation-delay="{c * 18}ms" />
      {/each}
      <text class="bc-dive-profile--tick bc-value" x="0" y={T_HEIGHT - 4}>{t('desaturation.fast')}</text>
      <text class="bc-dive-profile--tick bc-value" x={tissuesWidth} y={T_HEIGHT - 4} text-anchor="end">{t('desaturation.slow')}</text>
    </svg>
    </div>
  {/if}

  <!-- A curve chip's face: the selected version (✓ and the label) and the plain one in the same cell, only one shown, so
       the chip is always as wide as its selected version and choosing a curve shifts nothing (Christian, 28 November 2026). -->
  {#snippet face(/** @type {boolean} */ on, /** @type {string} */ label)}
    <span class="bc-dive-profile--face">
      <span class="bc-dive-profile--face-on" class:bc-dive-profile--face-shown={on} aria-hidden={!on}><Icon name="check" size={18} weight={2.4} /><span class="chip-label">{label}</span></span>
      <span class="bc-dive-profile--face-off" class:bc-dive-profile--face-shown={!on} aria-hidden={on}><span class="chip-label">{label}</span></span>
    </span>
  {/snippet}
  <!-- Plafond is always offered on a profile, greyed out when the dive has no ceiling (Christian, 16 December 2026). -->
  <!-- In full screen the chips sit in the view's header (ProfileFullscreen.svelte), handed over as this snippet. -->
  {#snippet chipRow()}
  {#if times.length || temperatureAvailable || gasAvailable || ppo2Available || ceilingAvailable || tissuesAvailable}
    <div class="bc-dive-profile--layers" role="group" aria-label={t('profile.layers')}>
      <!-- MD3 filter chips, 48 px targets around 32 px chips (spec, section 3); the row scrolls sideways. -->
      {#if temperatureAvailable}
        <button
          type="button"
          class="bc-dive-profile--filter no-ripple"
          aria-pressed={temperatureLayer}
          onclick={() => remember('temperature', !temperatureLayer)}
        >
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!temperatureLayer} class:bc-dive-profile--chip-temperature={temperatureLayer}>
            {@render face(temperatureLayer, t(layout.phone && !big ? 'profile.temperatureShort' : 'profile.temperature'))}
          </span>
        </button>
      {/if}
      {#if gasAvailable}
        <button type="button" class="bc-dive-profile--filter no-ripple" aria-pressed={gasLayer} onclick={() => remember('gas', !gasLayer)}>
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!gasLayer} class:bc-dive-profile--chip-ink={gasLayer}>
            {@render face(gasLayer, t('profile.gas'))}
          </span>
        </button>
      {/if}
      {#if ppo2Available}
        <button
          type="button"
          class="bc-dive-profile--filter no-ripple"
          aria-pressed={ppo2Layer}
          onclick={() => remember('ppo2', !ppo2Layer)}
        >
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!ppo2Layer} class:bc-dive-profile--chip-ppo2={ppo2Layer}>
            {@render face(ppo2Layer, t('profile.ppo2'))}
          </span>
        </button>
      {/if}
      <button
        type="button"
        class="bc-dive-profile--filter no-ripple"
        disabled={!ceilingAvailable}
        aria-pressed={ceilingAvailable && ceilingLayer}
        onclick={() => remember('ceiling', !ceilingLayer)}
      >
        <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!(ceilingAvailable && ceilingLayer)} class:bc-dive-profile--chip-ceiling={ceilingAvailable && ceilingLayer}>
          {@render face(ceilingAvailable && ceilingLayer, t('profile.ceiling'))}
        </span>
      </button>
      {#if tissuesAvailable}
        <button type="button" class="bc-dive-profile--filter no-ripple" aria-pressed={tissuesLayer} onclick={() => remember('tissues', !tissuesLayer)}>
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!tissuesLayer} class:bc-dive-profile--chip-ink={tissuesLayer}>
            {@render face(tissuesLayer, t('profile.tissues'))}
          </span>
        </button>
      {/if}
    </div>
  {/if}
  {/snippet}
  {#if !big}{@render chipRow()}{/if}
</div>

<style>
  @layer bc.components {
    /* On the phone the profile is a band from edge to edge (white in the light
       themes); a tablet pane keeps the rounded card (spec, "Profile chart full
       width on the phone"). */
    .bc-dive-profile--profile {
      margin: 14px 0 0;
      overflow: hidden;
    }

    :global(.views.bc-tablet) .bc-dive-profile--profile {
      margin: 14px 16px 0;
      border-radius: 16px;
    }

    svg {
      display: block;
      overflow: visible;
    }

    .bc-dive-profile--readout {
      display: flex;
      flex-wrap: wrap;
      gap: 0 16px;
      min-height: 24px;
      padding: 8px 20px 0;
      align-items: baseline;
      font-size: 14px;
      color: var(--bc-text-2);

      strong {
        color: var(--bc-text);

        &.bc-dive-profile--water {
          color: var(--bc-temperature);
        }
      }
    }

    :global(.views.bc-tablet) .bc-dive-profile--readout {
      padding: 8px 12px 0;
    }

    /* The hint line is centred on a phone, at the start on a tablet and the desktop (android-tablette-accueil-paysage,
       bureau-carnet-profil-droite); the cursor readout stays at the start. */
    .bc-dive-profile--hint {
      flex: 1;
      text-align: center;
      font-size: 12px;
      :global(.views.bc-tablet) & {
        text-align: start;
      }
    }

    /* The chart is as wide as the screen minus the room its axis labels need:
       about 14 dp for the depths on the left, 26 dp for the temperatures on the right. */
    .bc-dive-profile--frame {
      position: relative;
      margin: 0 26px 0 14px;
      touch-action: pan-y;
      user-select: none;
    }

    :global(.views.bc-tablet) .bc-dive-profile--frame {
      margin: 0 12px;
    }

    .bc-dive-profile--grid {
      stroke: var(--bc-chart-grid);
      stroke-width: 1;
    }

    .bc-dive-profile--axis {
      stroke: var(--bc-text-2);
      stroke-width: 1;
    }

    .bc-dive-profile--temperature {
      fill: none;
      stroke: var(--bc-temperature);
      stroke-width: var(--bc-profile-main-width, var(--bc-profile-line-width));
      stroke-linejoin: round;
    }

    .bc-dive-profile--ppo2 {
      fill: none;
      stroke: var(--bc-oxygen);
      stroke-width: var(--bc-profile-line-width);
      stroke-linejoin: round;
    }

    .bc-dive-profile--ppo2-limit {
      stroke: var(--bc-oxygen);
      stroke-opacity: 0.4;
      stroke-width: 1;
      stroke-dasharray: 4 4;
    }

    .bc-dive-profile--ppo2-label {
      font-size: 10px;
      fill: var(--bc-oxygen);
    }

    /* The ceiling (as on the planner): an exception to the rule that keeps
       --bc-alarm for violations (spec, section 4). */
    .bc-dive-profile--ceiling-calc {
      stroke-dasharray: 4 3;
    }

    .bc-dive-profile--ceiling-area {
      fill: var(--bc-alarm);
      fill-opacity: 0.35;
    }

    .bc-dive-profile--ceiling-line {
      fill: none;
      stroke: var(--bc-alarm);
      stroke-width: var(--bc-profile-line-width);
    }

    .bc-dive-profile--tissue-limit {
      stroke: var(--bc-text-2);
      stroke-width: 1;
      stroke-dasharray: 3 3;
    }

    .bc-dive-profile--tissues {
      display: block;
      margin: 6px 12px 0;
      touch-action: pan-y;
    }

    /* to-do #296: each bar grows from its base when the band appears (the delays step from fast to slow compartments). */
    .bc-dive-profile--tissue-bar {
      transform-box: fill-box;
      transform-origin: 50% 100%;
      animation: bc-tissue-grow 360ms cubic-bezier(0.2, 0, 0, 1) both;
    }

    @keyframes bc-tissue-grow {
      from {
        transform: scaleY(0);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-dive-profile--tissue-bar {
        animation: none;
      }
    }

    .bc-dive-profile--temperature-label {
      font-size: 10px;
      fill: var(--bc-temperature);
    }

    /* Average depth: a thin dashed line across the whole profile, in the axis grey; 1 dp (task 2026-11-15-190). */
    .bc-dive-profile--mean {
      stroke: var(--bc-text-2);
      stroke-width: 1;
      stroke-dasharray: 4 3;
    }

    .bc-dive-profile--mean-label {
      font-size: 9px;
      fill: var(--bc-text-2);
    }

    /* The desktop app, in the tablet layout too: no sideways scrolling a mouse cannot do. */
    :global(html.bc-desktop-app) .bc-dive-profile--layers {
      flex-wrap: wrap;
      overflow-x: visible;
    }

    .bc-dive-profile--tick {
      font-size: 11px;
      fill: var(--bc-text-2);
    }

    /* Dark mode: an outline twice the line's width under it keeps it readable on the bright water. */
    .bc-dive-profile--trace-outline {
      fill: none;
      stroke: var(--bc-trace-outline);
      stroke-width: var(--bc-profile-halo-width);
      stroke-linejoin: round;
    }

    .bc-dive-profile--trace {
      fill: none;
      stroke: var(--bc-trace);
      stroke-width: var(--bc-profile-main-width, var(--bc-profile-line-width));
      stroke-linejoin: round;
    }

    .bc-dive-profile--cursor {
      stroke: var(--bc-cursor);
      stroke-width: 2;
      stroke-linecap: round;
    }

    /* Desktop hover (task 2026-11-15-169): a thin dashed line, a dot on the curve, a dark tooltip. */
    .bc-dive-profile--cursor-hover {
      stroke-width: 1;
      stroke-dasharray: 3 3;
    }
    .bc-dive-profile--depth-dot {
      fill: var(--bc-cursor);
      stroke: var(--bc-surface);
      stroke-width: 2;
    }
    .bc-dive-profile--tip {
      position: absolute;
      transform: translate(12px, -50%);
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--bc-inverse-surface);
      color: var(--bc-inverse-on-surface);
      font-size: 12px;
      line-height: 1.3;
      white-space: nowrap;
      pointer-events: none;
    }
    .bc-dive-profile--tip-left {
      transform: translate(calc(-100% - 12px), -50%);
    }

    /* ⤢ (task 2026-12-18-626, detail3-android): in the card's top right corner, the icon alone (no circle under it, Christian,
       19 December 2026); the 32 px button and its 48 px target stay. */
    .bc-dive-profile--profile {
      position: relative;
    }
    .bc-dive-profile--expand {
      position: absolute;
      top: 2px;
      right: 8px;
      z-index: 2;
      width: 32px;
      height: 32px;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 16px;
      border: 0;
      background: none;
      color: var(--bc-text);
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;

      /* A 48 px target around the 32 px button. */
      &::before {
        content: '';
        position: absolute;
        inset: -8px;
      }

      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: 2px;
      }
    }

    /* Full screen (detail-zoom-plein-ecran-android and the other four): the chart fills its frame, no card. */
    .bc-dive-profile--big {
      flex: 1;
      min-height: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      border-radius: 0;
      background: transparent;
      overflow: visible;

      .bc-dive-profile--frame {
        flex: 1;
        min-height: 0;
        margin: 0;
        padding: 4px 0;
        background: var(--bc-surface);
        /* The view handles every touch: pinch, drag, double tap. */
        touch-action: none;
        overflow: hidden;
      }

      .bc-dive-profile--frame svg {
        position: absolute;
        top: 4px;
        left: 0;
      }

      .bc-dive-profile--cursor {
        stroke: var(--bc-profile-zoom-accent);
      }
      .bc-dive-profile--depth-dot {
        fill: var(--bc-profile-zoom-accent);
      }

      /* The reading: under and right of the dot (above it near the bottom, left of it near the right edge). */
      .bc-dive-profile--tip {
        transform: translate(8px, 12px);
        gap: 0;
        padding: 4px 8px;
        line-height: 16px;
        background: var(--bc-profile-zoom-tip);
        color: var(--bc-profile-zoom-on-tip);
      }
      .bc-dive-profile--tip-left {
        transform: translate(calc(-100% - 8px), 12px);
      }
      .bc-dive-profile--tip-up {
        transform: translate(8px, calc(-100% - 4px));
      }
      .bc-dive-profile--tip-left.bc-dive-profile--tip-up {
        transform: translate(calc(-100% - 8px), calc(-100% - 4px));
      }
      .bc-dive-profile--tissues-box {
        background: var(--bc-surface);
      }

      /* The chips in the header: 30 px, 13 px text, outlined; a chosen one filled with its curve's colour, its text on it
         (Christian, 19 December 2026), without ✓. */
      .bc-dive-profile--layers {
        padding: 0;
        flex: 0 1 auto;
        min-width: 0;
      }
      .bc-dive-profile--chip {
        height: 30px;
        padding: 0 10px;
        border-radius: 8px;
        font-size: 13px;
        font-weight: 400;
        background: transparent;

        &.bc-dive-profile--chip-outline {
          box-shadow: inset 0 0 0 1px var(--bc-chip-outline);
        }
        &:not(.bc-dive-profile--chip-outline) {
          background: var(--bc-curve);
          color: var(--bc-on-action);
          box-shadow: none;

          .chip-label {
            color: var(--bc-on-action);
          }
        }
      }
      .bc-dive-profile--face > span:not(.bc-dive-profile--face-shown),
      .bc-dive-profile--face-on > :global(:not(.chip-label)) {
        display: none;
      }
    }

    .bc-dive-profile--temperature-dot {
      fill: var(--bc-temperature);
      stroke: var(--bc-block);
      stroke-width: 2;
    }

    .bc-dive-profile--gas {
      rect {
        fill: var(--bc-tint);
      }

      &.bc-dive-profile--oxygen rect {
        stroke: var(--bc-oxygen);
        stroke-width: 2;
      }

      text {
        font-size: 12px;
        fill: var(--bc-on-tint);
      }
    }

    .bc-dive-profile--layers {
      display: flex;
      flex-wrap: nowrap;
      gap: 8px;
      padding: 0 12px 4px;
      overflow-x: auto;
    }

    /* Android tablets' one column (task 2026-12-01-472; android-petite-tablette-plongee-portrait and -paysage): compact
       outlined filter chips, 32 dp high, 8 dp corners, 12 dp inside (8 dp before the ✓ of a chosen one), the ✓ taking
       room only on a chosen chip, so that the five fit on one row from 600 dp with « Température » in full. The iPad's reading
       style draws the same chips (task 2026-12-01-470, tablette-plongee-lecture), the desktop too (task 2026-12-10-571). */
    :global(:is(.bc-dive-detail--one-column, .bc-dive-detail--reading, .bc-dive-detail--desk)) {
      .bc-dive-profile--chip {
        height: 32px;
        padding: 0 12px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;

        &:not(.bc-dive-profile--chip-outline) {
          padding-left: 8px;
        }
      }

      .bc-dive-profile--chip-outline {
        background: transparent;
        box-shadow: inset 0 0 0 1px var(--bc-chip-outline);
      }

      .bc-dive-profile--face > span:not(.bc-dive-profile--face-shown) {
        display: none;
      }
    }

    .bc-dive-profile--chip {
      --bc-curve: var(--bc-trace);

      /* Selected curve button: text, check and border in the colour of its curve. */
      &:not(.bc-dive-profile--chip-outline) {
        background: var(--bc-curve-chip-bg);
        color: var(--bc-curve);
        box-shadow: inset 0 0 0 var(--bc-curve-chip-border-width) var(--bc-curve);

        .chip-label {
          color: var(--bc-curve);
        }
      }
    }

    /* The two faces of a chip in one grid cell: the cell is as wide as the wider (the selected one, with its ✓); the
       hidden face keeps its room. A selected chip's ✓ sits at the chip's usual padding. */
    .bc-dive-profile--face {
      display: grid;

      > span {
        grid-area: 1 / 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        /* Hidden by opacity, not visibility: on Android tablets, the labels hidden and shown by visibility inside the
           sideways-scrolling row stayed fixed on the screen while the dive's details scrolled (Christian, 30 November 2026). */
        opacity: 0;
      }

      > .bc-dive-profile--face-shown {
        opacity: 1;
      }

      /* Framework7's chip label is relative and clips: no layer of its own here, so it scrolls with its chip. */
      :global(.chip-label) {
        position: static;
        overflow: visible;
      }
    }

    .bc-dive-profile--chip-temperature {
      --bc-curve: var(--bc-temperature);
    }

    .bc-dive-profile--chip-ppo2 {
      --bc-curve: var(--bc-oxygen);
    }

    .bc-dive-profile--chip-ceiling {
      --bc-curve: var(--bc-alarm);
    }

    .bc-dive-profile--filter {
      flex: none;
      width: auto;
      min-height: 48px;
      min-width: 48px;
      display: flex;
      align-items: center;
      padding: 0;
      border: none;
      background: none;
      cursor: pointer;
      font: inherit;
      /* The 48 dp target is not what the finger sees: no grey square under it, neither the system's highlight nor
         Framework7's ripple (the no-ripple class; to-do #210); the press shows on the chip itself (below). */
      -webkit-tap-highlight-color: transparent;

      /* Material 3's disabled chip: content and outline at 38 % (Plafond on a dive without a ceiling). */
      &:disabled {
        cursor: default;

        .bc-dive-profile--chip {
          opacity: 0.38;
        }
      }
    }
  }

  /* Framework7's variable, outside the layers. */
  .bc-dive-profile--layers {
    --f7-chip-outline-border-color: var(--bc-chip-outline);

    /* Material 3's state layers on the chip, in its own rounded shape: 8 % of the content colour under a mouse, 10 %
       while pressed (to-do #210). Drawn as a background image, so a selected chip keeps its coloured border (an inset
       shadow). */
    @media (hover: hover) and (pointer: fine) {
      .bc-dive-profile--filter:not(:disabled):hover .bc-dive-profile--chip {
        background-image: linear-gradient(color-mix(in srgb, currentColor 8%, transparent), color-mix(in srgb, currentColor 8%, transparent));
      }
    }
    /* :active, and Framework7's active-state class (set while a touch rests on it). */
    .bc-dive-profile--filter:not(:disabled):is(:active, :global(.active-state)) .bc-dive-profile--chip {
      background-image: linear-gradient(color-mix(in srgb, currentColor 10%, transparent), color-mix(in srgb, currentColor 10%, transparent));
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-dive-profile--chip {
        transition: none;
      }
    }
  }
</style>
