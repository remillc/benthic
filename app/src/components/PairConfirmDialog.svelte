<script>
  // @ts-check
  // « Votre iPad demande vos informations chiffrées » (to-do #183, reworded by inbox task 2026-12-01-467; Benthic+ only; mock-ups
  // ios-chiffre-approuver, android-chiffre-approuver, tablette-protege-approuver, bureau-chiffre-approuver), on a device that holds the
  // account key: the new device by its kind (its own name in quotes when no catalog knows it) and the 6-digit code in tiles, to
  // compare with the one the new device shows. Nothing is committed before « Autoriser » (`onconfirm`); « Les codes sont
  // différents » (`onmismatch`, in red) and « Refuser » (`onrefuse`) refuse the request; Back and the scrim (`onlater`) leave it for
  // later. iOS: an alert with its buttons stacked, « Autoriser » on top; elsewhere a Material 3 dialog, « Autoriser » filled at the
  // end. `busy` disables the buttons while the key is wrapped and pushed.
  import Md3Dialog from './Md3Dialog.svelte';
  import { t } from '../lib/i18n.js';
  import { catalogs } from '../lib/language.js';
  import { codeTiles, deviceKindOf } from '../lib/account-sync-screens.js';

  /** @type {{ deviceName: string, code: string, onconfirm: () => void, onrefuse: () => void, onmismatch: () => void, onlater: () => void, busy?: boolean }} */
  let { deviceName, code, onconfirm, onrefuse, onmismatch, onlater, busy = false } = $props();

  const kind = $derived(deviceKindOf(deviceName, Object.values(catalogs).map((c) => c?.accountSync?.device ?? {})));
  const title = $derived.by(() => {
    if (kind === 'unknown') return t('accountSync.pair.approveTitleNamed', { name: deviceName });
    const your = t(`accountSync.encrypted.your.${kind}`);
    return t('accountSync.pair.approveTitle', { Device: your.charAt(0).toLocaleUpperCase() + your.slice(1) });
  });
  const tiles = $derived(codeTiles(code));
</script>

