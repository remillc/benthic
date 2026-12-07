<script>
  // @ts-check
  // Star rating input, 0 to 5 as in Subsurface (0: not filled in). Tapping the
  // current value again clears it. A radio group for screen readers.
  // `size` and `step`: the star's size and the distance between two stars, when a mock-up draws them closer than the
  // usual 44/48 px touch targets (the trip's rating, task 2026-12-07-530: 32 px stars 36 px apart on Android and the desktop,
  // 26 px stars 28 px apart on iOS); each button stays at least 48 px high.
  /** @type {{ value: number, label: string, onchange: (value: number) => void, size?: number, step?: number }} */
  let { value, label, onchange, size = 26, step = 0 } = $props();
  const STAR = 'M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8 6.8 19.5l1-5.8-4.2-4.1 5.8-.8z';
</script>

<span class="bc-stars-input" class:bc-stars-input--stepped={!!step} style={step ? `--bc-stars-step: ${step}px` : undefined} role="radiogroup" aria-label={label}>
  {#each [1, 2, 3, 4, 5] as i (i)}
    <button
      type="button"
      role="radio"
      aria-checked={value === i}
      aria-label={String(i)}
      onclick={() => onchange(value === i ? 0 : i)}
    >
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={STAR} class:bc-stars-input--filled={i <= value} />
      </svg>
    </button>
  {/each}
</span>

<style>
  @layer bc.components {
    .bc-stars-input {
      display: inline-flex;
      gap: 0;
    }

    /* 44 px touch targets around 26 px stars. */
    button {
      width: 44px;
      height: 44px;
      padding: 0;
      border: none;
      background: none;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    /* Android: 48 dp touch targets (MD3). */
    :global(.md) button {
      width: 48px;
      height: 48px;
    }

    /* Closer stars: each button is one step wide (the touch targets meet). */
    .bc-stars-input--stepped button,
    :global(.md) .bc-stars-input--stepped button {
      width: var(--bc-stars-step);
      height: 48px;
    }

    path {
      fill: none;
      stroke: var(--bc-text);
      stroke-width: 1.6;
      stroke-linejoin: round;

      &.bc-stars-input--filled {
        fill: var(--bc-text);
      }
    }
  }
</style>
