<script>
  // @ts-check
  // The version line of the desktop « À propos » (task 2026-12-08-558; mock-ups bureau-maj-apropos-*): a white card under
  // « Benthic, Version … », one state at a time (up to date, checking, downloading, ready, failed). Nothing in a store
  // package nor in a development build (lib/desktop-updates.svelte.js: status 'off').
  import { t, currentLocale } from '../lib/i18n.js';
  import { updateLine } from '../lib/desktop-updates.js';
  import { updates, updateAction } from '../lib/desktop-updates.svelte.js';

  /** The clock of « il y a … », moved on every 30 s while the dialog is open. */
  let now = $state(Date.now());
  $effect(() => {
    const id = setInterval(() => (now = Date.now()), 30000);
    return () => clearInterval(id);
  });

  const line = $derived(updateLine(updates.state, { t, now, locale: currentLocale() }));
</script>

{#if line}
  <div class="bc-update-line bc-update-line--{line.kind}" role="status">
    <span class="bc-update-line--disc" aria-hidden="true">
      {#if line.kind === 'current'}
        <svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      {:else if line.kind === 'checking'}
        <svg class="bc-update-line--spinner" width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 8 8" /></svg>
      {:else if line.kind === 'downloading'}
        <svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 4v11m-4-4l4 4 4-4 M5 20h14" /></svg>
      {:else if line.kind === 'ready'}
        <svg width="22" height="22" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7 M20 4v7h-7" /></svg>
      {:else}
        <svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 7v6 M12 16.5v.5 M12 3l9.5 17h-19z" /></svg>
      {/if}
    </span>
    <span class="bc-update-line--body">
      <span class="bc-update-line--title">{line.title}</span>
      {#if line.text}<span class="bc-update-line--text">{line.text}</span>{/if}
      {#if line.progress !== null}
        <span class="bc-update-line--bar" aria-hidden="true"><span style:width="{line.progress}%"></span></span>
      {/if}
    </span>
    {#if line.action}
      {@const action = line.action}
      <button type="button" class="bc-update-line--action bc-update-line--action-{action.style}" onclick={() => updateAction(action.op)}>
        {#if action.shield}
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" /></svg>
        {/if}
        {action.label}
      </button>
    {/if}
  </div>
{/if}

<style>
  @layer bc.components {
    .bc-update-line {
      margin: 16px 16px 0;
      padding: 12px 12px 12px 16px;
      border-radius: 12px;
      background: var(--bc-surface);
      display: flex;
      align-items: center;
      gap: 14px;
      text-align: start;
    }

    .bc-update-line--disc {
      width: 40px;
      height: 40px;
      flex: none;
      border-radius: 20px;
      display: flex;
      align-items: center;
      justify-content: center;

      svg {
        fill: none;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-update-line--current .bc-update-line--disc {
      background: var(--bc-update-current-disc);
      stroke: var(--bc-update-current-icon);
    }

    .bc-update-line--checking .bc-update-line--disc {
      background: var(--bc-update-progress-disc);

      svg {
        stroke-width: 2.4;
      }

      circle {
        stroke: var(--bc-update-spinner-track);
      }

      path {
        stroke: var(--bc-update-progress-icon);
      }
    }

    .bc-update-line--spinner {
      animation: bc-update-spin 1s linear infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    }

    @keyframes bc-update-spin {
      to {
        transform: rotate(360deg);
      }
    }

    .bc-update-line--downloading .bc-update-line--disc {
      background: var(--bc-update-progress-disc);
      stroke: var(--bc-update-download-icon);
    }

    .bc-update-line--ready .bc-update-line--disc {
      background: var(--bc-update-ready-disc);
      stroke: var(--bc-update-ready-icon);
    }

    .bc-update-line--failed .bc-update-line--disc {
      background: var(--bc-update-failed-disc);
      stroke: var(--bc-update-failed-icon);
    }

    .bc-update-line--body {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-update-line--title {
      font-size: 16px;
      line-height: 21px;
      color: var(--bc-text);
    }

    .bc-update-line--text {
      font-size: 13px;
      line-height: 17px;
      color: var(--bc-text-2);
    }

    .bc-update-line--bar {
      margin-top: 6px;
      height: 4px;
      border-radius: 2px;
      background: var(--bc-update-bar-track);
      overflow: hidden;
      display: block;

      span {
        display: block;
        height: 100%;
        border-radius: 2px;
        background: var(--bc-update-bar-fill);
        transition: width 300ms linear;
      }
    }

    .bc-update-line--action {
      height: 40px;
      /* Framework7 makes every button as wide as its parent. */
      width: auto;
      white-space: nowrap;
      margin: 0;
      border: none;
      border-radius: 20px;
      padding: 0 20px;
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;

      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-update-line--action-text {
      padding: 0 12px;
      background: none;
      color: var(--bc-dialog-link);
      font-size: 14px;
      line-height: normal;
    }

    .bc-update-line--action-filled {
      background: var(--bc-primary);
      color: var(--bc-on-primary);
    }

    .bc-update-line--action-tonal {
      background: var(--bc-primary-container);
      color: var(--bc-on-primary-container);
    }
  }
</style>
