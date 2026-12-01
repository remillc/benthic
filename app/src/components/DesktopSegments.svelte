<script>
  // @ts-check
  // The outlined segmented button of the desktop tools and forms (task 2026-11-15-196): ButtonGroup's `desktop` look
  // (bureau-outils-*, android-tablette-melangeur-paysage: soft outline, 15 px, the chosen segment pale blue with a check),
  // or with `block` its `block` look, as wide as its column (the dive mode, « Décaler la date et l'heure »:
  // bureau-carnet-onglet-gaz, carnet-decaler-heure-android). Arrow keys move the choice. `segmented`: the iOS segmented
  // control instead (the iPad's dive page in reading style, task 2026-12-01-470).
  import ButtonGroup from './ButtonGroup.svelte';
  /** @type {{ options: { value: string, label: string }[], value: string, onchange: (value: string) => void, ariaLabel: string, block?: boolean, segmented?: boolean }} */
  let { options, value, onchange, ariaLabel, block = false, segmented = false } = $props();
</script>

<ButtonGroup class="bc-desktop-segments {block && !segmented ? 'bc-desktop-segments--block' : ''}" outlined={!segmented} look={segmented ? '' : block ? 'block' : 'desktop'} {options} {value} {onchange} {ariaLabel} />
