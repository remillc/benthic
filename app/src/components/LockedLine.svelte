<script>
  // @ts-check
  // A row's content while the encrypted data is not on this device (inbox task 2026-12-01-467, mock-ups *-chiffre-verrouille): a
  // lock and « Chiffré », in place of the Fiche d'urgence's, the Brevets' and the Informations' own line.
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
</script>

<span class="bc-locked-line"><span class="bc-locked-line--icon" aria-hidden="true"><Icon name="padlock" size={16} /></span>{t('accountSync.locked.encrypted')}</span>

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
  }
</style>
