<script>
  // @ts-check
  // « Partager »: a bottom sheet over the dive, the site or the plan, with one row per option (Fichier, Fiche PDF, Résumé
  // et image, Code QR for a dive; `rows` for the others). « Fichier » opens the step « Choisir le format » in the same
  // sheet (a back arrow, the subtitle, one row per format); a format then goes to `onfile`. The system's share sheet
  // follows, or on the desktop the save dialog.
  // Two drawings (task of 8 December 2026, the mock-up wins):
  //   - the phone (partage-android.dc.html, android-planificateur-partage.dc.html): an MD3 modal bottom sheet, rows of
  //     72 dp straight on the sheet, each icon in a 40 dp circle of the tertiary container (task 2026-12-08-553);
  //   - the tablet and the desktop (android-tablette-partage-paysage, android-tablette-partage-fichier-paysage,
  //     android-tablette-site-partage-*, bureau-partage): a bottom dialog 480 px wide (520 px on the desktop), the
  //     drag handle, a 24 px title, the rows of 56 px on a white rounded card with dividers, 12 px rounded tiles, a
  //     chevron at the end of each row, and « Annuler » at the bottom instead of the ✕.
  import { Sheet } from 'framework7-svelte';
  import DialogHandle from './DialogHandle.svelte';
  import DialogTitle from './DialogTitle.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { layout } from '../lib/layout.svelte.js';
  import { DIVE_FILE_FORMATS, FORMAT_NAMES } from '../lib/dive-file.js';

  /** An icon name of Icon.svelte, from a row's text. @param {string} name @returns {any} */
  const iconName = (name) => name;

  /**
   * The texts of the rows default to those of a dive. `rows` replaces them with any number (sharing a plan, task
   * 2026-11-12-76; a site): an icon (a name of Icon.svelte, or 'pdf'), the title and supporting text, `disabled` for a
   * row that cannot be chosen now. `heading`: the sheet's own title when it is not « Partager ». `subtitle`: a line under
   * the title (the dive or the site); `onback`: a back arrow before the title (a second step, « Choisir le format »;
   * task 2026-12-08-555).
   * @type {{
   *   onpdf?: () => void, onsummary?: () => void, onclose: () => void, pdfText?: string, summaryLabel?: string, summaryText?: string,
   *   heading?: string, onqr?: () => void, qrText?: string, subtitle?: string, onback?: () => void,
   *   onfile?: (format: import('../lib/dive-file.js').DiveFileFormat) => void, fileSubtitle?: string,
   *   rows?: { id: string, icon: string, title: string, text: string, disabled?: boolean, onclick: () => void }[],
   * }}
   */
  let { onpdf, onsummary, onclose, pdfText = t('share.pdfText'), summaryLabel = t('share.summary'), summaryText = t('share.summaryText'), heading = t('share.title'), rows = undefined, onqr = undefined, qrText = t('share.qrText'), subtitle = '', onback = undefined, onfile = undefined, fileSubtitle = '' } = $props();

  /** @typedef {{ id: string, icon: string, title: string, text: string, disabled?: boolean, onclick: () => void }} Row */

  /** The step shown: the options, or « Choisir le format » after « Fichier » (task 556). */
  let step = $state(/** @type {'options'|'format'} */ ('options'));
  /** The icon of each format. @type {Record<string, string>} */
  const FORMAT_ICONS = { benthic: 'benthicFile', uddf: 'swapArrows', ssrf: 'fileCode', csv: 'table' };
  const fileStep = $derived(step === 'format');

  /** A dive's options, in the mock-ups' order: Fichier, Fiche PDF, Résumé et image, Code QR. */
  const diveRows = $derived(
    /** @type {Row[]} */ (
      [
        onfile && { id: 'file', icon: 'fileDownload', title: t('share.file'), text: t('share.fileText'), onclick: () => (step = 'format') },
        { id: 'pdf', icon: 'pdf', title: t('share.pdf'), text: pdfText, onclick: () => onpdf?.() },
        // The phone's mock-up draws a square picture and a fuller QR code; the tablet's and the desktop's, rounded and lighter.
        { id: 'summary', icon: layout.phone ? 'pictureSquare' : 'picture', title: summaryLabel, text: summaryText, onclick: () => onsummary?.() },
        onqr && { id: 'qr', icon: layout.phone ? 'qrPhone' : 'qrLine', title: t('share.qr'), text: qrText, onclick: () => onqr?.() },
      ].filter((r) => !!r)
    ),
  );

  const shownRows = $derived(
    /** @type {Row[]} */ (
      fileStep ? DIVE_FILE_FORMATS.map((f) => ({ id: f, icon: FORMAT_ICONS[f], title: FORMAT_NAMES[f], text: t(`share.formats.${f}`), disabled: false, onclick: () => onfile?.(f) })) : (rows ?? diveRows)
    ),
  );
  const shownBack = $derived(fileStep ? () => (step = 'options') : onback);
