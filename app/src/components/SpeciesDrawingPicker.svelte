<script>
  // @ts-check
  // « Choisir un dessin » (task 2026-12-24-673; *-faune-saisie-dessins): the species drawings (tasks 665–671) by group, each with its
  // short label, the current choice outlined. A touch chooses and goes back to « Nouvelle espèce »; the ← goes back without a change.
  import SpeciesDialog from './SpeciesDialog.svelte';
  import { t } from '../lib/i18n.js';
  import { DRAWING_GROUPS, speciesDrawing } from '../lib/species-drawings.js';

  /** @type {{ name: string, value: string|null, onpick: (key: string) => void, onback: () => void }} */
  let { name, value, onpick, onback } = $props();
</script>

<SpeciesDialog title={t('species.pickDrawingTitle')} width={860} top={16} compact closeButton={false} class="bc-species-drawings" onclose={onback} {onback} backLabel={t('species.back')}>
  <p class="bc-species-drawings--line">{name.trim() ? t('species.pickDrawingLine', { name: name.trim() }) : t('species.pickDrawingLineNoName')}</p>
  <div class="bc-species-drawings--groups">
    {#each DRAWING_GROUPS as g (g.group)}
      <section class="bc-species-drawings--group">
        <h3 class="bc-species-drawings--heading">{t(`species.drawingGroup.${g.group}`)}</h3>
        <div class="bc-species-drawings--row">
          {#each g.keys as key (key)}
            {@const art = speciesDrawing(key)}
            <button type="button" class="bc-species-drawings--tile" class:bc-species-drawings--chosen={value === key} aria-pressed={value === key} onclick={() => onpick(key)}>
              <span class="bc-species-drawings--art" style="background: {art.background}">
                <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true"><path d={art.path} /></svg>
              </span>
              <span class="bc-species-drawings--label">{t(`species.drawingName.${key}`)}</span>
            </button>
          {/each}
        </div>
      </section>
    {/each}
  </div>
</SpeciesDialog>

<style>
  @layer bc.components {
    .bc-species-drawings--line {
      margin: 0 24px 14px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-species-drawings--groups {
      padding: 0 24px 4px;
      display: flex;
      flex-wrap: wrap;
      gap: 20px 32px;
    }

    .bc-species-drawings--heading {
      margin: 0 0 8px;
      font-family: inherit;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-species-drawings--row {
      display: flex;
      gap: 8px;
    }

    .bc-species-drawings--tile {
      width: 76px;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--bc-text);
      font: inherit;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }

    .bc-species-drawings--art {
      width: 72px;
      height: 72px;
      box-sizing: border-box;
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;

      & svg {
        fill: none;
        stroke: var(--bc-on-species-placeholder);
        stroke-width: 1.4;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-species-drawings--label {
      font-size: 12px;
      line-height: 15px;
      text-align: center;
    }

    .bc-species-drawings--chosen {
      & .bc-species-drawings--art {
        outline: 3px solid var(--bc-species-accent);
        outline-offset: 2px;
      }

      & .bc-species-drawings--label {
        color: var(--bc-species-accent);
        font-weight: 600;
      }
    }
  }
</style>
