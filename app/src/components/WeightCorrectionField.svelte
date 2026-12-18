<script>
  // @ts-check
  // « Correction du lest suggéré » (task 2026-12-18-625; reglages-equipement-android at rest,
  // reglages2-lest-correction-android open): an editable combo box on the Réglages row. The amount is typed in the weight
  // unit of Réglages › Unités, or picked in the list of usual values that opens under the field while it has the focus.
  // The list closes on a pick, on the keyboard's « OK » (Enter) or when the field loses the focus; an empty, zero or
  // invalid entry goes back to the previous value (lib/weight-correction.js).
  // Looks: 'android' (the drawn one: a plain value at rest, an outlined field with the focus (task 628), Material menu), 'ios' (a plain value on the right of the row,
  // the list in the look of a UIMenu, as RowMenu), 'desktop' (the 120 px field of the desktop Réglages).
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { formatNumber } from '../lib/format.js';
  import { floatMenu } from '../lib/float-menu.js';
  import { correctionAmount, parseCorrection, presets, G_PER_LB } from '../lib/weight-correction.js';

  /**
   * @type {{
   *   grams: number,
   *   unit: 'kg'|'lbs',
   *   look?: 'android'|'ios'|'desktop',
   *   onchange: (grams: number) => void,
   *   onopen?: (open: boolean) => void,
   * }}
   */
  let { grams, unit, look = 'android', onchange, onopen = undefined } = $props();

  const id = `bc-weight-correction-${Math.random().toString(36).slice(2, 9)}`;
  const per = $derived(unit === 'lbs' ? G_PER_LB : 1000);
  const amount = $derived(correctionAmount(grams, unit));
  const choices = $derived(presets(unit));
  const unitText = $derived(t(unit === 'lbs' ? 'units.pounds' : 'units.kilograms'));

  /** @param {number} v */
  const shown = (v) => formatNumber(v, Number.isInteger(v) ? 0 : 1);

  let focused = $state(false);
  let open = $state(false);
  let text = $state('');
  /** The option the arrows point at, -1 for none. */
  let active = $state(-1);
  /** @type {HTMLInputElement|undefined} */
  let input = $state();

  // The text follows the setting, except while it is typed.
  $effect(() => {
    const v = amount;
    if (!focused) text = shown(v);
  });

  $effect(() => onopen?.(open));

  /** Keeps what is typed, or goes back to the previous value. */
  function commit() {
    const value = parseCorrection(text, unit);
    if (value !== null && correctionAmount(value, unit) !== amount) onchange(value);
    text = shown(value !== null ? correctionAmount(value, unit) : amount);
  }

  /** @param {number} v */
  function pick(v) {
    text = shown(v);
    if (v !== amount) onchange(v * per);
    open = false;
    input?.blur();
  }

  /** @param {KeyboardEvent} e */
  function onkeydown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open = true;
      const start = active < 0 ? choices.indexOf(amount) : active;
      active = Math.max(0, Math.min(choices.length - 1, start + (e.key === 'ArrowDown' ? 1 : -1)));
      if (start < 0) active = e.key === 'ArrowDown' ? 0 : choices.length - 1;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && active >= 0) pick(choices[active]);
      else input?.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      text = shown(amount);
      input?.blur();
    }
  }
</script>

