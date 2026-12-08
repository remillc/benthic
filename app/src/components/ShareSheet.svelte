<script>
  // @ts-check
  // "Partager" (docs/mockups/partage-android.dc.html; spec, section 4,
  // "Dive detail"): an MD3 modal bottom sheet over the dive detail, with rows of
  // 72 dp, each icon in a 40 dp circle of the tertiary container (task 2026-12-08-553):
  // the one-page PDF sheet, a short text with the profile image, and the QR code.
  // The link that opened the dive in the app is no longer offered (task 553).
  // « Fichier » first (task 2026-12-08-556, android-tablette-partage-fichier-paysage.dc.html): it opens the step
  // « Choisir le format » in the same sheet, with a back arrow; a format then goes to `onfile`.
  // The system's share sheet follows.
  import { Sheet } from 'framework7-svelte';
  import DialogHandle from './DialogHandle.svelte';
  import DialogTitle from './DialogTitle.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { DIVE_FILE_FORMATS, FORMAT_NAMES } from '../lib/dive-file.js';

  /** An icon name of Icon.svelte, from a row's text. @param {string} name @returns {any} */
  const iconName = (name) => name;

  /**
   * The texts of the rows default to those of a dive. `rows` replaces the two rows with any
   * number (sharing a plan, task 2026-11-12-76): an icon (a name of Icon.svelte, or 'pdf'),
   * the title and supporting text, `disabled` for a row that cannot be chosen now, and
   * `title` as the sheet's own title when it is not "Partager".
   * @type {{
   *   onpdf?: () => void, onsummary?: () => void, onclose: () => void, pdfText?: string, summaryLabel?: string, summaryText?: string,
   *   heading?: string, onqr?: () => void,
   *   onfile?: (format: import('../lib/dive-file.js').DiveFileFormat) => void, fileSubtitle?: string,
   *   rows?: { id: string, icon: string, title: string, text: string, disabled?: boolean, onclick: () => void }[],
   * }}
   */
  let { onpdf, onsummary, onclose, pdfText = t('share.pdfText'), summaryLabel = t('share.summary'), summaryText = t('share.summaryText'), heading = t('share.title'), rows = undefined, onqr = undefined, onfile = undefined, fileSubtitle = '' } = $props();

  /** The step shown: the options, or « Choisir le format » after « Fichier ». */
  let step = $state(/** @type {'options'|'format'} */ ('options'));
  /** The icon of each format. @type {Record<string, any>} */
  const FORMAT_ICONS = { benthic: 'benthicFile', uddf: 'swapArrows', ssrf: 'fileCode', csv: 'table' };
</script>

