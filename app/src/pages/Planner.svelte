<script>
  // @ts-check
  // Dive planner (spec, section 4, "Planner, redesigned"; mock-ups
  // android-planificateur, -menu and -nouveau): the same sections from a logbook
  // dive and for a new dive. The plan, gas volumes, reserve, CNS and OTU all
  // come from the core (Subsurface's planner). Saved, a plan is a planned dive
  // of the logbook, listed by "Plongées planifiées" only.
  import { untrack } from 'svelte';
  import { coreIdOfParam } from '../lib/dive-id.js';
  import { Page, Navbar, Link, List, ListItem, Popup, Popover, f7, theme } from 'framework7-svelte';
  import { showSnackbar } from '../lib/snackbar.js';
  import { BenthicCore } from 'benthic-core';
  import Icon from '../components/Icon.svelte';
  import MenuItem from '../components/MenuItem.svelte';
  import ProfileThumbnail from '../components/ProfileThumbnail.svelte';
  import TextField from '../components/TextField.svelte';
  import SelectField from '../components/SelectField.svelte';
  import ChoiceField from '../components/ChoiceField.svelte';
  import SacField from '../components/SacField.svelte';
  import AltitudeField from '../components/AltitudeField.svelte';
  import ButtonField from '../components/ButtonField.svelte';
  import WheelDialog from '../components/WheelDialog.svelte';
  import DatePickerDialog from '../components/DatePickerDialog.svelte';
  import TimePickerDialog from '../components/TimePickerDialog.svelte';
  import ShareSheet from '../components/ShareSheet.svelte';
  import PlanTitleDialog from '../components/PlanTitleDialog.svelte';
  import PlannerDecoSheet from '../components/PlannerDecoSheet.svelte';
  import '../components/planner-reading.css';
  import { parseSac, sacText } from '../lib/sac-field.js';
  import LeaveGuard from '../components/LeaveGuard.svelte';
  import { isDirty } from '../lib/leave-guard.js';
  import { cleanPlanTitle } from '../lib/plan-title.js';
  import { logbook, savePlan } from '../lib/logbook.svelte.js';
  import { planner, loadSetup, adoptUnitDefaults, planRequest, startFromDive, startNewDive, requestOfPlan, applyRequest, nextGas, planSettings, canSimplify, simplifyPlan, restorePlan } from '../lib/planner.svelte.js';
  import { simplifyProfile } from '../lib/profile-levels.js';
  import { planRows } from '../lib/plan-rows.js';
  import PlannerTimeAxis from '../components/PlannerTimeAxis.svelte';
  import { planProfileShape } from '../lib/plan-profile.js';
  import { formatDate, formatDateTime, formatDuration, formatGasVolume, formatMixName, formatGasLong, formatNumber, formatPartialPressure, formatSac, formatTimeOfDay, decoSummary, depthUnit, currentLocale } from '../lib/format.js';
  const locale = $derived(currentLocale());
  import { t, tValue } from '../lib/i18n.js';
  import { ios, androidPanes } from '../lib/layout.svelte.js';
  import { WATER_TYPES, altitudeToPressureMbar, formatHoursMinutes, pressureToAltitudeMm, waterTypeName, waterTypeOfSalinity } from '../lib/tools.js';
  import { sharePlanPdf, sharePlanSummary } from '../lib/share.js';
  import { planShareRows, sharePlanFile, sharePlanTableImage } from '../lib/slate-share.js';
  import PlanSlate from '../components/PlanSlate.svelte';
  import QrShare from '../components/QrShare.svelte';
  import { qrSummary } from '../lib/qr-send.js';
  import { settings } from '../lib/settings.svelte.js';
  import { liveDiveId } from '../lib/dive-ids.js';
  import { overlayScrollbar } from '../lib/overlay-scrollbar.js';
  import { bottomVolumeKey, reserveLegendKey } from '../lib/reserve-factor.js';
  import { MM_PER_FT, ML_PER_CUFT, O2_CHOICES, HE_CHOICES, depthToMm, gasTotalMl, gasValid, modAlarm, mmToDepth, roundSacMl } from '../lib/planner-rules.js';

  /**
   * `reopen`: the route /plans/<id>, a saved plan; otherwise /plan/new or /plan/<dive id>.
   * @type {{ f7route: { params: { id: string } }, f7router: any, reopen?: boolean }}
   */
  let { f7route, f7router, reopen = false } = $props();

  const uid = $props.id();
  const menuId = `bc-plan-menu-${uid}`;
  const prefs = $derived(logbook.prefs);
  const feet = $derived(prefs.length === 'ft');
  const cuft = $derived(prefs.volume === 'cuft');

  let result = $state(/** @type {import('benthic-core').PlanResult|null} */ (null));
  let failed = $state(false);
  let ready = $state(false);
  let started = $state(false);
  let choosing = $state(false);
  let sharing = $state(false);
  let slating = $state(false);
  let qrSharing = $state(false);
  let slateRequest = $state(/** @type {import('benthic-core').PlanRequest|null} */ (null));
  let saving = $state(false);
  let titling = $state(false);
  let decoOpen = $state(false);
  let dialog = $state(/** @type {null|'date'|'time'} */ (null));

  /** Reads the shared settings again (they may have changed in Settings), then plans. */
  async function refresh() {
    try {
      await loadSetup();
      await adoptUnitDefaults(prefs);
      ready = true;
      planner.version++;
    } catch (e) {
      console.error('Planner setup', e);
      failed = true;
    }
  }

  /** The card of the dive a plan starts from. @param {number} given */
  async function sourceOf(given) {
    const id = liveDiveId(given);
    const summary = logbook.dives.find((d) => d.id === id);
    const dive = await BenthicCore.getDive({ id });
    return {
      dive,
      source: {
        id,
        number: dive.number,
        durationSeconds: dive.durationSeconds,
        date: dive.date,
        site: dive.site,
        maxDepthMm: dive.maxDepthMm,
        profile: summary?.profile ?? [],
      },
    };
  }

  /** @param {number} id */
  async function startFrom(id) {
    try {
      const { dive, source } = await sourceOf(id);
      startFromDive(dive, source, prefs);
    } catch (e) {
      console.error('Planner source', e);
      failed = true;
    }
  }

  /** @param {string} param the plan's Benthic id (or its core id, an old address) */
  async function reopenPlan(param) {
    try {
      const plans = await BenthicCore.listPlans();
      const plan = plans.find((p) => (p.benthicId ? p.benthicId === param : false) || String(p.id) === param);
      if (!plan) throw new Error('No such plan');
      const id = plan.id;
      const request = requestOfPlan(plan, prefs);
      const stillThere = request.sourceDiveId && logbook.dives.some((d) => d.id === request.sourceDiveId);
      if (request.sourceDiveId && !stillThere) {
        // The dive it started from is gone: the plan is what was saved.
        delete request.sourceDiveId;
        request.levels = plan.levels;
      }
      const source = stillThere ? (await sourceOf(/** @type {number} */ (request.sourceDiveId))).source : null;
      applyRequest(request, id, source, plan.title ?? '');
    } catch (e) {
      console.error('Reopening a plan', e);
      failed = true;
    }
  }

  async function open() {
    const id = f7route.params.id;
    await refresh();
    planner.planId = 0;
    planner.kept = null;
    if (reopen) await reopenPlan(String(id));
    else if (id === 'new') startNewDive(prefs);
    else await startFrom(coreIdOfParam(id));
    started = true;
    keptHere = planner.kept;
  }
  // Leaving this plan: the screens of Settings show the device's own values.
  let keptHere = /** @type {typeof planner.kept} */ (null);
  $effect(() => () => {
    if (planner.kept === keptHere) planner.kept = null;
  });
  open();

  // The plan is computed again at each change of the dive or the settings,
  // once the plan to show is loaded.
  let run = 0;
  $effect(() => {
    planner.version;
    if (!ready || !started) return;
    const request = planRequest();
    const mine = ++run;
    BenthicCore.planDive(request)
      .then((r) => {
        if (mine !== run) return;
        result = r;
        failed = false;
        // The time the core chose for a new dive, shown from now on.
        if (!planner.when && !planner.source) planner.when = r.when;
      })
      .catch((e) => {
        console.error('Plan', e);
        if (mine === run) failed = true;
      });
  });

  /** The plan before « Modifier le profil », while the plan is still that dive's: « Annuler la simplification » (the ⋮ menu) and the snackbar's « Annuler » bring it back (task 499). */
  let simplifiedFrom = $state(/** @type {{ id: number, before: Record<string, any> } | null} */ (null));
  const canUndoSimplify = $derived(!!simplifiedFrom && planner.simplified && planner.source?.id === simplifiedFrom.id);
  function undoSimplify() {
    const from = simplifiedFrom;
    simplifiedFrom = null;
    // Only while the plan is still the one that was simplified.
    if (from && planner.simplified && planner.source?.id === from.id) restorePlan(from.before);
  }

  /**
   * "Simplifier le profil": the measured profile of the starting dive becomes a
   * few levels, edited as in a new plan; "Annuler" brings the profile back.
   */
  async function simplify() {
    f7.popover.close(`#${menuId}`);
    const source = planner.source;
    if (!source || planner.simplified) return;
    try {
      const dive = await BenthicCore.getDive({ id: source.id });
      let levels = simplifyProfile(dive.samples);
      if (!levels.length) levels = [{ depthMm: source.maxDepthMm, durationSeconds: Math.max(60, Math.round(source.durationSeconds / 60) * 60) }];
      if (planner.source?.id !== source.id) return;
      simplifiedFrom = { id: source.id, before: simplifyPlan(levels) };
      showSnackbar(t('plan.simplified'), { action: t('edit.undo'), onAction: undoSimplify });
    } catch (e) {
      console.error('Simplifying the profile', e);
      showSnackbar(t('plan.simplifyFailed'));
    }
  }

  /** Whole metres or feet. @param {number} mm */
  function depthText(mm) {
    return `${formatNumber(mmToDepth(mm, feet), 0)}\u00A0${depthUnit(prefs)}`;
  }

  /** Minutes rounded as Subsurface's plan table. @param {number} seconds */
  function minutes(seconds) {
    return `${formatNumber(Math.floor((seconds + 30) / 60), 0)}\u00A0${t('units.minutes')}`;
  }

  /** The name of a gas: EAN32, Oxygène, (18/45). @param {number} o2 @param {number} he */
  const gasName = (o2, he) => (he === 0 && o2 >= 1000 ? formatGasLong(o2, he) : formatMixName(o2, he));

  // --- The fields, MD3 filled fields edited in place: the plan is computed
  // again as soon as one changes.

  /** A number as typed back: no thousands separator. @param {number} value @param {number} decimals */
  const show = (value, decimals = 0) => new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: decimals }).format(value);
  /** "12,5" or "12.5" → 12.5; NaN when empty or not a number. @param {string} text */
  const parse = (text) => (text.trim() === '' ? NaN : Number(text.trim().replace(',', '.')));

  let levelFields = $state(/** @type {{ key: number, depth: string, time: string }[]} */ ([]));
  let gasFields = $state(/** @type {{ key: number, o2: string, he: string }[]} */ ([]));
  let gfLowField = $state('');
  let gfHighField = $state('');
  /** @type {Record<string, boolean>} */
  let invalid = $state({});
  let nextKey = 0;

  /** The altitude of the plan: a whole foot or metre (read from a dive's surface pressure it has no useful decimal). */
  const altitude = $derived(Math.max(0, Math.round(mmToDepth(pressureToAltitudeMm(planner.surfacePressureMbar), feet))));

  /** The fields from the plan: on opening, and when "Changer" brings another dive. */
  function fillFields() {
    // A SAC measured on a dive is rounded to its step (two decimals in cuft/min) before it is
    // shown or used. Only that one: the SAC of Settings is used as it is (20 L/min stays
    // 20 L/min, not 0.71 cuft/min = 20.1 L/min); the field merely shows it rounded.
    if (planner.source) {
      planner.bottomSacMlMin = roundSacMl(planner.bottomSacMlMin, cuft);
      planner.decoSacMlMin = roundSacMl(planner.decoSacMlMin, cuft);
    }
    levelFields = planner.levels.map((l) => ({
      key: nextKey++,
      depth: show(mmToDepth(l.depthMm, feet)),
      time: show(l.durationSeconds / 60),
    }));
    gasFields = planner.gases.map((g) => ({
      key: nextKey++,
      o2: show(g.o2Permille / 10),
      he: show(g.hePermille / 10),
    }));
    gfLowField = show(planner.deco.gfLow);
    gfHighField = show(planner.deco.gfHigh);
    invalid = {};
  }
  // Only on opening and when another plan is loaded: fillFields reads the plan,
  // which typing changes, and rebuilding the fields under the finger replaced
  // the focused input and closed the keyboard (Christian, 13 November 2026).
  $effect(() => {
    planner.loaded;
    ready;
    untrack(fillFields);
  });

  /**
   * A typed number into the plan, when it is within its range.
   * @param {string} key @param {string} text @param {number} min @param {number} max @param {(v: number) => void} set
   */
  function typed(key, text, min, max, set) {
    const v = parse(text);
    invalid[key] = !(v >= min && v <= max);
    if (invalid[key]) return;
    set(v);
    planner.version++;
  }

  // --- Levels ---------------------------------------------------------------

  /** @param {number} i */
  function levelDepth(i) {
    typed(`depth-${levelFields[i].key}`, levelFields[i].depth, 1, feet ? 980 : 300, (v) => (planner.levels[i].depthMm = depthToMm(v, feet)));
  }

  /** @param {number} i */
  function levelTime(i) {
    typed(`time-${levelFields[i].key}`, levelFields[i].time, 1, 360, (v) => (planner.levels[i].durationSeconds = Math.round(v * 60)));
  }

  /** A new level, shallower than the last one. */
  function addLevel() {
    const last = planner.levels[planner.levels.length - 1];
    const step = feet ? MM_PER_FT : 1000;
    const depthMm = Math.max(step, Math.round((last.depthMm * 0.6) / step) * step);
    planner.levels.push({ depthMm, durationSeconds: 10 * 60 });
    levelFields.push({ key: nextKey++, depth: show(depthMm / step), time: show(10) });
    planner.version++;
  }

  /** @param {number} i */
  function removeLevel(i) {
    planner.levels.splice(i, 1);
    delete invalid[`depth-${levelFields[i].key}`];
    delete invalid[`time-${levelFields[i].key}`];
    levelFields.splice(i, 1);
    planner.version++;
  }

  // --- Gases ----------------------------------------------------------------

  /** Oxygen and helium: valid each, and 100 % at most together. @param {number} i */
  function gasChanged(i) {
    const f = gasFields[i];
    const o2 = parse(f.o2);
    const he = parse(f.he);
    const good = gasValid(o2, he);
    invalid[`gas-${f.key}`] = !good;
    if (!good) return;
    planner.gases[i].o2Permille = Math.round(o2 * 10);
    planner.gases[i].hePermille = Math.round(he * 10);
    planner.version++;
  }

  /** The last valid oxygen and helium of a gas, back in its fields. @param {number} i */
  function gasReverted(i) {
    const f = gasFields[i];
    f.o2 = show(planner.gases[i].o2Permille / 10);
    f.he = show(planner.gases[i].hePermille / 10);
    invalid[`gas-${f.key}`] = false;
  }

  function addGas() {
    const gas = nextGas();
    planner.gases.push(gas);
    gasFields.push({ key: nextKey++, o2: show(gas.o2Permille / 10), he: show(0) });
    planner.version++;
  }

  /** @param {number} i */
  function removeGas(i) {
    planner.gases.splice(i, 1);
    delete invalid[`gas-${gasFields[i].key}`];
    gasFields.splice(i, 1);
    planner.version++;
  }

  /** What a gas does: its name and its role. @param {number} i */
  function gasHelper(i) {
    const gas = planner.gases[i];
    if (!gas) return ''; // another plan was just loaded: the fields follow
    const name = gasName(gas.o2Permille, gas.hePermille);
    if (planner.source && gas.sourceCylinder !== undefined) return t('plan.gasFromDive', { name });
    if (i === 0) return t('plan.gasBottom', { name });
    const switchMm = result?.cylinders[i]?.switchDepthMm;
    return switchMm ? t('plan.gasSwitch', { name, depth: depthText(switchMm) }) : name;
  }

  /** A SAC for screen readers: the number and the unit in words. @param {number} ml */
  const sacSpoken = (ml) =>
    cuft
      ? t('units.cubicFeetPerMinuteLong', { n: Math.round((ml / ML_PER_CUFT) * 100) / 100, v: formatNumber(ml / ML_PER_CUFT, 2) })
      : t('units.litersPerMinuteLong', { n: Math.round(ml / 10) / 100, v: formatNumber(ml / 1000, 2) });
  const sacUnit = $derived(t(cuft ? 'units.cubicFeetPerMinute' : 'units.litersPerMinute'));
  // Two SACs (Subsurface's bottom SAC and deco SAC): at the bottom, and during the ascent and the stops.
  // Editable dropdowns (task 71): the field hands back a value in ml/min, clamped.
  /** @param {number} ml */
  function setBottomSac(ml) {
    planner.bottomSacMlMin = ml;
    planner.version++;
  }
  /** @param {number} ml */
  function setDecoSac(ml) {
    planner.decoSacMlMin = ml;
    planner.version++;
  }

  // --- Date, for a new dive --------------------------------------------------

  const whenDate = $derived(new Date((planner.when || 0) * 1000));
  const dateText = $derived(planner.when ? formatDate(whenDate.toISOString().slice(0, 19)) : '');
  const timeText = $derived(planner.when ? formatTimeOfDay(whenDate.toISOString().slice(0, 19)) : '');
  const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
  const thisYear = new Date().getFullYear();
  // The core reads dates up to 2029 only (utc_mktime).
  const years = Array.from({ length: Math.max(1, 2030 - thisYear) }, (_, i) => thisYear + i);
  const monthNames = $derived(Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleDateString(locale, { month: 'short' })));
  const dateWheels = $derived([
    { label: t('newDive.day'), values: Array.from({ length: 31 }, (_, i) => String(i + 1)), index: whenDate.getUTCDate() - 1, defaultIndex: whenDate.getUTCDate() - 1 },
    { label: t('newDive.month'), values: monthNames, index: whenDate.getUTCMonth(), defaultIndex: whenDate.getUTCMonth() },
    { label: t('newDive.year'), values: years.map(String), index: Math.max(0, years.indexOf(whenDate.getUTCFullYear())), defaultIndex: 0 },
  ]);
  const timeWheels = $derived([
    { label: t('newDive.hour'), values: Array.from({ length: 24 }, (_, i) => two(i)), index: whenDate.getUTCHours(), defaultIndex: whenDate.getUTCHours() },
    { label: t('newDive.minute'), values: Array.from({ length: 60 }, (_, i) => two(i)), index: whenDate.getUTCMinutes(), defaultIndex: whenDate.getUTCMinutes() },
  ]);

  /** @param {number} year @param {number} month @param {number} day @param {number} hour @param {number} minute */
  function setWhen(year, month, day, hour, minute) {
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    planner.when = Date.UTC(year, month, Math.min(day, last), hour, minute) / 1000;
    planner.version++;
  }

  /** "3 h 20 après la plongée de 11:10, dont les tissus tiennent compte". */
  const intervalHelper = $derived.by(() => {
    if (!result || !planner.when) return '';
    const interval = result.surfaceIntervalSeconds;
    if (interval < 0) return t('plan.intervalOverlap');
    if (interval >= 48 * 3600) return t('plan.intervalNone');
    const end = new Date((planner.when - interval) * 1000).toISOString().slice(0, 19);
    return t('plan.interval', { interval: formatHoursMinutes(interval), time: formatTimeOfDay(end) });
  });

  // --- Conditions and decompression ------------------------------------------

  let water = $state(waterTypeOfSalinity(planner.salinity));
  $effect(() => {
    water = waterTypeOfSalinity(planner.salinity);
  });
  $effect(() => {
    const salinity = WATER_TYPES.find((w) => w.id === water)?.salinity;
    if (!salinity || salinity === planner.salinity) return;
    planner.salinity = salinity;
    planner.version++;
  });
  const waterOptions = $derived(WATER_TYPES.map((w) => ({ value: w.id, label: waterTypeName(w.id) })));

  /** @param {number} v a whole foot or metre, already clamped by the field */
  function setAltitude(v) {
    planner.surfacePressureMbar = altitudeToPressureMbar(depthToMm(v, feet));
    planner.version++;
  }

  let modelChoice = $state('');
  $effect(() => {
    modelChoice = planner.deco.decoModel;
  });
  $effect(() => {
    const model = /** @type {'buehlmann'|'vpmb'} */ (modelChoice);
    if (!model || model === planner.deco.decoModel) return;
    planner.deco.decoModel = model;
    planner.version++;
  });
  const modelOptions = $derived([
    { value: 'buehlmann', label: t('settings.deco.buehlmann') },
    { value: 'vpmb', label: t('settings.deco.vpmb') },
  ]);
  let conservatismChoice = $state('');
  $effect(() => {
    conservatismChoice = String(planner.deco.vpmbConservatism);
  });
  $effect(() => {
    const value = Number(conservatismChoice);
    if (conservatismChoice === '' || value === planner.deco.vpmbConservatism) return;
    planner.deco.vpmbConservatism = value;
    planner.version++;
  });
  const conservatismOptions = [0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: `+${n}` }));

  // --- The result -------------------------------------------------------------

  const errorText = $derived(result?.error ? tValue('plan.errors', result.error, 'UNKNOWN') : '');

  /**
   * Android tablets (Christian's request of 1 December 2026): the profile is at least 33 % as high as the visible part of the
   * scrolling column in landscape, 30 % in portrait. The height of that container (the page content that scrolls, not the
   * column's own height) is measured into --bc-planner-scroll-h; the CSS below does the rest.
   * @param {HTMLElement} node
   */
  function scrollHeight(node) {
    const box = /** @type {HTMLElement|null} */ (node.closest('.page-content'));
    if (!box) return;
    const set = () => node.style.setProperty('--bc-planner-scroll-h', `${box.clientHeight}px`);
    set();
    const watch = new ResizeObserver(set);
    watch.observe(box);
    return { destroy: () => watch.disconnect() };
  }

  /** Profile of the plan, on the same water scale as the logbook. */
  const W = 358;
  const H = 120;
  const shape = $derived(planProfileShape(result, { width: W, height: H, levels: !planner.source || planner.simplified, levelText: (mm, seconds) => `${depthText(mm)} · ${minutes(seconds)}`, unit: t('units.minutes') }));

  /** The glyph of each kind of row and the name read for it (task 73). */
  const ROW_KINDS = {
    descent: { glyph: '↓', label: 'plan.rowDescent' },
    level: { glyph: '→', label: 'plan.rowLevel' },
    ascent: { glyph: '↑', label: 'plan.rowAscent' },
    stop: { glyph: '–', label: 'plan.rowStop' },
  };

  /** A vertical speed in the planner's unit: "59 ft/min". @param {number} mmPerMin */
  function speedText(mmPerMin) {
    return `${formatNumber(mmToDepth(mmPerMin, feet), 0)}\u00A0${depthUnit(prefs)}/${t('units.minutes')}`;
  }

  /** Every row of the plan, from the core's waypoints. */
  const rows = $derived(
    result?.stops?.length
      ? planRows(result).map((r) => ({
          kind: r.kind,
          glyph: ROW_KINDS[r.kind].glyph,
          kindLabel: t(ROW_KINDS[r.kind].label),
          depth: r.surface ? t('plan.surface') : depthText(r.depthMm),
          surface: r.surface,
          speed: r.speedMmMin ? speedText(r.speedMmMin) : '',
          start: formatNumber(r.startMinutes, 0),
          duration: formatNumber(r.durationMinutes, 0),
          end: formatNumber(r.endMinutes, 0),
          gas: r.breathed ? gasName(r.breathed.o2Permille, r.breathed.hePermille) : '',
          gasChange: !!r.gas,
        }))
      : [],
  );

  const profileLabel = $derived(
    result
      ? t(result.stops?.length ? 'plan.profileLabelStops' : 'plan.profileLabel', {
          depth: depthText(result.maxDepthMm),
          time: minutes(result.runtimeSeconds),
          stops: (result.stops ?? []).map((s) => depthText(s.depthMm)).join(', '),
        }) + (shape?.deepest ? `, ${t('plan.ceilingLabel', { depth: depthText(shape.deepest) })}` : '')
      : '',
  );

  /** The "Paliers de déco" tile: the number of deco stops, with their total time when there are some ("3 (8 min)"). */
  const decoFigure = $derived.by(() => {
    const stops = result?.stops ?? [];
    if (!stops.length) return '0';
    const total = stops.reduce((sum, s) => sum + s.durationSeconds, 0);
    return t('plan.decoStopsValue', { n: formatNumber(stops.length, 0), time: minutes(total) });
  });

  /** "Volume nécessaire par gaz": what is breathed plus the reserve. */
  const volumeRows = $derived.by(() => {
    if (!result) return [];
    const bottomIndex = result.minimumGas?.cylinder ?? 0;
    return result.cylinders.map((c, i) => {
      const used = formatGasVolume(c.gasUsedMl, prefs);
      const reserve = formatGasVolume(c.reserveMl, prefs);
      const total = gasTotalMl(c);
      const whole = c.gasUsedMl + c.reserveMl;
      const divers = formatNumber(settings.reserveDivers, 0);
      const label = gasName(c.o2Permille, c.hePermille);
      const value = formatGasVolume(total, prefs);
      // The long sentence is no longer shown (task 2026-11-13-93): it names the row, with the total.
      const hint = t(i === bottomIndex ? bottomVolumeKey(settings.reserveDivers) : 'plan.volumeDeco', { used, reserve, divers });
      return {
        key: i,
        label,
        value,
        name: `${label}, ${value}. ${hint}`,
        used,
        reserve,
        reserveLegend: t(reserveLegendKey(settings.reserveDivers, i === bottomIndex), { divers }),
        usedPercent: whole > 0 ? (c.gasUsedMl / whole) * 100 : null,
        hasReserve: c.reserveMl > 0,
      };
    });
  });

  /** The bottom gas too rich for the deepest point at the ppO2 for the bottom. */
  const modRow = $derived.by(() => {
    const bottom = result?.cylinders[0];
    if (!result || !bottom || !modAlarm(result.maxDepthMm, bottom.bottomModMm)) return null;
    return {
      label: t('plan.modTitle'),
      hint: t('plan.modText', { po2: formatPartialPressure((result.setup.bottomPo2Mbar ?? 1400) / 1000, 1), depth: depthText(bottom.bottomModMm) }),
      value: depthText(bottom.bottomModMm),
    };
  });

  /** Logbook dives to start from, newest first. */
  const choices = $derived([...logbook.dives].sort((a, b) => (a.date < b.date ? 1 : -1)));
  /**
   * How many rows of the choice are built (2 December 2026): building all of a 1 358-dive logbook (each row with its
   * profile) on the tap delayed the sheet; it opens with the 10 latest dives (Christian, 2 December 2026), the rest follows in small batches once open.
   */
  let chooserRows = $state(0);
  const CHOOSER_FIRST = 10;
  const CHOOSER_BATCH = 120;

  function openChooser() {
    chooserRows = CHOOSER_FIRST;
    choosing = true;
  }

  /** Undoes the drawn scrollbar of the open choice. @type {(() => void)|null} */
  let chooserBar = null;

  /**
   * The choice opened: its scrollbar is the app's drawn thumb (lib/overlay-scrollbar.js), because the WebView's own
   * thumb shrinks to a few pixels over a whole logbook and ignores a minimum height (Christian, 2 December 2026).
   * @param {any} popup
   */
  function chooserOpened(popup) {
    const el = popup?.el ?? popup?.$el?.[0];
    const scroller = el?.querySelector('.page-content');
    if (scroller) chooserBar = overlayScrollbar(scroller);
    requestAnimationFrame(growChooser);
  }

  function chooserClosed() {
    chooserBar?.();
    chooserBar = null;
    choosing = false;
    chooserRows = 0;
  }

  function growChooser() {
    if (!choosing || chooserRows >= choices.length) return;
    chooserRows = Math.min(choices.length, chooserRows + CHOOSER_BATCH);
    requestAnimationFrame(growChooser);
  }

  /** @param {number|null} id */
  async function choose(id) {
    choosing = false;
    if (id === null) startNewDive(prefs);
    else await startFrom(id);
  }

  const canSave = $derived(!!result && !result.error && !failed && !saving && !Object.values(invalid).some(Boolean));

  /** Back to the list of planned dives, however the planner was opened. */
  function toList() {
    const history = f7router.history ?? [];
    if (history[history.length - 2]?.startsWith('/plans/')) f7router.back();
    else f7router.navigate('/plans/', { reloadCurrent: true });
  }

  /**
   * The ← (and the system Back through the guard): the screen the planner was opened from (a dive's « Planifier depuis cette
   * plongée », Outils, the plans list; Christian's report of 27 November 2026: it always went to the plans list). With
   * nothing under it, the plans list. Saving still goes to the list (`toList`).
   */
  function goBack() {
    if ((f7router.history ?? []).length > 1) f7router.back();
    else toList();
  }

  // Leaving with changes asks first (components/LeaveGuard.svelte): the plan as
  // first computed, against the plan now.
  let guard = /** @type {LeaveGuard|undefined} */ (undefined);
  let opened = $state(/** @type {unknown} */ (null));
  $effect(() => {
    if (result && untrack(() => opened) === null) opened = planRequest();
  });
  const dirty = () => opened !== null && isDirty(opened, planRequest());

  /** « Enregistrer » of the leave dialog: saves, then completes the leaving that was asked for (the toolbar's stays on the planner). */
  let leaveAfterSave = false;
  function saveThenLeave() {
    if (!canSave) return;
    leaveAfterSave = true;
    if (planner.planId) saveWith(planner.title);
    else titling = true;
  }

  /** "Enregistrer": a new plan asks for its title first, a reopened one keeps its own. */
  function save() {
    if (!canSave) return;
    leaveAfterSave = false;
    if (planner.planId) saveWith(planner.title);
    else titling = true;
  }

  /** @param {string} wanted */
  async function saveWith(wanted) {
    titling = false;
    if (!canSave || !result) return;
    saving = true;
    try {
      planner.title = cleanPlanTitle(wanted);
      // The planner stays open and a snackbar says so (Christian's request of 2 December 2026; it used to go to the plans list).
      // The saved plan's id is kept: a second « Enregistrer » replaces this plan instead of adding another one.
      const id = await savePlan({ ...planRequest(), ...planSettings(), when: result.when }, planner.planId, planner.title);
      if (id) planner.planId = id;
      // What is saved is what the leave guard compares against: leaving now has nothing to lose.
      opened = planRequest();
      showSnackbar(t('plan.saved'));
      if (leaveAfterSave) goBack();
    } catch (e) {
      console.error('Saving the plan', e);
      showSnackbar(t('plan.saveFailed'));
    } finally {
      leaveAfterSave = false;
      saving = false;
    }
  }

  /** @param {'slate'|'pdf'|'image'|'ssrf'|'summary'|'qr'} kind */
  async function share(kind) {
    sharing = false;
    if (!result) return;
    if (kind === 'qr') {
      qrSharing = true;
      return;
    }
    if (kind === 'slate') {
      slateRequest = planRequest(); // the plan as it is now, for the time the slate is open
      slating = true;
      return;
    }
    const title = planner.title || (planner.source ? planner.source.site || t('dive.siteNotSet') : t('plan.noStartDive'));
    try {
      if (kind === 'pdf') await sharePlanPdf(result, planRequest(), prefs, title);
      else if (kind === 'image') await sharePlanTableImage(result, planRequest(), prefs, title);
      else if (kind === 'ssrf') await sharePlanFile(planner.planId, title, result);
      else await sharePlanSummary(result, planRequest(), prefs, title);
    } catch (e) {
      console.error('Sharing the plan', e);
      showSnackbar(t('plan.shareFailed'));
    }
  }
  // --- iPhone and iPad (Christian's answer of 2 December 2026 to task 2026-12-01-474): every section in iOS grouped rows, as
  // the iPad's planner in the Outils pane (components/DesktopPlanner.svelte, planner-reading.css). Android keeps its fields.

  /** The sheet of the decompression model and its factors (components/PlannerDecoSheet.svelte). */
  let decoSheet = $state(false);
  let sacBottomField = $state('');
  let sacDecoField = $state('');
  let altitudeField = $state('');
  // Filled when a plan is loaded, never while typing (as fillFields above).
  $effect(() => {
    planner.loaded;
    ready;
    untrack(() => {
      sacBottomField = sacText(planner.bottomSacMlMin, cuft, locale);
      sacDecoField = sacText(planner.decoSacMlMin, cuft, locale);
      altitudeField = show(altitude);
    });
  });
  /** @param {string} text @param {(ml: number) => void} set @param {string} key */
  function sacTyped(text, set, key) {
    const ml = parseSac(text, cuft);
    invalid[key] = ml === null || ml <= 0;
    if (ml === null || ml <= 0) return;
    set(ml);
  }
  function altitudeTyped() {
    const v = parse(altitudeField);
    invalid.altitude = !(v >= 0 && v <= (feet ? 15000 : 4500));
    if (!invalid.altitude) setAltitude(Math.round(v));
  }
  /** A gas's role, under its name: bottom gas, the depth it is switched to, or taken from the dive. @param {number} i */
  function gasRole(i) {
    const gas = planner.gases[i];
    if (!gas) return '';
    if (planner.source && gas.sourceCylinder !== undefined) return t('plan.roleFromDive');
    if (i === 0) return t('plan.roleBottom');
    const switchMm = result?.cylinders[i]?.switchDepthMm;
    return switchMm ? t('plan.roleSwitch', { depth: depthText(switchMm) }) : t('plan.roleDeco');
  }
  /** The « Paliers de déco » tile in two parts: the number, then the total time in small (« 3 (8 min) »). */
  const decoTile = $derived.by(() => {
    const stops = result?.stops ?? [];
    if (!stops.length) return { n: '0', time: '' };
    return { n: formatNumber(stops.length, 0), time: `(${minutes(stops.reduce((sum, s) => sum + s.durationSeconds, 0))})` };
  });

