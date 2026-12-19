<script>
  // @ts-check
  // A card or a page full screen (task 2026-11-19-309, docs/mockups/doc-plein-ecran-android.dc.html): the image large on the
  // viewer's dark ground, its title and line on top, the brightness at maximum while it is open (the plugin's
  // `keepScreenAwake`, the same as the QR sending screen), and a touch on the card shows the next side (the back of a
  // card, the next page).
  // The image fills the space under the title, with a small margin; in portrait a card wider than tall is turned a
  // quarter, as on the board, so its long side runs along the screen. The viewer is moved to the end of <body>: inside
  // the page it stayed under the app's bars (the phone turned to landscape showed the navigation over it).
  // A swipe left or right shows the next or the previous side, as a tap does: the card turns with the finger and
  // turns over towards where the finger went (lib/swipe.js, lib/card-flip.js; the arrow keys do the same).
  import { onDestroy, onMount, tick } from 'svelte';
  import { BenthicCore } from 'benthic-core';
  import Icon from './Icon.svelte';
  import { horizontalSwipe, settle, swipeGoesThrough } from '../lib/swipe.js';
  import { flipCard, cardTurn } from '../lib/card-flip.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   images: { url: string, label: string }[],
   *   title: string,
   *   line?: string,
   *   start?: number,
   *   onclose: () => void,
   * }}
   */
  let { images, title, line = '', start = 0, onclose } = $props();

  let index = $state(0);
  const current = $derived(images[index] ?? images[0]);

  /** The space for the image (its box less the margin) and the image's own size, once loaded. */
  let boxWidth = $state(0);
  let boxHeight = $state(0);
  let natural = $state({ width: 0, height: 0 });
  /** Turned a quarter: a landscape image in a portrait space. */
  const turned = $derived(natural.width > natural.height && boxHeight > boxWidth);
  /** The drawn size, before the turn: as large as the space allows, its ratio kept. */
  const size = $derived.by(() => {
    if (!natural.width || !natural.height || !boxWidth || !boxHeight) return null;
    const [w, h] = turned ? [boxHeight, boxWidth] : [boxWidth, boxHeight];
    const scale = Math.min(w / natural.width, h / natural.height);
    return { width: Math.floor(natural.width * scale), height: Math.floor(natural.height * scale) };
  });

  /** @param {Event} e */
  function loaded(e) {
    const img = /** @type {HTMLImageElement} */ (e.currentTarget);
    natural = { width: img.naturalWidth, height: img.naturalHeight };
  }

  /** @param {HTMLElement} node */
  function portal(node) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }

  onMount(() => {
    index = start;
    BenthicCore.keepScreenAwake({ on: true }).catch(() => {});
  });
  onDestroy(() => {
    BenthicCore.keepScreenAwake({ on: false }).catch(() => {});
  });

  /** The space that turns over, the angle it follows the finger at, and the transition that settles it. @type {HTMLElement|undefined} */
  let card = $state();
  let angle = $state(0);
  let transition = $state('none');
  let flipping = false;

  /**
   * Shows the next (`step` 1) or the previous (-1) side, the card turned over towards the finger's way.
   * @param {1|-1} step
   * @param {number} [from] the angle the card already has
   */
  async function turnTo(step, from = 0) {
    if (images.length < 2 || flipping) return;
    flipping = true;
    transition = 'none';
    try {
      await flipCard(card, step === 1 ? -1 : 1, async () => {
        angle = 0;
        index = (index + (step === 1 ? 1 : images.length - 1)) % images.length;
        await tick();
        await card?.querySelector('img')?.decode?.().catch(() => {});
      }, from);
    } finally {
      angle = 0;
      flipping = false;
    }
  }

  const next = () => turnTo(1);

  /** @param {HTMLElement} node */
  function swipe(node) {
    horizontalSwipe(node, {
      accept: () => images.length > 1 && !flipping,
      move(dx) {
        transition = 'none';
        const width = node.clientWidth || innerWidth;
        angle = Math.max(-90, Math.min(90, (dx / width) * 180));
      },
      end(dx, velocity) {
        const width = node.clientWidth || innerWidth;
        if (swipeGoesThrough(dx, velocity, width)) {
          // A swipe left turns the card over to the left and shows the next side; right, the previous one.
          turnTo(dx < 0 ? 1 : -1, angle);
          return;
        }
        const { easing, ms } = settle(angle, 0, 0);
        transition = ms ? `transform ${ms}ms ${easing}` : 'none';
        angle = 0;
      },
      cancel() {
        transition = 'none';
        angle = 0;
      },
    });
  }

  /** @param {KeyboardEvent} e */
  function key(e) {
    if (e.key === 'Escape') onclose();
    else if (e.key === 'ArrowRight') turnTo(1);
    else if (e.key === 'ArrowLeft') turnTo(-1);
  }
