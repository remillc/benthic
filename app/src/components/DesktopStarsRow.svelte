<script>
  // @ts-check
  // « Note » and « Visibilité » of the desktop detail's Appréciation card (task 2026-11-23-376): five stars of 26 px (filled
  // when on, outlined when off) in 36 px targets, then « N sur 5 » (or « Non notée »). A radiogroup; a click on the current
  // star clears the value; the arrow keys move between the stars. `onsave` gets the new number of stars (0 clears).
  import { t } from '../lib/i18n.js';

  /**
   * @type {{
   *   label: string,
   *   value: number,
   *   name?: string,
   *   text?: string,
   *   inline?: boolean,
   *   wideLabel?: boolean,
   *   onsave: (value: number) => Promise<boolean|void>|boolean|void,
   * }}
   */
  // `inline`: the label at the left of the stars, 44 px targets and 28 px stars (the detail on a phone or a tablet, mock-ups
  // android-tablette-detail-onglets-paysage, detail-onglets-android: « Note ★★★★☆ 4 sur 5 »). Where the card has no room for
  // the label and the five targets on one line (an iPad's detail pane, a column of the Informations tab), the label goes above
  // the stars; narrower still, the targets reach into the card's padding, then shrink (Christian's report of 1 December 2026).
  // `wideLabel`: a 140 px label (the Conditions card: « Vagues de surface »).
  let { label, value, name = '', text = '', inline = false, wideLabel = false, onsave } = $props();

  const uid = $props.id();
  const current = $derived(Math.min(Math.max(Number(value) || 0, 0), 5));
  // The Material Symbols « star » glyph, outlined and filled (viewBox 0 -960 960 960).
  const OUTLINE = 'm354-287 126-76 126 77-33-144 111-96-146-13-58-136-58 135-146 13 111 97-33 143Zm126 18L314-169q-11 7-23 6t-21-8q-9-7-14-17.5t-2-23.5l44-189-147-127q-10-9-12.5-20.5T140-571q4-11 12-18t22-9l194-17 75-178q5-12 15.5-18t21.5-6q11 0 21.5 6t15.5 18l75 178 194 17q14 2 22 9t12 18q4 11 1.5 22.5T809-528L662-401l44 189q3 13-2 23.5T690-171q-9 7-21 8t-23-6L480-269Zm0-201Z';
  const FILLED = 'M480-269 314-169q-11 7-23 6t-21-8q-9-7-14-17.5t-2-23.5l44-189-147-127q-10-9-12.5-20.5T140-571q4-11 12-18t22-9l194-17 75-178q5-12 15.5-18t21.5-6q11 0 21.5 6t15.5 18l75 178 194 17q14 2 22 9t12 18q4 11 1.5 22.5T809-528L662-401l44 189q3 13-2 23.5T690-171q-9 7-21 8t-23-6L480-269Z';

  /** @param {number} star */
  const choose = (star) => onsave(current === star ? 0 : star);

  /** @param {KeyboardEvent} e @param {number} star */
  function keydown(e, star) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.min(Math.max(star + step, 1), 5);
    onsave(next);
    /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.currentTarget).parentElement?.querySelector(`[data-star="${next}"]`))?.focus();
  }
</script>

