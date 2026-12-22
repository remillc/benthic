<script>
  // @ts-check
  // The two Benthic+ offers side by side (task 2026-12-22-648; mock-ups android-btplus-offre, android-btplus-offre-a-vie,
  // android-btplus-offres-abonne, tablette-btplus-offre): « Par an » (selected by default: the yearly offer stays the one we want)
  // and « À vie », a radio group of two cards, then the line under them, which follows the card: « Résiliable en tout temps » for
  // the yearly offer, « Paiement unique, pour toute la durée du service Benthic » for the lifetime one.
  // `current`: a yearly subscriber who opened « Voir les offres » (subscriber mode): the yearly card says « Votre offre » and the
  // lifetime card loses « Meilleure valeur » (lifetime is offered, never pushed to subscribers).
  // `compact`: a tablet's column, with less room (tighter cards and gaps).
  // The prices are the app's own texts, never the store's (Christian, 8 December 2026).
  // `discount` (task 2026-12-22-651; no mock-up: the « À vie » card as drawn, with two additions): the account owns Benthic Desktop, so
  // the card shows « 34,99 $ US », the usual « 49,99 $ » struck through above it, and « Rabais de 30 % pour les acheteurs de Benthic
  // Desktop » under « une seule fois ».
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ plan?: 'yearly'|'lifetime', current?: boolean, compact?: boolean, discount?: boolean }} */
  let { plan = $bindable('yearly'), current = false, compact = false, discount = false } = $props();

  const CARDS = /** @type {const} */ ([
    { id: 'yearly', title: 'benthicPlus.plans.yearly', price: 'benthicPlus.offer.price', detail: 'benthicPlus.plans.yearlyDetail' },
    { id: 'lifetime', title: 'benthicPlus.plans.lifetime', price: 'benthicPlus.plans.lifetimePrice', detail: 'benthicPlus.plans.lifetimeDetail' },
  ]);

  /** The arrow keys move the choice, as in any radio group. @param {KeyboardEvent} e */
  function keydown(e) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    plan = plan === 'yearly' ? 'lifetime' : 'yearly';
    const group = /** @type {HTMLElement} */ (e.currentTarget);
    /** @type {HTMLElement|null} */ (group.querySelector(`[data-plan="${plan}"]`))?.focus();
  }
</script>