<Sheet opened swipeToClose backdrop class="bc-share-sheet bc-bottom-dialog" style="height: auto" onSheetClosed={onclose}>
  <div class="bc-share-sheet--sheet" role="dialog" aria-labelledby="bc-share-title">
    <div class="bc-share-sheet--handle" aria-hidden="true"></div>
    <DialogHandle {onclose} />
    {#if step === 'format'}
      <div class="bc-share-sheet--step">
        <button type="button" class="bc-share-sheet--back" aria-label={t('share.back')} onclick={() => (step = 'options')}><Icon name="arrowBack" size={24} /></button>
        <DialogTitle id="bc-share-title" class="bc-share-sheet--title bc-share-sheet--step-title" title={t('share.formatTitle')} {onclose} />
      </div>
      {#if fileSubtitle}<p class="bc-share-sheet--subtitle">{fileSubtitle}</p>{/if}
      {#each DIVE_FILE_FORMATS as format (format)}
        <button type="button" class="bc-share-sheet--row bc-share-sheet--format" onclick={() => onfile?.(format)}>
          <span class="bc-share-sheet--circle" aria-hidden="true"><Icon name={FORMAT_ICONS[format]} size={22} weight={2} /></span>
          <span class="bc-share-sheet--texts"><span class="bc-share-sheet--headline">{FORMAT_NAMES[format]}</span><span class="bc-share-sheet--supporting">{t(`share.formats.${format}`)}</span></span>
        </button>
      {/each}
    {:else}
    <DialogTitle id="bc-share-title" class="bc-share-sheet--title" title={heading} {onclose} />
    {#if rows}
      {#each rows as row (row.id)}
        <button type="button" class="bc-share-sheet--row" class:bc-share-sheet--disabled={row.disabled} disabled={row.disabled} onclick={row.onclick}>
          <span class="bc-share-sheet--circle" aria-hidden="true">
            {#if row.icon === 'pdf'}
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z"></path></svg>
            {:else}
              <Icon name={iconName(row.icon)} size={22} weight={2} />
            {/if}
          </span>
          <span class="bc-share-sheet--texts"><span class="bc-share-sheet--headline">{row.title}</span><span class="bc-share-sheet--supporting">{row.text}</span></span>
        </button>
      {/each}
    {:else}
    {#if onfile}
      <button type="button" class="bc-share-sheet--row bc-share-sheet--file" onclick={() => (step = 'format')}>
        <span class="bc-share-sheet--circle" aria-hidden="true"><Icon name="fileDownload" size={22} weight={2} /></span>
        <span class="bc-share-sheet--texts"><span class="bc-share-sheet--headline">{t('share.file')}</span><span class="bc-share-sheet--supporting">{t('share.fileText')}</span></span>
      </button>
    {/if}
    <button type="button" class="bc-share-sheet--row" onclick={onpdf}>
      <span class="bc-share-sheet--circle" aria-hidden="true">
        <!-- Material Symbols "picture_as_pdf": a filled glyph, unlike the line icons of Icon.svelte. -->
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z"></path></svg>
      </span>
      <span class="bc-share-sheet--texts"><span class="bc-share-sheet--headline">{t('share.pdf')}</span><span class="bc-share-sheet--supporting">{pdfText}</span></span>
    </button>
    <button type="button" class="bc-share-sheet--row" onclick={onsummary}>
      <span class="bc-share-sheet--circle" aria-hidden="true"><Icon name="image" size={22} weight={2} /></span>
      <span class="bc-share-sheet--texts"><span class="bc-share-sheet--headline">{summaryLabel}</span><span class="bc-share-sheet--supporting">{summaryText}</span></span>
    </button>
    {#if onqr}
      <button type="button" class="bc-share-sheet--row" onclick={onqr}>
        <span class="bc-share-sheet--circle" aria-hidden="true"><Icon name="qr" size={22} weight={2} /></span>
        <span class="bc-share-sheet--texts"><span class="bc-share-sheet--headline">{t('share.qr')}</span><span class="bc-share-sheet--supporting">{t('share.qrText')}</span></span>
      </button>
    {/if}
    {/if}
    {/if}
  </div>
</Sheet>

<style>
  @layer bc.components {
    :global(.bc-share-sheet) {
      border-radius: 28px 28px 0 0;
      background: var(--bc-dialog);
      overflow: hidden;
    }

    .bc-share-sheet--sheet {
      padding: 8px 0 calc(16px + var(--f7-safe-area-bottom, 0px));
    }

    /* Tablet and desktop (decision of 29 November 2026): a bottom dialog (bc-bottom-dialog); its DialogHandle replaces this bar. */
    @media (min-width: 768px) {
      .bc-share-sheet--handle {
        display: none;
      }
    }

    .bc-share-sheet--handle {
      width: 32px;
      height: 4px;
      margin: 8px auto 12px;
      border-radius: 2px;
      background: var(--bc-text-2);
      opacity: 0.4;
    }

    :global(.bc-share-sheet--title) {
      margin: 0 24px 8px;
      font-size: 22px;
      line-height: 28px;
      font-weight: 400;
      color: var(--bc-text);
    }

    /* « Choisir le format »: the back arrow before the title (task 556). */
    .bc-share-sheet--step {
      display: flex;
      align-items: center;
      gap: 4px;
      margin: 0 0 8px 12px;
    }

    :global(.bc-share-sheet--step-title.bc-share-sheet--title) {
      flex: 1;
      min-width: 0;
      margin: 0 24px 0 0;
    }

    .bc-share-sheet--back {
      flex: none;
      width: 40px;
      height: 40px;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-share-sheet--subtitle {
      margin: 0 24px 8px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-share-sheet--row {
      width: 100%;
      min-height: 72px;
      padding: 8px 24px 8px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    /* The icon in a 40 dp circle of the tertiary container, the icon in the tertiary text colour (task 553). */
    .bc-share-sheet--circle {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-share-circle);
      color: var(--bc-share-icon);
    }

    .bc-share-sheet--disabled {
      opacity: 0.5;
    }

    .bc-share-sheet--texts {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .bc-share-sheet--headline {
      font-size: 16px;
      line-height: 24px;
    }

    .bc-share-sheet--supporting {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
  }
</style>
