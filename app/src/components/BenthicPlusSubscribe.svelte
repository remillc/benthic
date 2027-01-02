<script>
  // @ts-check
  // The subscription block of Benthic+ on a tablet and an iPad (task 2026-12-07-533; mock-ups android-tablette-btplus-offre-paysage and
  // android-tablette-btplus-complet-paysage): the price, « S’abonner », « Déjà abonné ? Se connecter » and « Continuer sans abonnement »,
  // centred; no « Aucun compte n’est créé. » line (Christian, 9 December 2026). One component for the offer and the end of « Tout ce
  // qui est inclus ». The phones keep their own blocks (components/FirstLaunchBenthicPlus.svelte).
  // `plans` (the offer, task 2026-12-22-648; tablette-btplus-offre, android-tablette-btplus-offre-paysage): the two cards « Par an »
  // and « À vie » instead of the price, and the button follows the card. `current`: a yearly subscriber's « Voir les offres »: the
  // button is « C’est votre offre actuelle », disabled, until « À vie » is picked; no sign-in link, no « Continuer sans abonnement ».
  import Icon from './Icon.svelte';
  import BenthicPlusPlans from './BenthicPlusPlans.svelte';
  import BenthicPlusLegal from './BenthicPlusLegal.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * `price`: the store's price, else the offer's text. `onsignin`: « Se connecter », or null where the diver is already signed in
   * (right after a sign-in). `onrestore`: the App Store's « Restaurer les achats » on an iPad, with the renewal terms; null elsewhere.
   * `onsubscribe` gets the offer chosen ('yearly' without the cards). `discount`: the account owns Benthic Desktop, so the « À vie » card
   * shows Benthic+ for life at 30 % off (task 2026-12-22-651).
   * @type {{ price: string, onsubscribe: (plan: 'yearly'|'lifetime') => void, onsignin: (() => void)|null, onwithout: () => void, onrestore: (() => void)|null, plans?: boolean, current?: boolean, discount?: boolean }}
   */
  let { price, onsubscribe, onsignin, onwithout, onrestore, plans = false, current = false, discount = false } = $props();
  /** @type {'yearly'|'lifetime'} */
  let plan = $state('yearly');
  const chosen = $derived(plans ? plan : 'yearly');
  const isCurrent = $derived(current && chosen === 'yearly');
</script>

<div class="bc-plus-subscribe">
  {#if plans}
    <BenthicPlusPlans bind:plan {current} {discount} compact />
  {:else}
  <!-- Plain centred text, not a card (task 2026-11-19-295): the grey label is not tappable. -->
  <div class="bc-plus-subscribe--price">
    <span class="bc-plus-subscribe--label">{t('benthicPlus.offer.priceLabel')}</span>
    <span class="bc-plus-subscribe--amount-row">
      <span class="bc-plus-subscribe--amount">{price}</span>
      <span class="bc-plus-subscribe--per">{t('benthicPlus.offer.per')}</span>
    </span>
    <span class="bc-plus-subscribe--detail">{t('benthicPlus.offer.priceDetail')}</span>
    <span class="bc-plus-subscribe--cancel"><Icon name="check" size={18} weight={2.4} />{t('benthicPlus.offer.cancelAnytime')}</span>
  </div>
  {/if}
  <button type="button" class="bc-plus-subscribe--primary" class:bc-plus-subscribe--primary-plans={plans} disabled={isCurrent} onclick={() => onsubscribe(chosen)}>{t(isCurrent ? 'benthicPlus.plans.currentPlan' : chosen === 'lifetime' ? 'benthicPlus.plans.buyLifetime' : 'benthicPlus.offer.subscribe')}</button>
  {#if onsignin && !current}
    <p class="bc-plus-subscribe--already">{t('benthicPlus.offer.already')}&nbsp;<button type="button" class="bc-plus-subscribe--link" onclick={onsignin}>{t('benthicPlus.offer.signIn')}</button></p>
  {/if}
  {#if !current}<button type="button" class="bc-plus-subscribe--without" onclick={onwithout}>{t('benthicPlus.offer.without')}</button>{/if}
  {#if onrestore}
    <!-- App Store requirements (task 289): the renewal terms and « Restaurer les achats », as on the iPhone. -->
    <p class="bc-plus-subscribe--terms">{t(chosen === 'lifetime' ? 'benthicPlus.plans.termsLifetime' : 'benthicPlus.offer.termsPhone')} <button type="button" class="bc-plus-subscribe--terms-link" onclick={onrestore}>{t('benthicPlus.offer.restore')}</button><BenthicPlusLegal /></p>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-plus-subscribe {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      text-align: center;
    }

    .bc-plus-subscribe--price {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-top: 8px;
      color: var(--bc-text);
    }

    .bc-plus-subscribe--label {
      margin-bottom: 4px;
      font-size: 16px;
      line-height: 24px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-plus-subscribe--amount-row {
      display: flex;
      align-items: baseline;
      gap: 6px;
    }

    .bc-plus-subscribe--amount {
      font-size: 32px;
      line-height: 40px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .bc-plus-subscribe--per {
      font-size: 20px;
      line-height: 28px;
      font-weight: 500;
      color: var(--bc-text-2);
    }

    .bc-plus-subscribe--detail {
      margin-top: 4px;
      font-size: 17px;
      line-height: 24px;
      color: var(--bc-text-2);
    }

    .bc-plus-subscribe--cancel {
      margin-top: 12px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-release-ok);
    }

    /* 8 dp under the price, full width, 56 dp high. */
    .bc-plus-subscribe--primary {
      height: 56px;
      margin-top: 8px;
      border: none;
      border-radius: 28px;
      background: var(--bc-release-row-main);
      box-shadow: 0 2px 6px var(--bc-release-row-main-shadow);
      color: var(--bc-release-on-panel);
      font: inherit;
      font-size: 17px;
      font-weight: 600;
      cursor: pointer;

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-row-main-hover);
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }

      /* « C’est votre offre actuelle » (android-btplus-offres-abonne): grey, no shadow. */
      &:disabled {
        background: var(--bc-plan-choice-off-bg);
        box-shadow: none;
        color: var(--bc-plan-choice-off-text);
        cursor: default;
      }
    }

    /* With the two cards: 8 dp of room under the line that follows them, as the tablet mock-ups draw it. */
    .bc-plus-subscribe--primary-plans {
      margin-top: 8px;
    }

    /* « Déjà abonné ? Se connecter », right under « S’abonner », 44 dp high. */
    .bc-plus-subscribe--already {
      margin: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      font-size: 15px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-plus-subscribe--link {
      width: auto;
      margin: 0 -4px;
      padding: 14px 4px;
      border: none;
      background: none;
      color: var(--bc-release-link);
      font: inherit;
      font-weight: 500;
      text-decoration: underline;
      text-underline-offset: 2px;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        border-radius: 8px;
      }
    }

    .bc-plus-subscribe--without {
      align-self: center;
      width: auto;
      height: 44px;
      padding: 0 16px;
      border: none;
      border-radius: 22px;
      background: transparent;
      color: var(--bc-text-2);
      font: inherit;
      font-size: 15px;
      line-height: 20px;
      font-weight: 500;
      cursor: pointer;

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-hover);
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
      }
    }

    .bc-plus-subscribe--terms {
      margin: 8px 0 0;
      font-size: 13px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-plus-subscribe--terms-link {
      display: inline;
      width: auto;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-release-link);
      font: inherit;
      text-decoration: underline;
      cursor: pointer;
    }
  }
</style>