</script>

{#snippet heading(/** @type {any} */ icon, /** @type {string} */ text)}
  <h3 class="bc-planner-reading--title"><Icon name={icon} size={14} weight={2} />{text}</h3>
{/snippet}

<Page data-bc-scroll class="bc-planner" onPageReinit={refresh}>
  <Navbar title={t('plan.title')}>
    {#snippet left()}
      <Link iconOnly={!theme.ios} onClick={() => guard?.attempt()}>
        <i class="icon icon-back"></i>
        {#if theme.ios}<span>{t('plan.back')}</span>{:else}<span class="bc-sr-only">{t('plan.back')}</span>{/if}
      </Link>
    {/snippet}
    {#snippet right()}
      <Link class={canSave ? '' : 'disabled'} onClick={save}>{t('plan.save')}</Link>
      <Link iconOnly popoverOpen="#{menuId}">
        <Icon name="more" weight={4} /><span class="bc-sr-only">{t('detail.moreOptions')}</span>
      </Link>
    {/snippet}
  </Navbar>
  <LeaveGuard bind:this={guard} noun="plan" {dirty} save={saveThenLeave} leave={goBack} canSave={() => canSave} />

  <Popover id={menuId} class="bc-menu" backdrop={false}>
    <List noChevron>
      {#if canUndoSimplify}
        <MenuItem
          icon="undo"
          text={t('plan.undoSimplify')}
          onclick={() => {
            f7.popover.close(`#${menuId}`);
            undoSimplify();
          }}
        />
      {/if}
      <!-- Opened by this page's router: the menu is moved to the app's root when it
           opens, where a plain link would open the settings in the main view
           (the Carnet), hidden behind the Tools section. -->
      <MenuItem icon="tune" text={t('plannerSettings.open')} onclick={() => f7router.navigate('/settings/planner')} />
      <MenuItem
        icon="share"
        text={t('plan.share')}
        onclick={() => {
          f7.popover.close(`#${menuId}`);
          sharing = true;
        }}
      />
    </List>
  </Popover>

  {#if ios}
  <!-- iPhone and iPad (Christian's answer of 2 December 2026): the sections of the Android tablet's planner in iOS grouped rows,
       drawn as the iPad's planner of the Outils pane (planner-reading.css). -->
  <div class="bc-planner-reading bc-planner-reading--page">
    <div class="bc-planner-reading--column">
      {@render heading('place', t('plan.startSection'))}
      <div class="bc-planner-reading--group" role="list">
        <div class="bc-planner-reading--row bc-planner-reading--start" role="listitem">
          {#if planner.source}
            <ProfileThumbnail profile={planner.source.profile} maxDepthMm={planner.source.maxDepthMm} {prefs} />
            <span class="bc-planner-reading--texts">
              <span class="bc-planner-reading--label">{planner.source.site || t('dive.siteNotSet')}</span>
              <span class="bc-planner-reading--sub"
                >{[
                  planner.source.number ? t('detail.number', { number: String(planner.source.number) }) : '',
                  formatDateTime(planner.source.date),
                  planner.source.durationSeconds ? formatDuration(planner.source.durationSeconds) : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}</span
              >
            </span>
          {:else}
            <span class="bc-planner-reading--label bc-planner-reading--grow">{planner.planId && planner.title ? planner.title : t('plan.newDive')}</span>
          {/if}
          <button type="button" class="bc-planner-reading--link" onclick={openChooser}>{t('plan.change')}</button>
        </div>
      </div>

      {@render heading('plan', t(planner.source && !planner.simplified ? 'plan.profileOfDive' : 'plan.profilePlanned'))}
      <div class="bc-planner-reading--chart">
        {#if shape}
          <div class="bc-planner-reading--profile-box">
            <div class="bc-planner-axis--plot">
              <svg class="bc-planner-reading--profile" viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label={profileLabel}>
                <defs>
                  <linearGradient id="plan-water-reading-{uid}" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" style="stop-color: var(--bc-water-top)" />
                    <stop offset="1" style="stop-color: {shape.bottom}" />
                  </linearGradient>
                </defs>
                <path d={shape.water} fill="url(#plan-water-reading-{uid})" />
                <path d={shape.line} class="bc-planner-reading--line" vector-effect="non-scaling-stroke" />
                {#if shape.ceilingArea}
                  <path d={shape.ceilingArea} class="bc-planner-reading--ceiling-area" />
                  <path d={shape.ceilingLine} class="bc-planner-reading--ceiling-line" vector-effect="non-scaling-stroke" />
                {/if}
              </svg>
              {#each shape.labels as label, i (i)}
                <span class="bc-planner-reading--level-label" class:bc-planner-reading--above={label.top > 70} style="left: {label.left}%; top: {label.top}%" aria-hidden="true">{label.text}</span>
              {/each}
            </div>
            <PlannerTimeAxis axis={shape.axis} />
          </div>
          {#if shape.ceilingArea}
            <p class="bc-planner-reading--legend"><span class="bc-planner-reading--swatch" aria-hidden="true"></span>{t('plan.ceilingLegend')}</p>
          {/if}
        {:else if !failed}
          <div class="bc-planner-reading--loading" aria-busy="true" aria-label={t('plan.computing')}></div>
        {/if}
      </div>
      {#if planner.source && !planner.simplified}
        <p class="bc-planner-reading--note">{t('plan.fromDiveHelper')}</p>
        {#if canSimplify()}
          <div class="bc-planner-reading--group bc-planner-reading--spaced" role="list">
            <div role="listitem"><button type="button" class="bc-planner-reading--row bc-planner-reading--action" onclick={simplify}>{t('plan.simplifyProfile')}</button></div>
          </div>
        {/if}
      {:else if planner.simplified}
        <p class="bc-planner-reading--note">{t('plan.simplifiedHelper')}</p>
      {/if}

      {#if !planner.source}
        {@render heading('calendar', t('plan.dateTime'))}
        <div class="bc-planner-reading--group bc-planner-reading--when" role="list">
          <div class="bc-planner-reading--row" role="listitem">
            <span class="bc-planner-reading--label bc-planner-reading--grow">{t('edit.date')}</span>
            <button type="button" class="bc-planner-reading--capsule bc-value" aria-label="{t('edit.date')} : {dateText}" onclick={() => (dialog = 'date')}>{dateText}</button>
          </div>
          <div class="bc-planner-reading--row" role="listitem">
            <span class="bc-planner-reading--label bc-planner-reading--grow">{t('edit.time')}</span>
            <button type="button" class="bc-planner-reading--capsule bc-value" aria-label="{t('edit.time')} : {timeText}" onclick={() => (dialog = 'time')}>{timeText}</button>
          </div>
        </div>
        {#if intervalHelper}<p class="bc-planner-reading--note bc-planner-reading--interval">{intervalHelper}</p>{/if}
      {/if}

      {#if !planner.source || planner.simplified}
        {@render heading('simplifyProfile', t('plan.levels'))}
        <div class="bc-planner-reading--group bc-planner-reading--levels" role="list">
          {#each levelFields as level, i (level.key)}
            <div class="bc-planner-reading--row" role="listitem">
              <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.level')}</span>
              <span class="bc-planner-reading--entry">
                <input
                  class="bc-planner-reading--input bc-value"
                  class:bc-planner-reading--invalid={invalid[`depth-${level.key}`]}
                  style:width="{Math.max(2, level.depth.length) + 0.5}ch"
                  inputmode="decimal"
                  autocomplete="off"
                  aria-label={`${t('plan.level')} ${i + 1}, ${t('plan.depth')} (${depthUnit(prefs)})`}
                  aria-invalid={invalid[`depth-${level.key}`]}
                  bind:value={level.depth}
                  oninput={() => levelDepth(i)}
                /><span class="bc-planner-reading--unit">{depthUnit(prefs)}</span>
              </span>
              <span class="bc-planner-reading--dot" aria-hidden="true">·</span>
              <span class="bc-planner-reading--entry">
                <input
                  class="bc-planner-reading--input bc-value"
                  class:bc-planner-reading--invalid={invalid[`time-${level.key}`]}
                  style:width="{Math.max(2, level.time.length) + 0.5}ch"
                  inputmode="numeric"
                  autocomplete="off"
                  aria-label={`${t('plan.level')} ${i + 1}, ${t('plan.duration')} (${t('units.minutes')})`}
                  aria-invalid={invalid[`time-${level.key}`]}
                  bind:value={level.time}
                  oninput={() => levelTime(i)}
                /><span class="bc-planner-reading--unit">{t('units.minutes')}</span>
              </span>
              {#if i > 0}
                <button type="button" class="bc-planner-reading--remove" aria-label={t('plan.removeLevel')} onclick={() => removeLevel(i)}><span aria-hidden="true">−</span></button>
              {/if}
            </div>
          {/each}
          {#if levelFields.length < 20}
            <div role="listitem"><button type="button" class="bc-planner-reading--row bc-planner-reading--action" onclick={addLevel}>{t('plan.addLevel')}</button></div>
          {/if}
        </div>
        <p class="bc-planner-reading--note">{t('plan.levelsHelper')}</p>
      {/if}

      {@render heading('blender', t('plan.gas'))}
      <div class="bc-planner-reading--group bc-planner-reading--gases" role="list">
        {#each gasFields as gas, i (gas.key)}
          <div class="bc-planner-reading--row bc-planner-reading--gas" role="listitem">
            <span class="bc-planner-reading--texts">
              <span class="bc-planner-reading--label">{gasName(planner.gases[i]?.o2Permille ?? 0, planner.gases[i]?.hePermille ?? 0)}</span>
              <span class="bc-planner-reading--sub">{gasRole(i)}</span>
            </span>
            <span class="bc-planner-reading--entry">
              <span class="bc-planner-reading--unit">O₂</span><input
                class="bc-planner-reading--input bc-planner-reading--quiet bc-value"
                class:bc-planner-reading--invalid={invalid[`gas-${gas.key}`]}
                style:width="{Math.max(2, gas.o2.length) + 0.5}ch"
                inputmode="decimal"
                autocomplete="off"
                aria-label={t('plan.gasOxygenLong', { n: String(i + 1), value: `${gas.o2} %` })}
                aria-invalid={invalid[`gas-${gas.key}`]}
                bind:value={gas.o2}
                oninput={() => gasChanged(i)}
              /><span class="bc-planner-reading--unit">%</span>
            </span>
            <span class="bc-planner-reading--dot" aria-hidden="true">·</span>
            <span class="bc-planner-reading--entry">
              <span class="bc-planner-reading--unit">He</span><input
                class="bc-planner-reading--input bc-planner-reading--quiet bc-value"
                class:bc-planner-reading--invalid={invalid[`gas-${gas.key}`]}
                style:width="{Math.max(2, gas.he.length) + 0.5}ch"
                inputmode="decimal"
                autocomplete="off"
                aria-label={t('plan.gasHeliumLong', { n: String(i + 1), value: `${gas.he} %` })}
                aria-invalid={invalid[`gas-${gas.key}`]}
                bind:value={gas.he}
                oninput={() => gasChanged(i)}
              /><span class="bc-planner-reading--unit">%</span>
            </span>
            {#if i > 0}
              <button type="button" class="bc-planner-reading--remove" aria-label={t('plan.removeGas')} onclick={() => removeGas(i)}><span aria-hidden="true">−</span></button>
            {/if}
          </div>
        {/each}
        <div role="listitem"><button type="button" class="bc-planner-reading--row bc-planner-reading--action" onclick={addGas}>{t('plan.addGas')}</button></div>
      </div>
      {#if gasFields.some((g) => invalid[`gas-${g.key}`])}<p class="bc-planner-reading--note bc-planner-reading--error">{t('tools.gasInvalid')}</p>{/if}

      {@render heading('tune', t('plan.sac'))}
      <div class="bc-planner-reading--group" role="list">
        <label class="bc-planner-reading--row" role="listitem">
          <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.sacBottom')}</span>
          <span class="bc-planner-reading--entry">
            <input
              class="bc-planner-reading--input bc-planner-reading--quiet bc-value"
              class:bc-planner-reading--invalid={invalid.sacBottom}
              style:width="{Math.max(2, sacBottomField.length) + 0.5}ch"
              inputmode="decimal"
              autocomplete="off"
              aria-invalid={invalid.sacBottom}
              bind:value={sacBottomField}
              oninput={() => sacTyped(sacBottomField, setBottomSac, 'sacBottom')}
            /><span class="bc-planner-reading--unit">{sacUnit}</span>
          </span>
        </label>
        <label class="bc-planner-reading--row" role="listitem">
          <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.sacDeco')}</span>
          <span class="bc-planner-reading--entry">
            <input
              class="bc-planner-reading--input bc-planner-reading--quiet bc-value"
              class:bc-planner-reading--invalid={invalid.sacDeco}
              style:width="{Math.max(2, sacDecoField.length) + 0.5}ch"
              inputmode="decimal"
              autocomplete="off"
              aria-invalid={invalid.sacDeco}
              bind:value={sacDecoField}
              oninput={() => sacTyped(sacDecoField, setDecoSac, 'sacDeco')}
            /><span class="bc-planner-reading--unit">{sacUnit}</span>
          </span>
        </label>
      </div>
      <p class="bc-planner-reading--note">{t(planner.source ? 'plan.sacFromDive' : 'plan.sacFromSettings')}</p>

      {@render heading('waves', t('plan.conditions'))}
      <div class="bc-planner-reading--group" role="list">
        <div class="bc-planner-reading--row" role="listitem">
          <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.waterType')}</span>
          <span class="bc-planner-reading--value">{waterTypeName(water)}</span>
          <span class="bc-planner-reading--chevron" aria-hidden="true"><Icon name="chevron" size={18} /></span>
          <select class="bc-planner-reading--picker" aria-label={t('plan.waterType')} bind:value={water}>
            {#each waterOptions as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
          </select>
        </div>
        <label class="bc-planner-reading--row" role="listitem">
          <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.altitude')}</span>
          <span class="bc-planner-reading--entry">
            <input
              class="bc-planner-reading--input bc-planner-reading--quiet bc-value"
              class:bc-planner-reading--invalid={invalid.altitude}
              style:width="{Math.max(2, altitudeField.length) + 0.5}ch"
              inputmode="numeric"
              autocomplete="off"
              aria-invalid={invalid.altitude}
              bind:value={altitudeField}
              oninput={altitudeTyped}
            /><span class="bc-planner-reading--unit">{depthUnit(prefs)}</span>
          </span>
        </label>
      </div>
      <p class="bc-planner-reading--note">{t(planner.source ? 'plan.conditionsFromDive' : 'plan.conditionsDefault')}</p>

      {@render heading('desaturation', t('plan.deco'))}
      <div class="bc-planner-reading--group" role="list">
        <div role="listitem">
          <button type="button" class="bc-planner-reading--row bc-planner-reading--deco" aria-haspopup="dialog" onclick={() => (decoSheet = true)}>
            <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.decoModel')}</span>
            <span class="bc-planner-reading--value">{decoSummary(planner.deco)}</span>
            <span class="bc-planner-reading--chevron" aria-hidden="true"><Icon name="chevron" size={18} /></span>
          </button>
        </div>
      </div>

      {#if failed}
        <p class="bc-planner-reading--note bc-planner-reading--error">{t('plan.failed')}</p>
      {:else if result}
        {@render heading('clock', t('plan.resultTitle'))}
        <section class="bc-planner-reading--group bc-planner-reading--result" aria-label={t('plan.resultName', { time: minutes(result.runtimeSeconds) })}>
          {#if errorText}<p class="bc-planner-reading--alarm" role="alert">{errorText}</p>{/if}
          {#if modRow}<p class="bc-planner-reading--alarm" role="alert">{modRow.label} : {modRow.hint}</p>{/if}
          <div class="bc-planner-reading--tiles">
            <div class="bc-planner-reading--tile">
              <span class="bc-planner-reading--tile-label">{t('plan.totalTime')}</span>
              <span class="bc-planner-reading--tile-value bc-value">{formatNumber(Math.round(result.runtimeSeconds / 60), 0)}<small>&nbsp;{t('units.minutes')}</small></span>
            </div>
            <div class="bc-planner-reading--tile">
              <span class="bc-planner-reading--tile-label">{t('plan.decoStops')}</span>
              <span class="bc-planner-reading--tile-value bc-value">{decoTile.n}{#if decoTile.time}<small>&nbsp;{decoTile.time}</small>{/if}</span>
            </div>
          </div>
          {#if rows.length}
            <div class="bc-planner-reading--table-box">
              <table class="bc-planner-reading--table bc-value">
                <thead>
                  <tr>
                    <th scope="col">{t('plan.rowType')}</th>
                    <th scope="col">{t('plan.stop')}</th>
                    <th scope="col" class="bc-planner-reading--num">{t('plan.start')}</th>
                    <th scope="col" class="bc-planner-reading--num">{t('plan.duration')}</th>
                    <th scope="col" class="bc-planner-reading--num">{t('plan.end')}</th>
                    <th scope="col" class="bc-planner-reading--gas-cell">{t('plan.gasColumn')}</th>
                  </tr>
                </thead>
                <tbody>
                  {#each rows as row, i (i)}
                    <tr>
                      <td><span role="img" aria-label={row.kindLabel}>{row.glyph}</span></td>
                      <td>{row.depth}</td>
                      <td class="bc-planner-reading--num">{row.start}</td>
                      <td class="bc-planner-reading--num">{row.duration}&nbsp;{t('units.minutes')}</td>
                      <td class="bc-planner-reading--num">{row.end}</td>
                      <td class="bc-planner-reading--gas-cell">{#if row.gasChange || i === 0}<span class="bc-planner-reading--gas-chip">{row.gas}</span>{:else}{row.gas}{/if}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {:else}
            <p class="bc-planner-reading--no-stop"><Icon name="check" size={20} />{t('plan.noStopShort')}</p>
          {/if}
        </section>
        {#if rows.length}<p class="bc-planner-reading--note">{t('plan.rowsNote')}</p>{/if}

        {@render heading('blender', t('plan.volumes'))}
        <div class="bc-planner-reading--group" role="list">
          {#each volumeRows as row (row.key)}
            <div class="bc-planner-reading--row bc-planner-reading--volume" role="listitem" aria-label={row.name}>
              <span class="bc-planner-reading--volume-head" aria-hidden="true"><span>{row.label}</span><b class="bc-value">{row.value}</b></span>
              {#if row.usedPercent !== null}
                <span class="bc-planner-reading--meter" aria-hidden="true"><span class="bc-planner-reading--fill" style:width="{row.usedPercent}%"></span></span>
              {/if}
              <span class="bc-planner-reading--sub" aria-hidden="true"
                >{t('plan.legendUsed')} <span class="bc-value">{row.used}</span>{#if row.hasReserve}{' · '}{row.reserveLegend} <span class="bc-value">{row.reserve}</span>{/if}</span
              >
            </div>
          {/each}
        </div>

        {@render heading('info', t('plan.oxygen'))}
        <div class="bc-planner-reading--group" role="list" aria-label={t('plan.oxygenName', { cns: result.cns, otu: result.otu })}>
          <div class="bc-planner-reading--row" role="listitem">
            <span class="bc-planner-reading--label bc-planner-reading--grow">{t('desktopTools.cns')}</span>
            <b class="bc-planner-reading--value bc-planner-reading--strong bc-value">{formatNumber(result.cns, 0)} %</b>
          </div>
          <div class="bc-planner-reading--row" role="listitem">
            <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.otuLabel')}</span>
            <span class="bc-planner-reading--value bc-value">{formatNumber(result.otu, 0)}</span>
          </div>
        </div>
        <p class="bc-planner-reading--note bc-planner-reading--disclaimer">{t(planner.source ? 'plan.noteFromDive' : 'plan.note')}</p>
      {:else}
        <div class="bc-planner-reading--loading" aria-busy="true" aria-label={t('plan.computing')}></div>
      {/if}
    </div>
  </div>
  {:else}
  <!-- Tablet (wide pane): the data on the left, the profile and the result on the right. -->
  <div class="bc-planner">
    <div class="bc-planner--start">
      <!-- The plan's start (Christian's request of 2 December 2026): no box around it, only « Changer » opens the choice, and a
           saved plan that does not start from a dive of the logbook shows its own name instead of « Nouvelle plongée ». -->
      <div class="bc-planner--source">
        {#if planner.source}
          <ProfileThumbnail profile={planner.source.profile} maxDepthMm={planner.source.maxDepthMm} {prefs} />
          <span class="bc-planner--text">
            <span class="bc-planner--title">{planner.source.site || t('dive.siteNotSet')}</span>
            <span class="bc-planner--sub"
              >{[
                planner.source.number ? t('detail.number', { number: String(planner.source.number) }) : '',
                formatDateTime(planner.source.date),
                planner.source.durationSeconds ? formatDuration(planner.source.durationSeconds) : '',
              ]
                .filter(Boolean)
                .join(' · ')}</span
            >
          </span>
        {:else}
          <span class="bc-planner--empty-thumbnail" aria-hidden="true"
            ><svg width="44" height="24" viewBox="0 0 44 24"><path d="M2 3 L8 18 L30 18 L36 9 L42 3" /></svg></span
          >
          <span class="bc-planner--text">
            <span class="bc-planner--title">{planner.planId && planner.title ? planner.title : t('plan.newDive')}</span>
          </span>
        {/if}
        <button type="button" class="bc-planner--change" onclick={openChooser}>{t('plan.change')}</button>
      </div>
    </div>

    <div class="bc-planner--chart" class:bc-planner--chart-tall={androidPanes} use:scrollHeight>
      <h2 class="bc-planner--section-title">{t(planner.source && !planner.simplified ? 'plan.profileOfDive' : 'plan.profilePlanned')}</h2>
      {#if shape}
        <div class="bc-planner--profile-box">
          <div class="bc-planner-axis--plot">
            <svg class="bc-planner--profile" viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label={profileLabel}>
              <defs>
                <linearGradient id="plan-water-{uid}" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style="stop-color: var(--bc-water-top)" />
                  <stop offset="1" style="stop-color: {shape.bottom}" />
                </linearGradient>
              </defs>
              <path d={shape.water} fill="url(#plan-water-{uid})" />
              <path d={shape.line} class="bc-planner--line" vector-effect="non-scaling-stroke" />
              {#if shape.ceilingArea}
                <path d={shape.ceilingArea} class="bc-planner--ceiling-area" />
                <path d={shape.ceilingLine} class="bc-planner--ceiling-line" vector-effect="non-scaling-stroke" />
              {/if}
            </svg>
            {#each shape.labels as label, i (i)}
              <span class="bc-planner--level-label" class:bc-planner--above={label.top > 70} style="left: {label.left}%; top: {label.top}%" aria-hidden="true">{label.text}</span>
            {/each}
          </div>
          <PlannerTimeAxis axis={shape.axis} />
        </div>
        {#if shape.ceilingArea}
          <p class="bc-planner--legend"><span class="bc-planner--swatch" aria-hidden="true"></span>{t('plan.ceilingLegend')}</p>
        {/if}
      {:else if !failed}
        <div class="skeleton-block bc-planner--loading" aria-busy="true" aria-label={t('plan.computing')}></div>
      {/if}
      {#if planner.source && !planner.simplified}
        <!-- Task 2026-11-14-146: the profile is changed from here; « Simplifier le profil » (task 2026-12-26-680, android-planificateur)
             turns it into a few levels, its icon a profile of straight segments with dots at the vertices. -->
        <div class="bc-planner--edit-row">
          <p class="bc-planner--helper">{t('plan.fromDiveHelper')}</p>
          {#if canSimplify()}
            <button type="button" class="bc-planner--edit-profile" onclick={simplify}><svg class="bc-planner--simplify-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h3l4 11h5l3-5h5"></path><circle cx="9" cy="17" r="1.6"></circle><circle cx="14" cy="17" r="1.6"></circle><circle cx="17" cy="12" r="1.6"></circle></svg>{t('plan.simplifyProfile')}</button>
          {/if}
        </div>
      {:else if planner.simplified}
        <p class="bc-planner--helper">{t('plan.simplifiedHelper')}</p>
      {/if}
    </div>

    <div class="bc-planner--data">
      {#if !planner.source}
        <h2 class="bc-planner--section-title">{t('plan.date')}</h2>
        <div class="bc-planner--fields">
          <div class="bc-planner--pair">
            <div class="bc-planner--grow bc-planner--grow-date"><ButtonField label={t('edit.date')} value={dateText} icon="calendar" onclick={() => (dialog = 'date')} /></div>
            <div class="bc-planner--grow"><ButtonField label={t('edit.time')} value={timeText} icon="clock" onclick={() => (dialog = 'time')} /></div>
          </div>
          {#if intervalHelper}<p class="bc-planner--helper bc-planner--inner">{intervalHelper}</p>{/if}
        </div>
      {/if}

      {#if !planner.source || planner.simplified}
        <h2 class="bc-planner--section-title">{t('plan.levels')}</h2>
        <div class="bc-planner--fields">
          {#each levelFields as level, i (level.key)}
            <div class="bc-planner--pair bc-planner--with-remove">
              <TextField label={t('plan.depth')} bind:value={level.depth} inputmode="decimal" invalid={invalid[`depth-${level.key}`]} oninput={() => levelDepth(i)}>
                {#snippet trailing()}<span class="bc-planner--unit">{depthUnit(prefs)}</span>{/snippet}
              </TextField>
              <TextField label={t('plan.duration')} bind:value={level.time} inputmode="numeric" invalid={invalid[`time-${level.key}`]} oninput={() => levelTime(i)}>
                {#snippet trailing()}<span class="bc-planner--unit">{t('units.minutes')}</span>{/snippet}
              </TextField>
              {#if i > 0}
                <button type="button" class="bc-planner--remove" aria-label={t('plan.removeLevel')} onclick={() => removeLevel(i)}><Icon name="close" /></button>
              {:else}
                <span class="bc-planner--remove" aria-hidden="true"></span>
              {/if}
            </div>
          {/each}
          {#if levelFields.length < 20}
            <button type="button" class="bc-planner--add" onclick={addLevel}><Icon name="plus" size={18} />{t('plan.addLevel')}</button>
          {/if}
          <p class="bc-planner--helper bc-planner--inner">{t('plan.levelsHelper')}</p>
        </div>
      {/if}

      <h2 class="bc-planner--section-title">{t('plan.gas')}</h2>
      <div class="bc-planner--fields">
        {#each gasFields as gas, i (gas.key)}
          <div class="bc-planner--gas">
            <div class="bc-planner--pair bc-planner--with-remove">
              <ChoiceField
                label={t('plan.oxygenPercent')}
                bind:value={gas.o2}
                presets={O2_CHOICES}
                unit="%"
                backLabel={t('plan.backToList')}
                ariaLabel={t('plan.gasOxygenLong', { n: String(i + 1), value: `${formatNumber(parse(gas.o2))} %` })}
                invalid={invalid[`gas-${gas.key}`]}
                oninput={() => gasChanged(i)}
                onrevert={() => gasReverted(i)}
              />
              <ChoiceField
                label={t('plan.heliumPercent')}
                bind:value={gas.he}
                presets={HE_CHOICES}
                unit="%"
                backLabel={t('plan.backToList')}
                ariaLabel={t('plan.gasHeliumLong', { n: String(i + 1), value: `${formatNumber(parse(gas.he))} %` })}
                invalid={invalid[`gas-${gas.key}`]}
                oninput={() => gasChanged(i)}
                onrevert={() => gasReverted(i)}
              />
              {#if i > 0}
                <button type="button" class="bc-planner--remove" aria-label={t('plan.removeGas')} onclick={() => removeGas(i)}><Icon name="close" /></button>
              {:else}
                <span class="bc-planner--remove" aria-hidden="true"></span>
              {/if}
            </div>
            <p class="bc-planner--helper bc-planner--inner">{gasHelper(i)}</p>
          </div>
        {/each}
        <button type="button" class="bc-planner--add" onclick={addGas}><Icon name="plus" size={18} />{t('plan.addGas')}</button>
        <p class="bc-planner--subhead">{t('plan.sac')}</p>
        <div class="bc-planner--pair">
          <SacField label={t('plan.sacBottom')} value={planner.bottomSacMlMin} {cuft} unit={sacUnit} ariaLabel={t('plan.sacBottomLong', { value: sacSpoken(planner.bottomSacMlMin) })} helper={t('plan.sacHelper')} openLabel={t('plan.sacOpen')} onchange={setBottomSac} />
          <SacField label={t('plan.sacDeco')} value={planner.decoSacMlMin} {cuft} unit={sacUnit} ariaLabel={t('plan.sacDecoLong', { value: sacSpoken(planner.decoSacMlMin) })} helper={t('plan.sacHelper')} openLabel={t('plan.sacOpen')} onchange={setDecoSac} />
        </div>
        <p class="bc-planner--helper bc-planner--inner">{t(planner.source ? 'plan.sacFromDive' : 'plan.sacFromSettings')}</p>
      </div>

      <h2 class="bc-planner--section-title">{t('plan.conditions')}</h2>
      <div class="bc-planner--fields">
        <div class="bc-planner--pair">
          <SelectField label={t('plan.waterType')} bind:value={water} options={waterOptions} />
          <AltitudeField label={t('plan.altitude')} value={altitude} {feet} unit={depthUnit(prefs)} ariaLabel={t('plan.altitudeLong', { value: `${formatNumber(altitude)}\u00A0${depthUnit(prefs)}` })} openLabel={t('plan.sacOpen')} onchange={setAltitude} />
        </div>
        <p class="bc-planner--helper bc-planner--inner">{t(planner.source ? 'plan.conditionsFromDive' : 'plan.conditionsDefault')}</p>
      </div>

      <button type="button" class="bc-planner--accordion" aria-expanded={decoOpen} onclick={() => (decoOpen = !decoOpen)}>
        <span class="bc-planner--text">
          <span class="bc-planner--title">{t('plan.deco')}</span>
          <span class="bc-planner--sub">{decoSummary(planner.deco)}</span>
        </span>
        <span class="bc-planner--arrow" class:bc-planner--open={decoOpen}><Icon name="expand" /></span>
      </button>
      {#if decoOpen}
        <div class="bc-planner--fields">
          <SelectField label={t('plan.decoModel')} bind:value={modelChoice} options={modelOptions} />
          {#if planner.deco.decoModel === 'vpmb'}
            <SelectField label={t('settings.deco.vpmbConservatism')} bind:value={conservatismChoice} options={conservatismOptions} />
          {:else}
            <div class="bc-planner--pair">
              <TextField label={t('settings.deco.gfLow')} bind:value={gfLowField} inputmode="numeric" invalid={invalid.gfLow}
                oninput={() => typed('gfLow', gfLowField, 10, 150, (v) => (planner.deco.gfLow = Math.round(v)))} />
              <TextField label={t('settings.deco.gfHigh')} bind:value={gfHighField} inputmode="numeric" invalid={invalid.gfHigh}
                oninput={() => typed('gfHigh', gfHighField, 40, 150, (v) => (planner.deco.gfHigh = Math.round(v)))} />
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <div class="bc-planner--outcome">
      {#if failed}
        <p class="bc-planner--note">{t('plan.failed')}</p>
      {:else if result}
        <!-- The result in one card (task 2026-11-13-95): key figures, stops or status, volumes, oxygen. -->
        <h2 class="bc-planner--result-title">{t('plan.resultTitle')}</h2>
        <section class="bc-planner--card" aria-label={t('plan.resultName', { time: minutes(result.runtimeSeconds) })}>
          {#if errorText}<p class="bc-planner--error" role="alert">{errorText}</p>{/if}
          <div class="bc-planner--tiles">
            <div class="bc-planner--tile">
              <span class="bc-planner--tile-label">{t('plan.totalTime')}</span>
              <span class="bc-planner--tile-value bc-value">{formatNumber(Math.round(result.runtimeSeconds / 60), 0)}<small>{t('units.minutes')}</small></span>
            </div>
            <div class="bc-planner--tile">
              <span class="bc-planner--tile-label">{t('plan.decoStops')}</span>
              <span class="bc-planner--tile-value bc-value">{decoFigure}</span>
            </div>
          </div>
          {#if rows.length}
            <table class="bc-planner--rows bc-value">
              <thead>
                <tr>
                  <th scope="col"><span class="bc-planner--visually-hidden">{t('plan.rowType')}</span></th>
                  <th scope="col">{t('plan.stop')}</th>
                  <th scope="col" class="bc-planner--num">{t('plan.start')}</th>
                  <th scope="col" class="bc-planner--num">{t('plan.duration')}</th>
                  <th scope="col" class="bc-planner--num">{t('plan.end')}</th>
                  <th scope="col">{t('plan.gasColumn')}</th>
                </tr>
              </thead>
              <tbody>
                {#each rows as row, i (i)}
                  <tr class="bc-planner--row" class:bc-planner--row-transit={row.kind === 'descent' || row.kind === 'ascent'} class:bc-planner--row-surface={row.surface}>
                    <td class="bc-planner--row-icon"><span role="img" aria-label={row.kindLabel}>{row.glyph}</span></td>
                    <td class="bc-planner--depth">
                      {row.depth}
                      {#if row.speed}<span class="bc-planner--row-speed">{row.speed}</span>{/if}
                    </td>
                    <td class="bc-planner--num">{row.start}</td>
                    <td class="bc-planner--num">{row.duration}</td>
                    <td class="bc-planner--num bc-planner--row-end">{row.end}</td>
                    <!-- The starting gas is highlighted like a gas change (task 2026-11-13-96). -->
                    <td>{#if row.gasChange || i === 0}<span class="bc-planner--gas-chip">{row.gas}</span>{:else}{row.gas}{/if}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
            <p class="bc-planner--rows-note">{t('plan.rowsNote')}</p>
          {:else}
            <p class="bc-planner--no-stop"><Icon name="check" size={20} />{t('plan.noStopShort')}</p>
          {/if}

          <h3 class="bc-planner--card-heading">{t('plan.volumes')}</h3>
          {#each volumeRows as row (row.key)}
            <!-- Gas and total, the bar, then the legend of its two parts (task 2026-11-13-93). -->
            <div class="bc-planner--volume" role="group" aria-label={row.name}>
              <div class="bc-planner--volume-head" aria-hidden="true">
                <span class="bc-planner--label">{row.label}</span>
                <span class="bc-planner--volume-total bc-value">{row.value}</span>
              </div>
              {#if row.usedPercent !== null}
                <span class="bc-planner--bar bc-planner--volume-bar" aria-hidden="true">
                  <span class="bc-planner--fill" style:width="{row.usedPercent}%"></span>
                  {#if row.hasReserve}<span class="bc-planner--gap"></span><span class="bc-planner--reserve"></span>{/if}
                </span>
              {/if}
              <div class="bc-planner--volume-legend" aria-hidden="true">
                <span class="bc-planner--legend-item"><span class="bc-planner--legend-swatch bc-planner--legend-used"></span>{t('plan.legendUsed')} <b class="bc-value">{row.used}</b></span>
                {#if row.hasReserve}
                  <span class="bc-planner--legend-item"><span class="bc-planner--legend-swatch bc-planner--legend-reserve"></span>{row.reserveLegend} <b class="bc-value">{row.reserve}</b></span>
                {/if}
              </div>
            </div>
          {/each}
          {#if modRow}
            <div class="bc-planner--result">
              <span class="bc-planner--text"><span class="bc-planner--label">{modRow.label}</span><span class="bc-planner--hint">{modRow.hint}</span></span>
              <span class="bc-planner--value bc-value bc-planner--alarm">{modRow.value}</span>
            </div>
          {/if}
          <!-- Laid out like the gas rows (task 2026-11-13-94). -->
          <div class="bc-planner--volume bc-planner--oxygen" role="group" aria-label={t('plan.oxygenName', { cns: result.cns, otu: result.otu })}>
            <div class="bc-planner--volume-head" aria-hidden="true">
              <span class="bc-planner--label">{t('plan.oxygen')}</span>
              <span class="bc-planner--volume-total bc-value">{t('plan.cnsValue', { cns: result.cns })}</span>
            </div>
            <span class="bc-planner--bar bc-planner--volume-bar" aria-hidden="true">
              <span class="bc-planner--fill" style:width="{Math.min(result.cns, 100)}%"></span>
            </span>
            <div class="bc-planner--volume-legend bc-planner--legend-split" aria-hidden="true">
              <span>{t('plan.otuLabel')} <b class="bc-value">{result.otu}</b></span>
            </div>
          </div>
        </section>
        <p class="bc-planner--note">{t(planner.source ? 'plan.noteFromDive' : 'plan.note')}</p>
      {:else}
        <div class="skeleton-block bc-planner--loading" aria-busy="true" aria-label={t('plan.computing')}></div>
      {/if}
    </div>
  </div>
  {/if}
  <div class="bc-planner--end" aria-hidden="true"></div>

  <Popup class="bc-planner-chooser" opened={choosing} onPopupOpened={chooserOpened} onPopupClosed={chooserClosed}>
    <Page>
      <Navbar title={t('plan.chooseTitle')}>
        {#snippet left()}
          <Link popupClose iconOnly>
            <Icon name="close" /><span class="bc-sr-only">{t('plan.chooseClose')}</span>
          </Link>
        {/snippet}
      </Navbar>
      <!-- Choosing the starting dive goes back to the planner: no chevron. -->
      <List strongIos insetIos dividersIos noChevron>
        <ListItem link="#" title={t('plan.newDive')} onClick={() => choose(null)} />
        <!-- Built only while the choice is open (2 December 2026): with a logbook of 1 358 dives, building its rows (each with
             its profile) when the planner opened took about 420 ms of the 900 ms before a saved plan showed on a phone. The
             first rows come with the tap, the rest once the sheet is open (growChooser). -->
        {#each choosing ? choices.slice(0, chooserRows) : [] as dive (dive.id)}
          <ListItem
            link="#"
            title={dive.site || t('dive.siteNotSet')}
            footer={[dive.number ? t('detail.number', { number: String(dive.number) }) : '', formatDateTime(dive.date), dive.durationSeconds ? formatDuration(dive.durationSeconds) : '']
              .filter(Boolean)
              .join(' · ')}
            onClick={() => choose(dive.id)}
          >
            {#snippet media()}<ProfileThumbnail profile={dive.profile} maxDepthMm={dive.maxDepthMm} {prefs} />{/snippet}
          </ListItem>
        {/each}
      </List>
    </Page>
  </Popup>
</Page>

{#if titling}
  <PlanTitleDialog title={planner.title} oncancel={() => ((titling = false), (leaveAfterSave = false))} onsave={saveWith} />
{/if}

{#if sharing}
  <ShareSheet heading={t('plan.share')} rows={planShareRows(planner.planId > 0, share)} onclose={() => (sharing = false)} />
{/if}

{#if qrSharing && result}
  <QrShare
    id={planner.planId}
    kind="p"
    summary={qrSummary({ site: planner.title || (planner.source ? planner.source.site : ''), date: new Date(result.when * 1000).toISOString().slice(0, 19), maxDepthMm: result.maxDepthMm, durationSeconds: result.runtimeSeconds }, prefs)}
    onclose={() => (qrSharing = false)}
  />
{/if}

{#if decoSheet}
  <PlannerDecoSheet onclose={() => (decoSheet = false)} />
{/if}

{#if slating && result && slateRequest}
  <PlanSlate {result} request={slateRequest} {prefs} title={planner.title || (planner.source ? planner.source.site || t('dive.siteNotSet') : t('plan.noStartDive'))} onclose={() => (slating = false)} />
{/if}

{#if dialog === 'date' && !ios}
  <DatePickerDialog
    year={whenDate.getUTCFullYear()}
    month={whenDate.getUTCMonth()}
    day={whenDate.getUTCDate()}
    minYear={thisYear}
    maxYear={thisYear + Math.max(0, years.length - 1)}
    oncancel={() => (dialog = null)}
    onconfirm={(d) => {
      setWhen(d.year, d.month, d.day, whenDate.getUTCHours(), whenDate.getUTCMinutes());
      dialog = null;
    }}
  />
{:else if dialog === 'time' && !ios}
  <TimePickerDialog
    hour={whenDate.getUTCHours()}
    minute={whenDate.getUTCMinutes()}
    oncancel={() => (dialog = null)}
    onconfirm={(time) => {
      setWhen(whenDate.getUTCFullYear(), whenDate.getUTCMonth(), whenDate.getUTCDate(), time.hour, time.minute);
      dialog = null;
    }}
  />
{:else if dialog === 'date'}
  <WheelDialog
    title={t('edit.date')}
    wheels={dateWheels}
    oncancel={() => (dialog = null)}
    onconfirm={([d, m, y]) => {
      setWhen(years[y], m, d + 1, whenDate.getUTCHours(), whenDate.getUTCMinutes());
      dialog = null;
    }}
  />
{:else if dialog === 'time'}
  <WheelDialog
    title={t('edit.time')}
    wheels={timeWheels}
    oncancel={() => (dialog = null)}
    onconfirm={([h, m]) => {
      setWhen(whenDate.getUTCFullYear(), whenDate.getUTCMonth(), whenDate.getUTCDate(), h, m);
      dialog = null;
    }}
  />
{/if}

<style>
  @layer bc.components {
    /* One column in the order of the spec; a wide pane puts the data on the
       left, the profile and the result on the right. */
    .bc-planner,
    :global(.page.bc-planner > .page-content) {
      container-type: inline-size;
    }

    @container (min-width: 680px) {
      .bc-planner--start,
      .bc-planner--data {
        grid-column: 1;
      }

      .bc-planner--chart,
      .bc-planner--outcome {
        grid-column: 2;
      }

      .bc-planner > .bc-planner--start {
        grid-row: 1;
      }

      .bc-planner > .bc-planner--chart {
        grid-row: 1 / span 2;
      }

      .bc-planner > .bc-planner--data {
        grid-row: 2 / span 2;
      }

      .bc-planner > .bc-planner--outcome {
        grid-row: 3;
      }
    }

    .bc-planner:has(> .bc-planner--start) {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-items: start;
    }

    /* Two columns when the pane is wide, not the screen: in portrait on a
       tablet the planner has only the pane beside the tools list. The page's
       content is the container this asks about. */
    @container (min-width: 680px) {
      .bc-planner:has(> .bc-planner--start) {
        grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
        column-gap: 8px;
      }
    }

    .bc-planner--source {
      width: calc(100% - 32px);
      margin: 0 16px;
      min-height: 72px;
      padding: 8px 16px;
      box-sizing: border-box;
      border-radius: 12px;
      /* #EBEAE5 in light, like the profile below (Christian, 2 December 2026). */
      background: var(--bc-primary-container);
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 16px;

      /* The empty thumbnail: the 56 x 36 slot of a starting dive's profile, with the dashed outline of a profile. */
      .bc-planner--empty-thumbnail {
        flex: none;
        width: 56px;
        height: 36px;
        border-radius: 8px;
        background: var(--bc-background);
        display: flex;
        align-items: center;
        justify-content: center;

        svg {
          fill: none;
          stroke: var(--bc-outline);
          stroke-width: 1.5;
          stroke-linecap: round;
          stroke-linejoin: round;
          stroke-dasharray: 3 3;
        }
      }

      .bc-planner--text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }

      .bc-planner--title {
        font-size: 16px;
        line-height: 24px;
      }

      .bc-planner--sub {
        font-size: 14px;
        line-height: 20px;
        letter-spacing: 0.25px;
        color: var(--bc-text-2);
      }

      /* The only control of the block: a text button in the theme's blue (Christian, 2 December 2026). */
      .bc-planner--change {
        /* Framework7 stretches buttons: this one keeps its own width. */
        width: auto;
        flex: none;
        min-height: 48px;
        padding: 0 4px;
        border: none;
        background: none;
        color: var(--bc-secondary);
        font: inherit;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
      }
    }

    /* Vertical rhythm of the mock-up (android-planificateur-roulettes): a title is
       32 dp high, 24 dp under the block before it and 8 dp over its fields; the
       blocks of a section are 16 dp apart. */
    .bc-planner--section-title {
      margin: 24px 16px 8px;
      height: 32px;
      display: flex;
      align-items: center;
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 0.1px;
      color: var(--bc-text);

      &:first-child {
        margin-top: 16px;
      }

      :global(.ios) & {
        margin: 14px 16px 6px 32px;
        height: auto;
        font-size: 13px;
        font-weight: 400;
        color: var(--bc-text-2);
      }
    }

    .bc-planner--profile-box {
      position: relative;
      margin: 0 16px;
      border-radius: 12px;
      /* #EBEAE5 in light, like the plan's start above (Christian, 2 December 2026). */
      background: var(--bc-primary-container);
      overflow: hidden;
    }

    .bc-planner--profile {
      display: block;
      width: 100%;
      height: 104px;

      /* Android tablets: a share of the scrolling column's visible height (scrollHeight above). */
      .bc-planner--chart-tall & {
        height: max(120px, calc(var(--bc-planner-scroll-h, 300px) * 0.33));
      }

      @media (orientation: portrait) {
        .bc-planner--chart-tall & {
          height: max(120px, calc(var(--bc-planner-scroll-h, 300px) * 0.3));
        }
      }

      .bc-planner--line {
        fill: none;
        stroke: var(--bc-trace);
        stroke-width: var(--bc-profile-line-width);
        stroke-linejoin: round;
      }

      .bc-planner--ceiling-area {
        fill: var(--bc-alarm);
        opacity: 0.25;
      }

      .bc-planner--ceiling-line {
        fill: none;
        stroke: var(--bc-alarm);
        stroke-width: 1;
      }
    }

    .bc-planner--level-label {
      position: absolute;
      transform: translate(-50%, 4px);
      font-size: 11px;
      line-height: 14px;
      white-space: nowrap;
      color: var(--bc-text);

      /* Near the bottom of the chart: over the line, in the water. */
      &.bc-planner--above {
        transform: translate(-50%, calc(-100% - 4px));
      }
    }

    .bc-planner--legend {
      margin: 8px 16px 0;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--bc-text-2);

      .bc-planner--swatch {
        width: 16px;
        height: 10px;
        background: color-mix(in srgb, var(--bc-alarm) 35%, transparent);
        border: 1.5px solid var(--bc-alarm);
        box-sizing: border-box;
      }
    }

    /* "Consommation (SAC)", over its two fields. */
    .bc-planner--subhead {
      margin: 0 16px -8px;
      font-size: 12px;
      line-height: 16px;
      font-weight: 500;
      color: var(--bc-text-2);
    }

    .bc-planner--edit-row {
      margin: 8px 16px 0;
      display: flex;
      align-items: center;
      gap: 12px;

      .bc-planner--helper {
        flex: 1;
        margin: 0;
      }
    }

    /* Tonal button (secondary container), as drawn in android-planificateur. */
    .bc-planner--edit-profile {
      flex: none;
      width: auto;
      height: 40px;
      padding: 0 16px 0 12px;
      border: none;
      border-radius: 20px;
      background: var(--bc-secondary-container);
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 8px;

      :global(.ios) & {
        height: 44px;
        border-radius: 10px;
        font-size: 15px;
      }
    }

    .bc-planner--simplify-icon {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;

      circle {
        fill: currentColor;
      }
    }

    .bc-planner--helper {
      margin: 8px 16px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);

      /* Under a field row: 4 dp below it (the blocks are 16 dp apart), text inset by 16 dp. */
      &.bc-planner--inner {
        margin: -12px 32px 0;
      }

      .bc-planner--add + &.bc-planner--inner {
        margin-top: -16px;
      }
    }

    .bc-planner--fields {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .bc-planner--gas {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    /* Two fields side by side, 12 dp apart; the fields carry no margin of their own here. */
    .bc-planner--pair {
      display: flex;
      gap: 12px;
      margin: 0 16px;
      align-items: flex-start;

      & > :global(*) {
        flex: 1;
        min-width: 0;
      }

      &.bc-planner--pair > :global(*),
      & .bc-planner--grow > :global(*) {
        margin: 0;
      }

      &.bc-planner--with-remove {
        & > .bc-planner--remove {
          flex: none;
          width: 48px;
          height: 56px;
          padding: 0;
          border: none;
          background: none;
          color: var(--bc-text-2);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
      }
    }

    .bc-planner--grow {
      flex: 1;
      min-width: 0;
    }

    /* In Chinese, Japanese and Korean the date is the longer text (« 2026年12月18日 », « 2026년 12월 18일 »): it gets more of
       the row than the time. Other languages keep the two equal halves of the mock-ups. */
    :global(html:is(:lang(zh), :lang(ja), :lang(ko))) .bc-planner--grow.bc-planner--grow-date {
      flex: 3;
    }

    .bc-planner--unit {
      padding-inline-end: 12px;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-planner--add {
      align-self: flex-start;
      width: auto;
      margin: -4px 0 0 12px;
      height: 40px;
      padding: 0 16px 0 12px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }

    .bc-planner--accordion {
      width: 100%;
      margin-top: 16px;
      min-height: 72px;
      padding: 8px 24px 8px 16px;
      box-sizing: border-box;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 16px;
      cursor: pointer;

      .bc-planner--text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }

      .bc-planner--title {
        font-size: 16px;
        line-height: 24px;
      }

      .bc-planner--sub {
        font-size: 14px;
        line-height: 20px;
        color: var(--bc-text-2);
      }

      .bc-planner--arrow {
        display: flex;
        transition: transform 0.2s;

        &.bc-planner--open {
          transform: rotate(180deg);
        }
      }
    }


    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;

      th {
        padding: 8px 8px 4px;
        font-size: 12px;
        font-weight: 500;
        text-align: left;
        color: var(--bc-text-2);

        &:first-child {
          padding-left: 16px;
        }
      }

      td {
        padding: 10px 8px;
        border-top: 1px solid var(--bc-separator);

        &:first-child {
          padding-left: 16px;
        }

        &:last-child {
          padding-right: 16px;
        }
      }

      .bc-planner--num {
        text-align: right;
      }

      .bc-planner--depth {
        font-weight: 500;
      }
    }

    /* The plan table (task 73): a transit row is in the variant colour with its
       speed under the depth; the gas is a sand chip where it starts. */
    .bc-planner--rows {
      .bc-planner--row-icon {
        width: 18px;
        padding-right: 0;
        font-size: 18px;
        line-height: 18px;
        color: var(--bc-text-2);
        text-align: center;
      }

      .bc-planner--row-transit {
        color: var(--bc-text-2);

        .bc-planner--depth {
          font-weight: 400;
        }
      }

      .bc-planner--row-speed {
        display: block;
        font-size: 12px;
        font-weight: 400;
        color: var(--bc-text-2);
      }

      .bc-planner--row-surface .bc-planner--depth,
      .bc-planner--row-surface .bc-planner--row-end {
        font-weight: 600;
      }

      .bc-planner--gas-chip {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 8px;
        background: var(--bc-cylinder-breathed);
        color: var(--bc-text);
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
      }
    }

    .bc-planner--rows-note {
      margin: 0;
      padding: 8px 16px 12px;
      border-top: 1px solid var(--bc-separator);
      font-size: 12px;
      color: var(--bc-text-2);
    }

    .bc-planner--visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    /* The result card (task 2026-11-13-95). */
    .bc-planner--result-title {
      margin: 24px 16px 8px;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
      color: var(--bc-text);
    }

    .bc-planner--card {
      margin: 0 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;

      > .bc-planner--volume,
      > .bc-planner--result {
        border-top: 1px solid var(--bc-separator);
      }

      /* The first gas sits right under its heading, which carries the divider. */
      > .bc-planner--card-heading + .bc-planner--volume {
        border-top: none;
      }
    }

    .bc-planner--tiles {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      padding: 12px 12px 4px;
    }

    .bc-planner--tile {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 12px 16px;
      border-radius: 12px;
      background: var(--bc-background);
    }

    .bc-planner--tile-label {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-planner--tile-value {
      font-size: 24px;
      line-height: 32px;
      font-weight: 700;
      color: var(--bc-text);

      small {
        margin-left: 4px;
        font-size: 14px;
        font-weight: 500;
        color: var(--bc-text-2);
      }
    }

    .bc-planner--card-heading {
      margin: 0;
      padding: 16px 16px 4px;
      border-top: 1px solid var(--bc-separator);
      font-size: 14px;
      line-height: 20px;
      font-weight: 500;
      color: var(--bc-text);
    }

    .bc-planner--no-stop,
    .bc-planner--error {
      margin: 0;
      padding: 12px 16px;
      font-size: 14px;
    }

    .bc-planner--error {
      color: var(--bc-alarm);
      font-weight: 500;
    }

    /* No deco: one status line with a check (task 2026-11-13-95). */
    .bc-planner--no-stop {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--bc-text);

      :global(svg) {
        flex: none;
        color: var(--bc-status-ok);
      }
    }


    .bc-planner--result {
      min-height: 72px;
      padding: 8px 24px 8px 16px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 16px;

      .bc-planner--text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }

      .bc-planner--label {
        font-size: 16px;
        line-height: 24px;
        letter-spacing: 0.15px;
      }

      .bc-planner--hint {
        font-size: 14px;
        line-height: 20px;
        letter-spacing: 0.25px;
        color: var(--bc-text-2);
      }

      .bc-planner--value {
        font-size: 16px;
        font-weight: 600;
        text-align: right;
        color: var(--bc-text);

        &.bc-planner--alarm {
          color: var(--bc-alarm);
        }
      }
    }

    /* One gas of "Volume nécessaire par gaz" (task 2026-11-13-93). */
    .bc-planner--volume {
      padding: 12px 24px 12px 16px;

      .bc-planner--label {
        font-size: 16px;
        line-height: 24px;
        letter-spacing: 0.15px;
      }
    }

    .bc-planner--volume-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 16px;
    }

    .bc-planner--volume-total {
      font-size: 22px;
      line-height: 28px;
      font-weight: 700;
      color: var(--bc-text);
    }

    .bc-planner--bar.bc-planner--volume-bar {
      height: 10px;
      border-radius: 5px;
    }

    .bc-planner--volume-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      margin-top: 8px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);

      b {
        font-weight: 600;
        color: var(--bc-text);
      }
    }

    /* The oxygen row: the OTU on the right. */
    .bc-planner--legend-split {
      justify-content: flex-end;
    }

    .bc-planner--volume.bc-planner--oxygen {
      border-top: 1px solid var(--bc-separator);
    }

    .bc-planner--legend-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .bc-planner--legend-swatch {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      flex: none;
    }

    .bc-planner--legend-used {
      background: var(--bc-tertiary);
    }

    .bc-planner--legend-reserve {
      background: repeating-linear-gradient(135deg, var(--bc-tertiary-container) 0 2px, var(--bc-tertiary-hatch) 2px 4px);
    }

    .bc-planner--bar {
      display: flex;
      height: 8px;
      margin-top: 8px;
      border-radius: 4px;
      overflow: hidden;
      background: var(--bc-tertiary-container);

      .bc-planner--fill {
        background: var(--bc-tertiary);
      }

      .bc-planner--gap {
        width: 2px;
        background: var(--bc-surface);
      }

      .bc-planner--reserve {
        flex: 1;
        background: repeating-linear-gradient(135deg, var(--bc-tertiary-container) 0 4px, var(--bc-tertiary-hatch) 4px 8px);
      }
    }

    .bc-planner--note {
      margin: 8px 16px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .skeleton-block {
      margin: 8px 16px;
      height: 120px;
      border-radius: 12px;
    }

    .bc-planner--end {
      height: 32px;
    }

    /* « Plongée de départ » (Christian, 2 December 2026): the list scrolls under the sheet's title bar, not behind it,
       so the drawn scrollbar (chooserOpened) is seen from the first row; it ends 20 px above the sheet's rounded bottom,
       which leaves room under the last dive and keeps the thumb clear of the corner. */
    :global(.popup.bc-planner-chooser .page-content) {
      height: calc(100% - var(--f7-navbar-height) - 20px);
      margin-top: var(--f7-navbar-height);
      padding-top: 0;
      padding-bottom: 0;
    }
  }
</style>
