<script>
  // @ts-check
  // The icon of a piece of equipment, by type (task 2026-11-17-267). Simple strokes on 24 × 24, as Icon.svelte.
  // Decorative: the row's text names the piece.
  import Icon from './Icon.svelte';
  import CylinderIcon from './CylinderIcon.svelte';
  import DcTile from './DcTile.svelte';
  import { isBuoyName, computerPhotoModels } from '../lib/inventory.js';
  import { ownPhoto } from '../lib/gear-photos.svelte.js';
  import { ios } from '../lib/layout.svelte.js';

  /**
   * A computer shows its photo (task 2026-11-19-306) when `piece` is given: the diver's own, else the catalog's
   * for the model; a model without a photo keeps the icon. `tile`: the side in px of the tile the photo fills (the
   * size of the icon it replaces); `radius`: its corner.
   * `suitType`: a suit's kind (`wet`, `semi`, `dry`), read from `piece.details` when not given: a wet or semi-dry suit has the wetsuit's drawing (to-do 225).
   * @type {{ type: import('../lib/inventory.js').GearType|'kit'|'buoy'|'diver', name?: string, size?: number, piece?: { brand?: string, model?: string, computerModel?: string, name?: string, photoId?: string, details?: Record<string, string> }, tile?: number, radius?: number, suitType?: string }}
   */
  let { type, name = '', size = 24, piece, tile = 0, radius = ios ? 8 : 10, suitType } = $props();

  // The drawings of the type board of « Nouvelle pièce » (docs/mockups/android-tablette-profil-piece-nouvelle-type-paysage.dc.html,
  // task 2026-11-22-324): 24 grid, round caps and joins, no fill. The mock-up's rectangles and circles are written as paths.
  /** @type {Record<string, string>} */
  const paths = {
    computer: 'M9.5 6h5a3.5 3.5 0 0 1 3.5 3.5v5a3.5 3.5 0 0 1 -3.5 3.5h-5a3.5 3.5 0 0 1 -3.5 -3.5v-5a3.5 3.5 0 0 1 3.5 -3.5zM9 6V3h6v3M9 18v3h6v-3M9 12h1.5l1-2 1.5 4 1-2H15',
    regulator: 'M7 11a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M10.6 11a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0M7 9.5H4.8a1.5 1.5 0 0 0 0 3H7M9.5 18.6c1 .9 2.2 1.4 3.5 1.4s2.5-.5 3.5-1.4M19 10.5h.5a2 2 0 0 0 2-2V3',
    // A drysuit: one piece with legs and arms, built-in boots, inflator valve on the chest, dump valve on the shoulder (task 2026-11-26-406).
    suit: 'M10 3h4l3.5 2 1.8 7.5-1.8.5-1.5-4.5V21h-3.2l-.8-8.5-.8 8.5H8V8.5l-1.5 4.5-1.8-.5L6.5 5zM8 18.5h3.4M12.6 18.5h3.4M12 7.2a1.2 1.2 0 1 0 0.01 0M15.6 5.6a.9.9 0 1 0 0.01 0',
    // A wetsuit (wet or semi-dry): the same body as the drysuit with a collar and a chest zip, knee seams, no valves (to-do 225).
    wetsuit: 'M10 3h4l3.5 2 1.8 7.5-1.8.5-1.5-4.5V21h-3.2l-.8-8.5-.8 8.5H8V8.5l-1.5 4.5-1.8-.5L6.5 5zM10 3c.4 1.5 1.1 2.2 2 2.2s1.6-.7 2-2.2M12 5.2V10.4M8 16h3.4M12.6 16H16',
    undersuit: 'M8.5 4l-4.5 2.5 1.5 4.5 2-1V20h9V10l2 1 1.5-4.5L15.5 4c-.6 1.4-1.9 2.2-3.5 2.2S9.1 5.4 8.5 4zM8 13h8M8 16h8',
    // An undersuit with three heat waves on the chest (task 2026-11-29-429).
    heatedUndersuit: 'M8.5 4l-4.5 2.5 1.5 4.5 2-1V20h9V10l2 1 1.5-4.5L15.5 4c-.6 1.4-1.9 2.2-3.5 2.2S9.1 5.4 8.5 4zM9.8 16c.7-.7-.7-1.5 0-2.2M12.0 16c.7-.7-.7-1.5 0-2.2M14.200000000000001 16c.7-.7-.7-1.5 0-2.2',
    // A hood: the head opening and the neck (task 2026-11-29-429).
    hood: 'M12 3c-4.2 0-7 3.2-7 7.4V19c0 1.2.9 2 2 2h10c1.1 0 2-.8 2-2v-8.6C19 6.2 16.2 3 12 3zM8.6 11.4c0-2 1.5-3.4 3.4-3.4s3.4 1.4 3.4 3.4v2.4c0 1.7-1.5 3.1-3.4 3.1s-3.4-1.4-3.4-3.1z',
    // Two cylinders and a shorter body, no hoses (task 2026-11-26-408).
    rebreather: 'M7.53 2.00a1.95 1.95 0 0 1 1.95 1.95V17.32a1.95 1.95 0 0 1 -3.89 0V3.95a1.95 1.95 0 0 1 1.95 -1.95zM16.47 2.00a1.95 1.95 0 0 1 1.95 1.95V17.32a1.95 1.95 0 0 1 -3.89 0V3.95a1.95 1.95 0 0 1 1.95 -1.95zM9.47 5.89H14.53V19.89H9.47zM10.9 19.89L9.9 22.40H14.1L13.1 19.89',
    // A rebreather's O₂ cell from the side, upright: body with its label band, O-ring, narrower threaded neck, connector below (task 2026-11-26-407).
    o2Cells: 'M8 9h8a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 8 9zM8.5 7.5h7M9.5 7.5V4.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v3M10 19v1.5a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1V19M6.5 11.5h11M6.5 16.5h11',
    // A jacket BCD from the front: chest strap, two weight pockets with handles, hose from the left shoulder to the inflator (task 2026-11-26-406).
    bcd: 'M9 3.5C7.5 3.5 6 4 5.5 5.5L5 8v11a1.5 1.5 0 0 0 1.5 1.5h4V9zM15 3.5c1.5 0 3 .5 3.5 2L19 8v11a1.5 1.5 0 0 1-1.5 1.5h-4V9zM9 3.5c.7 1.2 1.7 1.8 3 1.8s2.3-.6 3-1.8M5 16h5.5M13.5 16H19M7 16v-1.3h2V16M15 16v-1.3h2V16M10.5 10.5h3M6.5 4.8C4.3 5.8 3.3 8 3.3 10.5v1.5M2.3 12h2v3.5h-2zM3.3 15.5V17',
    light: 'M4 8.5h7a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1 -1.5 1.5h-7a1.5 1.5 0 0 1 -1.5 -1.5v-3a1.5 1.5 0 0 1 1.5 -1.5zM13.5 7h1.5a1 1 0 0 1 1 1v7a1 1 0 0 1 -1 1h-1.5a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1zM5.5 14.5V20a1.5 1.5 0 0 0 3 0v-5.5M18.5 7.5l2.5-1.5M19 11.5h2.5M18.5 15.5l2.5 1.5',
    weights: 'M5 10H3a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h2M9 10h6M9 14h6M19 10h2a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-2M6 7.5h2a1 1 0 0 1 1 1v7a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1zM16 7.5h2a1 1 0 0 1 1 1v7a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1z',
    // An ankle weight: the strap round the ankle, the weight pocket on it (task 2026-11-29-429).
    ankleWeights: 'M9.5 2V19.5a1.5 1.5 0 0 0 1.5 1.5H19.5v-.8c0-1-.6-1.7-1.6-2.1l-2.6-1.1c-1-.4-1.3-1-1.3-2V2',
    mask: 'M3.5 9a2.5 2.5 0 0 1 2.5-2.5h12A2.5 2.5 0 0 1 20.5 9v3.5a3.5 3.5 0 0 1-3.5 3.5h-2.3l-1.2-2a1.75 1.75 0 0 0-3 0l-1.2 2H7a3.5 3.5 0 0 1-3.5-3.5zM12 6.5v4.5M3.5 10H2M20.5 10H22',
    fins: 'M9 2.5h6l.6 5.5 2.7 11.6a1.6 1.6 0 0 1-1.6 1.9H7.3a1.6 1.6 0 0 1-1.6-1.9L8.4 8zM8.4 8h7.2M10.3 11.5l-.9 7.5M13.7 11.5l.9 7.5',
    // Neoprene gloves, Beuchat style: three fingers, the thumb low on the side, a long cuff with one strap line (task 2026-11-29-430).
    wetGloves: 'M8.4 15V13.3C6.8 12.5 5.5 11.1 4.9 9.6a1.3 1.3 0 0 1 2.3-1.2l1.2 1.8V5.4a2.25 2.25 0 0 1 4.5 0v3.8V6.3a2.1 2.1 0 0 1 4.2 0V15M8.4 15h8.7l-.2 6H8.6zM8.5 18.3h8.5',
    // A five-finger glove with a double cuff ring (task 2026-11-29-429, dry gloves).
    dryGloves: 'M7.5 21v-5.2L5.3 12.6a1.3 1.3 0 0 1 2.1-1.5l1.3 1.6V5.2a1.15 1.15 0 0 1 2.3 0V11V4a1.15 1.15 0 0 1 2.3 0v7V4.8a1.15 1.15 0 0 1 2.3 0v6.7V7a1.15 1.15 0 0 1 2.3 0v8.3c0 3-1.9 5.7-4.6 5.7zM6.8 18h10.8M6.8 20.2h10.8',
    // The five-finger glove with three heat waves (task 2026-11-29-429).
    heatedGloves: 'M7.5 21v-5.2L5.3 12.6a1.3 1.3 0 0 1 2.1-1.5l1.3 1.6V5.2a1.15 1.15 0 0 1 2.3 0V11V4a1.15 1.15 0 0 1 2.3 0v7V4.8a1.15 1.15 0 0 1 2.3 0v6.7V7a1.15 1.15 0 0 1 2.3 0v8.3c0 3-1.9 5.7-4.6 5.7zM7.5 18.5h9.4M9.6 16c.7-.7-.7-1.5 0-2.2M11.8 16c.7-.7-.7-1.5 0-2.2M14.0 16c.7-.7-.7-1.5 0-2.2',
    // A sock with three heat waves (task 2026-11-29-429).
    heatedSocks: 'M8 3h6.5v9.2l3.4 3.1a2.7 2.7 0 0 1-3.6 4L9.2 15.1A3.4 3.4 0 0 1 8 12.6zM8 6h6.5M9.3 11.5c.7-.7-.7-1.5 0-2.2M11.5 11.5c.7-.7-.7-1.5 0-2.2M13.700000000000001 11.5c.7-.7-.7-1.5 0-2.2',
    scooter: 'M16 8.5H6a3.5 3.5 0 0 0 0 7h10zM17.5 5.5h2a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1 -1.5 1.5h-2a1.5 1.5 0 0 1 -1.5 -1.5v-10a1.5 1.5 0 0 1 1.5 -1.5zM18.5 8v8M2.5 12h2',
    camera: 'M3 8h4l2-2.5h6L17 8h4v11H3zM8.5 13a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0',
    dsmb: 'M7 3h10l-2 14H9zM12 17v4',
    floatBuoy: 'M10 3h4v13a2 2 0 0 1-4 0zM12 18v4',
    knife: 'M9.5 3.5a7 7 0 0 0-4.5 6.5v4a6 6 0 0 0 6 6h2a6 6 0 0 0 6-6v-4a7 7 0 0 0-4.5-6.5L12 9zM10.5 8.6l1.5 2.4 1.5-2.4M10.4 16a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0',
    diveKnife: 'M10.9 15.8L18.3 8.4L20.4 5.6L21.1 2.0L17.0 4.3L14.5 6.8L14.5 8.0L13.3 8.0L13.4 9.2L12.2 9.1L12.3 10.3L11.1 10.2L8.2 13.1zM7.0 11.9L12.1 17.0M8.4 13.3L2.9 18.8L2.7 20.2L3.8 21.3L5.2 21.1L10.7 15.6M6.6 15.1L8.9 17.4M4.8 16.9L7.1 19.2',
    compass: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M15.5 8.5l-2 5-5 2 2-5z',
    // Ankle-high dive boots, a slate with its pencil, a snorkel, a speargun and a tank-pressure transmitter (task 2026-12-22-652).
    boots: 'M6.5 9h6l.5 3l4.7 2.6c1.4 .7 2.3 1.8 2.3 3.1v.8h-15v-8a1.5 1.5 0 0 1 1.5 -1.5zM5 18.5v1.5h15v-1.5M5 11.5h7.6',
    slate: 'M5.5 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1 -1.5 1.5h-8a1.5 1.5 0 0 1 -1.5 -1.5v-14a1.5 1.5 0 0 1 1.5 -1.5zM6.5 8h6M6.5 11h6M6.5 14h6M6.5 17h3.5M18.5 9h1.75v8.5l-.875 2l-.875 -2zM15 5.5c2.2 0 4.4 .9 4.4 3.5',
    snorkel: 'M14 2.5h3.5v1.5l-.5 1h-2.5l-.5 -1zM14.75 5v9M17 5v9a5 5 0 0 1 -5 5h-1M14.75 14a2.75 2.75 0 0 1 -2.75 2.75h-1M8.5 15.25h2.5v5h-2.5a1.25 1.25 0 0 1 -1.25 -1.25v-2.5a1.25 1.25 0 0 1 1.25 -1.25zM17 8h1.25v3h-1.25',
    speargun: 'M3 10.5h12.5M15.5 9.25h2v2.5h-2zM17.5 10.5h4.5M20.5 9l1.5 1.5l-1.5 1.5M5.5 10.5l-1.5 7.5h2.5l1.2 -5.5M7.7 12.5h2.3v1.2c0 .6 -.4 1 -1 1M16.5 11.75c-1.5 2 -4 2.2 -5.5 -1.25',
    transmitter: 'M9.5 8h5a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1 -1.5 1.5h-5a1.5 1.5 0 0 1 -1.5 -1.5v-7a1.5 1.5 0 0 1 1.5 -1.5zM10.5 18v3h3v-3M10.5 19.5h3M14.5 5.25a3 3 0 0 1 2.5 1.5M15 2.5a6 6 0 0 1 4.75 3',
    // A diver's face: the mask with its nose pocket, the regulator and its hose (task 2026-12-23-661, a species' « Plongées » tab).
    diver: 'M11.3 7 C9.5 6.4 4.8 6 3.7 8 C2.7 10.4 4.2 14.2 7.2 14.4 C9.1 14.5 9.9 13.2 10.4 11.8 ZM12.7 7C14.5 6.4 19.2 6 20.3 8C21.3 10.4 19.8 14.2 16.8 14.4C14.9 14.5 14.1 13.2 13.6 11.8ZM10.4 11.8l.3 2.9a.9 .9 0 0 0 .9 .8h.8a.9 .9 0 0 0 .9 -.8l.3 -2.9M1.8 9h1.8M20.4 9h1.8M9.5 20a2.5 1.9 0 1 0 5 0a2.5 1.9 0 1 0 -5 0M14.5 20c3 0 4.5 .9 5.5 2.4',
    other: 'M10.7 5.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M10.7 12a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M10.7 18.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0',
  };
  // The solid parts, drawn after the stroked path and filled with the stroke colour (task 2026-11-30-453): the roll of the ankle weight.
  /** @type {Record<string, string>} */
  const solids = {
    ankleWeights: 'M8.9 12.2h5.6a1.3 1.3 0 0 1 0 2.6H8.9a1.3 1.3 0 0 1 0-2.6z',
  };
  // An « Autre » piece named like a surface marker buoy shows the buoy of « Parachute de palier ».
  const kind = $derived(suitType ?? piece?.details?.suitType);
  const shown = $derived(type === 'buoy' || (type === 'other' && isBuoyName(name)) ? 'dsmb' : type === 'suit' && (kind === 'wet' || kind === 'semi') ? 'wetsuit' : type);
  const path = $derived(paths[shown]);
  const solid = $derived(solids[shown]);
</script>

{#snippet computerIcon()}
  <svg class="bc-gear-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={paths.computer} /></svg>
{/snippet}

{#if type === 'computer' && piece && tile}
  <DcTile model={computerPhotoModels({ ...piece, name: piece.name || name })} size={tile} {radius} photo={ownPhoto(piece.photoId)} fallback={computerIcon} />
{:else if shown === 'cylinder'}
  <!-- The cylinder of the gas rows, filled white with the ink outline (task 2026-11-30-452). -->
  <CylinderIcon height={size} white />
{:else if type === 'kit'}
  <Icon name="briefcase" {size} weight={1.35} />
{:else}
  <svg class="bc-gear-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={path ?? paths.other} />{#if solid}<path class="bc-gear-icon--solid" d={solid} />{/if}</svg>
{/if}

<style>
  @layer bc.components {
    .bc-gear-icon--solid {
      fill: currentColor;
    }
    .bc-gear-icon {
      flex: none;
      fill: none;
      stroke: currentColor;
      /* One width for every gear icon (task 2026-11-26-409). */
      stroke-width: 1.35;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  }
</style>
