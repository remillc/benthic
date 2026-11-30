<script>
  // @ts-check
  // Edit a dive (docs/mockups/android-edition.dc.html; spec, section 4, "Dive
  // editor, same fields as Subsurface desktop"): every field Subsurface's
  // desktop app edits for one dive (tabs Notes, Information and Equipment,
  // and "Mark invalid"), in white cards, always open. The number changes only
  // through "Renuméroter la plongée" (it shifts other dives); duration and
  // maximum depth are shown, measured by the dive computer. Only the fields
  // whose text changed are sent; Save applies one undoable step, saves
  // locally and closes; Undo is offered.
  import { onMount, tick } from 'svelte';
  import { currentDiveId, liveDiveId, onDiveIdsRenumbered } from '../lib/dive-ids.js';
  import { Page, Navbar, Link, Popup, View, f7 } from 'framework7-svelte';
  import { showSnackbar } from '../lib/snackbar.js';
  import { BenthicCore } from 'benthic-core';
  import Icon from '../components/Icon.svelte';
  import ChoiceRow from '../components/ChoiceRow.svelte';
  import TextField from '../components/TextField.svelte';
  import SelectField from '../components/SelectField.svelte';
  import ButtonField from '../components/ButtonField.svelte';
  import ChipsField from '../components/ChipsField.svelte';
  import ComboField from '../components/ComboField.svelte';
  import CylinderCard from '../components/CylinderCard.svelte';
  import CylinderSheet from '../components/CylinderSheet.svelte';
  import GaugeSheet from '../components/GaugeSheet.svelte';
  import CylinderDeleteDialog from '../components/CylinderDeleteDialog.svelte';
  import GasSummary from '../components/GasSummary.svelte';
  import { rebreatherLayout, rebreatherSummaryLabel } from '../lib/rebreather-gas.js';
  import { cylinderListed, fillLevels, unusedShown } from '../lib/gas-summary.js';
  import { gaugeCameraAvailable, runGaugeCamera } from '../lib/gauge-photo.js';
  import { readGauges } from '../lib/gauge-reading.js';
  import StarsInput from '../components/StarsInput.svelte';
  import Stars from '../components/Stars.svelte';
  import { conditionsMean, roundHalfUp1 } from '../lib/conditions.js';
  import { useKey } from '../lib/cylinder-use.js';
  import WheelDialog from '../components/WheelDialog.svelte';
  import DatePickerDialog from '../components/DatePickerDialog.svelte';
  import TimePickerDialog from '../components/TimePickerDialog.svelte';
  import { logbookValues } from '../lib/people.js';
  import { logbook, saveDiveChanges, tripChange } from '../lib/logbook.svelte.js';
  import { siteChange } from '../lib/sites.svelte.js';
  import { chooseSite } from '../lib/site-choice.js';
  import { settings } from '../lib/settings.svelte.js';
  import { layout, ios, navWidth } from '../lib/layout.svelte.js';
  import { offerUndo } from '../lib/undo.js';
  import { parseNumber } from '../lib/filter.svelte.js';
  import { WATER_TYPES, waterTypeName, waterTypeOfSalinity } from '../lib/tools.js';
  import { formatCylinderSize, formatDepth, formatDate, formatMinSec, formatNumber, formatPressure, formatWeight, currentLocale } from '../lib/format.js';
  const locale = $derived(currentLocale());
  import { canMove, dropIndex, gasName, moveItem, OTHER_TYPE, pressureUsed, typeHelper } from '../lib/cylinder-card.js';
  import { deletionOutcome, fillRatio, gasChangeMoments, typeLine } from '../lib/gas-group.js';
  import { t, tIfExists } from '../lib/i18n.js';
  import LeaveGuard from '../components/LeaveGuard.svelte';
  import DiveGearTop from '../components/DiveGearTop.svelte';
  import DiveGearOther from '../components/DiveGearOther.svelte';
  import RenameComputerDialog from '../components/RenameComputerDialog.svelte';
  import { isRelease } from '../lib/edition.js';
  import { loadInventory, change as changeInventory, equipmentOf, syncSuitPieces } from '../lib/inventory.svelte.js';
  import { coreIdOfParam } from '../lib/dive-id.js';
  import { cloneEquipment, diveKeyOf, emptyEquipment, sameEquipment } from '../lib/inventory.js';
  import ButtonGroup from '../components/ButtonGroup.svelte';
  import { benthicPlusSubscriber } from '../lib/benthic-plus-state.svelte.js';
  import { FEEDBACK_CHOICES, feedbackOf, isFeedbackTag, toggleFeedback, visibleTags, withFeedback } from '../lib/weight-feedback.js';
  import { cylinderTypeLabel } from '../lib/cylinder-types.js';
  import { cylinderKey, isMostRecent, matches, mostRecentFirst, showSuggestion, suggestWeight } from '../lib/weight-suggestion.js';

  /** @type {{ f7route: { params: { id: string } }, f7router: any }} */
  let { f7route, f7router } = $props();

  // On a tablet the route opens this screen as a popup (App.svelte): an iPad
  // sheet of 780 px in two columns, or an Android pane beside the rail. The
  // fields and the behaviour are the same as full screen on a phone.
  const sheet = layout.rail;
  const leave = () => (sheet ? f7.popup.close() : f7router.back());
  // iOS: 780 x 740 centred; Android: the content pane, 16 px from the edges.
  const sheetStyle = ios
    ? '--f7-popup-tablet-width: min(780px, calc(100vw - 48px)); --f7-popup-tablet-height: min(740px, calc(100vh - 48px));'
    : `--f7-popup-tablet-width: calc(100vw - ${navWidth}px - 32px); --f7-popup-tablet-height: calc(100vh - 32px); left: calc(50% + ${navWidth / 2}px);`;

  /** @type {import('benthic-core').DiveDetail|null} */
  let dive = $state(null);
  // Release edition (task 2026-11-17-267): what this dive used from the equipment inventory, edited here and
  // saved with the dive; and the computer being renamed.
  let equipment = $state(emptyEquipment());
  let initialEquipment = emptyEquipment();
  /** @type {{ model: string, serial: string, nickname: string }|null} */
  let renaming = $state(null);
  let failed = $state(false);
  let saving = $state(false);
  const prefs = $derived(logbook.prefs);

  const MBAR_PER_PSI = 68.9476;
  const ML_PER_CUFT = 28316.8466;
  const G_PER_LB = 453.59237;
  const MODES = ['OC', 'CCR', 'PSCR', 'Freedive'];
  const USES = ['OC-gas', 'diluent', 'oxygen', 'not used'];

  // --- Units: a stored value as the text of a field, and back ---------------
  const feet = $derived(prefs.length === 'ft');
  const psi = $derived(prefs.pressure === 'psi');
  const cuft = $derived(prefs.volume === 'cuft');
  const fahrenheit = $derived(prefs.temperature === 'F');
  const pounds = $derived(prefs.weight === 'lbs');
  /** A number as typed back: no thousands separator. @param {number} v @param {number} [decimals] */
  const show = (v, decimals = 0) => new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: decimals }).format(v);
  /** @param {number} mm */
  const depthText = (mm) => (mm ? show(feet ? mm / 304.8 : mm / 1000, feet ? 0 : 1) : '');
  /** @param {number} v */
  const depthMm = (v) => Math.round(feet ? v * 304.8 : v * 1000);
  /** @param {number} mbar */
  const pressureText = (mbar) => (mbar ? show(psi ? mbar / MBAR_PER_PSI : mbar / 1000) : '');
  /** @param {number} v */
  const pressureMbar = (v) => Math.round(psi ? v * MBAR_PER_PSI : v * 1000);
  /** @param {number} mk */
  const temperatureText = (mk) => {
    if (!mk) return '';
    const c = mk / 1000 - 273.15;
    return show(fahrenheit ? (c * 9) / 5 + 32 : c, 1);
  };
  /** @param {number} v */
  const temperatureMk = (v) => Math.round(((fahrenheit ? ((v - 32) * 5) / 9 : v) + 273.15) * 1000);
  /** @param {number} grams */
  const weightText = (grams) => (grams ? show(pounds ? grams / G_PER_LB : grams / 1000, 1) : '');
  /** @param {number} v */
  const weightGrams = (v) => Math.round(pounds ? v * G_PER_LB : v * 1000);
  /** Size: litres of water, or in cubic feet the gas at working pressure (Subsurface). @param {number} ml @param {number} wpMbar */
  const sizeText = (ml, wpMbar) => {
    if (!ml) return '';
    if (!cuft) return show(ml / 1000, 1);
    return show(wpMbar ? (ml * (wpMbar / 1000 / 1.01325)) / ML_PER_CUFT : ml / ML_PER_CUFT, 1);
  };
  /** @param {number} v @param {number} wpMbar */
  const sizeMl = (v, wpMbar) => Math.round(!cuft ? v * 1000 : wpMbar ? (v * ML_PER_CUFT) / (wpMbar / 1000 / 1.01325) : v * ML_PER_CUFT);

  const depthUnitText = $derived(feet ? t('units.feet') : t('units.meters'));
  const pressureUnitText = $derived(psi ? t('units.psi') : t('units.bar'));
  const volumeUnitText = $derived(cuft ? t('units.cubicFeet') : t('units.liters'));
  const temperatureUnitText = $derived(fahrenheit ? t('units.fahrenheit') : t('units.celsius'));
  const weightUnitText = $derived(pounds ? t('units.pounds') : t('units.kilograms'));

  // --- Edited values, as texts ------------------------------------------------
  /** @type {Record<string, string>} */
  let f = $state({});
  /** The texts as opened: a field is sent only when its text changed. */
  /** @type {Record<string, string>} */
  let initial = {};
  let date = $state({ year: 2000, month: 0, day: 1, hour: 0, minute: 0, second: 0 });
  let initialDate = '';
  /** @type {string[]} */
  let guides = $state([]);
  /** @type {string[]} */
  let buddies = $state([]);
  /** @type {string[]} */
  let tags = $state([]);
  /** "Ce lest était": a tag of the dive, not a chip (lib/weight-feedback.js). @type {import('../lib/weight-feedback.js').WeightFeedback|''} */
  let feedback = $state('');
  /** Site and trip, as typed or chosen; a new name creates a site or a trip on Save. */
  let siteName = $state('');
  /** The site chosen on « Choisir un site »: saved as is, even when another site has the same name. */
  let siteUuid = $state(0);
  let tripName = $state('');
  /** @type {Record<string, number>} */
  let stars = $state({ rating: 0, visibility: 0, current: 0, wavesize: 0, surge: 0, chill: 0 });
  let invalid = $state(false);

  /**
   * One cylinder of the editor: its index in the dive (-1 for a new one), its
   * texts and those it opened with; `key` identifies its card while the cards
   * are reordered, `custom` shows the Size and Working pressure fields (a
   * cylinder outside the table of types, "Other…").
   * @typedef {{ key: number, index: number, protected: boolean, used: boolean, custom: boolean, f: Record<string, string>, initial: Record<string, string> }} EditedCylinder
   */
  /** @type {EditedCylinder[]} */
  let cylinders = $state([]);
  let cylinderKeys = 0;
  /** @param {number} index @param {boolean} isProtected @param {Record<string, string>} texts @param {boolean} [used] the core's rule, at load; a new cylinder counts as used @returns {EditedCylinder} */
  const editedCylinder = (index, isProtected, texts, used = true) => ({
    key: cylinderKeys++,
    index,
    protected: isProtected,
    used,
    custom: !texts.description && !!texts.size,
    f: { ...texts },
    initial: texts,
  });
  /** Each weight: its location, its text, and the grams and text it opened with (kept exactly when the text is unchanged). @type {{ description: string, weight: string, grams0: number, text0: string }[]} */
  let weights = $state([]);
  let initialWeights = '';

  let known = $state({ guide: /** @type {string[]} */ ([]), buddy: /** @type {string[]} */ ([]), tag: /** @type {string[]} */ ([]), suit: /** @type {string[]} */ ([]) });
  /** @type {import('benthic-core').SiteSummary[]} */
  let sites = $state([]);
  /** Cylinder types (Settings, Bouteilles): name, size, working pressure. */
  let cylinderTypes = $state(/** @type {{ name: string, ml: number, workingPressureMbar: number }[]} */ ([]));
  /** Weight types, each with the weight last used for it (Subsurface's ws_info table). */
  let weightTypes = $state(/** @type {{ name: string, grams: number }[]} */ ([]));

  /** @type {'date'|'time'|null} */
  let dialog = $state(null);

  /** @param {import('benthic-core').Cylinder} c */
  function cylinderTexts(c) {
    return {
      description: c.description,
      use: c.use,
      size: sizeText(c.sizeMl, c.workingPressureMbar),
      workingPressure: pressureText(c.workingPressureMbar),
      start: pressureText(c.startMbar),
      end: pressureText(c.endMbar),
      o2: show(c.o2Permille ? c.o2Permille / 10 : 21, 1),
      he: show(c.hePermille / 10, 1),
      depth: depthText(c.depthMm),
    };
  }

  // The core read the log again while this form is open (a change from another device): the form keeps what was typed and
  // saves against the dive's new id; a dive deleted on the other device closes the form.
  onMount(() =>
    onDiveIdsRenumbered(() => {
      if (!dive) return;
      const now = currentDiveId(dive.id);
      if (now === dive.id) return;
      if (now === null) {
        toast(t('detail.deletedElsewhere'));
        leave();
        return;
      }
      dive = { ...dive, id: now };
    }),
  );

  onMount(async () => {
    try {
      const d = await BenthicCore.getDive({ id: liveDiveId(coreIdOfParam(f7route.params.id)) });
      // Release edition: the inventory is read before the form shows (it awaits).
      if (isRelease) {
        await loadInventory();
        equipment = equipmentOf(d);
        initialEquipment = cloneEquipment(equipment);
      }
      dive = d;
      const [y, mo, da, h, mi, se] = d.date.split(/[-T:]/).map(Number);
      date = { year: y, month: mo - 1, day: da, hour: h, minute: mi, second: se || 0 };
      initialDate = d.date.slice(0, 19);
      initial = {
        notes: d.notes,
        suit: d.suit,
        divemode: d.divemode,
        air: temperatureText(d.airTempMk),
        water: temperatureText(d.waterTempMk),
        waterType: d.userSalinity ? waterTypeOfSalinity(d.userSalinity) : '',
        atm: d.surfacePressureMbar ? String(d.surfacePressureMbar) : '',
      };
      f = { ...initial };
      siteName = d.site;
      tripName = d.trip?.location ?? '';
      guides = [...d.guides];
      buddies = [...d.buddies];
      tags = visibleTags(d.tags);
      feedback = feedbackOf(d.tags);
      stars = {
        rating: d.rating,
        visibility: d.visibility,
        current: d.conditions?.current ?? 0,
        wavesize: d.conditions?.wavesize ?? 0,
        surge: d.conditions?.surge ?? 0,
        chill: d.conditions?.chill ?? 0,
      };
      invalid = d.invalid;
      cylinders = d.cylinders.map((c, index) => editedCylinder(index, c.protected, cylinderTexts(c), c.used));
      weights = d.weights.map((w) => ({ description: w.description, weight: weightText(w.grams), grams0: w.grams, text0: weightText(w.grams) }));
      initialWeights = JSON.stringify(weights);
      const [guide, buddy, tag, suitList] = await Promise.all([logbookValues('guide'), logbookValues('buddy'), logbookValues('tag'), logbookValues('suit')]);
      known = { guide, buddy, tag, suit: suitList };
    } catch (e) {
      console.error('Edit dive', e);
      failed = true;
    }
    BenthicCore.siteQuery({ kind: 'list' })
      .then((/** @type {import('benthic-core').SiteSummary[]} */ list) => {
        sites = list;
      })
      .catch((/** @type {unknown} */ e) => console.error('Sites', e));
    BenthicCore.toolQuery({ kind: 'cylinders' })
      .then((/** @type {import('benthic-core').GasCylinderTypes} */ list) => (cylinderTypes = list.types))
      .catch((/** @type {unknown} */ e) => console.error('Cylinder types', e));
    BenthicCore.toolQuery({ kind: 'weights' })
      .then((/** @type {{ types: { name: string, grams: number }[] }} */ list) => (weightTypes = list.types))
      .catch((/** @type {unknown} */ e) => console.error('Weight types', e));
  });

  // --- Suggested weight (task 2026-11-13-99) -----------------------------------
  /** Dives read for the rule, by identifier; a dive is read once. @type {Map<number, import('../lib/weight-suggestion.js').WeightSource>} */
  const sourceCache = new Map();
  /** The dives read so far, most recent first. @type {import('../lib/weight-suggestion.js').WeightSource[]} */
  let sources = $state([]);
  /** The dive as the rule sees it now: the form, not only the saved dive. */
  const ruleDive = $derived({
    id: /** @type {import('benthic-core').DiveDetail|null} */ (dive)?.id ?? -1,
    suit: f.suit ?? '',
    waterType: f.waterType || /** @type {import('benthic-core').DiveDetail|null} */ (dive)?.waterType || '',
    // Capacity, not name: the saved size while the size fields are untouched, else the typed size.
    cylinders: cylinders.map((c) => {
      const saved = c.index >= 0 ? /** @type {import('benthic-core').DiveDetail|null} */ (dive)?.cylinders[c.index] : undefined;
      if (saved && c.f.size === c.initial.size && c.f.workingPressure === c.initial.workingPressure) return { sizeMl: saved.sizeMl };
      const size = parseNumber(c.f.size ?? '');
      const wp = c.f.workingPressure?.trim() ? pressureMbar(parseNumber(c.f.workingPressure)) : 0;
      return { sizeMl: c.f.size?.trim() && Number.isFinite(size) ? sizeMl(size, wp) : 0 };
    }),
  });
  const ruleKey = $derived(`${ruleDive.suit}|${ruleDive.waterType}|${cylinderKey(ruleDive.cylinders)}`);
  const SCAN_LIMIT = 300;

  /** The dives that can match, most recent first, read until one matches. @param {string} key */
  async function scanSources(key) {
    if (!dive) return;
    const current = ruleDive;
    const here = dive.id;
    /** @type {Set<number>|null} */
    let ids = null;
    if (current.suit.trim()) {
      try {
        const found = await BenthicCore.filterQuery({ kind: 'dives', rules: [{ type: 'suit', stringMode: 'exact', data: `${current.suit}\n` }] });
        ids = new Set(found);
      } catch (e) {
        console.error('Weight suggestion', e);
      }
    }
    const list = logbook.dives.filter((d) => d.id !== here && (!ids || ids.has(d.id))).sort(mostRecentFirst).slice(0, SCAN_LIMIT);
    /** @type {import('../lib/weight-suggestion.js').WeightSource[]} */
    const read = [];
    for (let i = 0; i < list.length; i += 6) {
      const chunk = await Promise.all(
        list.slice(i, i + 6).map(async (d) => {
          let source = sourceCache.get(d.id);
          if (!source) {
            try {
              const detail = await BenthicCore.getDive({ id: d.id });
              source = { id: d.id, number: d.number, date: detail.date, suit: detail.suit ?? '', waterType: detail.waterType ?? '', cylinders: detail.cylinders, tags: detail.tags, weights: detail.weights };
              sourceCache.set(d.id, source);
            } catch (e) {
              console.error('Weight suggestion', e);
            }
          }
          return source;
        }),
      );
      for (const source of chunk) if (source) read.push(source);
      if (key !== ruleKey) return; // the form moved on: a newer scan follows
      if (read.some((d) => matches(d, current))) break;
    }
    if (key === ruleKey) sources = read;
  }

  /** Only the most recent dive of the logbook gets a suggestion (task 2026-11-14-145). */
  const suggestionAllowed = $derived(!!dive && isMostRecent(dive.id, logbook.dives));

  // One scan after each pause in the suit, water type or cylinder sizes.
  $effect(() => {
    const key = ruleKey;
    if (!dive || !suggestionAllowed) return;
    const timer = setTimeout(() => scanSources(key), 300);
    return () => clearTimeout(timer);
  });

  const suggestion = $derived(suggestWeight(ruleDive, sources, prefs.weight, benthicPlusSubscriber()));
  /** The dive's total weight now, in grams. */
  const weightsNow = $derived(weights.reduce((sum, w) => sum + (Number.isFinite(gramsOf(w)) ? gramsOf(w) : 0), 0));
  const suggestionShown = $derived(suggestionAllowed && showSuggestion(suggestion, weightsNow, prefs.weight));
  const suggestionTexts = $derived(
    suggestion ? { weight: formatWeight(suggestion.grams, prefs), date: formatDate(suggestion.from.date) } : { weight: '', date: '' },
  );

  /** "Utiliser": the earlier dive's weights, adjusted, replace this dive's weights. */
  function useSuggestion() {
    if (!suggestion) return;
    weights = suggestion.weights.map((w) => ({ description: w.description, weight: weightText(w.grams), grams0: w.grams, text0: weightText(w.grams) }));
  }

  // --- Date and time ---------------------------------------------------------
  const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
  const daysIn = (/** @type {number} */ y, /** @type {number} */ m) => new Date(y, m + 1, 0).getDate();
  const isoDate = $derived(
    `${date.year}-${two(date.month + 1)}-${two(Math.min(date.day, daysIn(date.year, date.month)))}T${two(date.hour)}:${two(date.minute)}:${two(date.second)}`,
  );
  const dateText = $derived(formatDate(isoDate));
  const timeText = $derived(new Date(2000, 0, 1, date.hour, date.minute).toLocaleTimeString(locale, { timeStyle: 'short' }));
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear + 2 - 1950 }, (_, i) => 1950 + i);
  const monthNames = $derived(Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleDateString(locale, { month: 'short' })));
  const dateWheels = $derived([
    { label: t('newDive.day'), values: Array.from({ length: 31 }, (_, i) => String(i + 1)), index: date.day - 1, defaultIndex: date.day - 1 },
    { label: t('newDive.month'), values: monthNames, index: date.month, defaultIndex: date.month },
    { label: t('newDive.year'), values: years.map(String), index: Math.max(0, years.indexOf(date.year)), defaultIndex: Math.max(0, years.indexOf(date.year)) },
  ]);
  const timeWheels = $derived([
    { label: t('newDive.hour'), values: Array.from({ length: 24 }, (_, i) => two(i)), index: date.hour, defaultIndex: date.hour },
    { label: t('newDive.minute'), values: Array.from({ length: 60 }, (_, i) => two(i)), index: date.minute, defaultIndex: date.minute },
  ]);

  // --- Choices -------------------------------------------------------------------
  /** @param {string} mode */
  const formatDiveMode = (mode) => tIfExists(`detail.modes.${mode}`) ?? mode;
  const modeOptions = $derived(MODES.map((m) => ({ value: m, label: tIfExists(`detail.modes.${m}`) ?? m })));
  const useOptions = $derived(USES.map((u) => ({ value: u, label: t(useKey(u, f.divemode)) })));
  const waterOptions = $derived([{ value: '', label: t('edit.notSet') }, ...WATER_TYPES.map((w) => ({ value: w.id, label: waterTypeName(w.id) }))]);
  /** The cylinder types, with this cylinder's own when it is not among them. @param {string} own */
  const cylinderTypeOptions = (own) => {
    const list = cylinderTypes.map((c) => ({ value: c.name, label: cylinderTypeLabel(c.name) }));
    if (own && !list.some((o) => o.value === own)) list.unshift({ value: own, label: cylinderTypeLabel(own) });
    if (!own) list.unshift({ value: '', label: t('edit.noType') });
    list.push({ value: OTHER_TYPE, label: t('edit.otherType') });
    return list;
  };
  /** A weight location's name, translated when it is one of Subsurface's. @param {string} name */
  const placeName = (name) => (name ? (tIfExists(`detail.weightPlaces.${name}`) ?? name) : t('detail.weightPlaces.unknown'));
  /** The weight locations, with this weight's own when it is not among them. @param {string} own */
  const placeOptions = (own) => {
    const list = weightTypes.map((w) => ({ value: w.name, label: placeName(w.name) }));
    if (!list.some((o) => o.value === own)) list.unshift({ value: own, label: placeName(own) });
    return list;
  };
  /** The logbook's trips, by location (the first one of each name). */
  const trips = $derived.by(() => {
    /** @type {Map<string, number>} */
    const byName = new Map();
    for (const d of logbook.dives) if (d.trip?.location && !byName.has(d.trip.location)) byName.set(d.trip.location, d.trip.id);
    return byName;
  });
  /** The computer chosen as the main one, by its place in the dive; 0: unchanged. */
  let mainComputer = $state(0);

  /** "Nouveau voyage" in the list of trips: its name is asked below. */
  const NEW_TRIP = '\u0000new';
  let newTripName = $state('');
  const tripOptions = $derived([
    { value: '', label: t('edit.tripNone') },
    ...[...trips.keys()].map((name) => ({ value: name, label: name })),
    { value: NEW_TRIP, label: t('edit.tripNew') },
  ]);

  /**
   * A weight location chosen: the weight last used for it fills the weight,
   * as Subsurface's WSInfoDelegate does (when one is known).
   * @param {number} i @param {string} name
   */
  function choosePlace(i, name) {
    weights[i].description = name;
    const grams = weightTypes.find((w) => w.name === name)?.grams ?? 0;
    if (grams > 0) weights[i].weight = weightText(grams);
  }

  /** A cylinder type chosen: its size and working pressure, as EditCylinder (TYPE). @param {EditedCylinder} c @param {string} name */
  function chooseCylinderType(c, name) {
    if (name === OTHER_TYPE) {
      // A cylinder outside the table: no type name, the size and pressure are typed.
      c.custom = true;
      c.f.description = '';
      return;
    }
    c.custom = false;
    c.f.description = name;
    const type = cylinderTypes.find((x) => x.name === name);
    if (!type) return;
    c.f.workingPressure = pressureText(type.workingPressureMbar);
    c.f.size = sizeText(type.ml, type.workingPressureMbar);
  }

  /**
   * A cylinder of Settings for a rebreather dive, unless the dive already has it.
   * @param {string} use @param {string} name @param {number} o2
   */
  function addConfiguredCylinder(use, name, o2) {
    if (!name || cylinders.some((c) => c.f.use === use && c.f.description === name)) return;
    const texts = { description: name, use, size: '', workingPressure: '', start: '', end: '', o2: show(o2), he: show(0), depth: '' };
    cylinders.push(editedCylinder(-1, false, texts));
    chooseCylinderType(cylinders[cylinders.length - 1], name);
  }

  /** The dive becomes a rebreather dive: its cylinders from Settings. @param {string} mode */
  function modeChanged(mode) {
    if (mode !== 'CCR' && mode !== 'PSCR') return;
    addConfiguredCylinder('diluent', settings.defaultDiluent, 21);
    addConfiguredCylinder('oxygen', settings.defaultOxygen, 100);
    for (const name of settings.defaultBailout) addConfiguredCylinder('OC-gas', name, 21);
  }

  /** The starting mix of a use; the diver can still change it. @param {EditedCylinder} c @param {string} use */
  function useChanged(c, use) {
    if (use !== 'oxygen' && use !== 'diluent') return;
    c.f.o2 = show(use === 'oxygen' ? 100 : 21);
    c.f.he = show(0);
  }

  /** The switch depth only applies to open-circuit and bailout cylinders. @param {EditedCylinder} c */
  const hasSwitchDepth = (c) => !(f.divemode === 'CCR' && (c.f.use === 'diluent' || c.f.use === 'oxygen'));

  function addCylinder() {
    const texts = { description: '', use: 'OC-gas', size: '', workingPressure: '', start: '', end: '', o2: show(21), he: show(0), depth: '' };
    cylinders.push(editedCylinder(-1, false, texts));
  }

  /** MOD of a cylinder's mix at the bottom ppO₂ of 1.6 bar, in the dive's water. @param {EditedCylinder} c */
  function modText(c) {
    const o2 = parseNumber(c.f.o2);
    if (!(o2 > 0)) return '';
    const salinity = dive?.userSalinity || 10300;
    const surface = (dive?.surfacePressureMbar || 1013) / 1000;
    // Pressure difference in Pa over ρg (ρ in kg/m³: salinity / 10), in mm.
    const mm = ((1.6 / (o2 / 100) - surface) * 1e8) / ((salinity / 10) * 9.80665);
    if (!(mm > 0)) return '';
    return t('edit.mod', { depth: `${depthText(mm)} ${depthUnitText}`, po2: formatNumber(1.6, 1) });
  }

  // --- Cylinder cards: values, gas name, reordering ---------------------------
  const gasWords = $derived({ air: t('edit.gasName.air'), oxygen: t('edit.gasName.oxygen'), nitrox: t('edit.gasName.nitrox'), trimix: t('edit.gasName.trimix') });

  /**
   * What a card shows, from its texts: the gas, the size and working pressure
   * (the type's, or the cylinder's own when they differ from it: never
   * overwritten), the pressure used.
   * @param {EditedCylinder} c
   */
  function cylinderValues(c) {
    const o2 = Math.round((parseNumber(c.f.o2) || 21) * 10);
    const he = Math.round((parseNumber(c.f.he) || 0) * 10);
    const workingPressureMbar = c.f.workingPressure.trim() ? pressureMbar(parseNumber(c.f.workingPressure)) : 0;
    const sizeMlValue = c.f.size.trim() ? sizeMl(parseNumber(c.f.size), workingPressureMbar) : 0;
    const start = c.f.start.trim() ? pressureMbar(parseNumber(c.f.start)) : 0;
    const end = c.f.end.trim() ? pressureMbar(parseNumber(c.f.end)) : 0;
    return { o2, he, sizeMl: sizeMlValue, workingPressureMbar, startMbar: start, endMbar: end, used: pressureUsed(start, end) };
  }

  /** What the screen reader says after a card moved. */
  let moved = $state('');

  // --- The Gas group: summary, Gas page, cylinder sheet, deletion -------------------
  /** The Gas page (every cylinder and the gas changes) replaces the form until ← or Back. */
  let gasPage = $state(false);
  /** The cylinder shown in its sheet, and the one asked about in the delete dialog, by key. */
  // --- Reading a pressure from a photo (lib/gauge-photo.js, components/GaugeSheet.svelte) ---
  /** The result of the gauge camera waiting for the diver's check. @type {{ field: 'start'|'end', key: number, readings: { text: string, x: number }[], thumbnail: string }|null} */
  let gaugeResult = $state(null);
  let gaugeOpen = false;

  /**
   * What the recognised text blocks mean as pressures.
   * @param {import('benthic-core').GaugeTextBlock[]} blocks
   * @param {'bar'|'psi'} userUnit
   */
  const gaugeDecide = (blocks, userUnit) => readGauges(blocks, { userUnit });

  /** @param {number} key @param {'start'|'end'} field */
  function focusPressure(key, field) {
    tick().then(() => /** @type {HTMLInputElement|null} */ (document.querySelector(`[data-bc-pressure="${key}:${field}"] input`))?.focus());
  }

  /**
   * The camera icon of Début or Fin: the full-screen camera, then the result sheet; "Saisir à la main" focuses the field.
   * @param {EditedCylinder} c
   * @param {'start'|'end'} field
   */
  async function readGauge(c, field) {
    if (gaugeOpen) return;
    gaugeOpen = true;
    try {
      const n = cylinders.indexOf(c) + 1;
      const result = await runGaugeCamera({
        field,
        cylinder: t('edit.cylinderTitle', { n }),
        gas: cylinderGas(c),
        userUnit: psi ? 'psi' : 'bar',
        decide: gaugeDecide,
      });
      if (result.action === 'manual') focusPressure(c.key, field);
      else if (result.action === 'photo') {
        gaugeResult = { field, key: c.key, thumbnail: result.thumbnail, readings: result.readings.map((r) => ({ text: pressureText(r.mbar), x: r.x })) };
      }
    } catch (e) {
      console.error('Gauge camera', e);
      focusPressure(c.key, field);
    } finally {
      gaugeOpen = false;
    }
  }

  /** @param {{ target: string, text: string }[]} items */
  function useGaugeReadings(items) {
    const g = gaugeResult;
    gaugeResult = null;
    if (!g) return;
    for (const item of items) {
      const target = cylinders.find((c) => String(c.key) === item.target);
      if (target) target.f[g.field] = item.text;
    }
  }

  function retryGauge() {
    const g = gaugeResult;
    gaugeResult = null;
    const c = g && cylinders.find((x) => x.key === g.key);
    if (g && c) readGauge(c, g.field);
  }

  let sheetKey = $state(/** @type {number|null} */ (null));
  let deleteKey = $state(/** @type {number|null} */ (null));
  let savedScroll = 0;

  /** @param {EditedCylinder} c */
  const cylinderGas = (c) => {
    const own = cylinderValues(c);
    return gasName(own.o2, own.he, gasWords);
  };
  /** @param {EditedCylinder} c */
  const cylinderRatio = (c) => {
    const own = cylinderValues(c);
    return fillRatio(own.endMbar, own.workingPressureMbar, own.startMbar);
  };
  /** The drawn levels: `ratio` is the end level, `startRatio` the start level (pale band). */
  const levelsOf = (/** @type {ReturnType<typeof cylinderValues>} */ own) => {
    const levels = fillLevels(own.startMbar, own.endMbar, own.workingPressureMbar);
    return { ratio: levels.end, startRatio: levels.start, hatched: levels.hatched };
  };
  /** The cylinders listed (task 2026-11-12-56): all, or the core's rule with the setting off. */
  const includeUnused = $derived(prefs.includeUnusedTanks !== false);
  const gasItems = $derived(
    cylinders
      .map((c, i) => {
        const own = cylinderValues(c);
        const unused = unusedShown({ used: c.used, startMbar: own.startMbar, endMbar: own.endMbar });
        return {
          listed: cylinderListed(c, includeUnused),
          key: c.key,
          n: i + 1,
          gas: gasName(own.o2, own.he, gasWords),
          // An unused cylinder without pressure gets no line under it (Christian, 13 November 2026).
          pressure: unused ? (unused.pressureMbar ? formatPressure(unused.pressureMbar, prefs) : '') : own.endMbar ? formatPressure(own.endMbar, prefs) : '',
          ...(unused ? { ratio: 1, startRatio: null, hatched: !unused.pressureMbar } : levelsOf(own)),
          use: c.f.use,
        };
      })
      .filter((item) => item.listed),
  );
  /** A rebreather dive: the gas card draws the unit, as the dive detail does (task 2026-11-13-86). */
  const gasRebreather = $derived.by(() => {
    if (f.divemode !== 'CCR' || gasItems.length === 0) return null;
    const layout = rebreatherLayout(gasItems);
    return {
      ...layout,
      marks: { diluent: t('detail.rebreatherMarks.diluent'), oxygen: t('detail.rebreatherMarks.oxygen'), bailout: t('detail.rebreatherMarks.bailout') },
      label: rebreatherSummaryLabel(gasItems, layout, {
        card: t('edit.gasCcrLabel'),
        diluent: t('edit.gasCcrDiluent'),
        oxygen: t('edit.gasCcrOxygen'),
        and: t('edit.gasCcrAnd'),
        bailout: t('edit.gasCcrBailout'),
        join: t('detail.gasGroupJoin'),
      }),
    };
  });
  const sheetIndex = $derived(sheetKey === null ? -1 : cylinders.findIndex((c) => c.key === sheetKey));
  const deleteIndex = $derived(deleteKey === null ? -1 : cylinders.findIndex((c) => c.key === deleteKey));

  /** @returns {HTMLElement|null} */
  const scroller = () => /** @type {HTMLElement|null} */ (document.querySelector('.bc-edit-dive .page-content'));

  function openGas() {
    savedScroll = scroller()?.scrollTop ?? 0;
    gasPage = true;
    tick().then(() => scroller()?.scrollTo({ top: 0 }));
  }

  function closeGas() {
    gasPage = false;
    sheetKey = null;
    tick().then(() => scroller()?.scrollTo({ top: savedScroll }));
  }

  /** The system Back button closes the Gas page (lib/back-button.js). @param {HTMLElement} node */
  function backClosesGas(node) {
    const cancel = () => closeGas();
    node.addEventListener('bc-cancel', cancel);
    return { destroy: () => node.removeEventListener('bc-cancel', cancel) };
  }

  /** What the delete dialog says about a cylinder: the type and size line, the gas changes that use it. @param {EditedCylinder} c */
  function deleteDetails(c) {
    const own = cylinderValues(c);
    const size = formatCylinderSize(own.sizeMl, own.workingPressureMbar, prefs);
    const moments = gasChangeMoments(dive?.events ?? [], c.index);
    return {
      line: typeLine(c.f.description, typeHelper(size, own.workingPressureMbar), c.f.use ? t(useKey(c.f.use, f.divemode)) : ''),
      moments,
      outcome: deletionOutcome({ protected: c.protected, moments }),
    };
  }

  function confirmDelete() {
    if (deleteIndex >= 0) cylinders.splice(deleteIndex, 1);
    deleteKey = null;
    sheetKey = null;
  }

  /** The card elements, by key. @type {Record<number, HTMLElement>} */
  let cardEls = $state({});

  /** Moves a card one place (the buttons and the arrow keys). @param {number} from @param {-1|1} direction */
  function moveCylinder(from, direction) {
    const to = from + direction;
    if (!canMove(cylinders, from, to)) return;
    const key = cylinders[from].key;
    cylinders = moveItem(cylinders, from, to);
    moved = t('edit.cylinderMoved', { n: from + 1, to: to + 1 });
    // The focus stays on the handle of the card that moved.
    tick().then(() => /** @type {HTMLElement|null|undefined} */ (cardEls[key]?.querySelector('.bc-cylinder-card--handle'))?.focus());
  }

  /**
   * A drag in progress: the dragged card, where it would land, how far the
   * finger moved (the page's scrolling included) and the geometry of the cards
   * when it began.
   * @type {{ key: number, from: number, to: number, dy: number, height: number, centers: number[], scroller: HTMLElement|null, startY: number, startScroll: number, lastY: number, frame: number } | null}
   */
  let drag = $state(null);

  /** The centre line of a card, in the scroller's content. @param {HTMLElement} card @param {HTMLElement|null} scroller */
  const centerOf = (card, scroller) => {
    const r = card.getBoundingClientRect();
    return r.top + r.height / 2 + (scroller?.scrollTop ?? 0);
  };

  /** @param {PointerEvent} event @param {number} from */
  function startDrag(event, from) {
    if (event.button > 0 || drag) return;
    const card = cardEls[cylinders[from].key];
    if (!card || cylinders.length < 2) return;
    event.preventDefault();
    const scroller = /** @type {HTMLElement|null} */ (card.closest('.page-content'));
    const handle = /** @type {HTMLElement} */ (event.currentTarget);
    handle.setPointerCapture(event.pointerId);
    drag = {
      key: cylinders[from].key,
      from,
      to: from,
      dy: 0,
      height: card.offsetHeight + 16,
      centers: cylinders.map((c) => centerOf(cardEls[c.key], scroller)),
      scroller,
      startY: event.clientY,
      startScroll: scroller?.scrollTop ?? 0,
      lastY: event.clientY,
      frame: 0,
    };
    const move = (/** @type {PointerEvent} */ e) => {
      if (drag) drag.lastY = e.clientY;
      follow();
    };
    const end = (/** @type {PointerEvent} */ e) => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
      finishDrag(e.type === 'pointerup');
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    scrollLoop();
  }

  /** The dragged card follows the finger and the others make room. */
  function follow() {
    if (!drag) return;
    const scrolled = (drag.scroller?.scrollTop ?? 0) - drag.startScroll;
    drag.dy = drag.lastY - drag.startY + scrolled;
    let to = dropIndex(drag.centers, drag.from, drag.centers[drag.from] + drag.dy);
    // Never past where the core allows (a new cylinder stays after the others).
    while (to !== drag.from && !canMove(cylinders, drag.from, to)) to += to > drag.from ? -1 : 1;
    drag.to = to;
  }

  /** The page scrolls while a card is held near its top or bottom edge. */
  function scrollLoop() {
    if (!drag) return;
    const scroller = drag.scroller;
    const area = scroller?.getBoundingClientRect();
    if (scroller && area) {
      const edge = 72;
      if (drag.lastY < area.top + edge) scroller.scrollTop -= 10;
      else if (drag.lastY > area.bottom - edge) scroller.scrollTop += 10;
      follow();
    }
    drag.frame = requestAnimationFrame(scrollLoop);
  }

  /** @param {boolean} drop */
  function finishDrag(drop) {
    if (!drag) return;
    cancelAnimationFrame(drag.frame);
    const { from, to } = drag;
    drag = null;
    if (drop && from !== to) {
      cylinders = moveItem(cylinders, from, to);
      moved = t('edit.cylinderMoved', { n: from + 1, to: to + 1 });
    }
  }

  /** The shift of a card while one is dragged. @param {number} i @param {number} key */
  function dragOffset(i, key) {
    if (!drag) return 0;
    if (key === drag.key) return drag.dy;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -drag.height;
    if (drag.to < drag.from && i >= drag.to && i < drag.from) return drag.height;
    return 0;
  }

  // --- Checks and changes ------------------------------------------------------
  /** An optional number: empty, or within [min, max]. @param {string} text @param {number} min @param {number} max */
  const optionalOk = (text, min, max) => !text?.trim() || (parseNumber(text) >= min && parseNumber(text) <= max);
  const bad = $derived.by(() => {
    /** @type {Record<string, boolean>} */
    const b = {};
    b.air = !optionalOk(f.air, fahrenheit ? -40 : -40, fahrenheit ? 140 : 60);
    b.water = !optionalOk(f.water, fahrenheit ? 28 : -2, fahrenheit ? 110 : 45);
    b.atm = !optionalOk(f.atm, 500, 1100);
    return b;
  });
  /** @param {EditedCylinder} c */
  const cylinderBad = (c) => {
    const max = psi ? 7000 : 500;
    return {
      size: !optionalOk(c.f.size, 0, cuft ? 400 : 100),
      workingPressure: !optionalOk(c.f.workingPressure, 0, max),
      start: !optionalOk(c.f.start, 0, max),
      end: !optionalOk(c.f.end, 0, max),
      gas: !optionalOk(c.f.o2, 1, 100) || !optionalOk(c.f.he, 0, 99) || (parseNumber(c.f.o2) || 21) + (parseNumber(c.f.he) || 0) > 100,
      depth: hasSwitchDepth(c) && !optionalOk(c.f.depth, 0, feet ? 1640 : 500),
    };
  };
  const anyBad = $derived(
    Object.values(bad).some(Boolean) ||
      cylinders.some((c) => Object.values(cylinderBad(c)).some(Boolean)) ||
      weights.some((w) => !optionalOk(w.weight, 0, pounds ? 400 : 200)),
  );

  /** A weight in grams: as opened while its text is unchanged. @param {{ weight: string, grams0: number, text0: string }} w */
  const gramsOf = (w) => (w.grams0 >= 0 && w.weight === w.text0 ? w.grams0 : w.weight.trim() ? weightGrams(parseNumber(w.weight)) : 0);
  const sameList = (/** @type {string[]} */ a, /** @type {string[]} */ b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const changed = (/** @type {string} */ key) => (f[key] ?? '') !== (initial[key] ?? '');

  /** The fields that changed, in the core's terms; empty when nothing did. */
  function changes() {
    if (!dive) return {};
    /** @type {Record<string, string|number|string[]>} */
    const out = {};
    if (isoDate !== initialDate) out.date = isoDate;
    if (!sameList(guides, dive.guides)) out.diveguide = [...guides];
    if (!sameList(buddies, dive.buddies)) out.buddies = [...buddies];
    // The three "Ce lest était" tags are kept as they are unless the choice changed.
    if (!sameList(tags, visibleTags(dive.tags)) || feedback !== feedbackOf(dive.tags))
      out.tags = feedback === feedbackOf(dive.tags) ? [...tags, ...dive.tags.filter(isFeedbackTag)] : withFeedback(tags, feedback);
    if (changed('notes')) out.notes = f.notes;
    if (changed('suit')) out.suit = f.suit;
    if (changed('divemode')) out.divemode = f.divemode;
    if (changed('air')) out.airTempMk = f.air.trim() ? temperatureMk(parseNumber(f.air)) : 0;
    if (changed('water')) out.waterTempMk = f.water.trim() ? temperatureMk(parseNumber(f.water)) : 0;
    if (changed('waterType')) out.userSalinity = WATER_TYPES.find((w) => w.id === f.waterType)?.salinity ?? 0;
    if (changed('atm')) out.surfacePressureMbar = f.atm.trim() ? Math.round(parseNumber(f.atm)) : 0;
    const old = { rating: dive.rating, visibility: dive.visibility, ...(dive.conditions ?? {}) };
    for (const key of Object.keys(stars)) if (stars[key] !== (/** @type {Record<string, number>} */ (old)[key] ?? 0)) out[key] = stars[key];
    if (invalid !== dive.invalid) out.invalid = invalid ? 1 : 0;

    if (JSON.stringify(weights) !== initialWeights)
      out.weights = weights.map((w) => JSON.stringify({ description: w.description, grams: gramsOf(w) }));

    const removed = dive.cylinders.length !== cylinders.filter((c) => c.index >= 0).length;
    const cylinderItems = cylinders.map((c) => {
      /** @type {Record<string, string|number>} */
      const item = { index: c.index };
      const all = c.index < 0;
      const ch = (/** @type {string} */ k) => all || (c.f[k] ?? '') !== (c.initial[k] ?? '');
      const wp = c.f.workingPressure.trim() ? pressureMbar(parseNumber(c.f.workingPressure)) : 0;
      if (ch('description')) item.description = c.f.description;
      if (ch('use')) item.use = c.f.use;
      if (ch('size') || ch('workingPressure')) {
        item.sizeMl = c.f.size.trim() ? sizeMl(parseNumber(c.f.size), wp) : 0;
        item.workingPressureMbar = wp;
      }
      if (ch('start')) item.startMbar = c.f.start.trim() ? pressureMbar(parseNumber(c.f.start)) : 0;
      if (ch('end')) item.endMbar = c.f.end.trim() ? pressureMbar(parseNumber(c.f.end)) : 0;
      if (ch('o2') || ch('he')) {
        item.o2Permille = Math.round((parseNumber(c.f.o2) || 21) * 10);
        item.hePermille = Math.round((parseNumber(c.f.he) || 0) * 10);
      }
      if (ch('depth') && hasSwitchDepth(c)) item.depthMm = c.f.depth.trim() ? depthMm(parseNumber(c.f.depth)) : 0;
      return item;
    });
    const reordered = cylinders.filter((c) => c.index >= 0).some((c, i, list) => i > 0 && list[i - 1].index > c.index);
    if (removed || reordered || cylinderItems.some((item) => Object.keys(item).length > 1)) out.cylinders = cylinderItems.map((item) => JSON.stringify(item));
    return out;
  }

  /** The equipment of the inventory differs from what was opened. */
  const equipmentChanged = () => isRelease && !sameEquipment(equipment, initialEquipment);

  /** Something differs from what was opened: the fields, the site, the trip, the main computer. */
  function dirty() {
    if (!dive) return false;
    if (Object.keys(changes()).length || mainComputer > 0 || equipmentChanged()) return true;
    if (siteName.trim() !== dive.site) return true;
    const oldTrip = dive.trip?.location ?? '';
    const tripText = tripName === NEW_TRIP ? newTripName.trim() || oldTrip : tripName.trim();
    return tripText !== oldTrip;
  }
  let guard = /** @type {LeaveGuard|undefined} */ (undefined);

  /** @param {string} text */
  function toast(text) {
    showSnackbar(text);
  }

  async function save() {
    if (!dive || saving) return;
    if (anyBad) {
      toast(t('edit.invalidValue'));
      return;
    }
    const all = changes();
    const siteText = siteName.trim();
    const oldTrip = dive.trip?.location ?? '';
    // A new trip without a name changes nothing.
    const tripText = tripName === NEW_TRIP ? newTripName.trim() || oldTrip : tripName.trim();
    saving = true;
    // Each change is one undoable step, as in Subsurface (a new site:
    // AddDiveSite; the trip: DivesToTrip or CreateTrip, then the location);
    // Undo in the message takes them all back.
    let steps = 0;
    try {
      if (siteText !== dive.site || siteUuid) {
        const same = sites.find((s) => s.name.toLocaleLowerCase() === siteText.toLocaleLowerCase());
        if (!siteText) all.site = 0;
        else if (siteUuid) all.site = siteUuid;
        else if (same) all.site = same.uuid;
        else {
          const created = await siteChange({ action: 'create', value: siteText });
          steps++;
          all.site = created.site?.uuid ?? 0;
        }
      }
      if (Object.keys(all).length) {
        await saveDiveChanges(dive.id, all);
        steps++;
      }
      // Subsurface's "Move dive computer to front": its own undoable step.
      if (mainComputer) {
        await saveDiveChanges(dive.id, { mainComputer });
        steps++;
      }
      if (tripText !== oldTrip) {
        const existing = trips.get(tripText);
        if (!tripText) {
          if (dive.trip) {
            await tripChange({ action: 'remove', diveIds: [dive.id] });
            steps++;
          }
        } else if (existing !== undefined) {
          await tripChange({ action: 'add', tripId: existing, diveIds: [dive.id] });
          steps++;
        } else {
          const created = await tripChange({ action: 'create', diveIds: [dive.id] });
          steps++;
          const tripId = created.trip?.tripId;
          if (tripId) {
            await tripChange({ action: 'location', tripId, value: tripText });
            steps++;
          }
        }
      }
      // The inventory's side: this dive's pieces, under its Benthic id (the key never changes with the start time; a dive with no id yet is keyed by its start and re-keyed).
      let equipmentSaved = false;
      if (equipmentChanged()) {
        const from = diveKeyOf({ date: initialDate, benthicId: dive?.benthicId });
        const to = diveKeyOf({ date: isoDate, benthicId: dive?.benthicId });
        await changeInventory(async (inv) => {
          await inv.rekeyDive(from, to);
          await inv.saveDiveEquipment(to, equipment);
        });
        equipmentSaved = true;
      } else if (isRelease && isoDate !== initialDate) {
        await changeInventory((inv) => inv.rekeyDive(diveKeyOf({ date: initialDate, benthicId: dive?.benthicId }), diveKeyOf({ date: isoDate, benthicId: dive?.benthicId })));
      }
      // A new suit text becomes a piece (Benthic+).
      if (isRelease && changed('suit')) syncSuitPieces().catch(() => {});
      leave();
      if (steps) offerUndo(t('edit.saved'), undefined, 6000, steps);
      else if (equipmentSaved) toast(t('edit.saved'));
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Save dive', code);
      toast(
        code.startsWith('INVENTORY_READ_ONLY') ? t('gear.inventory.readOnlyRefused') : code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : code.startsWith('CYLINDER_IN_USE') ? t('edit.cylinderInUse') : t('edit.failed'),
      );
    } finally {
      saving = false;
    }
  }

  const starFields = $derived(
    ['visibility', 'current', ...(settings.extraConditions ? ['wavesize', 'surge', 'chill'] : [])].map((key) => ({
      key,
      name: t(`detail.conditionNames.${key}`),
    })),
  );

  // "Conditions" collapsed by default (task 2026-11-11-44): its header sums it
  // up with the water temperature and the average of the ratings that are set.
  let conditionsOpen = $state(false);
  const conditionsAvg = $derived(conditionsMean(starFields.map((field) => stars[field.key] ?? 0)));
  const conditionsAvgText = $derived(conditionsAvg === null ? '–' : formatNumber(roundHalfUp1(conditionsAvg), 1));
  const conditionsWater = $derived(f.water.trim() && Number.isFinite(parseNumber(f.water)) ? `${f.water.trim()} ${temperatureUnitText}` : '');
  const conditionsLabel = $derived(
    [
      t('edit.conditionsGroup'),
      conditionsAvg === null ? t('edit.conditionsNoAverage') : t('edit.conditionsAverage', { average: conditionsAvgText }),
      ...(conditionsWater ? [t('edit.conditionsWaterLabel', { value: conditionsWater })] : []),
    ].join(', ') + `. ${t(conditionsOpen ? 'detail.equipmentHide' : 'detail.equipmentShow')}`,
  );
</script>

{#snippet header(/** @type {string} */ title)}
  <span class="bc-edit-dive--heading" role="heading" aria-level="2">{title}</span>
{/snippet}

{#snippet unit(/** @type {string} */ text)}<span class="bc-edit-dive--unit">{text}</span>{/snippet}

<!-- Début and Fin: the unit, then the camera that reads the pressure on a gauge (Android). -->
{#snippet pressureTrailing(/** @type {EditedCylinder} */ c, /** @type {'start'|'end'} */ field)}
  {@render unit(pressureUnitText)}
  {#if gaugeCameraAvailable()}
    <button type="button" class="bc-edit-dive--gauge" aria-label={t(field === 'start' ? 'gauge.readStart' : 'gauge.readEnd')} onclick={() => readGauge(c, field)}>
      <Icon name="camera" />
    </button>
  {/if}
{/snippet}

{#snippet cylinderFields(/** @type {EditedCylinder} */ c)}
  {@const cb = cylinderBad(c)}
  {@const own = cylinderValues(c)}
  <SelectField
    label={t('edit.cylinderType')}
    value={c.custom ? OTHER_TYPE : c.f.description}
    options={cylinderTypeOptions(c.initial.description)}
    onchange={(v) => chooseCylinderType(c, v)}
    supporting={c.custom ? '' : typeHelper(formatCylinderSize(own.sizeMl, own.workingPressureMbar, prefs), own.workingPressureMbar)}
  />
  {#if c.custom}
    <div class="bc-edit-dive--row bc-edit-dive--card-row">
      <div class="bc-edit-dive--grow">
        <TextField label={t('edit.size')} bind:value={c.f.size} inputmode="decimal" invalid={cb.size}>
          {#snippet trailing()}{@render unit(volumeUnitText)}{/snippet}
        </TextField>
      </div>
      <div class="bc-edit-dive--grow">
        <TextField label={t('edit.workingPressure')} bind:value={c.f.workingPressure} inputmode="decimal" invalid={cb.workingPressure}>
          {#snippet trailing()}{@render unit(pressureUnitText)}{/snippet}
        </TextField>
      </div>
    </div>
  {/if}
  <SelectField label={t('edit.use')} bind:value={c.f.use} options={useOptions} onchange={(v) => useChanged(c, v)} />
  <div class="bc-edit-dive--row bc-edit-dive--card-row">
    <div class="bc-edit-dive--grow">
      <TextField label={t('edit.o2')} bind:value={c.f.o2} inputmode="decimal" invalid={cb.gas}>
        {#snippet trailing()}{@render unit(t('units.percent'))}{/snippet}
      </TextField>
    </div>
    <div class="bc-edit-dive--grow">
      <TextField label={t('edit.he')} bind:value={c.f.he} inputmode="decimal" invalid={cb.gas}>
        {#snippet trailing()}{@render unit(t('units.percent'))}{/snippet}
      </TextField>
    </div>
  </div>
  <div class="bc-edit-dive--row bc-edit-dive--card-row">
    <div class="bc-edit-dive--grow" data-bc-pressure="{c.key}:start">
      <TextField label={t('edit.start')} bind:value={c.f.start} inputmode="decimal" invalid={cb.start}>
        {#snippet trailing()}{@render pressureTrailing(c, 'start')}{/snippet}
      </TextField>
    </div>
    <div class="bc-edit-dive--grow" data-bc-pressure="{c.key}:end">
      <TextField
        label={t('edit.end')}
        bind:value={c.f.end}
        inputmode="decimal"
        invalid={cb.end}
        supporting={own.used ? t('edit.consumed', { amount: formatPressure(own.used, prefs) }) : ''}
      >
        {#snippet trailing()}{@render pressureTrailing(c, 'end')}{/snippet}
      </TextField>
    </div>
  </div>
  {#if hasSwitchDepth(c)}
    <TextField label={t('edit.switchDepth')} bind:value={c.f.depth} inputmode="decimal" invalid={cb.depth} supporting={modText(c)}>
      {#snippet trailing()}{@render unit(depthUnitText)}{/snippet}
    </TextField>
  {/if}
{/snippet}

{#snippet chrome()}
  <Navbar title={gasPage ? t('edit.gasGroup') : t('edit.title')}>
    {#snippet left()}
      {#if gasPage}
        <!-- The Gas page: ← returns to the form with every change kept (it has no Save of its own). -->
        {#if ios}
          <Link onClick={closeGas}><i class="icon icon-back"></i><span class="bc-sr-only">{t('detail.back')}</span></Link>
        {:else}
          <Link iconOnly onClick={closeGas}><Icon name="arrowBack" /><span class="bc-sr-only">{t('detail.back')}</span></Link>
        {/if}
      {:else if sheet}
        {#if ios}
          <Link onClick={() => guard?.attempt()}>{t('dialog.cancel')}</Link>
        {:else}
          <Link iconOnly onClick={() => guard?.attempt()}><Icon name="close" /><span class="bc-sr-only">{t('dialog.cancel')}</span></Link>
        {/if}
      {:else if layout.split}
        <!-- A task in the detail pane (tablet in portrait): ✕, never ←. -->
        <Link iconOnly onClick={() => guard?.attempt()}><Icon name="close" /><span class="bc-sr-only">{t('dialog.cancel')}</span></Link>
      {:else}
        <Link iconOnly onClick={() => guard?.attempt()}>
          <i class="icon icon-back"></i>
          <span class="bc-sr-only">{t('detail.back')}</span>
        </Link>
      {/if}
    {/snippet}
    {#snippet right()}
      {#if !gasPage}<Link onClick={save} class={saving ? 'disabled' : ''}>{t('edit.save')}</Link>{/if}
    {/snippet}
  </Navbar>
  <LeaveGuard bind:this={guard} noun="dive" {dirty} {save} {leave} />
{/snippet}

{#snippet content()}

  {#if failed}
    <div class="block"><p>{t('detail.errorText')}</p></div>
  {:else if dive}
    {#if gasPage}
      <div class="bc-edit-dive--gas-page bc-edit-gas--open" use:backClosesGas>
        <p class="bc-edit-dive--subtitle bc-value">
          {[dive.number ? t('detail.number', { number: String(dive.number) }) : '', dive.site, formatDiveMode(f.divemode)].filter(Boolean).join(' · ')}
        </p>
        <section class="card bc-edit-dive--card">
          <div class="bc-sr-only" aria-live="polite">{moved}</div>
          {#each cylinders as c, i (c.key)}
            {#if cylinderListed(c, includeUnused)}
            <CylinderCard
              n={i + 1}
              gas={cylinderGas(c)}
              ratio={cylinderRatio(c)}
              canUp={canMove(cylinders, i, i - 1)}
              canDown={canMove(cylinders, i, i + 1)}
              dragging={drag?.key === c.key}
              offset={dragOffset(i, c.key)}
              bind:el={cardEls[c.key]}
              onhandledown={(e) => startDrag(e, i)}
              onmove={(direction) => moveCylinder(i, direction)}
              removeLabel={t('edit.deleteCylinderN', { n: i + 1 })}
              onremove={() => (deleteKey = c.key)}
            >
              {@render cylinderFields(c)}
            </CylinderCard>
            {/if}
          {/each}
          <button type="button" class="bc-edit-dive--add" onclick={addCylinder}><Icon name="plus" />{t('edit.addCylinder')}</button>
          <div class="bc-edit-dive--end"></div>
        </section>
      </div>
    {/if}
    <div class="bc-edit-dive--cards" class:bc-edit-dive--two-columns={sheet} class:bc-edit-dive--hidden={gasPage}>
    <p class="bc-edit-dive--subtitle bc-value">
      {[dive.number ? t('detail.number', { number: String(dive.number) }) : '', dive.site, formatDate(dive.date)].filter(Boolean).join(' · ')}
    </p>

    <!-- La plongée -->
    <section class="card bc-edit-dive--card">
      {@render header(t('edit.diveGroup'))}
      <div class="bc-edit-dive--row">
        <div class="bc-edit-dive--grow"><ButtonField label={t('edit.date')} value={dateText} icon="calendar" onclick={() => (dialog = 'date')} /></div>
        <div class="bc-edit-dive--time"><ButtonField label={t('edit.time')} value={timeText} icon="clock" onclick={() => (dialog = 'time')} /></div>
      </div>
      <!-- Measured by the dive computer: plain text, not a field. -->
      <dl class="bc-edit-dive--measured">
        <div><dt>{t('edit.duration')}</dt><dd class="bc-value">{formatMinSec(dive.durationSeconds)}</dd></div>
        <div><dt>{t('edit.maxDepth')}</dt><dd class="bc-value">{formatDepth(dive.maxDepthMm, prefs)}</dd></div>
      </dl>
      <!-- The site is chosen on « Choisir un site » (task 2026-11-14-151), nearest first. -->
      <ButtonField label={t('edit.site')} value={siteName || t('edit.noSite')} onclick={() => chooseSite(f7router, (site) => ((siteName = site.name), (siteUuid = site.uuid)))} />
      {#if siteName}
        <button type="button" class="bc-text-button bc-edit-dive--site-clear" onclick={() => ((siteName = ''), (siteUuid = 0))}>{t('edit.siteClear')}</button>
      {/if}
      <SelectField label={t('edit.trip')} bind:value={tripName} options={tripOptions} clearLabel={t('edit.tripClear')} />
      {#if tripName === NEW_TRIP}
        <TextField label={t('edit.tripNewName')} bind:value={newTripName} />
      {/if}
      <div class="bc-edit-dive--stars-row">
        <span>{t('edit.rating')}</span>
        <StarsInput value={stars.rating} label={t('edit.rating')} onchange={(v) => (stars.rating = v)} />
      </div>
    </section>

    <!-- Personnes -->
    <section class="card bc-edit-dive--card">
      {@render header(t('edit.peopleGroup'))}
      <ChipsField label={t('edit.guides')} bind:values={guides} suggestions={known.guide} supporting={t('edit.guidesHint')} />
      <ChipsField label={t('edit.buddies')} bind:values={buddies} suggestions={known.buddy} supporting={t('edit.buddiesHint')} />
      <div class="bc-edit-dive--end"></div>
    </section>

    <!-- Notes: a card of their own, right under Personnes (tasks 2026-11-12-63 and 64). -->
    <section class="card bc-edit-dive--card">
      {@render header(t('edit.notesGroup'))}
      <TextField label={t('edit.notes')} bind:value={f.notes} multiline />
      <div class="bc-edit-dive--end"></div>
    </section>

    <!-- Étiquettes: a card of their own, right under Notes (tasks 2026-11-12-62 and 66). -->
    <section class="card bc-edit-dive--card">
      {@render header(t('edit.tagsGroup'))}
      <ChipsField label={t('edit.tags')} bind:values={tags} suggestions={known.tag} supporting={t('edit.tagsHint')} />
    </section>

    <!-- Gaz -->
    <section class="card bc-edit-dive--card">
      {@render header(t('edit.gasGroup'))}
      <SelectField label={t('edit.divemode')} bind:value={f.divemode} options={modeOptions} onchange={modeChanged} />
      <!-- A freediving dive has no gas: only the mode stays (Christian, 13 November 2026). -->
      {#if f.divemode !== 'Freedive'}
        <GasSummary items={gasItems} rebreather={gasRebreather} onopen={openGas} onedit={(key) => (sheetKey = key)} />
      {/if}
    </section>

    <!-- Équipement -->
    <section class="card bc-edit-dive--card">
      {@render header(t('edit.equipmentGroup'))}
      {#if isRelease}
        <DiveGearTop bind:equipment bind:suitText={f.suit} suitOptions={known.suit} diveDate={dive.date} />
      {:else}
        <ComboField label={t('edit.suit')} bind:value={f.suit} options={known.suit} />
      {/if}

      <h3 class="bc-edit-dive--sub">{t('edit.weightsTitle')}</h3>
      {#if suggestion && suggestionShown}
        <div class="bc-edit-dive--suggestion" role="group" aria-label={t('edit.weightSuggestionLabel', suggestionTexts)}>
          <span class="bc-edit-dive--suggestion-icon"><Icon name="lightbulb" /></span>
          <span class="bc-edit-dive--suggestion-texts">
            <span class="bc-edit-dive--suggestion-title">{t('edit.weightSuggestion', suggestionTexts)}</span>
            <span class="bc-edit-dive--suggestion-from">{t('edit.weightSuggestionFrom', suggestionTexts)}</span>
          </span>
          <button type="button" class="bc-edit-dive--suggestion-use" onclick={useSuggestion}>{t('edit.weightUse')}</button>
        </div>
      {/if}
      {#each weights as w, i (i)}
        <div class="bc-edit-dive--row bc-edit-dive--weight">
          <div class="bc-edit-dive--grow">
            <SelectField label={t('edit.weightPlace')} value={w.description} options={placeOptions(w.description)} onchange={(v) => choosePlace(i, v)} />
          </div>
          <div class="bc-edit-dive--weight-value">
            <TextField label={t('edit.weight')} bind:value={w.weight} inputmode="decimal" invalid={!optionalOk(w.weight, 0, pounds ? 400 : 200)}>
              {#snippet trailing()}{@render unit(weightUnitText)}{/snippet}
            </TextField>
          </div>
          <button type="button" class="bc-edit-dive--remove bc-edit-dive--inline" onclick={() => weights.splice(i, 1)}>
            <Icon name="close" /><span class="bc-sr-only">{t('edit.removeWeight')}</span>
          </button>
        </div>
      {/each}
      <button type="button" class="bc-edit-dive--add" onclick={() => weights.push({ description: weightTypes[0]?.name ?? 'integrated', weight: weightText(weightTypes[0]?.grams ?? 0), grams0: -1, text0: '' })}>
        <Icon name="plus" />{t('edit.addWeight')}
      </button>

      <!-- Benthic+ only (task 2026-11-22-333): absent otherwise; a tag already on the dive is kept. -->
      {#if benthicPlusSubscriber()}
        <p class="bc-edit-dive--feedback-title" id="bc-edit-weight-feedback">{t('weightFeedback.title')}</p>
        <div class="bc-edit-dive--feedback">
          <ButtonGroup
            options={FEEDBACK_CHOICES.map((value) => ({ value, label: t(`weightFeedback.${value === 'too-light' ? 'tooLight' : value === 'ok' ? 'ok' : 'tooHeavy'}`) }))}
            value={feedback}
            onchange={(v) => (feedback = toggleFeedback(feedback, /** @type {any} */ (v)))}
            ariaLabelledby="bc-edit-weight-feedback"
            clearable
            look="rail"
          />
        </div>
      {/if}

      {#if dive.diveComputers.length}
        <h3 class="bc-edit-dive--sub">{t('edit.computersGroup')}</h3>
        <div class="bc-edit-dive--computers" role="radiogroup" aria-label={t('edit.computersGroup')}>
          {#each dive.diveComputers as computer, i (i)}
            <div class="bc-edit-dive--computer-line">
              <ChoiceRow class="bc-edit-dive--computer" name="bc-main-computer" selected={i === mainComputer} onselect={() => (mainComputer = i)}>
                <span class="bc-edit-dive--texts">
                  <span>{computer.nickname || computer.model || t('edit.unnamedComputer')}</span>
                  {#if i === mainComputer}<span class="bc-edit-dive--role">{t('edit.mainComputer')}</span>{/if}
                </span>
              </ChoiceRow>
              <!-- Release edition: « Renommer » changes the computer's name in the whole logbook. The name is kept by serial number. -->
              {#if isRelease && computer.serial && computer.model}
                <button type="button" class="bc-edit-dive--rename" aria-label={t('gear.diveGear.renameLabel', { name: computer.nickname || computer.model })} onclick={() => (renaming = { model: computer.model, serial: computer.serial, nickname: computer.nickname })}>
                  <Icon name="edit" size={20} />
                </button>
              {/if}
            </div>
          {/each}
          <p class="bc-edit-dive--helper">{t('edit.mainComputerHelp')}</p>
        </div>
      {/if}

      {#if isRelease}
        <DiveGearOther bind:equipment />
      {/if}
    </section>

    <!-- Conditions -->
    <section class="card bc-edit-dive--card">
      <button
        type="button"
        class="bc-edit-dive--conditions-head"
        aria-expanded={conditionsOpen}
        aria-label={conditionsLabel}
        onclick={() => (conditionsOpen = !conditionsOpen)}
      >
        <span class="bc-edit-dive--conditions-titles">
          <span class="bc-edit-dive--conditions-title" role="heading" aria-level="2">{t('edit.conditionsGroup')}</span>
          {#if conditionsWater}<span class="bc-edit-dive--conditions-water">{t('edit.conditionsWater', { value: conditionsWater })}</span>{/if}
        </span>
        <Stars value={conditionsAvg ?? 0} label="" size={20} decorative summary />
        <span class="bc-edit-dive--conditions-chevron" class:bc-edit-dive--conditions-chevron-up={conditionsOpen}><Icon name="expand" /></span>
      </button>
      {#if conditionsOpen}
      {#each starFields as field (field.key)}
        <div class="bc-edit-dive--stars-row">
          <span>{field.name}</span>
          <StarsInput value={stars[field.key]} label={field.name} onchange={(v) => (stars[field.key] = v)} />
        </div>
      {/each}
      <div class="bc-edit-dive--row">
        <div class="bc-edit-dive--grow">
          <TextField label={t('edit.air')} bind:value={f.air} inputmode="decimal" invalid={bad.air}>
            {#snippet trailing()}{@render unit(temperatureUnitText)}{/snippet}
          </TextField>
        </div>
        <div class="bc-edit-dive--grow">
          <TextField label={t('edit.water')} bind:value={f.water} inputmode="decimal" invalid={bad.water}>
            {#snippet trailing()}{@render unit(temperatureUnitText)}{/snippet}
          </TextField>
        </div>
      </div>
      <div class="bc-edit-dive--row">
        <div class="bc-edit-dive--grow"><SelectField label={t('edit.waterType')} bind:value={f.waterType} options={waterOptions} /></div>
        <div class="bc-edit-dive--grow">
          <TextField label={t('edit.atmPressure')} bind:value={f.atm} inputmode="numeric" invalid={bad.atm}>
            {#snippet trailing()}{@render unit('mbar')}{/snippet}
          </TextField>
        </div>
      </div>
      <div class="bc-edit-dive--end"></div>
      {/if}
    </section>

    <!-- Avancé -->
    <section class="card bc-edit-dive--card bc-edit-dive--last">
      {@render header(t('edit.advancedGroup'))}
      <label class="bc-edit-dive--switch-row">
        <span class="bc-edit-dive--texts">
          <span class="bc-edit-dive--label">{t('edit.invalid')}</span>
          <span class="bc-edit-dive--helper-text">{t('edit.invalidText')}</span>
        </span>
        <span class="toggle">
          <input type="checkbox" bind:checked={invalid} />
          <span class="toggle-icon"></span>
        </span>
      </label>
    </section>
    </div>
  {/if}
{/snippet}

{#if sheet}
  <Popup class="bc-edit-dive bc-edit-sheet" push={false} swipeToClose={ios} style={sheetStyle}>
    <View>
      <Page class="bc-edit-dive">
        {@render chrome()}
        {@render content()}
      </Page>
    </View>
  </Popup>
{:else}
  <Page class="bc-edit-dive">
    {@render chrome()}
    {@render content()}
  </Page>
{/if}

{#if dialog === 'date' && !ios}
  <DatePickerDialog
    year={date.year}
    month={date.month}
    day={date.day}
    maxYear={thisYear + 1}
    oncancel={() => (dialog = null)}
    onconfirm={(d) => {
      date = { ...date, year: d.year, month: d.month, day: d.day };
      dialog = null;
    }}
  />
{:else if dialog === 'time' && !ios}
  <TimePickerDialog
    hour={date.hour}
    minute={date.minute}
    oncancel={() => (dialog = null)}
    onconfirm={(time) => {
      date = { ...date, hour: time.hour, minute: time.minute };
      dialog = null;
    }}
  />
{:else if dialog === 'date'}
  <WheelDialog
    title={t('edit.date')}
    wheels={dateWheels}
    oncancel={() => (dialog = null)}
    onconfirm={([d, m, y]) => {
      date = { ...date, year: years[y], month: m, day: Math.min(d + 1, daysIn(years[y], m)) };
      dialog = null;
    }}
  />
{:else if dialog === 'time'}
  <WheelDialog
    title={t('edit.time')}
    wheels={timeWheels}
    oncancel={() => (dialog = null)}
    onconfirm={([h, m]) => {
      date = { ...date, hour: h, minute: m };
      dialog = null;
    }}
  />
{/if}

{#if sheetIndex >= 0}
  {@const c = cylinders[sheetIndex]}
  <CylinderSheet
    n={sheetIndex + 1}
    gas={cylinderGas(c)}
    ratio={cylinderRatio(c)}
    onclose={() => (sheetKey = null)}
    ondelete={() => (deleteKey = c.key)}
  >
    {@render cylinderFields(c)}
  </CylinderSheet>
{/if}

{#if gaugeResult}
  {@const g = gaugeResult}
  <GaugeSheet
    field={g.field}
    readings={g.readings}
    thumbnail={g.thumbnail}
    cylinders={cylinders.flatMap((c, i) => (cylinderListed(c, includeUnused) ? [{ value: String(c.key), label: t('edit.cylinderTitle', { n: i + 1 }) }] : []))}
    firstTarget={String(g.key)}
    unit={pressureUnitText}
    onuse={useGaugeReadings}
    onretry={retryGauge}
    oncancel={() => (gaugeResult = null)}
  />
{/if}

{#if deleteIndex >= 0}
  {@const c = cylinders[deleteIndex]}
  {@const details = deleteDetails(c)}
  <CylinderDeleteDialog
    n={deleteIndex + 1}
    gas={cylinderGas(c)}
    line={details.line}
    ratio={cylinderRatio(c)}
    outcome={details.outcome}
    moments={details.moments}
    oncancel={() => (deleteKey = null)}
    onconfirm={confirmDelete}
  />
{/if}

{#if renaming}
  <RenameComputerDialog
    computer={renaming}
    oncancel={() => (renaming = null)}
    ondone={async () => {
      renaming = null;
      // The dive's computers, read again under their new name.
      try {
        if (dive) dive = { ...dive, diveComputers: (await BenthicCore.getDive({ id: dive.id })).diveComputers };
      } catch (e) {
        console.error('Reading the computers again', e);
      }
    }}
  />
{/if}

<style>
  @layer bc.components {
    :global(.bc-edit-dive .page-content) {
      padding-bottom: 32px;
    }

    .bc-edit-dive--hidden {
      display: none;
    }

    /* The Gas page: one column of cylinder cards. */
    .bc-edit-dive--gas-page {
      max-width: 720px;
      margin: 0 auto;
    }

    /* Tablet sheet: the cards in two columns (spec, section 3). */
    .bc-edit-dive--cards.bc-edit-dive--two-columns {
      columns: 2;
      column-gap: 8px;
      padding: 0 8px;

      .bc-edit-dive--card {
        break-inside: avoid;
      }

      .bc-edit-dive--subtitle {
        column-span: all;
      }
    }

    .bc-edit-dive--subtitle {
      margin: 4px 20px 0;
      font-size: 15px;
      color: var(--bc-text-2);
    }

    .bc-edit-dive--card {
      margin: 12px 16px 0;
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;
      padding-bottom: 8px;

      &.bc-edit-dive--last {
        margin-bottom: 24px;
      }
    }

    /* "Conditions": a header button that opens the section, with the water
       temperature, the average of the ratings as stars and its value. */
    .bc-edit-dive--conditions-head {
      width: 100%;
      min-height: 56px;
      padding: 0 12px 0 16px;
      border: none;
      background: transparent;
      display: flex;
      align-items: center;
      gap: 8px;
      font: inherit;
      color: var(--bc-text);
      text-align: start;
      cursor: pointer;
    }

    .bc-edit-dive--conditions-titles {
      flex: 1;
      min-width: 0;
      padding: 8px 0;
      display: flex;
      flex-direction: column;
    }

    .bc-edit-dive--conditions-title {
      font-size: 16px;
      font-weight: 600;
    }

    .bc-edit-dive--conditions-water {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
      font-variant-numeric: tabular-nums;
    }


    .bc-edit-dive--conditions-chevron {
      display: flex;
      transition: transform 0.2s;

      &.bc-edit-dive--conditions-chevron-up {
        transform: rotate(180deg);
      }
    }

    /* Plain section headings: the other sections are always open. */
    .bc-edit-dive--heading {
      min-height: 56px;
      padding: 0 16px;
      display: flex;
      align-items: center;
      font-size: 16px;
      font-weight: 600;
      color: var(--bc-text);
    }

    /* « Retirer le site », under the field, at its end. */
    .bc-edit-dive--site-clear {
      align-self: flex-end;
      margin-top: -8px;
    }

    /* Two or three fields on one line. */
    .bc-edit-dive--row {
      display: flex;
      gap: 12px;
      padding: 0 16px;
      --bc-field-margin: 0;

      .bc-edit-dive--grow {
        flex: 1;
        min-width: 0;
      }


      .bc-edit-dive--time {
        flex: 0 0 auto;
        /* At least 120 dp; grows for "12:44 PM" in the 12-hour format, the Date field takes the rest. */
        min-width: 120px;
        --bc-button-field-end: 48px;
      }

      .bc-edit-dive--weight-value {
        flex: 0 0 112px;
        min-width: 0;
      }
    }

    .bc-edit-dive--unit {
      color: var(--bc-text-2);
    }

    /* The camera that reads a pressure on a gauge: a 40 dp icon button after the unit. */
    .bc-edit-dive--gauge {
      width: 40px;
      height: 40px;
      margin-left: 4px;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-text-2);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      vertical-align: middle;
      cursor: pointer;
    }

    /* Duration and maximum depth: plain text side by side, not fields. */
    .bc-edit-dive--measured {
      display: flex;
      gap: 12px;
      margin: 14px 0 0;
      padding: 0 16px;

      div {
        flex: 1;
        min-width: 0;
      }

      dt {
        font-size: 12px;
        line-height: 16px;
        color: var(--bc-text-2);
      }

      dd {
        margin: 0;
        font-size: 16px;
        line-height: 24px;
        color: var(--bc-text);
        font-variant-numeric: tabular-nums;
      }
    }

    .bc-edit-dive--stars-row {
      min-height: 56px;
      padding: 0 16px;
      margin-top: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 16px;
    }

    .bc-edit-dive--end {
      height: 10px;
    }

    .bc-edit-dive--remove {
      flex: none;
      width: 48px;
      height: 48px;
      border: none;
      background: none;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;

      &.bc-edit-dive--inline {
        align-self: center;
        margin: 18px -8px 0 -4px;
      }
    }

    /* In a cylinder card the rows have no side padding: the card has its own. */
    .bc-edit-dive--row.bc-edit-dive--card-row {
      padding: 0;
    }

    .bc-edit-dive--add {
      width: auto;
      margin: 12px 16px 4px;
      min-height: 40px;
      padding: 0 16px 0 12px;
      border: 1px solid var(--bc-row-divider);
      border-radius: 20px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    /* The suggested weight: a card under "Lest", in the tertiary role, what waits for
       the diver (task 2026-11-13-103). */
    .bc-edit-dive--suggestion {
      margin: 12px 16px 0;
      padding: 12px 12px 12px 16px;
      border-radius: 12px;
      background: var(--bc-tertiary-container);
      color: var(--bc-on-tertiary-container);
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-edit-dive--suggestion-icon {
      flex: none;
      display: flex;
      color: var(--bc-tertiary);
    }

    .bc-edit-dive--suggestion-texts {
      flex: 1;
      min-width: 0;
    }

    .bc-edit-dive--suggestion-title {
      display: block;
      font-size: 16px;
      font-weight: 600;
    }

    .bc-edit-dive--suggestion-from {
      display: block;
      font-size: 13px;
      line-height: 18px;
    }

    .bc-edit-dive--suggestion-use {
      flex: none;
      min-height: 40px;
      padding: 0 16px;
      border: none;
      border-radius: 20px;
      background: var(--bc-tertiary);
      color: var(--bc-on-tertiary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    .bc-edit-dive--feedback-title {
      margin: 20px 16px 8px;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-edit-dive--feedback {
      padding: 0 16px;
    }

    .bc-edit-dive--sub {
      margin: 20px 16px 0;
      font-size: 14px;
      font-weight: 600;
    }

    /* The 8 px under the help text are those of the card. */
    .bc-edit-dive--computers {
      padding: 0 16px;
    }

    .bc-edit-dive--computer-line {
      display: flex;
      align-items: center;
      gap: 4px;

      :global(.bc-edit-dive--computer) {
        flex: 1;
        min-width: 0;
      }
    }

    .bc-edit-dive--rename {
      flex: none;
      width: 48px;
      height: 48px;
      border: none;
      border-radius: 24px;
      background: var(--bc-tonal);
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    /* The main computer: tinted and checked, 12 dp at the sides (no radio button). */
    :global(.bc-edit-dive--computer) {
      min-height: 64px;
      padding: 0 12px;

      .bc-edit-dive--texts {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        font-size: 16px;
        color: var(--bc-text);
      }

      .bc-edit-dive--role {
        font-size: 14px;
        line-height: 20px;
        color: var(--bc-text-2);
      }
    }

    .bc-edit-dive--helper {
      /* Aligned with the text: 12 dp padding, 24 dp check, 16 dp gap. */
      margin: 6px 0 8px 52px;
      font-size: 12px;

      :global(.ios) & {
        margin-left: 46px;
      }
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-edit-dive--switch-row {
      min-height: 72px;
      padding: 8px 16px;
      display: flex;
      align-items: center;
      gap: 16px;

      .bc-edit-dive--texts {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .bc-edit-dive--label {
        font-size: 16px;
      }

      .bc-edit-dive--helper-text {
        font-size: 14px;
        line-height: 20px;
        color: var(--bc-text-2);
      }
    }

    .toggle {
      flex: none;
    }
  }

  /* The suggestion's « Utiliser » keeps its own width: Framework7's unlayered `button { width: 100% }`
     would win over the layered rule and push it over the texts (bug of 13 November 2026). */
  .bc-edit-dive--suggestion-use {
    width: auto;
  }
</style>
