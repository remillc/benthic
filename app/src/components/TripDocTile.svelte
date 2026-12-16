<script>
  // @ts-check
  // A trip's document as a file thumbnail (task 2026-12-06-523, profil-voyage-android « Documents »): a grey tile with a page
  // and its folded corner, the type as a badge (PDF, JPG, PNG…), the name under it. `onremove`: the × of the edit screen.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ name: string, mime: string, onclick?: () => void, onremove?: () => void }} */
  let { name, mime, onclick, onremove } = $props();

  const pdf = $derived(mime === 'application/pdf');
  const badge = $derived(pdf ? 'PDF' : mime === 'image/png' ? 'PNG' : mime === 'image/heic' ? 'HEIC' : 'JPG');
</script>

<div class="bc-trip-doc">
  <button type="button" class="bc-trip-doc--tile" aria-label={t('trips.document', { name })} onclick={() => onclick?.()} disabled={!onclick}>
    <span class="bc-trip-doc--page" aria-hidden="true">
      <span class="bc-trip-doc--lines"><i></i><i></i><i></i><i></i></span>
      <span class="bc-trip-doc--badge" class:bc-trip-doc--badge-pdf={pdf}>{badge}</span>
    </span>
  </button>
  {#if onremove}
    <button type="button" class="bc-trip-doc--remove" aria-label={t('trips.edit.remove', { name })} onclick={onremove}><Icon name="close" size={16} weight={2.4} /></button>
  {/if}
  <span class="bc-trip-doc--name">{name}</span>
</div>

<style>
  @layer bc.components {
    .bc-trip-doc {
      position: relative;
      width: 96px;
      flex: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }

    .bc-trip-doc--tile {
      width: 96px;
      height: 112px;
      padding: 0;
      border: none;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-trip-doc);
      color: inherit;

      &:disabled {
        opacity: 1;
      }
    }

    .bc-trip-doc--page {
      position: relative;
      box-sizing: border-box;
      width: 56px;
      height: 76px;
      padding: 18px 8px 0;
      border-radius: 4px;
      background: var(--bc-trip-doc-page);
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.18);
      clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 0 100%);

      &::after {
        content: '';
        position: absolute;
        top: 0;
        right: 0;
        width: 14px;
        height: 14px;
        background: var(--bc-trip-doc);
        border-bottom-left-radius: 3px;
        box-shadow: -1px 1px 1px rgb(0 0 0 / 0.12);
      }
    }

    .bc-trip-doc--lines {
      display: flex;
      flex-direction: column;
      gap: 5px;

      i {
        height: 2px;
        border-radius: 1px;
        background: var(--bc-trip-chip-line);
      }

      i:nth-child(2n) {
        width: 70%;
      }
    }

    .bc-trip-doc--badge {
      position: absolute;
      left: 6px;
      bottom: 8px;
      padding: 0 4px;
      border-radius: 3px;
      font-size: 9px;
      line-height: 13px;
      font-weight: 700;
      color: var(--bc-trip-doc-page);
      background: var(--bc-trip-doc-image);
    }

    .bc-trip-doc--badge-pdf {
      background: var(--bc-trip-doc-pdf);
    }

    .bc-trip-doc--remove {
      position: absolute;
      top: -6px;
      right: -6px;
      width: 24px;
      height: 24px;
      padding: 0;
      border: none;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-text);
      color: var(--bc-surface);
    }

    .bc-trip-doc--name {
      max-width: 100%;
      font-size: 12px;
      line-height: 16px;
      text-align: center;
      color: var(--bc-text);
      overflow-wrap: anywhere;
    }
  }
</style>
