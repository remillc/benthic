<script>
  // @ts-check
  // The « Consommation » card of the detail's Gaz tab (tasks 2026-11-16-262 and 2026-12-21-640; mock-up
  // bureau-carnet-onglet-gaz): the SAC and the litres breathed in all, then one row per cylinder breathed: the pressure
  // used of its start pressure, the litres, its SAC, a bar from 0 to the start pressure with the used part in the water
  // gradient and the reserve mark, and each switch to it; « Réserve en rouge (50 bar). » under the rows.
  // The figures come from lib/desktop-detail.js consumption(); a figure not known is not shown.
  import { t } from '../lib/i18n.js';

  /** @type {{ data: ReturnType<typeof import('../lib/desktop-detail.js').consumption> }} */
  let { data } = $props();
</script>

{#if data.any}
  <section class="bc-desktop-consumption" aria-label={t('desktopDetail.consumption')}>
    <h3 class="bc-desktop-consumption--title">{t('desktopDetail.consumption')}</h3>
    {#if data.sac || data.breathed}
      <div class="bc-desktop-consumption--figures">
        {#if data.sac}<div class="bc-desktop-consumption--figure"><span class="bc-desktop-consumption--value bc-value">{data.sac}</span><span class="bc-desktop-consumption--caption">{t('desktopDetail.sacSurface')}</span></div>{/if}
        {#if data.breathed}<div class="bc-desktop-consumption--figure"><span class="bc-desktop-consumption--value bc-value">{data.breathed}</span><span class="bc-desktop-consumption--caption">{data.breathedCaption}</span></div>{/if}
      </div>
    {/if}
    {#each data.rows as row (row.index)}
      <div class="bc-desktop-consumption--row" data-cylinder={row.index}>
        <div class="bc-desktop-consumption--row-title">{row.title}</div>
        <div class="bc-desktop-consumption--row-figures">
          {#if row.used}<span class="bc-value"><b>{row.used}</b> <span class="bc-desktop-consumption--muted">{t('desktopDetail.usedOf', { start: row.usedOf })}</span></span>{/if}
          {#if row.litres}<span class="bc-value"><b>{row.litres}</b> <span class="bc-desktop-consumption--muted">{t('desktopDetail.breathed')}</span></span>{/if}
          {#if row.sac}<span class="bc-value"><b>{row.sac}</b> <span class="bc-desktop-consumption--muted">{t('desktopDetail.sacShort')}</span></span>{/if}
        </div>
        {#if row.barKnown}
          <div class="bc-desktop-consumption--bar-wrap">
            <div class="bc-desktop-consumption--bar" role="img" aria-label={t('desktopDetail.barLabel', { end: row.endText, start: row.startText })}>
              <div class="bc-desktop-consumption--used" style:left="{row.usedFrom * 100}%"></div>
              {#if row.reserveAt !== null}<div class="bc-desktop-consumption--reserve" style:left="{row.reserveAt * 100}%"></div>{/if}
            </div>
            <div class="bc-desktop-consumption--scale bc-value">
              <span>{t('desktopDetail.barZero')}</span>
              <span>{t('desktopDetail.atExit', { value: row.endText })}</span>
              <span>{row.startText}</span>
            </div>
          </div>
        {/if}
        {#each row.switches as s, i (i)}<p class="bc-desktop-consumption--switch">{t('desktopDetail.switchRow', s)}</p>{/each}
      </div>
    {/each}
    {#if data.reserveText}<p class="bc-desktop-consumption--note">{t('desktopDetail.reserveNote', { value: data.reserveText })}</p>{/if}
  </section>
{/if}

<style>
  @layer bc.components {
    .bc-desktop-consumption {
      margin-top: 12px;
      padding: 16px;
      border-radius: 16px;
      background: var(--bc-surface);
      border: 1px solid var(--bc-surface-container-highest);
    }

    .bc-desktop-consumption--title {
      margin: 0 0 10px;
      font-size: 14px;
      font-weight: 600;
    }

    .bc-desktop-consumption--figures {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 36px;
      padding-bottom: 12px;
    }

    .bc-desktop-consumption--figure {
      display: flex;
      flex-direction: column;
    }

    .bc-desktop-consumption--value {
      font-size: 26px;
      line-height: 32px;
      font-weight: 500;
    }

    .bc-desktop-consumption--caption,
    .bc-desktop-consumption--muted {
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-desktop-consumption--muted {
      font-size: inherit;
    }

    /* One cylinder: its name, its figures, its bar. */
    .bc-desktop-consumption--row {
      padding: 12px 0;
      border-top: 1px solid var(--bc-surface-container-high);
    }

    .bc-desktop-consumption--row-title {
      margin-bottom: 4px;
      font-size: 14px;
      font-weight: 600;
    }

    .bc-desktop-consumption--row-figures {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 2px 20px;
      font-size: 14px;
      white-space: nowrap;
      & b {
        font-weight: 600;
      }
    }

    .bc-desktop-consumption--bar-wrap {
      margin-top: 6px;
    }

    /* The bar clips the used part and the reserve mark to its rounded ends. */
    .bc-desktop-consumption--bar {
      position: relative;
      height: 12px;
      border-radius: 6px;
      background: var(--bc-gas-track);
      overflow: hidden;
    }

    .bc-desktop-consumption--used {
      position: absolute;
      right: 0;
      top: 0;
      bottom: 0;
      background: linear-gradient(90deg, var(--bc-cylinder-water-top), var(--bc-cylinder-water-bottom));
    }

    .bc-desktop-consumption--reserve {
      position: absolute;
      top: -2px;
      bottom: -2px;
      width: 2px;
      background: var(--bc-gas-reserve);
    }

    .bc-desktop-consumption--scale {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0 12px;
      margin-top: 4px;
      font-size: 12px;
      color: var(--bc-text-2);
    }

    .bc-desktop-consumption--switch {
      margin: 6px 0 0;
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-desktop-consumption--note {
      margin: 10px 0 0;
      font-size: 13px;
      color: var(--bc-text-2);
    }
  }
</style>
