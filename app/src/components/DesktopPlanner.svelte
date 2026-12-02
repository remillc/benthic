<script>
  // @ts-check
  // Planificateur de plongée on the desktop (task 2026-11-15-196, mock-up bureau-outils and
  // bureau-outils-groupe): the parameters on the left, the totals, the planned profile and the
  // stops on the right, in the right pane of the Outils section. It is the phone's planner
  // (pages/Planner.svelte) with a new layout: the same state (lib/planner.svelte.js), the same
  // plan request to the core, the same rows (lib/plan-rows.js), the same saving and sharing.
  // On the iPad (tasks 2026-12-01-474 and 2026-12-02-475) the same state is drawn in reading style instead: a bar, then one
  // centred column of iOS groups in the Android tablet's order (planner-reading.css), the profile on the page.
  // A new dive has its date and time (task 474, point 3): two fields at the top of the desktop's form, two rows on the iPad.
  import { untrack } from 'svelte';
  import { BenthicCore } from 'benthic-core';
  import DesktopField from './DesktopField.svelte';
  import DesktopContextMenu from './DesktopContextMenu.svelte';
  import PlanTitleDialog from './PlanTitleDialog.svelte';
  import PlanSlate from './PlanSlate.svelte';
  import ShareSheet from './ShareSheet.svelte';
  import DesktopPlansPanel from './DesktopPlansPanel.svelte';
  import QrShare from './QrShare.svelte';
  import Icon from './Icon.svelte';
  import ProfileThumbnail from './ProfileThumbnail.svelte';
  import DiveDateTimeDialogs from './DiveDateTimeDialogs.svelte';
  import { Page, Navbar, Link, List, ListItem, Popup } from 'framework7-svelte';
  import './planner-reading.css';
  import { showSnackbar } from '../lib/snackbar.js';
  import { cleanPlanTitle } from '../lib/plan-title.js';
  import { logbook, savePlan } from '../lib/logbook.svelte.js';
  import { planner, loadSetup, adoptUnitDefaults, planRequest, startFromDive, startNewDive, requestOfPlan, applyRequest, nextGas, planSettings, canSimplify, simplifyPlan, restorePlan } from '../lib/planner.svelte.js';
  import { simplifyProfile } from '../lib/profile-levels.js';
  import { planProfileShape } from '../lib/plan-profile.js';
  import { ipad } from '../lib/layout.svelte.js';
  import { bottomVolumeKey, reserveLegendKey } from '../lib/reserve-factor.js';
  import { desktopTools } from '../lib/desktop-tools.svelte.js';
  import { GAS_PRESETS, gasChoiceValue, gasRuns, parseGradientFactors } from '../lib/desktop-tools.js';
  import { openOver } from '../lib/navigation.svelte.js';
  import { planRows } from '../lib/plan-rows.js';
  import { waterBottomColor } from '../lib/water-column.js';
  import { formatDate, formatDateTime, formatDuration, formatGasVolume, formatGasLong, formatMixName, formatNumber, formatPartialPressure, formatTimeOfDay, decoSummary, depthUnit, currentLocale } from '../lib/format.js';
  const locale = $derived(currentLocale());
  import { t } from '../lib/i18n.js';
  import { WATER_TYPES, altitudeToPressureMbar, formatHoursMinutes, pressureToAltitudeMm, waterTypeName, waterTypeOfSalinity } from '../lib/tools.js';
  import { sharePlanPdf, sharePlanSummary } from '../lib/share.js';
  import { planShareRows, sharePlanFile, sharePlanTableImage } from '../lib/slate-share.js';
  import { qrSummary } from '../lib/qr-send.js';
  import { parseSac, sacText } from '../lib/sac-field.js';
  import { settings } from '../lib/settings.svelte.js';
  import { MM_PER_FT, ML_PER_CUFT, depthToMm, gasTotalMl, gasValid, modAlarm, mmToDepth, roundSacMl } from '../lib/planner-rules.js';

  /** The iPad draws the planner as one column of iOS groups (planner-reading.css); the desktop keeps its two columns. */
  const reading = ipad();
  const prefs = $derived(logbook.prefs);
  const feet = $derived(prefs.length === 'ft');
  const cuft = $derived(prefs.volume === 'cuft');

  let result = $state(/** @type {import('benthic-core').PlanResult|null} */ (null));
  let failed = $state(false);
  let ready = $state(false);
  let started = $state(false);
  let saving = $state(false);
  let titling = $state(false);
  let sharing = $state(false);
  let slating = $state(false);
  let qrSharing = $state(false);
  let slateRequest = $state(/** @type {import('benthic-core').PlanRequest|null} */ (null));
  /** The saved plans, while the choice is open. */
  let savedPlans = $state(/** @type {import('benthic-core').PlannedDive[]|null} */ (null));
  let moreAt = $state(/** @type {{ x: number, y: number }|null} */ (null));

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

  /** The card of the dive a plan starts from. @param {number} id */
  async function sourceOf(id) {
    const summary = logbook.dives.find((d) => d.id === id);
    const dive = await BenthicCore.getDive({ id });
    return {
      dive,
      source: { id, number: dive.number, durationSeconds: dive.durationSeconds, date: dive.date, site: dive.site, maxDepthMm: dive.maxDepthMm, profile: summary?.profile ?? [] },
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

  /** @param {number} id */
  async function reopenPlan(id) {
    try {
      const plans = await BenthicCore.listPlans();
      const plan = plans.find((p) => p.id === id);
      if (!plan) throw new Error('No such plan');
      const request = requestOfPlan(plan, prefs);
      const stillThere = request.sourceDiveId && logbook.dives.some((d) => d.id === request.sourceDiveId);
      if (request.sourceDiveId && !stillThere) {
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

  /** The start asked by the Carnet or the tools list, else the plan in progress, else a new dive. */
  async function begin() {
    await refresh();
    const start = desktopTools.plannerStart;
    desktopTools.plannerStart = null;
    if (start?.kind === 'dive') await startFrom(start.id);
    else if (start?.kind === 'plan') await reopenPlan(start.id);
    else if (start || !desktopTools.plannerStarted) {
      planner.planId = 0;
      planner.kept = null;
      startNewDive(prefs);
    }
    desktopTools.plannerStarted = true;
    started = true;
  }
  begin();

  // A start asked while the planner is already shown (« Planifier à partir de cette plongée »).
  $effect(() => {
    if (desktopTools.plannerStart && started) untrack(begin);
  });

  // The plan is computed again at each change of the dive or the settings.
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
        if (!planner.when && !planner.source) planner.when = r.when;
      })
      .catch((e) => {
        console.error('Plan', e);
        if (mine === run) failed = true;
      });
  });

  /** Whole metres or feet. @param {number} mm */
  const depthText = (mm) => `${formatNumber(mmToDepth(mm, feet), 0)} ${depthUnit(prefs)}`;
  /** Minutes rounded as Subsurface's plan table. @param {number} seconds */
  const minutes = (seconds) => `${formatNumber(Math.floor((seconds + 30) / 60), 0)} ${t('units.minutes')}`;
  /** The name of a gas: EAN32, Oxygène, (18/45). @param {number} o2 @param {number} he */
  const gasName = (o2, he) => (he === 0 && o2 >= 1000 ? formatGasLong(o2, he) : formatMixName(o2, he));

  // --- The fields: edited in place, the plan is computed again as soon as one changes. ---

  /** A number as typed back: no thousands separator. @param {number} value @param {number} decimals */
  const show = (value, decimals = 0) => new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: decimals }).format(value);
  /** "12,5" or "12.5" → 12.5; NaN when empty or not a number. @param {string} text */
  const parse = (text) => (text.trim() === '' ? NaN : Number(text.trim().replace(',', '.')));

  let levelFields = $state(/** @type {{ key: number, depth: string, time: string }[]} */ ([]));
  let gasFields = $state(/** @type {{ key: number, choice: string, o2: string, he: string }[]} */ ([]));
  let gfField = $state('');
  let sacField = $state('');
  let decoSacField = $state('');
  /** @type {Record<string, boolean>} */
  let invalid = $state({});
  let nextKey = 0;

  const sacUnit = $derived(t(cuft ? 'units.cubicFeetPerMinute' : 'units.litersPerMinute'));

  /** The fields from the plan: on opening, and when another plan is loaded. */
  function fillFields() {
    if (planner.source) {
      planner.bottomSacMlMin = roundSacMl(planner.bottomSacMlMin, cuft);
      planner.decoSacMlMin = roundSacMl(planner.decoSacMlMin, cuft);
    }
    levelFields = planner.levels.map((l) => ({ key: nextKey++, depth: show(mmToDepth(l.depthMm, feet)), time: show(l.durationSeconds / 60) }));
    gasFields = planner.gases.map((g) => ({ key: nextKey++, choice: gasChoiceValue(g.o2Permille, g.hePermille), o2: show(g.o2Permille / 10), he: show(g.hePermille / 10) }));
    gfField = `${planner.deco.gfLow} / ${planner.deco.gfHigh}`;
    sacField = sacText(planner.bottomSacMlMin, cuft, locale);
    decoSacField = sacText(planner.decoSacMlMin, cuft, locale);
    invalid = {};
  }
  $effect(() => {
    planner.loaded;
    ready;
    untrack(fillFields);
  });

  /** A typed number into the plan, when it is within its range. @param {string} key @param {string} text @param {number} min @param {number} max @param {(v: number) => void} set */
  function typed(key, text, min, max, set) {
    const v = parse(text);
    invalid[key] = !(v >= min && v <= max);
    if (invalid[key]) return;
    set(v);
    planner.version++;
  }

  /** @param {number} i */
  const levelDepth = (i) => typed(`depth-${levelFields[i].key}`, levelFields[i].depth, 1, feet ? 980 : 300, (v) => (planner.levels[i].depthMm = depthToMm(v, feet)));
  /** @param {number} i */
  const levelTime = (i) => typed(`time-${levelFields[i].key}`, levelFields[i].time, 1, 360, (v) => (planner.levels[i].durationSeconds = Math.round(v * 60)));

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

  // --- Gases: a dropdown of usual mixes, « Autre mélange » shows the two percentages. ---

  const gasOptions = (/** @type {number} */ i) => [
    ...GAS_PRESETS.map((g) => ({ value: `${g.o2}/${g.he}`, label: gasName(g.o2, g.he) })),
    { value: 'custom', label: gasFields[i]?.choice === 'custom' ? gasName(planner.gases[i]?.o2Permille ?? 0, planner.gases[i]?.hePermille ?? 0) : t('desktopTools.otherGas') },
  ];

  /** @param {number} i @param {string} choice */
  function gasChosen(i, choice) {
    const f = gasFields[i];
    if (choice === 'custom') {
      f.o2 = show(planner.gases[i].o2Permille / 10);
      f.he = show(planner.gases[i].hePermille / 10);
      return;
    }
    const [o2, he] = choice.split('/').map(Number);
    planner.gases[i].o2Permille = o2;
    planner.gases[i].hePermille = he;
    f.o2 = show(o2 / 10);
    f.he = show(he / 10);
    invalid[`gas-${f.key}`] = false;
    planner.version++;
  }

  /** Oxygen and helium typed: valid each, and 100 % at most together. @param {number} i */
  function gasTyped(i) {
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

  function addGas() {
    const gas = nextGas();
    planner.gases.push(gas);
    gasFields.push({ key: nextKey++, choice: gasChoiceValue(gas.o2Permille, 0), o2: show(gas.o2Permille / 10), he: show(0) });
    planner.version++;
  }

  /** @param {number} i */
  function removeGas(i) {
    planner.gases.splice(i, 1);
    delete invalid[`gas-${gasFields[i].key}`];
    gasFields.splice(i, 1);
    planner.version++;
  }

  // --- Gradient factors and SAC. ---

  const gfInvalid = $derived(gfField.trim() !== '' && !parseGradientFactors(gfField));
  function gfTyped() {
    const gf = parseGradientFactors(gfField);
    if (!gf) return;
    planner.deco.gfLow = gf.low;
    planner.deco.gfHigh = gf.high;
    planner.version++;
  }
  /** @param {string} text @param {(ml: number) => void} set @param {string} key */
  function sacTyped(text, set, key) {
    const ml = parseSac(text, cuft);
    invalid[key] = ml === null || ml <= 0;
    if (ml === null || ml <= 0) return;
    set(ml);
    planner.version++;
  }

  // --- Conditions (read-only here: the defaults come from Réglages, Conditions des outils). ---

  const altitude = $derived(Math.max(0, Math.round(mmToDepth(pressureToAltitudeMm(planner.surfacePressureMbar), feet))));
  const conditions = $derived(
    t('desktopTools.conditions', {
      model: planner.deco.decoModel === 'vpmb' ? t('settings.deco.vpmb') : t('desktopTools.modelBuehlmann'),
      water: waterTypeName(waterTypeOfSalinity(planner.salinity)).toLowerCase(),
      altitude: `${formatNumber(altitude)} ${depthUnit(prefs)}`,
    }),
  );

  // --- The result. ---

  const errorText = $derived(result?.error ? t(`plan.errors.${result.error}`) : '');

  const rows = $derived(result?.stops?.length ? planRows(result) : []);
  const tableRows = $derived(
    rows
      .filter((r) => r.kind === 'level' || r.kind === 'stop')
      .map((r) => ({
        depth: depthText(r.depthMm),
        duration: minutes(r.durationMinutes * 60),
        gas: r.breathed ? gasName(r.breathed.o2Permille, r.breathed.hePermille) : '',
        gasIndex: r.breathed ? planner.gases.findIndex((g) => g.o2Permille === r.breathed?.o2Permille && g.hePermille === r.breathed?.hePermille) : -1,
      })),
  );

  const stopsTotal = $derived((result?.stops ?? []).reduce((sum, s) => sum + s.durationSeconds, 0));

  /** @param {number} i the plan's gas */
  const gasClass = (i) => `bc-desktop-planner--gas-${Math.max(0, i) % 4}`;

  // The profile, in its own units: x in minutes, y in depth.
  const W = 560;
  const H = 210;
  const LEFT = 44;
  const RIGHT = 8;
  const TOP = 12;
  const BOTTOM = 26;
  const shape = $derived.by(() => {
    const points = result?.points ?? [];
    if (points.length < 2 || !result) return null;
    const tMax = points[points.length - 1][0] || 1;
    const stepMm = feet ? MM_PER_FT * 20 : 15000;
    const dMax = Math.max(stepMm, Math.ceil(result.maxDepthMm / stepMm) * stepMm);
    /** @param {number} s */
    const x = (s) => LEFT + (s / tMax) * (W - LEFT - RIGHT);
    /** @param {number} mm */
    const y = (mm) => TOP + (mm / dMax) * (H - TOP - BOTTOM);
    const line = 'M' + points.map(([s, mm]) => `${x(s).toFixed(1)} ${y(mm).toFixed(1)}`).join(' L');
    const area = `${line} L${x(tMax).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`;
    const yTicks = [];
    for (let mm = 0; mm <= dMax; mm += stepMm) yTicks.push({ y: y(mm), text: depthText(mm) });
    const xStepMin = tMax / 60 > 60 ? 20 : tMax / 60 > 25 ? 10 : 5;
    const xTicks = [];
    for (let m = 0; m <= tMax / 60 + 0.001; m += xStepMin) xTicks.push({ x: x(m * 60), text: `${m} ${t('units.minutes')}` });
    const runs = gasRuns(planRows(result), planner.gases).map((r) => ({ gas: r.gas, x: x(r.start * 60), w: Math.max(2, x(r.end * 60) - x(r.start * 60)) }));
    return { line, area, yTicks, xTicks, runs, bottom: waterBottomColor(result.maxDepthMm) };
  });

  const profileLabel = $derived(
    result
      ? t(result.stops?.length ? 'plan.profileLabelStops' : 'plan.profileLabel', {
          depth: depthText(result.maxDepthMm),
          time: minutes(result.runtimeSeconds),
          stops: (result.stops ?? []).map((s) => depthText(s.depthMm)).join(', '),
        })
      : '',
  );

  /** The volume needed for each gas: what is breathed plus the reserve. */
  const volumeTiles = $derived(
    (result?.cylinders ?? []).map((c, i) => ({ key: i, label: gasName(c.o2Permille, c.hePermille), value: formatGasVolume(gasTotalMl(c), prefs) })),
  );

  const modRow = $derived.by(() => {
    const bottom = result?.cylinders[0];
    if (!result || !bottom || !modAlarm(result.maxDepthMm, bottom.bottomModMm)) return null;
    return t('plan.modText', { po2: formatPartialPressure((result.setup.bottomPo2Mbar ?? 1400) / 1000, 1), depth: depthText(bottom.bottomModMm) });
  });

  const anyInvalid = $derived(Object.values(invalid).some(Boolean) || gfInvalid);
  const canSave = $derived(!!result && !result.error && !failed && !saving && !anyInvalid);

  // --- The start: a new dive, or a dive of the logbook. ---

  /** Logbook dives to start from, newest first. */
  const startOptions = $derived([
    { value: '', label: t('plan.newDive') },
    ...[...logbook.dives]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 300)
      .map((d) => ({
        value: String(d.id),
        label: [d.number ? t('detail.number', { number: String(d.number) }) : '', d.site || t('dive.siteNotSet'), formatDateTime(d.date), d.durationSeconds ? formatDuration(d.durationSeconds) : ''].filter(Boolean).join(' · '),
      })),
  ]);
  let startChoice = $state('');
  $effect(() => {
    startChoice = planner.source ? String(planner.source.id) : '';
  });
  /** @param {string} value */
  async function startChanged(value) {
    if (value === '') startNewDive(prefs);
    else await startFrom(Number(value));
  }

  const title = $derived(planner.title || (planner.source ? planner.source.site || t('dive.siteNotSet') : t('desktopTools.newPlan')));

  // --- Saved plans, saving, sharing. ---

  async function openSaved() {
    try {
      // The side panel shows an empty list too (« Nouveau plan » is in it).
      savedPlans = await BenthicCore.listPlans();
    } catch (e) {
      console.error('Planned dives', e);
      showSnackbar(t('plans.failed'));
    }
  }
  /** @param {string} id */
  async function savedChosen(id) {
    savedPlans = null;
    await reopenPlan(Number(id));
  }

  function save() {
    if (!canSave) return;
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
      const id = await savePlan({ ...planRequest(), ...planSettings(), when: result.when }, planner.planId, planner.title);
      if (id) planner.planId = id;
      showSnackbar(t('plan.saved'));
    } catch (e) {
      console.error('Saving the plan', e);
      showSnackbar(t('plan.saveFailed'));
    } finally {
      saving = false;
    }
  }

  function printSlate() {
    if (!result) return;
    slateRequest = planRequest();
    slating = true;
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
      printSlate();
      return;
    }
    const name = planner.title || (planner.source ? planner.source.site || t('dive.siteNotSet') : t('plan.noStartDive'));
    try {
      if (kind === 'pdf') await sharePlanPdf(result, planRequest(), prefs, name);
      else if (kind === 'image') await sharePlanTableImage(result, planRequest(), prefs, name);
      else if (kind === 'ssrf') await sharePlanFile(planner.planId, name, result);
      else await sharePlanSummary(result, planRequest(), prefs, name);
    } catch (e) {
      console.error('Sharing the plan', e);
      showSnackbar(t('plan.shareFailed'));
    }
  }

  /** @param {MouseEvent} e */
  function openMore(e) {
    const r = /** @type {HTMLElement} */ (e.currentTarget).getBoundingClientRect();
    moreAt = { x: r.right - 280, y: r.bottom + 4 };
  }
  // The iPad's « ⋯ » also holds « Plans enregistrés », a button of the desktop's header.
  const moreEntries = $derived([
    ...(reading ? [{ key: 'saved', label: 'desktopTools.savedPlans', icon: 'book' }] : []),
    { key: 'share', label: 'desktopTools.sharePlan', icon: 'share' },
    { key: 'settings', label: 'plannerSettings.open', icon: 'tune' },
  ]);
  /** @param {string} key */
  function moreChoose(key) {
    moreAt = null;
    if (key === 'saved') openSaved();
    else if (key === 'share') sharing = true;
    else if (key === 'settings') openOver('/settings/planner');
  }

  // --- The date and the time of a new dive (task 2026-12-01-474, point 3): the desktop's two fields, the iPad's two rows. ---

  /** The plan's start as `YYYY-MM-DDTHH:MM:SS` (planner.when is the local time counted as UTC, as the core reads it). */
  const whenIso = $derived(planner.when ? new Date(planner.when * 1000).toISOString().slice(0, 19) : '');
  const dateText = $derived(whenIso ? formatDate(whenIso) : '');
  const timeText = $derived(whenIso ? formatTimeOfDay(whenIso) : '');
  /** The picker open: the MD3 date or time picker on the desktop, the wheels on the iPad (components/DiveDateTimeDialogs.svelte). */
  let picking = $state(/** @type {'date'|'time'|null} */ (null));
  /** @param {string} iso */
  function setWhen(iso) {
    planner.when = Date.parse(`${iso.slice(0, 19)}Z`) / 1000;
    planner.version++;
  }
  /** "3 h 20 après la plongée de 11 h 10, dont les tissus tiennent compte", as on the phones (pages/Planner.svelte). */
  const intervalHelper = $derived.by(() => {
    if (!result || !planner.when) return '';
    const interval = result.surfaceIntervalSeconds;
    if (interval < 0) return t('plan.intervalOverlap');
    if (interval >= 48 * 3600) return t('plan.intervalNone');
    const end = new Date((planner.when - interval) * 1000).toISOString().slice(0, 19);
    return t('plan.interval', { interval: formatHoursMinutes(interval), time: formatTimeOfDay(end) });
  });
  /** The graph's « Entrée » and « Sortie »: the plan's start and its end, from the chosen time. */
  const entryExit = $derived.by(() => {
    if (!result?.when) return null;
    const at = (/** @type {number} */ s) => formatTimeOfDay(new Date(s * 1000).toISOString().slice(0, 19));
    return { entry: at(result.when), exit: at(result.when + result.runtimeSeconds) };
  });

  // --- iPad (tasks 2026-12-01-474 and 2026-12-02-475): the planner in reading style, after the Android tablet's planner. ---

  /** The choice of the starting dive, as on the phones: a sheet, its rows built only while it is open. */
  let choosing = $state(false);
  /** @param {number|null} id */
  async function choose(id) {
    choosing = false;
    if (id === null) startNewDive(prefs);
    else await startFrom(id);
  }
  /** Logbook dives to start from, newest first. */
  const choices = $derived(choosing ? [...logbook.dives].sort((a, b) => (a.date < b.date ? 1 : -1)) : []);

  /** « Modifier le profil »: the measured profile of the starting dive becomes a few levels; « Annuler » brings it back. */
  async function simplify() {
    const source = planner.source;
    if (!source || planner.simplified) return;
    try {
      const dive = await BenthicCore.getDive({ id: source.id });
      let levels = simplifyProfile(dive.samples);
      if (!levels.length) levels = [{ depthMm: source.maxDepthMm, durationSeconds: Math.max(60, Math.round(source.durationSeconds / 60) * 60) }];
      if (planner.source?.id !== source.id) return;
      const before = simplifyPlan(levels);
      showSnackbar(t('plan.simplified'), {
        action: t('edit.undo'),
        onAction: () => {
          if (planner.simplified && planner.source?.id === source.id) restorePlan(before);
        },
      });
    } catch (e) {
      console.error('Simplifying the profile', e);
      showSnackbar(t('plan.simplifyFailed'));
    }
  }

  /** The planned profile, drawn on the page as on the phones and the Android tablets. */
  const PW = 640;
  const PH = 200;
  const pageShape = $derived(
    reading ? planProfileShape(result, { width: PW, height: PH, levels: !planner.source || planner.simplified, levelText: (mm, seconds) => `${depthText(mm)} · ${minutes(seconds)}` }) : null,
  );
  const pageProfileLabel = $derived(profileLabel + (pageShape?.deepest ? `, ${t('plan.ceilingLabel', { depth: depthText(pageShape.deepest) })}` : ''));

  /** A gas's role, under its name: bottom gas, the depth it is switched to, or taken from the dive. @param {number} i */
  function gasRole(i) {
    const gas = planner.gases[i];
    if (!gas) return '';
    if (planner.source && gas.sourceCylinder !== undefined) return t('plan.roleFromDive');
    if (i === 0) return t('plan.roleBottom');
    const switchMm = result?.cylinders[i]?.switchDepthMm;
    return switchMm ? t('plan.roleSwitch', { depth: depthText(switchMm) }) : t('plan.roleDeco');
  }

  // The conditions and the model, editable on the iPad as on the phones (the desktop reads them from Réglages).
  let water = $state('');
  $effect(() => {
    water = waterTypeOfSalinity(planner.salinity);
  });
  /** @param {string} id */
  function waterChosen(id) {
    const salinity = WATER_TYPES.find((w) => w.id === id)?.salinity;
    if (!salinity || salinity === planner.salinity) return;
    planner.salinity = salinity;
    planner.version++;
  }
  let altitudeField = $state('');
  // Filled when a plan is loaded only, never while typing (the altitude read back from the pressure could differ by a foot).
  $effect(() => {
    planner.loaded;
    ready;
    untrack(() => (altitudeField = show(altitude)));
  });
  function altitudeTyped() {
    const v = parse(altitudeField);
    invalid.altitude = !(v >= 0 && v <= (feet ? 15000 : 4500));
    if (invalid.altitude) return;
    planner.surfacePressureMbar = altitudeToPressureMbar(depthToMm(Math.round(v), feet));
    planner.version++;
  }
  /** @param {string} model */
  function modelChosen(model) {
    if (model !== 'buehlmann' && model !== 'vpmb') return;
    planner.deco.decoModel = model;
    planner.version++;
  }
  /** @param {string} value */
  function conservatismChosen(value) {
    planner.deco.vpmbConservatism = Number(value);
    planner.version++;
  }

  /** The plan's segments, as the phones' table: a glyph per kind, the start, the duration and the end in minutes. */
  const ROW_KINDS = {
    descent: { glyph: '↓', label: 'plan.rowDescent' },
    level: { glyph: '→', label: 'plan.rowLevel' },
    ascent: { glyph: '↑', label: 'plan.rowAscent' },
    stop: { glyph: '–', label: 'plan.rowStop' },
  };
  const pageRows = $derived(
    reading
      ? rows.map((r) => ({
          glyph: ROW_KINDS[r.kind].glyph,
          kindLabel: t(ROW_KINDS[r.kind].label),
          depth: r.surface ? t('plan.surface') : depthText(r.depthMm),
          start: formatNumber(r.startMinutes, 0),
          duration: minutes(r.durationMinutes * 60),
          end: formatNumber(r.endMinutes, 0),
          gas: r.breathed ? gasName(r.breathed.o2Permille, r.breathed.hePermille) : '',
          gasChange: !!r.gas,
        }))
      : [],
  );
  /** The « Paliers de déco » tile: their number, with their total time when there are some (« 3 (8 min) »). */
  const decoFigure = $derived.by(() => {
    const stops = result?.stops ?? [];
    if (!stops.length) return { n: '0', time: '' };
    return { n: formatNumber(stops.length, 0), time: `(${minutes(stopsTotal)})` };
  });
  /** « Volume nécessaire par gaz »: the total, the bar of what is breathed and the reserve, their legend. */
  const volumeRows = $derived.by(() => {
    if (!result || !reading) return [];
    const bottomIndex = result.minimumGas?.cylinder ?? 0;
    const divers = formatNumber(settings.reserveDivers, 0);
    return result.cylinders.map((c, i) => {
      const whole = c.gasUsedMl + c.reserveMl;
      const used = formatGasVolume(c.gasUsedMl, prefs);
      const reserve = formatGasVolume(c.reserveMl, prefs);
      return {
        key: i,
        label: gasName(c.o2Permille, c.hePermille),
        value: formatGasVolume(gasTotalMl(c), prefs),
        name: `${gasName(c.o2Permille, c.hePermille)}, ${formatGasVolume(gasTotalMl(c), prefs)}. ${t(i === bottomIndex ? bottomVolumeKey(settings.reserveDivers) : 'plan.volumeDeco', { used, reserve, divers })}`,
        used,
        reserve,
        reserveLegend: t(reserveLegendKey(settings.reserveDivers, i === bottomIndex), { divers }),
        usedPercent: whole > 0 ? (c.gasUsedMl / whole) * 100 : null,
        hasReserve: c.reserveMl > 0,
      };
    });
  });