<div class="bc-desktop-stars-row" class:bc-desktop-stars-row--inline={inline} class:bc-desktop-stars-row--wide-label={wideLabel} data-field={name || undefined}>
  <div class="bc-desktop-stars-row--body">
    <span class="bc-desktop-stars-row--label" id="bc-stars-{uid}">{label}</span>
    <div class="bc-desktop-stars-row--line">
      <span class="bc-desktop-stars-row--stars" role="radiogroup" aria-labelledby="bc-stars-{uid}">
        {#each [1, 2, 3, 4, 5] as star (star)}
          <button
            type="button"
            role="radio"
            class="bc-desktop-stars-row--star"
            class:bc-desktop-stars-row--on={star <= current}
            data-star={star}
            aria-checked={current === star}
            aria-label={String(star)}
            tabindex={current === star || (current === 0 && star === 1) ? 0 : -1}
            onclick={() => choose(star)}
            onkeydown={(e) => keydown(e, star)}
          >
            <svg width={inline ? 28 : 26} height={inline ? 28 : 26} viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" focusable="false"><path d={star <= current ? FILLED : OUTLINE} /></svg>
          </button>
        {/each}
      </span>
      <span class="bc-desktop-stars-row--value">{text || (current ? t('desktopDetail.starsOf', { n: current }) : t('desktopDetail.notRated'))}</span>
    </div>
  </div>
</div>

<style>
  @layer bc.components {
    .bc-desktop-stars-row {
      min-width: 0;
    }

    .bc-desktop-stars-row--body {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-desktop-stars-row--label {
      font-size: 13px;
      color: var(--bc-text-2);
    }

    .bc-desktop-stars-row--line {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-desktop-stars-row--stars {
      display: inline-flex;
    }

    .bc-desktop-stars-row--star {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--bc-star-off);
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 8%, transparent);
      }
    }

    .bc-desktop-stars-row--on {
      color: var(--bc-star-on);
    }

    /* The label at the left: 76 px (140 px with `wideLabel`, the Conditions card's longer names), 15 px text, 44 px targets
       in 48 px rows, « N sur 5 » in 13 px 4 px after the last target (mock-up android-tablette-detail-onglets-paysage); the
       mock-ups draw 44 px targets on Android too. « N sur 5 » goes under the stars when it has no room after them. */
    .bc-desktop-stars-row--inline {
      container-type: inline-size;
      width: 100%;
      & .bc-desktop-stars-row--body {
        flex-direction: row;
        align-items: flex-start;
        gap: 4px;
        min-height: 48px;
        padding-block: 2px;
        box-sizing: border-box;
      }
      & .bc-desktop-stars-row--label {
        flex: none;
        width: var(--bc-stars-label-width, 76px);
        font-size: 15px;
        color: var(--bc-text);
        display: flex;
        align-items: center;
        min-height: 44px;
      }
      & .bc-desktop-stars-row--line {
        flex: 1 1 auto;
        flex-wrap: wrap;
        gap: 0 4px;
        min-width: 0;
      }
      & .bc-desktop-stars-row--stars {
        min-width: 0;
      }
      & .bc-desktop-stars-row--value {
        font-size: 13px;
      }
      & .bc-desktop-stars-row--star {
        width: 44px;
        height: 44px;
        flex: 0 1 44px;
        min-width: 0;
      }
    }
    .bc-desktop-stars-row--wide-label {
      --bc-stars-label-width: 140px;
    }

    /* No room for the label and the five targets on one line (an iPad's detail pane, a column of the Informations tab, a
       phone): the label goes above the stars, as in the desktop layout (Christian's report of 1 December 2026). */
    @container (width < 300px) {
      .bc-desktop-stars-row--inline .bc-desktop-stars-row--body {
        flex-direction: column;
        align-items: stretch;
        gap: 0;
      }
      .bc-desktop-stars-row--inline .bc-desktop-stars-row--label {
        min-height: 0;
      }
    }
    @container (width < 364px) {
      .bc-desktop-stars-row--inline.bc-desktop-stars-row--wide-label .bc-desktop-stars-row--body {
        flex-direction: column;
        align-items: stretch;
        gap: 0;
      }
      .bc-desktop-stars-row--inline.bc-desktop-stars-row--wide-label .bc-desktop-stars-row--label {
        min-height: 0;
      }
    }
    /* Narrower than five targets: the stars reach into the card's 16 px padding (the first star's drawing then starts under
       the label's first letter), so that the targets keep 44 px down to 196 px of content; below, they shrink. */
    @container (width < 220px) {
      .bc-desktop-stars-row--inline .bc-desktop-stars-row--stars {
        margin-inline: -8px -16px;
      }
    }

    .bc-desktop-stars-row--value {
      font-size: 14px;
      color: var(--bc-text-2);
    }
  }
</style>
