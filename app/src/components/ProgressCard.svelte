<script>
  // @ts-check
  // <ProgressCard> (docs/ui-specification.md, « Import progress »): the progress card over every screen, 12 px from the
  // sides, above the bottom bar, at most 480 px wide. A short phase label and « Annuler », the bar (Android: the wavy
  // linear indicator; iPhone: the 8 pt bar), and under it <ProgressLine>: the count on the left, the time left on the
  // right. Drawn by the import of a file (FileImportProgress.svelte) and the .benthic export (FileExportProgress.svelte).
  import { theme } from 'framework7-svelte';
  import LinearWavyProgress from './LinearWavyProgress.svelte';
  import ProgressLine from './ProgressLine.svelte';

  /**
   * @type {{
   *   class?: string,
   *   group: string,
   *   phase: string,
   *   fraction: number,
   *   indeterminate: boolean,
   *   count: string,
   *   spoken: string,
   *   segment: number,
   *   cancel?: string,
   *   cancellable?: boolean,
   *   cancelling?: boolean,
   *   oncancel?: () => void,
   * }}
   * `group`: what the card is, for the screen reader. `count`: the text on the left of the line. `spoken`: what the
   * screen reader hears at the line (the time left is added by ProgressLine). `segment`: changes when the time left
   * starts again.
   */
  let { class: extra = '', group, phase, fraction, indeterminate, count, spoken, segment, cancel = '', cancellable = false, cancelling = false, oncancel } = $props();

  const percent = $derived(Math.round(fraction * 100));
</script>

<div class="bc-progress-card {extra}" role="group" aria-label={group}>
  <!-- Announced once per phase, not at each count (the line itself is read on demand). -->
  <span class="bc-sr-only" role="status">{phase}</span>
  <div class="bc-progress-card--head">
    <span class="bc-progress-card--phase">{phase}</span>
    {#if cancellable}
      <button type="button" class="bc-text-button bc-progress-card--cancel" disabled={cancelling} onclick={() => oncancel?.()}>{cancel}</button>
    {/if}
  </div>
  <div class="bc-progress-card--bar">
    {#if theme.ios}
      <div
        class="bc-progress-card--ios"
        class:bc-progress-card--indeterminate={indeterminate}
        role="progressbar"
        aria-label={phase}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={indeterminate ? undefined : percent}
      >
        <div class="bc-progress-card--fill" style:width={indeterminate ? undefined : `${percent}%`}></div>
      </div>
    {:else}
      <LinearWavyProgress value={fraction} {indeterminate} label={phase} />
    {/if}
  </div>
  <div class="bc-progress-card--line">
    {#if indeterminate}
      <span class="bc-progress-card--count">{count}</span>
    {:else}
      {#key segment}
        <ProgressLine done={Math.round(fraction * 1000)} total={1000} {count} label={spoken} />
      {/key}
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    /* A card over every screen, above the bottom bar and clear of the gesture bar; fixed, so nothing moves under it. */
    .bc-progress-card {
      position: fixed;
      z-index: 13000;
      left: 12px;
      right: 12px;
      bottom: calc(var(--f7-safe-area-bottom, 0px) + 88px);
      max-width: 480px;
      margin-inline: auto;
      padding: 12px 16px 14px;
      border-radius: 16px;
      background: var(--bc-surface-container-highest, var(--bc-surface));
      color: var(--bc-text);
      box-shadow: 0 2px 12px rgb(0 0 0 / 0.22);
      font-size: 14px;
      line-height: 20px;
    }

    .bc-progress-card--head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      height: 36px;
    }

    .bc-progress-card--phase {
      font-weight: 600;
    }

    .bc-progress-card--bar {
      margin-top: 4px;
    }

    .bc-progress-card--line {
      margin-top: 6px;
      color: var(--bc-text-2);
      height: 20px;
    }

    .bc-progress-card--ios {
      position: relative;
      height: 8px;
      border-radius: 4px;
      background: var(--bc-surface-2);
      overflow: hidden;
    }

    .bc-progress-card--fill {
      height: 100%;
      border-radius: inherit;
      background: var(--bc-action);
      transition: width 0.3s;
    }

    .bc-progress-card--indeterminate .bc-progress-card--fill {
      position: absolute;
      width: 40%;
      animation: bc-progress-card-slide 1.4s ease-in-out infinite;
    }

    @keyframes bc-progress-card-slide {
      from {
        left: -40%;
      }
      to {
        left: 100%;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-progress-card--fill {
        transition: none;
      }
    }
  }
</style>