</script>

{#snippet heading(/** @type {any} */ icon, /** @type {string} */ text)}
  <h3 class="bc-planner-reading--title"><Icon name={icon} size={14} weight={2} />{text}</h3>
{/snippet}

{#if reading}
  <!-- iPad (tasks 2026-12-01-474 and 2026-12-02-475; tablette-outils, tablette-planificateur-page, -portrait): the Android tablet's
       planner in the iPad reading style. A bar, then one centred column of iOS groups in the Android tablet's order. -->
  <div class="bc-desktop-planner bc-planner-reading">
    <header class="bc-planner-reading--bar">
      <h2 class="bc-planner-reading--bar-title">{t('plan.title')}</h2>
      <button type="button" class="bc-planner-reading--save" disabled={!canSave} onclick={save}>{t('plan.save')}</button>
      <button type="button" class="bc-planner-reading--more" aria-label={t('desktopTools.moreOptions')} aria-haspopup="menu" onclick={openMore}>
        <Icon name="ellipsis" size={22} />
      </button>
    </header>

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
          <button type="button" class="bc-planner-reading--link" onclick={() => (choosing = true)}>{t('plan.change')}</button>
        </div>
      </div>

      {@render heading('plan', t(planner.source && !planner.simplified ? 'plan.profileOfDive' : 'plan.profilePlanned'))}
      <!-- Task 2026-12-02-475: the profile on the page, no white group around it, the column's full width. -->
      <div class="bc-planner-reading--chart">
        {#if pageShape}
          <div class="bc-planner-reading--profile-box">
            <svg class="bc-planner-reading--profile" viewBox="0 0 {PW} {PH}" preserveAspectRatio="none" role="img" aria-label={pageProfileLabel}>
              <defs>
                <linearGradient id="bc-planner-reading-water" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style="stop-color: var(--bc-water-top)" />
                  <stop offset="1" style="stop-color: {pageShape.bottom}" />
                </linearGradient>
              </defs>
              <path d={pageShape.water} fill="url(#bc-planner-reading-water)" />
              <path d={pageShape.line} class="bc-planner-reading--line" vector-effect="non-scaling-stroke" />
              {#if pageShape.ceilingArea}
                <path d={pageShape.ceilingArea} class="bc-planner-reading--ceiling-area" />
                <path d={pageShape.ceilingLine} class="bc-planner-reading--ceiling-line" vector-effect="non-scaling-stroke" />
              {/if}
            </svg>
            {#each pageShape.labels as label, i (i)}
              <span class="bc-planner-reading--level-label" class:bc-planner-reading--above={label.top > 70} style="left: {label.left}%; top: {label.top}%" aria-hidden="true">{label.text}</span>
            {/each}
          </div>
          {#if pageShape.ceilingArea}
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
            <div role="listitem"><button type="button" class="bc-planner-reading--row bc-planner-reading--action" onclick={simplify}>{t('plan.editProfile')}</button></div>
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
            <button type="button" class="bc-planner-reading--capsule bc-value" aria-label="{t('edit.date')} : {dateText}" onclick={() => (picking = 'date')}>{dateText}</button>
          </div>
          <div class="bc-planner-reading--row" role="listitem">
            <span class="bc-planner-reading--label bc-planner-reading--grow">{t('edit.time')}</span>
            <button type="button" class="bc-planner-reading--capsule bc-value" aria-label="{t('edit.time')} : {timeText}" onclick={() => (picking = 'time')}>{timeText}</button>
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
            <span class="bc-planner-reading--value bc-value">{t('plan.gasValues', { o2: formatNumber((planner.gases[i]?.o2Permille ?? 0) / 10), he: formatNumber((planner.gases[i]?.hePermille ?? 0) / 10) })}</span>
            {#if i > 0}
              <button type="button" class="bc-planner-reading--remove" aria-label={t('plan.removeGas')} onclick={() => removeGas(i)}><span aria-hidden="true">−</span></button>
            {/if}
            <span class="bc-planner-reading--chevron" aria-hidden="true"><Icon name="chevron" size={18} /></span>
            <!-- The whole row opens the system's list of the usual mixes; « Autre mélange… » shows the two percentages. -->
            <select
              class="bc-planner-reading--picker"
              aria-label={`${t('plan.gas')} ${i + 1} : ${gasName(planner.gases[i]?.o2Permille ?? 0, planner.gases[i]?.hePermille ?? 0)}`}
              bind:value={gas.choice}
              onchange={() => gasChosen(i, gas.choice)}
            >
              {#each gasOptions(i) as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
            </select>
          </div>
          {#if gas.choice === 'custom'}
            <div class="bc-planner-reading--row" role="listitem">
              <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.gasMix')}</span>
              <span class="bc-planner-reading--entry">
                <span class="bc-planner-reading--unit">O₂</span><input
                  class="bc-planner-reading--input bc-value"
                  class:bc-planner-reading--invalid={invalid[`gas-${gas.key}`]}
                  style:width="{Math.max(2, gas.o2.length) + 0.5}ch"
                  inputmode="decimal"
                  autocomplete="off"
                  aria-label={t('plan.gasOxygenLong', { n: String(i + 1), value: `${gas.o2} %` })}
                  aria-invalid={invalid[`gas-${gas.key}`]}
                  bind:value={gas.o2}
                  oninput={() => gasTyped(i)}
                /><span class="bc-planner-reading--unit">%</span>
              </span>
              <span class="bc-planner-reading--dot" aria-hidden="true">·</span>
              <span class="bc-planner-reading--entry">
                <span class="bc-planner-reading--unit">He</span><input
                  class="bc-planner-reading--input bc-value"
                  class:bc-planner-reading--invalid={invalid[`gas-${gas.key}`]}
                  style:width="{Math.max(2, gas.he.length) + 0.5}ch"
                  inputmode="decimal"
                  autocomplete="off"
                  aria-label={t('plan.gasHeliumLong', { n: String(i + 1), value: `${gas.he} %` })}
                  aria-invalid={invalid[`gas-${gas.key}`]}
                  bind:value={gas.he}
                  oninput={() => gasTyped(i)}
                /><span class="bc-planner-reading--unit">%</span>
              </span>
            </div>
          {/if}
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
              class:bc-planner-reading--invalid={invalid['sac']}
              style:width="{Math.max(2, sacField.length) + 0.5}ch"
              inputmode="decimal"
              autocomplete="off"
              aria-invalid={invalid['sac']}
              bind:value={sacField}
              oninput={() => sacTyped(sacField, (ml) => (planner.bottomSacMlMin = ml), 'sac')}
            /><span class="bc-planner-reading--unit">{sacUnit}</span>
          </span>
        </label>
        <label class="bc-planner-reading--row" role="listitem">
          <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.sacDeco')}</span>
          <span class="bc-planner-reading--entry">
            <input
              class="bc-planner-reading--input bc-planner-reading--quiet bc-value"
              class:bc-planner-reading--invalid={invalid['decoSac']}
              style:width="{Math.max(2, decoSacField.length) + 0.5}ch"
              inputmode="decimal"
              autocomplete="off"
              aria-invalid={invalid['decoSac']}
              bind:value={decoSacField}
              oninput={() => sacTyped(decoSacField, (ml) => (planner.decoSacMlMin = ml), 'decoSac')}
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
          <select class="bc-planner-reading--picker" aria-label={t('plan.waterType')} bind:value={water} onchange={() => waterChosen(water)}>
            {#each WATER_TYPES as w (w.id)}<option value={w.id}>{waterTypeName(w.id)}</option>{/each}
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
        <div class="bc-planner-reading--row" role="listitem">
          <span class="bc-planner-reading--label bc-planner-reading--grow">{t('plan.decoModel')}</span>
          <span class="bc-planner-reading--value">{planner.deco.decoModel === 'vpmb' ? t('settings.deco.vpmb') : t('desktopTools.modelBuehlmann')}</span>
          <span class="bc-planner-reading--chevron" aria-hidden="true"><Icon name="chevron" size={18} /></span>
          <select class="bc-planner-reading--picker" aria-label={`${t('plan.decoModel')} : ${decoSummary(planner.deco)}`} value={planner.deco.decoModel} onchange={(e) => modelChosen(e.currentTarget.value)}>
            <option value="buehlmann">{t('settings.deco.buehlmann')}</option>
            <option value="vpmb">{t('settings.deco.vpmb')}</option>
          </select>
        </div>
        {#if planner.deco.decoModel === 'vpmb'}
          <div class="bc-planner-reading--row" role="listitem">
            <span class="bc-planner-reading--label bc-planner-reading--grow">{t('settings.deco.vpmbConservatism')}</span>
            <span class="bc-planner-reading--value bc-value">+{planner.deco.vpmbConservatism}</span>
            <span class="bc-planner-reading--chevron" aria-hidden="true"><Icon name="chevron" size={18} /></span>
            <select class="bc-planner-reading--picker" aria-label={t('settings.deco.vpmbConservatism')} value={String(planner.deco.vpmbConservatism)} onchange={(e) => conservatismChosen(e.currentTarget.value)}>
              {#each [0, 1, 2, 3, 4] as n (n)}<option value={String(n)}>+{n}</option>{/each}
            </select>
          </div>
        {:else}
          <label class="bc-planner-reading--row" role="listitem">
            <span class="bc-planner-reading--label bc-planner-reading--grow">{t('desktopTools.gradientFactors')}</span>
            <span class="bc-planner-reading--entry">
              <input
                class="bc-planner-reading--input bc-planner-reading--quiet bc-value"
                class:bc-planner-reading--invalid={gfInvalid}
                style:width="{Math.max(2, gfField.length) + 0.5}ch"
                inputmode="text"
                autocomplete="off"
                aria-invalid={gfInvalid}
                bind:value={gfField}
                oninput={gfTyped}
              />
            </span>
          </label>
        {/if}
      </div>
      {#if gfInvalid}<p class="bc-planner-reading--note bc-planner-reading--error">{t('desktopTools.gradientInvalid')}</p>{/if}

      {#if failed}
        <p class="bc-planner-reading--note bc-planner-reading--error">{t('plan.failed')}</p>
      {:else if result}
        {@render heading('clock', t('plan.resultTitle'))}
        <section class="bc-planner-reading--group bc-planner-reading--result" aria-label={t('plan.resultName', { time: minutes(result.runtimeSeconds) })}>
          {#if errorText}<p class="bc-planner-reading--alarm" role="alert">{errorText}</p>{/if}
          {#if modRow}<p class="bc-planner-reading--alarm" role="alert">{modRow}</p>{/if}
          <div class="bc-planner-reading--tiles">
            <div class="bc-planner-reading--tile">
              <span class="bc-planner-reading--tile-label">{t('plan.totalTime')}</span>
              <span class="bc-planner-reading--tile-value bc-value">{formatNumber(Math.round(result.runtimeSeconds / 60), 0)}<small>&nbsp;{t('units.minutes')}</small></span>
            </div>
            <div class="bc-planner-reading--tile">
              <span class="bc-planner-reading--tile-label">{t('plan.decoStops')}</span>
              <span class="bc-planner-reading--tile-value bc-value">{decoFigure.n}{#if decoFigure.time}<small>&nbsp;{decoFigure.time}</small>{/if}</span>
            </div>
          </div>
          {#if pageRows.length}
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
                  {#each pageRows as row, i (i)}
                    <tr>
                      <td><span role="img" aria-label={row.kindLabel}>{row.glyph}</span></td>
                      <td>{row.depth}</td>
                      <td class="bc-planner-reading--num">{row.start}</td>
                      <td class="bc-planner-reading--num">{row.duration}</td>
                      <td class="bc-planner-reading--num">{row.end}</td>
                      <!-- The starting gas and each gas change highlighted, as on the phones. -->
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
        {#if pageRows.length}<p class="bc-planner-reading--note">{t('plan.rowsNote')}</p>{/if}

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

  <Popup opened={choosing} onPopupClosed={() => (choosing = false)}>
    <Page>
      <Navbar title={t('plan.chooseTitle')}>
        {#snippet left()}
          <Link popupClose iconOnly>
            <Icon name="close" /><span class="bc-sr-only">{t('plan.chooseClose')}</span>
          </Link>
        {/snippet}
      </Navbar>
      <List strongIos insetIos dividersIos noChevron>
        <ListItem link="#" title={t('plan.newDive')} onClick={() => choose(null)} />
        <!-- Built only while the choice is open (as on the phones: a logbook of 1 358 dives). -->
        {#each choices as dive (dive.id)}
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
{:else}
<div class="bc-desktop-planner">
  <header class="bc-desktop-planner--head">
    <h2 class="bc-desktop-planner--title">{title}</h2>
    <div class="bc-desktop-planner--actions">
      <button type="button" class="bc-desktop-planner--button" onclick={openSaved}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 4h10v16l-5-4-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>{t('desktopTools.savedPlans')}
      </button>
      <button type="button" class="bc-desktop-planner--button" disabled={!result || !!result.error} onclick={printSlate}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>{t('desktopTools.printSlate')}
      </button>
      <button type="button" class="bc-desktop-planner--button bc-desktop-planner--filled" disabled={!canSave} onclick={save}>{t('desktopTools.savePlan')}</button>
      <button type="button" class="bc-desktop-planner--more" aria-label={t('desktopTools.moreOptions')} title={t('desktopTools.moreOptions')} aria-haspopup="menu" onclick={openMore}>
        <Icon name="more" size={22} />
      </button>
    </div>
  </header>

  <div class="bc-desktop-planner--body">
    <section class="bc-desktop-planner--params" aria-label={t('plan.title')}>
      <div class="bc-desktop-planner--pair">
        {#if !planner.source}
          <!-- A new dive (task 2026-12-01-474, bureau-outils): its date and its time at the top, the interval line under them. -->
          <div class="bc-desktop-planner--when">
            <span class="bc-desktop-planner--when-label" id="bc-desktop-planner-date">{t('edit.date')}</span>
            <button type="button" class="bc-desktop-planner--when-box" aria-labelledby="bc-desktop-planner-date bc-desktop-planner-date-value" onclick={() => (picking = 'date')}>
              <span id="bc-desktop-planner-date-value" class="bc-value">{dateText}</span><Icon name="calendar" size={20} />
            </button>
          </div>
          <div class="bc-desktop-planner--when">
            <span class="bc-desktop-planner--when-label" id="bc-desktop-planner-time">{t('edit.time')}</span>
            <button type="button" class="bc-desktop-planner--when-box" aria-labelledby="bc-desktop-planner-time bc-desktop-planner-time-value" onclick={() => (picking = 'time')}>
              <span id="bc-desktop-planner-time-value" class="bc-value">{timeText}</span><Icon name="clock" size={20} />
            </button>
          </div>
          {#if intervalHelper}<p class="bc-desktop-planner--interval bc-desktop-planner--wide">{intervalHelper}</p>{/if}
        {/if}
        <div class="bc-desktop-planner--wide"><DesktopField label={t('desktopTools.startFrom')} bind:value={startChoice} options={startOptions} onchange={startChanged} /></div>
        {#each levelFields as level, i (level.key)}
          <DesktopField label={t('plan.depth')} bind:value={level.depth} unit={depthUnit(prefs)} invalid={invalid[`depth-${level.key}`]} oninput={() => levelDepth(i)} />
          <div class="bc-desktop-planner--with-remove">
            <DesktopField label={t(i === 0 ? 'desktopTools.bottomTime' : 'plan.duration')} bind:value={level.time} unit={t('units.minutes')} invalid={invalid[`time-${level.key}`]} oninput={() => levelTime(i)} />
            {#if i > 0}<button type="button" class="bc-desktop-planner--remove" aria-label={t('plan.removeLevel')} onclick={() => removeLevel(i)}><Icon name="close" size={18} /></button>{/if}
          </div>
        {/each}
        {#if levelFields.length < 20}
          <button type="button" class="bc-desktop-planner--add bc-desktop-planner--wide" onclick={addLevel}><Icon name="plus" size={18} />{t('plan.addLevel')}</button>
        {/if}

        {#each gasFields as gas, i (gas.key)}
          <div class="bc-desktop-planner--wide bc-desktop-planner--gas-field">
            <DesktopField
              label={t(i === 0 ? 'desktopTools.bottomGas' : 'desktopTools.decoGas')}
              bind:value={gas.choice}
              options={gasOptions(i)}
              onchange={(v) => gasChosen(i, v)}
              invalid={invalid[`gas-${gas.key}`]}
              helper={invalid[`gas-${gas.key}`] ? t('tools.gasInvalid') : ''}
            />
            {#if i > 0}<button type="button" class="bc-desktop-planner--remove" aria-label={t('plan.removeGas')} onclick={() => removeGas(i)}><Icon name="close" size={18} /></button>{/if}
          </div>
          {#if gas.choice === 'custom'}
            <DesktopField label={t('plan.oxygenPercent')} bind:value={gas.o2} unit={t('units.percent')} invalid={invalid[`gas-${gas.key}`]} oninput={() => gasTyped(i)} />
            <DesktopField label={t('plan.heliumPercent')} bind:value={gas.he} unit={t('units.percent')} invalid={invalid[`gas-${gas.key}`]} oninput={() => gasTyped(i)} />
          {/if}
        {/each}
        <button type="button" class="bc-desktop-planner--add bc-desktop-planner--wide" onclick={addGas}><Icon name="plus" size={18} />{t('plan.addGas')}</button>

        <DesktopField label={t('desktopTools.gradientFactors')} bind:value={gfField} invalid={gfInvalid} inputmode="text" oninput={gfTyped} helper={gfInvalid ? t('desktopTools.gradientInvalid') : ''} />
        <DesktopField
          label={t('desktopTools.sac')}
          bind:value={sacField}
          unit={sacUnit}
          invalid={invalid['sac']}
          oninput={() => sacTyped(sacField, (ml) => (planner.bottomSacMlMin = ml), 'sac')}
        />
        <DesktopField
          label={t('plan.sacDeco')}
          bind:value={decoSacField}
          unit={sacUnit}
          invalid={invalid['decoSac']}
          oninput={() => sacTyped(decoSacField, (ml) => (planner.decoSacMlMin = ml), 'decoSac')}
        />
      </div>
      <p class="bc-desktop-planner--conditions">{conditions}</p>
    </section>

    <section class="bc-desktop-planner--outcome" aria-live="polite">
      {#if failed}
        <p class="bc-desktop-planner--note">{t('plan.failed')}</p>
      {:else if result}
        {#if errorText}<p class="bc-desktop-planner--error" role="alert">{errorText}</p>{/if}
        <div class="bc-desktop-planner--totals">
          <div class="bc-desktop-planner--total">
            <span class="bc-desktop-planner--total-label">{t('plan.totalTime')}</span>
            <span class="bc-desktop-planner--total-value bc-value">{minutes(result.runtimeSeconds)}</span>
          </div>
          <div class="bc-desktop-planner--total">
            <span class="bc-desktop-planner--total-label">{t('desktopTools.stops')}</span>
            <span class="bc-desktop-planner--total-value bc-value">{minutes(stopsTotal)}</span>
          </div>
          {#each volumeTiles as tile (tile.key)}
            <div class="bc-desktop-planner--total">
              <span class="bc-desktop-planner--total-label">{tile.label}</span>
              <span class="bc-desktop-planner--total-value bc-value">{tile.value}</span>
            </div>
          {/each}
          <div class="bc-desktop-planner--total">
            <span class="bc-desktop-planner--total-label">{t('tools.oxygen')}</span>
            <span class="bc-desktop-planner--total-value bc-value">{t('plan.cnsValue', { cns: result.cns })}</span>
          </div>
        </div>
        {#if modRow}<p class="bc-desktop-planner--error" role="alert">{modRow}</p>{/if}

        {#if shape}
          <div class="bc-desktop-planner--card">
            <svg class="bc-desktop-planner--profile" viewBox="0 0 {W} {H}" role="img" aria-label={profileLabel}>
              <defs>
                <linearGradient id="bc-desktop-plan-water" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style="stop-color: var(--bc-water-top)" />
                  <stop offset="1" style="stop-color: {shape.bottom}" />
                </linearGradient>
              </defs>
              {#each shape.yTicks as tick (tick.text)}
                <path class="bc-desktop-planner--grid" d="M{LEFT} {tick.y} H{W - RIGHT}" />
                <text class="bc-desktop-planner--axis" x={LEFT - 6} y={tick.y + 4} text-anchor="end">{tick.text}</text>
              {/each}
              <path d={shape.area} fill="url(#bc-desktop-plan-water)" opacity="0.9" />
              <path d={shape.line} class="bc-desktop-planner--line" />
              {#each shape.xTicks as tick (tick.text)}
                <text class="bc-desktop-planner--axis" x={tick.x} y={H - 8} text-anchor="middle">{tick.text}</text>
              {/each}
              {#each shape.runs as run, i (i)}
                <rect class={gasClass(run.gas)} x={run.x} y={H - BOTTOM - 4} width={run.w} height="6" rx="3" />
              {/each}
            </svg>
            {#if entryExit}
              <!-- The plan's start and end, from its date and time (task 2026-12-01-474, bureau-outils). -->
              <p class="bc-desktop-planner--times bc-value" style:padding-left="{(LEFT / W) * 100}%" style:padding-right="{(RIGHT / W) * 100}%">
                <span class="bc-desktop-planner--entry">{t('desktopTools.entry', { time: entryExit.entry })}</span>
                <span class="bc-desktop-planner--exit">{t('desktopTools.exit', { time: entryExit.exit })}</span>
              </p>
            {/if}
            <ul class="bc-desktop-planner--legend">
              {#each planner.gases as gas, i (i)}
                <li><i class="bc-desktop-planner--swatch {gasClass(i)}"></i>{gasName(gas.o2Permille, gas.hePermille)}</li>
              {/each}
            </ul>
          </div>
        {/if}

        <div class="bc-desktop-planner--card">
          {#if tableRows.length}
            <table class="bc-desktop-planner--table bc-value">
              <thead>
                <tr>
                  <th scope="col" class="bc-desktop-planner--num">{t('plan.depth')}</th>
                  <th scope="col" class="bc-desktop-planner--num">{t('plan.duration')}</th>
                  <th scope="col">{t('plan.gasColumn')}</th>
                </tr>
              </thead>
              <tbody>
                {#each tableRows as row, i (i)}
                  <tr>
                    <td class="bc-desktop-planner--num">{row.depth}</td>
                    <td class="bc-desktop-planner--num">{row.duration}</td>
                    <td>{row.gas}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <p class="bc-desktop-planner--no-stop"><Icon name="check" size={20} />{t('plan.noStopShort')}</p>
          {/if}
        </div>
        <p class="bc-desktop-planner--note">{t(planner.source ? 'plan.noteFromDive' : 'plan.note')}</p>
      {:else}
        <p class="bc-desktop-planner--note" aria-busy="true">{t('plan.computing')}</p>
      {/if}
    </section>
  </div>
</div>
{/if}

{#if picking}
  <DiveDateTimeDialogs date={whenIso} kind={picking} onconfirm={setWhen} onclose={() => (picking = null)} />
{/if}

{#if moreAt}
  <DesktopContextMenu x={moreAt.x} y={moreAt.y} heading="" entries={moreEntries} onchoose={moreChoose} onclose={() => (moreAt = null)} />
{/if}
{#if savedPlans}
  <DesktopPlansPanel plans={savedPlans} openId={planner.planId} onchoose={(id) => savedChosen(String(id))} onnew={() => ((savedPlans = null), startNewDive(prefs))} onclose={() => (savedPlans = null)} />
{/if}
{#if titling}
  <PlanTitleDialog title={planner.title} oncancel={() => (titling = false)} onsave={saveWith} />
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
{#if slating && result && slateRequest}
  <PlanSlate {result} request={slateRequest} {prefs} title={planner.title || (planner.source ? planner.source.site || t('dive.siteNotSet') : t('plan.noStartDive'))} onclose={() => (slating = false)} />
{/if}

<style>
  @layer bc.components {
    .bc-desktop-planner {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .bc-desktop-planner--head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 16px;
      min-height: 48px;
    }
    .bc-desktop-planner--title {
      margin: 0;
      min-width: 0;
      font-family: var(--bc-title-font);
      font-size: 24px;
      font-weight: 500;
      color: var(--bc-text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bc-desktop-planner--actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: none;
    }
    .bc-desktop-planner--button {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 42px;
      padding: 0 20px;
      border: 1px solid var(--bc-text-2);
      border-radius: 21px;
      background: none;
      font: inherit;
      font-size: 15px;
      color: var(--bc-text);
      cursor: pointer;
      white-space: nowrap;
      &:hover:not(:disabled) {
        background: color-mix(in srgb, var(--bc-text) 8%, transparent);
      }
      &:disabled {
        opacity: 0.4;
        cursor: default;
      }
    }
    .bc-desktop-planner--filled,
    .bc-desktop-planner--filled:hover:not(:disabled) {
      border-color: transparent;
      background: var(--bc-primary-action);
      color: var(--bc-on-primary-action);
    }
    .bc-desktop-planner--more {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-text);
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 8%, transparent);
      }
    }
    .bc-desktop-planner--body {
      display: grid;
      grid-template-columns: minmax(320px, 420px) minmax(0, 1fr);
      gap: 32px;
      align-items: start;
    }
    /* Fluid layout: in a narrow pane the results go under the inputs. */
    @container bc-tool (max-width: 659px) {
      .bc-desktop-planner--body {
        grid-template-columns: minmax(0, 1fr);
        gap: 20px;
      }
    }
    .bc-desktop-planner--pair {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px 16px;
      align-items: start;
    }
    .bc-desktop-planner--wide {
      grid-column: 1 / -1;
    }
    .bc-desktop-planner--with-remove,
    .bc-desktop-planner--gas-field {
      position: relative;
    }
    .bc-desktop-planner--remove {
      position: absolute;
      top: 0;
      right: 0;
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-text-2);
      cursor: pointer;
    }
    .bc-desktop-planner--add {
      display: flex;
      align-items: center;
      gap: 6px;
      justify-self: start;
      padding: 4px 0;
      border: 0;
      background: none;
      font: inherit;
      font-size: 14px;
      color: var(--bc-desktop-selected-ink);
      cursor: pointer;
    }
    /* « Date » and « Heure »: drawn as the grey fields beside them (components/DesktopField.svelte), a button that opens the picker. */
    .bc-desktop-planner--when {
      min-width: 0;
    }
    .bc-desktop-planner--when-label {
      display: block;
      margin: 0 0 6px;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    .bc-desktop-planner--when-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      height: 44px;
      padding: 0 12px;
      border: 0;
      border-radius: 8px;
      background: var(--bc-desktop-field);
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      text-align: left;
      cursor: pointer;

      & :global(.bc-icon) {
        flex: none;
        color: var(--bc-text-2);
      }
      &:focus-visible {
        outline: none;
        box-shadow: inset 0 -2px 0 var(--bc-text);
      }
    }
    .bc-desktop-planner--interval {
      margin: -6px 0 0;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    /* « Entrée 14 h 30 » under the start of the time axis, « Sortie 15 h 24 » under its end. */
    .bc-desktop-planner--times {
      display: flex;
      justify-content: space-between;
      margin: 2px 0 0;
      font-size: 11px;
      color: var(--bc-text-2);
    }
    .bc-desktop-planner--conditions {
      margin: 14px 0 0;
      font-size: 13px;
      color: var(--bc-text-2);
    }
    .bc-desktop-planner--outcome {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }
    .bc-desktop-planner--totals {
      display: flex;
      flex-wrap: wrap;
      gap: 12px 32px;
    }
    .bc-desktop-planner--total {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .bc-desktop-planner--total-label {
      font-size: 13px;
      color: var(--bc-text-2);
    }
    .bc-desktop-planner--total-value {
      font-family: var(--bc-title-font);
      font-size: 24px;
      font-weight: 500;
      color: var(--bc-text);
    }
    .bc-desktop-planner--card {
      padding: 16px 20px;
      border-radius: 16px;
      background: var(--bc-surface);
    }
    .bc-desktop-planner--profile {
      display: block;
      width: 100%;
    }
    .bc-desktop-planner--grid {
      stroke: var(--bc-separator);
      stroke-width: 1;
    }
    .bc-desktop-planner--axis {
      font-size: 11px;
      fill: var(--bc-text-2);
    }
    .bc-desktop-planner--line {
      fill: none;
      stroke: var(--bc-desktop-selected-ink);
      stroke-width: 1.5;
    }
    .bc-desktop-planner--gas-0 {
      fill: var(--bc-gas-helium);
      background: var(--bc-gas-helium);
    }
    .bc-desktop-planner--gas-1 {
      fill: var(--bc-gas-topup);
      background: var(--bc-gas-topup);
    }
    .bc-desktop-planner--gas-2 {
      fill: var(--bc-gas-oxygen);
      background: var(--bc-gas-oxygen);
    }
    .bc-desktop-planner--gas-3 {
      fill: var(--bc-text-2);
      background: var(--bc-text-2);
    }
    .bc-desktop-planner--legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
      font-size: 13px;
      color: var(--bc-text-2);
      & li {
        display: flex;
        align-items: center;
        gap: 6px;
      }
    }
    .bc-desktop-planner--swatch {
      width: 10px;
      height: 10px;
      border-radius: 5px;
    }
    .bc-desktop-planner--table {
      width: 100%;
      border-collapse: collapse;
      font-size: 15px;
      & th {
        padding: 6px 12px 8px;
        border-bottom: 1px solid var(--bc-separator);
        font-size: 13px;
        font-weight: 500;
        text-align: left;
        color: var(--bc-text-2);
      }
      & td {
        padding: 9px 12px;
        color: var(--bc-text);
      }
    }
    .bc-desktop-planner--num {
      text-align: right !important;
    }
    .bc-desktop-planner--no-stop {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      color: var(--bc-status-ok);
    }
    .bc-desktop-planner--note {
      margin: 0;
      font-size: 12px;
      color: var(--bc-text-2);
    }
    .bc-desktop-planner--error {
      margin: 0;
      padding: 10px 14px;
      border-radius: 12px;
      background: var(--bc-alarm-tint);
      font-size: 14px;
      color: var(--bc-text);
    }


    /* Mouse: the Material 3 hover layer, 8 % of the content colour over the background. */
    @media (hover: hover) and (pointer: fine) {
      .bc-desktop-planner--filled {
        transition: box-shadow 120ms linear;
        &:hover:not(:disabled) {
          box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
        }
      }
      .bc-desktop-planner--add:hover {
        text-decoration: underline;
      }
    }


    /* Mouse: the Material 3 hover layer, 8 % of the content colour over the background. */
    @media (hover: hover) and (pointer: fine) {
      .bc-desktop-planner--remove {
        transition: box-shadow 120ms linear;
        &:not(:disabled):hover {
          box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
        }
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-desktop-planner--remove {
        transition: none;
      }
    }
  }
</style>
