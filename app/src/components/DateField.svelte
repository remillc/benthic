<script>
  // @ts-check
  // A date chosen in the Material 3 date picker (task 2026-11-18-272): the field shows the date in the format of Settings
  // (« 1979-03-14 », its hint when empty), and keeps it as YYYY-MM-DD. Empty until chosen. `plain`: the date as YYYY-MM-DD,
  // whatever the Settings, and no calendar icon (the trip's arrival and departure, task 2026-12-07-530).
  import ButtonField from './ButtonField.svelte';
  import DatePickerDialog from './DatePickerDialog.svelte';
  import { formatFieldDate, partsOf, isoOf } from '../lib/profile-format.js';
  import { dateHint } from '../lib/format.js';

  /** @type {{ label: string, value: string, placeholder?: string, supporting?: string, minYear?: number, maxYear?: number, compact?: boolean, plain?: boolean }} */
  let { label, value = $bindable(), placeholder = dateHint(), supporting = '', minYear = 1920, maxYear = new Date().getFullYear(), compact = false, plain = false } = $props();

  let open = $state(false);
  const parts = $derived(partsOf(value, maxYear));
</script>

<!-- compact: the box is as wide as the date, its calendar icon and its padding (the equipment forms); the supporting text keeps the full width. -->
<div class="bc-date-field" class:bc-date-field--compact={compact}>
  <ButtonField {label} value={value ? (plain ? value : formatFieldDate(value)) : placeholder} icon="calendar" bare={plain} {supporting} onclick={() => (open = true)} />
</div>

{#if open}
  <DatePickerDialog
    year={parts.year}
    month={parts.month}
    day={parts.day}
    {minYear}
    {maxYear}
    oncancel={() => (open = false)}
    onconfirm={(d) => {
      value = isoOf(d);
      open = false;
    }}
  />
{/if}

<style>
  @layer bc.components {
    .bc-date-field--compact :global(.bc-button-field--box) {
      width: fit-content;
      min-width: 11rem;
      max-width: 100%;
    }
  }
</style>
