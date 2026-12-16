<script>
  // @ts-check
  // Material 3 modal date picker (Android; docs/system-design.md, section 8,
  // "Date and time fields"): a header with the selected date and a pencil that
  // switches to a typed date, then a calendar with a month button and a year
  // button (each opens a grid of months or of years, 26 November 2026), the
  // previous and next month arrows, 40 dp day cells and Cancel / OK. Months are
  // 0-based. Confirms with { year, month, day }.
  // iPhone and iPad (decided on 26 November 2026): the system's own date picker instead, through a hidden
  // <input type="date"> opened at once with showPicker(); should iOS refuse to open it, this calendar shows.
  import { tick, onMount } from 'svelte';
  import { ios } from '../lib/layout.svelte.js';
  import Md3Dialog from './Md3Dialog.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { currentLocale, formatDateChoice } from '../lib/format.js';
  const locale = $derived(currentLocale());
  import { settings } from '../lib/settings.svelte.js';
  import { addDays, addMonths, daysInMonth, formatDateInput, monthGrid, parseDateInput, weekStart, weekday, weekdayOrder } from '../lib/date-time-picker.js';

  /**
   * @type {{
   *   year: number, month: number, day: number,
   *   minYear?: number, maxYear?: number,
   *   onconfirm: (date: { year: number, month: number, day: number }) => void,
   *   oncancel: () => void,
   * }}
   */
  let { year, month, day, minYear = 1950, maxYear = new Date().getFullYear() + 1, onconfirm, oncancel } = $props();

  /** iOS: the system's picker is open (false once it could not be opened: this calendar then shows). */
  let native = $state(ios);
  /** @type {HTMLInputElement|undefined} */
  let nativeInput = $state();
  let nativeDone = false;
  onMount(() => {
    if (!native || !nativeInput) return;
    try {
      nativeInput.showPicker();
    } catch (e) {
      console.info('The system date picker did not open: the calendar shows', e);
      native = false;
    }
  });
  /** @param {Event} e */
  function nativeChange(e) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(/** @type {HTMLInputElement} */ (e.currentTarget).value);
    if (!m || nativeDone) return;
    nativeDone = true;
    onconfirm({ year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) });
  }
  function nativeClosed() {
    // The picker closed without a date (« Annuler », a tap outside).
    if (nativeDone) return;
    nativeDone = true;
    oncancel();
  }
  /** @param {number} n */
  const two = (n) => String(n).padStart(2, '0');

  // svelte-ignore state_referenced_locally
  let selected = $state({ year: Math.min(Math.max(year, minYear), maxYear), month, day: Math.min(day, daysInMonth(Math.min(Math.max(year, minYear), maxYear), month)) });
  // svelte-ignore state_referenced_locally
  let view = $state({ year: selected.year, month: selected.month });
  // svelte-ignore state_referenced_locally
  let focused = $state({ ...selected });
  let mode = $state(/** @type {'calendar'|'input'} */ ('calendar'));
  /** The grid over the days: none, the twelve months, or the years. @type {'none'|'months'|'years'} */
  let grid = $state('none');
  // svelte-ignore state_referenced_locally
  let text = $state(formatDateInput(selected, locale, settings.dateFormat));
  let touched = $state(false);

  const first = $derived(weekStart(locale));
  const rows = $derived(monthGrid(view.year, view.month, first));
  const weekdayShort = $derived(new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }));
  const fullFormat = $derived(new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' }));
  const monthFormat = $derived(new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }));
  const narrow = $derived(new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }));
  const long = $derived(new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }));
  // 2023-01-01 is a Sunday.
  const weekdays = $derived(weekdayOrder(first).map((w) => ({ initial: narrow.format(new Date(Date.UTC(2023, 0, 1 + w))), name: long.format(new Date(Date.UTC(2023, 0, 1 + w))) })));
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;

  /** @param {number} y @param {number} m @param {number} d */
  const utc = (y, m, d) => new Date(Date.UTC(y, m, d));
  const headline = $derived(`${weekdayShort.format(utc(selected.year, selected.month, selected.day))} ${formatDateChoice(utc(selected.year, selected.month, selected.day), settings.dateFormat)}`);
  const monthLabel = $derived(monthFormat.format(utc(view.year, view.month, 1)));
  const monthLong = $derived(new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }));
  const monthShort = $derived(new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }));
  const monthName = $derived(monthLong.format(utc(view.year, view.month, 1)));
  const months = $derived(Array.from({ length: 12 }, (_, m) => ({ m, short: monthShort.format(utc(2023, m, 1)), long: monthLong.format(utc(2023, m, 1)) })));
  const canPrev = $derived(view.year * 12 + view.month > minYear * 12);
  const canNext = $derived(view.year * 12 + view.month < maxYear * 12 + 11);
  const parsed = $derived(parseDateInput(text, locale, minYear, maxYear, settings.dateFormat));
  const invalid = $derived(mode === 'input' && !parsed);

  /** @param {number} delta */
  function shift(delta) {
    const next = addMonths(view.year, view.month, delta);
    if (next.year < minYear || next.year > maxYear) return;
    view = next;
    focused = { ...next, day: Math.min(focused.day, daysInMonth(next.year, next.month)) };
  }

  /** @param {number} d */
  function pick(d) {
    selected = { year: view.year, month: view.month, day: d };
    focused = { ...selected };
    text = formatDateInput(selected, locale, settings.dateFormat);
  }

  /** @param {KeyboardEvent} e */
  async function keydown(e) {
    /** @type {Record<string, number>} */
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next = null;
    if (e.key in steps) next = addDays(focused.year, focused.month, focused.day, steps[e.key]);
    else if (e.key === 'Home') next = addDays(focused.year, focused.month, focused.day, -((weekday(focused.year, focused.month, focused.day) - first + 7) % 7));
    else if (e.key === 'End') next = addDays(focused.year, focused.month, focused.day, 6 - ((weekday(focused.year, focused.month, focused.day) - first + 7) % 7));
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const m = addMonths(focused.year, focused.month, e.key === 'PageUp' ? -1 : 1);
      next = { ...m, day: Math.min(focused.day, daysInMonth(m.year, m.month)) };
    }
    if (!next) return;
    e.preventDefault();
    if (next.year < minYear || next.year > maxYear) return;
    focused = next;
    view = { year: next.year, month: next.month };
    await tick();
    /** @type {HTMLElement|null} */ (document.querySelector(`.bc-date-picker--day[data-day="${next.day}"]`))?.focus();
  }

  // Swipe left or right on the grid changes the month.
  let swipe = /** @type {{x:number,y:number}|null} */ (null);
  /** @param {PointerEvent} e */
  function swipeStart(e) {
    swipe = { x: e.clientX, y: e.clientY };
  }
  /** @param {PointerEvent} e */
  function swipeEnd(e) {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 56 && Math.abs(dx) > 2 * Math.abs(dy)) shift(dx < 0 ? 1 : -1);
  }

  async function openYears() {
    grid = grid === 'years' ? 'none' : 'years';
    if (grid === 'years') {
      await tick();
      /** @type {HTMLElement|null} */ (document.querySelector('.bc-date-picker--year[aria-pressed="true"]'))?.scrollIntoView({ block: 'center' });
    }
  }

  function openMonths() {
    grid = grid === 'months' ? 'none' : 'months';
  }

  /**
   * A month or a year chosen in its grid is part of the date (13 December 2026): the selected day moves there, so that OK
   * gives the date the header shows. The arrows and the swipe only turn the pages.
   * @param {number} y @param {number} m
   */
  function goTo(y, m) {
    view = { year: y, month: m };
    pick(Math.min(selected.day, daysInMonth(y, m)));
    grid = 'none';
  }

  /** @param {number} y */
  const chooseYear = (y) => goTo(y, view.month);

  /** @param {number} m */
  const chooseMonth = (m) => goTo(view.year, m);

  function toggleMode() {
    if (mode === 'calendar') {
      text = formatDateInput(selected, locale, settings.dateFormat);
      touched = false;
      mode = 'input';
    } else {
      if (parsed) {
        selected = parsed;
        focused = { ...parsed };
        view = { year: parsed.year, month: parsed.month };
      }
      mode = 'calendar';
    }
  }

  /** @param {Event} e */
  function typed(e) {
    text = /** @type {HTMLInputElement} */ (e.target).value;
    touched = true;
    if (parsed) selected = parsed;
  }

  function confirm() {
    if (mode === 'input') {
      if (!parsed) return;
      onconfirm(parsed);
    } else onconfirm({ ...selected });
  }

  const pattern = $derived(
    (() => {
      const letters = { d: t('datePicker.pattern.d'), m: t('datePicker.pattern.m'), y: t('datePicker.pattern.y') };
      return formatDateInput({ year: 3333, month: 10, day: 22 }, locale, settings.dateFormat)
        .replace('22', letters.d)
        .replace('11', letters.m)
        .replace('3333', letters.y);
    })(),
  );
