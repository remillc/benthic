// @ts-check
// A piece made by the app from the logbook (lib/computer-pieces.js, lib/suit-pieces.js, `applyComputerPlan` and `applySuitPlan`
// in lib/inventory.js) and never touched by the diver. The join (lib/account-join.js) must tell these from the pieces the diver
// made or edited: an automatic piece carries nothing the logbook does not say, so it never overrides the account's piece.
//
// The test needs no marker in the file (old builds wrote none): the id is the one derived from the logbook value (the diver's
// own pieces have random ids), `createdAt` equals `updatedAt` (any edit moves `updatedAt`), the piece is not retired and it
// holds no field the plan does not write.
import { computerPieceId } from './computer-pieces.js';
import { suitPieceId } from './suit-pieces.js';

const COMPUTER_FIELDS = new Set(['format', 'createdAt', 'retired', 'id', 'name', 'model', 'type', 'computerModel', 'computerSerial', 'serial', 'updatedAt']);
const SUIT_FIELDS = new Set(['format', 'createdAt', 'retired', 'id', 'name', 'model', 'type', 'suitNames', 'updatedAt']);

/**
 * @param {Record<string, any>|null|undefined} piece a gear file
 * @returns {boolean}
 */
export function isAutoPiece(piece) {
  if (!piece || typeof piece !== 'object' || piece.retired || !piece.createdAt || piece.createdAt !== piece.updatedAt) return false;
  if (piece.type === 'computer') {
    if (!piece.computerModel || !Object.keys(piece).every((k) => COMPUTER_FIELDS.has(k))) return false;
    return piece.id === computerPieceId(piece.computerModel, piece.computerSerial ?? '');
  }
  if (piece.type === 'suit') {
    if (!Array.isArray(piece.suitNames) || !piece.suitNames.length || !Object.keys(piece).every((k) => SUIT_FIELDS.has(k))) return false;
    return piece.id === suitPieceId(piece.suitNames[0]);
  }
  return false;
}
