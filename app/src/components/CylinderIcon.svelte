<script>
  // @ts-check
  // The small cylinder icon of the gas rows (task 2026-11-13-87: the gas detail,
  // delete-a-cylinder and one-cylinder editing screens): the shape of
  // CylinderDrawing scaled down to 20 × 32, filled, with an ink outline and no
  // levels. Decorative: the row's text names the cylinder.
  // `height`: the height in px (the width follows, 20 : 32). `white`: filled white instead of the pale blue, for the piece of
  // equipment « Bouteille » (task 2026-11-30-452: lists, the piece's sheet, the type select; GearIcon draws it).
  /** @type {{ height?: number, white?: boolean }} */
  let { height = 32, white = false } = $props();
</script>

<svg class="bc-cylinder-icon" width={(height * 20) / 32} {height} viewBox="0 0 20 32" aria-hidden="true">
  <path
    d="M8.64 1 L8.64 2.82 C6.14 3.27 4.09 5.55 4.09 8.73 L4.09 25.55 C4.09 28.73 6.36 31 10 31 C13.64 31 15.91 28.73 15.91 25.55 L15.91 8.73 C15.91 5.55 13.86 3.27 11.36 2.82 L11.36 1 Z"
    class="bc-cylinder-icon--body"
    class:bc-cylinder-icon--white={white}
  />
</svg>

<style>
  @layer bc.components {
    .bc-cylinder-icon {
      flex: none;
    }

    .bc-cylinder-icon--body {
      fill: var(--bc-cylinder-icon);
      stroke: var(--bc-text);
      stroke-width: 1.5;
      stroke-linejoin: round;
    }

    .bc-cylinder-icon--white {
      fill: var(--bc-surface);
    }
  }
</style>
