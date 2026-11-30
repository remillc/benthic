<script>
  // @ts-check
  // An exclusive choice among a few short options: the segmented button of the mock-ups. Every value below was measured
  // on the mock-ups in headless Chrome (branch fix/segmented-match-mockups, 30 November 2026); the colours are the
  // --bc-segmented-* tokens of theme.css.
  //
  // One segmented look (Christian, 30 November 2026): the default is the outlined group below; the Material 3 connected
  //   group (grey segments, a black chosen pill) is gone. `outlined` is kept for readability at the call sites.
  // The secondary connected base (40 high, 2 px gaps, 12 px padding, 14 px 500, grey segments with 8 px inner corners and
  //   20 px outer ends) is only drawn by `secondary` and `marked`.
  // `secondary` (Recto / Verso, mockups-release profil-brevet-android, bureau-profil-brevet): the chosen segment filled
  //   with the ocean blue and keeping its connected shape. From 600 px up (tablets, desktop) the segments are 600 weight
  //   with 6 px inner corners and 6 px padding, on --bc-segmented-secondary-rest.
  // `marked` (Entretien / Inspection, ent-noter-android): `secondary` with a white check on the chosen segment on a phone;
  //   no check from 600 px up (bureau-profil-entretien-noter, android-tablette-profil-entretien-noter-paysage).
  // Outlined, the default (the forms: equipement/*-modifier, reglages-notifications-android, doc-assurance-nouvelle-android): a 1 px
  //   outline around 40 px segments (42 in all: the mock-ups' 40 px content box and its border), 20 px corners, 1 px separators, the chosen segment pale blue, 600, with a
  //   16 px check (stroke 2.6, 4 px from the label). Full width on a phone (6 px padding); from 600 px up as wide as its
  //   content, each segment at least 120 wide with 20 px padding (`fill` keeps the full width).
  //   `look="desktop"` (bureau-reglages-affichage, bureau-outils-*, android-tablette-melangeur-paysage): the softer outline,
  //   15 px labels, 500 on both sides, the chosen label blue, an 18 px check (stroke 2.5, 6 px from the label), 16 px
  //   padding (`--bc-segmented-padding` sets it: the tools use 18), as wide as its content.
  //   `look="block"` (dive mode, « Décaler la date et l'heure »: detail-onglets-android, carnet-decaler-heure-android,
  //   bureau-carnet-onglet-gaz): the soft outline, 40 high in all, equal segments on a white ground, the chosen label deep
  //   blue 600 with an 18 px check (stroke 2.2, 6 px from the label).
  //   The outlined looks are the same on iOS (the mock-ups draw no iOS variant of them), except the forms' default look,
  //   which keeps the iOS segmented control there.
  // `look="rail"` (« Ce lest était », task 302; Christian, 30 November 2026: the mock-ups' look on every device, iOS
  //   included; detail3-android(-sombre), edition-equipement-plus-android, detail-ordinateurs-android,
  //   bureau-carnet-onglet-equipement): one rounded track 48 high (24 px corners, 4 px inside padding, no outline, no
  //   separators), three equal columns; the chosen one is a 40 px pill (20 px corners) that slides in 300 ms
  //   (cubic-bezier(.2, 0, 0, 1)) and fades out when the choice is cleared; labels 14 px 500, white on the pill, ink on
  //   the track, no check. Full width on a phone; from 600 px up 360 wide and centred (bureau-carnet-onglet-equipement),
  //   with 0.1 px letter spacing. Colours: the --bc-segmented-rail-* tokens.
  // `compact` (ans / mois, ent-regle-android, bureau-profil-entretien-rappel): a rail 36 high on the chip fill, no inside
  //   padding, the chosen segment ocean blue with white 600 text, unchosen 400, 14 px padding, as wide as its content.
  // iOS (any other group): the segmented control of ios-reglages-unites: a 2 px track, 9 px corners, 27 px segments with
  //   7 px corners, 13 px labels, 400 / 600, the chosen one white with a light shadow: 31 high, the one iOS size of the
  //   app (Christian, 30 November 2026).
  // Option `clearable`: a tap on the selected button clears the choice (onchange gets '').
  // Accessibility: a radio group, roving tabindex, arrow keys move the choice.

  import { ios } from '../lib/layout.svelte.js';

  /**
   * @type {{
   *   options: { value: string, label: string }[],
   *   value: string,
   *   onchange: (value: string) => void,
   *   ariaLabel?: string,
   *   ariaLabelledby?: string,
   *   class?: string,
   *   clearable?: boolean,
   *   marked?: boolean,
   *   secondary?: boolean,
   *   compact?: boolean,
   *   outlined?: boolean,
   *   fill?: boolean,
   *   look?: ''|'desktop'|'block'|'rail',
   * }}
   */
  let { options, value, onchange, ariaLabel, ariaLabelledby, class: extra = '', clearable = false, marked = false, secondary = false, compact = false, outlined = false, fill = false, look = '' } = $props();
  const rail = $derived(compact || look === 'rail');
  /** The weight's rail: the sliding pill (the compact rail fills its chosen button instead). */
  const sliding = $derived(!compact && look === 'rail');
  /** The pill rests on the last choice made while none is chosen, so that it fades out in place. */
  let lastIndex = $state(0);
  const selectedIndex = $derived(options.findIndex((o) => o.value === value));
  $effect(() => {
    if (selectedIndex >= 0) lastIndex = selectedIndex;
  });
  /** Every group is outlined but the secondary ones and the compact rail; on iOS only the named looks are. */
  const outline = $derived(!rail && (outlined || !(secondary || marked)) && (!ios || look !== ''));
  const tone = $derived(!rail && !outline && !ios && (secondary || marked));
  /** The check's size and path, as the mock-up of each look draws it. */
  const check = $derived(look === 'block' ? { size: 18, path: 'M5 12l5 5 9-10' } : { size: outline && look === '' ? 16 : 18, path: 'M5 12.5l4.5 4.5L19 7.5' });
  const checked = $derived(outline || (tone && marked));

  /** @type {HTMLDivElement|undefined} */
  let group = $state();

  /** @param {KeyboardEvent} e @param {number} index */
  function key(e, index) {
    const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    const backward = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    if (!forward && !backward) return;
    e.preventDefault();
    const next = (index + (forward ? 1 : -1) + options.length) % options.length;
    if (options[next].value !== value) onchange(options[next].value);
    /** @type {HTMLElement|undefined} */ (/** @type {any} */ (group?.querySelectorAll('[role=radio]')[next]))?.focus();
  }
