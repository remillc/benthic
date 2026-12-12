<script>
  // @ts-check
  // The logbook on the start screen (« Fermer le carnet »), both editions (task 2026-11-16-241; mock-ups
  // docs/mockups/bureau-premier-lancement-production-recents.dc.html): a white card with the logbook of this computer, which
  // the row opens again in this window. One logbook since 12 December 2026: the card lists it alone, under « Votre carnet »
  // (it was « Carnets récents », with the files and clouds opened before). The row's text is lib/desktop-recents.js.
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';
  import { formatInstantDate } from '../lib/format.js';
  import { logbooks, openRecent } from '../lib/desktop-logbooks.svelte.js';
  import { recentRows } from '../lib/desktop-recents.js';

  let now = $state(Date.now());

  const rows = $derived(recentRows(logbooks.recent, now, t, formatInstantDate));

  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 30000);
    return () => clearInterval(timer);
  });
</script>

<section class="bc-recent-logbooks" aria-labelledby="bc-recent-logbooks-title">
  <h2 id="bc-recent-logbooks-title" class="bc-recent-logbooks--title">{t('desktopLogbooks.recents.title')}</h2>
  <ul class="bc-recent-logbooks--list">
    {#each rows as row (row.id)}
      <li>
        <button type="button" class="bc-recent-logbooks--row" onclick={() => void openRecent()}>
          <span class="bc-recent-logbooks--tile"><Icon name="desktop" size={20} /></span>
          <span class="bc-recent-logbooks--text">
            <span class="bc-recent-logbooks--name">{row.name}</span>
            <span class="bc-recent-logbooks--detail">
              <span class="bc-recent-logbooks--detail-text">{row.detail}</span>
            </span>
          </span>
          <span class="bc-recent-logbooks--chevron"><Icon name="chevron" size={20} weight={2} /></span>
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  @layer bc.components {
    .bc-recent-logbooks--title {
      margin: 0 0 14px;
      font-size: 24px;
      line-height: 32px;
      font-weight: 500;
      letter-spacing: -0.2px;
    }

    .bc-recent-logbooks--list {
      margin: 0;
      padding: 0;
      list-style: none;
      border-radius: 16px;
      overflow: hidden;
      background: var(--bc-surface);
      & li + li {
        border-top: 1px solid var(--bc-release-divider);
      }
    }

    .bc-recent-logbooks--row {
      box-sizing: border-box;
      width: 100%;
      min-height: 64px;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 0 16px;
      border: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
      transition: background-color 0.15s;

      @media (hover: hover) {
        &:hover {
          background: var(--bc-release-hover);
        }
      }

      &:focus-visible {
        outline: 2px solid var(--bc-release-row-main);
        outline-offset: -2px;
      }
    }

    .bc-recent-logbooks--tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-surface-2);
      color: var(--bc-text);
    }

    .bc-recent-logbooks--text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-recent-logbooks--name {
      font-size: 16px;
      line-height: 22px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-recent-logbooks--detail {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 14px;
      line-height: 19px;
      color: var(--bc-text-2);
    }

    .bc-recent-logbooks--detail-text {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .bc-recent-logbooks--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    @media (prefers-reduced-motion: reduce) {
      .bc-recent-logbooks--row {
        transition: none;
      }
    }
  }
</style>
