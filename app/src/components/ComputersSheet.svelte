<script>
  // @ts-check
  // « Ordinateurs de cette plongée » (task 2026-11-14-144; detail-ordinateurs-feuille-android.dc.html,
  // detail-ordinateurs-feuille-ios.dc.html): every dive computer of a dive, in the dive's order, the
  // first one « Principal ». Another one becomes the main one through the core (Subsurface's « make
  // first dive computer », edit_dive {"mainComputer": n}): one undoable edit, saved and synced, that
  // Subsurface reads. Its nickname opens « Ordinateurs du carnet » (kept by Subsurface per model and
  // serial number, so it names every dive of that computer). A computer is never removed here.
  // Android: a bottom sheet, a dialog on the tablet. iPhone: a page sheet « Ordinateurs » with OK.
  import { Sheet } from 'framework7-svelte';
  import DialogHandle from './DialogHandle.svelte';
  import Icon from './Icon.svelte';
  import DcTile from './DcTile.svelte';
  import DcDataRow from './DcDataRow.svelte';
  import { ownComputerPhoto } from '../lib/gear-photos.svelte.js';
  import { ios } from '../lib/layout.svelte.js';
  import { formatDate } from '../lib/format.js';
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   opened: boolean,
   *   title: string,
   *   date: string,
   *   computers: { model: string, nickname: string, serial: string, extraData?: [string, string][] }[],
   *   onclose: () => void,
   *   onmain: (index: number) => void,
   *   onrename: (computer: { model: string, serial: string }) => void,
   *   busy?: boolean,
   * }}
   * computers: get_dive's list, in the dive's order (the first is the main one); `onmain` gets the
   * core's index of the computer to put first.
   */
  let { opened, title, date, computers, onclose, onmain, onrename, busy = false } = $props();

  /** The computers that have a model, with their index in the core's list. */
  const rows = $derived(computers.map((c, index) => ({ ...c, index, name: c.nickname || c.model })).filter((c) => c.model));
  const mainIndex = $derived(rows[0]?.index ?? 0);
  /** A second line: the model when a nickname hides it, and the serial number when known. */
  const detail = (/** @type {{ model: string, nickname: string, serial: string }} */ c) =>
    [c.nickname && c.nickname !== c.model ? c.model : '', c.serial ? t('detail.computerSerial', { serial: c.serial }) : ''].filter(Boolean).join(' · ');
</script>

<Sheet
  class="bc-computers-sheet bc-bottom-dialog"
  {opened}
  onSheetClosed={onclose}
  backdrop
  swipeToClose
  push={false}
  aria-label={t('detail.computersTitle')}
