<script>
  // @ts-check
  // « Notifications désactivées pour Benthic » (inbox task 2026-11-23-356, part 4): shown at the top of Réglages › Notifications when
  // the system refuses notifications for Benthic. A tertiary banner (what waits for the diver); its button opens the system's
  // notification settings for Benthic. Drawn as reglages-notifications-refusees-android and
  // ios-reglages-notifications-refusees.
  import { ios } from '../lib/layout.svelte.js';
  import { openNotificationSettings } from '../lib/push-notifications.svelte.js';
  import ExternalMark from './ExternalMark.svelte';
  import { t } from '../lib/i18n.js';
</script>

<!-- reglages-notifications-refusees-android: a tertiary card, the slashed bell, the button at the bottom right.
     ios-reglages-notifications-refusees: a white group, a shorter title, the action as a link line. -->
<div class="bc-notify-refused" class:bc-notify-refused--ios={ios} role="status">
  <div class="bc-notify-refused--top">
    <svg class="bc-notify-refused--icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0M4 4l16 16"></path></svg>
    <span class="bc-notify-refused--text">
      <span class="bc-notify-refused--title">{t(ios ? 'accountSync.push.refusedTitleIos' : 'accountSync.push.refusedTitle')}</span>
      <span class="bc-notify-refused--body">{t('accountSync.push.refusedText')}</span>
      {#if ios}<button type="button" class="bc-notify-refused--link" onclick={() => void openNotificationSettings()}>{t('accountSync.push.openIos')}<ExternalMark size={17} /></button>{/if}
    </span>
  </div>
  {#if !ios}
    <div class="bc-notify-refused--actions">
      <button type="button" class="bc-notify-refused--button" onclick={() => void openNotificationSettings()}>{t('accountSync.push.openAndroid')}<ExternalMark size={14} /></button>
    </div>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-notify-refused {
      margin: 8px 16px 0;
      padding: 16px;
      box-sizing: border-box;
      border-radius: 20px;
      background: var(--bc-tertiary-container);
      color: var(--bc-on-tertiary-container);
    }

    .bc-notify-refused--top {
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }

    .bc-notify-refused--icon {
      flex: none;
      width: 24px;
      height: 24px;
      fill: none;
      stroke: var(--bc-tertiary);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .bc-notify-refused--text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    .bc-notify-refused--title {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-notify-refused--body {
      font-size: 14px;
      line-height: 20px;
    }

    .bc-notify-refused--actions {
      margin-top: 12px;
      display: flex;
      justify-content: flex-end;
    }

    .bc-notify-refused--button {
      height: 40px;
      padding: 0 20px;
      border: none;
      border-radius: 20px;
      background: var(--bc-tertiary);
      color: var(--bc-on-tertiary);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }

    /* iPhone and iPad. */
    .bc-notify-refused--ios {
      margin: 16px 16px 0;
      padding: 12px 16px;
      border-radius: 10px;
      background: var(--bc-surface);
      color: var(--bc-text);

      .bc-notify-refused--text {
        gap: 2px;
      }

      .bc-notify-refused--title {
        font-size: 17px;
      }

      .bc-notify-refused--body {
        font-size: 15px;
        color: var(--bc-ios-secondary-label);
      }
    }

    .bc-notify-refused--link {
      margin-top: 6px;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 17px;
      cursor: pointer;
    }
  }
</style>
