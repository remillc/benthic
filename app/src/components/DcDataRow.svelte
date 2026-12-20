<script>
  // @ts-check
  // « Données de l'ordinateur » (task 2026-12-20-634; detail3-android-suite, detail3-android-suite-donnees-depliees,
  // tablette-plongee-equipement, bureau-carnet-onglet-equipement): under a dive computer, a collapsed row with the number of
  // name : value pairs it stored (firmware, battery, log version, serial…) and a chevron; expanded, the pairs as a list,
  // names and values as the computer wrote them, in English, never translated. Read-only. No pairs: no row.
  import { computerDataPairs } from '../lib/dc-data.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ computer: { extraData?: [string, string][] } }} */
  let { computer } = $props();

  const pairs = $derived(computerDataPairs(computer));
  let open = $state(false);
  const id = `bc-dc-data-${Math.random().toString(36).slice(2, 10)}`;
</script>

{#if pairs.length}
  <div class="bc-dc-data">
    <button type="button" class="bc-dc-data--toggle" aria-expanded={open} aria-controls={id} onclick={() => (open = !open)}>
      <span class="bc-dc-data--label">{t('detail.computerData')}</span>
      <span class="bc-dc-data--count">{pairs.length}</span>
      <svg class="bc-dc-data--chevron" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>
    </button>
    {#if open}
      <dl class="bc-dc-data--list" {id}>
        {#each pairs as pair, i (i)}
          <div class="bc-dc-data--pair"><dt lang="en">{pair.name}</dt><dd lang="en">{pair.value}</dd></div>
        {/each}
      </dl>
    {/if}
  </div>
{/if}

<style>
  @layer bc.components {
    /* Android, desktop and tablets (detail3-android-suite): a 48 px row, 15 px label, the count in grey, a down chevron. */
    .bc-dc-data--toggle {
      box-sizing: border-box;
      width: 100%;
      min-height: 48px;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 4px 0 12px;
      border: 0;
      background: none;
      color: var(--bc-text);
      font: inherit;
      font-size: 15px;
      text-align: start;
      cursor: pointer;
    }

    .bc-dc-data--label {
      flex: 1;
    }

    .bc-dc-data--count {
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-dc-data--chevron {
      flex: none;
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The pairs: the name on the left, the value on the right, a light line between them
       (detail3-android-suite-donnees-depliees: #ECEAE4, the colour of a field at rest). */
    .bc-dc-data--list {
      margin: 0 0 0 12px;
      padding: 0 4px 0 0;
    }

    .bc-dc-data--pair {
      display: flex;
      line-height: 17px;
      align-items: baseline;
      gap: 12px;
      padding: 10px 0;
      border-top: 1px solid var(--bc-field-rest);

      dt {
        flex: 1;
        font-size: 14px;
        color: var(--bc-text-2);
      }

      dd {
        margin: 0;
        font-size: 14px;
        font-weight: 500;
        color: var(--bc-text);
        text-align: right;
        overflow-wrap: anywhere;
      }
    }
  }
</style>