</script>

<div
  bind:this={group}
  class="bc-button-group {extra}"
  class:bc-button-group--secondary={tone}
  class:bc-button-group--marked={tone && marked}
  class:bc-button-group--rail={rail}
  class:bc-button-group--compact={compact}
  class:bc-button-group--outlined={outline}
  class:bc-button-group--fill={outline && fill}
  class:bc-button-group--desktop={outline && look === 'desktop'}
  class:bc-button-group--block={outline && look === 'block'}
  class:bc-button-group--sliding={sliding}
  role="radiogroup"
  aria-label={ariaLabel}
  aria-labelledby={ariaLabelledby}
>
  {#if sliding}
    <span class="bc-button-group--pill" class:bc-button-group--pill-hidden={selectedIndex < 0} style:width="calc((100% - 8px) / {options.length})" style:transform="translateX({lastIndex * 100}%)" aria-hidden="true"></span>
  {/if}
  {#each options as option, i (option.value)}
    <button
      type="button"
      role="radio"
      class="bc-button-group--button"
      class:bc-button-group--selected={value === option.value}
      aria-checked={value === option.value}
      tabindex={value === option.value || (!options.some((o) => o.value === value) && i === 0) ? 0 : -1}
      onclick={() => (value !== option.value ? onchange(option.value) : clearable && onchange(''))}
      onkeydown={(e) => key(e, i)}
    >
      {#if checked && value === option.value}<svg class="bc-button-group--check" width={check.size} height={check.size} viewBox="0 0 24 24" aria-hidden="true"><path d={check.path}></path></svg>{/if}
      {option.label}
    </button>
  {/each}
</div>

<style>
  @layer bc.components {
    .bc-button-group {
      display: flex;
      gap: 2px;
    }

    .bc-button-group--button {
      flex: 1 1 0;
      min-width: 0;
      min-height: 40px;
      padding: 4px 12px;
      box-sizing: border-box;
      border: none;
      border-radius: 8px;
      background: var(--bc-surface-container-high);
      color: var(--bc-text);
      font: inherit;
      font-size: 14px;
      line-height: 20px;
      font-weight: 500;
      letter-spacing: 0.1px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      text-align: center;
      cursor: pointer;

      &:first-child {
        border-start-start-radius: 20px;
        border-end-start-radius: 20px;
      }

      &:last-child {
        border-start-end-radius: 20px;
        border-end-end-radius: 20px;
      }

      &:focus-visible {
        outline: 2px solid var(--bc-primary-action);
        outline-offset: 2px;
      }
    }

    .bc-button-group--check {
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The secondary connected group: the chosen segment ocean blue, keeping its connected shape. */
    .bc-button-group--secondary {
      .bc-button-group--button.bc-button-group--selected {
        border-radius: 8px;
        background: var(--bc-secondary);
        color: var(--bc-on-secondary);

        &:first-child {
          border-start-start-radius: 20px;
          border-end-start-radius: 20px;
        }

        &:last-child {
          border-start-end-radius: 20px;
          border-end-end-radius: 20px;
        }
      }

      &.bc-button-group--marked .bc-button-group--button {
        gap: 4px;
      }

      /* Tablets and the desktop: 600 on both sides, 6 px inner corners and padding, no check. */
      @media (min-width: 600px) {
        .bc-button-group--button,
        .bc-button-group--button.bc-button-group--selected {
          padding: 4px 6px;
          border-radius: 6px;
          font-weight: 600;
          letter-spacing: 0;

          &:first-child {
            border-start-start-radius: 20px;
            border-end-start-radius: 20px;
          }

          &:last-child {
            border-start-end-radius: 20px;
            border-end-end-radius: 20px;
          }
        }

        .bc-button-group--button:not(.bc-button-group--selected) {
          background: var(--bc-segmented-secondary-rest);
        }

        .bc-button-group--check {
          display: none;
        }
      }
    }

    /* The compact rail (ans / mois): 36 high, no inside padding, as wide as its content; the chosen segment is the pill. */
    .bc-button-group--rail.bc-button-group--compact {
      position: relative;
      display: flex;
      gap: 0;
      width: fit-content;
      height: 36px;
      padding: 0;
      border-radius: 18px;
      background: var(--bc-chip-fill);

      .bc-button-group--button,
      .bc-button-group--button.bc-button-group--selected {
        flex: none;
        position: relative;
        min-height: 36px;
        height: 36px;
        padding: 0 14px;
        border-radius: 18px;
        font-weight: 400;
        letter-spacing: 0;
        white-space: nowrap;
        background: none;
        color: var(--bc-text);
        transition:
          background-color 200ms linear,
          color 200ms linear;
      }

      .bc-button-group--button.bc-button-group--selected {
        background: var(--bc-secondary);
        color: var(--bc-on-secondary);
        font-weight: 600;
      }
    }

    /* The sliding rail (« Ce lest était »): the pill is the selection, the buttons are transparent labels over it. */
    .bc-button-group--rail.bc-button-group--sliding {
      position: relative;
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      gap: 0;
      width: 100%;
      height: 48px;
      padding: 4px;
      box-sizing: border-box;
      border-radius: 24px;
      background: var(--bc-segmented-rail-track);

      .bc-button-group--pill {
        position: absolute;
        top: 4px;
        left: 4px;
        height: 40px;
        border-radius: 20px;
        background: var(--bc-segmented-rail-pill);
        transition:
          transform 300ms cubic-bezier(0.2, 0, 0, 1),
          opacity 200ms linear;
      }

      .bc-button-group--pill-hidden {
        opacity: 0;
      }

      .bc-button-group--button,
      .bc-button-group--button:first-child,
      .bc-button-group--button:last-child,
      .bc-button-group--button.bc-button-group--selected {
        position: relative;
        z-index: 1;
        min-width: 0;
        min-height: 40px;
        height: 40px;
        padding: 0 4px;
        border-radius: 20px;
        background: none;
        color: var(--bc-segmented-rail-ink);
        font-size: 14px;
        font-weight: 500;
        letter-spacing: 0;
        white-space: nowrap;
        transition: color 200ms linear;
      }

      .bc-button-group--button.bc-button-group--selected {
        color: var(--bc-segmented-rail-pill-ink);
      }

      @media (min-width: 600px) {
        max-width: 360px;
        margin-inline: auto;

        .bc-button-group--button,
        .bc-button-group--button:last-child,
        .bc-button-group--button.bc-button-group--selected {
          letter-spacing: 0.1px;
        }
      }
    }

    /* The outlined groups. */
    .bc-button-group--outlined {
      --bc-segmented-line: var(--bc-segmented-outline);
      gap: 0;
      height: 42px;
      box-sizing: border-box;
      border: 1px solid var(--bc-segmented-line);
      border-radius: 20px;
      overflow: hidden;

      .bc-button-group--button,
      .bc-button-group--button:first-child,
      .bc-button-group--button:last-child,
      .bc-button-group--button.bc-button-group--selected {
        min-height: 0;
        width: auto;
        height: 100%;
        padding: 0 6px;
        gap: 4px;
        border-radius: 0;
        background: transparent;
        color: var(--bc-text);
        font-size: 14px;
        font-weight: 500;
        letter-spacing: 0;
        white-space: nowrap;
      }

      .bc-button-group--button + .bc-button-group--button {
        border-inline-start: 1px solid var(--bc-segmented-line);
      }

      .bc-button-group--button.bc-button-group--selected {
        background: var(--bc-segmented-chosen);
        font-weight: 600;
      }

      .bc-button-group--check {
        stroke: var(--bc-segmented-chosen-ink);
        stroke-width: 2.6;
      }

      /* Tablet and desktop: as wide as the content, each button at least 120 wide with 20 on each side. */
      @media (min-width: 600px) {
        &:not(.bc-button-group--fill, .bc-button-group--desktop, .bc-button-group--block) {
          width: fit-content;

          .bc-button-group--button,
          .bc-button-group--button:first-child,
          .bc-button-group--button:last-child,
          .bc-button-group--button.bc-button-group--selected {
            flex: 1 0 auto;
            min-width: 120px;
            padding: 0 20px;
          }
        }
      }
    }

    /* The desktop look (Réglages, tools): soft outline, 15 px, the chosen label blue, as wide as its content. */
    .bc-button-group--outlined.bc-button-group--desktop {
      --bc-segmented-line: var(--bc-segmented-outline-soft);
      width: fit-content;

      .bc-button-group--button,
      .bc-button-group--button:first-child,
      .bc-button-group--button:last-child,
      .bc-button-group--button.bc-button-group--selected {
        flex: none;
        padding: 0 var(--bc-segmented-padding, 16px);
        gap: 6px;
        font-size: 15px;
        font-weight: 500;
      }

      .bc-button-group--button.bc-button-group--selected {
        color: var(--bc-segmented-chosen-ink);
      }

      .bc-button-group--check {
        stroke-width: 2.5;
      }
    }

    /* The block look (dive mode, « Décaler »): 40 high in all, equal segments on white. */
    .bc-button-group--outlined.bc-button-group--block {
      --bc-segmented-line: var(--bc-segmented-outline-soft);
      height: 40px;

      .bc-button-group--button,
      .bc-button-group--button:first-child,
      .bc-button-group--button:last-child,
      .bc-button-group--button.bc-button-group--selected {
        flex: 1 1 0;
        min-width: 0;
        padding: 0;
        gap: 6px;
        background: var(--bc-surface);
      }

      .bc-button-group--button.bc-button-group--selected {
        background: var(--bc-segmented-chosen);
        color: var(--bc-segmented-chosen-deep);
      }

      .bc-button-group--check {
        stroke: currentColor;
        stroke-width: 2.2;
      }
    }

    /* Mouse: the Material 3 hover layer, 8 % of the content colour over the background. */
    @media (hover: hover) and (pointer: fine) {
      .bc-button-group--button {
        transition: box-shadow 120ms linear;
      }
      .bc-button-group:not(.bc-button-group--rail) .bc-button-group--button:not(:disabled):hover {
        box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-button-group--button,
      .bc-button-group--pill {
        transition: none;
      }
    }

    /* iOS: the segmented control (ios-reglages-unites). */
    :global(.ios) .bc-button-group:not(.bc-button-group--rail, .bc-button-group--outlined) {
      gap: 0;
      padding: 2px;
      border-radius: 9px;
      background: var(--bc-ios-segmented-track);

      .bc-button-group--button,
      .bc-button-group--button:first-child,
      .bc-button-group--button:last-child {
        min-height: 27px;
        height: 27px;
        padding: 0;
        border-radius: 7px;
        background: none;
        color: var(--bc-ios-segmented-ink);
        font-size: 13px;
        line-height: 18px;
        font-weight: 400;
        letter-spacing: 0;

        &.bc-button-group--selected {
          border-radius: 7px;
          background: var(--bc-ios-segmented-thumb);
          /* A screen may tint the chosen label (« Carte mondiale » in the shared sites' colour, ios-sites-commun). */
          color: var(--bc-ios-segmented-chosen-ink, var(--bc-ios-segmented-ink));
          font-weight: 600;
          box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
        }
      }
    }
  }
</style>
