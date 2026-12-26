// @ts-check
// A kit from a dive's equipment (task 2026-12-26-681, to-do #424): whether the dive's pieces differ from the kit it names,
// and the pieces a kit gets from the dive, for « Mettre à jour » and « Nouveau kit » in the Kit card of the dive's
// Équipement tab (components/DesktopDiveFields.svelte). Pure rules, tested in tests/app/kit-from-dive.test.mjs.
import { undersuitIdsOf } from './inventory.js';

/**
 * The inventory pieces a dive used: its suit, its undergarments and its other pieces (the pieces outside the inventory
 * cannot be in a kit).
 * @param {import('./inventory.js').DiveEquipment} equipment
 * @returns {string[]}
 */
export function divePieces(equipment) {
  return [...new Set([equipment.suitGearId, ...undersuitIdsOf(equipment), ...equipment.gearIds].filter(Boolean))];
}

/**
 * The pieces of a kit that a dive's equipment holds: a computer (a dive's computers come from its data) and a retired piece
 * (applyKit leaves both out) are not compared.
 * @param {{ gearIds: string[] }} kit
 * @param {Map<string, { type: string, retired?: boolean }>} gearById
 */
export function kitPieces(kit, gearById) {
  return kit.gearIds.filter((id) => {
    const g = gearById.get(id);
    return g && !g.retired && g.type !== 'computer';
  });
}

/**
 * How the dive's equipment differs from its kit: null when the dive names no kit or holds the same pieces.
 * @param {import('./inventory.js').DiveEquipment|null|undefined} equipment
 * @param {{ id: string, name: string, gearIds: string[] }|undefined} kit
 * @param {Map<string, { type: string, retired?: boolean }>} gearById
 * @returns {{ dive: number, kit: number, pieces: string[] }|null} the counts, and the dive's pieces
 */
export function kitDifference(equipment, kit, gearById) {
  if (!equipment || !kit || equipment.kitId !== kit.id) return null;
  const pieces = divePieces(equipment);
  const inKit = kitPieces(kit, gearById);
  const same = pieces.length === inKit.length && pieces.every((id) => inKit.includes(id));
  return same ? null : { dive: pieces.length, kit: inKit.length, pieces };
}

/**
 * « Mettre à jour »: the kit's new pieces, the dive's, plus what the kit holds and the dive cannot (its computers, its
 * retired pieces kept for « Remettre en service »).
 * @param {{ gearIds: string[] }} kit
 * @param {string[]} pieces the dive's pieces
 * @param {Map<string, { type: string, retired?: boolean }>} gearById
 */
export function updatedKitPieces(kit, pieces, gearById) {
  const kept = kit.gearIds.filter((id) => {
    const g = gearById.get(id);
    return g && (g.retired || g.type === 'computer');
  });
  return [...new Set([...pieces, ...kept])];
}

/**
 * « Nouveau kit »: the name offered, the kit's name plus « 2 », or the next free number.
 * @param {string} base the selected kit's name
 * @param {string[]} taken the names of every kit
 */
export function newKitName(base, taken) {
  const used = new Set(taken.map((n) => n.trim().toLocaleLowerCase()));
  const stem = base.trim();
  for (let n = 2; ; n++) {
    const name = `${stem} ${n}`;
    if (!used.has(name.toLocaleLowerCase())) return name;
  }
}
