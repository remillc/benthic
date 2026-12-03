<script>
  // @ts-check
  // The suggested weight (tasks 2026-11-13-99, 2026-11-26-403 and 2026-12-02-477, lib/weight-suggestion.js holds the rule): an amber
  // banner at the top of the « Lest » card, « Suggestion : 18 lb » over « Comme le 2013-02-02 », « Utiliser » and a close button.
  // The Android phone, the Android tablet, the iPhone and the desktop draw the phone's banner (mock-ups detail-onglets-equipement-android,
  // android-tablette-detail-onglet-equipement-lest-paysage, ios-detail-onglets-lest, bureau-carnet-onglet-equipement-lest); `ios`
  // draws it as the first row of the iPad's Lest group (tablette-plongee-equipement-lest): iOS sizes (17 / 13 pt), « Utiliser » as an
  // amber capsule and a ×.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   suggestion: { weight: string, date: string },
   *   ios?: boolean,
   *   onuse: () => void,
   *   ondismiss: () => void,
   * }}
   */
  let { suggestion, ios = false, onuse, ondismiss } = $props();
</script>

<div class="bc-weight-suggestion" class:bc-weight-suggestion--ios={ios} role="group" aria-label={t('edit.weightSuggestionLabel', suggestion)}>
  <span class="bc-weight-suggestion--icon"><Icon name="lightbulb" size={ios ? 22 : 24} /></span>
  <span class="bc-weight-suggestion--texts">
    <span class="bc-weight-suggestion--title">{t('edit.weightSuggestion', suggestion)}</span>
    <span class="bc-weight-suggestion--from">{t('edit.weightSuggestionFrom', suggestion)}</span>
  </span>
  <button type="button" class="bc-weight-suggestion--use" onclick={onuse}>{t('edit.weightUse')}</button>
  <button type="button" class="bc-weight-suggestion--close" aria-label={t('desktopDetail.weightSuggestionClose')} onclick={ondismiss}>
    {#if ios}<span aria-hidden="true">×</span>{:else}<Icon name="close" size={20} />{/if}
  </button>
</div>

<style>
  @layer bc.components {
    /* Amber, 12 dp corners, the light bulb, two lines, « Utiliser » and a close button (mock-up detail-onglets-equipement-android). */
    .bc-weight-suggestion {
      padding: 12px 8px 12px 16px;
      border-radius: 12px;
      background: var(--bc-tertiary-container);
      color: var(--bc-on-tertiary-container);
      display: flex;
      align-items: center;
      gap: 8px;

      /* The iPad's first row of the Lest group: no corners of its own (the group clips them), iOS sizes. */
      &.bc-weight-suggestion--ios {
        padding: 10px 12px 10px 16px;
        border-radius: 0;
        gap: 10px;
      }
    }

    .bc-weight-suggestion--icon {
      flex: none;
      display: flex;
      color: var(--bc-tertiary);

      .bc-weight-suggestion--ios & {
        color: var(--bc-tertiary-text);
      }
    }

    .bc-weight-suggestion--texts {
      flex: 1;
      min-width: 0;

      .bc-weight-suggestion--ios & {
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
    }

    .bc-weight-suggestion--title {
      display: block;
      font-size: 16px;
      font-weight: 600;

      .bc-weight-suggestion--ios & {
        font-size: 17px;
        line-height: 22px;
      }
    }

    .bc-weight-suggestion--from {
      display: block;
      font-size: 13px;
      line-height: 18px;
    }

    /* Framework7 stretches buttons to the full width (an unlayered rule): the sizes are set here. */
    .bc-weight-suggestion--use {
      width: auto;
      flex: none;
      height: 40px;
      padding: 0 16px;
      border: none;
      border-radius: 20px;
      background: var(--bc-tertiary);
      color: var(--bc-on-tertiary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;

      .bc-weight-suggestion--ios & {
        height: 32px;
        padding: 0 14px;
        border-radius: 16px;
        font-size: 15px;
        font-weight: 600;
      }
    }

    .bc-weight-suggestion--close {
      width: 40px;
      flex: none;
      height: 40px;
      margin-inline-end: -4px;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: transparent;
      color: var(--bc-on-tertiary-container);
      display: flex;
      align-items: center;
      justify-content: center;

      .bc-weight-suggestion--ios & {
        width: 28px;
        height: 28px;
        margin-inline-end: 0;
        border-radius: 14px;
        font: inherit;
        font-size: 20px;
        line-height: 1;
      }
    }
  }
</style>
