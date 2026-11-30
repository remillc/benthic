<script>
  // @ts-check
  // A date and a time chosen in the app's own pickers, never a native datetime-local input (whose text follows the
  // browser's locale): the date shows in the format of Settings, the time in its time format. The value is kept as
  // `YYYY-MM-DDTHH:mm`, empty when invalid.
  import ButtonField from './ButtonField.svelte';
  import DiveDateTimeDialogs from './DiveDateTimeDialogs.svelte';
  import { dateHint, formatDate, formatTimeOfDay } from '../lib/format.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ label: string, value: string, class?: string }} */
  let { label, value = $bindable(), class: extra = '' } = $props();

  /** @type {'date'|'time'|null} */
  let picking = $state(null);
  const valid = $derived(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value));
  /** The dialogs start from the value, or from now when it is empty. */
  const start = $derived(valid ? `${value.slice(0, 16)}:00` : new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19));
</script>

<div class="bc-date-time-field {extra}">
  <ButtonField {label} value={valid ? formatDate(value) : dateHint()} icon="calendar" onclick={() => (picking = 'date')} />
  <ButtonField label={t('edit.time')} value={valid ? formatTimeOfDay(value) : '–'} icon="clock" onclick={() => (picking = 'time')} />
</div>

{#if picking}
  <DiveDateTimeDialogs date={start} kind={picking} onconfirm={(iso) => (value = iso.slice(0, 16))} onclose={() => (picking = null)} />
{/if}

<style>
  @layer components {
    .bc-date-time-field {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;

      :global(.bc-button-field) {
        flex: 1 1 140px;
      }
    }
  }
</style>
