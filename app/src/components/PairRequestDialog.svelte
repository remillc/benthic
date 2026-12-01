<script>
  // @ts-check
  // Why the new device's request ended (to-do #183; Benthic+ only), over the encrypted-data step (components/EncryptedDataStep.svelte,
  // which shows the waiting itself since inbox task 2026-12-01-466): `kind="declined"|"expired"|"failed"`, what happened, « Fermer »
  // and « Nouvelle demande »; an expired request also offers « Je n’ai plus aucun de ces appareils ».
  import Md3Dialog from './Md3Dialog.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   kind: 'declined'|'expired'|'failed',
   *   by?: string,
   *   onlost?: () => void,
   *   oncancel: () => void,
   *   onagain?: () => void,
   * }}
   */
  let { kind, by = '', oncancel, onagain, onlost } = $props();
</script>

<Md3Dialog
  title={t(kind === 'declined' ? 'accountSync.pair.declinedTitle' : kind === 'expired' ? 'accountSync.pair.expiredTitle' : 'accountSync.pair.endedTitle')}
  text={kind === 'declined' ? (by ? t('accountSync.pair.declinedText', { name: by }) : t('accountSync.pair.declinedTextAnon')) : t(kind === 'expired' ? 'accountSync.pair.expiredText' : 'accountSync.pair.endedText')}
  class="bc-pair-request"
  {oncancel}
>
  <span></span>
  {#snippet actions()}
    {#if kind === 'expired' && onlost}<button type="button" class="bc-md3-dialog--start bc-pair-request--lost" data-action="lost" onclick={onlost}>{t('accountSync.encrypted.noDevice')}</button>{/if}
    <button type="button" data-action="cancel" onclick={oncancel}>{t('accountSync.pair.close')}</button>
    {#if onagain}<button type="button" data-action="again" onclick={onagain}>{t('accountSync.pair.again')}</button>{/if}
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    /* Stacked (a phone): « Je n’ai plus aucun de ces appareils » on its own line above « Fermer » and « Nouvelle demande » (task 2026-11-23-350). */
    :global(.bc-dialog-stacked .bc-md3-dialog--actions .bc-pair-request--lost) {
      order: 1;
    }
  }
</style>
