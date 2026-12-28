<script>
  // @ts-check
  // <DiveProfile> (spec, section 4, "Profil", "Axes" and "Temperature curve"):
  // depth over time, surface at the top; water column; graduated depth and
  // time axes; finger cursor; filter chips for the layers: water temperature
  // (off by default like the others, todo 124), cylinder pressures (task 2026-12-21-636), gas, ppO2, the rebreather's O₂ cells
  // and setpoint (task 2026-12-21-638), calculated ceiling, the computer's deco and tissues, each offered only when the dive has the data.
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';
  import ProfileComputerPicker from './ProfileComputerPicker.svelte';
  import { waterBottomColor } from '../lib/water-column.js';
  import { depthUnit, depthValue, formatDepth, formatDuration, formatMinSec, formatNumber, formatPressure, formatTemperature, formatTimeOfDay } from '../lib/format.js';
  import { gasTiles } from '../lib/desktop-detail.js';
  import { cylinderNames, pressureAxis, pressureLabelPlaces, pressureReadout, pressureSeries } from '../lib/profile-pressure.js';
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
  import { bubbleAnchor, decoStopPath, readoutItems, spreadBubbles } from '../lib/profile-readout.js';
  import { runningMeanDepth } from '../lib/mean-depth.js';
  import { depthAt, namePlace } from '../lib/profile-computers.js';
  import { eventBadgeIndex, eventText, eventsAt, groupEvents, profileEvents, redStretches, stretchPath } from '../lib/profile-events.js';
  import { cellReadout, cellSeries, hasSetpoint, heldSetpoints, ppo2Ticks, ppo2Top, setpointLabelAt, setpointText, setpointValues } from '../lib/profile-o2.js';
  import TipBubble from './TipBubble.svelte';
  import { offerTip, featureUsed, onScreen } from '../lib/tips.svelte.js';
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
   *   cursorMean?: boolean,
   *   prefs: import('benthic-core').Prefs,
   *   events?: import('benthic-core').ComputerEvent[],
   *   computers?: import('../lib/profile-computers.js').ProfileComputer[],
   *   computer?: number,
   *   onpickcomputer?: (index: number) => void,
   *   oncomputers?: () => void,
   *   others?: import('../lib/profile-computers.js').OtherCurve[],
   *   tip?: boolean,
   * }}
   */
  // `tip` (task 2026-12-26-680): the dive's page offers the « Touchez le profil » tip on the chart; reading a value marks it used.
  // `cursorMean` false (a dive logged by hand, task 2026-12-21-640): no « Moy. » in the values bar.
  // `events` (task 2026-12-21-639): the dive computer's events (get_dive's computerEvents), drawn on the depth curve.
  // Several computers on one dive (task 2026-12-21-641, lib/profile-computers.js): `computers` lists them and `computer` is the one
  // drawn; with two or more and `onpickcomputer`, the selector shows above the chart (in the header in full screen) and, while
  // another than the main one is drawn, a note says so with a button back to the main one. `oncomputers` opens the dive's
  // computers sheet. `others`: the other computers' depths for the « Autres ordinateurs » layer, on this profile's clock.
  // `portrait`: the full-screen view on a phone held upright (its temperature scale, its values bar on two lines).
  // `hover` (desktop, task 2026-11-15-169): the mouse pointer reads the values without a press:
  // a dashed line, a dot on each curve with its bubble, and the values in the bar above the chart (task 2026-12-20-635). Otherwise the chart is the Android tablet's
  // (task 2026-12-10-571): its axes, mean line and chips.
  // `onenlarge` (desktop, task 2026-11-15-194): « Agrandir le profil », a double click on the profile (Ctrl+P in the
  // detail pane). Desktop choices are kept between sessions; phone and tablet choices are shared between profiles
  // until the app closes.
  // `onfullscreen` (task 2026-12-18-626): the ⤢ button in the card's top right corner opens the full-screen view
  // (turning a phone to landscape no longer opens it: Christian, 26 December 2026) (components/ProfileFullscreen.svelte). That view draws this component with `big`: the chart fills
  // its frame (`overlay` drawn over it), shows the time window `view` (seconds) with the depth axis fitted to it, reports pinches, drags, double taps
  // and the wheel through `onview`, shows the values bar under its header, and hands its chips to `header`.
  let {
    samples,
    cylinders,
    divemode,
    maxDepthMm,
    durationSeconds,
    startIso,
    meanDepthMm = 0,
    cursorMean = true,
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
    events = undefined,
    portrait = false,
    computers = [],
    computer = 0,
    onpickcomputer = undefined,
    oncomputers = undefined,
    others = [],
    tip = false,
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
  /**
   * The chart's height without the gas band: fixed in a card, the frame's in full screen. Desktop (task 2026-12-20-635):
   * about a 3.5 : 1 shape, never under 240 px nor over 420 px on the screen, so that a wide window does not flatten it.
   */
  const HEIGHT = $derived(big ? Math.max(120, frameHeight - (gasLayer ? BAND + 4 : 0)) : scaled ? Math.min(420, Math.max(240, frameWidth / 3.5)) / DESK_SCALE : 184);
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
    // The other computers' curves fit in a card too when they are drawn.
    if (showOthers) for (const o of others) for (let i = 0; i < o.depthMm.length; i++) if (o.depthMm[i] > deepest) deepest = o.depthMm[i];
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

  // ppO2: the samples in bar, on their own scale on the right (0 to 1.6 bar, more when a value is higher; lib/profile-o2.js),
  // with the 1.4 and 1.6 bar limits as light dashed lines. On a pSCR dive without cells, the core's computed equivalent.
  const ppo2Available = $derived(samples.ppo2Mbar.some((v) => v > 0));
  const ppo2Layer = $derived(layersOn.includes('ppo2'));
  const showPpo2 = $derived(ppo2Available && ppo2Layer);

  // Cylinder pressures (task 2026-12-21-636, lib/profile-pressure.js): a teal curve per cylinder the computer logged, named
  // as the dive sheet names it, on an axis of its own drawn after the temperature or ppO₂ labels.
  const pressureCurves = $derived(
    pressureSeries(samples, cylinderNames(cylinders.length, gasTiles(cylinders, divemode, prefs), (n) => t('edit.cylinderTitle', { n: String(n) }))),
  );
  const pressureAvailable = $derived(pressureCurves.length > 0);
  const pressureLayer = $derived(layersOn.includes('pressure'));
  const showPressure = $derived(pressureAvailable && pressureLayer);

  // The rebreather's layers (task 2026-12-21-638, lib/profile-o2.js), on the ppO₂ scale: « Cellules O₂ », a thin curve per
  // cell told apart by colour and line style and named at its end; « Consigne », the logged setpoint, a long-dashed step line
  // (closed circuit only).
  const cells = $derived(cellSeries(samples));
  const cellsAvailable = $derived(cells.length > 0);
  const cellsLayer = $derived(layersOn.includes('cells'));
  const showCells = $derived(cellsAvailable && cellsLayer);
  const setpointAvailable = $derived(hasSetpoint(samples, divemode));
  const setpointLayer = $derived(layersOn.includes('setpoint'));
  const showSetpoint = $derived(setpointAvailable && setpointLayer);
  const setpointHeld = $derived(setpointAvailable && samples.setpointMbar ? heldSetpoints(samples.setpointMbar) : []);
  /** The top of the ppO₂ scale, from every series it may draw (so that it does not move when a layer is turned on). */
  const ppo2Max = $derived(ppo2Top([ppo2Available ? samples.ppo2Mbar : null, ...cells.map((c) => c.mbar), setpointHeld]));

  // Only one right-hand scale of temperature or ppO₂ is drawn: the last one turned on (ppO₂, a cell or the setpoint for the
  // ppO₂ scale). The pressure's comes after it.
  const rightScale = $derived.by(() => {
    for (const l of [...layersOn].reverse()) {
      if (l === 'temperature' && showTemperature) return 'temperature';
      if ((l === 'ppo2' && showPpo2) || (l === 'cells' && showCells) || (l === 'setpoint' && showSetpoint)) return 'ppo2';
    }
    return null;
  });
  /** The width of a column of right-hand labels, in drawing units. */
  const RIGHT_COLUMN = 28;

  // Full screen: room for one column of labels, the ppO₂ scale's (task 2026-12-21-638) or the pressure's, two when both show.
  const MARGIN_RIGHT = $derived(big ? 34 + (rightScale === 'ppo2' && showPressure ? RIGHT_COLUMN : 0) : (rightScale ? RIGHT_COLUMN : 0) + (showPressure ? RIGHT_COLUMN : 0) || 18);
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
    const ceiling = samples.decoStopMm;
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
  const yPpo2 = (bar) => MARGIN_TOP + (1 - Math.min(bar, ppo2Max) / ppo2Max) * scaleHeight;
  const ppo2Path = $derived.by(() => {
    if (!ppo2Available) return '';
    // A sample with no ppO2 (0: the dive computer gave none, often before the first reading) is a gap, never a value of 0.
    const v = samples.ppo2Mbar;
    let d = '';
    let pen = false;
    for (const i of drawn(v, (k) => v[k] > 0, switches)) {
      if (!(v[i] > 0)) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${x(times[i]).toFixed(1)},${yPpo2(v[i] / 1000).toFixed(1)}`;
      pen = true;
    }
    return d;
  });
  const pressureScale = $derived(showPressure ? pressureAxis(pressureCurves, prefs.pressure, scaleHeight, t(prefs.pressure === 'psi' ? 'units.psi' : 'units.bar')) : null);
  /** @param {number} mbar */
  const yPressure = (mbar) => MARGIN_TOP + (1 - mbar / (pressureScale?.topMbar || 1)) * scaleHeight;
  /** Each curve's path, and its name at its end (the last point drawn inside the window). */
  const PRESSURE_LABEL_SIZE = $derived(big ? 11 : 10);
  const pressurePaths = $derived.by(() => {
    if (!showPressure || !pressureScale || !times.length) return [];
    const right = MARGIN_LEFT + plotWidth;
    const curves = pressureCurves.map((s) => {
      let d = '';
      let pen = false;
      let end = -1;
      for (const i of drawn(s.mbar, (k) => s.mbar[k] > 0, switches)) {
        if (!(s.mbar[i] > 0)) {
          pen = false;
          continue;
        }
        d += `${pen ? 'L' : 'M'}${x(times[i]).toFixed(1)},${yPressure(s.mbar[i]).toFixed(1)}`;
        pen = true;
        if (x(times[i]) <= right + 0.5 && x(times[i]) >= MARGIN_LEFT - 0.5) end = i;
      }
      return { ...s, d, end };
    });
    const ends = curves.map((c) => (c.end >= 0 ? yPressure(c.mbar[c.end]) : MARGIN_TOP));
    const baselines = pressureLabelPlaces(ends, MARGIN_TOP, MARGIN_TOP + scaleHeight, PRESSURE_LABEL_SIZE);
    return curves.map((c, k) => {
      const ex = c.end >= 0 ? Math.min(right, x(times[c.end])) : right;
      // Its name ends 4 px before the curve's end; one that would run past the plot's left edge starts there instead.
      const start = ex - 4 - c.name.length * PRESSURE_LABEL_SIZE * 0.6 < MARGIN_LEFT;
      return { ...c, label: { x: start ? MARGIN_LEFT + 4 : ex - 4, y: baselines[k], anchor: start ? 'start' : 'end', shown: c.end >= 0 } };
    });
  });
  /** The pressure axis's labels: after the temperature or ppO₂ labels in a card, at the frame's right edge in full screen. */
  const pressureLabels = $derived(
    (pressureScale?.ticks ?? []).map((tick) => ({ text: tick.label, y: Math.max(MARGIN_TOP + 4, yPressure(tick.mbar) + 4) })),
  );
  const pressureLabelX = $derived(big ? width - 2 : MARGIN_LEFT + plotWidth + 2 + (rightScale ? RIGHT_COLUMN : 0));
  // The ppO₂ scale's labels (task 2026-12-21-638): round steps kept away from the setpoints, where the cells' names sit.
  const ppo2Labels = $derived(
    ppo2Ticks(ppo2Max, setpointAvailable ? setpointValues(samples.setpointMbar) : []).map((v) => ({
      y: Math.max(MARGIN_TOP + 4, yPpo2(v) + 4),
      text: v === 0 ? '0' : formatNumber(v, 1),
    })),
  );

  /** Each cell's curve and its name at its end (the last point drawn inside the window), as the pressure curves'. */
  const CELL_LABEL_SIZE = $derived(big ? 11 : 10);
  const cellPaths = $derived.by(() => {
    if (!showCells || !times.length) return [];
    const right = MARGIN_LEFT + plotWidth;
    const curves = cells.map((c) => {
      let d = '';
      let pen = false;
      let end = -1;
      for (const i of drawn(c.mbar, (k) => c.mbar[k] > 0, switches)) {
        if (!(c.mbar[i] > 0)) {
          pen = false;
          continue;
        }
        d += `${pen ? 'L' : 'M'}${x(times[i]).toFixed(1)},${yPpo2(c.mbar[i] / 1000).toFixed(1)}`;
        pen = true;
        if (x(times[i]) <= right + 0.5 && x(times[i]) >= MARGIN_LEFT - 0.5) end = i;
      }
      return { ...c, d, end };
    });
    const ends = curves.map((c) => (c.end >= 0 ? yPpo2(c.mbar[c.end] / 1000) : MARGIN_TOP));
    const baselines = pressureLabelPlaces(ends, MARGIN_TOP, MARGIN_TOP + scaleHeight, CELL_LABEL_SIZE);
    return curves.map((c, k) => ({ ...c, label: { x: (c.end >= 0 ? Math.min(right, x(times[c.end])) : right) - 4, y: baselines[k], shown: c.end >= 0 } }));
  });

  /** The setpoint's step line, and « Consigne 1,3 » once, at the start of its longest stretch. */
  const setpointShape = $derived.by(() => {
    if (!showSetpoint || !times.length) return null;
    const held = setpointHeld;
    let d = '';
    let previous = 0;
    for (const i of drawn(held, (k) => held[k] > 0, changesAt(held))) {
      if (!(held[i] > 0)) {
        previous = 0;
        continue;
      }
      const px = x(times[i]).toFixed(1);
      if (!previous) d += `M${px},${yPpo2(held[i] / 1000).toFixed(1)}`;
      else {
        if (held[i] !== previous) d += `L${px},${yPpo2(previous / 1000).toFixed(1)}`;
        d += `L${px},${yPpo2(held[i] / 1000).toFixed(1)}`;
      }
      previous = held[i];
    }
    const at = setpointLabelAt(times, held);
    const label = at && {
      x: Math.max(MARGIN_LEFT + 4, x(times[at.index]) + 16),
      y: yPpo2(at.mbar / 1000) - 6,
      text: `${t('profile.setpoint')} ${setpointText(at.mbar, formatNumber)}`,
    };
    return { d, label };
  });

  // Two layers (task 2026-12-20-635), so that the computer's data never looks like Benthic's: « Plafond calculé », the
  // core's ceiling from the gradient factors of Réglages, a violet line filled up to the surface (task 2026-12-22-646);
  // « Déco », the stop the dive computer required, a red stepped line filled up to the surface, offered only when the
  // computer recorded stops. Both fills are translucent, so they mix where they overlap.
  const calcCeilingMm = $derived(samples.calcCeilingMm ?? null);
  const calcCeiling = $derived.by(() => {
    if (!calcCeilingMm || !calcCeilingMm.some((v) => v > 0) || !times.length) return null;
    const list = drawn(calcCeilingMm);
    if (!list.length) return null;
    let edge = '';
    for (const i of list) edge += `${edge ? 'L' : 'M'}${x(times[i]).toFixed(1)},${y(calcCeilingMm[i]).toFixed(1)}`;
    const surface = y(0).toFixed(1);
    const first = x(times[list[0]]).toFixed(1);
    const last = x(times[list[list.length - 1]]).toFixed(1);
    return { edge, area: `M${first},${surface}L${edge.slice(1)}L${last},${surface}Z` };
  });
  const calcCeilingEdge = $derived(calcCeiling?.edge ?? null);
  const ceilingAvailable = $derived(!!calcCeilingEdge);
  const ceilingLayer = $derived(layersOn.includes('ceiling'));
  const decoStopMm = $derived(samples.decoStopMm ?? null);
  const decoShape = $derived(decoStopMm && times.length ? decoStopPath(times, decoStopMm, x, y, drawn(decoStopMm, undefined, changesAt(decoStopMm))) : null);
  const decoAvailable = $derived(!!decoShape);
  const decoLayer = $derived(layersOn.includes('deco'));

  // Several computers on one dive (task 2026-12-21-641; bureau-profil-couche-ordinateurs): the selector and its note, and
  // « Autres ordinateurs », each other computer's depth curve over this one, grey, dashed, thin, no fill, named at its end.
  const multiComputer = $derived(computers.length > 1 && !!onpickcomputer);
  const shownComputer = $derived(computers.find((c) => c.index === computer) ?? null);
  const mainComputer = $derived(computers.find((c) => c.main) ?? null);
  const otherShown = $derived(multiComputer && !!shownComputer && !!mainComputer && !shownComputer.main);
  const othersAvailable = $derived(others.length > 0);
  const othersLayer = $derived(layersOn.includes('computers'));
  const showOthers = $derived(othersAvailable && othersLayer);
  const OTHER_LABEL_SIZE = $derived(big || hover ? 12 : 11);
  const otherPaths = $derived.by(() => {
    if (!showOthers) return [];
    const right = MARGIN_LEFT + plotWidth;
    const plot = { left: MARGIN_LEFT, top: MARGIN_TOP, right, bottom: MARGIN_TOP + scaleHeight };
    /** The displayed curve inside the plot, in px: a name never lies over it. @type {[number, number][]} */
    const shown = [];
    for (let i = 0; i < times.length; i++) {
      const px = x(times[i]);
      if (px >= MARGIN_LEFT - 1 && px <= right + 1) shown.push([px, y(depths[i])]);
    }
    return others.map((o) => {
      const ts = o.timeSeconds;
      const list = decimate(ts, o.depthMm, { width: plotWidth, tMin: big ? win.start : 0, tMax: big ? win.end : tMax }) ?? ts.map((_, i) => i);
      let d = '';
      let end = -1;
      /** @type {[number, number][]} */
      const points = [];
      for (const i of list) {
        const px = x(ts[i]);
        const py = y(o.depthMm[i]);
        d += `${d ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`;
        points.push([px, py]);
        if (px <= right + 0.5 && px >= MARGIN_LEFT - 0.5) end = i;
      }
      // Its name at the curve's last point inside the plot, under it and ending 4 px before it, moved where it clears both
      // curves (lib/profile-computers.js namePlace).
      const label =
        end >= 0
          ? namePlace({ x: x(ts[end]), y: y(o.depthMm[end]) }, o.name.length * OTHER_LABEL_SIZE * 0.6, OTHER_LABEL_SIZE, [points, shown], plot)
          : null;
      return { index: o.index, name: o.name, d, label };
    });
  });
  /** Each other computer's depth at the cursor's time; null where it has none. */
  const otherDepths = $derived(
    !showOthers || cursor === null || !times.length ? [] : others.map((o) => ({ index: o.index, name: o.name, mm: depthAt(o, times[cursor]) })).filter((o) => o.mm !== null),
  );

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
    if (i >= 0) {
      cursor = i;
      featureUsed('profileValues');
    }
  }

  // The tip on the chart (task 2026-12-26-680), once the chart is drawn.
  $effect(() => {
    if (!tip || big || !svgEl || !times.length) return;
    const svg = svgEl;
    // After the page's transition, on a chart the diver sees.
    const timer = setTimeout(() => onScreen(svg) && offerTip('profileValues', 'dive'), 700);
    return () => clearTimeout(timer);
  });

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
    if (/** @type {Element|null} */ (e.relatedTarget)?.closest?.('.bc-dive-profile--event-hit')) return;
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
  /** A drag moving the zoomed curve: the mouse's grabbing hand. */
  let panning = $state(false);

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
    // A press on the guide grabs it at once: the drag moves it, whatever the zoom. Not with a mouse: its pointer alone
    // already moves the guide, so the guide is always under it, and a press then drags the zoomed curve sideways.
    const mouse = e.pointerType === 'mouse';
    if (!mouse && Math.abs(e.clientX - guideClientX()) <= GRAB_PX) {
      gesture = { ...gesture, mode: 'read', x: e.clientX, y: e.clientY, win, hold: undefined };
      return;
    }
    gesture = {
      ...gesture,
      mode: 'pending',
      x: e.clientX,
      y: e.clientY,
      win,
      // A mouse has no hold: it reads the values without a press.
      hold: mouse ? undefined : setTimeout(() => {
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
      panning = true;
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
    panning = false;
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

  // The values at the cursor (task 2026-12-20-635): the bar above the chart (lib/profile-readout.js), and on the chart a dot
  // on each curve turned on with its bubble: « time / depth » for the depth, the value alone for the others.
  /** The phone's and the tablet's card: « Temps 32:50 »; the desktop and full screen: « 30 min 00 s », no label. */
  const touchBar = $derived(!hover && !big);
  const cursorMinSec = $derived.by(() => {
    if (cursor === null) return '';
    const whole = Math.max(0, Math.round(times[cursor]));
    return t('profile.minSec', { m: String(Math.floor(whole / 60)), s: String(whole % 60) });
  });
  /** The average depth from the start to each sample (task 2026-12-21-640); none for a dive without a mean depth, as one logged by hand. */
  const runningMean = $derived(cursorMean && meanDepthMm > 0 ? runningMeanDepth(samples.timeSeconds, samples.depthMm) : []);
  const readout = $derived(
    cursor === null
      ? []
      : readoutItems(samples, cursor, {
          t,
          depth: (mm) => formatDepth(mm, prefs),
          temperature: (mk) => formatTemperature(mk, prefs),
          pressure: (bar) => formatNumber(bar, 2),
          temperatureLabel: showTemperature ? t(layout.phone && !big ? 'profile.water' : 'profile.temperature') : '',
          ppo2: showPpo2,
          pressures: showPressure ? pressureReadout(pressureCurves, cursor, (mbar) => formatPressure(mbar, prefs)) : undefined,
          cells: showCells ? cellReadout(cells, cursor, (bar) => formatNumber(bar, 2)) : undefined,
          setpoint: showSetpoint && setpointHeld[cursor] > 0 ? setpointText(setpointHeld[cursor], formatNumber) : undefined,
          mean: runningMean[cursor] > 0 ? formatDepth(runningMean[cursor], prefs) : undefined,
          others: otherDepths.map((o) => ({ index: o.index, name: o.name, value: formatDepth(/** @type {number} */ (o.mm), prefs) })),
        }),
  );
  /** A bubble's line height and padding (px, as in the CSS below). */
  const BUBBLE_LINE = 14;
  const BUBBLE_PAD = 3;
  /** A bubble's side padding, and its distance from its dot, right and down (px). */
  const BUBBLE_SIDE = 6;
  const BUBBLE_OFFSET = 8;
  /** The bubbles: their place in the frame, their side, their lines. */
  const bubbles = $derived.by(() => {
    if (cursor === null || !times.length) return [];
    const i = cursor;
    const px = x(times[i]);
    const top = big ? 4 : 0;
    /** @type {{ key: string, dot: number, lines: string[] }[]} */
    const list = [{ key: 'depth', dot: y(depths[i]), lines: [cursorMinSec, formatDepth(depths[i], prefs)] }];
    if (showTemperature && temperature && temperature.mk[i] > 0) list.push({ key: 'temperature', dot: yTemperature(temperature.mk[i]), lines: [formatTemperature(temperature.mk[i], prefs)] });
    if (showPressure) for (const s of pressureCurves) if (s.mbar[i] > 0) list.push({ key: `pressure${s.cylinder}`, dot: yPressure(s.mbar[i]), lines: [formatPressure(s.mbar[i], prefs)] });
    // Beside the cells or the setpoint, whose dots have no bubble, the ppO₂'s says what it is (« ppO₂ 1,29 », task 2026-12-21-638).
    if (showPpo2 && samples.ppo2Mbar[i] > 0) {
      const value = formatNumber(samples.ppo2Mbar[i] / 1000, 2);
      list.push({ key: 'ppo2', dot: yPpo2(samples.ppo2Mbar[i] / 1000), lines: [showCells || showSetpoint ? `${t('profile.ppo2')} ${value}` : value] });
    }
    // The other computers' depths (task 2026-12-21-641): « Petrel 3 · 97 ft ».
    for (const o of otherDepths) list.push({ key: `other${o.index}`, dot: y(/** @type {number} */ (o.mm)), lines: [`${o.name} · ${formatDepth(/** @type {number} */ (o.mm), prefs)}`] });
    const heights = list.map((b) => b.lines.length * BUBBLE_LINE + 2 * BUBBLE_PAD);
    // South-east of its dot (Christian, 21 December 2026): below it and to its right, to its left near the chart's right
    // edge, above it near the bottom; then moved apart so that none overlaps another.
    const bottom = top + (MARGIN_TOP + plotHeight) * drawScale;
    const anchors = list.map((b, k) =>
      bubbleAnchor(
        { dot: top + b.dot * drawScale, px: px * drawScale, height: heights[k], width: Math.max(...b.lines.map((l) => labelWidth(l))) + 2 * BUBBLE_SIDE },
        { right: frameWidth, bottom, offset: BUBBLE_OFFSET },
      ),
    );
    const tops = spreadBubbles(anchors.map((a, k) => ({ y: a.y, height: heights[k] })), 4, top, bottom);
    return list.map((b, k) => ({ ...b, top: tops[k], x: px * drawScale + (anchors[k].left ? -BUBBLE_OFFSET : BUBBLE_OFFSET), left: anchors[k].left }));
  });

  /**
   * At the cursor, each cell's name beside the line on its left, in its colour (no bubble, task 2026-12-21-638), moved apart
   * so that none overlaps another.
   */
  const CURSOR_CELL_SIZE = $derived(big ? 12 : 10);
  const cursorCells = $derived.by(() => {
    if (!showCells || cursor === null) return [];
    const i = cursor;
    const list = cells.filter((c) => c.mbar[i] > 0).map((c) => ({ ...c, dot: yPpo2(c.mbar[i] / 1000) }));
    const tops = spreadBubbles(
      list.map((c) => ({ y: c.dot - CURSOR_CELL_SIZE / 2, height: CURSOR_CELL_SIZE })),
      2,
      MARGIN_TOP,
      MARGIN_TOP + scaleHeight,
    );
    return list.map((c, k) => ({ ...c, baseline: tops[k] + CURSOR_CELL_SIZE * 0.8 }));
  });

  // The dive computer's events (task 2026-12-21-639, lib/profile-events.js; bureau-profil-evenements): a dot on the depth
  // curve at each event, its icon just above it (26 px, 22 on a phone) on a halo, alerts in amber; an alert that lasts colours
  // its stretch of the curve red; marks too close to fit become one amber badge with their count, which lists them. Always
  // shown (no layer button for now, to-do #396); a dive entered by hand has none.
  const eventMarks = $derived(profileEvents(events, samples));
  const EVENT_ICON = $derived(layout.phone ? 22 : 26);
  /** The icon's centre above its dot, and the count badge's. */
  const EVENT_LIFT = $derived(EVENT_ICON / 2 + 11);
  const BADGE_LIFT = 22;
  const eventGroups = $derived(
    groupEvents(
      big ? eventMarks.filter((m) => m.drawSeconds >= win.start && m.drawSeconds <= win.end) : eventMarks,
      x,
      EVENT_ICON + 4,
    ),
  );
  const eventStretches = $derived(
    times.length ? redStretches(eventMarks).map((s) => ({ key: s.key, d: stretchPath(times, depths, s.start, s.end, x, y) })) : [],
  );
  /** @param {number} s */
  const eventDuration = (s) => (s < 60 ? t('profile.event.seconds', { s: String(Math.round(s)) }) : formatDuration(s, 'minutes'));
  /** @param {import('../lib/profile-events.js').ProfileEvent} m */
  const eventWords = (m) =>
    eventText(m, {
      t,
      depth: (mm) => formatDepth(mm, prefs),
      ppo2: (bar) => formatNumber(bar, 2),
      minutes: eventDuration,
      times,
      depths,
      ppo2Mbar: samples.ppo2Mbar,
      cylinders,
    });
  /** « 48 min 30 s ». @param {number} seconds */
  const minSec = (seconds) => {
    const whole = Math.max(0, Math.round(seconds));
    return t('profile.minSec', { m: String(Math.floor(whole / 60)), s: String(whole % 60) });
  };
  /** A mark's accessible name: « Remontée trop rapide, 18 m/min pendant 2 min, 48 min 30 s ». @param {import('../lib/profile-events.js').ProfileEvent} m */
  const eventLabel = (m) => {
    const w = eventWords(m);
    return [w.title, [w.value, w.during].filter(Boolean).join(' '), minSec(m.timeSeconds)].filter(Boolean).join(', ');
  };
  /** The event at the cursor, for the values bar (alerts first): within the icon's half-width of its time, or in its stretch. */
  const cursorEvent = $derived.by(() => {
    if (cursor === null || !eventMarks.length) return null;
    const tolerance = (EVENT_ICON / 2 / Math.max(1, plotWidth)) * tSpan;
    return eventsAt(eventMarks, times[cursor], tolerance)[0] ?? null;
  });
  const eventBadgeAt = $derived(eventBadgeIndex(readout));

  // The bubble of a mark: shown while the mouse is over it or it has the focus, kept by a tap or a click until the next one.
  /** @type {{ key: string, pinned: boolean }|null} */
  let eventTip = $state(null);
  const tipMark = $derived(eventTip ? (eventMarks.find((m) => m.key === eventTip?.key) ?? null) : null);
  /** The list of a count badge (its group's key), opened by a touch or a click; a tap outside, Escape or Back closes it. */
  let eventListKey = $state(/** @type {string|null} */ (null));
  const listGroup = $derived(eventListKey ? (eventGroups.find((g) => g.key === eventListKey) ?? null) : null);
  /** @type {HTMLElement|undefined} */
  let eventListEl = $state();
  /** @type {HTMLElement|null} */
  let eventListOpener = null;
  /** @param {import('../lib/profile-events.js').EventGroup} g @param {MouseEvent} e */
  function openEventList(g, e) {
    eventTip = null;
    if (eventListKey === g.key) return closeEventList();
    eventListOpener = /** @type {HTMLElement} */ (e.currentTarget);
    eventListKey = g.key;
    tick().then(() => eventListEl?.focus({ preventScroll: true }));
  }
  function closeEventList() {
    if (!eventListKey) return;
    eventListKey = null;
    eventListOpener?.focus({ preventScroll: true });
  }
  $effect(() => {
    if (!eventListKey) return;
    /** @param {PointerEvent} e */
    const outside = (e) => {
      const target = /** @type {Node} */ (e.target);
      if (!eventListEl?.contains(target) && !eventListOpener?.contains(target)) eventListKey = null;
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  });
  /** A mark's place in the frame (px): its x, and the centre of its icon or badge. @param {import('../lib/profile-events.js').EventGroup} g */
  const markPlace = (g) => ({
    left: x(g.timeSeconds) * drawScale,
    top: (big ? 4 : 0) + (y(g.depthMm) - (g.marks.length > 1 ? BADGE_LIFT : EVENT_LIFT)) * drawScale,
  });
  /** The frame's width on the screen, to keep a bubble or a list inside it. */
  const frameScreenWidth = $derived(width * drawScale);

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
</script>

<div class="bc-dive-profile bc-dive-profile--profile bc-block no-swipeback" class:bc-dive-profile--big={big} class:bc-dive-profile--portrait={big && portrait} bind:this={rootEl}>
  <!-- The computer selector (task 2026-12-21-641): handed to the full-screen header, or a row at the top of the card. -->
  {#snippet computerPicker(/** @type {boolean} */ label, /** @type {boolean} */ large)}
    {#if multiComputer && onpickcomputer}
      <ProfileComputerPicker {computers} shown={computer} {prefs} onpick={onpickcomputer} {oncomputers} {label} {large} header={big} />
    {/if}
  {/snippet}
  {#if big}
    {@render header?.(chipRow, computerPicker)}
  {/if}
  {#if onfullscreen && !big}
    <!-- ⤢ (task 2026-12-18-626, detail3-android): the full-screen view, in the card's top right corner. -->
    <button type="button" class="bc-dive-profile--expand" aria-label={t('profile.fullscreen')} title={hover ? t('profile.fullscreen') : undefined} onclick={() => onfullscreen()}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5" /></svg>
    </button>
  {/if}
  {#if multiComputer && !big}
    <div class="bc-dive-profile--computer-row" class:bc-dive-profile--computer-row-expand={!!onfullscreen}>{@render computerPicker(true, false)}</div>
  {/if}
  {#if otherShown && shownComputer && mainComputer}
    <!-- Another computer's profile is drawn (bureau-profil-autre-ordinateur): the note, and the way back to the main one. -->
    <div class="bc-dive-profile--computer-note" role="note">
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5 M12 16v.5" /></svg>
      <span class="bc-dive-profile--computer-note-text">{t('profile.otherComputerNote', { name: shownComputer.name, main: mainComputer.short })}</span>
      <button type="button" class="bc-dive-profile--computer-back" onclick={() => mainComputer && onpickcomputer?.(mainComputer.index)}
        >{t('profile.backToComputer', { name: mainComputer.short })}</button
      >
    </div>
  {/if}
  <!-- The values at the cursor (task 2026-12-20-635), the only thing above the chart; empty at rest. -->
  <div
    class="bc-dive-profile--readout bc-value"
    class:bc-dive-profile--readout-desk={hover && !big}
    class:bc-dive-profile--readout-expand={!!onfullscreen && !big}
    role="status"
    aria-live="polite"
    aria-label={t('profile.values')}
  >
    {#if cursor === null}
      <!-- At rest the bar is empty: the tip says how to read the values (task 2026-12-26-680). -->
    {:else}
      {#if touchBar}
        <span>{t('profile.time')} <strong>{formatMinSec(times[cursor])}</strong></span>
      {:else}
        <strong>{cursorMinSec}</strong>
      {/if}
      {#each readout as item, k (item.key)}
        {#if cursorEvent && k === eventBadgeAt}{@render eventChip(cursorEvent)}{/if}
        {#if item.key === 'deco'}
          <span class="bc-dive-profile--deco-badge">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v12M6 10l6 6 6-6" /><path d="M5 20h14" /></svg>{item.value}
          </span>
        {:else if item.key === 'cells' && item.parts}
          <!-- « Cellules C1 1,30 · C2 1,33 »: each cell's name in its colour (task 2026-12-21-638). -->
          <span
            >{item.label}
            {#each item.parts as part, k (part.name)}{k ? ' · ' : ''}<span class="bc-dive-profile--cell-name-c{part.colour}">{part.name}</span>
              <strong>{part.value}</strong>{/each}</span
          >
        {:else}
          <span>{item.label} <strong class:bc-dive-profile--water={touchBar && item.key === 'temperature'}>{item.value}</strong></span>
        {/if}
      {/each}
      {#if cursorEvent && eventBadgeAt === readout.length}{@render eventChip(cursorEvent)}{/if}
    {/if}
  </div>
  <!-- The event at the cursor in the values bar (task 2026-12-21-639): its icon and its words, amber for an alert. -->
  {#snippet eventChip(/** @type {import('../lib/profile-events.js').ProfileEvent} */ m)}
    {@const w = eventWords(m)}
    <span class="bc-dive-profile--event-chip" class:bc-dive-profile--event-chip-alert={m.alert}
      ><Icon name={/** @type {any} */ (m.icon)} size={14} weight={2.4} />{w.value ? `${w.title} · ${w.value}` : w.title}</span
    >
  {/snippet}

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
      style:cursor={big && hover && !isWhole(win, tMax) ? (panning ? 'grabbing' : 'grab') : undefined}
      viewBox={scaled ? `0 0 ${width} ${HEIGHT + (gasLayer ? BAND + 4 : 0)}` : undefined}
      role="img"
      aria-label={description}
      onpointerdown={(e) => {
        // A tap on the chart puts away a mark's bubble kept open by a tap.
        if (eventTip?.pinned) eventTip = null;
        if (big) gestureDown(e);
        else placeCursor(e);
      }}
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
        <!-- bureau-profil-couche-deco's order: the red fill, the violet fill, the violet line, the red line on top. -->
        {#if decoLayer && decoShape}
          <path d={decoShape.area} class="bc-dive-profile--deco-area" />
        {/if}
        {#if ceilingLayer && calcCeiling}
          <path d={calcCeiling.area} class="bc-dive-profile--ceiling-calc-area" />
          <path d={calcCeiling.edge} class="bc-dive-profile--ceiling-calc" />
        {/if}
        {#if decoLayer && decoShape}
          <path d={decoShape.edge} class="bc-dive-profile--deco-line" />
        {/if}
        <path d={paths.line} class="bc-dive-profile--trace-outline" />
        <path d={paths.line} class="bc-dive-profile--trace" />
        {#each eventStretches as stretch (stretch.key)}
          <path d={stretch.d} class="bc-dive-profile--event-stretch" />
        {/each}
        {#each otherPaths as o (o.index)}
          <path d={o.d} class="bc-dive-profile--other-computer" />
          {#if o.label}
            <text class="bc-dive-profile--other-computer-name" x={o.label.x} y={o.label.y} text-anchor="end" style:font-size="{OTHER_LABEL_SIZE}px">{o.name}</text>
          {/if}
        {/each}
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
      {/if}
      {#if setpointShape}
        <path d={setpointShape.d} class="bc-dive-profile--setpoint" />
        {#if setpointShape.label}
          <text class="bc-dive-profile--setpoint-label" x={setpointShape.label.x} y={setpointShape.label.y} style:font-size="{CELL_LABEL_SIZE}px">{setpointShape.label.text}</text>
        {/if}
      {/if}
      {#each cellPaths as c (c.cell)}
        <path d={c.d} class="bc-dive-profile--cell bc-dive-profile--cell-c{c.colour} bc-dive-profile--cell-{c.style}" />
        {#if c.label.shown}
          <text class="bc-dive-profile--cell-end bc-dive-profile--cell-name-c{c.colour}" x={c.label.x} y={c.label.y} text-anchor="end" style:font-size="{CELL_LABEL_SIZE}px">{c.name}</text>
        {/if}
      {/each}
      {#if showPpo2}
        <path d={ppo2Path} class="bc-dive-profile--ppo2" />
      {/if}
      {#each pressurePaths as c (c.cylinder)}
        <path d={c.d} class="bc-dive-profile--pressure bc-dive-profile--pressure-{c.style}" />
        {#if c.label.shown}
          <text class="bc-dive-profile--pressure-name" x={c.label.x} y={c.label.y} text-anchor={c.label.anchor} style:font-size="{PRESSURE_LABEL_SIZE}px">{c.name}</text>
        {/if}
      {/each}
      {#if showTemperature}
        <path d={temperaturePath} class="bc-dive-profile--temperature" />
      {/if}
      </g>
      <!-- Full screen: no temperature scale (detail-zoom-plein-ecran-android), the bubbles and the bar carry the values; the
           ppO₂ scale stays, beside the cells' names (detail-zoom-plein-ecran-o2-android, task 2026-12-21-638). -->
      {#if (!big || portrait) && rightScale === 'temperature'}
        {#each temperatureLabels as label (label.y)}
          <text class="bc-dive-profile--temperature-label bc-value" x={MARGIN_LEFT + plotWidth + 2} y={label.y}>{label.text}</text>
        {/each}
      {:else if rightScale === 'ppo2'}
        {#each ppo2Labels as label (label.y)}
          <text class="bc-dive-profile--ppo2-label bc-value" x={MARGIN_LEFT + plotWidth + (big ? 4 : 2)} y={label.y}>{label.text}</text>
        {/each}
      {/if}
      {#each pressureLabels as label (label.text)}
        <text class="bc-dive-profile--pressure-label bc-value" x={pressureLabelX} y={label.y} text-anchor={big ? 'end' : 'start'}>{label.text}</text>
      {/each}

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

      {#if eventGroups.length}
        <!-- The events' marks: a dot on the curve, the icon (on its halo) or the count badge above it. The buttons over the
             frame carry their names. -->
        <g class="bc-dive-profile--events" aria-hidden="true">
          {#each eventGroups as g (g.key)}
            {@const gx = x(g.timeSeconds)}
            {@const gy = y(g.depthMm)}
            {@const grouped = g.marks.length > 1}
            <circle class="bc-dive-profile--event-dot" class:bc-dive-profile--event-alert={g.alert || grouped} cx={gx} cy={gy} r="4.5" />
            {#if grouped}
              <g class="bc-dive-profile--event-badge" transform="translate({gx.toFixed(1)} {(gy - BADGE_LIFT).toFixed(1)})">
                <circle r="13" />
                <text y="5" text-anchor="middle">{g.marks.length}</text>
              </g>
            {:else}
              <g
                class="bc-dive-profile--event-icon"
                class:bc-dive-profile--event-alert={g.alert}
                transform="translate({(gx - EVENT_ICON / 2).toFixed(1)} {(gy - EVENT_LIFT - EVENT_ICON / 2).toFixed(1)})"
              >
                <g class="bc-dive-profile--event-halo"><Icon name={/** @type {any} */ (g.marks[0].icon)} size={EVENT_ICON} weight={6} /></g>
                <Icon name={/** @type {any} */ (g.marks[0].icon)} size={EVENT_ICON} weight={2.2} />
              </g>
            {/if}
          {/each}
        </g>
      {/if}

      {#if cursor !== null}
        <line class="bc-dive-profile--cursor" class:bc-dive-profile--cursor-hover={hover || big} x1={x(times[cursor])} x2={x(times[cursor])} y1={MARGIN_TOP} y2={MARGIN_TOP + (big ? plotHeight : scaleHeight)} />
        {#if showTemperature && temperature && temperature.mk[cursor] > 0}
          <circle class="bc-dive-profile--temperature-dot" cx={x(times[cursor])} cy={yTemperature(temperature.mk[cursor])} r="4" />
        {/if}
        {#if showPressure}
          {#each pressureCurves as s (s.cylinder)}
            {#if s.mbar[cursor] > 0}
              <circle class="bc-dive-profile--pressure-dot" cx={x(times[cursor])} cy={yPressure(s.mbar[cursor])} r={big ? 5 : 4} />
            {/if}
          {/each}
        {/if}
        {#if showSetpoint && setpointHeld[cursor] > 0}
          <circle class="bc-dive-profile--setpoint-dot" cx={x(times[cursor])} cy={yPpo2(setpointHeld[cursor] / 1000)} r={big ? 5 : 4} />
        {/if}
        {#each cursorCells as c (c.cell)}
          <circle class="bc-dive-profile--cell-dot bc-dive-profile--cell-dot-c{c.colour}" cx={x(times[cursor])} cy={c.dot} r={big ? 5 : 4} />
          <text class="bc-dive-profile--cell-cursor bc-dive-profile--cell-name-c{c.colour}" x={x(times[cursor]) - 10} y={c.baseline} text-anchor="end" style:font-size="{CURSOR_CELL_SIZE}px">{c.name}</text>
        {/each}
        {#if showPpo2 && samples.ppo2Mbar[cursor] > 0}
          <circle class="bc-dive-profile--ppo2-dot" cx={x(times[cursor])} cy={yPpo2(samples.ppo2Mbar[cursor] / 1000)} r={big ? 5 : 4} />
        {/if}
        {#each otherDepths as o (o.index)}
          <circle class="bc-dive-profile--other-dot" cx={x(times[cursor])} cy={y(/** @type {number} */ (o.mm))} r={big ? 5 : 4} />
        {/each}
        <circle class="bc-dive-profile--depth-dot" cx={x(times[cursor])} cy={y(depths[cursor])} r={big ? 5 : 4} />
      {/if}
    </svg>
    {@render overlay?.()}
    {#each eventGroups as g (g.key)}
      {@const place = markPlace(g)}
      {@const grouped = g.marks.length > 1}
      {@const first = g.marks[0]}
      <!-- A mark's target (task 2026-12-21-639): its bubble on hover, focus or a tap; a count badge opens its list. -->
      <button
        type="button"
        class="bc-dive-profile--event-hit"
        style:left="{place.left}px"
        style:top="{place.top}px"
        aria-label={grouped ? t('profile.event.group', { n: String(g.marks.length), time: minSec(g.timeSeconds) }) : eventLabel(first)}
        aria-haspopup={grouped ? 'dialog' : undefined}
        aria-expanded={grouped ? eventListKey === g.key : undefined}
        onclick={(e) => {
          if (grouped) openEventList(g, e);
          else eventTip = eventTip?.key === first.key && eventTip.pinned ? null : { key: first.key, pinned: true };
        }}
        onpointerenter={(e) => {
          if (e.pointerType === 'mouse' && !grouped && !eventTip?.pinned) eventTip = { key: first.key, pinned: false };
        }}
        onpointerleave={(e) => {
          if (e.pointerType === 'mouse' && eventTip && !eventTip.pinned) eventTip = null;
        }}
        onpointermove={(e) => {
          // The mouse keeps reading the values over a mark.
          if (e.pointerType === 'mouse' && !e.buttons && (hover || big)) placeCursor(e);
        }}
        onfocus={() => {
          if (!grouped && !eventTip?.pinned) eventTip = { key: first.key, pinned: false };
        }}
        onblur={() => {
          if (eventTip && !eventTip.pinned) eventTip = null;
        }}
      ></button>
    {/each}
    {#if tipMark}
      {@const w = eventWords(tipMark)}
      {@const g = eventGroups.find((group) => group.marks.length === 1 && group.marks[0].key === tipMark.key)}
      {#if g}
        {@const place = markPlace(g)}
        <!-- Above the icon; below it when the frame has no room above (an event near the surface, dive 1385's
             low battery: the bubble was cut by the frame's top). -->
        {@const above = place.top - EVENT_ICON / 2 - 6}
        {@const below = above < ((w.value || w.during ? 2 : 1) * 18 + 12)}
        <div
          class="bc-dive-profile--event-tip"
          class:bc-dive-profile--event-tip-start={place.left < 100}
          class:bc-dive-profile--event-tip-end={place.left > frameScreenWidth - 100}
          class:bc-dive-profile--event-tip-below={below}
          style:left="{place.left}px"
          style:top="{below ? place.top + EVENT_ICON / 2 + 6 : above}px"
          aria-hidden="true"
        >
          <strong>{w.title}</strong>
          {#if w.value || w.during}<span>{[w.value, w.during].filter(Boolean).join(' ')}</span>{/if}
        </div>
      {/if}
    {/if}
    {#if listGroup}
      {@const place = markPlace(listGroup)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        class="bc-dive-profile--event-list"
        class:bc-dive-profile--event-list-end={place.left > frameScreenWidth / 2}
        style:left="{place.left}px"
        style:top="{place.top + 16}px"
        role="dialog"
        aria-label={t('profile.event.list')}
        tabindex="-1"
        bind:this={eventListEl}
        onbc-cancel={closeEventList}
      >
        <ul>
          {#each listGroup.marks as m (m.key)}
            {@const w = eventWords(m)}
            <li class:bc-dive-profile--event-list-alert={m.alert}>
              <Icon name={/** @type {any} */ (m.icon)} size={20} weight={2.2} />
              <span class="bc-dive-profile--event-list-text">
                <strong>{w.title}</strong>
                {#if w.value || w.during}<span>{[w.value, w.during].filter(Boolean).join(' ')}</span>{/if}
              </span>
              <span class="bc-dive-profile--event-list-time bc-value">{minSec(m.timeSeconds)}</span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    {#each bubbles as b (b.key)}
      <div
        class="bc-dive-profile--bubble bc-value bc-dive-profile--bubble-{b.key}"
        class:bc-dive-profile--bubble-left={b.left}
        style:left="{b.x}px"
        style:top="{b.top}px"
        aria-hidden="true"
      >
        {#each b.lines as line, k (k)}<span>{line}</span>{/each}
      </div>
    {/each}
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
  <!-- Plafond calculé is always offered on a profile, greyed out when the dive has no ceiling (Christian, 16 December 2026);
       Déco only when the computer recorded stops (task 2026-12-20-635). -->
  <!-- In full screen the chips sit in the view's header (ProfileFullscreen.svelte), handed over as this snippet. -->
  {#snippet chipRow()}
  {#if times.length || othersAvailable || temperatureAvailable || pressureAvailable || gasAvailable || ppo2Available || cellsAvailable || setpointAvailable || ceilingAvailable || decoAvailable || tissuesAvailable}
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
            {@render face(temperatureLayer, t('profile.temperature'))}
          </span>
        </button>
      {/if}
      {#if pressureAvailable}
        <button type="button" class="bc-dive-profile--filter no-ripple" aria-pressed={pressureLayer} onclick={() => remember('pressure', !pressureLayer)}>
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!pressureLayer} class:bc-dive-profile--chip-pressure={pressureLayer}>
            {@render face(pressureLayer, t('profile.pressure'))}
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
      <!-- « Cellules O₂ » and « Consigne » (task 2026-12-21-638): only when the computer logged them. -->
      {#if cellsAvailable}
        <button type="button" class="bc-dive-profile--filter no-ripple" aria-pressed={cellsLayer} onclick={() => remember('cells', !cellsLayer)}>
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!cellsLayer} class:bc-dive-profile--chip-ppo2={cellsLayer}>
            {@render face(cellsLayer, t('profile.cellsLayer'))}
          </span>
        </button>
      {/if}
      {#if setpointAvailable}
        <button type="button" class="bc-dive-profile--filter no-ripple" aria-pressed={setpointLayer} onclick={() => remember('setpoint', !setpointLayer)}>
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!setpointLayer} class:bc-dive-profile--chip-setpoint={setpointLayer}>
            {@render face(setpointLayer, t('profile.setpoint'))}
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
          {@render face(ceilingAvailable && ceilingLayer, t('profile.ceilingCalc'))}
        </span>
      </button>
      {#if decoAvailable}
        <button type="button" class="bc-dive-profile--filter no-ripple" aria-pressed={decoLayer} onclick={() => remember('deco', !decoLayer)}>
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!decoLayer} class:bc-dive-profile--chip-deco={decoLayer}>
            {@render face(decoLayer, t('profile.deco'))}
          </span>
        </button>
      {/if}
      <!-- « Autres ordinateurs » (task 2026-12-21-641): only when the dive has more than one computer. -->
      {#if othersAvailable}
        <button type="button" class="bc-dive-profile--filter no-ripple" aria-pressed={othersLayer} onclick={() => remember('computers', !othersLayer)}>
          <span class="chip bc-dive-profile--chip" class:bc-dive-profile--chip-outline={!othersLayer} class:bc-dive-profile--chip-others={othersLayer}>
            {@render face(othersLayer, t('profile.otherComputers'))}
          </span>
        </button>
      {/if}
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
  {#if tip && !big}<TipBubble id="profileValues" anchor={svgEl} text={t(hover ? 'tips.profileValuesDesktop' : 'tips.profileValues')} y={0.64} />{/if}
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

    /* Clear of the ⤢ button in the card's top right corner. */
    .bc-dive-profile--readout-expand,
    :global(.views.bc-tablet) .bc-dive-profile--readout-expand {
      padding-right: 48px;
    }

    /* Desktop (bureau-carnet-profil-droite): 12 px, the values in semibold; one line, a second one only when a narrow pane
       cannot hold the values in deco (never under the ⤢ button). */
    .bc-dive-profile--readout-desk {
      white-space: nowrap;
      padding: 8px 48px 0 12px;
      font-size: 12px;
      font-variant-numeric: tabular-nums;

      strong {
        font-weight: 600;
      }
    }

    /* « En déco » (task 2026-12-20-635): an icon and its word, never the colour alone. */
    .bc-dive-profile--deco-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 6px;
      background: var(--bc-deco-badge);
      color: var(--bc-on-deco-badge);
      font-weight: 700;

      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2.4;
        stroke-linecap: round;
        stroke-linejoin: round;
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

    /* « Pression » (task 2026-12-21-636): teal curves told apart by their line style and their name, never by colour alone. */
    .bc-dive-profile--pressure {
      fill: none;
      stroke: var(--bc-pressure);
      stroke-width: 1.5;
      stroke-linejoin: round;

      .bc-dive-profile--big & {
        stroke-width: 2;
      }
    }

    .bc-dive-profile--pressure-dashed {
      stroke-dasharray: 6 4;
    }

    .bc-dive-profile--pressure-dotted {
      stroke-dasharray: 1.5 3;
      stroke-linecap: round;
    }

    .bc-dive-profile--pressure-name {
      font-weight: 600;
      fill: var(--bc-pressure);
    }

    .bc-dive-profile--pressure-label {
      font-size: 10px;
      fill: var(--bc-pressure);
    }

    .bc-dive-profile--pressure-dot {
      fill: var(--bc-pressure);
      stroke: var(--bc-block);
      stroke-width: 2;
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

      .bc-dive-profile--big & {
        font-size: 11px;
      }
    }

    /* « Cellules O₂ » (task 2026-12-21-638): a thin curve per cell, told apart by its colour AND its line style, and named. */
    .bc-dive-profile--cell {
      fill: none;
      stroke-width: 1.2;
      stroke-linejoin: round;
    }
    .bc-dive-profile--cell-dashed {
      stroke-dasharray: 5 3;
    }
    .bc-dive-profile--cell-dotted {
      stroke-dasharray: 1.5 2.5;
      stroke-linecap: round;
    }
    .bc-dive-profile--cell-dashdot {
      stroke-dasharray: 7 3 1.5 3;
    }
    .bc-dive-profile--cell-end,
    .bc-dive-profile--cell-cursor {
      font-weight: 700;
    }
    /* The name beside the cursor line, on a halo so that it reads over the curves. */
    .bc-dive-profile--cell-cursor {
      paint-order: stroke;
      stroke: var(--bc-surface);
      stroke-width: 3px;
      stroke-linejoin: round;
    }
    .bc-dive-profile--cell-dot {
      stroke: var(--bc-block);
      stroke-width: 2;
    }
    .bc-dive-profile--cell-c1,
    .bc-dive-profile--cell-dot-c1 {
      --bc-cell: var(--bc-o2-cell-1);
    }
    .bc-dive-profile--cell-c2,
    .bc-dive-profile--cell-dot-c2 {
      --bc-cell: var(--bc-o2-cell-2);
    }
    .bc-dive-profile--cell-c3,
    .bc-dive-profile--cell-dot-c3 {
      --bc-cell: var(--bc-o2-cell-3);
    }
    .bc-dive-profile--cell-c4,
    .bc-dive-profile--cell-dot-c4 {
      --bc-cell: var(--bc-o2-cell-4);
    }
    .bc-dive-profile--cell {
      stroke: var(--bc-cell);
    }
    .bc-dive-profile--cell-dot {
      fill: var(--bc-cell);
    }
    .bc-dive-profile--cell-name-c1 {
      fill: var(--bc-o2-cell-1);
      color: var(--bc-o2-cell-1);
    }
    .bc-dive-profile--cell-name-c2 {
      fill: var(--bc-o2-cell-2);
      color: var(--bc-o2-cell-2);
    }
    .bc-dive-profile--cell-name-c3 {
      fill: var(--bc-o2-cell-3);
      color: var(--bc-o2-cell-3);
    }
    .bc-dive-profile--cell-name-c4 {
      fill: var(--bc-o2-cell-4);
      color: var(--bc-o2-cell-4);
    }

    /* Several computers on one dive (task 2026-12-21-641). The selector's row at the top of a card (bureau-carnet-profil-ordinateurs):
       40 px, clear of the ⤢ button. */
    .bc-dive-profile--computer-row {
      display: flex;
      align-items: center;
      min-height: 40px;
      padding: 4px 20px 0;
      box-sizing: border-box;
    }
    :global(.views.bc-tablet) .bc-dive-profile--computer-row {
      padding: 4px 12px 0;
    }
    .bc-dive-profile--computer-row-expand,
    :global(.views.bc-tablet) .bc-dive-profile--computer-row-expand {
      padding-right: 48px;
    }
    /* The note while another computer's profile is drawn (bureau-profil-autre-ordinateur): amber, the way back on its right. */
    .bc-dive-profile--computer-note {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 32px;
      margin: 8px 0 0;
      padding: 4px 20px;
      box-sizing: border-box;
      background: var(--bc-profile-note);
      border-block: 1px solid var(--bc-profile-note-edge);
      font-size: 12px;
      color: var(--bc-on-profile-note);

      svg {
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }
    .bc-dive-profile--computer-note-text {
      flex: 1;
      min-width: 0;
    }
    .bc-dive-profile--computer-back {
      flex: none;
      width: auto;
      min-height: 32px;
      padding: 0 4px;
      border: none;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-weight: 600;
      cursor: pointer;

      :global(html.dark) & {
        color: var(--bc-on-profile-note);
        text-decoration: underline;
      }
    }
    /* « Autres ordinateurs » (bureau-profil-couche-ordinateurs): grey, dashed, thin, no fill; the name at its end. */
    .bc-dive-profile--other-computer {
      fill: none;
      stroke: var(--bc-other-computer);
      stroke-width: 1.6;
      stroke-dasharray: 5 4;
    }
    .bc-dive-profile--other-computer-name {
      font-weight: 600;
      fill: var(--bc-text-2);
    }
    .bc-dive-profile--other-dot {
      fill: var(--bc-other-computer);
      stroke: var(--bc-surface);
      stroke-width: 2;
    }

    /* « Consigne » (task 2026-12-21-638): the logged setpoint, a dark grey long-dashed step line. */
    .bc-dive-profile--setpoint {
      fill: none;
      stroke: var(--bc-setpoint);
      stroke-width: 1.6;
      stroke-dasharray: 10 6;
    }
    .bc-dive-profile--setpoint-label {
      font-weight: 600;
      fill: var(--bc-setpoint);
    }
    .bc-dive-profile--setpoint-dot {
      fill: var(--bc-setpoint);
      stroke: var(--bc-block);
      stroke-width: 2;
    }

    /* « Plafond calculé » (task 2026-12-20-635, bureau-profil-couche-deco): Benthic's ceiling, violet, filled up to the
       surface at the Déco fill's opacity (task 2026-12-22-646), so that the two fills mix where they overlap. */
    .bc-dive-profile--ceiling-calc-area {
      fill: var(--bc-calc-ceiling);
      fill-opacity: 0.14;
    }

    .bc-dive-profile--ceiling-calc {
      fill: none;
      stroke: var(--bc-calc-ceiling);
      stroke-width: 2;
      stroke-linejoin: round;
    }

    /* « Déco »: the stops the computer required, red steps filled up to the surface; an exception to the rule that keeps
       --bc-alarm for violations (spec, section 4), as on the planner. */
    .bc-dive-profile--deco-area {
      fill: var(--bc-alarm);
      fill-opacity: 0.14;
    }

    .bc-dive-profile--deco-line {
      fill: none;
      stroke: var(--bc-alarm);
      stroke-width: 1.5;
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

    /* Desktop hover (task 2026-11-15-169): a thin dashed line, a dot on each curve. */
    .bc-dive-profile--cursor-hover {
      stroke-width: 1;
      stroke-dasharray: 3 3;
    }
    .bc-dive-profile--depth-dot {
      fill: var(--bc-cursor);
      stroke: var(--bc-surface);
      stroke-width: 2;
    }
    /* A curve's bubble at the cursor (task 2026-12-20-635): its line height and padding are BUBBLE_LINE and BUBBLE_PAD. */
    .bc-dive-profile--bubble {
      position: absolute;
      display: flex;
      flex-direction: column;
      padding: 3px 6px;
      border-radius: 5px;
      background: var(--bc-inverse-surface);
      color: var(--bc-inverse-on-surface);
      font-size: 11px;
      line-height: 14px;
      white-space: nowrap;
      pointer-events: none;
    }
    .bc-dive-profile--bubble-left {
      transform: translateX(-100%);
    }
    .bc-dive-profile--ppo2-dot {
      fill: var(--bc-oxygen);
      stroke: var(--bc-block);
      stroke-width: 2;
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

      .bc-dive-profile--bubble {
        background: var(--bc-profile-zoom-tip);
        color: var(--bc-profile-zoom-on-tip);
      }

      /* The note under the header (bureau-profil-autre-ordinateur): 32 px, 13 px text, the bar's margins. */
      .bc-dive-profile--computer-note {
        flex: none;
        margin: 0;
        padding: 0 40px;
        border-top: none;
        font-size: 13px;
      }
      &.bc-dive-profile--portrait .bc-dive-profile--computer-note {
        padding: 4px 16px;
      }

      /* The values bar under the header (bureau-profil-plein-ecran-deco): 40 px, 13 px text, one line. */
      .bc-dive-profile--readout {
        flex: none;
        flex-wrap: nowrap;
        overflow: hidden;
        white-space: nowrap;
        align-items: center;
        gap: 0 24px;
        min-height: 40px;
        padding: 0 40px;
        font-size: 13px;
        font-variant-numeric: tabular-nums;
        background: var(--bc-surface);
        border-bottom: 1px solid var(--bc-separator);

        strong {
          font-weight: 600;
        }
      }
      .bc-dive-profile--tissues-box {
        background: var(--bc-surface);
      }

      /* A phone held upright (detail-plein-ecran-portrait-android, ios-profil-plein-ecran-portrait): the values wrap to a
         second line when needed. */
      &.bc-dive-profile--portrait .bc-dive-profile--readout {
        flex-wrap: wrap;
        white-space: normal;
        gap: 4px 16px;
        min-height: 0;
        padding: 8px 16px;

        > span,
        > strong {
          white-space: nowrap;
        }
      }

      /* The chips in the header (bureau-profil-plein-ecran, detail-zoom-plein-ecran-android, ipad-profil-plein-ecran): 30 px,
         13 px text, 6 px before the label; an unchosen one outlined in grey, a chosen one with its ✓ (16 px), its outline
         and text in its curve's colour on a light tint of it, semibold. */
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
          box-shadow: inset 0 0 0 1px var(--bc-profile-computer-outline);
        }
        &:not(.bc-dive-profile--chip-outline) {
          padding-left: 8px;
          font-weight: 600;
          background-color: var(--bc-curve-tint);
        }
        .bc-dive-profile--face > span {
          gap: 6px;
        }
        .bc-dive-profile--face :global(.bc-icon) {
          width: 16px;
          height: 16px;
        }
      }
      /* A chosen chip keeps its ✓, as in the dive's detail (Christian, 19 December 2026). */
      .bc-dive-profile--face > span:not(.bc-dive-profile--face-shown) {
        display: none;
      }
    }

    /* The dive computer's events (task 2026-12-21-639, bureau-profil-evenements): a dot on the curve with a halo, the icon above
       it on a halo that reads on the water (near-black, alerts amber: the icon carries the meaning), the count badge, the red
       stretch of an alert that lasts. */
    .bc-dive-profile--event-stretch {
      fill: none;
      stroke: var(--bc-event-stretch);
      stroke-width: 3.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .bc-dive-profile--event-dot {
      fill: var(--bc-event-ink);
      stroke: var(--bc-event-halo);
      stroke-width: 2;

      &.bc-dive-profile--event-alert {
        fill: var(--bc-event-alert);
      }
    }
    .bc-dive-profile--event-icon {
      color: var(--bc-event-ink);

      &.bc-dive-profile--event-alert {
        color: var(--bc-event-alert);
      }
    }
    .bc-dive-profile--event-halo {
      color: var(--bc-event-halo);
    }
    .bc-dive-profile--event-badge {
      circle {
        fill: var(--bc-event-badge);
      }
      text {
        font-size: 13px;
        font-weight: 700;
        fill: var(--bc-on-event-badge);
      }
    }
    /* A mark's target: 32 px around its icon or badge (44 with its margin), nothing drawn. */
    .bc-dive-profile--event-hit {
      position: absolute;
      z-index: 1;
      width: 32px;
      height: 32px;
      margin: -16px 0 0 -16px;
      padding: 0;
      border: 0;
      border-radius: 16px;
      background: none;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;

      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: 0;
      }
    }
    /* A mark's bubble, above its icon (« Remontée trop rapide » / « 18 m/min pendant 2 min »). */
    .bc-dive-profile--event-tip {
      position: absolute;
      z-index: 3;
      transform: translate(var(--bc-tip-x, -50%), var(--bc-tip-y, -100%));
      display: flex;
      flex-direction: column;
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--bc-inverse-surface);
      color: var(--bc-inverse-on-surface);
      font-size: 12px;
      line-height: 18px;
      white-space: nowrap;
      pointer-events: none;

      strong {
        font-weight: 700;
      }

      .bc-dive-profile--big & {
        background: var(--bc-profile-zoom-tip);
        color: var(--bc-profile-zoom-on-tip);
      }
    }
    .bc-dive-profile--event-tip-start {
      --bc-tip-x: -16px;
    }
    .bc-dive-profile--event-tip-end {
      --bc-tip-x: calc(-100% + 16px);
    }
    .bc-dive-profile--event-tip-below {
      --bc-tip-y: 0;
    }
    /* The list of a count badge: under it, Material's menu surface (iOS: its own corners). */
    .bc-dive-profile--event-list {
      position: absolute;
      z-index: 4;
      min-width: 220px;
      max-width: min(320px, calc(100vw - 32px));
      padding: 8px 0;
      box-sizing: border-box;
      border-radius: 16px;
      background: var(--bc-background);
      color: var(--bc-text);
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.24);
      transform: translateX(-24px);
      outline: none;

      :global(html.dark) & {
        background: var(--bc-surface-container-highest);
      }
      :global(html.ios) & {
        border-radius: 13px;
      }

      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 48px;
        padding: 4px 16px;
        box-sizing: border-box;
        color: var(--bc-event-ink);
        font-size: 14px;
      }
    }
    .bc-dive-profile--event-list-end {
      transform: translateX(calc(-100% + 24px));
    }
    li.bc-dive-profile--event-list-alert {
      color: var(--bc-event-alert);
    }
    .bc-dive-profile--event-list-text {
      flex: 1;
      display: flex;
      flex-direction: column;
      color: var(--bc-text);

      span {
        font-size: 12px;
        color: var(--bc-text-2);
      }
    }
    .bc-dive-profile--event-list-time {
      font-size: 12px;
      color: var(--bc-text-2);
    }
    /* The values bar's badge for the event at the cursor: the icon and its words; amber for an alert. */
    .bc-dive-profile--event-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 6px;
      background: var(--bc-surface-container-highest);
      color: var(--bc-text);
      font-weight: 700;
      white-space: nowrap;
    }
    .bc-dive-profile--event-chip-alert {
      background: var(--bc-event-chip);
      color: var(--bc-on-event-chip);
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
    /* Every dive sheet, phones included (detail3-android, detail3-ios, 21 December 2026). */
    .bc-dive-profile:not(.bc-dive-profile--big) {
      .bc-dive-profile--chip {
        height: 32px;
        padding: 0 12px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
      }

      .bc-dive-profile--chip-outline {
        background: transparent;
        box-shadow: inset 0 0 0 1px var(--bc-chip-outline);
      }
    }
    /* Only there does an unchosen chip drop the room of its ✓ (and a chosen one sit 8 px from its ✓); a phone keeps it,
       so choosing a curve shifts nothing (Christian, 28 November 2026). */
    :global(:is(.bc-dive-detail--one-column, .bc-dive-detail--reading, .bc-dive-detail--desk)) {
      .bc-dive-profile:not(.bc-dive-profile--big) .bc-dive-profile--chip:not(.bc-dive-profile--chip-outline) {
        padding-left: 8px;
      }
      .bc-dive-profile--face > span:not(.bc-dive-profile--face-shown) {
        display: none;
      }
    }

    .bc-dive-profile--chip {
      --bc-curve: var(--bc-trace);
      /* The full screen's light fill of a chosen chip (bureau-profil-plein-ecran: #FBEDE3 for the orange, #E4F2E5 for
         the green). */
      --bc-curve-tint: color-mix(in srgb, var(--bc-curve) 11%, var(--bc-surface));

      /* Selected curve button (tasks 2026-12-20-635 to 641, every board with the layer buttons): not filled; its
         outline, ✓ and text in the colour of its curve, on the card. The full screen adds a light tint (below). */
      &:not(.bc-dive-profile--chip-outline) {
        background: transparent;
        color: var(--bc-curve);
        box-shadow: inset 0 0 0 1px var(--bc-curve);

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

    .bc-dive-profile--chip-pressure {
      --bc-curve: var(--bc-pressure);
    }

    .bc-dive-profile--chip-setpoint {
      --bc-curve: var(--bc-setpoint);
      /* bureau-profil-couche-cellules: the full screen's grey chip (#ECEAE4). */
      --bc-curve-tint: var(--bc-chip-fill);
    }

    .bc-dive-profile--chip-ceiling {
      --bc-curve: var(--bc-calc-ceiling);
    }

    .bc-dive-profile--chip-deco {
      --bc-curve: var(--bc-alarm);
    }

    .bc-dive-profile--chip-others {
      --bc-curve: var(--bc-other-computer);
    }

    /* « Autres ordinateurs » on: tonal grey with a thin outline, not filled (the boards draw it so; Christian, 21 December
       2026): its curve is a dashed grey line, not a colour of its own. */
    .bc-dive-profile--chip.bc-dive-profile--chip-others:not(.bc-dive-profile--chip-outline) {
      background: var(--bc-chip-fill);
      color: var(--bc-text-2);
      box-shadow: inset 0 0 0 1px var(--bc-text-2);

      :global(.chip-label) {
        color: var(--bc-text-2);
      }
    }

    .bc-dive-profile--filter {
      flex: none;
      width: auto;
      min-height: 48px;
      position: relative;
      display: flex;
      align-items: center;
      padding: 0;
      border: none;
      background: none;
      cursor: pointer;
      font: inherit;

      /* A short chip (« Gaz ») keeps the row's 8 px gaps of the boards; its 48 px target reaches past its sides. */
      &::after {
        content: '';
        position: absolute;
        inset: 0 calc(min(0px, (100% - 48px) / 2));
      }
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
