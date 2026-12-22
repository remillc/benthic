<script>
  // @ts-check
  // The look of the logbook document's dialogs (Benthic Desktop, task 2026-12-14-596; docs/mockups/bureau-enregistrer-*.dc.html) over the
  // common dialog (Md3Dialog): the page's background, 24 px around, link-coloured buttons and a filled one.
  import BenthicPlusChip from './BenthicPlusChip.svelte';
  import Md3Dialog from './Md3Dialog.svelte';

  /**
   * @type {{
   *   title: string,
   *   text?: string,
   *   width?: number,
   *   role?: 'dialog'|'alertdialog',
   *   oncancel?: () => void,
   *   chip?: boolean,
   *   children?: import('svelte').Snippet,
   *   actions?: import('svelte').Snippet,
   * }}
   * `chip`: the « Benthic+ » chip above the title (docs/mockups/bureau-transfert-*.dc.html). `oncancel`: Escape and a click beside; left out when the diver has to answer. No `actions`: a dialog that closes by itself.
   */
  let { title, text = '', width = 560, role = 'dialog', oncancel = () => {}, chip = false, children, actions } = $props();
</script>

{#snippet none()}{/snippet}
{#snippet plus()}<span class="bc-document-dialog--chip"><BenthicPlusChip onSheet star /></span>{/snippet}

<Md3Dialog {title} {role} {oncancel} class="bc-document-dialog bc-document-dialog--{width}" icon={chip ? plus : undefined} centered={false} actions={actions ?? none}>
  {#if text}<p class="bc-document-dialog--text" class:bc-document-dialog--before={!!children}>{text}</p>{/if}
  {@render children?.()}
</Md3Dialog>

<style>
  @layer bc.components {
    :global(.bc-md3-dialog.bc-document-dialog .bc-md3-dialog--surface) {
      width: min(560px, calc(100% - 48px));
      background: var(--bc-background);
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
    }

    :global(.bc-md3-dialog.bc-document-dialog--600 .bc-md3-dialog--surface) {
      width: min(600px, calc(100% - 48px));
    }

    :global(.bc-md3-dialog.bc-document-dialog--620 .bc-md3-dialog--surface) {
      width: min(620px, calc(100% - 48px));
    }

    :global(.bc-md3-dialog.bc-document-dialog .bc-md3-dialog--content) {
      padding: 0 24px;
    }

    :global(.bc-md3-dialog.bc-document-dialog .bc-md3-dialog--actions) {
      margin: 24px 24px 0;

      &:not(:has(:global(button))) {
        display: none;
      }

      :global(button) {
        color: var(--bc-dialog-link);
        font-weight: 600;
        letter-spacing: normal;

        &:disabled {
          cursor: default;
          opacity: 0.38;
        }
      }

      :global(button.bc-document-dialog--main) {
        padding: 0 20px;
        background: var(--bc-secondary);
        color: var(--bc-on-secondary);
      }

      :global(button.bc-document-dialog--danger) {
        padding: 0 20px;
        background: var(--bc-open-benthic-danger);
        color: var(--bc-background);
      }
    }

    .bc-document-dialog--text {
      margin: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
      overflow-wrap: anywhere;
    }

    .bc-document-dialog--chip {
      display: block;
      margin-bottom: 12px;
      line-height: 0;
    }

    .bc-document-dialog--before {
      margin-bottom: 16px;

      &:has(+ :global(.bc-document-transfer--text)) {
        margin-bottom: 12px;
      }
    }

    /* The forms of a place (DocumentGit, DocumentWebdav, the password asked again). */
    :global(.bc-document-form) {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    :global(.bc-document-form--note) {
      margin: 14px 0 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    :global(.bc-document-form--help) {
      margin: 0;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    :global(.bc-document-form--warning) {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin: 14px 0 0;
      padding: 12px 14px;
      border-radius: 8px;
      background: var(--bc-open-benthic-danger-tile);
      color: var(--bc-text);
      font-size: 14px;
      line-height: 20px;
    }

    :global(.bc-document-form--link) {
      align-self: flex-start;
      width: auto;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-dialog-link);
      font: inherit;
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
      cursor: pointer;

      &:hover {
        text-decoration: underline;
      }
    }

    :global(.bc-document-form--browse) {
      flex: none;
      width: auto;
      height: 48px;
      padding: 0 18px;
      border: 1px solid var(--bc-outline);
      border-radius: 24px;
      background: none;
      color: var(--bc-dialog-link);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;

      &:disabled {
        cursor: default;
        opacity: 0.38;
      }
    }
  }
</style>