>
  <div class="bc-computers-sheet--content" data-bc-scroll>
    {#if !ios}<DialogHandle {onclose} />{/if}
    {#if ios}
      <div class="bc-computers-sheet--ios-bar">
        <span class="bc-computers-sheet--ios-title">{t('detail.computersRow')}</span>
        <button type="button" class="bc-computers-sheet--ok" onclick={onclose}>{t('dialog.ok')}</button>
      </div>
    {:else}
      <div class="bc-computers-sheet--header">
        <h2 class="bc-computers-sheet--title">{t('detail.computersTitle')}</h2>
        <button type="button" class="bc-computers-sheet--close" onclick={onclose}><Icon name="close" /><span class="bc-sr-only">{t('nav.close')}</span></button>
      </div>
    {/if}
    <p class="bc-computers-sheet--subtitle">{[title, date ? formatDate(date) : ''].filter(Boolean).join(' · ')}</p>

    <ul class="bc-computers-sheet--list" role="list">
      {#each rows as c (c.index)}
        {@const main = c.index === mainIndex}
        <li class="bc-computers-sheet--item">
          <svelte:element
            this={ios && !main ? 'button' : 'div'}
            type={ios && !main ? 'button' : undefined}
            class="bc-computers-sheet--row"
            aria-label={ios && !main ? t('detail.makeMainLabel', { name: c.name }) : undefined}
            disabled={ios && !main ? busy : undefined}
            onclick={ios && !main ? () => onmain(c.index) : undefined}
          >
            <DcTile model={c.model} photo={ownComputerPhoto(c.model, c.serial)} />
            <span class="bc-computers-sheet--texts">
              <span class="bc-computers-sheet--name">{c.name}</span>
              {#if detail(c)}<span class="bc-computers-sheet--line">{detail(c)}</span>{/if}
            </span>
            {#if main}
              {#if ios}<Icon name="check" size={22} />{:else}<span class="bc-computers-sheet--main">{t('detail.mainBadge')}</span>{/if}
            {/if}
          </svelte:element>
          <!-- The name is kept by serial number: a computer without one cannot be named. -->
          {#if c.serial}
            <button type="button" class="bc-computers-sheet--rename" aria-label={t('detail.renameComputer', { name: c.name })} onclick={() => onrename(c)}>
              <Icon name="edit" size={20} />
            </button>
          {/if}
          <!-- What this computer stored, under it (task 2026-12-20-634): each computer its own. -->
          <DcDataRow computer={c} />
          {#if !ios && !main}
            <button type="button" class="bc-outlined-button bc-computers-sheet--make-main" disabled={busy} onclick={() => onmain(c.index)}>{t('detail.makeMain')}</button>
          {/if}
        </li>
      {/each}
    </ul>
    <p class="bc-computers-sheet--note">{t(ios ? 'detail.computersNoteIos' : 'detail.computersNote')}</p>
  </div>
</Sheet>

<style>
  @layer bc.components {
    :global(.sheet-modal.bc-computers-sheet) {
      --f7-sheet-bg-color: var(--bc-drawer);
      height: auto;
      max-height: 85%;
      border-radius: 28px 28px 0 0;
    }

    :global(.ios .sheet-modal.bc-computers-sheet) {
      --f7-sheet-bg-color: var(--bc-background);
      border-radius: 10px 10px 0 0;
    }

    .bc-computers-sheet--content {
      padding: 20px 16px calc(16px + var(--bc-safe-bottom));
      overflow-y: auto;
    }

    /* The title and its close button (Christian, 27 November 2026). */
    .bc-computers-sheet--header {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bc-computers-sheet--close {
      flex: none;
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      margin-inline-start: auto;
      padding: 0;
      border: 0;
      border-radius: 24px;
      background: transparent;
      color: var(--bc-text);
      cursor: pointer;
    }

    .bc-computers-sheet--title {
      margin: 0 8px;
      font-size: 22px;
      line-height: 28px;
      font-weight: 400;
      color: var(--bc-text);
    }

    .bc-computers-sheet--ios-bar {
      height: 44px;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
    }

    .bc-computers-sheet--ios-title {
      grid-column: 2;
      font-size: 17px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-computers-sheet--ok {
      grid-column: 3;
      justify-self: end;
      min-width: 44px;
      height: 44px;
      border: none;
      background: none;
      color: var(--bc-secondary);
      font: inherit;
      font-size: 17px;
      font-weight: 600;
    }

    .bc-computers-sheet--subtitle {
      margin: 4px 8px 16px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-computers-sheet--list {
      margin: 0;
      padding: 0;
      list-style: none;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;

      :global(.ios) & {
        border-radius: 10px;
      }
    }

    .bc-computers-sheet--item {
      position: relative;
      padding: 0 8px 0 16px;

      & + .bc-computers-sheet--item {
        border-top: 1px solid var(--bc-row-divider);
      }
    }

    .bc-computers-sheet--row {
      box-sizing: border-box;
      width: 100%;
      min-height: 64px;
      padding: 8px 48px 8px 0;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 12px;

      :global(.bc-icon) {
        flex: none;
        color: var(--bc-text-2);
      }

      /* iPhone: 68 pt rows, so the 48 pt photo has room (detail-ordinateurs-feuille-ios). */
      :global(.ios) & {
        min-height: 68px;
      }
    }

    .bc-computers-sheet--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-computers-sheet--name {
      font-size: 16px;
      line-height: 24px;
    }

    .bc-computers-sheet--line {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-computers-sheet--main {
      flex: none;
      height: 24px;
      padding: 0 10px;
      border-radius: 12px;
      background: var(--bc-secondary-container);
      color: var(--bc-secondary);
      font-size: 12px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
    }

    .bc-computers-sheet--rename {
      position: absolute;
      top: 8px;
      right: 4px;
      width: 48px;
      height: 48px;
      border: none;
      border-radius: 24px;
      background: none;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    /* « Données de l'ordinateur » lined up with the computer's name (detail-ordinateurs-feuille-android: 15 px;
       detail-ordinateurs-feuille-ios: 17 pt, the count 15 pt). */
    .bc-computers-sheet--item :global(.bc-dc-data--toggle) {
      padding: 0 8px 0 60px;

      :global(.ios) & {
        font-size: 17px;
      }
    }

    :global(.ios) .bc-computers-sheet--item :global(.bc-dc-data--count) {
      font-size: 15px;
    }

    .bc-computers-sheet--item :global(.bc-dc-data--list) {
      margin: 0 0 0 60px;
      padding: 0 8px 0 0;
    }

    .bc-computers-sheet--make-main {
      margin: 0 0 12px 36px;
    }

    .bc-computers-sheet--note {
      margin: 12px 8px 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }
  }
</style>
