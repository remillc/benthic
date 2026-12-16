<script>
  // @ts-check
  // "Partager par code QR" (inbox task 2026-11-13-102): the dive or plan summary, a large QR code on a white card,
  // "Code 3 sur 8", the help and "Terminé". The codes of one transfer (lib/qr-transfer.js) rotate eight times a second
  // (RATE): the scanners read every camera frame they can (CameraX keeps only the latest frame for ML Kit; iOS reads
  // the metadata of every frame), each code stays on screen for several of them, and a missed code is read on the next
  // pass of the loop. A plan that fits one code stays still, with no dots and no counter. The screen stays on and at
  // full brightness while it is open.
  // Two drawings, and the whole content always fits on screen, with no scrolling (8 December 2026):
  //   - under 768 px (partage-qr-android.dc.html): a full-screen task with the page dots; the card shrinks, down to
  //     MIN_CARD, when the screen is too short for its 310 px;
  //   - from 768 px, the tablets and the desktop (android-tablette-partage-qr-paysage.dc.html; no desktop mock-up: the
  //     tablet's): the bottom dialog of the share sheet (ShareSheet.svelte, its frame classes bc-share-sheet--*), a
  //     292 px card, no dots, « Terminé » as a text button at the bottom right.
  import { onDestroy, onMount } from 'svelte';
  import { Popup, Page, Navbar, Link, Sheet } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import DialogHandle from './DialogHandle.svelte';
  import DialogTitle from './DialogTitle.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { layout } from '../lib/layout.svelte.js';
  import { qrPath } from '../lib/qr-draw.js';
  import { transferOf } from '../lib/qr-send.js';

  /**
   * Codes per second (16 December 2026: 8, was 6, then 4; Christian found the transfer too slow and chose 8 on a test
   * page). Each code stays 125 ms, about four camera frames of 30 fps; a frame caught during the change is lost, the next one reads.
   */
  const RATE = 8;
  /** Past this many codes the dots would be too small to read: the counter alone stays. */
  const MAX_DOTS = 16;

  /**
   * @type {{
   *   id?: number,
   *   kind: 'd'|'p'|'s',
   *   summary: string,
   *   onclose: () => void,
   *   codes?: () => Promise<string[]>,
   * }}
   * codes: the texts of the codes when they are not a dive or plan of the logbook (a site, task 2026-12-08-555).
   */
  let { id = 0, kind, summary, onclose, codes: load = undefined } = $props();

  /** @type {{size: number, d: string}[]} */
  let codes = $state([]);
  let shown = $state(0);
  let failed = $state(false);
  /** @type {ReturnType<typeof setInterval>|undefined} */
  let timer;

  const current = $derived(codes[shown]);
  const several = $derived(codes.length > 1);
  /** The tablet and desktop sheet (the share sheet's width rule, 768 px on every platform). */
  const sheet = $derived(!layout.narrow);

  onMount(async () => {
    BenthicCore.keepScreenAwake({ on: true }).catch((e) => console.error('Keep the screen awake', e));
    try {
      const texts = load ? await load() : await transferOf(id, /** @type {'d'|'p'} */ (kind));
      codes = texts.map(qrPath);
      if (texts.length > 1) timer = setInterval(() => (shown = (shown + 1) % codes.length), 1000 / RATE);
    } catch (e) {
      console.error('QR share', e);
      failed = true;
    }
  });

  onDestroy(() => {
    clearInterval(timer);
    BenthicCore.keepScreenAwake({ on: false }).catch((e) => console.error('Release the screen', e));
  });
</script>

