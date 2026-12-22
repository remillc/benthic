<script>
  // @ts-check
  // The plan pill of the desktop app (task 2026-12-03-483; mock-ups docs/mockups/bureau-apres-connexion*.dc.html,
  // bureau-forfait*.dc.html, bureau-compte-forfait-*.dc.html): « Benthic Desktop » with a monitor on light blue, or « Benthic+ » with
  // its star on blue. 26 dp high, 13 sp semibold; `small` (the account sheet's « Votre forfait »): 24 dp, 12 sp.
  import { t } from '../lib/i18n.js';

  /** @type {{ plan: 'bureau'|'plus', small?: boolean }} */
  let { plan, small = false } = $props();
</script>

<span class="bc-plan-pill bc-plan-pill--{plan}" class:bc-plan-pill--small={small}>
  {#if plan === 'bureau'}
    <svg class="bc-plan-pill--icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
  {:else}
    <svg class="bc-plan-pill--icon bc-plan-pill--star" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" /></svg>
  {/if}
  {t(`desktopPlan.pill.${plan}`)}
</span>

<style>
  @layer bc.components {
    .bc-plan-pill {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 5px;
      height: 26px;
      padding: 0 11px 0 9px;
      border-radius: 13px;
      box-sizing: border-box;
      font-size: 13px;
      line-height: 16px;
      font-weight: 600;
      white-space: nowrap;
    }

    .bc-plan-pill--small {
      height: 24px;
      padding: 0 10px 0 8px;
      border-radius: 12px;
      font-size: 12px;
    }

    .bc-plan-pill--bureau {
      background: var(--bc-plan-bureau);
      color: var(--bc-plan-on-bureau);
    }

    .bc-plan-pill--plus {
      background: var(--bc-plan-plus);
      color: var(--bc-plan-on-plus);
    }

    .bc-plan-pill--icon {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }

    .bc-plan-pill--star {
      fill: currentColor;
      stroke: none;
    }
  }
</style>
