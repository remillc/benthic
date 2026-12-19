<script>
  // @ts-check
  // The maintenance history on a piece's sheet (task 2026-11-30-452, docs/mockups/equipement/*-fiche): under « Détails », the
  // title with « Noter un entretien » on its right (the existing note dialog), the entries of every reminder of the piece on
  // one white card, newest first (a round tile with an icon for the kind, the kind or task, « date · par qui · coût », the
  // note), then « Exporter l'historique » (the existing PDF). With no entry: the empty line and the note button only. Shown
  // for the types that take a reminder (lib/maintenance.js hasReminders).
  import Icon from './Icon.svelte';
  import { gear, readPhoto } from '../lib/inventory.svelte.js';
  import { historyRows, exportHistory } from '../lib/maintenance-export.js';
  import { taskLabel } from '../lib/maintenance-text.js';
  import { letterPaper } from '../lib/share.js';
  import { desktopApp } from '../lib/layout.svelte.js';
  import { formatDate, formatMonthYear, formatNumber } from '../lib/format.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { t, tValue } from '../lib/i18n.js';

  /**
   * `piece`: the piece; `dives`: its dive count, for the PDF; `next`: its next maintenance in words, for the PDF; `noteHref`:
   * the note dialog's address; `onnote`: opens it.
   * @type {{ piece: import('../lib/inventory.js').Gear, dives: number, next: string, noteHref: string, onnote: () => void }}
   */
  let { piece, dives, next, noteHref, onnote } = $props();

  const items = $derived(gear.maintenance.filter((m) => m.gearId === piece.id));
  /** The entries of every reminder of the piece, newest first. */
  const entries = $derived(
    items
      .flatMap((item) => (item.history ?? []).map((h) => ({ ...h, item })))
      .sort((a, b) => (a.doneOn < b.doneOn ? 1 : a.doneOn > b.doneOn ? -1 : 0)),
  );
  let exporting = $state(false);

  /** The icon of an entry: a spanner for a service, an eye for an inspection, a shield for a hydrostatic test, sliders for an adjustment. @param {(typeof entries)[number]} h */
  function iconOf(h) {
    if (h.kind === 'adjustment') return 'adjustment';
    if (h.kind === 'inspection' || (h.kind === 'service' && h.item.task === 'inspection')) return 'inspection';
    if (h.kind === 'service' && h.item.task === 'hydrostatic') return 'hydrostatic';
    return 'service';
  }

  /** @param {number} cost */
  const money = (cost) => formatNumber(cost, Number.isInteger(cost) ? 0 : 2);

  /** @param {(typeof entries)[number]} h */
  const lineOf = (h) =>
    [h.item.task === 'hydrostatic' ? formatMonthYear(h.doneOn) : formatDate(h.doneOn), h.doneBy ? t('maintenance.piece.by', { who: h.doneBy }) : t('maintenance.piece.byYou'), h.cost != null ? money(h.cost) : '']
      .filter(Boolean)
      .join(' · ');

  /** « Exporter l'historique »: the PDF of the maintenance history (task 2026-11-19-308, ent-historique-pdf). */
  async function exportPieceHistory() {
    if (exporting) return;
    exporting = true;
    try {
      await exportHistory(
        { name: piece.name, typeLabel: tValue('gear.inventory.type', piece.type, 'other'), note: piece.note, serial: piece.serial, purchasedOn: piece.purchasedOn, dives, next, rows: historyRows(items) },
        { letter: letterPaper(), readPhoto, desktop: desktopApp },
      );
    } catch (e) {
      console.error('Export the maintenance history', e);
      showSnackbar(t('maintenance.export.failed'));
    } finally {
      exporting = false;
    }
  }
</script>

<div class="bc-piece-history">
  <div class="bc-piece-history--head">
    <h3 class="bc-piece-history--title">{t('maintenance.piece.history')}</h3>
    {#if !piece.retired}
      <a
        href={noteHref}
        class="bc-piece-history--button external"
        role="button"
        aria-disabled={gear.readOnly}
        onclick={(e) => {
          e.preventDefault();
          onnote();
        }}><Icon name="plusMark" size={18} />{t('maintenance.piece.note')}</a
      >
    {/if}
  </div>

  {#if entries.length}
    <ul class="bc-piece-history--list">
      {#each entries as h (h.id)}
        <li class="bc-piece-history--entry">
          <span class="bc-piece-history--tile" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24">
              {#if iconOf(h) === 'adjustment'}
                <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
              {:else if iconOf(h) === 'inspection'}
                <circle cx="12" cy="12" r="3" /><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
              {:else if iconOf(h) === 'hydrostatic'}
                <path d="M9 12l2 2 4-4" /><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
              {:else}
                <path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L4 16.7 7.3 20l5.3-5.3a4 4 0 0 0 5.1-5.4l-2.4 2.4-2.6-.6-.6-2.6z" />
              {/if}
            </svg>
          </span>
          <span class="bc-piece-history--texts">
            <span class="bc-piece-history--kind">{h.kind === 'service' ? taskLabel(h.item) : tValue('maintenance.kind', h.kind, 'other')}</span>
            <span class="bc-piece-history--line">{lineOf(h)}</span>
            {#if h.notes}<span class="bc-piece-history--notes">{h.notes}</span>{/if}
          </span>
        </li>
      {/each}
    </ul>
    <button type="button" class="bc-piece-history--button bc-piece-history--export" disabled={exporting} onclick={exportPieceHistory}><Icon name="download" size={18} />{t('maintenance.export.button')}</button>
  {:else}
    <p class="bc-piece-history--none">{t('maintenance.piece.historyEmpty')}</p>
  {/if}
</div>

<style>
  @layer bc.components {
    .bc-piece-history--head {
      margin: 24px 16px 8px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .bc-piece-history--title {
      margin: 0;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
    }

    .bc-piece-history--button {
      height: 40px;
      width: auto;
      padding: 0 12px 0 8px;
      border: none;
      border-radius: 20px;
      background: transparent;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;

      &[aria-disabled='true'],
      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-piece-history--export {
      margin: 8px 16px 0 8px;
      padding-inline: 12px;
    }

    .bc-piece-history--list {
      margin: 0 16px;
      padding: 0;
      list-style: none;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-piece-history--entry {
      padding: 12px 16px;
      display: flex;
      align-items: flex-start;
      gap: 12px;

      & + & {
        border-top: 1px solid var(--bc-separator);
      }
    }

    .bc-piece-history--tile {
      flex: none;
      width: 36px;
      height: 36px;
      border-radius: 18px;
      background: var(--bc-release-tile);
      display: flex;
      align-items: center;
      justify-content: center;

      svg {
        fill: none;
        stroke: var(--bc-text);
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-piece-history--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-piece-history--kind {
      font-size: 15px;
      line-height: 20px;
      font-weight: 500;
    }

    .bc-piece-history--line,
    .bc-piece-history--notes {
      font-size: 13px;
      line-height: 18px;
      overflow-wrap: anywhere;
    }

    .bc-piece-history--line {
      color: var(--bc-text-2);
    }

    .bc-piece-history--none {
      margin: 0 20px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
  }
</style>
