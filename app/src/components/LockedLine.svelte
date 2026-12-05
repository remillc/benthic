<script>
  // @ts-check
  // « Chiffré » while the encrypted data is not on this device (inbox tasks 2026-12-01-467 and 2026-12-05-500, mock-ups
  // *-chiffre-verrouille): a lock and the word, in place of a row's own line (the profile's list on a wide screen). `pill`: the
  // amber pill of a locked section of « Mon profil », its small lock in the pill's ink.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ pill?: boolean }} */
  let { pill = false } = $props();
</script>

<span class="bc-locked-line" class:bc-locked-line--pill={pill}><span class="bc-locked-line--icon" aria-hidden="true"><Icon name="padlock" size={pill ? 14 : 16} weight={pill ? 2.2 : 1.8} /></span>{t('accountSync.locked.encrypted')}</span>

<style>
  @layer bc.components {
    .bc-locked-line {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .bc-locked-line--icon {
      display: flex;
      color: var(--bc-encrypted-lost-icon);
    }

    .bc-locked-line--pill {
      flex: none;
      height: 28px;
      padding: 0 12px;
      border-radius: 14px;
      background: var(--bc-locked-pill);
      color: var(--bc-on-locked-pill);
      font-size: 13px;
      font-weight: 600;

      & .bc-locked-line--icon {
        color: inherit;
      }
    }
  }
</style>