<!-- The Back key closes the list as any suggestion list (lib/back-button.js): the field loses the focus. -->
<div class="bc-weight-correction bc-weight-correction--{look}" class:bc-weight-correction--focused={focused}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <span class="bc-weight-correction--box" onclick={() => input?.focus()}>
    <input
      bind:this={input}
      class="bc-weight-correction--number"
      type="text"
      inputmode="decimal"
      enterkeyhint="done"
      autocomplete="off"
      role="combobox"
      aria-label={t(unit === 'lbs' ? 'settings.weightCorrection.fieldLb' : 'settings.weightCorrection.fieldKg')}
      aria-expanded={open}
      aria-haspopup="listbox"
      aria-autocomplete="none"
      aria-controls={open ? `${id}-list` : undefined}
      aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
      bind:value={text}
      onfocus={() => {
        focused = true;
        open = true;
        active = -1;
      }}
      onblur={() => {
        focused = false;
        open = false;
        commit();
      }}
      oninput={() => (active = -1)}
      {onkeydown}
    />
    <span class="bc-weight-correction--unit" aria-hidden="true">{unitText}</span>
  </span>
  {#if open}
    <ul
      id="{id}-list"
      class="bc-weight-correction--list"
      role="listbox"
      aria-label={t('settings.weightCorrection.label')}
      use:floatMenu={{ anchor: '.bc-weight-correction--box', width: 160, gap: look === 'android' ? 10 : 4 }}
    >
      {#each choices as v, i (v)}
        <li
          id="{id}-{i}"
          class="bc-weight-correction--option"
          class:bc-weight-correction--selected={v === amount}
          class:bc-weight-correction--active={i === active}
          role="option"
          aria-selected={v === amount}
          aria-label={t(unit === 'lbs' ? 'settings.weightCorrection.optionLb' : 'settings.weightCorrection.optionKg', { n: v })}
          onmousedown={(e) => e.preventDefault()}
          onclick={() => pick(v)}
        >
          {#if look === 'ios'}<span class="bc-weight-correction--check">{#if v === amount}<Icon name="check" size={20} />{/if}</span>{/if}
          <span class="bc-weight-correction--option-text">{shown(v)} {unitText}</span>
          {#if look !== 'ios'}<span class="bc-weight-correction--check">{#if v === amount}<Icon name="check" size={24} />{/if}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-weight-correction {
      flex: none;
      display: inline-flex;
    }

    .bc-weight-correction--box {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 4px;
      cursor: text;
    }

    .bc-weight-correction--number {
      flex: 1;
      min-width: 0;
      width: 100%;
      padding: 0;
      border: 0;
      outline: none;
      background: none;
      font: inherit;
      font-size: 16px;
      color: var(--bc-text);
      font-variant-numeric: tabular-nums;
    }

    .bc-weight-correction--unit {
      flex: none;
      font-size: 16px;
      color: var(--bc-text-2);
    }

    /* Android (task 2026-12-18-628): at rest a plain value like the row's others (reglages-equipement-android: 14 px,
       secondary ink, no box); with the focus the editable field (reglages2-lest-correction-android: 40 px high, 2 px ink
       outline, 8 dp corners, the surface), sized to its content. The number and the unit stay 3 px apart. */
    .bc-weight-correction--android .bc-weight-correction--box {
      gap: 3px;
      align-items: baseline;
    }
    .bc-weight-correction--android .bc-weight-correction--number {
      flex: none;
      width: auto;
      min-width: 1ch;
      field-sizing: content;
      font-size: 14px;
      color: var(--bc-text-2);
      text-align: end;
    }
    .bc-weight-correction--android .bc-weight-correction--unit {
      font-size: 14px;
    }
    .bc-weight-correction--android.bc-weight-correction--focused .bc-weight-correction--box {
      height: 40px;
      align-items: center;
      padding: 0 12px;
      border: 2px solid var(--bc-text);
      border-radius: 8px;
      background: var(--bc-surface);
    }
    .bc-weight-correction--android.bc-weight-correction--focused .bc-weight-correction--number {
      font-size: 16px;
      color: var(--bc-text);
      text-align: start;
    }
    .bc-weight-correction--android.bc-weight-correction--focused .bc-weight-correction--unit {
      font-size: 16px;
    }

    /* iPhone and iPad: the value on the right of the row, as the other values of Réglages, typed in place. */
    .bc-weight-correction--ios .bc-weight-correction--box {
      width: 84px;
      min-height: 44px;
      justify-content: flex-end;
    }
    .bc-weight-correction--ios .bc-weight-correction--number {
      text-align: end;
      color: var(--bc-ios-secondary-label);
    }
    .bc-weight-correction--ios .bc-weight-correction--unit {
      color: var(--bc-ios-secondary-label);
    }
    .bc-weight-correction--ios.bc-weight-correction--focused .bc-weight-correction--number {
      color: var(--bc-text);
    }

    /* Desktop: the 120 px field of the desktop Réglages (bureau-reglages-gaz), the number then its unit. */
    .bc-weight-correction--desktop .bc-weight-correction--box {
      width: 120px;
      height: 40px;
      padding: 0 12px;
      border-radius: 8px;
      background: var(--bc-desktop-field);
    }
    .bc-weight-correction--desktop .bc-weight-correction--number,
    .bc-weight-correction--desktop .bc-weight-correction--unit {
      font-size: 15px;
    }
    .bc-weight-correction--desktop .bc-weight-correction--number {
      text-align: end;
    }
    .bc-weight-correction--desktop.bc-weight-correction--focused .bc-weight-correction--box {
      outline: 2px solid var(--bc-text);
      outline-offset: 2px;
    }

    /* The list, in the top layer (lib/float-menu.js), 160 wide, ending where the field ends: the Settings menu's look
       (16 dp corners, the page background, the menu shadow; reglages2-lest-correction-android). */
    .bc-weight-correction--list {
      position: fixed;
      inset: auto;
      box-sizing: border-box;
      margin: 0;
      padding: 8px 0;
      border: none;
      list-style: none;
      overflow-y: auto;
      border-radius: 16px;
      background: var(--bc-background);
      color: var(--bc-text);
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.24);

      :global(html.dark) & {
        background: var(--bc-surface-container-highest);
      }
    }

    .bc-weight-correction--option {
      min-height: 48px;
      padding: 8px 16px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
      font-size: 16px;
      line-height: 22px;

      &.bc-weight-correction--selected {
        background: var(--bc-surface-container-highest);
        font-weight: 600;

        :global(html.dark) & {
          background: var(--bc-surface-2);
        }
      }

      &.bc-weight-correction--active {
        outline: 2px solid var(--bc-text);
        outline-offset: -2px;
        border-radius: 8px;
      }
    }

    .bc-weight-correction--option-text {
      flex: 1;
    }

    .bc-weight-correction--check {
      flex: none;
      width: 24px;
      display: flex;
    }

    /* iOS: the look of a UIMenu, as RowMenu on iOS (13 px corners, the surface, a check at the start, no tint, hairlines). */
    .bc-weight-correction--ios .bc-weight-correction--list {
      padding: 0;
      border-radius: 13px;
      background: var(--bc-surface);
    }
    .bc-weight-correction--ios .bc-weight-correction--option {
      min-height: 44px;
      padding: 0 16px 0 12px;
      gap: 8px;
      font-size: 17px;

      &.bc-weight-correction--selected {
        background: none;
        font-weight: 400;
      }

      & + .bc-weight-correction--option {
        border-top: 0.5px solid var(--bc-ios-menu-line);
      }
    }
    .bc-weight-correction--ios .bc-weight-correction--check {
      width: 20px;
    }
  }
</style>
