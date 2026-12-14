<script>
  // @ts-check
  // « Enregistrer où ? » and « Ouvrir un carnet » (task 2026-12-14-596; docs/mockups/bureau-enregistrer-enregistrer-sous.dc.html,
  // bureau-enregistrer-ouvrir.dc.html): the three places a logbook document can be.
  import DocumentDialog from './DocumentDialog.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /** @type {{ mode: 'save'|'open', name: string, open: boolean, discard: boolean, done: (answer: any) => void }} */
  let { mode, name, open, discard, done } = $props();

  const rows = /** @type {const} */ ([
    ['file', 'pageLine'],
    ['git', 'branchLine'],
    ['webdav', 'globeWide'],
  ]);
  const save = $derived(mode === 'save');
</script>

<DocumentDialog
  title={save ? t('document.places.saveTitle', { name }) : t('document.places.openTitle')}
  text={save || !open ? '' : t(discard ? 'document.places.openTextDiscard' : 'document.places.openText', { name })}
  oncancel={() => done(null)}
>
  <div class="bc-document-places">
    {#each rows as [kind, icon] (kind)}
      <button type="button" class="bc-document-places--row" onclick={() => done(kind)}>
        <span class="bc-document-places--disc"><Icon name={icon} size={22} /></span>
        <span class="bc-document-places--words">
          <span class="bc-document-places--title">{t(`document.places.${kind}`)}</span>
          <span class="bc-document-places--text">{t(`document.places.${kind}${save ? 'Save' : 'Open'}`)}</span>
        </span>
        <span class="bc-document-places--chevron"><Icon name="chevronThin" size={20} weight={2} /></span>
      </button>
    {/each}
  </div>
  {#snippet actions()}
    <button type="button" onclick={() => done(null)}>{t('dialog.cancel')}</button>
  {/snippet}
</DocumentDialog>

<style>
  @layer bc.components {
    .bc-document-places {
      border-radius: 16px;
      overflow: hidden;
      background: var(--bc-surface);
    }

    .bc-document-places--row {
      display: flex;
      align-items: center;
      gap: 16px;
      width: 100%;
      box-sizing: border-box;
      padding: 14px 16px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;

      & + & {
        border-top: 1px solid var(--bc-field-rest);
      }

      &:focus-visible {
        outline: 2px solid var(--bc-dialog-link);
        outline-offset: -2px;
      }

      @media (hover: hover) {
        &:hover {
          background: color-mix(in srgb, var(--bc-text) 5%, transparent);
        }
      }
    }

    .bc-document-places--disc {
      flex: none;
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 20px;
      background: var(--bc-open-benthic-card);
      color: var(--bc-secondary);
    }

    .bc-document-places--words {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-document-places--title {
      font-size: 16px;
      line-height: 20px;
      font-weight: 600;
    }

    .bc-document-places--text {
      font-size: 13px;
      line-height: 17px;
      color: var(--bc-text-2);
    }

    .bc-document-places--chevron {
      flex: none;
      color: var(--bc-text-2);
    }
  }
</style>
