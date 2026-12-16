// @ts-check
// The selection of the equipment lists (to-do 227): pure helpers. A long press on a piece checks it and shows a box beside
// each piece, active and retired alike; the ⋮ menu then offers « Fusionner les <type> » for each type with two pieces or
// more checked, « Remettre en service » when a retired piece is checked, « Retirer de l'équipement » when a piece in service
// is, and « Supprimer » for one or more.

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

/**
 * The actions of the ⋮ menu for the checked pieces, in order: a merge per type with two pieces or more (retired ones
 * included), « Remettre en service » for the retired ones, « Retirer de l'équipement » for those in service, « Supprimer ».
 * @param {import('./inventory.js').Gear[]} pieces the checked pieces
 * @returns {({ merge: import('./inventory.js').GearType }|'restore'|'retire'|'delete')[]}
 */
export function selectionActions(pieces) {
  if (!pieces.length) return [];
  return [
    ...mergeGroups(pieces).map((m) => ({ merge: m.type })),
    ...(pieces.some((g) => g.retired) ? /** @type {const} */ (['restore']) : []),
    ...(pieces.some((g) => !g.retired) ? /** @type {const} */ (['retire']) : []),
    'delete',
  ];
}
