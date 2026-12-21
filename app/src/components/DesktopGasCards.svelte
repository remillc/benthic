<script>
  // @ts-check
  // The tiles of the desktop detail's Gaz tab (tasks 2026-11-16-262 and 2026-11-24-382; mock-ups
  // bureau-carnet-onglet-gaz and its CCR and pSCR variants, android-tablette-detail-onglet-gaz-*): one tile per cylinder
  // with the drawn cylinder, the gas, the type and the pressures; in a rebreather dive one wide tile (CCR, about 308 px)
  // or one 148 px tile (pSCR) holds the unit and its cylinders, with « Diluant » right-aligned so that it ends at the
  // diluent cylinder and « Oxygène » left-aligned so that it starts at the oxygen cylinder; bailouts are ordinary tiles.
  // The selected one has a neutral background and a dark 2 dp outline (not blue); then a dashed « Ajouter une bouteille »
  // tile and the legend. The colours are the drawing's own tokens (--bc-cylinder-*) and the card tokens of theme.css
  // (--bc-gas-card-*).
  import CylinderDrawing from './CylinderDrawing.svelte';
  import RebreatherDrawing from './RebreatherDrawing.svelte';
  import Icon from './Icon.svelte';
  import { t } from '../lib/i18n.js';

  /**
   * `tiles` come from gasTiles (lib/desktop-detail.js); `selected` is the key of the chosen tile.
   * @type {{
   *   tiles: ReturnType<typeof import('../lib/desktop-detail.js').gasTiles>,
   *   selected: string,
   *   onselect: (key: string) => void,
   *   onadd: () => void,
   *   editable?: boolean,
   *   chevron?: boolean,
   *   onedit?: (key: string) => void,
   *   litres?: boolean,
   * }}
   * editable (a phone, tasks 2026-11-26-401 and 403): a touch on a tile opens its edit dialog (onedit). chevron: every tile shows the
   * chevron at its right, vertically centred (every device since task 2026-11-26-410, the desktop opening a dialog too). The rebreather tile names the
   * oxygen first: the drawing is mirrored and « Oxygène » is the left block, « Diluant » the right one.
   * Under the pressures, what the cylinder gave (task 2026-12-21-640): litres (the desktop app, bureau-carnet-onglet-gaz) a
   * block under a rule, « 162 bar · 1 798 L » over « consommés », 168 px tiles; otherwise one bold line, « 800 psi consommés »
   * (detail-onglets-gaz-android, ios-detail-onglets-gaz). « non utilisée » for a cylinder not breathed; each switch to it,
   * « Passage : 21 m, 44 min ». The rebreather's two sides always take the one line, without the switches (a return to the loop).
   */
  let { tiles, selected, onselect, onadd, editable = false, chevron = false, onedit = () => {}, litres = false } = $props();

  const marks = $derived({ diluent: t('detail.rebreatherMarks.diluent'), oxygen: t('detail.rebreatherMarks.oxygen'), bailout: t('detail.rebreatherMarks.bailout') });
  /** The drawing's fill of a card. @param {{ ratio: number, startRatio: number|null, hatched: boolean }|undefined} card */
  const fill = (card) => (card ? { ratio: card.ratio, startRatio: card.startRatio, hatched: card.hatched } : null);
</script>

