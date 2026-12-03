// @ts-check
// Duplicate dive computers (task 2026-11-09-18, then task 2026-12-03-481): which entries of « Ordinateurs du carnet » may be
// one computer, which to keep, and, for a Benthic+ diver, how that shows and is settled in Profil › Équipement, where each
// computer is a piece tied to the logbook by model and serial number (lib/computer-pieces.js). Pure functions: the core and
// the inventory are passed in, so the tests run them without either.
import { modelKey, sameComputer } from './dc-model.js';

/** @typedef {import('benthic-core').LogbookComputer} LogbookComputer */
/** @typedef {import('./inventory.js').Gear} Gear */

/** A computer as the diver calls it. @param {LogbookComputer} c */
export const computerName = (c) => c.nickname || c.model;

/** What the core knows of two computers found in the same dives. @param {LogbookComputer} a @param {LogbookComputer} b */
const sharedWith = (a, b) => a.shared?.find((s) => s.model === b.model && s.serial === b.serial);

/** Share of their common dives that must be the same recording. */
const SAME_RECORDING_SHARE = 0.8;

/**
 * Whether two model names may be one model: the same once spacing, case and accents are dropped, or one is the other with
 * the brand in front (« Perdix AI » written by an import, « Shearwater Perdix AI » by the computer itself; task
 * 2026-12-03-481).
 * @param {string} a @param {string} b
 */
function sameModel(a, b) {
  if (a === b) return true;
  const ka = modelKey(a);
  const kb = modelKey(b);
  if (!ka || !kb) return false;
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  return short === long || (short.length >= 4 && long.endsWith(short));
}

/**
 * Whether two computers may be one. Two serial numbers decide: the same one is
 * the same computer, different ones are two computers. When one is missing, two
 * computers found in the same dives are compared by their profiles, whatever
 * their names: the name alone proves nothing. Those that never meet in a dive
 * can only be compared by model (spec).
 * @param {LogbookComputer} a
 * @param {LogbookComputer} b
 */
function mayBeSame(a, b) {
  if (a.serial && b.serial) return a.serial === b.serial;
  const shared = sharedWith(a, b);
  if (shared) return shared.same / shared.dives >= SAME_RECORDING_SHARE;
  return sameModel(a.model, b.model);
}

/**
 * The entry to keep of two duplicates: the one with a serial number, then the
 * one the diver named, then the one with the most dives. Merging the other way
 * would lose the serial number or the name.
 * @param {LogbookComputer} a
 * @param {LogbookComputer} b
 */
function keeperOf(a, b) {
  const order =
    Number(!!b.serial) - Number(!!a.serial) ||
    Number(!!b.nickname) - Number(!!a.nickname) ||
    b.dives - a.dives ||
    `${a.model}\n${a.serial}`.localeCompare(`${b.model}\n${b.serial}`);
  return order <= 0 ? a : b;
}

/**
 * The computers this one should be merged into: it is the entry to remove.
 * @param {LogbookComputer} computer
 * @param {LogbookComputer[]} all
 */
export function mergeTargets(computer, all) {
  return all
    .filter((other) => other !== computer && mayBeSame(computer, other) && keeperOf(computer, other) === other)
    .sort((a, b) => (keeperOf(a, b) === a ? -1 : 1));
}

/**
 * The duplicates that should be merged into this computer: it is the one kept.
 * @param {LogbookComputer} computer
 * @param {LogbookComputer[]} all
 */
export function duplicatesOf(computer, all) {
  return all.filter((other) => other !== computer && mayBeSame(computer, other) && keeperOf(computer, other) === computer);
}

/** In how many dives the two are the same recording: only one is kept there. @param {LogbookComputer} a @param {LogbookComputer} b */
export const sameRecordings = (a, b) => sharedWith(a, b)?.same ?? 0;

/**
 * The logbook computer a piece stands for: its tie (`computerModel`, `computerSerial`), else the one with its brand, model
 * and serial number (lib/dc-model.js `sameComputer`). Undefined when none.
 * @param {Gear} piece
 * @param {LogbookComputer[]} computers
 */
export function computerOfPiece(piece, computers) {
  if (piece.type !== 'computer') return undefined;
  if (piece.computerModel) return computers.find((c) => c.model === piece.computerModel && c.serial === (piece.computerSerial ?? ''));
  return computers.find((c) => sameComputer(piece, c));
}

