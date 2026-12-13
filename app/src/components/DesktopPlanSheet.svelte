<script>
  // @ts-check
  // « Votre forfait » (task 2026-12-03-483, point 5; mock-ups docs/mockups/bureau-forfait.dc.html, bureau-forfait-btplus.dc.html
  // and their macOS versions): the title, the plan pill and its kind, a checked list of what it holds, then, under a divider,
  // what Benthic+ adds (Benthic Bureau) or the renewal day and « Gérer l'abonnement » (Benthic+), and « OK ». A 460 dp dialog
  // 140 dp below the top of the window. Opened from « Ce qui est inclus » and from the account sheet's « Votre forfait ».
  import Md3Dialog from './Md3Dialog.svelte';
  import DesktopPlanPill from './DesktopPlanPill.svelte';
  import Icon from './Icon.svelte';
  import { access } from '../lib/desktop-access.svelte.js';
  import { manageUrl, oneTimeKey, planFeatures } from '../lib/desktop-plan.js';
  import { desktopMac } from '../lib/layout.svelte.js';
  import { formatDateChoice } from '../lib/format.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ onclose: () => void, ondiscover?: () => void }} */
  let { onclose, ondiscover } = $props();

  const plan = $derived(access.plan === 'bureau' ? 'bureau' : 'plus');
  const features = $derived(planFeatures(plan, desktopMac));
  const day = (/** @type {string} */ iso) => formatDateChoice(new Date(`${iso}T00:00:00Z`), 'medium');
  const manage = $derived(manageUrl({ store: access.store, mac: desktopMac }));
</script>

<Md3Dialog class={desktopMac ? 'bc-desktop-plan-sheet bc-desktop-plan-sheet--mac' : 'bc-desktop-plan-sheet'} title={t('desktopPlan.sheet.title')} oncancel={onclose}>
  {#snippet children()}
    <div class="bc-desktop-plan-sheet--kind">
      <DesktopPlanPill {plan} />
      <span>{t(plan === 'bureau' ? oneTimeKey(access.bureauStore) : 'desktopPlan.plan.annual')}</span>
    </div>
    <ul class="bc-desktop-plan-sheet--list">
      {#each features as key (key)}
        <li><span class="bc-desktop-plan-sheet--check"><Icon name="check" size={20} weight={2} /></span><span>{t(`desktopPlan.sheet.${key}`)}</span></li>
      {/each}
    </ul>
    <div class="bc-desktop-plan-sheet--more" class:bc-desktop-plan-sheet--more-row={plan === 'plus'}>
      {#if plan === 'bureau'}
        <span>{t('desktopPlan.sheet.bureauMore')}</span>
        {#if ondiscover}<button type="button" class="bc-desktop-plan-sheet--link" onclick={ondiscover}>{t('desktopPlan.activation.discover')}</button>{/if}
      {:else}
        <span>{access.planEndsOn ? t('desktopPlan.sheet.renewsOn', { date: day(access.planEndsOn) }) : ''}</span>
        {#if manage}<a class="bc-desktop-plan-sheet--link external" href={manage} target="_blank" rel="noopener noreferrer">{t('desktopPlan.sheet.manage')}</a>{/if}
      {/if}
    </div>
  {/snippet}
  {#snippet actions()}
    <button type="button" class="bc-desktop-plan-sheet--ok" onclick={onclose}>{t('desktopPlan.sheet.ok')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    /* The dialog of the mock-ups: 460 dp, 16 dp corners, 28 dp inside, 140 dp below the top of the window, a light scrim. */
    :global(.bc-desktop-plan-sheet.bc-md3-dialog) {
      align-items: flex-start;
      padding-top: 140px;
      box-sizing: border-box;
    }

    /* On macOS the mock-ups measure the 140 dp from under the menu bar, over the window's 36 dp title bar: 104 dp
       below the top of the app (bureau-forfait-macos*.dc.html). */
    :global(.bc-desktop-plan-sheet--mac.bc-md3-dialog) {
      padding-top: 104px;
    }

    :global(.bc-desktop-plan-sheet) :global(.bc-md3-dialog--surface) {
      width: min(460px, calc(100% - 48px));
      padding: 28px 28px 24px;
      border-radius: 16px;
      gap: 16px;
    }

    :global(.bc-desktop-plan-sheet) :global(h2) {
      margin: 0;
      font-size: 22px;
      line-height: 28px;
      font-weight: 600;
    }

    :global(.bc-desktop-plan-sheet) :global(.bc-md3-dialog--content) {
      display: flex;
      flex-direction: column;
      gap: 16px;
      margin: 0;
      padding: 0;
    }

    :global(.bc-desktop-plan-sheet) :global(.bc-md3-dialog--actions) {
      margin: 4px 0 0;
    }

    .bc-desktop-plan-sheet--kind {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-desktop-plan-sheet--list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;

      & li {
        display: flex;
        gap: 10px;
        align-items: flex-start;
        font-size: 15px;
        line-height: 20px;
        color: var(--bc-text);
      }
    }

    .bc-desktop-plan-sheet--check {
      flex: none;
      display: flex;
      color: var(--bc-access-action);
    }

    .bc-desktop-plan-sheet--more {
      padding-top: 14px;
      border-top: 1px solid var(--bc-table-divider);
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-desktop-plan-sheet--more-row {
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .bc-desktop-plan-sheet--link {
      align-self: flex-start;
      width: auto;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-size: 14px;
      line-height: 19px;
      font-weight: 500;
      color: var(--bc-access-action);
      text-decoration: none;
      cursor: pointer;
    }

    .bc-desktop-plan-sheet--more-row .bc-desktop-plan-sheet--link {
      align-self: center;
    }

    /* « OK »: a small filled button, as the mock-ups draw it. */
    :global(.bc-desktop-plan-sheet) :global(.bc-md3-dialog--actions) .bc-desktop-plan-sheet--ok {
      height: 32px;
      padding: 0 22px;
      border-radius: 16px;
      background: var(--bc-access-action);
      color: var(--bc-on-secondary);
      font-size: 14px;
      font-weight: 600;
    }
  }
</style>