{#snippet body(/** @type {boolean} */ dots)}
  {#if failed}
    <p class="bc-qr-share--failed" role="alert">{t('qr.failed')}</p>
  {:else if current}
    <div class="bc-qr-share--fit">
      <div class="bc-qr-share--card" role="img" aria-label={t('qr.imageLabel', { n: String(shown + 1), total: String(codes.length) })}>
        <svg class="bc-qr-share--code" viewBox="-4 -4 {current.size + 8} {current.size + 8}" shape-rendering="crispEdges" aria-hidden="true"><path d={current.d}></path></svg>
      </div>
    </div>
    {#if several}
      {#if dots && codes.length <= MAX_DOTS}
        <div class="bc-qr-share--dots" aria-hidden="true">
          {#each codes as _, i}<span class="bc-qr-share--dot" class:bc-qr-share--dot-on={i === shown}></span>{/each}
        </div>
      {/if}
      <p class="bc-qr-share--counter" aria-live="off">{t('qr.codeOf', { n: String(shown + 1), total: String(codes.length) })}</p>
    {/if}
    <p class="bc-qr-share--help">{several ? t(dots ? 'qr.helpDive' : 'qr.helpDiveDevice') : t(dots ? 'qr.helpPlan' : 'qr.helpPlanDevice')}</p>
  {:else}
    <p class="bc-qr-share--help">{t('qr.preparing')}</p>
  {/if}
{/snippet}

{#if sheet}
  <Sheet opened swipeToClose backdrop class="bc-share-sheet bc-bottom-dialog bc-qr-share bc-qr-share--sheet {layout.desktop ? 'bc-share-sheet--desktop' : ''}" style="height: auto" onSheetClosed={onclose}>
    <div class="bc-share-sheet--sheet bc-qr-share--frame" role="dialog" aria-labelledby="bc-qr-share-title">
      <DialogHandle {onclose} />
      <DialogTitle id="bc-qr-share-title" class="bc-share-sheet--title" title={t('qr.shareTitle')} {onclose} />
      <p class="bc-share-sheet--subtitle bc-value">{summary}</p>
      {@render body(false)}
      <div class="bc-share-sheet--actions">
        <button type="button" class="bc-share-sheet--cancel bc-qr-share--done-text" onclick={onclose}>{t('qr.done')}</button>
      </div>
    </div>
  </Sheet>
{:else}
  <Popup opened onPopupClosed={onclose} class="bc-qr-share">
    <Page>
      <Navbar title={t('qr.shareTitle')}>
        {#snippet left()}
          <Link popupClose iconOnly>
            <Icon name="close" /><span class="bc-sr-only">{t('qr.close')}</span>
          </Link>
        {/snippet}
      </Navbar>

      <div class="bc-qr-share--column">
        <p class="bc-qr-share--summary">{summary}</p>
        {@render body(true)}
        <div class="bc-qr-share--actions">
          <Link popupClose class="bc-qr-share--done">{t('qr.done')}</Link>
        </div>
      </div>
    </Page>
  </Popup>
{/if}

<style>
  @layer bc.components {
    :global(.bc-qr-share .page) {
      background: var(--bc-background);
    }

    /* The phone: one column as tall as the page under the bar, never taller (no scrolling). */
    :global(.bc-qr-share .page-content) {
      overflow: hidden;
    }

    .bc-qr-share--column {
      box-sizing: border-box;
      height: 100%;
      display: flex;
      flex-direction: column;
    }

    .bc-qr-share--column > * {
      flex: none;
    }

    .bc-qr-share--summary {
      margin: 4px 24px 0;
      font-size: 15px;
      color: var(--bc-text-2);
    }

    /*
     * The room of the card: 24 px above it and 310 px for it, less when the screen is short (it shrinks first, down to
     * 160 px of code card). The card is a square that fits this room (container query units).
     */
    .bc-qr-share--column > .bc-qr-share--fit {
      flex: 0 1 334px;
      min-height: 184px;
      container-type: size;
    }

    /* White 20 dp card: the code is always black on white, whatever the mode. */
    .bc-qr-share--card {
      box-sizing: border-box;
      width: min(310px, calc(100cqw - 48px), calc(100cqh - 24px));
      aspect-ratio: 1;
      margin: 24px auto 0;
      padding: 20px;
      border-radius: 24px;
      background: var(--bc-qr-paper);
    }

    .bc-qr-share--code {
      display: block;
      width: 100%;
      height: 100%;
      fill: var(--bc-qr-ink);
    }

    .bc-qr-share--dots {
      margin-top: 20px;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 6px;
    }

    .bc-qr-share--dot {
      width: 8px;
      height: 8px;
      border-radius: 4px;
      background: var(--bc-separator);
    }

    .bc-qr-share--dot-on {
      width: 20px;
      background: var(--bc-action);
    }

    .bc-qr-share--counter {
      margin: 10px 0 0;
      text-align: center;
      font-size: 16px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--bc-text);
    }

    .bc-qr-share--help,
    .bc-qr-share--failed {
      margin: 20px 32px 0;
      text-align: center;
      font-size: 15px;
      line-height: 22px;
      color: var(--bc-text-2);
    }

    .bc-qr-share--failed {
      color: var(--bc-alarm);
    }

    /* « Terminé » at the bottom of the screen (partage-qr-android: 40 px above the bottom edge). */
    .bc-qr-share--actions {
      margin: auto 0 max(40px, calc(16px + var(--f7-safe-area-bottom, 0px)));
      padding-top: 24px;
      display: flex;
      justify-content: center;
    }

    :global(.bc-qr-share--done) {
      height: 48px;
      padding: 0 32px;
      border-radius: 24px;
      background: var(--bc-action);
      color: var(--bc-on-action);
      font-size: 16px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
    }

    /*
     * The tablet and the desktop (android-tablette-partage-qr-paysage): the share sheet's frame; inside it, a 292 px card
     * with 16 px of padding and 16 px corners, « Code 3 sur 8 » and the help at 14 px, the help aligned to the start. On a
     * window shorter than the sheet (a short desktop window), the card shrinks first, down to 160 px.
     */
    .bc-qr-share--frame .bc-qr-share--card {
      width: clamp(160px, calc(100dvh - 380px), 292px);
      margin: 16px auto 0;
      padding: 16px;
      border-radius: 16px;
    }

    .bc-qr-share--frame .bc-qr-share--counter {
      font-size: 14px;
      line-height: 16px;
    }

    .bc-qr-share--frame .bc-qr-share--help,
    .bc-qr-share--frame .bc-qr-share--failed {
      margin: 8px 0 0;
      text-align: start;
      font-size: 14px;
      line-height: 20px;
    }

    .bc-qr-share--frame .bc-qr-share--failed {
      margin-top: 16px;
    }
  }
</style>
