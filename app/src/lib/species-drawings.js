// @ts-check
// The drawings of species with no photo (task 2026-12-24-665, to-do #416; docs/mockups/icones-especes): white line art (stroke 1.4
// on a 24 grid) on a 160° gradient, one gradient per drawing (theme.css, `--bc-species-art-<key>`). The server chooses the key once,
// when a species enters the catalogue, from its classification (benthic-server api/src/species-drawing.js); the app keeps it with
// the observation and draws it when the species has neither a catalogue photo nor one of the diver's. A key it does not know, or
// none, shows the « Faune et flore » leaf on a neutral grey (`--bc-species-placeholder`).
// Three drawings are based on third-party artwork (credited in « Bibliothèques libres »): the seahorse and the flatfish on
// game-icons.net (CC BY 3.0), the seal on Microsoft's Fluent Emoji (MIT). The others, the dolphin included (task 671), are original.

/** The path of each drawing, taken as is from the board, in its order. @type {Readonly<Record<string, string>>} */
export const SPECIES_DRAWINGS = Object.freeze({
  grouper: 'M3 12c3.5-4.5 9-5.5 13-2.5l4-3v11l-4-3c-4 3-9.5 2-13-2.5zM7.5 11.2v.01', // Mérou de Nassau
  eel: 'M2.5 14c2.5-4 5-4 7.5 0s5 4 7.5 0c1.2-2 2.5-3 4-3M4.5 12.6v.01', // Anguille à longues nageoires
  seahorse: 'M17.9 7.8C18.1 8.1 17.2 9.3 16.7 10.0C16.1 10.7 15.1 11.9 14.7 11.9C14.2 12.0 13.7 11.1 13.8 10.5C13.9 9.9 14.5 8.9 15.2 8.5C15.9 8.0 17.6 7.6 17.9 7.8zM11.8 1.5C12.5 1.1 12.8 1.5 13.0 1.7C13.2 1.9 12.7 2.2 12.9 2.6C13.2 2.9 14.2 3.2 14.6 3.7C15.0 4.1 15.2 4.6 15.3 5.2C15.3 5.8 15.4 6.3 14.9 7.2C14.5 8.1 13.0 10.0 12.6 10.8C12.2 11.6 11.9 10.8 12.4 12.0C12.9 13.1 14.8 16.2 15.4 17.6C16.0 19.0 16.1 19.6 16.0 20.3C16.0 21.0 15.6 21.3 15.2 21.7C14.8 22.1 13.9 22.4 13.4 22.5C12.9 22.6 12.7 22.4 12.3 22.3C12.0 22.1 11.6 22.0 11.4 21.5C11.1 21.0 10.8 19.9 10.9 19.4C11.0 18.9 11.7 18.6 12.0 18.5C12.4 18.4 13.0 18.5 13.2 18.8C13.5 19.1 13.8 20.2 13.6 20.2C13.4 20.3 12.5 19.3 12.2 19.2C11.9 19.0 11.8 19.3 11.7 19.5C11.6 19.7 11.5 20.1 11.6 20.5C11.6 20.8 11.9 21.3 12.2 21.5C12.6 21.7 13.1 21.9 13.6 21.7C14.0 21.6 14.8 21.2 15.1 20.7C15.4 20.2 15.4 19.4 15.1 18.8C14.8 18.1 14.5 17.7 13.6 16.8C12.6 15.9 10.0 14.2 9.2 13.3C8.3 12.4 8.5 12.1 8.4 11.6C8.2 11.1 8.3 10.6 8.4 10.2C8.6 9.7 8.3 9.7 9.1 9.0C9.9 8.3 12.4 6.8 13.1 6.2C13.8 5.6 13.5 5.5 13.4 5.3C13.3 5.0 12.8 4.6 12.5 4.7C12.2 4.7 12.3 5.3 11.6 5.4C10.8 5.4 9.0 5.0 8.1 5.1C7.3 5.1 6.6 5.6 6.3 5.5C6.0 5.3 5.8 4.4 6.2 4.1C6.6 3.9 8.0 4.5 8.9 4.0C9.8 3.6 11.1 1.9 11.8 1.5z', // Hippocampes
  flatfish: 'M18.8 11.2C18.5 11.0 17.6 10.7 17.0 9.9C16.4 9.2 16.0 7.5 15.1 6.6C14.2 5.7 12.7 4.8 11.3 4.5C10.0 4.2 8.4 4.2 7.1 4.5C5.9 4.8 4.6 5.7 3.8 6.6C3.0 7.4 2.8 8.7 2.3 9.6C1.9 10.5 1.4 11.7 1.2 12.1M1.2 12.1C1.4 12.4 1.8 13.1 2.3 14.1C2.9 15.0 3.3 16.7 4.3 17.6C5.3 18.5 7.0 19.3 8.5 19.6C10.0 19.9 11.9 19.8 13.2 19.2C14.5 18.6 15.3 17.1 16.3 16.2C17.2 15.2 18.3 14.0 18.8 13.6M18.8 11.2L22.0 9.2L21.3 12.0L21.9 15.0L18.8 13.6M6.1 9.1C6.2 9.7 7.0 11.4 6.8 12.4C6.7 13.5 5.7 15.0 5.4 15.5M4.1 10.0v.01M3.9 12.3v.01', // Poissons plats
  shark: 'M2.5 13c4-2.5 9-3.5 13-2.5l2-3.5.5 4 3.5-3v8l-3.5-3c-4 2-11 2.5-15.5 0zM6 12.3v.01M9 11.2l1-3.2 2 2.8', // Requin nourrice
  ray: 'M12 6c3 0 7 3 9.5 6-2.5.5-6 1.5-9.5 1.5S5 12.5 2.5 12C5 9 9 6 12 6zM12 13.5v7M10.5 9v.01M13.5 9v.01', // Raie léopard
  crab: 'M7 12.5c0-2 2.2-3.5 5-3.5s5 1.5 5 3.5s-2.2 3.5-5 3.5s-5-1.5-5-3.5zM8.3 9.7L6.3 6.8L4 5.6M6.3 6.8L5.1 4.4M15.7 9.7l2-2.9l2.3-1.2M17.7 6.8l1.2-2.4M7.3 13.6l-3 1.2M7.9 15.1l-2.6 2.3M16.7 13.6l3 1.2M16.1 15.1l2.6 2.3M10.5 9.2V7.8M13.5 9.2V7.8', // Crabes
  shrimp: 'M7 7c4-1.5 9 0 10.5 4c1.3 3.5-.7 7-4 7.5M8 10c3-.8 6 .3 7 2.8c.8 2-.2 4-2 4.5M7 7l1 3M13.5 18.5l-2.2 2.2M13.5 18.5l.6 2.8M11.2 7.2l-.5 2.6M14.2 8.2l-1.3 2.4M16.6 10.3l-2 1.7M7.3 7.4C5 6 4 4.2 3.5 3M7.4 8.4C5 8.5 3 7.6 2 6.6M9.6 10.4l-.6 2.1M12.2 11l-.9 1.9M8.6 8.3v.01', // Crevettes
  lobster: 'M12 6v10M9.5 8.5h5M9 11h6M9.5 13.5h5M12 16l-2.5 3.5M12 16l2.5 3.5M9.5 8.5L6 5l-2 1.5 2.5 2.5M14.5 8.5L18 5l2 1.5-2.5 2.5M10 6l-1.5-3M14 6l1.5-3', // Kōura
  isopod: 'M12 5c2.9 0 4.9 3.4 4.9 7.6S14.9 20 12 20s-4.9-3.2-4.9-7.4S9.1 5 12 5zM7.8 8.8c2.5 0.9 5.9 0.9 8.4 0M7.2 11.4c2.9 0.9 6.7 0.9 9.6 0M7.2 14.1c2.9 0.9 6.7 0.9 9.6 0M7.8 16.8c2.5 0.9 5.9 0.9 8.5 0M11 5.4C9.8 3.6 8 2.8 6.4 3M13 5.4c1.2-1.8 3-2.6 4.6-2.4M7.4 10.1l-1.6 .5M16.6 10.1l1.6 .5M7.1 12.7l-1.6 .5M16.9 12.7l1.6 .5M7.4 15.4l-1.6 .5M16.6 15.4l1.6 .5M10.7 19.6l-1.1 2.3M13.3 19.6l1.1 2.3', // Isopodes et amphipodes (task 669)
  octopus: 'M12 4c3.3 0 5.5 2.5 5.5 5.5c0 2-1 3.3-2 4l1.5 5M12 4C8.7 4 6.5 6.5 6.5 9.5c0 2 1 3.3 2 4l-1.5 5M10.5 13.5l-.8 6M13.5 13.5l.8 6M10 9v.01M14 9v.01', // Poulpe commun
  nudibranch: 'M3 15.5c1.5-3 4-4.5 8-4.5h4c3 0 5 1.3 6 3.5c-1 .7-2 1.2-3 1.5H4.5c-.6 0-1.2-.2-1.5-.5zM6.5 11.6L5.5 8M8.6 11.1V7.5M16 11l1-3M17.2 11.3l2-2.5M18.3 11.9l2.5-1.3M10.5 13.6v.01M13.5 13.4v.01', // Nudibranches
  shell: 'M12 18.5L4.5 9.5C6 6 9 4.5 12 4.5S18 6 19.5 9.5zM12 18.5L7.6 5.5M12 18.5V4.5M12 18.5l4.4-13M10 18.5l-.6 2h5.2l-.6-2', // Coquillages
  seastar: 'M12 3.6 L14.3 9.4 L20.6 9.8 L15.7 13.8 L17.3 19.9 L12 16.5 L6.7 19.9 L8.3 13.8 L3.4 9.8 L9.7 9.4Z M12 12.6v.01', // Étoiles de mer
  urchin: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0 -8zM16.4 13.2L20.7 14.3M15.3 15.3L18.4 18.4M13.2 16.4L14.3 20.7M10.8 16.4L9.7 20.7M8.7 15.3L5.6 18.4M7.6 13.2L3.3 14.3M7.6 10.8L3.3 9.7M8.7 8.7L5.6 5.6M10.8 7.6L9.7 3.3M13.2 7.6L14.3 3.3M15.3 8.7L18.4 5.6M16.4 10.8L20.7 9.7', // Oursins
  cucumber: 'M4.5 14c0-2.5 2-4 5-4h5.5c3 0 5 1.5 5 3.5s-2 3.5-5 3.5H9.5c-3 0-5-.5-5-3zM8 12.4v.01M11 11.8v.01M14 12v.01M17 12.6v.01M9.5 15v.01M13 15.2v.01M16 14.9v.01M4.8 12.6L2.8 10.6M4.4 14H2.2M4.8 15.5l-2 1.6', // Holothuries
  coral: 'M12 21v-8M12 13L8 9V5.5M8 9L5 7.5M12 13l4-3.5V6M16 9.5l3-1.5M12 16.5l-3.5-1.8V12M8.5 14.7l-2.5.5M12 15.5l3.5-1V11.5M9 21h6', // Coraux
  anemone: 'M8.5 20.5c0-2 .5-4 1.2-5.5h4.6c.7 1.5 1.2 3.5 1.2 5.5zM10 15c-1.5-1.5-3.5-2.5-3.5-5c0-1.2-1-2-2-2M11 15c-.8-2-1.6-3.5-1-6c.3-1.2-.3-2.2-1.2-2.8M12 15V5M13 15c.8-2 1.6-3.5 1-6c-.3-1.2.3-2.2 1.2-2.8M14 15c1.5-1.5 3.5-2.5 3.5-5c0-1.2 1-2 2-2', // Anémones
  jellyfish: 'M5 11a7 6.5 0 0 1 14 0c-1.2.8-2.3.8-3.5 0c-1.2.8-2.3.8-3.5 0c-1.2.8-2.3.8-3.5 0c-1.2.8-2.3.8-3.5 0zM8.5 12c-.5 2 .8 3.5 0 5.5s.5 3 0 3.5M12 12.2c-.6 2.5.8 4.5 0 8.3M15.5 12c.5 2-.8 3.5 0 5.5s-.5 3 0 3.5', // Méduses
  sponge: 'M7 4.5c1.5 1.2 8.5 1.2 10 0M7 4.5c0 6 .5 11 1.5 15.5h7c1-4.5 1.5-9.5 1.5-15.5M10 9.5v.01M14 10.5v.01M11.8 13.5v.01M10.2 16.6v.01M13.8 16.2v.01M7 20.5h10', // Éponges
  worm: 'M10.8 21v-8.2h2.4V21M12 12.8L4.6 7.2M12 12.8L7 3.8M12 12.8V3M12 12.8l5-9M12 12.8l7.4-5.6M9.5 21h5', // Vers
  salamander: 'M12.0 2.4C12.9 2.4 14.0 2.8 14.6 3.3C15.2 3.8 15.4 4.5 15.3 5.2C15.2 5.9 14.3 6.6 14.2 7.4C14.1 8.2 14.6 9.2 14.7 10.2C14.8 11.2 14.8 12.5 14.7 13.4C14.5 14.3 14.0 14.9 13.8 15.6C13.6 16.3 13.5 16.9 13.7 17.6C13.9 18.3 14.5 19.1 15.2 19.8C15.9 20.5 17.9 21.4 17.8 21.6C17.7 21.8 15.5 21.3 14.6 20.8C13.7 20.3 12.9 19.5 12.3 18.8C11.7 18.1 11.4 16.9 11.1 16.4C10.8 15.9 10.5 16.1 10.2 15.6C9.9 15.1 9.5 14.3 9.3 13.4C9.2 12.5 9.2 11.2 9.3 10.2C9.4 9.2 9.9 8.2 9.8 7.4C9.7 6.6 8.8 5.9 8.7 5.2C8.6 4.5 8.8 3.8 9.4 3.3C10.0 2.8 11.1 2.4 12.0 2.4zM14.6 11l2.6-1.2M17.2 9.8l.3-1.3M17.2 9.8l1.3-.1M9.4 11L6.8 9.8M6.8 9.8l-.3-1.3M6.8 9.8l-1.3-.1M14.4 14.4l2.4 1.9M16.8 16.3l1.3 0M16.8 16.3l0 1.3M9.6 14.4l-2.4 1.9M7.2 16.3l-1.3 0M7.2 16.3l0 1.3M14.8 6.2l1.8-1.4M14.9 6.9l2.2-.4M14.6 7.6l2 .5M9.2 6.2L7.4 4.8M9.1 6.9l-2.2-.4M9.4 7.6l-2 .5M10.9 4.3v.01M13.1 4.3v.01', // Nectures et salamandres (task 667)
  turtle: 'M12 7c4 0 7 2.5 7 5.5S16 17 12 17s-7-1.5-7-4.5S8 7 12 7zM12 7V4.5M6 9.5L3.5 8M18 9.5l2.5-1.5M6.5 15.5L4 18M17.5 15.5L20 18M9 9.5l3 3 3-3M12 12.5V17', // Tortue verte
  seal: 'M2.1 6.6C1.8 7.1 1.6 7.2 1.5 8.3C1.4 9.5 1.4 12.1 1.5 13.3C1.6 14.4 1.8 14.7 2.0 15.3C2.3 15.9 2.8 16.5 3.0 16.9C3.1 17.4 3.0 17.8 3.0 18.1C2.9 18.5 2.7 18.7 2.4 18.9C2.2 19.1 1.6 19.2 1.5 19.3C1.4 19.5 1.2 19.7 1.7 19.8C2.1 19.9 3.6 19.9 4.2 19.8C4.9 19.7 5.0 19.1 5.7 19.1C6.3 19.1 6.3 19.8 8.0 19.8C9.7 19.9 14.1 19.9 15.9 19.5C17.8 19.2 18.3 18.4 19.1 17.9C19.8 17.3 20.0 17.1 20.4 16.4C20.8 15.8 21.4 14.9 21.7 13.9C22.0 12.9 22.3 11.6 22.5 10.4C22.6 9.1 22.5 7.0 22.5 6.2C22.4 5.5 22.3 5.9 22.1 5.8C21.9 5.8 21.5 5.7 21.2 6.0C20.9 6.2 20.5 7.2 20.2 7.2C19.9 7.2 19.5 6.2 19.2 6.0C18.9 5.7 18.6 5.2 18.3 5.9C18.0 6.5 17.8 9.1 17.5 10.0C17.2 10.9 16.8 10.9 16.3 11.2C15.8 11.4 15.2 11.6 14.7 11.6C14.2 11.7 13.8 11.6 13.4 11.4C12.9 11.2 12.4 11.1 11.9 10.3C11.4 9.5 10.9 7.3 10.5 6.5C10.1 5.6 9.9 5.6 9.5 5.2C9.1 4.9 8.7 4.7 8.3 4.5C7.9 4.3 7.4 4.2 6.9 4.1C6.4 4.1 5.6 4.1 5.1 4.3C4.5 4.4 3.9 4.7 3.4 5.1C2.9 5.5 2.4 6.0 2.1 6.6zM5.6 8v.01M8.2 8v.01M6.6 9.6l.3.3l.3-.3M5.4 10.2l-1.6.3M5.4 10.9l-1.5.8M8.4 10.2l1.4.3', // Phoque gris
  dolphin: 'M2.0 12.7C2.3 12.5 3.7 12.6 4.2 12.3C4.7 12.0 4.6 11.5 5.0 11.1C5.4 10.7 6.0 10.2 6.8 9.8C7.6 9.5 8.8 9.1 10.0 9.0C11.2 8.9 12.8 8.9 14.0 9.1C15.2 9.3 16.5 9.9 17.5 10.3C18.5 10.7 19.8 11.3 20.2 11.6C20.6 11.9 20.7 11.9 20.2 12.2C19.7 12.5 18.4 12.8 17.0 13.2C15.6 13.5 13.6 14.1 12.0 14.3C10.4 14.5 8.6 14.3 7.4 14.2C6.2 14.1 5.9 13.8 5.0 13.6C4.1 13.4 2.7 13.5 2.2 13.3C1.7 13.2 1.7 12.9 2.0 12.7zM10.6 9.1c1.5-.6 2.8-1.8 3.5-3.4c.6 1.3.7 2.5.3 3.5M20.2 11.9c.9-.8 2-1.2 3-1.1c-.4.6-1 1-1.7 1.1c.7.1 1.3.5 1.7 1.1c-1 .1-2.1-.3-3-1.1M8 14.2c-.2 1-.8 1.9-1.6 2.5c1.3.1 2.5-.6 3.3-1.9M6.6 11.3v.01M2.4 13l2.6.2', // Cétacés (task 671)
  alga: 'M12 21V9M12 14c-3-.5-5.5-3-6-7c3 .5 5.5 2.5 6 7zM12 11c2.5-.5 4.5-2.5 5-6c-2.5.5-4.5 2.5-5 6zM8 21h8', // Algue étoilée
});

