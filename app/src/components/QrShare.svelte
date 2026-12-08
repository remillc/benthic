<script>
  // @ts-check
  // "Partager par code QR" (docs/mockups/partage-qr-android.dc.html; inbox task 2026-11-13-102):
  // a full-screen task over the dive or the planner. The dive summary, a large QR code on a
  // white card, the page dots and "Code 3 sur 8", the help and "Terminé". The codes of one
  // transfer (lib/qr-transfer.js) scroll about three times a second, so a missed code is read
  // on the next pass; a plan that fits one code stays still, with no dots and no counter.
  // The screen stays on and at full brightness while it is open.
  import { onDestroy, onMount } from 'svelte';
  import { Popup, Page, Navbar, Link } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { qrPath } from '../lib/qr-draw.js';
  import { transferOf } from '../lib/qr-send.js';

  /** Codes per second: smaller codes, more of them (task 2026-11-13-102, 13 November 2026). */
  const RATE = 4;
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

<Popup opened onPopupClosed={onclose} class="bc-qr-share">
  <Page>
    <Navbar title={t('qr.shareTitle')}>
      {#snippet left()}
        <Link popupClose iconOnly>
          <Icon name="close" /><span class="bc-sr-only">{t('qr.close')}</span>
        </Link>
      {/snippet}
    </Navbar>

    <p class="bc-qr-share--summary">{summary}</p>

    {#if failed}
      <p class="bc-qr-share--failed" role="alert">{t('qr.failed')}</p>
    {:else if current}
      <div class="bc-qr-share--card" role="img" aria-label={t('qr.imageLabel', { n: String(shown + 1), total: String(codes.length) })}>
        <svg class="bc-qr-share--code" viewBox="-4 -4 {current.size + 8} {current.size + 8}" shape-rendering="crispEdges" aria-hidden="true"><path d={current.d}></path></svg>
      </div>
      {#if several}
        {#if codes.length <= MAX_DOTS}
          <div class="bc-qr-share--dots" aria-hidden="true">
            {#each codes as _, i}<span class="bc-qr-share--dot" class:bc-qr-share--dot-on={i === shown}></span>{/each}
          </div>
        {/if}
        <p class="bc-qr-share--counter" aria-live="off">{t('qr.codeOf', { n: String(shown + 1), total: String(codes.length) })}</p>
      {/if}
      <p class="bc-qr-share--help">{several ? t('qr.helpDive') : t('qr.helpPlan')}</p>
    {:else}
      <p class="bc-qr-share--help">{t('qr.preparing')}</p>
    {/if}

    <div class="bc-qr-share--actions">
      <Link popupClose class="bc-qr-share--done">{t('qr.done')}</Link>
    </div>
  </Page>
</Popup>

<style>
  @layer bc.components {
    :global(.bc-qr-share .page) {
      background: var(--bc-background);
    }

    .bc-qr-share--summary {
      margin: 4px 24px 0;
      font-size: 15px;
      color: var(--bc-text-2);
    }

    /* White 20 dp card: the code is always black on white, whatever the mode. */
    .bc-qr-share--card {
      box-sizing: border-box;
      width: min(310px, calc(100% - 48px));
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

    .bc-qr-share--actions {
      margin: 32px 0 calc(24px + var(--f7-safe-area-bottom, 0px));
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
  }
</style>
