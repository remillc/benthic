<script>
  // @ts-check
  // « Équipement réuni » (inbox task 2026-12-07-534; Benthic+ only; sync-premier-envoi-android, the tablet and desktop boards): shown
  // once, after the sync joined the equipment this device already had with the account's by itself. The counts, then, when some
  // pieces only looked alike, that they were kept apart and can be merged from their sheet. One button, « OK »; nothing to undo.
  import Md3Dialog from './Md3Dialog.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ lines: string[], onclose: () => void }} */
  let { lines, onclose } = $props();
</script>

<Md3Dialog title={t('accountSync.join.doneTitle')} text={lines[0] ?? ''} class="bc-joined" oncancel={onclose}>
  {#each lines.slice(1) as line (line)}<p class="bc-joined--text">{line}</p>{/each}
  {#snippet actions()}
    <button type="button" data-action="ok" onclick={onclose}>{t('dialog.ok')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    /* 12 dp under the first paragraph, as the boards draw it (the dialog's own text keeps 16 dp under it). */
    .bc-joined--text {
      margin: -4px 0 0;
      padding: 0 24px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
  }
</style>
