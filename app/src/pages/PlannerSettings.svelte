<script>
  // @ts-check
  // Planner settings, a screen of their own (spec, section 4; docs/mockups/
  // reglages-planificateur-android.dc.html; tasks 2026-11-08-01, 03, 04):
  // opened from the planner's "tune" button, at /settings/planner. Four groups
  // as in Settings: value rows open the number (wheel) dialog or a choice menu on the row,
  // switches change in place. The values are the core's planner preferences,
  // kept on this device, with Subsurface's defaults; one ascent rate is
  // written to Subsurface's four depth bands.
  import { Page, Navbar, Link, theme } from 'framework7-svelte';
  import RowMenu from '../components/RowMenu.svelte';
  import WheelDialog from '../components/WheelDialog.svelte';
  import SacField from '../components/SacField.svelte';
  import { logbook } from '../lib/logbook.svelte.js';
  import { settings } from '../lib/settings.svelte.js';
  import { DEFAULT_STRESS_FACTOR, DEFAULT_DIVERS, MIN_DIVERS, MAX_DIVERS } from '../lib/reserve-factor.js';
  import { planner, loadSetup, adoptUnitDefaults, plannerDefaults, setting, setSetting, setReserveFactor, ascentRate, setAscentRate } from '../lib/planner.svelte.js';
  import { formatNumber, formatPartialPressure, depthUnit } from '../lib/format.js';
  import { t } from '../lib/i18n.js';
  import { depthToMm, mbarToPressure, mmToDepth, pressureToMbar } from '../lib/planner-rules.js';

  loadSetup()
    .then(() => adoptUnitDefaults(logbook.prefs))
    .catch((e) => console.error('Planner settings', e));

  const prefs = $derived(logbook.prefs);
  const feet = $derived(prefs.length === 'ft');
  const psi = $derived(prefs.pressure === 'psi');
  const cuft = $derived(prefs.volume === 'cuft');

  /** @param {number} min @param {number} max @param {number} step */
  function range(min, max, step) {
    /** @type {number[]} */
    const out = [];
    for (let v = min; v <= max + step / 1000; v += step) out.push(Math.round(v * 1000) / 1000);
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
   * A number row: the stored value, its wheel in the user's unit, the
   * stored default.
   * @typedef {{ kind: 'number', id: string, label: string, text?: string, stored: number, def: number,
   *   wheel: number[], toUnit: (stored: number) => number, toStored: (v: number) => number,
   *   show: (v: number) => string, set: (stored: number) => unknown }} NumberRow
   * @typedef {{ kind: 'choice', id: string, label: string, value: string, current: string,
   *   options: { value: string, label: string }[], set: (v: string) => unknown }} ChoiceRow
   * @typedef {{ kind: 'switch', id: string, label: string, text?: string, checked: boolean, set: (v: boolean) => unknown }} SwitchRow
   * @typedef {{ kind: 'sac', id: 'bottomSacMlMin'|'decoSacMlMin', label: string, text?: string, stored: number }} SacRow
   * @typedef {NumberRow|ChoiceRow|SwitchRow|SacRow} Row
   */

  const perMinute = $derived(`${depthUnit(prefs)}/${t('units.minutes')}`);
  const sacUnit = $derived(t(cuft ? 'units.cubicFeetPerMinute' : 'units.litersPerMinute'));

  /** A rate in m/min or ft/min. @returns {NumberRow} */
  const rateRow = (/** @type {string} */ id, /** @type {string} */ label, /** @type {number} */ stored, /** @type {number} */ def, /** @type {(v: number) => unknown} */ set) => ({
    kind: 'number',
    id,
    label,
    stored,
    def,
    wheel: feet ? range(3, 200, 1) : range(1, 60, 1),
    toUnit: (mm) => mmToDepth(mm, feet),
    toStored: (v) => depthToMm(v, feet),
    show: (v) => `${formatNumber(v, 0)} ${perMinute}`,
    set,
  });

  /** A SAC, an editable dropdown (task 71), in ml/min. @returns {SacRow} */
  const sacRow = (/** @type {'bottomSacMlMin'|'decoSacMlMin'} */ key, /** @type {string} */ label, /** @type {string} */ text = '') => ({
    kind: 'sac',
    id: key,
    label,
    text,
    stored: Number(setting(key)),
  });

  /** A ppO₂: the number is the same in bar and in ATA. @returns {NumberRow} */
  const po2Row = (/** @type {'bottomPo2Mbar'|'decoPo2Mbar'} */ key, /** @type {string} */ label, /** @type {number} */ def) => ({
    kind: 'number',
    id: key,
    label,
    stored: Number(setting(key)),
    def,
    wheel: range(1, 2, 0.1),
    toUnit: (mbar) => mbar / 1000,
    toStored: (v) => Math.round(v * 1000),
    show: (v) => formatPartialPressure(v, 1),
    set: (mbar) => setSetting(key, mbar),
  });

  /** @type {{ id: string, title: string, rows: Row[] }[]} */
  const groups = $derived.by(() => {
    planner.setup; // read again after each change
    const defaults = plannerDefaults(prefs);
    const lastStopUnit = depthUnit(prefs);
    return [
      {
        id: 'rates',
        title: t('plannerSettings.groups.rates'),
        rows: [
          rateRow('ascent', t('plannerSettings.ascent'), ascentRate(), defaults.ascentMmMin, (mm) => setAscentRate(mm)),
          rateRow('descent', t('plannerSettings.descent'), Number(setting('descentMmMin')), defaults.descentMmMin, (mm) => setSetting('descentMmMin', mm)),
        ],
      },
      {
        id: 'stops',
        title: t('plannerSettings.groups.stops'),
        rows: [
          {
            kind: 'choice',
            id: 'lastStop',
            label: t('plannerSettings.lastStop'),
            value: `${feet ? (setting('lastStop6m') ? 20 : 10) : setting('lastStop6m') ? 6 : 3} ${lastStopUnit}`,
            current: setting('lastStop6m') ? '6' : '3',
            options: [
              { value: '3', label: `${feet ? 10 : 3} ${lastStopUnit}` },
              { value: '6', label: `${feet ? 20 : 6} ${lastStopUnit}` },
            ],
            set: (v) => setSetting('lastStop6m', v === '6'),
          },
          { kind: 'switch', id: 'dropStone', label: t('plannerSettings.dropStone'), text: t('plannerSettings.dropStoneText'),
            checked: !!setting('dropStone'), set: (v) => setSetting('dropStone', v) },
          { kind: 'switch', id: 'o2Breaks', label: t('plannerSettings.o2Breaks'), text: t('plannerSettings.o2BreaksText'),
            checked: !!setting('o2Breaks'), set: (v) => setSetting('o2Breaks', v) },
          { kind: 'switch', id: 'switchAtStop', label: t('plannerSettings.switchAtStop'),
            checked: !!setting('switchAtRequiredStop'), set: (v) => setSetting('switchAtRequiredStop', v) },
          {
            kind: 'number',
            id: 'minSwitch',
            label: t('plannerSettings.minSwitch'),
            stored: Number(setting('minSwitchSeconds')),
            def: 60,
            wheel: range(0, 9, 1),
            toUnit: (s) => s / 60,
            toStored: (v) => Math.round(v * 60),
            show: (v) => `${formatNumber(v, 0)}\u00A0${t('units.minutes')}`,
            set: (s) => setSetting('minSwitchSeconds', s),
          },
        ],
      },
      {
        id: 'gas',
        title: t('plannerSettings.groups.gas'),
        rows: [
          sacRow('bottomSacMlMin', t('plannerSettings.bottomSac'), t('plannerSettings.bottomSacText')),
          sacRow('decoSacMlMin', t('plannerSettings.decoSac')),
          po2Row('bottomPo2Mbar', t('plannerSettings.bottomPo2'), 1400),
          po2Row('decoPo2Mbar', t('plannerSettings.decoPo2'), 1600),
        ],
      },
      {
        id: 'reserve',
        title: t('plannerSettings.groups.reserve'),
        rows: [
          {
            kind: 'number',
            id: 'reserve',
            label: t('plannerSettings.reserve'),
            stored: Number(setting('reserveMbar')),
            def: defaults.reserveMbar,
            wheel: psi ? range(0, 1500, 10) : range(0, 100, 5),
            toUnit: (mbar) => mbarToPressure(mbar, psi),
            toStored: (v) => pressureToMbar(v, psi),
            show: (v) => `${formatNumber(v, 0)} ${t(psi ? 'units.psi' : 'units.bar')}`,
            set: (mbar) => setSetting('reserveMbar', mbar),
          },
          {
            kind: 'number',
            id: 'problem',
            label: t('plannerSettings.problemSolving'),
            stored: Number(setting('problemSolvingMinutes')),
            def: 4,
            wheel: range(0, 10, 1),
            toUnit: (m) => m,
            toStored: (v) => Math.round(v),
            show: (v) => `${formatNumber(v, 0)}\u00A0${t('units.minutes')}`,
            set: (m) => setSetting('problemSolvingMinutes', m),
          },
          {
            kind: 'number',
            id: 'sacFactor',
            label: t('plannerSettings.sacFactor'),
            stored: settings.stressFactor,
            def: DEFAULT_STRESS_FACTOR,
            wheel: range(1, 5, 0.1),
            toUnit: (x) => x / 100,
            toStored: (v) => Math.round(v * 100),
            show: (v) => formatNumber(v, 1),
            set: (x) => setReserveFactor({ stressFactor: x }),
          },
          {
            kind: 'number',
            id: 'reserveDivers',
            label: t('plannerSettings.reserveDivers'),
            text: t('plannerSettings.reserveDiversText'),
            stored: settings.reserveDivers,
            def: DEFAULT_DIVERS,
            wheel: range(MIN_DIVERS, MAX_DIVERS, 1),
            toUnit: (x) => x,
            toStored: (v) => Math.round(v),
            show: (v) => formatNumber(v, 0),
            set: (x) => setReserveFactor({ reserveDivers: x }),
          },
        ],
      },
    ];
  });

  /** The value shown on a number row: the stored value in the user's unit. @param {NumberRow} row */
  const shown = (row) => row.show(row.wheel[nearest(row.wheel, row.toUnit(row.stored))]);

  /** @type {null|{ kind: 'number', row: NumberRow }|{ kind: 'choice', row: ChoiceRow, anchor: HTMLElement }} */
  let dialog = $state(null);

  /** @param {unknown} e */
  function failed(e) {
    console.error('Planner setting', e);
  }
</script>

{#snippet rowView(/** @type {Row} */ row)}
  {#if row.kind === 'switch'}
    <label class="bc-planner-settings--row">
      <span class="bc-planner-settings--texts">
        <span class="bc-planner-settings--label">{row.label}</span>
        {#if row.text}<span class="bc-planner-settings--supporting">{row.text}</span>{/if}
      </span>
      <span class="toggle">
        <input type="checkbox" checked={row.checked} onchange={(e) => Promise.resolve(row.set(e.currentTarget.checked)).catch(failed)} />
        <span class="toggle-icon"></span>
      </span>
    </label>
  {:else if row.kind === 'sac'}
    <div class="bc-planner-settings--sac">
      <SacField
        label={row.label}
        value={row.stored}
        {cuft}
        unit={sacUnit}
        ariaLabel={`${row.label}`}
        helper={t('plan.sacHelper')}
        openLabel={t('plan.sacOpen')}
        onchange={(ml) => Promise.resolve(setSetting(row.id, ml)).catch(failed)}
      />
      {#if row.text}<p class="bc-planner-settings--supporting bc-planner-settings--sac-text">{row.text}</p>{/if}
    </div>
  {:else}
    <button type="button" class="bc-planner-settings--row" aria-haspopup={row.kind === 'number' ? 'dialog' : 'listbox'} onclick={(e) => (dialog = row.kind === 'number' ? { kind: 'number', row } : { kind: 'choice', row, anchor: e.currentTarget })}>
      <span class="bc-planner-settings--texts">
        <span class="bc-planner-settings--label">{row.label}</span>
        {#if row.kind === 'number' && row.text}<span class="bc-planner-settings--supporting">{row.text}</span>{/if}
      </span>
      <span class="bc-planner-settings--value bc-value">{row.kind === 'number' ? shown(row) : row.value}</span>
    </button>
  {/if}
{/snippet}

<Page class="bc-planner-settings {theme.ios ? 'bc-planner-settings--ios-list' : ''}">
  <Navbar title={t('plannerSettings.title')}>
    {#snippet left()}
      <Link back iconOnly>
        <i class="icon icon-back"></i>
        <span class="bc-sr-only">{t('detail.back')}</span>
      </Link>
    {/snippet}
  </Navbar>

  {#if planner.setup}
    {#each groups as g (g.id)}
      <h2 class="bc-planner-settings--title">{g.title}</h2>
      <div class="bc-planner-settings--surface" role="list">
        {#each g.rows as row (row.id)}<div role="listitem">{@render rowView(row)}</div>{/each}
      </div>
    {/each}
  {/if}
  <div class="bc-planner-settings--end" aria-hidden="true"></div>
</Page>

{#if dialog?.kind === 'choice'}
  {@const row = dialog.row}
  <RowMenu
    anchor={dialog.anchor}
    label={row.label}
    options={row.options}
    value={row.current}
    onclose={() => (dialog = null)}
    onselect={(v) => Promise.resolve(row.set(v)).catch(failed)}
  />
{:else if dialog?.kind === 'number'}
  {@const row = dialog.row}
  <WheelDialog
    title={row.label}
    wheels={[
      {
        label: row.label,
        values: row.wheel.map(row.show),
        index: nearest(row.wheel, row.toUnit(row.stored)),
        defaultIndex: nearest(row.wheel, row.toUnit(row.def)),
      },
    ]}
    oncancel={() => (dialog = null)}
    onconfirm={(indexes) => {
      const chosen = row;
      dialog = null;
      Promise.resolve(chosen.set(chosen.toStored(chosen.wheel[indexes[0]]))).catch(failed);
    }}
  />
{/if}

<style>
  @layer bc.components {
    /* As Settings (spec, section 4, layout): titles on the page background,
       groups as rounded white surfaces, no dividers, 48 dp rows. The first
       group title follows the top bar directly. */
    .bc-planner-settings--title {
      margin: 0;
      padding: 22px 20px 8px;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
      color: var(--bc-text);
    }

    .bc-planner-settings--surface {
      margin: 0 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;

      :global(.bc-planner-settings--ios-list) & {
        border-radius: 10px;
      }
    }

    /* A SAC field in its group: 12 dp from the edges, as every field in a white surface. */
    .bc-planner-settings--sac {
      --bc-field-margin: 12px;
      padding-bottom: 8px;
    }

    .bc-planner-settings--sac-text {
      margin: 4px 16px 0;
    }

    .bc-planner-settings--row {
      box-sizing: border-box;
      width: 100%;
      min-height: 48px;
      padding: 10px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
    }

    /* Android (reglages-planificateur-android): 56 dp rows (72 with a supporting line), 24 dp at the end, a divider
       between the rows of a group. */
    :global(.md) .bc-planner-settings--row {
      min-height: 56px;
      padding: 8px 24px 8px 16px;
    }

    :global(.md) .bc-planner-settings--row:has(.bc-planner-settings--supporting) {
      min-height: 72px;
    }

    :global(.md) .bc-planner-settings--surface > [role='listitem'] + [role='listitem'] {
      border-top: 1px solid var(--bc-row-divider);
    }

    .bc-planner-settings--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-planner-settings--label {
      font-size: 16px;
      line-height: 24px;
    }

    .bc-planner-settings--supporting {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-planner-settings--value {
      flex: none;
      font-size: 14px;
      color: var(--bc-text-2);
      text-align: end;
    }

    /* Framework7's switch, as in Settings. */
    .toggle {
      flex: none;
    }

    .bc-planner-settings--end {
      height: 32px;
    }
  }
</style>
