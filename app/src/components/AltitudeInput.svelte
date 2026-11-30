<script>
  // @ts-check
  import { currentLocale } from '../lib/format.js';
  const locale = $derived(currentLocale());
  import { parseAltitude, altitudeText } from '../lib/altitude-field.js';
  // Réglages › Outils › Altitude (Christian, 30 November 2026): a number typed in the length unit of Réglages › Unités
  // (metres or feet), the unit written after it, no list and no unit menu. The value is a whole metre or foot, clamped
  // to 0 .. 4500 m (15000 ft) by parseAltitude; it is kept when Enter is pressed or the field is left.

  /**
   * @type {{
   *   value: number,
   *   feet: boolean,
   *   unit: string,
   *   ariaLabel: string,
   *   onchange: (value: number) => void,
   * }}
   */
  let { value, feet, unit, ariaLabel, onchange } = $props();

  let focused = $state(false);
  let text = $state('');

  // The text follows the value, except while it is typed.
  $effect(() => {
    const current = value;
    if (!focused) text = altitudeText(current, locale);
  });

  function commit() {
    const v = parseAltitude(text, feet);
    if (v !== null && v !== value) onchange(v);
    text = altitudeText(v ?? value, locale);
  }
</script>

<span class="bc-altitude-input">
  <input
    class="bc-altitude-input--number"
    type="text"
    inputmode="numeric"
    autocomplete="off"
    aria-label={ariaLabel}
    bind:value={text}
    onfocus={(e) => {
      focused = true;
      e.currentTarget.select();
    }}
    onblur={() => {
      focused = false;
      commit();
    }}
    onkeydown={(e) => {
      if (e.key === 'Enter') e.currentTarget.blur();
      else if (e.key === 'Escape') {
        text = altitudeText(value, locale);
        e.currentTarget.blur();
      }
    }}
  />
  <span class="bc-altitude-input--unit" aria-hidden="true">{unit}</span>
</span>

<style>
  @layer bc.components {
    .bc-altitude-input {
      display: inline-flex;
      align-items: center;
      justify-content: flex-end;
      gap: 4px;
      font: inherit;
      color: inherit;
    }
    .bc-altitude-input--number {
      width: 7ch;
      min-width: 0;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      color: inherit;
      text-align: right;
      font-variant-numeric: tabular-nums;
      outline: none;
    }
  }
</style>
