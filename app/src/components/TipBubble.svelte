<script>
  // @ts-check
  // A tip (task 2026-12-26-680, mock-ups astuce-*, ios-astuce-*, ipad-astuce-*, android-tablette-astuce-*, bureau-astuce-*):
  // a dark blue bubble with an arrow toward its element, a light bulb, the text with its key words in bold, and an X.
  // Shown while `tipState.active` is `id`; drawn in <body> (position: fixed) so that no page transform moves it. It closes
  // with the X or with a touch or click anywhere else (that touch still does what it does), and then never comes back.
  import { onDestroy } from 'svelte';
  import MarkedText from './MarkedText.svelte';
  import { tipState, closeTip, onScreen } from '../lib/tips.svelte.js';
  import { layout } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';

  /**
   * `anchor`: the element the arrow points to. `x`: where the arrow points, in px from the anchor's left edge (its
   * middle by default). `y`: where the arrow's tip touches, as a share of the anchor's height from its top (1: its
   * bottom edge, the default); the bubble goes under that point, or above the anchor when there is no room under it.
   * `arrowAt`: on a tablet or a desktop, where the arrow stands in the bubble, in px from its left edge (60 by default;
   * the reminder tip's mock-ups put it further right).
   * @type {{ id: import('../lib/tips.js').TipId, anchor: HTMLElement|null|undefined, text: string, x?: number, y?: number, arrowAt?: number }}
   */
  let { id, anchor, text, x, y = 1, arrowAt = 60 } = $props();

  const open = $derived(tipState.active === id && !!anchor);
  /** @type {HTMLElement|null} */
  let bubble = $state(null);
  let place = $state({ top: 0, left: 0, width: 340, arrow: 60, below: true });
  /** Measured once at least: shown (a plain signal, so that the effect below does not depend on `place`). */
  let ready = $state(false);

  /** Margin to the window's edges; the arrow's own size. */
  const EDGE = 16;
  const GAP = 10;

  function measure() {
    if (!anchor || !bubble) return;
    // The anchor left the screen (another page, a sheet over it): the tip was seen, it closes.
    if (ready && !onScreen(anchor)) return closeTip(id);
    const r = anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const width = layout.phone ? vw - 2 * EDGE : 340;
    const ax = r.left + (x ?? r.width / 2);
    const left = layout.phone ? EDGE : Math.max(EDGE, Math.min(vw - width - EDGE, ax - arrowAt));
    const h = bubble.offsetHeight;
    const pointY = r.top + r.height * y;
    const below = pointY + GAP + h <= vh - EDGE || r.top - GAP - h < EDGE;
    const top = below ? pointY + GAP : r.top - GAP - h;
    const arrow = Math.max(16, Math.min(width - 32, ax - left - 8));
    place = { top, left, width, arrow, below };
    ready = true;
  }

  let frame = 0;
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  }

  /** A touch or click anywhere but the X closes it; the touch goes on to what it was for. @param {PointerEvent} e */
  function outside(e) {
    if (bubble && e.target instanceof Node && bubble.contains(e.target)) return;
    closeTip(id);
  }

  /** @param {HTMLElement} node */
  function portal(node) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }

  $effect(() => {
    if (!open) return;
    ready = false;
    schedule();
    // A second measure once the fonts and the page transition have settled.
    const late = setTimeout(schedule, 450);
    // A page change moves no scroll and no size: checked twice a second.
    const watch = setInterval(schedule, 500);
    window.addEventListener('resize', schedule);
    document.addEventListener('scroll', schedule, true);
    document.addEventListener('pointerdown', outside, true);
    return () => {
      clearTimeout(late);
      clearInterval(watch);
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('scroll', schedule, true);
      document.removeEventListener('pointerdown', outside, true);
    };
  });

  // The screen leaves with its tip showing: it counts as seen.
  onDestroy(() => {
    if (tipState.active === id) closeTip(id);
  });
</script>

{#if open}
  <div
    use:portal
    bind:this={bubble}
    class="bc-tip-bubble"
    class:bc-tip-bubble--above={!place.below}
    class:bc-tip-bubble--ready={ready}
    role="status"
    aria-label={t('tips.label')}
    data-tip={id}
    style:top="{place.top}px"
    style:left="{place.left}px"
    style:width="{place.width}px"
  >
    <span class="bc-tip-bubble--arrow" style:left="{place.arrow}px" aria-hidden="true"></span>
    <div class="bc-tip-bubble--body">
      <svg class="bc-tip-bubble--bulb" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"
        ><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"></path></svg
      >
      <p class="bc-tip-bubble--text"><MarkedText {text} /></p>
      <button type="button" class="bc-tip-bubble--close" aria-label={t('tips.close')} onclick={() => closeTip(id)}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>
      </button>
    </div>
  </div>
{/if}

<style>
  @layer bc.components {
    .bc-tip-bubble {
      position: fixed;
      z-index: 9001;
      box-sizing: border-box;
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--bc-tip-background);
      color: var(--bc-tip-text);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);
      visibility: hidden;
      /* Touches go through the bubble (they close it, lib/tips: a touch anywhere else), except on its X. */
      pointer-events: none;

      &.bc-tip-bubble--ready {
        visibility: visible;
      }
    }

    .bc-tip-bubble--arrow {
      position: absolute;
      top: -7px;
      width: 16px;
      height: 16px;
      background: var(--bc-tip-background);
      transform: rotate(45deg);
      border-radius: 3px;

      .bc-tip-bubble--above & {
        top: auto;
        bottom: -7px;
      }
    }

    .bc-tip-bubble--body {
      position: relative;
      display: flex;
      gap: 10px;
      align-items: flex-start;
    }

    .bc-tip-bubble--bulb {
      display: block;
      flex: none;
      margin-top: 1px;
      fill: none;
      stroke: var(--bc-tip-icon);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-tip-bubble--text {
      margin: 0;
      padding-right: 30px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-tip-text);

      :global(b) {
        font-weight: 700;
        color: var(--bc-tip-text);
      }
    }

    .bc-tip-bubble--close {
      position: absolute;
      top: -12px;
      right: -14px;
      width: 44px;
      height: 44px;
      border: none;
      background: transparent;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      pointer-events: auto;

      svg {
        display: block;
        fill: none;
        stroke: var(--bc-tip-text);
        stroke-width: 2.2;
        stroke-linecap: round;
      }
    }
  }
</style>