/**
 * « Choisir un dessin » (task 2026-12-24-673, *-faune-saisie-dessins): the drawings by group, in the board's order. A diver adding a
 * species picks the one closest to it; each group and drawing has a short label (i18n `species.drawingGroup.<group>`,
 * `species.drawingName.<key>`).
 * @type {ReadonlyArray<{ group: string, keys: readonly string[] }>}
 */
export const DRAWING_GROUPS = Object.freeze([
  { group: 'fish', keys: ['grouper', 'eel', 'seahorse', 'flatfish'] },
  { group: 'sharks', keys: ['shark', 'ray'] },
  { group: 'crustaceans', keys: ['crab', 'shrimp', 'lobster', 'isopod'] },
  { group: 'molluscs', keys: ['octopus', 'nudibranch', 'shell'] },
  { group: 'echinoderms', keys: ['seastar', 'urchin', 'cucumber'] },
  { group: 'cnidarians', keys: ['coral', 'anemone', 'jellyfish'] },
  { group: 'spongesWorms', keys: ['sponge', 'worm'] },
  { group: 'amphibians', keys: ['salamander'] },
  { group: 'reptilesMammals', keys: ['turtle', 'seal', 'dolphin'] },
  { group: 'algae', keys: ['alga'] },
]);

/** The section's leaf (Icon.svelte `leaf`), the drawing of a species that matches no group. */
export const FALLBACK_DRAWING = 'M5 19c0-8 5-13 14-14c-1 9-6 14-14 14zM5 19l7-7';