<Md3Dialog {title} text={t('accountSync.pair.approveText')} class="bc-pair-confirm" role="alertdialog" oncancel={onlater}>
  <div class="bc-pair-confirm--code" role="img" data-code={code} aria-label={t('accountSync.encrypted.codeLabel', { code: code.split('').join(' ') })}>
    {#each tiles as group, g (g)}
      {#if g}<span class="bc-pair-confirm--gap"></span>{/if}
      {#each [0, 1, 2] as i (i)}<span class="bc-pair-confirm--tile">{group[i] ?? ''}</span>{/each}
    {/each}
  </div>
  {#snippet actions()}
    <button type="button" class="bc-pair-confirm--mismatch" data-action="mismatch" disabled={busy} onclick={onmismatch}>{t('accountSync.pair.mismatch')}</button>
    <button type="button" class="bc-pair-confirm--refuse" data-action="refuse" disabled={busy} onclick={onrefuse}>{t('accountSync.pair.refuse')}</button>
    <button type="button" class="bc-md3-dialog--filled bc-pair-confirm--allow" data-action="confirm" disabled={busy} onclick={onconfirm}>{t('accountSync.pair.allow')}</button>
  {/snippet}
</Md3Dialog>

<style>
  @layer bc.components {
    /* Behind the prompt, a neutral page under the scrim rather than the screen it opens over (the mock-ups' plain background). */
    :global(.bc-md3-dialog.bc-pair-confirm .bc-md3-dialog--scrim) {
      background: linear-gradient(var(--bc-scrim), var(--bc-scrim)), var(--bc-background);
    }

    :global(.ios .bc-md3-dialog.bc-pair-confirm .bc-md3-dialog--scrim) {
      background: linear-gradient(var(--bc-ios-alert-scrim), var(--bc-ios-alert-scrim)), var(--bc-background);
    }

    /* Material 3 (android-chiffre-approuver, android-tablette-chiffre-approuver-paysage, bureau-chiffre-approuver): a 22 px headline,
       12 px between the blocks, the tiles 16 px under the text. iOS sets its own below. */
    :global(.md .bc-md3-dialog.bc-pair-confirm h2) {
      margin: 0 24px 12px;
      font-size: 22px;
      line-height: 28px;
    }

    :global(.md .bc-md3-dialog.bc-pair-confirm .bc-md3-dialog--text) {
      margin: 0 24px;
    }

    :global(.md .bc-md3-dialog.bc-pair-confirm .bc-md3-dialog--actions) {
      margin-top: 12px;
    }

    .bc-pair-confirm--code {
      margin: 28px 24px 4px;
      display: flex;
      justify-content: center;
      gap: 6px;
    }

    .bc-pair-confirm--gap {
      width: 10px;
    }

    .bc-pair-confirm--tile {
      width: 36px;
      height: 46px;
      border-radius: 10px;
      background: var(--bc-surface-container-highest);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      line-height: normal;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--bc-text);
    }

    /* Material 3 (android-chiffre-approuver, bureau-chiffre-approuver): the two text buttons, then « Autoriser » filled; on a
       narrow dialog « Autoriser » wraps under them rather than each button going on its own line. */
    :global(.bc-md3-dialog.bc-pair-confirm .bc-md3-dialog--actions) {
      flex-wrap: wrap;
      row-gap: 4px;
    }

    :global(.bc-md3-dialog.bc-pair-confirm .bc-dialog-stacked .bc-md3-dialog--actions) {
      flex-direction: row;
      align-items: center;
    }

    :global(.bc-pair-confirm .bc-md3-dialog--actions .bc-pair-confirm--allow) {
      background: var(--bc-encrypted-ink);
      color: var(--bc-on-encrypted-ink);
    }

    :global(.bc-pair-confirm .bc-md3-dialog--actions .bc-pair-confirm--refuse) {
      color: var(--bc-encrypted-ink);
      font-weight: 600;
    }

    :global(.bc-pair-confirm .bc-md3-dialog--actions .bc-pair-confirm--mismatch) {
      color: var(--bc-encrypted-erase);
      font-weight: 600;
    }

    :global(.bc-pair-confirm .bc-md3-dialog--actions button:disabled) {
      opacity: 0.38;
      cursor: default;
    }

    /* iOS (ios-chiffre-approuver, tablette-protege-approuver): a 270 pt alert, centred texts, white tiles, the buttons stacked full
       width between hairlines: « Autoriser » (semibold), « Les codes sont différents » (red), « Refuser ». */
    :global(.ios .bc-pair-confirm .bc-md3-dialog--surface) {
      width: 270px;
      padding: 20px 0 0;
      overflow: hidden;
    }

    :global(.ios .bc-pair-confirm h2) {
      margin: 0 16px 4px;
    }

    :global(.ios .bc-pair-confirm .bc-md3-dialog--text) {
      margin: 0 16px 12px;
      font-size: 13px;
      line-height: 18px;
      text-align: center;
      color: var(--bc-text);
    }

    :global(.ios) .bc-pair-confirm--code {
      margin: 4px 16px 18px;
      gap: 5px;
    }

    :global(.ios) .bc-pair-confirm--gap {
      width: 8px;
    }

    :global(.ios) .bc-pair-confirm--tile {
      width: 33px;
      height: 44px;
      border-radius: 8px;
      background: var(--bc-surface);
    }

    :global(.ios .bc-pair-confirm .bc-md3-dialog--actions),
    :global(.ios .bc-pair-confirm .bc-dialog-stacked .bc-md3-dialog--actions) {
      margin: 0;
      flex-direction: column;
      align-items: stretch;
      gap: 0;
    }

    :global(.ios .bc-pair-confirm .bc-md3-dialog--actions button) {
      width: 100%;
      height: 44px;
      padding: 0 12px;
      border-radius: 0;
      border-top: 0.5px solid var(--bc-separator);
      background: none;
      color: var(--bc-encrypted-ink);
      font-weight: 400;
      text-align: center;
      white-space: normal;
    }

    :global(.ios .bc-pair-confirm .bc-md3-dialog--actions .bc-pair-confirm--allow) {
      order: -1;
      background: none;
      color: var(--bc-encrypted-ink);
      font-weight: 600;
    }

    :global(.ios .bc-pair-confirm .bc-md3-dialog--actions .bc-pair-confirm--mismatch) {
      color: var(--bc-encrypted-erase);
      font-weight: 400;
    }

    :global(.ios .bc-pair-confirm .bc-md3-dialog--actions .bc-pair-confirm--refuse) {
      font-weight: 400;
    }
  }
</style>
