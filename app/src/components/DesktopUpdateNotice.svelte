<script>
  // @ts-check
  // The notice « Mise à jour prête » of the desktop app (task 2026-12-08-558; mock-ups bureau-maj-avis*): the desktop
  // snackbar, bottom centre, 640 px wide, with two actions; it stays until the diver answers, once per downloaded version
  // (desktop/updates.cjs keeps the answer). « Plus tard » closes it (the update still installs when Benthic quits);
  // « Redémarrer maintenant » installs at once. Installed for all users on Windows: the text says an administrator will be
  // asked, and the button carries the shield.
  import { t } from '../lib/i18n.js';
  import { updateNotice } from '../lib/desktop-updates.js';
  import { updates, updateAction } from '../lib/desktop-updates.svelte.js';

  const notice = $derived(updateNotice(updates.state, t));
</script>

{#if notice}
  <div class="bc-update-notice" role="status">
    <span class="bc-update-notice--text">{notice.text}</span>
    <button type="button" class="bc-update-notice--action" onclick={() => updateAction('answerNotice')}>{notice.later}</button>
    <button type="button" class="bc-update-notice--action" onclick={() => updateAction('restart')}>
      {#if notice.shield}
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" /></svg>
      {/if}
      {notice.restart}
    </button>
  </div>
{/if}

<style>
  @layer bc.components {
    .bc-update-notice {
      position: fixed;
      left: 50%;
      bottom: 24px;
      z-index: 13600;
      transform: translateX(-50%);
      width: min(640px, calc(100% - 32px));
      box-sizing: border-box;
      min-height: 48px;
      padding: 8px 8px 8px 16px;
      border-radius: 8px;
      background: var(--bc-inverse-surface);
      color: var(--bc-inverse-on-surface);
      display: flex;
      align-items: center;
      gap: 8px;
      box-shadow: 0 3px 8px rgb(0 0 0 / 0.25);
    }

    .bc-update-notice--text {
      flex: 1;
      font-size: 14px;
      line-height: 20px;
    }

    .bc-update-notice--action {
      height: 40px;
      /* Framework7 makes every button as wide as its parent. */
      width: auto;
      white-space: nowrap;
      margin: 0;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
      color: var(--bc-inverse-primary);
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

      &:hover {
        background: rgb(from var(--bc-inverse-primary) r g b / 0.08);
      }
    }
  }
</style>
