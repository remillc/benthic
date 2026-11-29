// @ts-check
// The selection of the equipment lists (to-do 227): pure helpers. A long press on a piece checks it and shows a box beside
// each piece; the ⋮ menu then offers « Fusionner les <type> » for each type with two pieces or more checked, « Retirer de
// l'équipement » and « Supprimer » for one or more.

/**
 * The types with two pieces or more checked, in the order the types first appear in the selection.
 * @param {import('./inventory.js').Gear[]} pieces the checked pieces
 * @returns {{ type: import('./inventory.js').GearType, pieces: import('./inventory.js').Gear[] }[]}
 */
export function mergeGroups(pieces) {
  /** @type {Map<string, import('./inventory.js').Gear[]>} */
  const byType = new Map();
  for (const g of pieces) byType.set(g.type, [...(byType.get(g.type) ?? []), g]);
  return [...byType.entries()].filter(([, list]) => list.length >= 2).map(([type, list]) => ({ type: /** @type {any} */ (type), pieces: list }));
}

/** The piece offered first when merging: the oldest one (its file was created first). @param {import('./inventory.js').Gear[]} pieces */
export function defaultKeeper(pieces) {
  return [...pieces].sort((a, b) => ((a.createdAt ?? '') < (b.createdAt ?? '') ? -1 : (a.createdAt ?? '') > (b.createdAt ?? '') ? 1 : 0))[0];
}
