<!-- SPDX-License-Identifier: GPL-2.0 -->
<script>
  // The time axis under the planner's profile (task 2026-12-04-496): a thin base line, a tick every 10 minutes and the minutes
  // under each tick; the first label is « 0 », the last one carries the unit.
  /** @type {{ axis: { left: number, text: string, edge: 'start'|'end'|'' }[] }} */
  let { axis } = $props();
</script>

<div class="bc-planner-axis" aria-hidden="true">
  {#each axis as tick, i (i)}
    <span class="bc-planner-axis--tick" style="left: {tick.left}%"></span>
    {#if tick.text}
      <span class="bc-planner-axis--label" class:bc-planner-axis--start={tick.edge === 'start'} class:bc-planner-axis--end={tick.edge === 'end'} style="left: {tick.left}%">{tick.text}</span>
    {/if}
  {/each}
</div>

<style>
  /* The drawing and its level labels (placed in % of it), above the axis. */
  :global(.bc-planner-axis--plot) {
    position: relative;
  }
  .bc-planner-axis {
    position: relative;
    height: 20px;
    border-top: 1px solid var(--bc-axis-line, #c9c7c1);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--bc-text-2);
  }
  .bc-planner-axis--tick {
    position: absolute;
    top: -1px;
    width: 1px;
    height: 4px;
    margin-left: -0.5px;
    background: var(--bc-axis-tick, #75787c);
  }
  .bc-planner-axis--label {
    position: absolute;
    top: 5px;
    line-height: 13px;
    white-space: nowrap;
    transform: translateX(-50%);
  }
  .bc-planner-axis--start {
    transform: none;
    margin-left: 3px;
  }
  .bc-planner-axis--end {
    transform: translateX(-100%);
    margin-left: -1px;
  }
</style>
