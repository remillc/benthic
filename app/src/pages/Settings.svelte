<script module>
  // The subpage shown beside the overview on a tablet, for the overview's selected row.
  const selected = $state({ id: '' });
  // The desktop's chosen category (task 2026-11-15-202), kept while the page is left and reopened.
  // `sub`: a page inside a category's pane, « computers » for Ordinateurs du carnet (bureau-reglages-ordinateurs-carnet).
  const deskState = $state({ category: 'display', sub: '' });
</script>

<script>
  // @ts-check
  // Settings, modelled on Subsurface (docs/ui-specification.md, section 4,
  // "Settings, modelled on Subsurface" and "Settings: what each row does";
  // docs/mockups/android-reglages.dc.html and reglages-*-android.dc.html).
  // Four kinds of row: a switch, a value that opens a single-choice dialog, a
  // number that opens a wheel dialog, a chevron that opens a sub-screen. Each
  // value is the core's preference (core/pref.h), with Subsurface's default,
  // kept as a setting of this device (lib/settings.svelte.js); trip grouping is
  // the logbook's. The planner's own parameters stay in the planner.
  import { hiddenBluetooth, showAllBluetooth } from '../lib/hidden-bluetooth.svelte.js';
  import { onMount } from 'svelte';
  import { Page, Navbar, Link, f7 } from 'framework7-svelte';
  import BackLink from '../components/BackLink.svelte';
  import { showSnackbar } from '../lib/snackbar.js';
  import { alignUnderButton } from '../lib/popup-menu.js';
  import { BenthicCore } from 'benthic-core';
  import RowMenu from '../components/RowMenu.svelte';
  import SearchClear from '../components/SearchClear.svelte';
  import AltitudeInput from '../components/AltitudeInput.svelte';
  import LogbookComputersList from '../components/LogbookComputersList.svelte';
  import ButtonGroup from '../components/ButtonGroup.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import { layout, ios, ipad, bottomNav, desktopApp, desktopMac } from '../lib/layout.svelte.js';
  import { navigation, leaveSettings } from '../lib/navigation.svelte.js';
  import WheelDialog from '../components/WheelDialog.svelte';
  import { t, tIfExists, deviceLanguage, currentLocale } from '../lib/i18n.js';
  const locale = $derived(currentLocale());
  import { MENU, CATEGORIES, categoryOf, searchBlocks, highlightParts, categoriesOf, TEXT_SIZES, textSizeOf } from '../lib/desktop-settings.js';
  import { textSize, setTextSize } from '../lib/text-size.svelte.js';
  import { STARTUP_MODES } from '../lib/desktop-logbooks.js';
  import { logbook, isSubscriber } from '../lib/logbook.svelte.js';
  import { diveMediaEnabled } from '../lib/dive-media.svelte.js';
  import { policyOf, DEFAULT_POLICY } from '../lib/dive-media.js';
  import {
    settings,
    setCorePrefs,
    setPpUnit,
    setAppSetting,
    forgetDiveComputers,
    resetAllSettings,
    DATE_PATTERNS,
    TIME_PATTERNS,
  } from '../lib/settings.svelte.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { CONTRAST_CHOICES, refreshContrast } from '../lib/contrast.js';
  import { formatNumber, formatDuration, formatDateChoice, formatTimeChoice, formatDepth, formatPartialPressure, ppUnitLabel, depthUnit } from '../lib/format.js';
  import { depthToMm, mmToDepth } from '../lib/planner-rules.js';
  import { o2RateValues, o2RateText } from '../lib/sac-field.js';
  import { regionUsesLetter } from '../lib/share.js';
  import { waterTypeName, downloadWaterName, FLIGHT_WAIT_MODES, flightWaitName } from '../lib/tools.js';
  import { setFlightNotify } from '../lib/flight-reminder.svelte.js';
  import { NOTIFY_CHOICES } from '../lib/maintenance.js';
  import { afterNotifyChange } from '../lib/maintenance-notify.js';
  import { afterDocumentNotifyChange } from '../lib/document-notify.js';
  import { cylinderChoices, ensureCylinderType } from '../lib/cylinder-choices.js';
  import DesktopCylinderTypes from '../components/DesktopCylinderTypes.svelte';
  import DesktopWeightTypes from '../components/DesktopWeightTypes.svelte';
  import NotifyRefusedBanner from '../components/NotifyRefusedBanner.svelte';
  import { pushState, refreshPushPermission } from '../lib/push-notifications.svelte.js';
  import { escapeHtml } from '../lib/html.js';
  import { reportConsent, setReportConsent } from '../lib/error-reports.svelte.js';

  /** @typedef {import('benthic-core').CorePrefValues} CorePrefValues */
  /** @typedef {{ value: string, label: string, example?: string, short?: string }} Option */
  /**
   * @typedef {{ kind: 'switch', id: string, label: string, text?: string, checked: boolean, set: (v: boolean) => unknown, dimmed?: boolean }
   *   | { kind: 'choice', id: string, label: string, text?: string, value: string, title?: string, current: string,
   *       options: () => Option[] | Promise<Option[]>, set: (v: string) => unknown, dimmed?: boolean, note?: string }
   *   | { kind: 'number', id: string, label: string, text?: string, value: string, title?: string, dialogText?: string,
   *       wheels: () => {label: string, values: string[], index: number, defaultIndex: number}[], set: (indexes: number[]) => unknown, dimmed?: boolean, dropdowns?: boolean }
   *   | { kind: 'altitude', id: string, label: string }
   *   | { kind: 'segmented', id: string, label: string, text?: string, current: string, options: { value: string, label: string }[], set: (v: string) => unknown, dimmed?: boolean }
   *   | { kind: 'link', id: string, label: string, text?: string, href?: string, action?: () => void, disabled?: boolean, value?: string, badge?: string }
   *   | { kind: 'info', id: string, label: string, value: string }} Row
   */

  onMount(async () => {
    void refreshPushPermission();
    if (desktopApp) {
      try {
        startupMode = (await /** @type {any} */ (window).benthicDesktop.logbooks.startup()).mode;
      } catch (e) {
        console.error('Reading the start-up choice', e);
      }
    }
    // Tablet: the overview opens with its first subpage beside it; a subpage marks its row.
    if (section) selected.id = section;
    try {
      logbook.prefs = await BenthicCore.getPrefs();
    } catch (e) {
      console.error('Reading the settings', e);
    }
  });

  /** The values shown: the core's, with Subsurface's defaults until they are read. */
  const p = $derived(/** @type {CorePrefValues} */ ({ ...(logbook.prefs.defaults ?? {}), ...logbook.prefs }));
  const cuft = $derived(p.volume === 'cuft');
  /** The unit of gas consumption per minute follows the Volume unit. */
  const sacUnit = () => t(cuft ? 'units.cubicFeetPerMinute' : 'units.litersPerMinute');
  const defaults = $derived(/** @type {CorePrefValues} */ (logbook.prefs.defaults ?? p));

  /** @type {{ f7route?: { params?: { section?: string } }, f7router?: any, desk?: boolean, windowed?: boolean }} */
  let { f7route = undefined, f7router = undefined, desk = false, windowed = false } = $props();
  // Adaptive page: arriving from the tablet layout, the desktop opens the category of the subpage shown there.
  if (desk && !windowed && selected.id) deskState.category = categoryOf(selected.id) || deskState.category;
  /**
   * The subpage shown (task 2026-11-13-111): '' for the overview (/settings/), else one
   * group of rows (/settings/<section>).
   */
  const section = f7route?.params?.section ?? '';

  let search = $state('');
  /** « Ouvrir au démarrage » (desktop): kept by the main process, read here when the page opens. @type {'last'|'ask'} */
  let startupMode = $state('last');
  const UNIT_SYSTEMS = /** @type {const} */ (['metric', 'imperial', 'personalize']);

  /** @type {{ kind: 'choice', row: Extract<Row, {kind: 'choice'}>, options: Option[], anchor: HTMLElement } | { kind: 'number', row: Extract<Row, {kind: 'number'}> } | null} */
  let dialog = $state(null);

  /** @param {unknown} e */
  function failed(e) {
    console.error('Changing a setting', e);
    showSnackbar(t('settings.error'));
  }

  /** @param {Partial<CorePrefValues>} changes */
  async function setCore(changes) {
    // One change at a time: two switches flipped quickly otherwise came back out of order,
    // the older settings overwriting the newer.
    const run = coreQueue.then(async () => {
      try {
        logbook.prefs = await setCorePrefs(changes);
      } catch (e) {
        failed(e);
      }
    });
    coreQueue = run;
    return run;
  }
  /** The last change sent to the core. */
  let coreQueue = Promise.resolve();

  // --- Values and examples ---------------------------------------------------

  const today = (() => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 14, 30));
  })();

  const deviceUses24h = (() => {
    const cycle = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle;
    return cycle === 'h23' || cycle === 'h24';
  })();

  /** @type {Record<string, string>} */
  const languageNames = { fr: 'Français', 'fr-CA': 'Français (Canada)', en: 'English', de: 'Deutsch', es: 'Español' };

  /** @param {number} mbar @param {number} decimals */
  const bar = (mbar, decimals) => formatPartialPressure(mbar / 1000, decimals);

  /**
   * Values of a wheel: from `min` to `max` by `step` (integers in the core's unit).
   * @param {number} min @param {number} max @param {number} step
   */
  function range(min, max, step) {
    /** @type {number[]} */
    const out = [];
    for (let v = min; v <= max; v += step) out.push(v);
    return out;
  }

  /** Index of the value closest to `value`. @param {number[]} list @param {number} value */
  function nearest(list, value) {
    let best = 0;
    list.forEach((v, i) => {
      if (Math.abs(v - value) < Math.abs(list[best] - value)) best = i;
    });
    return best;
  }

  /**
   * One wheel.
   * @param {string} label @param {number[]} list @param {number} value @param {number} def
   * @param {(v: number) => string} text
   */
  const wheel = (label, list, value, def, text) => ({
    label,
    values: list.map(text),
    index: nearest(list, value),
    defaultIndex: nearest(list, def),
  });

  /** A choice of units: label for each core value. @type {Record<string, Record<string, () => string>>} */
  const unitLabels = {
    length: { m: () => t('settings.meters'), ft: () => t('settings.feet') },
    pressure: { bar: () => t('units.bar'), psi: () => t('units.psi') },
    volume: { l: () => t('settings.liters'), cuft: () => t('settings.cubicFeet') },
    temperature: { C: () => t('units.celsius'), F: () => t('units.fahrenheit') },
    weight: desktopApp ? { kg: () => t('settings.kilograms'), lbs: () => t('settings.pounds') } : { kg: () => t('units.kilograms'), lbs: () => t('units.pounds') },
  };

  /** @param {'length'|'pressure'|'volume'|'temperature'|'weight'} key @param {string} label @returns {Row} */
  function unitRow(key, label) {
    const labels = unitLabels[key];
    return {
      kind: 'choice',
      id: key,
      label,
      value: labels[p[key]]?.() ?? '',
      current: p[key],
      options: () => Object.entries(labels).map(([value, text]) => ({ value, label: text() })),
      set: (v) => setCore({ [key]: v }),
    };
  }

  /**
   * The cylinder added to a rebreather dive (Benthic device settings).
   * @param {'defaultDiluent'|'defaultOxygen'} key @param {string} label @returns {Row}
   */
  function rebreatherRow(key, label) {
    return {
      kind: 'choice',
      id: key,
      label,
      value: settings[key] || t('settings.defaultCylinder.none'),
      current: settings[key],
      options: () => cylinderChoices(p),
      set: async (v) => {
        await ensureCylinderType(v);
        setAppSetting(key, v);
      },
    };
  }

  /** Coordinates of the examples (Russell, New Zealand), in the three formats. */
  const coordinateExamples = {
    decimal: () => '-35.4485, 174.7317',
    minutes: () => `35° ${formatNumber(26.91, 1)}′ S, 174° ${formatNumber(43.9, 1)}′ E`,
    seconds: () => `35° 26′ ${formatNumber(54.6, 1)}″ S, 174° 43′ ${formatNumber(54.1, 1)}″ E`,
  };

  const depthPerMinute = $derived(p.length === 'ft' ? `${formatNumber(30)}\u00A0${t('units.feet')}/min` : `${formatNumber(9)}\u00A0${t('units.meters')}/min`);
  const depthPerSecond = $derived(
    p.length === 'ft' ? `${formatNumber(0.5, 1)}\u00A0${t('units.feet')}/s` : `${formatNumber(0.15, 2)}\u00A0${t('units.meters')}/s`,
  );

  /** @param {'mixed'|'minutes'} mode */
  const durationExample = (mode) => `${formatDuration(2700, mode)}, ${formatDuration(4320, mode)}`;

  /** Depth wheel values (best-mix END), in mm: metre by metre, or 10 ft by 10 ft. */
  const depthWheel = $derived(p.length === 'ft' ? range(0, 330, 10).map((ft) => Math.round(ft * 304.8)) : range(0, 100, 1).map((m) => m * 1000));

  /** The default altitude as the field shows it: a whole foot or metre (task 72). */
  const defaultAltitude = $derived(Math.max(0, Math.round(mmToDepth(settings.defaultAltitudeMm, p.length === 'ft'))));

  const computers = $derived(logbook.prefs.diveComputers ?? []);

  // --- The rows ----------------------------------------------------------------

  /** @type {{ id: string, title: string, rows: Row[] }[]} */
  const groups = $derived([
    {
      id: 'language',
      title: t('settings.groups.language'),
      rows: [
        {
          kind: 'choice',
          id: 'appLanguage',
          label: t('settings.language.label'),
          text: settings.language === 'system' ? t('settings.language.systemText', { language: languageNames[deviceLanguage] }) : undefined,
          value: settings.language === 'system' ? t('settings.system') : languageNames[settings.language],
          current: settings.language,
          options: () => [
            { value: 'system', label: t('settings.system'), example: languageNames[deviceLanguage] },
            { value: 'fr', label: languageNames.fr },
            { value: 'fr-CA', label: languageNames['fr-CA'] },
            { value: 'en', label: languageNames.en },
            { value: 'de', label: languageNames.de },
            { value: 'es', label: languageNames.es },
          ],
          set: (v) => setAppSetting('language', /** @type {'system'|'fr'|'fr-CA'|'en'|'de'|'es'} */ (v)),
        },
        {
          kind: 'choice',
          id: 'dateFormat',
          label: t('settings.dateFormat.label'),
          value: settings.dateFormat === 'system' ? t('settings.system') : formatDateChoice(today, settings.dateFormat),
          current: settings.dateFormat,
          // « Système » first, with today in the device's format, as « Format de l’heure » (Christian, 30 November 2026:
          // the option did not read « Système » on phones and tablets); then the other formats, as dates.
          options: () => {
            const system = formatDateChoice(today, 'system');
            /** @type {Option[]} */
            const list = [{ value: 'system', label: t('settings.system'), example: system, short: t('settings.system') }];
            for (const choice of /** @type {const} */ (['iso', 'medium', 'dmy', 'mdy'])) {
              const label = formatDateChoice(today, choice);
              if (label !== system && !list.some((o) => o.label === label)) list.push({ value: choice, label });
            }
            return list;
          },
          set: (v) => {
            const choice = /** @type {'system'|'iso'|'medium'|'dmy'|'mdy'} */ (v);
            setAppSetting('dateFormat', choice);
            return setCore(choice === 'system' ? { dateFormatOverride: false } : { dateFormat: DATE_PATTERNS[choice], dateFormatOverride: true });
          },
        },
        {
          kind: 'choice',
          id: 'timeFormat',
          label: t('settings.timeFormat.label'),
          text: settings.timeFormat === 'system'
            ? t('settings.timeFormat.text', { name: t(deviceUses24h ? 'settings.timeFormat.h24' : 'settings.timeFormat.h12'), example: formatTimeChoice(today, 'system') })
            : undefined,
          value: settings.timeFormat === 'system' ? t('settings.system') : t(settings.timeFormat === '24' ? 'settings.timeFormat.h24' : 'settings.timeFormat.h12'),
          current: settings.timeFormat,
          options: () => [
            { value: 'system', label: t('settings.system'), example: formatTimeChoice(today, 'system') },
            { value: '24', label: t('settings.timeFormat.h24'), example: formatTimeChoice(today, '24'), short: t('settings.timeFormat.h24Short') },
            { value: '12', label: t('settings.timeFormat.h12'), example: formatTimeChoice(today, '12'), short: t('settings.timeFormat.h12Short') },
          ],
          set: (v) => {
            const choice = /** @type {'system'|'24'|'12'} */ (v);
            setAppSetting('timeFormat', choice);
            return setCore(choice === 'system' ? { timeFormatOverride: false } : { timeFormat: TIME_PATTERNS[choice], timeFormatOverride: true });
          },
        },
        {
          kind: 'choice',
          id: 'paperSize',
          label: t('settings.paperSize.label'),
          text: settings.paperSize === 'system'
            ? t('settings.paperSize.text', { name: t(regionUsesLetter() ? 'settings.paperSize.letter' : 'settings.paperSize.a4') })
            : undefined,
          value: settings.paperSize === 'system' ? t('settings.paperSize.auto') : t(`settings.paperSize.${settings.paperSize}`),
          current: settings.paperSize,
          options: () => [
            { value: 'system', label: t('settings.paperSize.auto'), example: t(regionUsesLetter() ? 'settings.paperSize.letter' : 'settings.paperSize.a4') },
            { value: 'letter', label: t('settings.paperSize.letter') },
            { value: 'a4', label: t('settings.paperSize.a4') },
          ],
          set: (v) => setAppSetting('paperSize', /** @type {'system'|'letter'|'a4'} */ (v)),
        },
      ],
    },
    {
      id: 'units',
      title: t('settings.groups.units'),
      rows: [
        unitRow('length', t('settings.depth')),
        unitRow('pressure', t('settings.pressure')),
        {
          kind: 'choice',
          id: 'ppUnit',
          label: t('settings.ppUnit'),
          text: desktopApp ? t('settings.ppUnitNote') : undefined,
          value: ppUnitLabel(),
          current: settings.ppUnit,
          options: () => [
            { value: 'bar', label: t('units.bar') },
            { value: 'ata', label: t('units.ata') },
          ],
          set: async (v) => {
            try {
              logbook.prefs = await setPpUnit(v === 'ata' ? 'ata' : 'bar');
            } catch (e) {
              failed(e);
            }
          },
        },
        { ...unitRow('volume', t('settings.volume')), text: t(cuft ? 'settings.volumeNoteCuft' : 'settings.volumeNoteLitres') },
        unitRow('temperature', t('settings.temperature')),
        unitRow('weight', t('settings.weight')),
      ],
    },
    {
      id: 'units2',
      title: '',
      rows: [
        {
          kind: 'choice',
          id: 'verticalSpeed',
          label: t('settings.verticalSpeed.label'),
          value: t(p.verticalSpeed === 's' ? 'settings.verticalSpeed.perSecondValue' : 'settings.verticalSpeed.perMinuteValue'),
          current: p.verticalSpeed,
          options: () => [
            { value: 'min', label: t('settings.verticalSpeed.perMinute'), example: depthPerMinute },
            { value: 's', label: t('settings.verticalSpeed.perSecond'), example: depthPerSecond },
          ],
          set: (v) => setCore({ verticalSpeed: /** @type {'min'|'s'} */ (v) }),
        },
        {
          kind: 'choice',
          id: 'duration',
          label: t('settings.duration.label'),
          text: t(`settings.duration.${p.duration}Text`),
          value: t(`settings.duration.${p.duration}`),
          current: p.duration,
          options: () =>
            /** @type {const} */ (['mixed', 'minutes']).map((mode) => ({
              value: mode,
              label: t(`settings.duration.${mode}`),
              example: durationExample(mode),
            })),
          set: (v) => setCore({ duration: /** @type {'mixed'|'minutes'} */ (v) }),
        },
        {
          kind: 'choice',
          id: 'coordinates',
          label: t('settings.coordinates.label'),
          text: coordinateExamples[settings.coordinatesFormat](),
          value: t(`settings.coordinates.${settings.coordinatesFormat}`),
          current: settings.coordinatesFormat,
          options: () =>
            /** @type {const} */ (['decimal', 'minutes', 'seconds']).map((format) => ({
              value: format,
              label: t(`settings.coordinates.${format}`),
              example: coordinateExamples[format]().split(', ')[0],
            })),
          set: (v) => setAppSetting('coordinatesFormat', /** @type {'decimal'|'minutes'|'seconds'} */ (v)),
        },
      ],
    },
    {
      id: 'conditions',
      title: t('settings.groups.conditions'),
      rows: [
        {
          kind: 'choice',
          id: 'defaultWater',
          label: t('settings.conditions.waterType'),
          value: waterTypeName(settings.defaultWater),
          current: settings.defaultWater,
          options: () => /** @type {const} */ (['fresh', 'salt', 'en13319']).map((id) => ({ value: id, label: waterTypeName(id) })),
          set: (v) => setAppSetting('defaultWater', /** @type {'fresh'|'salt'|'en13319'} */ (v)),
        },
        { kind: 'altitude', id: 'defaultAltitude', label: t('settings.conditions.altitude') },
      ],
    },
    {
      // The wait before flying (task 2026-11-13-98), used by the Desaturation tool, the logbook banner and the reminder.
      id: 'flight',
      title: t('settings.groups.flight'),
      rows: [
        {
          kind: 'choice',
          id: 'flightWait',
          label: t('settings.flight.label'),
          // « 12 h après une plongée, 18 h après plusieurs » under the label while the wait follows the dives (reglages-profil-deco-android).
          text: settings.flightWait === 'auto' ? t('settings.flight.autoShort') : undefined,
          value: flightWaitName(settings.flightWait),
          current: settings.flightWait,
          options: () =>
            FLIGHT_WAIT_MODES.map((mode) => ({
              value: mode,
              label: flightWaitName(mode),
              example: mode === 'auto' ? t('settings.flight.autoText') : undefined,
            })),
          set: (v) => setAppSetting('flightWait', /** @type {import('../lib/tools.js').FlightWaitMode} */ (v)),
        },
      ],
    },
    {
      // Réglages › Notifications (task 2026-11-19-308, reglages-notifications-android): the maintenance reminders, then the flight one.
      id: 'notifyMaintenance',
      title: t('settings.groups.notifyMaintenance'),
      rows: [
        {
          kind: 'switch',
          id: 'maintenanceNotify',
          label: t('settings.notifications.maintenance'),
          text: t('settings.notifications.maintenanceText'),
          checked: settings.maintenanceNotify,
          set: (v) => {
            setAppSetting('maintenanceNotify', v);
            afterNotifyChange();
          },
        },
        {
          kind: 'segmented',
          id: 'maintenanceLeadDays',
          label: t('settings.notifications.leadDays'),
          current: String(settings.maintenanceLeadDays),
          dimmed: !settings.maintenanceNotify,
          options: NOTIFY_CHOICES.map((n) => ({ value: String(n), label: t(n === 14 ? 'settings.notifications.weeks2' : 'settings.notifications.days', { n }) })),
          set: (v) => {
            setAppSetting('maintenanceLeadDays', /** @type {14|30|60} */ (Number(v)));
            afterNotifyChange();
          },
        },
        {
          kind: 'switch',
          id: 'maintenanceOverdue',
          label: t('settings.notifications.overdue'),
          text: t('settings.notifications.overdueText'),
          checked: settings.maintenanceOverdue,
          dimmed: !settings.maintenanceNotify,
          set: (v) => {
            setAppSetting('maintenanceOverdue', v);
            afterNotifyChange();
          },
        },
      ],
    },
    {
      // « Brevets et documents » (task 2026-11-19-309, reglages-notifications-android): the lead time is set in each document.
      id: 'notifyDocuments',
      title: t('settings.groups.notifyDocuments'),
      rows: [
        {
          kind: 'switch',
          id: 'documentNotify',
          label: t('settings.notifications.documents'),
          text: t('settings.notifications.documentsText'),
          checked: settings.documentNotify,
          set: (v) => {
            setAppSetting('documentNotify', v);
            afterDocumentNotifyChange();
          },
        },
      ],
    },
    {
      id: 'notifyDive',
      title: t('settings.groups.notifyDive'),
      rows: [
        {
          kind: 'switch',
          id: 'flightNotify',
          label: t('settings.notifications.flight'),
          text: t('settings.notifications.flightText'),
          checked: settings.flightNotify,
          set: (v) => setFlightNotify(v),
        },
      ],
    },
    {
      id: 'logbook',
      title: t('settings.groups.logbook'),
      rows: [
        { kind: 'switch', id: 'displayInvalidDives', label: t('settings.invalidDives.label'), text: t('settings.invalidDives.text'), checked: p.displayInvalidDives, set: async (v) => {
          await setCore({ displayInvalidDives: v });
          // The core's list leaves invalid dives out unless this is on.
          try {
            logbook.dives = await BenthicCore.listLoadedDives();
          } catch (e) {
            failed(e);
          }
        } },
        { kind: 'switch', id: 'extraEnvironmental', label: t('settings.extraConditions.label'), text: t('settings.extraConditions.text'), checked: p.extraEnvironmental, set: (v) => setCore({ extraEnvironmental: v }) },
        // Benthic+ only (task 2026-11-23-359): which originals of the synced photos and videos this device downloads on Wi-Fi.
        ...(diveMediaEnabled() ? /** @type {const} */ (['mediaPhotos', 'mediaVideos']).map((key) => ({
          kind: /** @type {const} */ ('choice'),
          id: key,
          label: t(`settings.${key}.label`),
          text: t(`settings.${key}.text`),
          value: t(`settings.mediaChoice.${policyOf(settings[key], DEFAULT_POLICY[key === 'mediaPhotos' ? 'photos' : 'videos'])}`),
          current: policyOf(settings[key], DEFAULT_POLICY[key === 'mediaPhotos' ? 'photos' : 'videos']),
          options: () => /** @type {const} */ (['all', 'recent', 'onDemand']).map((id) => ({ value: id, label: t(`settings.mediaChoice.${id}`) })),
          set: (/** @type {string} */ v) => setAppSetting(key, /** @type {'all'|'recent'|'onDemand'} */ (v)),
        })) : []),
        { kind: 'switch', id: 'salinityEdit', label: t('settings.salinity.label'), text: t('settings.salinity.text'), checked: p.salinityEdit, set: (v) => setCore({ salinityEdit: v }) },
        {
          kind: 'choice',
          id: 'downloadWater',
          label: t('settings.downloadWater.label'),
          text: t('settings.downloadWater.text'),
          value: downloadWaterName(settings.downloadWater),
          current: settings.downloadWater,
          options: () => /** @type {const} */ (['none', 'fresh', 'salt', 'en13319']).map((id) => ({ value: id, label: downloadWaterName(id), example: t(`settings.downloadWater.help.${id}`) })),
          set: (v) => setAppSetting('downloadWater', /** @type {'none'|'fresh'|'salt'|'en13319'} */ (v)),
        },
      ],
    },
    {
      id: 'equipment',
      title: t('settings.groups.equipment'),
      rows: [
        // "Types de bouteilles" first (task 2026-11-12-53).
        { kind: 'link', id: 'cylinderTypes', label: t('settings.cylinderTypes.label'), text: t('settings.cylinderTypes.text'), href: '/settings/cylinders/' },
        { kind: 'link', id: 'weightTypes', label: t('settings.weightTypes.label'), text: t('settings.weightTypes.text'), href: '/settings/weights/' },
        {
          kind: 'choice',
          id: 'defaultCylinder',
          label: t('settings.defaultCylinder.label'),
          text: t('settings.defaultCylinder.text'),
          value: p.defaultCylinder || t('settings.defaultCylinder.none'),
          current: p.defaultCylinder,
          options: () => cylinderChoices(p),
          set: async (v) => {
            await ensureCylinderType(v);
            setCore({ defaultCylinder: v });
          },
        },
        // Oxygen first, as the dive detail names the rebreather's cylinders (task 2026-11-26-403).
        rebreatherRow('defaultOxygen', t('settings.defaultCylinder.oxygen')),
        rebreatherRow('defaultDiluent', t('settings.defaultCylinder.diluent')),
        {
          kind: 'link',
          id: 'defaultBailout',
          label: t('settings.defaultCylinder.bailout'),
          text: t('settings.defaultCylinder.bailoutText'),
          value: settings.defaultBailout.join(', ') || t('settings.defaultCylinder.none'),
          href: '/settings/bailout',
        },
        { kind: 'switch', id: 'includeUnusedTanks', label: t('settings.unusedTanks.label'), text: t('settings.unusedTanks.text'), checked: p.includeUnusedTanks, set: (v) => setCore({ includeUnusedTanks: v }) },
      ],
    },
    {
      // What the dive profile shows: on the Affichage page (task 2026-11-14-121).
      id: 'profileDisplay',
      title: t('settings.groups.profile'),
      rows: [
        { kind: 'switch', id: 'showAverageDepth', label: t('settings.averageDepth'), checked: p.showAverageDepth, set: (v) => setCore({ showAverageDepth: v }) },
        { kind: 'switch', id: 'dcCeiling', label: t('settings.dcCeiling'), text: t('settings.dcCeilingText'), checked: p.dcCeiling, set: (v) => setCore({ dcCeiling: v }) },
        { kind: 'switch', id: 'redCeiling', label: t('settings.redCeiling'), text: t('settings.redCeilingText'), checked: p.redCeiling, dimmed: !p.dcCeiling, set: (v) => setCore({ redCeiling: v }) },
        { kind: 'switch', id: 'calcCeiling', label: t('settings.calcCeiling.label'), text: t('settings.calcCeiling.text'), checked: p.calcCeiling, set: (v) => setCore({ calcCeiling: v }) },
      ],
    },
    {
      // The rebreather's pO₂ graph, also on Affichage (task 2026-11-14-121).
      id: 'po2Graph',
      title: t('settings.groups.po2Graph'),
      rows: [
        { kind: 'switch', id: 'showCcrSensors', label: t('settings.rebreather.sensors'), text: t('settings.rebreather.sensorsText'), checked: p.showCcrSensors, set: (v) => setCore({ showCcrSensors: v }) },
        { kind: 'switch', id: 'showCcrSetpoint', label: t('settings.rebreather.setpoints'), text: t('settings.rebreather.setpointsText'), checked: p.showCcrSetpoint, set: (v) => setCore({ showCcrSetpoint: v }) },
        { kind: 'switch', id: 'showScrOcPo2', label: t('settings.rebreather.ocPo2'), checked: p.showScrOcPo2, set: (v) => setCore({ showScrOcPo2: v }) },
      ],
    },
    {
      id: 'deco',
      title: t('settings.groups.deco'),
      rows: [
        {
          kind: 'choice',
          id: 'decoModel',
          label: t('settings.deco.model'),
          text: t(p.decoModel === 'vpmb' ? 'settings.deco.orBuehlmann' : 'settings.deco.orVpmb'),
          value: t(p.decoModel === 'vpmb' ? 'settings.deco.vpmb' : 'settings.deco.buehlmann'),
          current: p.decoModel,
          options: () => [
            { value: 'buehlmann', label: t('settings.deco.buehlmann') },
            { value: 'vpmb', label: t('settings.deco.vpmb') },
          ],
          // One setting for the profile and the planner: display_deco_mode and planner_deco_mode.
          set: (v) => setCore({ decoModel: /** @type {'buehlmann'|'vpmb'} */ (v) }),
        },
        {
          kind: 'number',
          id: 'gf',
          label: t('settings.deco.gf'),
          text: t('settings.deco.gfText'),
          value: `${formatNumber(p.gfLow)} / ${formatNumber(p.gfHigh)}`,
          dialogText: t('settings.deco.gfDialog'),
          dimmed: p.decoModel === 'vpmb',
          wheels: () => [
            wheel(t('settings.deco.gfLow'), range(10, 150, 1), p.gfLow, defaults.gfLow, (v) => formatNumber(v)),
            wheel(t('settings.deco.gfHigh'), range(40, 150, 1), p.gfHigh, defaults.gfHigh, (v) => formatNumber(v)),
          ],
          set: ([low, high]) => setCore({ gfLow: 10 + low, gfHigh: 40 + high }),
        },
        {
          kind: 'number',
          id: 'vpmbConservatism',
          label: t('settings.deco.vpmbConservatism'),
          text: t('settings.deco.vpmbText'),
          value: `+${p.vpmbConservatism}`,
          dialogText: t('settings.deco.vpmbDialog'),
          dimmed: p.decoModel !== 'vpmb',
          wheels: () => [wheel(t('settings.deco.vpmbConservatism'), range(0, 4, 1), p.vpmbConservatism, defaults.vpmbConservatism, (v) => `+${v}`)],
          set: ([i]) => setCore({ vpmbConservatism: i }),
        },
        { kind: 'switch', id: 'o2narcotic', label: t('settings.deco.o2narcotic'), text: t('settings.deco.o2narcoticText'), checked: p.o2narcotic, set: (v) => setCore({ o2narcotic: v }) },
        {
          kind: 'number',
          id: 'bestMixEnd',
          label: t('settings.deco.bestMixEnd'),
          value: formatDepth(p.bestMixEndMm, p),
          dialogText: t('settings.deco.bestMixEndDialog'),
          wheels: () => [wheel(t('settings.deco.bestMixEnd'), depthWheel, p.bestMixEndMm, defaults.bestMixEndMm, (mm) => formatDepth(mm, p))],
          set: ([i]) => setCore({ bestMixEndMm: depthWheel[i] }),
        },
      ],
    },
    {
      id: 'partialPressures',
      title: t('settings.groups.partialPressures'),
      rows: [
        {
          kind: 'number',
          id: 'po2',
          label: t('settings.pp.po2'),
          text: t('settings.pp.po2Text'),
          value: `${formatNumber(p.po2MinMbar / 1000, 2)} – ${bar(p.po2MaxMbar, 1)}`,
          dialogText: t('settings.pp.po2Dialog', { unit: ppUnitLabel() }),
          dropdowns: true,
          wheels: () => [
            wheel(t('settings.pp.minimum'), range(0, 1000, 10), p.po2MinMbar, defaults.po2MinMbar, (v) => formatNumber(v / 1000, 2)),
            wheel(t('settings.pp.maximum'), range(500, 3000, 100), p.po2MaxMbar, defaults.po2MaxMbar, (v) => formatNumber(v / 1000, 1)),
          ],
          set: ([min, max]) => setCore({ po2MinMbar: min * 10, po2MaxMbar: 500 + max * 100 }),
        },
        {
          kind: 'number',
          id: 'pn2',
          label: t('settings.pp.pn2'),
          value: bar(p.pn2Mbar, 1),
          dialogText: t('settings.pp.thresholdDialog', { unit: ppUnitLabel() }),
          wheels: () => [wheel(t('settings.pp.pn2'), range(0, 10000, 100), p.pn2Mbar, defaults.pn2Mbar, (v) => formatNumber(v / 1000, 1))],
          set: ([i]) => setCore({ pn2Mbar: i * 100 }),
        },
        {
          kind: 'number',
          id: 'phe',
          label: t('settings.pp.phe'),
          value: bar(p.pheMbar, 1),
          dialogText: t('settings.pp.thresholdDialog', { unit: ppUnitLabel() }),
          wheels: () => [wheel(t('settings.pp.phe'), range(0, 20000, 100), p.pheMbar, defaults.pheMbar, (v) => formatNumber(v / 1000, 1))],
          set: ([i]) => setCore({ pheMbar: i * 100 }),
        },
        {
          kind: 'number',
          id: 'modPo2',
          label: t('settings.pp.mod'),
          value: bar(p.modPo2Mbar, 1),
          dialogText: t('settings.pp.modDialog', { unit: ppUnitLabel() }),
          wheels: () => [wheel(t('settings.pp.mod'), range(500, 3000, 100), p.modPo2Mbar, defaults.modPo2Mbar, (v) => formatNumber(v / 1000, 1))],
          set: ([i]) => setCore({ modPo2Mbar: 500 + i * 100 }),
        },
      ],
    },
    {
      id: 'rebreather',
      title: t('settings.groups.rebreather'),
      rows: [
        {
          kind: 'number',
          id: 'setpoint',
          label: t('settings.rebreather.setpoint'),
          text: t('settings.rebreather.setpointText'),
          value: bar(p.setpointMbar, 1),
          dialogText: t('settings.rebreather.setpointDialog', { unit: ppUnitLabel() }),
          wheels: () => [wheel(t('settings.rebreather.setpoint'), range(0, 10000, 100), p.setpointMbar, defaults.setpointMbar, (v) => formatNumber(v / 1000, 1))],
          set: ([i]) => setCore({ setpointMbar: i * 100 }),
        },
        { kind: 'switch', id: 'allowOcGasAsDiluent', label: t('settings.rebreather.ocDiluent'), checked: p.allowOcGasAsDiluent, set: (v) => setCore({ allowOcGasAsDiluent: v }) },
        {
          kind: 'number',
          id: 'o2consumption',
          label: t('settings.rebreather.o2consumption'),
          text: t('settings.rebreather.o2consumptionText'),
          value: `${o2RateText(p.o2ConsumptionMlMin, cuft, locale)} ${sacUnit()}`,
          dialogText: t(cuft ? 'settings.rebreather.o2consumptionDialogCuft' : 'settings.rebreather.o2consumptionDialog'),
          wheels: () => {
            // The core keeps ml/min; the wheel lists them in the Volume unit.
            const ml = o2RateValues(cuft);
            return [wheel(t('settings.rebreather.o2consumption'), ml, p.o2ConsumptionMlMin, defaults.o2ConsumptionMlMin, (v) => o2RateText(v, cuft, locale))];
          },
          set: ([i]) => setCore({ o2ConsumptionMlMin: o2RateValues(cuft)[i] }),
        },
        {
          kind: 'number',
          id: 'pscrRatio',
          label: t('settings.rebreather.dilution'),
          value: `1:${formatNumber(Math.round(1000 / p.pscrRatio))}`,
          dialogText: t('settings.rebreather.dilutionDialog'),
          // The diver chooses N of 1:N; the core keeps 1000 / N (pscr_ratio).
          wheels: () => [wheel(t('settings.rebreather.dilution'), range(1, 100, 1), Math.round(1000 / p.pscrRatio), Math.round(1000 / defaults.pscrRatio), (n) => `1:${formatNumber(n)}`)],
          set: ([i]) => setCore({ pscrRatio: Math.round(1000 / (1 + i)) }),
        },
      ],
    },
    {
      id: 'computers',
      title: t('settings.groups.computers'),
      // Benthic+: each computer is a piece of Profil › Équipement, where its duplicates are merged (task 2026-12-03-481).
      rows: isSubscriber()
        ? []
        : [{ kind: 'link', id: 'logbookComputers', label: t('settings.logbookComputers.title'), text: t('settings.logbookComputers.rowText'), href: '/settings/computers/' }],
    },
    {
      // The settings used when downloading (task 2026-11-12-51); the remembered
      // computers follow it in the page.
      id: 'download',
      title: t('settings.groups.download'),
      rows: [
        {
          // Task 2026-12-01-473: the first row of « Téléchargement »; its text names the device.
          kind: 'switch',
          id: 'syncComputerClock',
          label: t('settings.computers.syncClock'),
          text: t(`settings.computers.syncClockText.${desktopApp ? 'desktop' : layout.phone ? 'phone' : 'tablet'}`),
          checked: settings.syncComputerClock,
          set: (v) => setAppSetting('syncComputerClock', v),
        },
        {
          kind: 'switch',
          id: 'showAllBluetooth',
          label: t('settings.computers.showAll'),
          text: t('settings.computers.showAllText'),
          checked: settings.showAllBluetooth,
          set: (v) => setAppSetting('showAllBluetooth', v),
        },
      ],
    },
    {
      id: 'display',
      title: t('settings.groups.display'),
      rows: [
        {
          kind: 'choice',
          id: 'theme',
          label: t('settings.display.theme'),
          text: settings.theme === 'system' ? t('settings.display.themeText') : undefined,
          value: settings.theme === 'system' ? t('settings.system') : t(`settings.display.${settings.theme}`),
          current: settings.theme,
          options: () => [
            { value: 'system', label: t('settings.system') },
            { value: 'light', label: t('settings.display.light') },
            { value: 'dark', label: t('settings.display.dark') },
          ],
          set: (v) => {
            const theme = /** @type {'system'|'light'|'dark'} */ (v);
            setAppSetting('theme', theme);
            applyTheme(theme);
          },
        },
      ],
    },
  ]);

  /** @param {'system'|'light'|'dark'} theme */
  function applyTheme(theme) {
    /** @type {any} */ (f7).setDarkMode?.(theme === 'system' ? 'auto' : theme === 'dark');
  }

  // --- Search -------------------------------------------------------------------

  /** @param {string} s */
  const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const query = $derived(fold(search.trim()));

  /** @param {{ label: string, text?: string, value?: string }} row @param {string} groupTitle */
  function matches(row, groupTitle) {
    if (!query) return true;
    return [row.label, row.text ?? '', row.value ?? '', groupTitle].some((s) => fold(s).includes(query));
  }

  /** The rows shown in each group while searching. */
  const shown = $derived(
    groups.map((group) => {
      const title = group.title || t('settings.groups.units');
      return { ...group, rows: group.rows.filter((row) => matches(row, title)) };
    }),
  );
  const unitsShown = $derived(!query || matches({ label: t('settings.unitSystem.label'), text: t('settings.unitSystem.note') }, t('settings.groups.units')));
  /** The remembered computers, under "Téléchargement": shown when there are some and they match the search. */
  const computersShown = $derived(
    computers.length > 0 &&
      (!query ||
        matches({ label: t('settings.computers.overline', { n: computers.length }) }, t('settings.groups.download')) ||
        computers.some((c) => matches({ label: `${c.vendor} ${c.product}` }, t('settings.groups.download')))),
  );
  const advancedShown = $derived(!query || matches({ label: t('settings.advanced.reset'), text: t('settings.advanced.resetText') }, t('settings.groups.advanced')));
  /** « Envoyer les rapports d’erreurs » (task 2026-12-06-528; reglages-avance-android, ios-reglages-avance): off until the diver turns it on. */
  const consentRow = $derived({ kind: /** @type {const} */ ('switch'), id: 'errorReports', label: t('errorReports.label'), text: t('errorReports.help'), checked: reportConsent.on, set: setReportConsent });
  const privacyShown = $derived(!query || matches(consentRow, t('settings.advanced.privacy')));
  const decoWarningShown = $derived(shown.find((g) => g.id === 'deco')?.rows.length);
  const nothingShown = $derived(!shown.some((g) => g.rows.length) && !unitsShown && !computersShown && !advancedShown && !privacyShown);

  /** @param {string} id */
  const group = (id) => /** @type {{ id: string, title: string, rows: Row[] }} */ (shown.find((g) => g.id === id));

  // --- Overview and subpages (task 2026-11-13-111) -------------------------------

  /** A row of the whole list, search or not. @param {string} id @returns {any} */
  const rowOf = (id) => groups.flatMap((g) => g.rows).find((r) => r.id === id);

  /** The short form of a value: "English" from "English, as the device". @param {any} row */
  const short = (row) => (row?.text && row.text.includes(',') ? row.text.split(',')[0].trim() : (row?.value ?? ''));

  /** @param {string} s */
  const lower = (s) => s.charAt(0).toLocaleLowerCase() + s.slice(1);

  /**
   * The overview's cards: each row opens a subpage and
   * says the current values in one line. `groups`: the groups of rows of the subpage.
   * `value`: on iPhone, the rows of « Général » show one value on the right instead of the summary (ios-reglages-apercu).
   * @type {{ id: string, rows: { id: string, icon: string, href: string, summary: string, value?: string }[] }[]}
   */
  const cards = $derived([
    {
      id: 'general',
      rows: [
        { id: 'display', icon: 'M12 3a9 9 0 1 0 0 18V3z M12 3a9 9 0 0 1 0 18', href: '/settings/display', summary: t('settings.overview.theme', { value: lower(rowOf('theme')?.value ?? '') }), value: rowOf('theme')?.value ?? '' },
        {
          id: 'language',
          icon: 'M4 5h9 M8.5 3v2 M6 5c1 4 4 7 7 8 M11 5c-1 4-4 7-7 8 M13 20l4-9 4 9 M14.5 17h5',
          href: '/settings/language',
          summary: [short(rowOf('appLanguage')), short(rowOf('timeFormat')), t('settings.overview.paper', { value: short(rowOf('paperSize')) })].join(' · '),
          value: short(rowOf('appLanguage')),
        },
        // After Langue et formats (tasks 2026-11-30-457 and 2026-12-01-464); the reminders that are on (reglages-apercu-android).
        {
          id: 'notifications',
          icon: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4z M10 21h4',
          href: '/settings/notifications',
          summary: [settings.maintenanceNotify && t('settings.overview.notifyMaintenance'), settings.flightNotify && t('settings.overview.notifyFlight')].filter(Boolean).join(' · ') || t('settings.overview.notifyNone'),
          value: t(settings.maintenanceNotify || settings.flightNotify || settings.documentNotify ? 'settings.notifications.onIos' : 'settings.notifications.offIos'),
        },
        {
          id: 'units',
          icon: 'M3 17h18v-6H3z M7 11v3 M11 11v2 M15 11v3 M19 11v2',
          href: '/settings/units',
          summary: t('settings.overview.units', {
            system: t(`settings.unitSystem.${p.unitSystem}`),
            units: `${['length', 'pressure', 'weight'].map((k) => lower(rowOf(k)?.value ?? '')).join(', ')} · ${rowOf('temperature')?.value ?? ''}`,
          }),
          value: t(`settings.unitSystem.${p.unitSystem}`),
        },
      ],
    },
    {
      id: 'diving',
      rows: [
        { id: 'logbook', icon: 'M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z M9 8h6 M9 12h6', href: '/settings/logbook', summary: t('settings.overview.logbook') },
        {
          id: 'equipment',
          icon: 'M10.6 3v2c-2.5.5-4.5 2.7-4.5 5.7V19c0 1.7 1.3 2.5 3 2.5h5.8c1.7 0 3-.8 3-2.5v-8.3c0-3-2-5.2-4.5-5.7V3z',
          href: '/settings/equipment',
          summary: [t('settings.overview.cylinderTypes'), p.defaultCylinder].filter(Boolean).join(' · '),
        },
        {
          id: 'decompression',
          icon: 'M3 5l3 7 4 3 5 1 3-4 3-7',
          href: '/settings/decompression',
          summary: [String(rowOf('decoModel')?.value ?? '').replace(/\s+ZH\S*/u, ''), rowOf('gf')?.dimmed || !rowOf('gf')?.value ? '' : `GF ${rowOf('gf').value.replace(/\s/g, '')}`].filter(Boolean).join(', '),
        },
        {
          id: 'gases',
          icon: 'M8 21V9a4 4 0 0 1 8 0v12z M12 5V3 M8 14h8',
          href: '/settings/gases',
          summary: [t('settings.overview.po2', { value: String(rowOf('po2')?.value ?? '').split('–').pop()?.trim() ?? '' }), !ios && t('settings.overview.setpoint', { value: rowOf('setpoint')?.value ?? '' })].filter(Boolean).join(' · '),
        },
        {
          id: 'tools',
          icon: 'M14 6l4 4 M4 20l8-8 M13 5l6 6-3 3-6-6z',
          href: '/settings/tools',
          summary: [rowOf('defaultWater')?.value, t('settings.overview.altitude', { value: `${formatNumber(defaultAltitude)}\u00A0${depthUnit(p)}` })].join(' · '),
        },
      ],
    },
    {
      id: 'devices',
      rows: [
        {
          id: 'download',
          icon: 'M7 4h10v16H7z M10 8h4 M12 16h.01',
          href: '/settings/download',
          summary: computers.length ? t('settings.overview.remembered', { name: computerName(computers[0]) }) : t('settings.overview.noComputer'),
        },
        {
          id: 'advanced',
          icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 7.5 4 7 3 10l2 1v2l-2 1 1 3 2-.5 1.5 1.5-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z',
          href: '/settings/advanced',
          // iPhone: the name alone (ios-reglages-apercu).
          summary: ios ? '' : t('settings.overview.advanced'),
        },
        // Desktop, Windows and Linux: À propos is the last row of Réglages (task 2026-11-15-169);
        // the Mac has it in its menu bar.
        ...(desktopApp && !desktopMac
          ? [{ id: 'about', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v6 M12 7.5v.5', href: '/about', summary: t('settings.overview.version', { version: __APP_VERSION__ }) }]
          : []),
      ],
    },
  ]);

  /** Tablet: the overview shows its first subpage beside it when nothing is shown there yet. */
  function openFirstSubpage() {
    if (section || !layout.split || !f7router) return;
    const detail = f7router.currentRoute?.path ?? '';
    // Adaptive page: arriving from the desktop layout, the subpage of the category chosen there.
    const chosen = CATEGORIES.find((c) => c.id === deskState.category)?.section;
    if (!detail.startsWith('/settings/') || detail === '/settings/') f7router.navigate(`/settings/${chosen ?? 'display'}`, { reloadDetail: true });
  }

  /** The overview: no subpage and no search. */
  const overview = $derived(!section && !query);

  /**
   * Whether a part of the page is shown: on its subpage, or on the overview while searching
   * (the search still finds every row).
   * @param {string} id
   */
  const inPage = (id) => section === id || (!section && !!query);

  // --- Actions ------------------------------------------------------------------

  /** @param {Row} row @param {HTMLElement} anchor the touched row, where a choice menu opens */
  async function open(row, anchor) {
    if (row.kind === 'choice') {
      try {
        dialog = { kind: 'choice', row, options: await row.options(), anchor };
      } catch (e) {
        failed(e);
      }
    } else if (row.kind === 'number') {
      dialog = { kind: 'number', row };
    } else if (row.kind === 'link' && row.action && !row.disabled) {
      row.action();
    } else if (row.kind === 'link' && row.href && !row.disabled) {
      f7.views.current.router.navigate(row.href);
    }
  }

  /** @param {'metric'|'imperial'|'personalize'} system */
  function setUnitSystem(system) {
    if (system !== p.unitSystem) setCore({ unitSystem: system });
  }

  /** @param {{ vendor: string, product: string }} c */
  const computerName = (c) => [c.vendor, c.product].filter(Boolean).join(' ');

  /**
   * The ⋮ menu of a remembered dive computer (reglages-menu-android.dc.html).
   * @param {MouseEvent} e
   * @param {{ slot: number, vendor: string, product: string }} computer
   */
  function computerMenu(e, computer) {
    const name = computerName(computer);
    // The shared menu style (theme.css, bc-menu): Android, a 24 dp leading
    // icon (the "delete" one of Icon.svelte); iOS, the icon at the end.
    const icon = `<svg class="bc-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${f7.theme === 'ios' ? 1.8 : 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l1 13h9l1-13M9.5 7V4.5h5V7"/></svg>`;
    const item = (/** @type {string} */ action, /** @type {string} */ label) =>
      f7.theme === 'ios'
        ? `<li><a href="#" class="item-link item-content popover-close destructive" data-action="${action}"><div class="item-inner"><div class="item-title">${escapeHtml(label)}</div><div class="item-after">${icon}</div></div></a></li>`
        : `<li><a href="#" class="item-link item-content popover-close" data-action="${action}"><div class="item-media">${icon}</div><div class="item-inner"><div class="item-title">${escapeHtml(label)}</div></div></a></li>`;
    const target = /** @type {HTMLElement} */ (e.currentTarget);
    const popover = f7.popover.create({
      targetEl: target,
      // Under the ⋮, its right edge on the button's (Christian, 3 December 2026).
      verticalPosition: 'bottom',
      content: `<div class="popover bc-menu bc-computer-menu"><div class="popover-inner"><div class="list no-chevron"><ul>${item('forget', t('settings.computers.forgetOne'))}</ul></div></div></div>`,
      on: {
        opened(/** @type {any} */ p) {
          p.$el.find('[data-action]').on('click', (/** @type {Event} */ ev) => {
            ev.preventDefault();
            const action = /** @type {HTMLElement} */ (ev.currentTarget).dataset.action;
            // Only "Forget": a remembered computer has no serial number, so no
            // nickname to rename in the logbook (Christian's choice).
            if (action === 'forget')
              confirmAction({
                title: t('settings.computers.forgetOneTitle', { name }),
                text: t('settings.computers.forgetOneText'),
                action: t('settings.computers.forget'),
                onConfirm: () => forget(computer.slot),
              });
          });
        },
        closed: () => popover.destroy(),
      },
    });
    alignUnderButton(popover, target);
    popover.open();
  }

  /** @param {number} slot 1 to 4, 0 for all */
  async function forget(slot) {
    try {
      logbook.prefs = await forgetDiveComputers(slot);
    } catch (e) {
      failed(e);
    }
  }

  function confirmReset() {
    confirmAction({
      title: t('settings.advanced.resetTitle'),
      text: t('settings.advanced.resetConfirm'),
      action: t('settings.advanced.resetAction'),
      onConfirm: async () => {
        try {
          logbook.prefs = await resetAllSettings(defaults);
          applyTheme('system');
          refreshContrast();
          showSnackbar(t('settings.advanced.resetDone'));
        } catch (e) {
          failed(e);
        }
      },
    });
  }

  // --- The desktop layout (task 2026-11-15-202) -----------------------------------------------

  /** @type {HTMLInputElement|undefined} */
  let searchField = $state();
  const searching = $derived(desk && !!search.trim());

  /** « Ctrl++ et Ctrl+- » (⌘ on the Mac): the keys of « Taille du texte ». */
  const textKeys = $derived(t('desktopSettings.textSize.keys', desktopMac ? { plus: '⌘+', minus: '⌘-' } : { plus: 'Ctrl++', minus: 'Ctrl+-' }));

  /** Where the logbook is kept on this computer: the folder the bridge calls userData, then carnet. */
  const logbookPath = (() => {
    const base = /** @type {any} */ (typeof window === 'undefined' ? null : window).benthicDesktop?.paths?.userData ?? '';
    return base ? `${base}${base.includes('\\') ? '\\' : '/'}carnet` : '';
  })();

  /** « Afficher dans le dossier »: the system's file manager, on the logbook's folder. */
  async function showLogbookFolder() {
    try {
      await /** @type {any} */ (window).benthicDesktop.showInFolder({ path: logbookPath });
    } catch (e) {
      failed(e);
    }
  }

  /**
   * One block of the category pages: a group of the phone's rows, or one of the few rows that
   * exist on the desktop only. null when there is nothing to show.
   * @param {string} id
   * @returns {{ title: string, rows: any[], warning?: string, note?: string }|null}
   */
  /** The rows of the « Décompression » card of the desktop; the others go under « Gaz narcotiques ». */
  const DECO_MODEL_ROWS = ['decoModel', 'gf', 'vpmbConservatism'];

  function deskBlock(id) {
    const group = groups.find((g) => g.id === id);
    switch (id) {
      case 'unitSystem':
        return { title: t('desktopSettings.system'), rows: [{ kind: 'unitSystem', id: 'unitSystem', label: t('settings.unitSystem.label') }], note: t('settings.unitSystem.note') };
      case 'units2':
        return { title: t('desktopSettings.unitValues'), rows: group?.rows ?? [] };
      // The text size is a row of the « Apparence » card, under the theme, as bureau-reglages-affichage draws it (it had a
      // card of its own, without a line between the two: Christian, 30 November 2026).
      case 'textSize':
        return null;
      case 'startup':
        return desktopApp
          ? {
              title: '',
              rows: [
                {
                  kind: 'choice',
                  id: 'startup',
                  label: t('desktopCloud.startup.label'),
                  text: t('desktopCloud.startup.text'),
                  value: t(`desktopCloud.startup.${startupMode}`),
                  current: startupMode,
                  options: () => STARTUP_MODES.map((mode) => ({ value: mode, label: t(`desktopCloud.startup.${mode}`) })),
                  set: async (/** @type {string} */ v) => {
                    try {
                      startupMode = (await /** @type {any} */ (window).benthicDesktop.logbooks.setStartup({ mode: v })).mode;
                    } catch (e) {
                      failed(e);
                    }
                  },
                },
              ],
            }
          : null;
      // « Fichier du carnet »: the location, then « Ouvrir au démarrage » in the same card (bureau-reglages-carnet).
      case 'logbookFile': {
        const rows = [...(logbookPath ? [{ kind: 'file', id: 'logbookLocation', label: t('desktopSettings.file.location'), value: logbookPath }] : []), ...(deskBlock('startup')?.rows ?? [])];
        return desktopApp && rows.length ? { title: t('desktopSettings.file.title'), rows } : null;
      }
      // The remembered computers are rows of « Téléchargement », each with « Oublier » (bureau-reglages-ordinateurs).
      case 'computersKnown':
        return null;
      case 'download':
        return group || computers.length
          ? {
              title: t('settings.groups.download'),
              rows: [
                ...(group?.rows ?? []),
                ...computers.map((c) => ({ kind: 'computer', id: `computer${c.slot}`, label: t('desktopSettings.forget.label'), text: computerName(c), computer: c })),
              ],
            }
          : null;
      // bureau-reglages-avance: a titled card, « Réinitialiser… » on its row, the note under the card.
      // « Confidentialité »: the error reports' switch, as on the phones (task 2026-12-06-528).
      case 'privacy':
        return { title: t('settings.advanced.privacy'), rows: [consentRow] };
      case 'reset':
        return { title: t('settings.groups.advanced'), rows: [{ kind: 'reset', id: 'reset', label: t('settings.advanced.reset'), text: t('desktopSettings.advanced.resetText') }], aside: t('desktopSettings.advanced.note') };
      // Équipement (task 2026-11-19-287, bureau-reglages-equipement): the cylinders added to new dives, then the
      // cylinder types with their two switches. The phone's « Types de bouteilles » link is the card itself here.
      case 'equipment':
        return group
          ? {
              title: t('desktopSettings.equipment.defaults'),
              rows: group.rows
                .filter((row) => ['defaultCylinder', 'defaultDiluent', 'defaultOxygen', 'defaultBailout'].includes(row.id))
                .map((row) => (row.id === 'defaultBailout' ? { ...row, kind: 'bailout', text: row.value, value: '' } : row)),
            }
          : null;
      // Types de lest (task 2026-11-26-403, bureau-reglages-equipement-lest): the list is the card itself; the one row is what the search finds.
      case 'weightTypes':
        return {
          title: t('settings.weights.title'),
          custom: 'weightTypes',
          rows: [{ kind: 'weightTypes', id: 'weightTypesList', label: t('settings.weights.title'), text: t('settings.weights.intro') }],
        };
      case 'cylinderTypes':
        return {
          title: t('settings.cylinders.title'),
          custom: 'cylinderTypes',
          rows: (groups.find((g) => g.id === 'equipment')?.rows ?? []).filter((row) => row.kind === 'switch'),
        };
      // bureau-reglages-decompression: the warning first, the model and its factors, then « Gaz narcotiques » and the note.
      case 'deco':
        return group ? { title: group.title, rows: group.rows.filter((r) => DECO_MODEL_ROWS.includes(r.id)), warning: t('settings.deco.warning') } : null;
      case 'decoGas': {
        const deco = groups.find((g) => g.id === 'deco');
        return deco ? { title: t('desktopSettings.narcoticGases'), rows: deco.rows.filter((r) => !DECO_MODEL_ROWS.includes(r.id)), aside: t('settings.deco.note') } : null;
      }
      // The theme and the text size under « Apparence » (bureau-reglages-affichage).
      case 'display': {
        const size = desktopApp ? [{ kind: 'textSize', id: 'textSize', label: t('desktopSettings.textSize.label'), text: t('desktopSettings.textSize.text', { keys: textKeys }), value: t(`desktopSettings.textSize.${textSize.id}`) }] : [];
        if (!group) return size.length ? { title: t('settings.groups.appearance'), rows: size } : null;
        // The theme first, the text size under it, then the other rows of the group.
        // The desktop's own helper line: « comme l’ordinateur » (bureau-reglages-affichage).
        const [first, ...rest] = group.rows.map((row) => (row.id === 'theme' && row.text ? { ...row, text: t('desktopSettings.display.themeText') } : row));
        // « Contraste élevé » under the text size (bureau-reglages-affichage), « Système » first (Christian, 30 November 2026).
        const contrast = desktopApp
          ? [
              {
                kind: 'choice',
                id: 'contrast',
                label: t('desktopSettings.contrast.label'),
                text: settings.contrast === 'system' ? t('desktopSettings.contrast.text') : undefined,
                value: t(`desktopSettings.contrast.${settings.contrast}`),
                current: settings.contrast,
                options: () => CONTRAST_CHOICES.map((value) => ({ value, label: t(`desktopSettings.contrast.${value}`) })),
                set: (/** @type {string} */ v) => {
                  setAppSetting('contrast', /** @type {'system'|'off'|'on'} */ (v));
                  refreshContrast();
                },
              },
            ]
          : [];
        return { title: t('settings.groups.appearance'), rows: [first, ...size, ...contrast, ...rest] };
      }
      // Outils (bureau-reglages-outils): « Valeurs de départ », the water type as a segmented button, the altitude, a helper line under each.
      // « Français, comme le système » (bureau-reglages-langue).
      case 'language':
        return group
          ? { title: group.title, rows: group.rows.map((row) => (row.id === 'appLanguage' && row.text ? { ...row, text: t('desktopSettings.languageText', { language: languageNames[deviceLanguage] }) } : row)) }
          : null;
      // Profil de plongée (bureau-reglages-affichage): the desktop's shorter helper lines, none under « Plafond donné par l’ordinateur ».
      case 'profileDisplay':
        return group
          ? {
              title: group.title,
              rows: group.rows.map((row) =>
                row.id === 'showAverageDepth' ? { ...row, text: t('desktopSettings.display.averageDepthText') } : row.id === 'redCeiling' ? { ...row, text: t('desktopSettings.display.redCeilingText') } : row.id === 'dcCeiling' ? { ...row, text: undefined } : row,
              ),
            }
          : null;
      case 'conditions':
        return group
          ? {
              title: t('desktopSettings.tools.title'),
              rows: group.rows.map((row) => ({ ...row, text: t(row.id === 'defaultWater' ? 'desktopSettings.tools.waterText' : 'desktopSettings.tools.altitudeText') })),
              note: t('desktopSettings.tools.note'),
            }
          : null;
      case 'flight':
        return group ? { title: group.title, rows: group.rows, note: t('settings.flight.note') } : null;
      // Notifications: the template of the other pages (« tall », decided on 30 November 2026), a note under each card, the 9 h note under the last.
      case 'notifyMaintenance':
        return group ? { title: group.title, rows: group.rows, note: t('settings.notifications.leadNote') } : null;
      case 'notifyDocuments':
        return group ? { title: group.title, rows: group.rows, note: t('settings.notifications.documentsNote') } : null;
      case 'notifyDive':
        return group ? { title: group.title, rows: group.rows, note: t('settings.notifications.noteDesktop') } : null;
      default:
        return group ? { title: group.title, rows: group.rows } : null;
    }
  }

  /** Every block of every category, in the order of the left column. */
  const deskBlocks = $derived(
    desk
      ? CATEGORIES.flatMap((cat) =>
          cat.groups.flatMap((id) => {
            const block = deskBlock(id);
            return block && block.rows.length ? [{ ...block, id, category: cat.id }] : [];
          }),
        )
      : [],
  );
  const pageBlocks = $derived(deskBlocks.filter((b) => b.category === deskState.category));
  /** How the page draws its rows: its mock-up's (desktop-settings.js); the results of a search and Ordinateurs du carnet as « tall ». */
  const paneLook = $derived(searching ? 'tall' : deskState.sub ? 'compact' : (CATEGORIES.find((c) => c.id === deskState.category)?.look ?? 'tall'));
  const found = $derived(searchBlocks(deskBlocks, search));

  /** @param {string} id */
  function chooseCategory(id) {
    search = '';
    deskState.category = id;
    deskState.sub = '';
    // Kept for the tablet layout: its overview marks the row of this category.
    const group = CATEGORIES.find((c) => c.id === id)?.section;
    if (group) selected.id = group;
  }

  /** The one-line summary of a phone subpage, as the tablet overview builds it (task 2026-11-30-462). @param {string} section */
  const summaryOf = (section) => cards.flatMap((card) => card.rows).find((row) => row.id === section)?.summary ?? '';

  /** « Affichage et Profil et décompression »: the categories of the results. @param {{ category: string }[]} blocks */
  function listCategories(blocks) {
    const names = categoriesOf(blocks).map((id) => t(`desktopSettings.categories.${id}`));
    try {
      return new Intl.ListFormat(document.documentElement.lang || undefined, { type: 'conjunction' }).format(names);
    } catch {
      return names.join(', ');
    }
  }

  /** Rows of Réglages › Unités that open a menu on the desktop: a name, the value on the right (task 2026-11-24-392). */
  const UNIT_MENU_ROWS = ['length', 'pressure', 'ppUnit', 'volume', 'temperature', 'weight', 'verticalSpeed'];
  /** The rows the mock-ups draw as an outlined segmented button (bureau-reglages-affichage, -langue, -outils); every other choice is a drop-down field. */
  const SEGMENTED_ROWS = ['theme', 'contrast', 'dateFormat', 'timeFormat', 'paperSize', 'defaultWater'];
  /** Drop-down fields 220 px wide (bureau-reglages-langue, -decompression); the others are 200. */
  const WIDE_FIELD_ROWS = ['appLanguage', 'decoModel'];

  /** The choices of a row drawn as a segmented button (else null). @param {any} row */
  function smallChoice(row) {
    if (!SEGMENTED_ROWS.includes(row.id)) return null;
    try {
      const options = row.options();
      if (!Array.isArray(options) || options.length < 2 || options.length > 4) return null;
      const list = options.map((/** @type {Option} */ o) => ({ value: o.value, label: o.short ?? o.label }));
      return list;
    } catch {
      return null;
    }
  }

  /** ↑ ↓ move from one category to the next. @param {KeyboardEvent} e */
  function categoryKey(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const at = CATEGORIES.findIndex((c) => c.id === deskState.category);
    const next = CATEGORIES[Math.max(0, Math.min(CATEGORIES.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
    chooseCategory(next.id);
    queueMicrotask(() => /** @type {HTMLElement|null} */ (document.querySelector(`.bc-desktop-settings--category[data-category="${next.id}"]`))?.focus());
  }

  // Ctrl+F (⌘F) goes to the search field, on this page only.
  $effect(() => {
    if (!desk) return;
    /** @param {KeyboardEvent} e */
    const keydown = (e) => {
      if (!(desktopMac ? e.metaKey : e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'f') return;
      if (!windowed && navigation.section !== 'account') return;
      e.preventDefault();
      searchField?.focus();
      searchField?.select();
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });

  // The Mac's separate window carries the chosen category's name as its title.
  $effect(() => {
    if (desk && windowed) document.title = searching ? t('settings.title') : t(`desktopSettings.categories.${deskState.category}`);
  });</script>

{#snippet rowView(/** @type {Row} */ row)}
  {#if row.kind === 'switch'}
    <label class="bc-settings--row" class:bc-settings--dimmed={row.dimmed}>
      <span class="bc-settings--texts">
        <span class="bc-settings--label">{row.label}</span>
        {#if row.text}<span class="bc-settings--supporting">{row.text}</span>{/if}
      </span>
      <span class="toggle">
        <input type="checkbox" checked={row.checked} disabled={row.dimmed} onchange={(e) => row.set(e.currentTarget.checked)} />
        <span class="toggle-icon"></span>
      </span>
    </label>
  {:else if row.kind === 'altitude'}
    <!-- A row with the altitude typed on its right, in the length unit of Unités, no list (reglages-outils-android, Christian, 30 November 2026). -->
    <label class="bc-settings--row bc-settings--altitude-row">
      <span class="bc-settings--texts"><span class="bc-settings--label">{row.label}</span></span>
      <span class="bc-settings--value">
        <AltitudeInput
          value={defaultAltitude}
          feet={p.length === 'ft'}
          unit={depthUnit(p)}
          ariaLabel={`${row.label} (${depthUnit(p)})`}
          onchange={(v) => setAppSetting('defaultAltitudeMm', depthToMm(v, p.length === 'ft'))}
        />
      </span>
    </label>
  {:else if row.kind === 'segmented'}
    <div class="bc-settings--segmented-row" class:bc-settings--dimmed={row.dimmed}>
      <span class="bc-settings--texts">
        <span class="bc-settings--label">{row.label}</span>
        {#if row.text}<span class="bc-settings--supporting">{row.text}</span>{/if}
      </span>
      <ButtonGroup ariaLabel={row.label} value={row.current} options={row.options} outlined fill onchange={(v) => !row.dimmed && row.set(v)} />
    </div>
  {:else if row.kind === 'info'}
    <div class="bc-settings--row">
      <span class="bc-settings--texts"><span class="bc-settings--label">{row.label}</span></span>
      <span class="bc-settings--value">{row.value}</span>
    </div>
  {:else}
    <button
      type="button"
      class="bc-settings--row"
      class:bc-settings--dimmed={'dimmed' in row && row.dimmed}
      disabled={row.kind === 'link' && row.disabled}
      aria-haspopup={row.kind === 'link' ? undefined : row.kind === 'choice' ? 'listbox' : 'dialog'}
      onclick={(e) => open(row, e.currentTarget)}
    >
      <span class="bc-settings--texts">
        <span class="bc-settings--label">{row.label}</span>
        {#if row.text}<span class="bc-settings--supporting">{row.text}</span>{/if}
      </span>
      {#if row.kind === 'link' && row.badge}<span class="badge">{row.badge}</span>{/if}
      {#if row.kind !== 'link' || row.value}<span class="bc-settings--value">{row.value}</span>{/if}
      <!-- A chevron only when the row opens a page; a menu, a dialog or an action has none (system-design, « Trailing chevron »).
           iPhone and iPad: every value row has its small grey chevron (ios-reglages-*). -->
      {#if (row.kind === 'link' && row.href) || (ios && (row.kind === 'choice' || row.kind === 'number'))}<svg class="bc-settings--chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"></path></svg>{/if}
    </button>
  {/if}
{/snippet}

{#snippet groupView(/** @type {string} */ id, /** @type {boolean} */ titled = true, /** @type {string} */ variant = '')}
  {@const g = group(id)}
  {#if g?.rows.length}
    {#if titled}<h2 class="bc-settings--title" class:bc-settings--small-title={variant === 'notify'}>{g.title}</h2>{/if}
    <div class="bc-settings--surface" class:bc-settings--notify={variant === 'notify'} role="list">
      {#each g.rows as row (row.id)}<div role="listitem">{@render rowView(row)}</div>{/each}
    </div>
  {/if}
{/snippet}

<!-- The desktop Réglages (task 2026-11-15-202, bureau-reglages*): the categories on the left, the
     chosen category's cards on the right, a search across every category. Same rows as the phone. -->
{#snippet hl(/** @type {string} */ text)}{#each highlightParts(text, search) as part, i (i)}{#if part.hit}<mark class="bc-desktop-settings--hit">{part.text}</mark>{:else}{part.text}{/if}{/each}{/snippet}

{#snippet deskSearchField()}
  <div class="bc-desktop-settings--search">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"></circle><path d="M15 15l5 5"></path></svg>
    <input
      type="search"
      bind:this={searchField}
      bind:value={search}
      placeholder={t(windowed ? 'desktopSettings.searchShort' : 'desktopSettings.search')}
      aria-label={t('desktopSettings.search')}
      onkeydown={(e) => e.key === 'Escape' && search && ((search = ''), e.stopPropagation())}
    />
    {#if search}<SearchClear onclear={() => (search = '')} />{:else if !windowed}<kbd class="bc-desktop-settings--kbd">{desktopMac ? '⌘F' : 'Ctrl+F'}</kbd>{/if}
  </div>
{/snippet}

{#snippet deskRow(/** @type {any} */ row, /** @type {string} */ lead)}
  {@const whole = row.kind === 'link' || UNIT_MENU_ROWS.includes(row.id)}
  {@const small = row.kind === 'choice' ? smallChoice(row) : null}
  {@const menu = row.kind === 'choice' && UNIT_MENU_ROWS.includes(row.id)}
  {@const sample = small && (row.id === 'dateFormat' || row.id === 'timeFormat')}
  <svelte:element
    this={row.kind === 'switch' ? 'label' : 'div'}
    class="bc-desktop-settings--row"
    class:bc-desktop-settings--dimmed={row.dimmed}
    role={row.kind === 'switch' ? undefined : 'listitem'}
  >
    <span class="bc-desktop-settings--texts">
      <span class="bc-desktop-settings--label">{@render hl(row.label)}</span>
      {#if lead || (row.text && row.kind !== 'file' && !sample)}
        <span class="bc-desktop-settings--helper">{#if lead}{lead}{#if row.text && row.kind !== 'file' && !sample}{' · '}{/if}{/if}{#if row.kind !== 'file' && !sample}{@render hl(row.text ?? '')}{/if}</span>
      {/if}
      {#if row.kind === 'file'}<span class="bc-desktop-settings--helper bc-desktop-settings--path">{@render hl(row.value)}</span>{/if}
    </span>
    <span class="bc-desktop-settings--control" class:bc-desktop-settings--control-system={row.kind === 'unitSystem'}>
      {#if row.kind === 'switch'}
        <span class="toggle">
          <input type="checkbox" checked={row.checked} disabled={row.dimmed} onchange={(e) => row.set(e.currentTarget.checked)} />
          <span class="toggle-icon"></span>
        </span>
      {:else if row.kind === 'unitSystem'}
        <!-- 360 px, three equal segments (bureau-reglages). -->
        <ButtonGroup outlined fill look="desktop" ariaLabel={row.label} value={p.unitSystem} options={UNIT_SYSTEMS.map((system) => ({ value: system, label: t(`settings.unitSystem.${system}`) }))} onchange={(system) => setUnitSystem(/** @type {any} */ (system))} />
      {:else if row.kind === 'segmented'}
        <!-- « Délai par défaut »: the outlined segmented button on the right of its row, as « Thème » (decided on 30 November 2026). -->
        <ButtonGroup outlined look="desktop" ariaLabel={row.label} value={row.current} options={row.options} onchange={(v) => !row.dimmed && row.set(v)} />
      {:else if row.kind === 'textSize'}
        <ButtonGroup ariaLabel={row.label} value={textSize.id} outlined look="desktop" options={TEXT_SIZES.map((s) => ({ value: s.id, label: t(`desktopSettings.textSize.${s.id}`) }))} onchange={(v) => setTextSize(textSizeOf(v))} />
      {:else if row.kind === 'bailout'}
        <button type="button" class="bc-desktop-settings--button" onclick={() => f7.views.current.router.navigate(row.href)}>{t('settings.defaultCylinder.bailoutEdit')}</button>
      {:else if row.kind === 'file'}
        <button type="button" class="bc-desktop-settings--button bc-desktop-settings--button-soft" onclick={showLogbookFolder}>{t('desktopSettings.file.show')}</button>
      {:else if row.kind === 'computer'}
        <!-- « Oublier » on the row (bureau-reglages-ordinateurs). -->
        <button
          type="button"
          class="bc-desktop-settings--button bc-desktop-settings--button-strong"
          aria-label="{t('desktopSettings.forget.button')} : {row.text}"
          onclick={() =>
            confirmAction({
              title: t('settings.computers.forgetOneTitle', { name: row.text }),
              text: t('settings.computers.forgetOneText'),
              action: t('settings.computers.forget'),
              onConfirm: () => forget(row.computer.slot),
            })}>{t('desktopSettings.forget.button')}</button
        >
      {:else if row.kind === 'reset'}
        <button type="button" class="bc-desktop-settings--button bc-desktop-settings--button-strong" onclick={confirmReset}>{t('desktopSettings.advanced.resetButton')}</button>
      {:else if small}
        <ButtonGroup outlined look="desktop" ariaLabel={row.label} value={row.current} options={small} onchange={(v) => row.set(v)} />
      {:else if menu}
        <span class="bc-desktop-settings--value">{row.value}</span>
      {:else if row.kind === 'number'}
        <!-- A number: a 120 px field, the value on its right (bureau-reglages-gaz, -decompression). -->
        <button type="button" class="bc-desktop-settings--number" aria-haspopup="dialog" aria-label="{row.label} : {row.value}" disabled={row.dimmed} onclick={(e) => open(row, e.currentTarget)}>{row.value}</button>
      {:else if row.kind === 'choice'}
        <button type="button" class="bc-desktop-settings--field" class:bc-desktop-settings--field-wide={WIDE_FIELD_ROWS.includes(row.id)} aria-haspopup={row.kind === 'choice' ? 'listbox' : 'dialog'} aria-label="{row.label} : {row.value}" disabled={row.dimmed} onclick={(e) => open(row, e.currentTarget)}>
          <span class="bc-desktop-settings--field-value">{row.value}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>
        </button>
      {:else if row.kind === 'altitude'}
        <!-- A 120 px field, the altitude typed in the length unit of Unités, the unit after it (bureau-reglages-outils). -->
        <span class="bc-desktop-settings--number bc-desktop-settings--altitude">
          <AltitudeInput
            value={defaultAltitude}
            feet={p.length === 'ft'}
            unit={depthUnit(p)}
            ariaLabel={`${row.label} (${depthUnit(p)})`}
            onchange={(v) => setAppSetting('defaultAltitudeMm', depthToMm(v, p.length === 'ft'))}
          />
        </span>
      {:else if row.kind === 'info' || (row.kind === 'link' && row.value)}
        <span class="bc-desktop-settings--value">{row.value}</span>
      {/if}
    </span>
    {#if whole}
      <!-- A row that opens a page or does one thing: the whole row is the button. -->
      <button
        type="button"
        class="bc-desktop-settings--row-button"
        aria-label={menu ? `${row.label} : ${row.value}` : row.label}
        aria-haspopup={menu ? 'listbox' : undefined}
        disabled={row.kind === 'link' && row.disabled}
        onclick={(e) => (row.id === 'logbookComputers' ? ((search = ''), (deskState.sub = 'computers')) : open(row, e.currentTarget))}
      ></button>
      {#if row.kind === 'link' && row.href}<svg class="bc-desktop-settings--chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"></path></svg>{/if}
    {/if}
  </svelte:element>
{/snippet}

{#snippet deskView()}
  <Page class="bc-desktop-settings" pageContent={false} onPageBeforeIn={() => (navigation.page = 'settings')} onPageBeforeOut={() => (navigation.page = '')}>
    <div class="bc-desktop-settings--frame" class:bc-desktop-settings--windowed={windowed}>
      {#if !windowed}
        <header class="bc-desktop-settings--bar">
          <h1 class="bc-desktop-settings--title">{t('settings.title')}</h1>
          <p class="bc-desktop-settings--summary">{t('desktopSettings.saved')}</p>
          <span class="bc-desktop-settings--spacer"></span>
          {@render deskSearchField()}
        </header>
      {/if}
      <div class="bc-desktop-settings--columns">
        <nav class="bc-desktop-settings--categories" data-bc-scroll aria-label={t('settings.title')}>
          {#if windowed}{@render deskSearchField()}{/if}
          <!-- Three groups, each a bold heading over a white card, a one-line summary under each name (bureau-reglages*,
               tasks 2026-11-30-461 and 462). -->
          <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
          <div class="bc-desktop-settings--menu" onkeydown={categoryKey}>
            {#each MENU as part (part.id)}
              <h2 class="bc-desktop-settings--menu-heading">{t(`settings.sections.${part.id}`)}</h2>
              <ul class="bc-desktop-settings--menu-card" role="list">
                {#each part.categories as cat (cat.id)}
                  {@const current = !searching && deskState.category === cat.id}
                  <li>
                    <button
                      type="button"
                      class="bc-desktop-settings--category"
                      class:bc-desktop-settings--selected={current}
                      data-category={cat.id}
                      aria-current={current ? 'page' : undefined}
                      onclick={() => chooseCategory(cat.id)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">{@html cat.icon}</svg>
                      <span class="bc-desktop-settings--category-texts">
                        <span class="bc-desktop-settings--category-name">{t(`desktopSettings.categories.${cat.id}`)}</span>
                        {#if summaryOf(cat.section)}<span class="bc-desktop-settings--category-summary">{summaryOf(cat.section)}</span>{/if}
                      </span>
                    </button>
                  </li>
                {/each}
              </ul>
            {/each}
          </div>
        </nav>
        <div class="bc-desktop-settings--split" aria-hidden="true"></div>
        <!-- The page (bureau-reglages*): the title, then a 720 px column of groups 20 px apart, each a title, its white card and
             its note 8 px apart. Each mock-up draws its rows one of two ways (`look`, desktop-settings.js). -->
        <main
          class="bc-desktop-settings--pane" data-bc-scroll
          class:bc-desktop-settings--look-tall={paneLook === 'tall'}
          class:bc-desktop-settings--look-compact={paneLook === 'compact'}
          aria-label={searching ? t('desktopSettings.results', { n: found.count, text: search.trim() }) : t(`desktopSettings.categories.${deskState.category}`)}
        >
          {#if searching}
            <div class="bc-desktop-settings--head">
              <h2 class="bc-desktop-settings--pane-title">{t('desktopSettings.results', { n: found.count, text: search.trim() })}</h2>
              <p class="bc-desktop-settings--pane-note">{found.count ? t('desktopSettings.resultsIn', { categories: listCategories(found.blocks) }) : t('settings.noResult', { text: search.trim() })}</p>
            </div>
            {#if found.count}
              <div class="bc-desktop-settings--content">
                <div class="bc-desktop-settings--card" role="list">
                  {#each found.blocks as block (block.id)}
                    {#each block.rows as row, i (row.id)}{#if i || block !== found.blocks[0]}<div class="bc-desktop-settings--line" role="separator"></div>{/if}{@render deskRow(row, t(`desktopSettings.categories.${block.category}`))}{/each}
                  {/each}
                </div>
              </div>
            {/if}
          {:else if deskState.sub === 'computers'}
            <!-- Ordinateurs du carnet, in the pane of its category (task 2026-11-30-461, bureau-reglages-ordinateurs-carnet); a
                 computer opens « Modifier l’ordinateur » over it. -->
            <div class="bc-desktop-settings--head">
              <button type="button" class="bc-desktop-settings--back" onclick={() => (deskState.sub = '')}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"></path></svg>{t(`desktopSettings.categories.${deskState.category}`)}
              </button>
              <h2 class="bc-desktop-settings--pane-title bc-desktop-settings--sub-title">{t('settings.logbookComputers.title')}</h2>
              <p class="bc-desktop-settings--pane-note bc-desktop-settings--sub-note">{t('settings.logbookComputers.intro')}</p>
            </div>
            <LogbookComputersList desk />
          {:else}
            <div class="bc-desktop-settings--head">
              <h2 class="bc-desktop-settings--pane-title">{t(`desktopSettings.categories.${deskState.category}`)}</h2>
              {#if tIfExists(`desktopSettings.notes.${deskState.category}`)}<p class="bc-desktop-settings--pane-note">{t(`desktopSettings.notes.${deskState.category}`)}</p>{/if}
            </div>
            <div class="bc-desktop-settings--content">
              {#each pageBlocks as block (block.id)}
                <!-- A warning comes before its group (bureau-reglages-decompression). -->
                {#if block.warning}
                  <div class="bc-desktop-settings--warning" role="note">{block.warning}</div>
                {/if}
                <section class="bc-desktop-settings--group">
                  {#if block.title}<h3 class="bc-desktop-settings--heading">{block.title}</h3>{/if}
                  <div class="bc-desktop-settings--card" role="list">
                    {#if block.custom === 'cylinderTypes'}
                      <DesktopCylinderTypes>
                        {#each block.rows as row (row.id)}{@render deskRow(row, '')}{/each}
                      </DesktopCylinderTypes>
                    {:else if block.custom === 'weightTypes'}
                      <DesktopWeightTypes />
                    {:else}
                      {#each block.rows as row, i (row.id)}{#if i}<div class="bc-desktop-settings--line" role="separator"></div>{/if}{@render deskRow(row, '')}{/each}
                    {/if}
                  </div>
                  {#if block.note}<p class="bc-desktop-settings--note">{block.note}</p>{/if}
                </section>
                <!-- A note under the group, as wide as the column (bureau-reglages-decompression, -avance). -->
                {#if block.aside}<p class="bc-desktop-settings--aside">{block.aside}</p>{/if}
              {/each}
            </div>
          {/if}
        </main>
      </div>
    </div>
  </Page>
{/snippet}

{#if desk}
  {@render deskView()}
{:else}
<Page data-bc-scroll class="bc-settings" onPageAfterIn={openFirstSubpage} onPageBeforeIn={() => (navigation.page = 'settings')} onPageBeforeOut={() => (navigation.page = '')}>
  <!-- A subpage on iPhone: the app's iOS bar, the « ‹ Réglages » capsule and the title on the left (ios-reglages-*, task 2026-12-02-479). -->
  <!-- ios-reglages-avance (task 2026-12-06-528): Avancé on iPhone keeps the flat bar it draws, « ‹ Réglages » as plain text, the title centred. -->
  <Navbar class={section ? `bc-settings-subbar${ios && section === 'advanced' && !layout.split ? ' bc-settings-flat-bar' : ''}` : ''} large={ios && !section && (!layout.split || ipad())} title={section ? t(`settings.sections.${section}`) : t('settings.title')}>
    {#snippet left()}
      {#if section && layout.split}
        <!-- Beside the overview on a tablet: nothing to go back to. -->
      {:else if !section && ((!layout.rail && !bottomNav()) || ipad())}
        <!-- iPad (task 2026-12-01-470, tablette-reglages): the button of the folded sidebar, which leads to the other sections. -->
        <MenuButton />
      {:else if section}
        <!-- ios-reglages-langue and ios-reglages-profil-deco (a long title) draw the chevron alone; every other subpage « ‹ Réglages ». -->
        <BackLink label={section === 'language' || section === 'decompression' ? '' : t('settings.title')} name={t('detail.back')} />
      {:else}
        <!-- Back to where the diver was before opening Réglages (lib/navigation.svelte.js, leaveSettings). -->
        <Link iconOnly onClick={() => void leaveSettings(f7router)}>
          <i class="icon icon-back"></i>
          <span class="bc-sr-only">{t('detail.back')}</span>
        </Link>
      {/if}
    {/snippet}
  </Navbar>

  {#if !section}
    <div class="bc-settings--search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"></circle><path d="M15 15l5 5"></path></svg>
      <input type="search" bind:value={search} placeholder={t('settings.search')} aria-label={t('settings.search')} />
      {#if search}<SearchClear onclear={() => (search = '')} />{/if}
    </div>
  {/if}

  <!-- The overview (task 2026-11-13-111, reglages-apercu-android): three cards, one row per subpage,
       with the current values in one line. -->
  {#if overview}
    {#each cards as card (card.id)}
      <h2 class="bc-settings--title">{t(`settings.sections.${card.id}`)}</h2>
      <div class="bc-settings--surface" role="list">
        {#each card.rows as row (row.id)}
          <div role="listitem">
            <a href={row.href} class="bc-press bc-settings--overview-row" class:bc-settings--overview-selected={layout.split && selected.id === row.id} data-reload-detail={layout.split ? 'true' : undefined}>
              <span class="bc-settings--overview-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={row.icon}></path></svg></span>
              <span class="bc-settings--texts">
                <span class="bc-settings--label">{t(`settings.sections.${row.id}`)}</span>
                {#if row.summary && !(ios && card.id === 'general')}<span class="bc-settings--overview-summary">{row.summary}</span>{/if}
              </span>
              {#if ios && card.id === 'general' && row.value}<span class="bc-settings--value">{row.value}</span>{/if}
              <svg class="bc-settings--chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"></path></svg>
            </a>
          </div>
        {/each}
      </div>
    {/each}
  {/if}

  <!-- Affichage first (task 2026-11-13-110), then Langue et formats and Unités. On a subpage
       of one group, the app bar names it: no second title. -->
  <!-- Affichage: the theme, then what the dive profile and the rebreather's pO₂ graph show (task 2026-11-14-121). -->
  {#if inPage('display')}
    {#if ios && section && !query && group('display')?.rows.length}
      <!-- iPhone: the theme under its own title, « Apparence » (ios-reglages-affichage). -->
      <h2 class="bc-settings--title">{t('settings.groups.appearance')}</h2>
      {@render groupView('display', false)}
    {:else}
      {@render groupView('display', !section)}
    {/if}
    {@render groupView('profileDisplay')}
    {@render groupView('po2Graph')}
  {/if}
  {#if inPage('language')}{@render groupView('language', !section)}{/if}

  <!-- Notifications (task 2026-11-19-308): the maintenance reminders, then « Après la plongée ». -->
  {#if inPage('notifications')}
    {#if pushState.view === 'refused' && !query}<NotifyRefusedBanner />{/if}
    {#if ios && !query}
      <!-- iPhone and iPad (ios-reglages-notifications, tablette-reglages-notifications): label-only switches, the
           explanations as group footers, the default lead time as a checked list. -->
      {@const maintenance = group('notifyMaintenance')?.rows ?? []}
      {@const lead = maintenance.find((r) => r.kind === 'segmented')}
      {#if maintenance.length}
        <h2 class="bc-settings--title">{group('notifyMaintenance').title}</h2>
        <div class="bc-settings--surface" role="list">
          {#each maintenance.filter((r) => r.kind === 'switch') as row (row.id)}<div role="listitem">{@render rowView({ ...row, text: undefined })}</div>{/each}
        </div>
        <p class="bc-settings--note">{t('settings.notifications.maintenanceNoteIos')}</p>
      {/if}
      {#if lead && lead.kind === 'segmented'}
        <h2 class="bc-settings--title">{lead.label}</h2>
        <div class="bc-settings--surface" role="radiogroup" aria-label={lead.label}>
          {#each lead.options as option (option.value)}
            <button type="button" role="radio" aria-checked={lead.current === option.value} class="bc-settings--row bc-settings--check-row" class:bc-settings--dimmed={lead.dimmed} disabled={lead.dimmed} onclick={() => lead.set(option.value)}>
              <span class="bc-settings--texts"><span class="bc-settings--label">{option.label}</span></span>
              {#if lead.current === option.value}<svg class="bc-settings--check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>{/if}
            </button>
          {/each}
        </div>
        <p class="bc-settings--note">{t('settings.notifications.leadNote')}</p>
      {/if}
      {#each [['notifyDocuments', [t('settings.notifications.documentsText'), t('settings.notifications.documentsNote')].join(' ')], ['notifyDive', t('settings.notifications.flightText')]] as [id, footer] (id)}
        {@const g = group(id)}
        {#if g?.rows.length}
          <h2 class="bc-settings--title">{g.title}</h2>
          <div class="bc-settings--surface" role="list">
            {#each g.rows as row (row.id)}<div role="listitem">{@render rowView({ ...row, text: undefined })}</div>{/each}
          </div>
          <p class="bc-settings--note">{footer}</p>
        {/if}
      {/each}
      <p class="bc-settings--note">{t(layout.split ? 'settings.notifications.noteIpad' : 'settings.notifications.noteIphone')}</p>
    {:else}
      <!-- Android (reglages-notifications-android): small group titles, two- and three-line rows, the notes under the cards. -->
      {@render groupView('notifyMaintenance', true, 'notify')}
      {#if !query && group('notifyMaintenance')?.rows.length}<p class="bc-settings--note bc-settings--notify-note">{t('settings.notifications.leadNote')}</p>{/if}
      {@render groupView('notifyDocuments', true, 'notify')}
      {#if !query && group('notifyDocuments')?.rows.length}<p class="bc-settings--note bc-settings--notify-note">{t('settings.notifications.documentsNote')}</p>{/if}
      {@render groupView('notifyDive', true, 'notify')}
      {#if !query}<p class="bc-settings--note bc-settings--notify-note bc-settings--notify-last">{t(desktopApp ? 'settings.notifications.noteDesktop' : desk ? 'settings.notifications.note' : 'settings.notifications.noteAndroid')}</p>{/if}
    {/if}
  {/if}

  <!-- Units: the system, the five units, then speeds, duration and coordinates. -->
  {#if inPage('units') && (unitsShown || group('units').rows.length || group('units2').rows.length)}
    {#if !section}<h2 class="bc-settings--title">{t('settings.groups.units')}</h2>{/if}
    {#if unitsShown}
      <div class="bc-settings--segmented">
        <ButtonGroup outlined ariaLabel={t('settings.unitSystem.label')} value={p.unitSystem} options={UNIT_SYSTEMS.map((system) => ({ value: system, label: t(`settings.unitSystem.${system}`) }))} onchange={(system) => setUnitSystem(/** @type {any} */ (system))} />
      </div>
    {/if}
    {#if group('units').rows.length}
      <div class="bc-settings--surface bc-settings--spaced" role="list">
        {#each group('units').rows as row (row.id)}<div role="listitem">{@render rowView(row)}</div>{/each}
      </div>
    {/if}
    {#if unitsShown}<p class="bc-settings--note">{t('settings.unitSystem.note')}</p>{/if}
    {#if group('units2').rows.length}
      <div class="bc-settings--surface bc-settings--spaced" role="list">
        {#each group('units2').rows as row (row.id)}<div role="listitem">{@render rowView(row)}</div>{/each}
      </div>
    {/if}
  {/if}

  {#if inPage('logbook')}{@render groupView('logbook', !section)}{/if}
  {#if inPage('equipment')}
    {#if ios && section && !query}
      <!-- iPhone: the type lists, the default cylinders, then the switch, each in its own group (ios-reglages-equipement). -->
      {#each [(/** @type {Row} */ r) => r.kind === 'link' && r.id !== 'defaultBailout', (/** @type {Row} */ r) => (r.kind !== 'link' && r.kind !== 'switch') || r.id === 'defaultBailout', (/** @type {Row} */ r) => r.kind === 'switch'] as keep, i (i)}
        {@const rows = (group('equipment')?.rows ?? []).filter(keep)}
        {#if rows.length}
          <div class="bc-settings--surface bc-settings--ios-group" role="list">
            {#each rows as row (row.id)}<div role="listitem">{@render rowView(row)}</div>{/each}
          </div>
        {/if}
      {/each}
    {:else}
      {@render groupView('equipment', !section)}
    {/if}
  {/if}
  <!-- Décompression: opens on the warning; the app bar names the page, so no heading there. -->
  {#if inPage('decompression') && decoWarningShown}
    {#if !section}<h2 class="bc-settings--title">{t('settings.groups.deco')}</h2>{/if}
    <div class="bc-settings--warning" role="note">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9.5 17h-19z M12 10v4.5 M12 17.5v.01"></path></svg>
      <span>{t('settings.deco.warning')}</span>
    </div>
    <div class="bc-settings--surface" role="list">
      {#each group('deco').rows as row (row.id)}<div role="listitem">{@render rowView(row)}</div>{/each}
    </div>
    <p class="bc-settings--note">{t('settings.deco.note')}</p>
  {/if}
  <!-- « Attente avant l’avion » ends the « Profil et décompression » page (task 2026-11-30-461, reglages-profil-deco-android). -->
  {#if inPage('decompression') && group('flight').rows.length}
    {@render groupView('flight')}
    <p class="bc-settings--note">{t('settings.flight.note')}</p>
  {/if}

  <!-- Used by the tools only (task 2026-11-12-47): after Décompression. -->
  {#if inPage('tools') && group('conditions').rows.length}
    <!-- The first group of the Outils page has no title: the app bar names it (reglages-outils-android). -->
    {@render groupView('conditions', !section)}
    <p class="bc-settings--note">{t('settings.conditions.note')}</p>
  {/if}


  {#if inPage('gases')}
    {@render groupView('partialPressures')}
    {@render groupView('rebreather')}
  {/if}

  {#if inPage('download')}{@render groupView('computers')}{/if}

  <!-- Téléchargement: the Bluetooth switch, then the remembered computers on their own card. -->
  {#if inPage('download') && (group('download').rows.length || computersShown)}
    <h2 class="bc-settings--title">{t('settings.groups.download')}</h2>
    {#if group('download').rows.length}
      <div class="bc-settings--surface" role="list">
        {#each group('download').rows as row (row.id)}<div role="listitem">{@render rowView(row)}</div>{/each}
        {#if hiddenBluetooth.addresses.length}
          <div role="listitem" class="bc-settings--row">
            <span class="bc-settings--texts">
              <span class="bc-settings--label">{t('settings.computers.hidden', { n: hiddenBluetooth.addresses.length })}</span>
              <span class="bc-settings--supporting">{t('settings.computers.hiddenText')}</span>
            </span>
            <button type="button" class="bc-outlined-button" onclick={showAllBluetooth}>{t('settings.computers.showHidden')}</button>
          </div>
        {/if}
      </div>
    {/if}
    {#if computersShown}
      <h3 class="bc-settings--overline">{t('settings.computers.overline', { n: computers.length })}</h3>
      <div class="bc-settings--surface" role="list">
        {#each computers as computer (computer.slot)}
          <div role="listitem" class="bc-settings--row">
            <span class="bc-settings--texts"><span class="bc-settings--label">{computerName(computer)}</span></span>
            <button type="button" class="bc-settings--more" aria-label={t('settings.computers.more', { name: computerName(computer) })} onclick={(e) => computerMenu(e, computer)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.5" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="12" cy="18.5" r="2"></circle></svg>
            </button>
          </div>
        {/each}
      </div>
    {/if}
  {/if}

  {#if inPage('advanced') && (advancedShown || privacyShown)}
    {#if !section}<h2 class="bc-settings--title">{t('settings.groups.advanced')}</h2>{/if}
  {/if}
  {#if inPage('advanced') && privacyShown}
    <!-- « Confidentialité » (task 2026-12-06-528): Android, a heading in the secondary colour and the helper in the row
         (reglages-avance-android); iPhone and iPad, the group's title above it and the helper as its footer (ios-reglages-avance). -->
    <h3 class="bc-settings--group-heading">{t('settings.advanced.privacy')}</h3>
    <div class="bc-settings--surface bc-settings--privacy" role="list">
      <div role="listitem">{@render rowView(ios ? { ...consentRow, text: '' } : consentRow)}</div>
    </div>
    {#if ios}<p class="bc-settings--note bc-settings--privacy-note">{consentRow.text}</p>{/if}
  {/if}
  {#if inPage('advanced') && advancedShown}
    {#if !ios && privacyShown}<h3 class="bc-settings--group-heading bc-settings--group-heading-next">{t('settings.advanced.deviceSettings')}</h3>{/if}
    {#if ios}
      <!-- ios-reglages-avance: a red row, what it does in the footer. -->
      <div class="bc-settings--surface" class:bc-settings--after-note={privacyShown}>
        <button type="button" class="bc-settings--row bc-settings--destructive" onclick={confirmReset}>{t('settings.advanced.reset')}</button>
      </div>
      <p class="bc-settings--note">{t('settings.advanced.iosNote')}</p>
    {:else}
      <div class="bc-settings--surface">
        <p class="bc-settings--action-text">{t('settings.advanced.resetText')}</p>
        <div class="bc-settings--action">
          <button type="button" class="bc-outlined-button" onclick={confirmReset}>{t('settings.advanced.reset')}</button>
        </div>
      </div>
      <p class="bc-settings--note">{t('settings.advanced.note')}</p>
    {/if}
  {/if}

  {#if !section && nothingShown}<p class="bc-settings--note bc-settings--empty">{t('settings.noResult', { text: search.trim() })}</p>{/if}
  <div class="bc-settings--bottom"></div>
</Page>
{/if}

{#if dialog?.kind === 'choice'}
  {@const row = dialog.row}
  <RowMenu
    anchor={dialog.anchor}
    label={row.label}
    options={dialog.options}
    value={row.current}
    onclose={() => (dialog = null)}
    onselect={(v) => row.set(v)}
  />
{:else if dialog?.kind === 'number'}
  {@const row = dialog.row}
  <WheelDialog
    title={row.title ?? row.label}
    text={row.dialogText}
    wheels={row.wheels()}
    dropdowns={row.dropdowns && !ios}
    oncancel={() => (dialog = null)}
    onconfirm={(indexes) => {
      const chosen = row; // read before the dialog closes: row comes from it
      dialog = null;
      chosen.set([...indexes]);
    }}
  />
{/if}

<style>
  @layer bc.components {
    /* Spec, section 4, "Settings: what each row does", layout: titles on the
       page background, groups as rounded surfaces, no dividers, 48 px rows. */
    :global(.bc-settings) {
      --bc-settings-margin: 16px;
    }

    /* iPhone (docs/mockups/ios-reglages-apercu): small-capitals group titles, grouped lists with 10 px
       corners and dividers, no icon discs, a grey search field. */
    :global(.ios .bc-settings .bc-settings--title) {
      padding: 22px 32px 6px;
      font-size: 13px;
      line-height: 18px;
      font-weight: 400;
      text-transform: uppercase;
      color: var(--bc-ios-secondary-label);
    }

    /* iPhone (ios-reglages-*): group footers and values in the secondary label grey, values in 17 pt, small
       tertiary chevrons, a hairline between the rows of a group (16 pt in). */
    :global(.ios .bc-settings .bc-settings--note),
    :global(.ios .bc-settings .bc-settings--supporting),
    :global(.ios .bc-settings .bc-settings--overview-summary) {
      color: var(--bc-ios-secondary-label);
    }

    :global(.ios .bc-settings .bc-settings--note) {
      margin: 6px 32px 0;
    }

    /* ios-reglages-avance: « CONFIDENTIALITÉ » as the other groups' titles, its footer, then « Réinitialiser… » 34 pt below. */
    :global(.ios .bc-settings .bc-settings--group-heading) {
      margin: 0;
      padding: 22px 32px 6px;
      font-size: 13px;
      line-height: 18px;
      font-weight: 400;
      text-transform: uppercase;
      color: var(--bc-ios-secondary-label);
    }

    :global(.ios .bc-settings .bc-settings--after-note) {
      margin-top: 34px;
    }

    /* iPad: the heading on the centred column's footers. */
    @media (min-width: 768px) {
      :global(.ios .bc-settings .page-content .bc-settings--group-heading) {
        padding-inline: max(32px, calc((100% - 600px) / 2 + 32px));
      }
    }

    :global(.ios .bc-settings .bc-settings--destructive) {
      justify-content: center;
      font-size: 17px;
      line-height: 22px;
      color: var(--bc-ios-destructive);
    }

    /* ios-reglages-avance: the flat bar (#F9F9F7 and its line), « ‹ Réglages » as plain blue text with no glass capsule,
       the title centred in 17 pt semibold. */
    :global(html.ios .navbar.bc-settings-flat-bar) {
      --f7-navbar-link-color: var(--bc-secondary);
    }

    :global(html.ios .navbar.bc-settings-flat-bar .navbar-bg) {
      background: var(--bc-ios-bar);
      border-bottom: 0.5px solid var(--bc-separator);
    }

    :global(html.ios .navbar.bc-settings-flat-bar .navbar-bg::before),
    :global(html.ios .navbar.bc-settings-flat-bar .navbar-bg::after) {
      display: none;
    }

    :global(html.ios .navbar.bc-settings-flat-bar .left) {
      background: none;
      box-shadow: none;
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
    }

    :global(html.ios .navbar.bc-settings-flat-bar .left .link) {
      padding-left: 0;
      color: var(--bc-secondary);
    }

    :global(html.ios .navbar.bc-settings-flat-bar .title) {
      font-size: 17px;
      font-weight: 600;
    }

    :global(.ios .bc-settings .bc-settings--value) {
      font-size: 17px;
      color: var(--bc-ios-secondary-label);
    }

    :global(.ios .bc-settings .bc-settings--chevron) {
      width: 12px;
      height: 12px;
      stroke: var(--bc-ios-chevron);
      stroke-width: 2.5;
    }

    :global(.ios .bc-settings .bc-settings--surface > [role='listitem'] + [role='listitem'] > .bc-settings--row),
    :global(.ios .bc-settings .bc-settings--surface > .bc-settings--row + .bc-settings--row) {
      position: relative;

      &::before {
        content: '';
        position: absolute;
        top: 0;
        right: 0;
        left: 16px;
        height: 0.5px;
        background: var(--bc-separator);
      }
    }

    /* iPhone subpage under its bar (ios-reglages-*): what opens the page starts 16 pt under the bar, the warning
       of Décompression 6 pt; a group title keeps its own margin. */
    :global(html.ios.bc-bottom-nav .bc-settings:has(> .navbar.bc-settings-subbar) > .page-content > :is(.bc-settings--surface, .bc-settings--segmented):first-child) {
      margin-top: 16px;
    }

    :global(html.ios.bc-bottom-nav .bc-settings:has(> .navbar.bc-settings-subbar) > .page-content > .bc-settings--warning:first-child) {
      margin-top: 6px;
    }

    /* The warning of Décompression is the page header on iPhone (ios-reglages-profil-deco). */
    :global(.ios .bc-settings .bc-settings--warning) {
      margin: 0 32px 12px;
      padding: 0;
      border: none;
      border-radius: 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-ios-secondary-label);

      svg {
        display: none;
      }
    }

    :global(.ios .bc-settings .bc-settings--surface) {
      border-radius: 10px;
    }

    :global(.ios .bc-settings .bc-settings--overview-row) {
      position: relative;
    }

    :global(.ios .bc-settings .bc-settings--surface [role='listitem'] + [role='listitem'] .bc-settings--overview-row::before) {
      content: '';
      position: absolute;
      top: 0;
      right: 0;
      left: 16px;
      height: 1px;
      background: var(--bc-separator);
    }

    :global(.ios .bc-settings .bc-settings--overview-icon) {
      display: none;
    }

    /* 44 pt for a name alone, the summary under it adds a line (ios-reglages-apercu). */
    :global(.ios .bc-settings .bc-settings--overview-row) {
      min-height: 44px;
      gap: 10px;
    }

    :global(.ios .bc-settings .bc-settings--search) {
      height: 36px;
      padding: 0 8px;
      gap: 6px;
      border-radius: 10px;

      svg {
        width: 16px;
        height: 16px;
        stroke: var(--bc-text-2);
      }

      input {
        font-size: 17px;
      }
    }

    .bc-settings--search {
      margin: 4px var(--bc-settings-margin);
      height: 56px;
      padding: 0 16px;
      border-radius: 28px;
      background: var(--bc-surface-2);
      display: flex;
      align-items: center;
      gap: 16px;

      svg {
        flex: none;
        width: 24px;
        height: 24px;
        fill: none;
        stroke: var(--bc-text);
        stroke-width: 2;
        stroke-linecap: round;
      }

      input {
        flex: 1;
        min-width: 0;
        border: none;
        background: none;
        font: inherit;
        font-size: 16px;
        color: var(--bc-text);
        outline: none;
      }
    }

    .bc-settings--title {
      margin: 0;
      padding: 22px 20px 8px;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
      color: var(--bc-text);
    }

    .bc-settings--surface {
      margin: 0 var(--bc-settings-margin);
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;

      &.bc-settings--spaced {
        margin-top: 10px;
      }
    }

    /* An editable dropdown in its group: 12 dp from the edges, as every field in a white surface. */

    /* reglages-*-android: 48 px rows, 6 px above and below the texts. */
    .bc-settings--row {
      box-sizing: border-box;
      width: 100%;
      min-height: 48px;
      padding: 6px 24px 6px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;

      &:disabled {
        cursor: default;
        opacity: 0.45;
      }

      &.bc-settings--dimmed .bc-settings--texts,
      &.bc-settings--dimmed .bc-settings--value {
        opacity: 0.55;
      }
    }

    div.bc-settings--row {
      cursor: default;
    }

    /* A row with a label and its segmented buttons under it (« Délai par défaut », reglages-notifications-android):
       the label in 14 px, secondary, 8 px above an outlined segmented button. */
    .bc-settings--segmented-row {
      box-sizing: border-box;
      padding: 4px 16px 16px;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 8px;

      .bc-settings--label {
        font-size: 14px;
        line-height: 20px;
        color: var(--bc-text-2);
      }

      /* As wide as the row on a tablet too (android-tablette-reglages-notifications-paysage). */
      :global(.bc-button-group) {
        width: 100%;
      }

      :global(.bc-button-group--button) {
        flex: 1;
      }

      &.bc-settings--dimmed {
        opacity: 0.55;
      }
    }

    .bc-settings--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-settings--label {
      font-size: 16px;
      line-height: normal;
    }

    .bc-settings--supporting {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-settings--value {
      flex: none;
      max-width: 45%;
      font-size: 14px;
      color: var(--bc-text-2);
      font-variant-numeric: tabular-nums;
      text-align: end;
    }

    /* Waiting updates: text in the secondary role, never the colour alone. */
    .badge {
      flex: none;
      padding: 2px 10px;
      border-radius: 12px;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      font-size: 12px;
      line-height: 18px;
      font-weight: 600;
    }

    /* The overview's rows (reglages-apercu-android): a 40 dp icon disc, the subpage's name,
       its values in one line, a chevron. */
    .bc-settings--overview-row {
      box-sizing: border-box;
      min-height: 72px;
      padding: 8px 20px 8px 16px;
      display: flex;
      align-items: center;
      gap: 16px;
      color: var(--bc-text);
      text-decoration: none;
    }

    /* Tablet (task 2026-11-30-458, android-tablette-reglages-*, tablette-reglages-notifications): the section beside the
       list sits on the page background, its groups on white cards, its title over the column, a line between the panes. */
    :global(.view-master-detail > .page-master-detail.bc-settings) {
      background: var(--bc-background);
      border-left: 1px solid var(--bc-separator);
    }

    :global(.view-master-detail > .page-master-detail.bc-settings .navbar-bg) {
      background: var(--bc-background);
    }

    :global(.views .view-master-detail > .page-master-detail-root.bc-settings .navbar .left + .title) {
      margin-left: max(20px, calc((100% - 600px) / 2 + 20px));
    }

    /* iPad (tablette-reglages-notifications): the section's name as a bold title over the column, not centred by
       Framework7 (it measured the hidden Back and pushed the title under the list). */
    :global(.ios .views .view-master-detail > .page-master-detail-root.bc-settings .navbar .title) {
      left: 0 !important;
      text-align: start;
      font-size: 28px;
      font-weight: 700;
    }

    /* Android: a divider between the rows of a card (reglages-apercu-android). */
    :global(.md) .bc-settings--surface > [role='listitem'] + [role='listitem'] > .bc-settings--overview-row {
      border-top: 1px solid var(--bc-row-divider);
    }

    /* Tablet: the subpage shown beside the overview. */
    .bc-settings--overview-selected {
      background: var(--bc-water-top);
      color: var(--bc-on-band-control);
    }

    .bc-settings--overview-icon {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 20px;
      background: var(--bc-surface-container-high);
      display: flex;
      align-items: center;
      justify-content: center;

      svg {
        width: 22px;
        height: 22px;
        fill: none;
        stroke: var(--bc-text);
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-settings--overview-row .bc-settings--label {
      line-height: 24px;
    }

    /* iPhone: groups without a title, 18 pt apart (ios-reglages-equipement). */
    .bc-settings--ios-group {
      margin-top: 18px;
    }

    .bc-settings--overview-summary {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bc-settings--chevron {
      flex: none;
      /* 20 dp, on every row that opens a page (system-design, « Trailing chevron »). */
      width: 20px;
      height: 20px;
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .toggle {
      flex: none;
    }

    .bc-settings--more {
      flex: none;
      width: 48px;
      height: 48px;
      margin-right: -12px;
      border: none;
      padding: 0;
      background: none;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;

      svg {
        width: 24px;
        height: 24px;
        fill: var(--bc-text);
      }
    }

    .bc-settings--segmented {
      margin: 4px var(--bc-settings-margin) 0;
    }

    /* Réglages › Notifications on Android (reglages-notifications-android): small titles, taller rows with 14 px
       supporting text, a divider before « Rappeler si en retard », the notes 32 px in. */
    .bc-settings--title.bc-settings--small-title {
      padding: 24px 32px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    :global(.bc-settings .page-content > .bc-settings--small-title:first-child),
    :global(.bc-notify-refused) + .bc-settings--small-title {
      padding-top: 8px;
    }

    .bc-settings--notify {
      .bc-settings--row {
        min-height: 72px;
        padding: 8px 16px;
        gap: 16px;
      }

      .bc-settings--supporting {
        font-size: 14px;
        line-height: 20px;
      }

      [role='listitem']:has(.bc-settings--segmented-row) + [role='listitem'] {
        border-top: 1px solid var(--bc-row-divider);
      }
    }

    .bc-settings--note.bc-settings--notify-note {
      margin-inline: 32px;

      &.bc-settings--notify-last {
        margin-top: 16px;
      }
    }

    /* iPhone and iPad: the default lead time as a checked list (ios-reglages-notifications). */
    .bc-settings--check {
      flex: none;
      width: 18px;
      height: 18px;
      fill: none;
      stroke: var(--bc-secondary);
      stroke-width: 2.4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* An overline on the page background, above a card (task 2026-11-12-51). */
    /* A group's heading inside a section page (reglages-avance-android: « Confidentialité », « Réglages de cet appareil »). */
    .bc-settings--group-heading {
      margin: 0 20px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-secondary);
    }

    .bc-settings--group-heading-next {
      margin-top: 24px;
    }

    /* The error reports' row: 12 px above and below, 16 px between the texts and the switch, a 14 px helper (reglages-avance-android). */
    :global(.md) .bc-settings--privacy {
      .bc-settings--row {
        padding: 12px 16px;
        gap: 16px;
      }

      .bc-settings--texts {
        gap: 2px;
      }

      .bc-settings--label {
        font-size: 16px;
        line-height: 24px;
      }

      .bc-settings--supporting {
        font-size: 14px;
        line-height: 20px;
      }
    }

    .bc-settings--overline {
      margin: 16px 32px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-settings--note {
      margin: 8px 20px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);

      &.bc-settings--empty {
        margin-top: 24px;
        text-align: center;
      }
    }

    .bc-settings--warning {
      margin: 0 var(--bc-settings-margin) 10px;
      padding: 12px 16px;
      border-radius: 12px;
      border: 1px solid var(--bc-alarm);
      display: flex;
      gap: 12px;
      align-items: flex-start;
      font-size: 14px;
      line-height: 20px;

      svg {
        flex: none;
        width: 20px;
        height: 20px;
        fill: none;
        stroke: var(--bc-alarm);
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-settings--action {
      padding: 12px 16px 14px;
      display: flex;
      justify-content: center;
    }

    .bc-settings--action-text {
      margin: 0;
      padding: 14px 16px 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
      text-align: center;
    }

    .bc-outlined-button:disabled {
      opacity: 0.45;
      cursor: default;
    }

    .bc-settings--bottom {
      height: 32px;
    }

    /* Tablets: a 600 px centred column, the cards 16 px inside it (spec, section 3; android-tablette-reglages-*). */
    @media (min-width: 768px) {
      :global(.bc-settings .page-content) {
        --bc-settings-margin: max(16px, calc((100% - 600px) / 2 + 16px));
      }

      .bc-settings--title,
      .bc-settings--note {
        padding-inline: max(20px, calc((100% - 600px) / 2 + 20px));
      }

      .bc-settings--title.bc-settings--small-title,
      .bc-settings--note.bc-settings--notify-note {
        margin-inline: 0;
        padding-inline: max(32px, calc((100% - 600px) / 2 + 32px));
      }

      .bc-settings--note {
        margin-inline: 0;
      }

      .bc-settings--group-heading {
        margin-inline: 0;
        padding-inline: max(20px, calc((100% - 600px) / 2 + 20px));
      }
    }

    /* iOS: the same groups with the system's sizes. */
    :global(.ios) .bc-settings--row {
      min-height: 44px;
      padding: 8px 16px;
    }

    :global(.ios) .bc-settings--label {
      font-size: 17px;
      line-height: 22px;
    }

    /* A subpage that starts with a card or the warning: 8 px under the top app bar (reglages-*-android). */
    :global(.md .bc-settings .page-content > :first-child:not(.bc-settings--title, .bc-settings--search)) {
      margin-top: 8px;
    }

    /* Unités: the unit system 12 px under the app bar (reglages-unites-android). */
    :global(.md .bc-settings .page-content > .bc-settings--segmented:first-child) {
      margin-top: 12px;
    }
    /* --- The desktop Réglages (task 2026-11-15-202, bureau-reglages*) ----------------------- */
    .bc-desktop-settings--frame {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: var(--bc-background);
    }
    .bc-desktop-settings--bar {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 12px 24px 8px;
    }
    .bc-desktop-settings--title {
      margin: 0;
      font-family: var(--bc-title-font);
      font-size: 22px;
      font-weight: 500;
      color: var(--bc-text);
    }
    .bc-desktop-settings--summary {
      margin: 0;
      font-size: 14px;
      color: var(--bc-text-2);
    }
    .bc-desktop-settings--spacer {
      flex: 1;
    }
    .bc-desktop-settings--search {
      display: flex;
      align-items: center;
      gap: 12px;
      width: min(300px, 100%);
      height: 44px;
      box-sizing: border-box;
      padding: 0 16px;
      border-radius: 22px;
      background: var(--bc-desktop-field);
      color: var(--bc-text);

      svg {
        flex: none;
        width: 22px;
        height: 22px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
      }
      input {
        flex: 1;
        min-width: 0;
        border: none;
        background: none;
        font: inherit;
        font-size: 15px;
        color: var(--bc-text);
        outline: none;
      }
    }
    .bc-desktop-settings--kbd {
      padding: 1px 6px;
      border: 1px solid var(--bc-separator);
      border-radius: 4px;
      font: inherit;
      font-size: 12px;
      color: var(--bc-text-2);
    }
    .bc-desktop-settings--columns {
      display: flex;
      flex: 1;
      min-height: 0;
    }
    /* The menu (bureau-reglages*, tasks 2026-11-30-461 and 462): 340 px wide, three bold headings, each over a white
       card of two-line rows (name 15 px, summary 13 px) split by a 1 px line; the chosen row pale blue across the card. */
    .bc-desktop-settings--categories {
      flex: none;
      width: 340px;
      box-sizing: border-box;
      padding: 0 0 8px;
      overflow-y: auto;

      ul {
        margin: 0 8px 0 12px;
        padding: 0;
        list-style: none;
      }
    }
    /* The line between the menu and the page: 9 px of room, a 1 px line in its middle (the mock-ups' resize handle). */
    .bc-desktop-settings--split {
      flex: none;
      width: 9px;
      display: flex;
      justify-content: center;

      &::before {
        content: '';
        width: 1px;
        background: var(--bc-desktop-split);
      }
    }
    .bc-desktop-settings--menu-heading {
      margin: 0;
      padding: 18px 16px 8px;
      font-family: var(--bc-title-font);
      font-size: 16px;
      line-height: 22px;
      font-weight: 700;
      color: var(--bc-text);
    }
    .bc-desktop-settings--menu-card {
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;

      li + li .bc-desktop-settings--category {
        border-top: 1px solid var(--bc-desktop-menu-divider);
      }
    }
    /* The Mac's settings window (bureau-reglages-macos): the grey sidebar, 268 px so that every name and summary holds on
       one line in French and English (240 in the mock-up, « Métrique : mètres, bar, kilogrammes · °C » needs 26 px more:
       Christian, 30 November 2026), its search field 30 px high. */
    .bc-desktop-settings--windowed .bc-desktop-settings--categories {
      width: 268px;
      padding: 52px 0 6px;
      background: var(--bc-desktop-field);

      ul {
        margin: 0 8px;
      }
      .bc-desktop-settings--search {
        width: auto;
        height: 30px;
        margin: 0 12px 6px;
        padding: 0 8px;
        gap: 6px;
        border-radius: 8px;
        background: var(--bc-desktop-mac-search);
        font-size: 13px;

        svg {
          width: 14px;
          height: 14px;
        }
        input {
          font-size: 13px;
        }
      }
      .bc-desktop-settings--menu-heading {
        padding: 10px 16px 4px;
        font-family: inherit;
        font-size: 13px;
        line-height: 18px;
      }
      .bc-desktop-settings--menu-card {
        border-radius: 12px;
      }
    }
    .bc-desktop-settings--category {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 56px;
      box-sizing: border-box;
      padding: 0 12px;
      border: 0;
      border-radius: 0;
      background: none;
      font: inherit;
      font-size: 15px;
      line-height: normal;
      text-align: left;
      color: var(--bc-text);
      cursor: pointer;

      svg {
        flex: none;
        width: 20px;
        height: 20px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 6%, transparent);
      }
      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: -2px;
      }
      &.bc-desktop-settings--selected,
      &.bc-desktop-settings--selected:hover {
        background: var(--bc-desktop-selected);
        color: var(--bc-desktop-selected-ink);
        font-weight: 600;
      }
    }
    .bc-desktop-settings--category-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .bc-desktop-settings--category-name,
    .bc-desktop-settings--category-summary {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bc-desktop-settings--category-summary {
      font-size: 13px;
      line-height: 17px;
      font-weight: 400;
      color: var(--bc-text-2);
    }
    .bc-desktop-settings--selected .bc-desktop-settings--category-summary {
      color: inherit;
    }
    /* macOS: the compact sidebar (bureau-reglages-macos), rows 40 high, 14 px names, 18 px icons, 11 px summaries. */
    .bc-desktop-settings--windowed .bc-desktop-settings--category {
      min-height: 40px;
      font-size: 14px;

      svg {
        width: 18px;
        height: 18px;
      }
    }
    .bc-desktop-settings--windowed .bc-desktop-settings--category-summary {
      font-size: 11px;
      line-height: 15px;
    }
    /* ... no line between the sidebar and the page; the page's title in a 52 px bar, 15 / 600, the page 24 px in. */
    .bc-desktop-settings--windowed {
      .bc-desktop-settings--split {
        display: none;
      }
      .bc-desktop-settings--pane {
        padding: 0 24px 24px;
      }
      .bc-desktop-settings--head:not(:has(.bc-desktop-settings--back)) {
        height: 52px;
        display: flex;
        align-items: center;
        flex: none;
        margin-bottom: -20px;

        .bc-desktop-settings--pane-title {
          font-family: inherit;
          font-size: 15px;
          font-weight: 600;
        }
        .bc-desktop-settings--pane-note {
          display: none;
        }
      }
    }
    /* The page (bureau-reglages*): 8 px above, 24 px around, its parts 20 px apart. */
    .bc-desktop-settings--pane {
      flex: 1;
      min-width: 0;
      overflow-y: auto;
      box-sizing: border-box;
      padding: 8px 24px 24px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .bc-desktop-settings--content {
      max-width: 720px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .bc-desktop-settings--pane-title {
      margin: 0;
      font-family: var(--bc-title-font);
      font-size: 22px;
      line-height: normal;
      font-weight: 500;
      color: var(--bc-text);
    }
    .bc-desktop-settings--pane-note {
      margin: 2px 0 0;
      font-size: 14px;
      line-height: normal;
      color: var(--bc-text-2);
    }
    /* « ‹ Ordinateurs et téléchargement » over a page inside a category (bureau-reglages-ordinateurs-carnet). */
    .bc-desktop-settings--back {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin: 0 0 0 -4px;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-size: 14px;
      line-height: normal;
      color: var(--bc-desktop-selected-ink);
      cursor: pointer;

      svg {
        flex: none;
        width: 18px;
        height: 18px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }
    .bc-desktop-settings--sub-title {
      margin-top: 6px;
    }
    .bc-desktop-settings--sub-note {
      margin-top: 4px;
    }
    .bc-desktop-settings--group {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    /* 15 / 600 group titles, 4 px in. */
    .bc-desktop-settings--heading {
      margin: 0 4px;
      font-family: var(--bc-title-font);
      font-size: 15px;
      line-height: normal;
      font-weight: 600;
      color: var(--bc-text-2);
    }
    .bc-desktop-settings--card {
      margin: 0;
      border-radius: 16px;
      background: var(--bc-surface);
      overflow: hidden;
    }
    /* The line between two rows, 1 px high. */
    .bc-desktop-settings--line {
      height: 1px;
      margin: 0 16px;
      background: var(--bc-row-divider);
    }
    .bc-desktop-settings--row {
      position: relative;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 16px;
      min-height: 72px;
      padding: 8px 16px;
      color: var(--bc-text);
    }
    /* « tall » (bureau-reglages, -affichage, -carnet, -equipement): 4 px inside the card, rows 56 px inside 8 px, the
       line 16 px in from both sides, one-line texts at their font's own height. */
    .bc-desktop-settings--look-tall {
      .bc-desktop-settings--card {
        padding: 4px 0;
      }
      .bc-desktop-settings--label,
      .bc-desktop-settings--helper {
        line-height: normal;
      }
    }
    /* « compact » (bureau-reglages-langue, -decompression, -gaz, -outils, -ordinateurs, -avance): rows 56 px with their
       padding, 14 px between texts and control, the line from 16 px in to the right edge. */
    .bc-desktop-settings--look-compact {
      .bc-desktop-settings--row {
        min-height: 56px;
        gap: 14px;
      }
      .bc-desktop-settings--line {
        margin: 0 0 0 16px;
      }
    }
    label.bc-desktop-settings--row {
      cursor: pointer;
    }
    .bc-desktop-settings--dimmed .bc-desktop-settings--texts,
    .bc-desktop-settings--dimmed .bc-desktop-settings--control {
      opacity: 0.55;
    }
    .bc-desktop-settings--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .bc-desktop-settings--label {
      font-size: 15px;
      line-height: 20px;
    }
    .bc-desktop-settings--helper {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }
    .bc-desktop-settings--path {
      overflow-wrap: anywhere;
      user-select: text;
    }
    .bc-desktop-settings--control {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      max-width: 55%;

      &:has(:global(.bc-button-group)) {
        max-width: none;
      }
      & :global(.bc-button-group--button) {
        white-space: nowrap;
      }
    }
    .bc-desktop-settings--value {
      font-size: 14px;
      color: var(--bc-text-2);
      font-variant-numeric: tabular-nums;
    }
    .bc-desktop-settings--hit {
      border-radius: 3px;
      background: var(--bc-desktop-banner);
      color: var(--bc-desktop-banner-ink);
    }
    .bc-desktop-settings--field {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 200px;
      max-width: 100%;
      height: 40px;
      box-sizing: border-box;
      padding: 0 10px 0 12px;
      border: 0;
      border-radius: 8px;
      background: var(--bc-desktop-field);
      font: inherit;
      font-size: 15px;
      color: var(--bc-text);
      cursor: pointer;

      svg {
        flex: none;
        width: 18px;
        height: 18px;
        fill: none;
        stroke: var(--bc-text-2);
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      &:disabled {
        cursor: default;
      }
      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: 2px;
      }
    }
    .bc-desktop-settings--control-system {
      width: 360px;

      :global(.bc-button-group) {
        width: 100%;
      }
      :global(.bc-button-group--outlined.bc-button-group--desktop .bc-button-group--button) {
        flex: 1 1 0;
        min-width: 0;
      }
    }
    .bc-desktop-settings--field-value {
      line-height: normal;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* A number: 120 × 40, the value on the right (bureau-reglages-gaz, -outils). */
    .bc-desktop-settings--number {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      width: 120px;
      height: 40px;
      box-sizing: border-box;
      padding: 0 12px;
      border: 0;
      border-radius: 8px;
      background: var(--bc-desktop-field);
      font: inherit;
      font-size: 15px;
      color: var(--bc-text);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      cursor: pointer;

      &:disabled {
        cursor: default;
      }
      &:focus-visible,
      &:focus-within {
        outline: 2px solid var(--bc-text);
        outline-offset: 2px;
      }
    }
    .bc-desktop-settings--altitude {
      cursor: text;
    }
    /* The buttons of a row (bureau-reglages-equipement « Modifier », -ordinateurs « Oublier », -avance « Réinitialiser… »):
       42 high with their outline, 20 px sides; « Afficher dans le dossier » (-carnet) 40 with a paler outline. */
    .bc-desktop-settings--button {
      height: 42px;
      padding: 0 20px;
      border: 1px solid var(--bc-segmented-outline);
      border-radius: 20px;
      background: none;
      font: inherit;
      font-size: 15px;
      font-weight: 400;
      color: var(--bc-text);
      white-space: nowrap;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: 2px;
      }
    }
    .bc-desktop-settings--button-soft {
      height: 40px;
      border-color: var(--bc-language-divider);
    }
    .bc-desktop-settings--button-strong {
      font-size: 14px;
      font-weight: 600;
    }
    .bc-desktop-settings--field-wide {
      width: 220px;
    }
    .bc-desktop-settings--row-button {
      position: absolute;
      inset: 0;
      border: 0;
      background: none;
      cursor: pointer;

      &:hover {
        background: color-mix(in srgb, var(--bc-text) 5%, transparent);
      }
      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: -2px;
      }
      &:disabled {
        cursor: default;
        opacity: 0.45;
      }
    }
    .bc-desktop-settings--chevron {
      flex: none;
      width: 22px;
      height: 22px;
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    /* bureau-reglages-decompression: a pale yellow card above the first group, 16 px corners, no icon. */
    .bc-desktop-settings--warning {
      margin: 0;
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--bc-desktop-warning);
      color: var(--bc-text);
      font-size: 14px;
      line-height: 20px;
    }
    .bc-desktop-settings--note {
      margin: 0 4px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }
    .bc-desktop-settings--look-tall .bc-desktop-settings--note {
      line-height: normal;
    }
    /* A note under a group, the column's width (bureau-reglages-decompression, -avance). */
    .bc-desktop-settings--aside {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* Mouse: the Material 3 hover layer, 8 % of the content colour, on the fields and the selected category. */
    @media (hover: hover) and (pointer: fine) {
      label.bc-desktop-settings--row:not(:has(:disabled)):hover {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
      .bc-desktop-settings--field {
        transition: box-shadow 120ms linear;
      }
      .bc-desktop-settings--field:not(:disabled):hover,
      .bc-desktop-settings--category.bc-desktop-settings--selected:hover {
        box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
      }
    }
  }
</style>
