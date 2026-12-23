<script>
  // @ts-check
  // The « Benthic+ » chip (task 2026-11-17-265; mock-ups docs/mockups-release/android-odplus-*.dc.html and
  // android-serveur-telechargement.dc.html): a small frosted pill with the Benthic+ mark, shown on the blue band
  // above the title of the screens that belong to the subscription. `onLight` is the same chip on a light page.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  // `strong`: the blue gradient pill of « Découvrir Benthic+ » on the desktop (task 2026-12-04-493, bureau-decouvrir-btplus*.dc.html).
  // `sparkle`: the tablet offer's panel (task 2026-12-07-533, android-tablette-btplus-offre-paysage): the four-pointed star, 14 dp, 12 dp after the text.
  // `star`: the four-pointed star in place of the mark (the document's move to Benthic+, bureau-transfert-*).
  // `ios`: the iPhone free account sheet (ios-compte-gratuit.dc.html): « + Benthic+ », 18 pt high, bold.
  // `onBand`: the white chip on Android's blue Profile header (task 2026-12-23-660, profil-accueil-android), ink of the avatar.
  /** @type {{ onLight?: boolean, onSheet?: boolean, onBand?: boolean, label?: string, large?: boolean, strong?: boolean, ios?: boolean, sparkle?: boolean, star?: boolean }} */
  let { onLight = false, onSheet = false, onBand = false, label = '', large = false, strong = false, ios = false, sparkle = false, star = false } = $props();
</script>

<span class="bc-plus-chip" class:bc-plus-chip--on-band={onBand} class:bc-plus-chip--on-light={onLight} class:bc-plus-chip--on-sheet={onSheet} class:bc-plus-chip--large={large} class:bc-plus-chip--strong={strong} class:bc-plus-chip--ios={ios} class:bc-plus-chip--sparkle={sparkle}>
  {#if sparkle}
    <svg class="bc-plus-chip--star" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" fill="currentColor" /></svg>
  {:else if strong || star}
    <svg class="bc-plus-chip--star" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" fill="currentColor" /></svg>
  {:else if ios}
    <span aria-hidden="true">+</span>
  {:else}
    <Icon name="plusMark" size={large ? 14 : 12} weight={2.2} />
  {/if}{label || t('benthicPlus.chip')}
</span>

<style>
  @layer bc.components {
    .bc-plus-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 24px;
      padding: 0 10px 0 8px;
      border-radius: 12px;
      background: var(--bc-plus-chip);
      color: var(--bc-release-on-panel);
      font-size: 12px;
      line-height: 16px;
      font-weight: 600;
      white-space: nowrap;
    }

    /* The offer's header (task 2026-11-19-295): 28 dp high, 14/20, 8 dp between the mark and the text. */
    .bc-plus-chip--large {
      gap: 8px;
      height: 28px;
      border-radius: 14px;
      font-size: 14px;
      line-height: 20px;
    }

    /* The account sheet and « Gérer le compte »: the pale blue chip of their mock-ups (task 2026-11-18-281). */
    .bc-plus-chip--on-sheet {
      background: var(--bc-account-chip);
      color: var(--bc-account-chip-ink);
    }

    .bc-plus-chip--ios {
      gap: 3px;
      height: 18px;
      padding: 0 7px;
      border-radius: 9px;
      font-weight: 700;
    }

    /* 28 dp high, 13 dp bold white text on the blue gradient, the mark 6 dp from the text. */
    .bc-plus-chip--strong {
      gap: 6px;
      height: 28px;
      padding: 0 12px 0 9px;
      border-radius: 14px;
      background: var(--bc-discover-pill);
      color: var(--bc-discover-on-pill);
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.3px;
    }

    /* The tablet offer's panel: the large chip, 12 dp after the text. */
    .bc-plus-chip--sparkle {
      padding: 0 12px 0 8px;
    }

    .bc-plus-chip--star {
      flex: none;
    }

    .bc-plus-chip--on-light {
      background: var(--bc-release-note);
      color: var(--bc-release-chip-text);
    }

    .bc-plus-chip--on-band {
      background: var(--bc-band-control);
      color: var(--bc-nav-avatar-ink);
    }
  }
</style>