{#snippet switchLines(/** @type {{ depth: string, time: string }[]} */ switches)}
  {#each switches as s, i (i)}
    <span class="bc-desktop-gas-cards--switch"
      ><svg class="bc-desktop-gas-cards--switch-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7h6v12H9z M10 7V5h4v2" /></svg
      >{t('desktopDetail.switchCard', s)}</span
    >
  {/each}
{/snippet}
{#snippet usage(/** @type {ReturnType<typeof import('../lib/desktop-detail.js').gasCards>[number]} */ card, /** @type {boolean} */ block, /** @type {boolean} */ switches = true)}
  {#if card.unused}
    <span class="bc-desktop-gas-cards--line bc-desktop-gas-cards--unused">{t('desktopDetail.notUsed')}</span>
  {:else if block}
    {#if card.usedPressure || card.usedVolume || card.switches.length}
      <span class="bc-desktop-gas-cards--used-block">
        {#if card.usedPressure || card.usedVolume}
          <span class="bc-desktop-gas-cards--used bc-value">{[card.usedPressure, card.usedVolume].filter(Boolean).join(' · ')}</span>
          <span class="bc-desktop-gas-cards--line">{t('desktopDetail.usedCaption')}</span>
        {/if}
        {@render switchLines(card.switches)}
      </span>
    {/if}
  {:else}
    {#if card.usedPressure}<span class="bc-desktop-gas-cards--line bc-desktop-gas-cards--used bc-value">{t('desktopDetail.usedCard', { value: card.usedPressure })}</span>{/if}
    {#if switches}{@render switchLines(card.switches)}{/if}
  {/if}
{/snippet}

<div class="bc-desktop-gas-cards" class:bc-desktop-gas-cards--litres={litres} role="group" aria-label={t('desktopDetail.gasCards')}>
  {#each tiles as tile (tile.key)}
    <button
      type="button"
      class="bc-desktop-gas-cards--card"
      class:bc-desktop-gas-cards--selected={tile.key === selected}
      class:bc-desktop-gas-cards--wide={tile.kind === 'ccr'}
      class:bc-desktop-gas-cards--editable={chevron || editable}
      data-tile={tile.key}
      aria-pressed={tile.key === selected}
      aria-label={editable ? t('desktopDetail.editTileLabel', { label: tile.label }) : tile.label}
      onclick={() => {
        onselect(tile.key);
        if (editable) onedit(tile.key);
      }}
    >
      {#if chevron || editable}<span class="bc-desktop-gas-cards--chevron" aria-hidden="true"><Icon name="chevron" size={24} /></span>{/if}
      {#if tile.kind === 'cylinder' && tile.card}
        <CylinderDrawing ratio={tile.card.ratio} startRatio={tile.card.startRatio} hatched={tile.card.hatched} width={64} />
        <span class="bc-desktop-gas-cards--gas">{tile.title}</span>
        {#each tile.lines as line, i (i)}<span class="bc-desktop-gas-cards--line" class:bc-value={i === tile.lines.length - 1 && tile.lines.length > 1}>{line}</span>{/each}
        {@render usage(tile.card, litres)}
      {:else if tile.kind === 'ccr'}
        {@const dil = tile.parts.find((p) => p.role === 'diluent')}
        {@const oxy = tile.parts.find((p) => p.role === 'oxygen')}
        <RebreatherDrawing compact mirrored diluent={fill(dil?.card)} oxygen={fill(oxy?.card)} {marks} />
        <!-- Oxygène (left) ends at the oxygen cylinder, Diluant (right) starts at the diluent cylinder (the cylinders are 108 and 96 px from the text box's right and left edges). -->
        <span class="bc-desktop-gas-cards--unit-text" class:bc-desktop-gas-cards--unit-text-used={tile.parts.some((p) => p.card.unused || p.card.usedPressure)}>
          {#if oxy}
            <span class="bc-desktop-gas-cards--part bc-desktop-gas-cards--part-oxy">
              <span class="bc-desktop-gas-cards--gas">{oxy.title}</span>
              {#each oxy.lines as line, i (i)}<span class="bc-desktop-gas-cards--line" class:bc-value={i > 0}>{line}</span>{/each}
              {@render usage(oxy.card, false, false)}
            </span>
          {/if}
          {#if dil}
            <span class="bc-desktop-gas-cards--part bc-desktop-gas-cards--part-dil">
              <span class="bc-desktop-gas-cards--gas">{dil.title}</span>
              {#each dil.lines as line, i (i)}<span class="bc-desktop-gas-cards--line" class:bc-value={i > 0}>{line}</span>{/each}
              {@render usage(dil.card, false, false)}
            </span>
          {/if}
        </span>
      {:else if tile.kind === 'pscr'}
        {@const mix = tile.parts[0]}
        <RebreatherDrawing compact variant="pscr" diluent={fill(mix?.card)} {marks} />
        {#if mix}
          <span class="bc-desktop-gas-cards--centred">
            <span class="bc-desktop-gas-cards--gas">{mix.title}</span>
            {#each mix.lines as line, i (i)}<span class="bc-desktop-gas-cards--line" class:bc-value={i > 0}>{line}</span>{/each}
            {@render usage(mix.card, false, false)}
          </span>
        {/if}
      {/if}
    </button>
  {/each}
  <button type="button" class="bc-desktop-gas-cards--add" onclick={onadd}>
    <Icon name="plus" size={24} />
    <span class="bc-desktop-gas-cards--add-title">{t('desktopDetail.addCylinder')}</span>
    <span class="bc-desktop-gas-cards--add-sub">{t('desktopDetail.addCylinderUses')}</span>
  </button>
  <div class="bc-desktop-gas-cards--legend">
    <span class="bc-desktop-gas-cards--legend-item"><span class="bc-desktop-gas-cards--swatch bc-desktop-gas-cards--swatch-start"></span>{t('desktopDetail.legendStart')}</span>
    <span class="bc-desktop-gas-cards--legend-item"><span class="bc-desktop-gas-cards--swatch bc-desktop-gas-cards--swatch-end"></span>{t('desktopDetail.legendEnd')}</span>
  </div>
</div>

<style>
  @layer bc.components {
    .bc-desktop-gas-cards {
      display: flex;
      flex-wrap: wrap;
      align-items: stretch;
      gap: 12px;
    }

    .bc-desktop-gas-cards--card,
    .bc-desktop-gas-cards--add {
      box-sizing: border-box;
      width: 148px;
      padding: 12px 8px 10px;
      border-radius: 14px;
      border: 2px solid transparent;
      background: none;
      font: inherit;
      color: var(--bc-text);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      cursor: pointer;
    }

    /* The chevron of an editable tile: 24 dp, 8 dp from the right edge, centred on the tile (task 2026-11-26-401). */
    .bc-desktop-gas-cards--editable {
      position: relative;
    }

    .bc-desktop-gas-cards--chevron {
      position: absolute;
      top: 50%;
      inset-inline-end: 8px;
      transform: translateY(-50%);
      display: flex;
      color: var(--bc-text-2);
    }

    /* A tile not selected: a 1 dp grey outline (task 2026-12-21-640, as every board draws it); the padding keeps its size. */
    .bc-desktop-gas-cards--card:not(.bc-desktop-gas-cards--selected) {
      border: 1px solid var(--bc-gas-card-outline);
      padding: 13px 9px 11px;
    }

    .bc-desktop-gas-cards--card:hover {
      background: color-mix(in srgb, var(--bc-text) 4%, transparent);
    }

    /* Neutral background and a dark 2 dp outline, never blue. */
    .bc-desktop-gas-cards--card.bc-desktop-gas-cards--selected {
      border-color: var(--bc-gas-card-selected-outline);
      background: var(--bc-gas-card-selected);
    }

    /* The rebreather tile (CCR): 308 px, the 170 px drawing and its two text blocks. */
    .bc-desktop-gas-cards--wide {
      width: 308px;
      gap: 6px;
    }

    .bc-desktop-gas-cards--unit-text {
      position: relative;
      width: 170px;
      height: 58px;
    }

    .bc-desktop-gas-cards--part {
      position: absolute;
      top: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
      white-space: nowrap;
    }

    .bc-desktop-gas-cards--part-oxy {
      right: 108px;
      align-items: flex-end;
    }

    .bc-desktop-gas-cards--part-dil {
      left: 96px;
      align-items: flex-start;
    }

    .bc-desktop-gas-cards--part .bc-desktop-gas-cards--gas {
      margin-top: 0;
    }

    .bc-desktop-gas-cards--centred {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }

    .bc-desktop-gas-cards--centred .bc-desktop-gas-cards--gas {
      margin-top: 0;
    }

    .bc-desktop-gas-cards--gas {
      margin-top: 4px;
      font-size: 16px;
      font-weight: 600;
    }

    .bc-desktop-gas-cards--line {
      font-size: 13px;
      color: var(--bc-text-2);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }

    /* What the cylinder gave (task 2026-12-21-640). */
    .bc-desktop-gas-cards--used {
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-desktop-gas-cards--used-block {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--bc-surface-container-highest);
      align-self: stretch;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
    }

    .bc-desktop-gas-cards--unused {
      font-style: italic;
    }

    .bc-desktop-gas-cards--switch {
      margin-top: 4px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: var(--bc-text);
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .bc-desktop-gas-cards--switch-icon {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The desktop's tiles are wider for the litres and the switch (bureau-carnet-onglet-gaz): 168 px, the add tile 120 px. */
    .bc-desktop-gas-cards--litres .bc-desktop-gas-cards--card:not(.bc-desktop-gas-cards--wide) {
      width: 168px;
    }

    .bc-desktop-gas-cards--litres .bc-desktop-gas-cards--add {
      width: 120px;
    }

    /* The detail pane is about 30 px narrower than the board's: as the board draws it (its tiles shrink to about 146 px, the
       add tile to 104 px, the legend's words wrap), two cylinders, the add tile and the legend stay on one line from a 496 px
       row; wider, the tiles grow back to 168 px (Christian, 21 December 2026). */
    .bc-desktop-gas-cards--litres .bc-desktop-gas-cards--card:not(.bc-desktop-gas-cards--wide) {
      flex: 1 1 142px;
      min-width: 0;
      max-width: 168px;
    }

    .bc-desktop-gas-cards--litres .bc-desktop-gas-cards--add {
      flex: 0 1 104px;
      max-width: 120px;
    }

    .bc-desktop-gas-cards--litres .bc-desktop-gas-cards--legend {
      flex: 1 0 64px;
      min-width: 64px;
    }

    /* The rebreather's two sides with their used line. */
    .bc-desktop-gas-cards--unit-text.bc-desktop-gas-cards--unit-text-used {
      height: 77px;
    }

    .bc-desktop-gas-cards--add {
      justify-content: center;
      gap: 8px;
      border: 2px dashed var(--bc-gas-card-add-outline);
      color: var(--bc-text-2);
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 4%, transparent);
      }
    }

    .bc-desktop-gas-cards--add-title {
      font-size: 14px;
      font-weight: 500;
      text-align: center;
    }

    .bc-desktop-gas-cards--add-sub {
      font-size: 12px;
      text-align: center;
    }

    .bc-desktop-gas-cards--legend {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 10px;
      margin-inline-start: 8px;
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-desktop-gas-cards--legend-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .bc-desktop-gas-cards--swatch {
      width: 14px;
      height: 14px;
      border-radius: 4px;
    }

    .bc-desktop-gas-cards--swatch-start {
      background: var(--bc-cylinder-breathed);
      border: 1px solid var(--bc-cylinder-water-top);
    }

    .bc-desktop-gas-cards--swatch-end {
      background: linear-gradient(180deg, var(--bc-cylinder-water-top), var(--bc-cylinder-water-bottom));
    }
  }
</style>
