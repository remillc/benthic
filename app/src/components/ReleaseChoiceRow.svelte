<script>
  // @ts-check
  // A choice row of the release edition's first launch (task 2026-11-15-218; mock-ups
  // docs/mockups/android-tablette-premier-lancement-production-*.dc.html): a 48 dp tonal icon tile, a title,
  // a help line and a chevron. `main` is the filled row (the first choice of a list). No radio button.
  import Icon from './Icon.svelte';
  import BenthicPlusChip from './BenthicPlusChip.svelte';
  import ExternalMark from './ExternalMark.svelte';

  /**
   * @type {{
   *   icon: string,
   *   title: string,
   *   help?: string,
   *   main?: boolean,
   *   compact?: boolean,
   *   prominent?: boolean,
   *   dense?: boolean,
   *   plus?: boolean,
   *   plusLabel?: string,
   *   disabled?: boolean,
   *   dimmed?: boolean,
   *   href?: string,
   *   trailing?: 'chevron'|'none',
   *   class?: string,
   *   onclick?: () => void,
   * }}
   * `href`: a page outside Benthic (task 2026-12-03-483, « Acheter Benthic Desktop »): the row is a link, with the « Ouvre une autre
   * app » mark in place of the chevron. `dimmed`: shown but inactive (the activation screen offline); `trailing: 'none'`: no chevron
   * (a row that only tells, « Renouveler Benthic+ » on the phone or tablet). `plusLabel`: the chip's text when it is not « Benthic+ »
   * (« Abonnement Benthic+ » on « Se connecter », task 2026-12-07-538).
   */
  let { icon, title, help = '', main = false, compact = false, prominent = false, dense = false, plus = false, plusLabel = '', disabled = false, dimmed = false, href = '', trailing = 'chevron', class: extra = '', onclick } = $props();
</script>

{#snippet content()}
  <span class="bc-release-row--tile"><Icon name={/** @type {any} */ (icon)} size={24} /></span>
  <span class="bc-release-row--text">
    {#if plus}<span class="bc-release-row--plus"><BenthicPlusChip label={plusLabel} /></span>{/if}
    <span class="bc-release-row--title">{title}</span>
    {#if help}<span class="bc-release-row--help">{help}</span>{/if}
  </span>
  {#if href}
    <span class="bc-release-row--chevron"><ExternalMark size={20} row /></span>
  {:else if trailing === 'chevron'}
    <span class="bc-release-row--chevron"><Icon name="chevron" size={20} weight={2} /></span>
  {/if}
{/snippet}

{#if href && !dimmed && !disabled}
  <a class="bc-release-row external {extra}" class:bc-release-row--main={main} class:bc-release-row--compact={compact} class:bc-release-row--prominent={prominent} class:bc-release-row--dense={dense} {href} target="_blank" rel="noopener noreferrer" {onclick}>{@render content()}</a>
{:else}
  <button type="button" class="bc-release-row {extra}" class:bc-release-row--main={main} class:bc-release-row--compact={compact} class:bc-release-row--prominent={prominent} class:bc-release-row--dense={dense} class:bc-release-row--dimmed={dimmed} class:bc-release-row--static={trailing === 'none' && !href && !onclick} disabled={disabled || dimmed} aria-disabled={dimmed || undefined} {onclick}>{@render content()}</button>
{/if}

<style>
  @layer bc.components {
    .bc-release-row {
      box-sizing: border-box;
      width: 100%;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 16px;
      border: 1px solid var(--bc-surface-container-highest);
      border-radius: 24px;
      background: var(--bc-surface);
      box-shadow: 0 1px 2px var(--bc-release-row-shadow);
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
      transition:
        transform 0.15s,
        box-shadow 0.15s,
        background-color 0.15s;

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }

      &:disabled {
        cursor: default;
        opacity: 0.6;
      }

      /* A link row (« Acheter Benthic Desktop »): the row's look, not a link's. */
      text-decoration: none;

      @media (hover: hover) {
        &:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px var(--bc-release-row-shadow-hover);
          background: var(--bc-surface-2);
        }
      }
    }

    /* Shown but inactive (bureau-activation-hors-ligne.dc.html: 45 %). */
    .bc-release-row--dimmed:disabled {
      opacity: 0.45;
    }

    /* A row that only tells (no chevron, nothing to open): no hover lift. */
    .bc-release-row--static {
      cursor: default;
      pointer-events: none;
    }

    .bc-release-row--main {
      border: none;
      background: var(--bc-release-row-main);
      box-shadow: 0 6px 18px var(--bc-release-row-main-shadow);
      color: var(--bc-release-on-panel);

      @media (hover: hover) {
        &:hover:not(:disabled) {
          background: var(--bc-release-row-main-hover);
          box-shadow: 0 8px 22px var(--bc-release-row-main-shadow);
        }
      }

      .bc-release-row--tile {
        background: var(--bc-release-main-tile);
        color: var(--bc-release-on-panel);
      }

      .bc-release-row--help,
      .bc-release-row--chevron {
        color: var(--bc-release-on-main-soft);
      }
    }

    /* Compact (the recent logbooks screen, task 2026-11-16-241): a 40 dp tile and 10 dp above and below. */
    .bc-release-row--compact {
      padding-block: 10px;

      .bc-release-row--tile {
        width: 40px;
        height: 40px;
        border-radius: 12px;
      }
    }

    /* Android phone, first step (mock-up android-premier-lancement-production): 12 dp above and below, so that the
       three choices, the chip and the text buttons fit. */
    .bc-release-row--dense {
      padding-block: 12px;
    }

    .bc-release-row--plus {
      display: flex;
      margin-bottom: 4px;
    }

    .bc-release-row--tile {
      flex: none;
      width: 48px;
      height: 48px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-release-tile);
      color: var(--bc-release-tile-icon);
    }

    .bc-release-row--text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-release-row--title {
      font-size: 17px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-release-row--help {
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-release-row--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    /* Tablet and desktop (task 2026-11-17-264): bigger choices on every step, 24 sp titles on two lines when they are
       long. « Se connecter » stands out on the first step: 20 dp padding, 28 dp corners, a 56 dp tile with 18 dp
       corners and a 16 sp sub-line. */
    @media (min-width: 768px) {
      .bc-release-row--title {
        font-size: 24px;
        line-height: 30px;
      }

      .bc-release-row--prominent {
        padding: 20px;
        border-radius: 28px;

        .bc-release-row--tile {
          width: 56px;
          height: 56px;
          border-radius: 18px;
        }

        .bc-release-row--help {
          font-size: 16px;
          line-height: 22px;
        }
      }
    }

    /* A small tablet in landscape (to-do #32): 20 sp titles and 12 dp above and below, so that the first step does not scroll. */
    @media (orientation: landscape) and (min-width: 768px) and (min-height: 500px) and (max-height: 699.98px) {
      :global(html:not(.bc-desktop-app)) {
        .bc-release-row {
          padding-block: 12px;
        }

        .bc-release-row--title {
          font-size: 20px;
          line-height: 26px;
        }
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-release-row {
        transition: none;
      }
    }
  }
</style>
