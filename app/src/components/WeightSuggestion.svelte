<script>
  // @ts-check
  // The suggested weight (tasks 2026-11-13-99, 2026-11-26-403 and 2026-12-02-477, lib/weight-suggestion.js holds the rule): an amber
  // banner at the top of the « Lest » card, « Suggestion : 18 lb » over « Comme le 2013-02-02 », « Utiliser » and a close button.
  // The Android phone, the Android tablet and the desktop draw the phone's banner (mock-ups detail-onglets-equipement-android,
  // android-tablette-detail-onglet-equipement-lest-paysage, bureau-carnet-onglet-equipement-lest); `ios` draws the iOS row, in the
  // iPhone's Lest card and as the first row of the iPad's Lest group (tablette-plongee-equipement-lest; Christian, 3 December 2026):
  // iOS sizes (17 / 13 pt), « Utiliser » as an amber capsule and a ×. « Suggestion : 5,4 kg » stays on one line: the texts
  // keep their width and the button gives up its padding first.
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

      /* iOS sizes; in the iPad's group the corners are the group's (dive-reading.css). */
      &.bc-weight-suggestion--ios {
        padding: 10px 12px 10px 16px;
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
      flex: 1 0 auto;

      .bc-weight-suggestion--ios & {
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
    }

    .bc-weight-suggestion--title {
      display: block;
      white-space: nowrap;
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

    /* Framework7 stretches buttons to the full width (an unlayered rule): the sizes are set here. The button is 84 px (its text and
       16 px each side) and narrows down to its text and 6 px each side when the line is short: the title never wraps. */
    .bc-weight-suggestion--use {
      box-sizing: border-box;
      width: auto;
      flex: 0 1 84px;
      min-width: max-content;
      height: 40px;
      padding: 0 6px;
      border: none;
      border-radius: 20px;
      background: var(--bc-tertiary);
      color: var(--bc-on-tertiary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;

      .bc-weight-suggestion--ios & {
        flex-basis: 84px;
        height: 32px;
        border-radius: 16px;
        font-size: 15px;
        font-weight: 600;
      }
    }

    /* 40 px, down to 32 px on a short line. */
    .bc-weight-suggestion--close {
      width: auto;
      flex: 0 1 40px;
      min-width: 32px;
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
        flex-basis: 28px;
        min-width: 28px;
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