</script>

<svelte:window onkeydown={key} />

<div class="bc-doc-full" use:portal role="dialog" aria-modal="true" aria-label={title}>
  <div class="bc-doc-full--top">
    <span class="bc-doc-full--texts">
      <span class="bc-doc-full--title">{title}</span>
      {#if line}<span class="bc-doc-full--line">{line}</span>{/if}
    </span>
    <button type="button" class="bc-doc-full--close" onclick={onclose} aria-label={t('docs.full.close')}><Icon name="close" /></button>
  </div>
  <button type="button" class="bc-doc-full--image" use:swipe onclick={next} aria-label={current?.label}>
    <span
      class="bc-doc-full--space"
      bind:clientWidth={boxWidth}
      bind:clientHeight={boxHeight}
      bind:this={card}
      style:transform={angle ? cardTurn(angle) : null}
      style:transition
    >
      {#if current}
        <img
          src={current.url}
          alt={current.label}
          onload={loaded}
          class:bc-doc-full--turned={turned}
          class:bc-doc-full--sizing={!size}
          style:width={size ? `${size.width}px` : null}
          style:height={size ? `${size.height}px` : null}
        />
      {/if}
    </span>
  </button>
  <p class="bc-doc-full--hint">{images.length > 1 ? t('docs.full.hint') : t('docs.full.hintOne')}</p>
</div>

<style>
  @layer bc.components {
    .bc-doc-full {
      position: fixed;
      inset: var(--bc-menu-bar-h) 0 0;
      z-index: 20000;
      display: flex;
      flex-direction: column;
      background: var(--bc-viewer);
      color: var(--bc-viewer-on);
    }

    .bc-doc-full--top {
      padding: calc(12px + var(--bc-safe-top, 0px)) 8px 8px max(20px, var(--bc-window-buttons-width));
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }

    .bc-doc-full--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-doc-full--title {
      font-size: 18px;
      line-height: 24px;
      font-weight: 600;
    }

    .bc-doc-full--line {
      font-size: 14px;
      line-height: 20px;
      opacity: 0.8;
    }

    .bc-doc-full--close {
      flex: none;
      width: 48px;
      height: 48px;
      border: none;
      border-radius: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-viewer-control);
      color: var(--bc-viewer-on);
    }

    .bc-doc-full--image {
      flex: 1;
      min-height: 0;
      padding: 8px 16px;
      border: none;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
    }

    /* The image's space: centred in it, rotated about its centre when turned. */
    .bc-doc-full--space {
      position: relative;
      width: 100%;
      height: 100%;
      & img {
        position: absolute;
        left: 50%;
        top: 50%;
        max-width: none;
        border-radius: 12px;
        object-fit: contain;
        translate: -50% -50%;
      }
    }
    .bc-doc-full--space img.bc-doc-full--sizing {
      visibility: hidden;
    }
    .bc-doc-full--space img.bc-doc-full--turned {
      rotate: 90deg;
    }

    .bc-doc-full--hint {
      margin: 0;
      padding: 8px 24px calc(16px + var(--bc-safe-bottom, 0px));
      text-align: center;
      font-size: 13px;
      line-height: 18px;
      opacity: 0.8;
    }
  }
</style>
