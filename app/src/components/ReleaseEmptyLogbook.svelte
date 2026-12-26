<script>
  // @ts-check
  // The empty logbook of the release edition on a tablet (task 2026-11-15-220, part 2; mock-ups
  // docs/mockups/android-tablette-carnet-vide-paysage.dc.html and ipad-carnet-vide.dc.html): in the detail pane, a
  // centred column (520 dp of content on Android, 480 pt on iPad) with the title and its line, « Télécharger mes plongées », then a
  // paper with « Importer un fichier », « Télécharger depuis divelogs.de » and « Noter une plongée à la main ». No
  // drawing above the title (task 2026-12-07-546). Every « Créer le carnet » of the first launch lands here. Drawn by
  // pages/Logbook.svelte over the empty detail pane. Task 2026-12-26-679: « Télécharger mes plongées » filled in Benthic blue,
  // and « Explorer un carnet d’exemple » under the paper (`sample`), which opens the sample logbook (the demo).
  import { theme } from 'framework7-svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { demo, tryDemo } from '../lib/demo.svelte.js';

  /**
   * @type {{
   *   downloadRoute: string,
   *   choices: { key: string, icon: 'download'|'cloud'|'edit'|'qr', text: string, note: string }[],
   *   routes: Record<string, string>,
   *   onchoose: (key: string) => void,
   *   sample?: boolean,
   * }}
   */
  let { downloadRoute, choices, routes, onchoose, sample = false } = $props();
</script>

<div class="bc-release-empty">
  <div class="bc-release-empty--column">
    <h2 class="bc-release-empty--title">{t('logbook.emptyTitle')}</h2>
    <p class="bc-release-empty--text">{t('logbook.emptyText')}</p>
    <a href={downloadRoute} class="bc-release-empty--download">
      <Icon name="diveComputer" size={20} weight={2} />{t('logbook.emptyDownload')}
    </a>
    <nav class="bc-release-empty--paper" aria-label={t('logbook.emptyOthers')}>
      {#each choices as c (c.key)}
        <a href={routes[c.key] ?? '#'} class="bc-release-empty--row" onclick={(e) => { e.preventDefault(); onchoose(c.key); }}>
          <span class="bc-release-empty--tile"><Icon name={c.icon} size={theme.ios ? 20 : 22} weight={2} /></span>
          <span class="bc-release-empty--texts">
            <span class="bc-release-empty--row-title">{c.text}</span>
            <span class="bc-release-empty--row-note">{c.note}</span>
          </span>
          <span class="bc-release-empty--chevron"><Icon name="chevron" size={20} weight={2} /></span>
        </a>
      {/each}
    </nav>
    {#if sample}
      <button type="button" class="bc-release-empty--sample" disabled={demo.busy} onclick={() => void tryDemo()}>{t('logbook.emptySample')}</button>
    {/if}
  </div>
</div>

<style>
  @layer bc.components {
    /* Over the empty detail pane of the list-and-detail pair: to the right of the rail and the list. */
    .bc-release-empty {
      position: fixed;
      top: 0;
      bottom: 0;
      right: 0;
      left: calc(var(--bc-rail-room, 96px) + var(--f7-page-master-width, 340px));
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow-y: auto;
      background: var(--bc-background);
    }

    /* The pane is not empty any more (a dive form, the download): the column leaves. The empty pane's own page (after
       the last dive is deleted, or a pane closed) keeps it. */
    :global(.view-master-detail:has(.page-master-detail:not(.bc-pane-empty))) .bc-release-empty {
      display: none;
    }

    .bc-release-empty--column {
      box-sizing: border-box;
      width: min(568px, 100%);
      padding: 24px;
      display: flex;
      flex-direction: column;
    }

    .bc-release-empty--title {
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 500;
    }

    .bc-release-empty--text {
      margin: 4px 0 24px;
      font-size: 16px;
      line-height: 23px;
      color: var(--bc-text-2);
    }

    .bc-release-empty--download {
      box-sizing: border-box;
      height: 56px;
      border-radius: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      background: var(--bc-empty-download);
      color: var(--bc-on-empty-download);
      font-size: 16px;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;

      @media (hover: hover) {
        &:hover {
          opacity: 0.88;
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: 2px;
      }
    }

    .bc-release-empty--sample {
      align-self: center;
      margin-top: 20px;
      min-height: 40px;
      padding: 0 12px;
      border: none;
      border-radius: 20px;
      background: none;
      color: var(--bc-release-link);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;

      :global(.ios) & {
        font-size: 17px;
      }
    }

    .bc-release-empty--paper {
      margin-top: 14px;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-release-empty--row {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 10px 16px;
      border-bottom: 1px solid var(--bc-release-divider);
      color: var(--bc-text);
      text-decoration: none;
      cursor: pointer;
      transition: background-color 0.15s;

      &:last-child {
        border-bottom: none;
      }

      @media (hover: hover) {
        &:hover {
          background: var(--bc-surface-2);
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: -2px;
      }
    }

    .bc-release-empty--tile {
      flex: none;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-release-tile);
      color: var(--bc-release-tile-icon);
    }

    .bc-release-empty--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-release-empty--row-title {
      font-size: 16px;
      line-height: 21px;
      font-weight: 600;
    }

    .bc-release-empty--row-note {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-release-empty--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    /* Portrait: the list pane takes the whole width (App.svelte), the column sits under the band in the page. */
    @media (orientation: portrait) {
      .bc-release-empty {
        position: static;
        padding: 24px 0 32px;
        overflow: visible;
      }

    }

    /* iPad (mock-up ipad-carnet-vide): a 480 pt column, the large bold title, the 50 pt button with 14 pt corners and an
       inset grouped list (12 pt corners, 36 pt tiles, hairline separators). */
    :global(.ios) {
      & .bc-release-empty--column {
        width: min(528px, 100%);
      }

      & .bc-release-empty--title {
        font-size: 28px;
        line-height: 34px;
        font-weight: 700;
      }

      & .bc-release-empty--text {
        margin: 6px 0 20px;
        font-size: 17px;
        line-height: 22px;
      }

      & .bc-release-empty--download {
        height: 50px;
        border-radius: 14px;
        gap: 8px;
        font-size: 17px;
      }

      & .bc-release-empty--paper {
        margin-top: 16px;
        border-radius: 12px;
      }

      & .bc-release-empty--row {
        gap: 12px;
        border-bottom: 0.5px solid var(--bc-separator);

        &:last-child {
          border-bottom: none;
        }
      }

      & .bc-release-empty--tile {
        width: 36px;
        height: 36px;
        border-radius: 10px;
        color: var(--bc-secondary);
      }

      & .bc-release-empty--row-title {
        font-size: 17px;
        line-height: 22px;
        font-weight: 400;
      }

      & .bc-release-empty--row-note {
        color: var(--bc-ios-secondary-label);
      }

      & .bc-release-empty--chevron {
        color: var(--bc-ios-chevron);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-release-empty--row {
        transition: none;
      }
    }
  }
</style>