/**
 * The possible duplicates among the diver's computers (Profil › Équipement, task 2026-12-03-481): each logbook computer
 * that should be merged into another's (the « Doublon possible » rule of « Ordinateurs du carnet ») whose keeper is a piece,
 * with the pieces that may be kept, best first. `piece` is the duplicate's own piece, null when it has none (a piece merged
 * or deleted before the merge moved the dives too): its dives still wait to be moved. Retired pieces take no part.
 * @param {Gear[]} pieces
 * @param {LogbookComputer[]} computers
 * @returns {{ piece: Gear|null, computer: LogbookComputer, keepers: { piece: Gear, computer: LogbookComputer }[] }[]}
 */
export function pieceDuplicates(pieces, computers) {
  const active = pieces.filter((g) => g.type === 'computer' && !g.retired);
  /** @type {Map<LogbookComputer, Gear>} */
  const pieceOf = new Map();
  for (const c of computers) {
    const piece = active.find((g) => g.computerModel && g.computerModel === c.model && (g.computerSerial ?? '') === c.serial) ?? active.find((g) => !g.computerModel && sameComputer(g, c));
    if (piece) pieceOf.set(c, piece);
  }
  /** @type {{ piece: Gear|null, computer: LogbookComputer, keepers: { piece: Gear, computer: LogbookComputer }[] }[]} */
  const found = [];
  for (const computer of computers) {
    const piece = pieceOf.get(computer) ?? null;
    if (!piece && !(computer.dives > 0)) continue;
    if (piece && found.some((d) => d.piece?.id === piece.id)) continue;
    const keepers = mergeTargets(computer, computers)
      .map((c) => ({ piece: /** @type {Gear} */ (pieceOf.get(c)), computer: c }))
      .filter((k) => k.piece && k.piece.id !== piece?.id);
    if (keepers.length) found.push({ piece, computer, keepers });
  }
  const nameOf = (/** @type {(typeof found)[number]} */ d) => d.piece?.name ?? computerName(d.computer);
  return found.sort((x, y) => nameOf(x).localeCompare(nameOf(y)));
}

/**
 * The logbook merges that go with merging computer pieces (Christian's decision of 3 December 2026): the logbook computer of
 * each other piece is merged into the kept piece's (the core's `merge`, as « Ordinateurs du carnet » does), so its dives move
 * to the kept computer. The kept piece's computer is its own, else the first other's that has one, as `mergeGear` keeps
 * the tie. A computer that is not in the logbook, or is the kept one, needs no merge.
 * @param {Gear} keep
 * @param {Gear[]} others
 * @param {LogbookComputer[]} computers
 * @returns {{ model: string, serial: string, intoModel: string, intoSerial: string }[]}
 */
export function logbookMerges(keep, others, computers) {
  const computersOf = others.filter((g) => g.type === 'computer');
  const ofOthers = computersOf.map((g) => computerOfPiece(g, computers));
  // The tie the kept piece ends with, exactly as `mergeGear` chooses it.
  const tie = keep.computerModel ? keep : computersOf.find((g) => g.computerModel);
  const into = tie ? computerOfPiece(tie, computers) : undefined;
  if (!into) return [];
  /** @type {Set<LogbookComputer>} */
  const seen = new Set([into]);
  /** @type {{ model: string, serial: string, intoModel: string, intoSerial: string }[]} */
  const merges = [];
  for (const c of ofOthers) {
    if (!c || seen.has(c)) continue;
    seen.add(c);
    merges.push({ model: c.model, serial: c.serial, intoModel: into.model, intoSerial: into.serial });
  }
  return merges;
}

/**
 * Merges pieces and, for computers, their logbook computers: the logbook first, one undoable step per merge, then the pieces
 * in one transaction. When a step fails, the logbook steps already made are undone and the error goes back to the caller.
 * @param {{
 *   keep: Gear,
 *   others: Gear[],
 *   computers: LogbookComputer[],
 *   mergeLogbook: (merge: { model: string, serial: string, intoModel: string, intoSerial: string }) => Promise<unknown>,
 *   undoLogbook: () => Promise<unknown>,
 *   mergePieces: () => Promise<[string, unknown][]>,
 * }} work `mergePieces` gives back the files as they were (`mergeGear`)
 * @returns {Promise<{ steps: number, before: [string, unknown][] }>} what undoing needs: the logbook steps and the files
 */
export async function mergeWithLogbook({ keep, others, computers, mergeLogbook, undoLogbook, mergePieces }) {
  let steps = 0;
  try {
    for (const merge of logbookMerges(keep, others, computers)) {
      await mergeLogbook(merge);
      steps++;
    }
    const before = await mergePieces();
    return { steps, before };
  } catch (e) {
    for (; steps > 0; steps--) await undoLogbook().catch(() => {});
    throw e;
  }
}
