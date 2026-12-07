<script>
  // @ts-check
  // « Créer une nouvelle clé de secours ? » (inbox task 2026-12-06-521; mock-ups compte-android-cle-confirmer, compte-ios-cle-confirmer,
  // android-tablette-compte-cle-confirmer-paysage, tablette-compte-cle-confirmer, bureau-compte-cle-confirmer): asked only when the
  // account already has a recovery key, before a new one replaces it. Android, tablet and desktop: a Material 3 dialog with the key
  // icon above the title and two text buttons; iPhone and iPad: an alert with « Annuler » and « Créer la clé » side by side.
  // Driven by props and callbacks only.
  import Md3Dialog from './Md3Dialog.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ busy?: boolean, oncreate: () => void, oncancel: () => void }} */
  let { busy = false, oncreate, oncancel } = $props();

  /** The key of the mock-ups (Material Symbols « key », filled). */
  const KEY =
    'M280-400q-33 0-56.5-23.5T200-480q0-33 23.5-56.5T280-560q33 0 56.5 23.5T360-480q0 33-23.5 56.5T280-400Zm0 160q-100 0-170-70T40-480q0-100 70-170t170-70q67 0 121.5 33t86.5 87h352l120 120-180 180-80-60-80 60-85-60h-47q-32 54-86.5 87T280-240Zm0-80q56 0 98.5-34t56.5-86h125l58 41 82-61 71 55 75-75-40-40H435q-14-52-56.5-86T280-640q-66 0-113 47t-47 113q0 66 47 113t113 47Z';
</script>

<Md3Dialog title={t('accountSync.renew.title')} text={t('accountSync.renew.text')} class="bc-recovery-renew" role="alertdialog" oncancel={() => !busy && oncancel()}>
  {#snippet icon()}
    <span class="bc-recovery-renew--icon"><svg width="22" height="22" viewBox="0 -960 960 960" aria-hidden="true"><path d={KEY} /></svg></span>
  {/snippet}
  <span></span>
  {#snippet actions()}
    <button type="button" data-action="cancel" disabled={busy} onclick={oncancel}>{t('accountSync.renew.cancel')}</button>
    <button type="button" class="bc-recovery-renew--create" data-action="create" disabled={busy} onclick={oncreate}>{t('accountSync.renew.create')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    .bc-recovery-renew--icon {
      width: 40px;
      height: 40px;
      border-radius: 20px;
      background: var(--bc-table-selected);
      display: flex;
      align-items: center;
      justify-content: center;

      & svg {
        fill: var(--bc-secondary);
      }
    }

    /* Material 3 (compte-android-cle-confirmer, bureau-compte-cle-confirmer): 16 px from the dialog's edges on a phone, the icon at
       the start above a 24 px headline (not centred), the two text buttons in the link colour. */
    :global(.md .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--surface) {
      width: min(560px, calc(100% - 32px));
      padding: 24px;
      background: var(--bc-background);
    }

    :global(.md .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--icon) {
      margin: 0 0 16px;
      justify-content: flex-start;
      display: flex;
    }

    :global(.md .bc-md3-dialog.bc-recovery-renew h2) {
      margin: 0;
      text-align: start;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
    }

    :global(.md .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--text) {
      margin: 8px 0 0;
      text-align: start;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    :global(.md .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--content) {
      display: none;
    }

    :global(.md .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--actions) {
      margin: 24px 0 0;
      padding: 0;
      gap: 8px;
    }

    :global(.md .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--actions button) {
      height: 40px;
      padding: 0 12px;
      color: var(--bc-dialog-link);
      font-size: 14px;
      font-weight: 600;
    }

    /* iOS (compte-ios-cle-confirmer, tablette-compte-cle-confirmer): a 270 pt alert without the icon, the buttons side by side
       between hairlines, « Créer la clé » semibold. */
    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--icon),
    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--content) {
      display: none;
    }

    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--surface) {
      width: 270px;
      padding: 19px 0 0;
      overflow: hidden;
      background: var(--bc-ios-alert);
    }

    :global(.ios .bc-md3-dialog.bc-recovery-renew h2) {
      margin: 0 16px 4px;
    }

    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--text) {
      margin: 0 16px 18px;
      font-size: 13px;
      line-height: 18px;
      text-align: center;
      color: var(--bc-text);
    }

    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--actions),
    :global(.ios .bc-md3-dialog.bc-recovery-renew.bc-dialog-stacked .bc-md3-dialog--actions),
    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-dialog-stacked .bc-md3-dialog--actions) {
      margin: 0;
      padding: 0;
      flex-direction: row;
      align-items: stretch;
      gap: 0;
      border-top: 0.5px solid var(--bc-ios-alert-line);
    }

    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--actions button) {
      flex: 1;
      height: 44px;
      padding: 0 8px;
      border-radius: 0;
      background: none;
      color: var(--bc-secondary);
      font-weight: 400;
      text-align: center;
    }

    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--actions button + button) {
      border-left: 0.5px solid var(--bc-ios-alert-line);
    }

    :global(.ios .bc-md3-dialog.bc-recovery-renew .bc-md3-dialog--actions .bc-recovery-renew--create) {
      font-weight: 600;
    }
  }
</style>