<div class="bc-plus-plans" class:bc-plus-plans--compact={compact}>
  <div class="bc-plus-plans--cards" role="radiogroup" aria-label={t('benthicPlus.plans.label')} tabindex="-1" onkeydown={keydown}>
    {#each CARDS as card (card.id)}
      {@const on = plan === card.id}
      <button type="button" role="radio" aria-checked={on} tabindex={on ? 0 : -1} data-plan={card.id} class="bc-plus-plans--card" class:bc-plus-plans--card-on={on} onclick={() => (plan = card.id)}>
        {#if card.id === 'yearly' && current}
          <span class="bc-plus-plans--pill bc-plus-plans--pill-current">{t('benthicPlus.plans.current')}</span>
        {:else if card.id === 'lifetime' && !current}
          <span class="bc-plus-plans--pill bc-plus-plans--pill-best">{t('benthicPlus.plans.best')}</span>
        {/if}
        <span class="bc-plus-plans--radio" aria-hidden="true">{#if on}<span class="bc-plus-plans--dot"></span>{/if}</span>
        <span class="bc-plus-plans--title">{t(card.title)}</span>
        {#if card.id === 'lifetime' && discount}
          <s class="bc-plus-plans--was">{t('benthicPlus.plans.lifetimeWasPrice')}</s>
          <span class="bc-plus-plans--price bc-plus-plans--price-after">{t('benthicPlus.plans.lifetimeDesktopPrice')}</span>
          <span class="bc-plus-plans--detail">{t(card.detail)}</span>
          <span class="bc-plus-plans--discount">{t('benthicPlus.plans.lifetimeDesktopDiscount')}</span>
        {:else}
          <span class="bc-plus-plans--price">{t(card.price)}</span>
          <span class="bc-plus-plans--detail">{t(card.detail)}</span>
        {/if}
      </button>
    {/each}
  </div>
  <div class="bc-plus-plans--under">
    {#if plan === 'yearly'}
      <span class="bc-plus-plans--cancel"><Icon name="check" size={18} weight={2.4} />{t('benthicPlus.offer.cancelAnytime')}</span>
    {:else}
      <span class="bc-plus-plans--once">{t('benthicPlus.plans.lifetimeNote')}</span>
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    .bc-plus-plans {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      margin-top: 16px;
      text-align: left;

      &.bc-plus-plans--compact {
        margin-top: 8px;
      }
    }

    /* Room above the cards for the pill that straddles their top edge. */
    .bc-plus-plans--cards {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      padding-top: 11px;
    }

    .bc-plus-plans--card {
      position: relative;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      min-height: 112px;
      margin: 0;
      padding: 16px 14px 15px;
      border: 1px solid var(--bc-plan-choice-border);
      border-radius: 16px;
      background: var(--bc-plan-choice-bg);
      color: var(--bc-text);
      font: inherit;
      text-align: left;
      cursor: pointer;

      &.bc-plus-plans--card-on {
        padding: 15px 13px 14px;
        border: 2px solid var(--bc-plan-choice-on);
        background: var(--bc-plan-choice-on-bg);
      }

      &:focus-visible {
        outline: 2px solid var(--bc-plan-choice-on);
        outline-offset: 2px;
      }
    }

    .bc-plus-plans--compact .bc-plus-plans--card {
      min-height: 0;
      padding: 10px 14px 9px;

      &.bc-plus-plans--card-on {
        padding: 9px 13px 8px;
      }
    }

    .bc-plus-plans--pill {
      position: absolute;
      top: -11px;
      left: 50%;
      transform: translateX(-50%);
      height: 22px;
      padding: 0 10px;
      border-radius: 11px;
      font-size: 12px;
      line-height: 22px;
      font-weight: 600;
      white-space: nowrap;
    }

    .bc-plus-plans--pill-best {
      background: var(--bc-plan-choice-best);
      color: var(--bc-plan-choice-best-text);
    }

    .bc-plus-plans--pill-current {
      background: var(--bc-plan-choice-current);
      color: var(--bc-plan-choice-current-text);
    }

    .bc-plus-plans--radio {
      position: absolute;
      top: 12px;
      right: 12px;
      box-sizing: border-box;
      width: 20px;
      height: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2px solid var(--bc-plan-choice-radio);
      border-radius: 10px;
    }

    .bc-plus-plans--card-on .bc-plus-plans--radio {
      border-color: var(--bc-plan-choice-on);
    }

    .bc-plus-plans--compact .bc-plus-plans--radio {
      top: 10px;
    }

    .bc-plus-plans--dot {
      width: 10px;
      height: 10px;
      border-radius: 5px;
      background: var(--bc-plan-choice-on);
    }

    .bc-plus-plans--title {
      font-size: 15px;
      line-height: 20px;
      font-weight: 600;
    }

    .bc-plus-plans--price {
      margin-top: 8px;
      font-size: 22px;
      line-height: 28px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .bc-plus-plans--compact .bc-plus-plans--price {
      margin-top: 2px;
    }

    /* The usual price, struck through, above the Benthic Desktop buyers' price (task 2026-12-22-651). */
    .bc-plus-plans--was {
      margin-top: 6px;
      font-size: 14px;
      line-height: 18px;
      color: var(--bc-text-2);
      font-variant-numeric: tabular-nums;
      text-decoration: line-through;
    }

    .bc-plus-plans--compact .bc-plus-plans--was {
      margin-top: 2px;
    }

    .bc-plus-plans--price.bc-plus-plans--price-after {
      margin-top: 0;
    }

    .bc-plus-plans--discount {
      margin-top: 4px;
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-plus-plans--detail {
      margin-top: 2px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-plus-plans--compact .bc-plus-plans--detail {
      margin-top: 0;
    }

    .bc-plus-plans--under {
      display: flex;
      justify-content: center;
    }

    .bc-plus-plans--cancel,
    .bc-plus-plans--once {
      margin-top: 12px;
      font-size: 15px;
      line-height: 20px;
      text-align: center;
    }

    .bc-plus-plans--compact :is(.bc-plus-plans--cancel, .bc-plus-plans--once) {
      margin-top: 6px;
    }

    .bc-plus-plans--cancel {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--bc-release-ok);
    }

    .bc-plus-plans--once {
      color: var(--bc-text-2);
    }
  }
</style>