</script>

<Sheet opened swipeToClose backdrop class="bc-share-sheet bc-bottom-dialog {layout.desktop ? 'bc-share-sheet--desktop' : ''}" style="height: auto" onSheetClosed={onclose}>
  <div class="bc-share-sheet--sheet" role="dialog" aria-labelledby="bc-share-title">
    <div class="bc-share-sheet--handle" aria-hidden="true"></div>
    <DialogHandle {onclose} />
    <DialogTitle id="bc-share-title" class="bc-share-sheet--title" title={fileStep ? t('share.formatTitle') : heading} {onclose}>
      {#if shownBack}<button type="button" class="bc-share-sheet--back" aria-label={t('common.back')} onclick={shownBack}><Icon name="arrowBack" size={24} /></button>{/if}
    </DialogTitle>
    {#if fileStep ? fileSubtitle : subtitle}<p class="bc-share-sheet--subtitle bc-value">{fileStep ? fileSubtitle : subtitle}</p>{/if}
    <div class="bc-share-sheet--card">
      {#each shownRows as row, i (row.id)}
        {#if i > 0}<div class="bc-share-sheet--divider" aria-hidden="true"></div>{/if}
        <button type="button" class="bc-share-sheet--row" class:bc-share-sheet--file={row.id === 'file' && !rows} class:bc-share-sheet--disabled={row.disabled} disabled={row.disabled} onclick={row.onclick}>
          <span class="bc-share-sheet--tile" aria-hidden="true">
            {#if row.icon === 'pdf'}
              <!-- Material Symbols "picture_as_pdf": a filled glyph, unlike the line icons of Icon.svelte. -->
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z"></path></svg>
            {:else}
              <Icon name={iconName(row.icon)} size={22} weight={2} />
            {/if}
          </span>
          <span class="bc-share-sheet--texts"><span class="bc-share-sheet--headline">{row.title}</span><span class="bc-share-sheet--supporting">{row.text}</span></span>
          <span class="bc-share-sheet--chevron" aria-hidden="true"><Icon name="chevronLine" size={20} weight={2} /></span>
        </button>
      {/each}
    </div>
    <div class="bc-share-sheet--actions">
      <button type="button" class="bc-share-sheet--cancel" onclick={onclose}>{t('dialog.cancel')}</button>
    </div>
  </div>
</Sheet>

<style>
  @layer bc.components {
    /* The sheet frame (padding, handle, title, subtitle, actions) is global: QrShare.svelte draws its tablet and desktop
       sheet with the same classes (android-tablette-partage-qr-paysage). */
    :global(.bc-share-sheet) {
      border-radius: 28px 28px 0 0;
      background: var(--bc-share-sheet-phone);
      overflow: hidden;
    }

    :global(.bc-share-sheet--sheet) {
      padding: 0 0 calc(24px + var(--f7-safe-area-bottom, 0px));
    }

    .bc-share-sheet--handle {
      width: 32px;
      height: 4px;
      margin: 22px auto 16px;
      border-radius: 2px;
      background: var(--bc-share-handle-phone);
    }

    :global(.bc-share-sheet--title) {
      margin: 0 24px 8px;
      font-size: 22px;
      line-height: 28px;
      font-weight: 400;
      color: var(--bc-text);
    }

    /* The back arrow of a second step, before the title (DialogTitle puts it after the text: moved first). */
    .bc-share-sheet--back {
      order: -1;
      flex: none;
      width: 40px;
      height: 40px;
      margin: -8px 0 -8px -8px;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    :global(.bc-share-sheet--subtitle) {
      margin: -4px 24px 8px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-share-sheet--row {
      width: 100%;
      min-height: 72px;
      padding: 8px 24px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 16px;
    }

    /* The phone: the icon in a 40 dp circle of the tertiary container, the icon in the tertiary text colour (task 553). */
    .bc-share-sheet--tile {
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

    /* The phone's sheet has no dividers, no chevrons and no « Annuler » (partage-android). */
    .bc-share-sheet--divider,
    .bc-share-sheet--chevron,
    :global(.bc-share-sheet--actions) {
      display: none;
    }

    /*
     * Tablet and desktop (android-tablette-partage-paysage, bureau-partage): a bottom dialog (bc-bottom-dialog) 480 px
     * wide, 520 px on the desktop, with 24 px of padding; its DialogHandle replaces the phone's bar and « Annuler » the ✕.
     */
    @media (min-width: 768px) {
      :global(.sheet-modal.bc-share-sheet.bc-bottom-dialog) {
        width: 480px;
        background: var(--bc-share-sheet);
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.25);
      }

      :global(.sheet-modal.bc-share-sheet.bc-bottom-dialog.bc-share-sheet--desktop) {
        width: 520px;
        --bc-share-divider: var(--bc-share-divider-desktop);
      }

      :global(.bc-share-sheet--sheet) {
        padding: 24px 24px calc(24px + var(--f7-safe-area-bottom, 0px));
      }

      .bc-share-sheet--handle {
        display: none;
      }

      /* The handle: a 48 x 20 target, 12 px from the top, 8 px above the title. */
      :global(.bc-share-sheet--sheet .bc-dialog-head) {
        margin: -12px 0 8px;
      }

      :global(.bc-share-sheet--sheet .bc-dialog-handle) {
        width: 48px;
        height: 20px;
        margin: 0 auto;
      }

      :global(.bc-share-sheet--sheet .bc-dialog-handle--bar) {
        background: var(--bc-share-handle);
        opacity: 1;
      }

      :global(.bc-share-sheet--sheet .bc-share-sheet--title) {
        margin: 0 0 16px;
        gap: 8px;
        font-size: 24px;
        line-height: 32px;
      }

      /* The back arrow's 40 px target sets the title line's height (android-tablette-partage-fichier-paysage). */
      .bc-share-sheet--back {
        margin: 0 0 0 -8px;
      }

      :global(.bc-share-sheet--sheet .bc-dialog-title--close) {
        display: none;
      }

      :global(.bc-share-sheet--subtitle) {
        margin: 0;
      }

      .bc-share-sheet--card {
        margin-top: 16px;
        border-radius: 16px;
        background: var(--bc-share-card);
        overflow: hidden;
      }

      .bc-share-sheet--divider {
        display: block;
        height: 1px;
        margin-left: 70px;
        background: var(--bc-share-divider);
      }

      .bc-share-sheet--row {
        min-height: 56px;
        padding: 8px 16px;
        gap: 14px;
      }

      .bc-share-sheet--tile {
        border-radius: 12px;
      }

      .bc-share-sheet--tile :global(.bc-icon) {
        stroke-width: 1.8;
      }

      .bc-share-sheet--texts {
        flex: 1;
        gap: 2px;
      }

      .bc-share-sheet--headline {
        font-size: 15px;
        line-height: 20px;
        color: var(--bc-text);
      }

      .bc-share-sheet--supporting {
        font-size: 13px;
        line-height: 18px;
      }

      .bc-share-sheet--chevron {
        display: flex;
        flex: none;
        color: var(--bc-text-2);
      }

      :global(.bc-share-sheet--actions) {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 24px;
      }

      /* At the right end (margin, since the sheet's own rules may centre its content). */
      :global(.bc-share-sheet--cancel) {
        width: auto;
        margin-left: auto;
      }

      :global(.bc-share-sheet--cancel) {
        height: 40px;
        padding: 0 12px;
        border: none;
        border-radius: 20px;
        background: none;
        color: var(--bc-dialog-link);
        font: inherit;
        font-size: 14px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
      }
    }
  }
</style>