</script>

{#if native}
  <input
    bind:this={nativeInput}
    class="bc-date-picker--native"
    type="date"
    tabindex="-1"
    aria-hidden="true"
    min={`${minYear}-01-01`}
    max={`${maxYear}-12-31`}
    value={`${String(selected.year).padStart(4, '0')}-${two(selected.month + 1)}-${two(selected.day)}`}
    onchange={nativeChange}
    onblur={nativeClosed}
    oncancel={nativeClosed}
  />
{:else}
<Md3Dialog class="bc-date-picker" title={mode === 'input' ? t('datePicker.titleInput') : t('datePicker.title')} {oncancel}>
  <div class="bc-date-picker--header">
    <span class="bc-date-picker--headline">{headline}</span>
    <button type="button" class="bc-date-picker--mode" onclick={toggleMode} aria-label={mode === 'input' ? t('datePicker.toCalendar') : t('datePicker.toInput')}>
      <Icon name={mode === 'input' ? 'calendar' : 'edit'} />
    </button>
  </div>
  <div class="bc-date-picker--divider"></div>
  {#if mode === 'input'}
    <div class="bc-date-picker--input-area">
      <label class="bc-date-picker--input-box" class:bc-date-picker--invalid={invalid && touched}>
        <span class="bc-date-picker--input-label">{t('datePicker.field')}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          class="bc-date-picker--input"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          value={text}
          placeholder={pattern}
          aria-invalid={invalid && touched}
          aria-describedby="bc-date-picker-help"
          oninput={typed}
          onkeydown={(e) => e.key === 'Enter' && confirm()}
          autofocus
        />
      </label>
      <p id="bc-date-picker-help" class="bc-date-picker--help" class:bc-date-picker--invalid={invalid && touched}>
        {invalid && touched ? t('datePicker.invalid') : pattern}
      </p>
    </div>
  {:else}
    <div class="bc-date-picker--month-row">
      <span class="bc-date-picker--choosers">
        <button type="button" class="bc-date-picker--month-button" aria-expanded={grid === 'months'} aria-label={`${monthName}, ${t('datePicker.chooseMonth')}`} onclick={openMonths}>
          <span>{monthName}</span>
          <span class="bc-date-picker--drop" class:bc-date-picker--open={grid === 'months'}><Icon name="chevron" size={18} /></span>
        </button>
        <button type="button" class="bc-date-picker--month-button" aria-expanded={grid === 'years'} aria-label={`${view.year}, ${t('datePicker.chooseYear')}`} onclick={openYears}>
          <span>{view.year}</span>
          <span class="bc-date-picker--drop" class:bc-date-picker--open={grid === 'years'}><Icon name="chevron" size={18} /></span>
        </button>
      </span>
      {#if grid === 'none'}
        <span class="bc-date-picker--arrows">
          <button type="button" class="bc-date-picker--arrow bc-date-picker--prev" aria-label={t('datePicker.previousMonth')} disabled={!canPrev} onclick={() => shift(-1)}><Icon name="chevron" /></button>
          <button type="button" class="bc-date-picker--arrow" aria-label={t('datePicker.nextMonth')} disabled={!canNext} onclick={() => shift(1)}><Icon name="chevron" /></button>
        </span>
      {/if}
    </div>
    {#if grid === 'months'}
      <div class="bc-date-picker--years bc-date-picker--months" role="group" aria-label={t('datePicker.chooseMonth')}>
        {#each months as mo (mo.m)}
          <button type="button" class="bc-date-picker--year" aria-pressed={mo.m === view.month} aria-label={mo.long} disabled={view.year * 12 + mo.m > maxYear * 12 + 11} onclick={() => chooseMonth(mo.m)}>{mo.short}</button>
        {/each}
      </div>
    {:else if grid === 'years'}
      <div class="bc-date-picker--years" role="group" aria-label={t('datePicker.chooseYear')}>
        {#each years as y (y)}
          <button type="button" class="bc-date-picker--year" aria-pressed={y === view.year} onclick={() => chooseYear(y)}>{y}</button>
        {/each}
      </div>
    {:else}
      <div class="bc-date-picker--grid" role="grid" aria-label={monthLabel} onpointerdown={swipeStart} onpointerup={swipeEnd} onpointercancel={() => (swipe = null)} onkeydown={keydown} tabindex="-1">
        <div class="bc-date-picker--row" role="row">
          {#each weekdays as w (w.name)}
            <span class="bc-date-picker--weekday" role="columnheader" aria-label={w.name}>{w.initial}</span>
          {/each}
        </div>
        {#each rows as row, r (r)}
          <div class="bc-date-picker--row" role="row">
            {#each row as d, c (c)}
              <span class="bc-date-picker--cell" role="gridcell" aria-selected={d !== null && selected.year === view.year && selected.month === view.month && selected.day === d}>
                {#if d !== null}
                  {@const isSelected = selected.year === view.year && selected.month === view.month && selected.day === d}
                  <button
                    type="button"
                    class="bc-date-picker--day"
                    class:bc-date-picker--selected={isSelected}
                    class:bc-date-picker--today={`${view.year}-${view.month}-${d}` === todayKey}
                    data-day={d}
                    tabindex={focused.year === view.year && focused.month === view.month && focused.day === d ? 0 : -1}
                    aria-label={fullFormat.format(utc(view.year, view.month, d))}
                    aria-pressed={isSelected}
                    aria-current={`${view.year}-${view.month}-${d}` === todayKey ? 'date' : undefined}
                    onclick={() => pick(d)}>{d}</button
                  >
                {/if}
              </span>
            {/each}
          </div>
        {/each}
      </div>
      <span class="bc-date-picker--sr" aria-live="polite">{monthName} {view.year}</span>
    {/if}
  {/if}
  {#snippet actions()}
    <button type="button" onclick={oncancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={confirm} disabled={invalid}>{t('dialog.ok')}</button>
  {/snippet}
</Md3Dialog>
{/if}

<style>
  @layer bc.components {
    /* iOS: the system picker's anchor, not seen and taking no room. */
    .bc-date-picker--native {
      position: fixed;
      inset-inline-start: 50%;
      top: 50%;
      width: 1px;
      height: 1px;
      margin: 0;
      padding: 0;
      border: 0;
      opacity: 0;
      pointer-events: none;
    }
    :global(.bc-date-picker .bc-md3-dialog--surface) {
      width: min(360px, calc(100% - 48px));
      padding-top: 16px;
    }

    /* The dialog title is the small "Select date" label of the header. */
    :global(.bc-date-picker .bc-md3-dialog--surface h2) {
      margin: 0 24px 16px 24px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 500;
      letter-spacing: 0.1px;
      color: var(--bc-text-2);
    }

    .bc-date-picker--header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 0 12px 12px 24px;
      min-height: 48px;
    }

    .bc-date-picker--headline {
      font-family: var(--bc-title-font);
      font-size: 32px;
      line-height: 40px;
      font-weight: 400;
      overflow: visible;
      color: var(--bc-text);
    }

    .bc-date-picker--mode,
    .bc-date-picker--arrow {
      width: 48px;
      height: 48px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: none;
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .bc-date-picker--arrow:disabled {
      opacity: 0.38;
    }

    .bc-date-picker--prev :global(svg) {
      transform: scaleX(-1);
    }

    .bc-date-picker--divider {
      height: 1px;
      background: var(--bc-separator);
      margin-bottom: 4px;
    }

    .bc-date-picker--month-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 12px 0 24px;
      min-height: 48px;
    }

    /* Month and year side by side, each opening its grid. */
    .bc-date-picker--choosers {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .bc-date-picker--months {
      height: auto;
      gap: 16px 0;
      padding-block: 16px;
    }
    .bc-date-picker--year:disabled {
      opacity: 0.38;
      cursor: default;
    }
    .bc-date-picker--month-button {
      display: flex;
      align-items: center;
      gap: 4px;
      height: 40px;
      padding: 0 8px 0 0;
      border: none;
      background: none;
      color: var(--bc-text-2);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      text-transform: capitalize;
      cursor: pointer;
    }

    .bc-date-picker--drop {
      display: flex;
      transform: rotate(90deg);
    }

    .bc-date-picker--open {
      transform: rotate(-90deg);
    }

    .bc-date-picker--arrows {
      display: flex;
    }

    .bc-date-picker--grid {
      padding: 0 12px;
      touch-action: pan-y;
      outline: none;
    }

    .bc-date-picker--row {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
    }

    .bc-date-picker--weekday {
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      color: var(--bc-text);
      text-transform: uppercase;
    }

    .bc-date-picker--cell {
      height: 48px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-date-picker--day {
      box-sizing: border-box;
      width: 40px;
      height: 40px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 50%;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 14px;
      cursor: pointer;
    }

    .bc-date-picker--today {
      border-color: var(--bc-outline);
    }

    .bc-date-picker--day.bc-date-picker--selected {
      background: var(--bc-primary);
      border-color: var(--bc-primary);
      color: var(--bc-on-primary);
    }

    .bc-date-picker--day:focus-visible,
    .bc-date-picker--year:focus-visible,
    .bc-date-picker--mode:focus-visible,
    .bc-date-picker--arrow:focus-visible,
    .bc-date-picker--month-button:focus-visible {
      outline: 2px solid var(--bc-primary);
      outline-offset: 2px;
    }

    .bc-date-picker--years {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px 0;
      height: 288px;
      overflow-y: auto;
      padding: 8px 12px;
      justify-items: center;
    }

    .bc-date-picker--year {
      box-sizing: border-box;
      width: 72px;
      height: 36px;
      border: none;
      border-radius: 18px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 16px;
      cursor: pointer;

      &[aria-pressed='true'] {
        background: var(--bc-primary);
        color: var(--bc-on-primary);
      }
    }

    .bc-date-picker--input-area {
      padding: 24px 24px 8px;
    }

    .bc-date-picker--input-box {
      position: relative;
      display: block;
      border: var(--bc-outline-width) solid var(--bc-outline);
      border-radius: 4px;
      padding: 8px 16px 6px;
      &:focus-within {
        border: 2px solid var(--bc-primary);
        padding: 7px 15px 5px;
      }
    }

    .bc-date-picker--input-label {
      display: block;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-date-picker--input {
      width: 100%;
      box-sizing: border-box;
      border: none;
      outline: none;
      background: none;
      padding: 0;
      height: 28px;
      font: inherit;
      font-size: 16px;
      color: var(--bc-text);
    }

    .bc-date-picker--help {
      margin: 4px 16px 0;
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-date-picker--input-box.bc-date-picker--invalid {
      border-color: var(--bc-error);
    }

    p.bc-date-picker--invalid {
      color: var(--bc-error);
    }

    .bc-date-picker--sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
</style>