/** A key the app can draw, or null (unknown, missing). @param {unknown} key @returns {string|null} */
export const drawingKey = (key) => (typeof key === 'string' && Object.hasOwn(SPECIES_DRAWINGS, key) ? key : null);

/**
 * What a tile without a photo draws: the path and the CSS variable of its gradient.
 * @param {unknown} key @returns {{ key: string|null, path: string, background: string }}
 */
export function speciesDrawing(key) {
  const k = drawingKey(key);
  return k ? { key: k, path: SPECIES_DRAWINGS[k], background: `var(--bc-species-art-${k})` } : { key: null, path: FALLBACK_DRAWING, background: 'var(--bc-species-placeholder)' };
}

/** The sides the mock-ups draw, by tile side: a 48 px row, the 55 and 65 px rows (task 2026-12-26-682), a 72 px thumbnail, a 128 px card, the 140 px tile of « Nouvelle espèce »
 * (task 2026-12-24-673), the 240 px observation photo. */
const DRAWN = new Map([[48, 29], [55, 34], [65, 40], [72, 44], [128, 84], [140, 88], [240, 148]]);

/** The search results of « Ajouter une espèce » (task 2026-12-24-670): about 80 % of the tile, as the boards draw it
 * (60, 65 and 70 px since task 2026-12-26-682). */
const RESULTS = new Map([[48, 39], [52, 43], [56, 46], [65, 54], [70, 58]]);

/** The wide headers of the phones, by width: the 358 px picture across the card (faune-*-fiche-android, ios-faune-*-fiche,
 * faune-observation-android, profil-espece-android, ios-profil-espece: 240, 220 or 210 px high) draws it at 221 px. */
const WIDE = new Map([[358, 221]]);

/**
 * The side of the drawing in a tile: about 60 % of the tile's shorter side, as the mock-ups draw it (DRAWN), or about 80 % in the
 * search results (`results`, RESULTS); a wide header draws it at its height (the species page's 456 × 282), or at the side the
 * phones' boards give it (WIDE).
 * @param {number} width @param {number} [height] @param {{ results?: boolean }} [options]
 */
export function drawingSize(width, height = width, { results = false } = {}) {
  if (width > height * 1.4) return WIDE.get(width) ?? height;
  const side = Math.min(width, height);
  if (results) return RESULTS.get(side) ?? Math.round(side * 0.82);
  return DRAWN.get(side) ?? Math.round(side * 0.6);
}
