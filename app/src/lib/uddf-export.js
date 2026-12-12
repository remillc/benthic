// @ts-check
// UDDF export, completed (to-do #175): reads the equipment inventory and the diver's profile on the device and adds them
// to the core's export (lib/uddf-extras.js says what and where). The core's file is read as a staged file, completed
// in memory and written again as the file to share. Any failure leaves the core's file as it is: the export never fails
// for what Benthic adds.
import { BenthicCore } from 'benthic-core';
import { completeUddf } from './uddf-extras.js';
import { startKeyOf } from './inventory.js';

/** The largest file completed in memory and passed over the plugin's bridge in one piece. */
export const MAX_COMPLETED_BYTES = 48 * 1024 * 1024;
const CHUNK = 3 * 1024 * 1024;

/** @param {string} b64 @returns {Uint8Array} */
function fromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** @param {Uint8Array} bytes */
function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * What the inventory and the profile give, for `completeUddf`.
 * @param {number[]} ids the exported dives (the core's ids)
 * @param {boolean} anonymize
 * @param {boolean} whole
 */
export async function uddfExtrasData(ids, anonymize, whole) {
  const inv = await import('./inventory.svelte.js');
  if (!inv.gear.ready) await inv.loadInventory();
  const { logbook } = await import('./logbook.svelte.js');
  const wanted = new Set(ids);
  /** @type {Map<string, string[]>} */
  const usedByStart = new Map();
  for (const d of logbook.dives) {
    if (!wanted.has(d.id)) continue;
    const e = inv.equipmentOf(d);
    const used = [e.suitGearId, ...(e.undersuitGearIds ?? []), ...e.gearIds].filter(Boolean);
    if (used.length) usedByStart.set(startKeyOf(d), used);
  }
  /** @type {Record<string, string>} */
  const nextService = {};
  for (const ev of inv.evaluations()) {
    const g = ev.item.gearId;
    if (ev.dueDate && (!nextService[g] || ev.dueDate < nextService[g])) nextService[g] = ev.dueDate;
  }
  let profile = null;
  if (!anonymize && whole) {
    const p = await import('./profile.svelte.js');
    if (!p.diver.ready) await p.loadProfile();
    profile = { info: p.diver.info, documents: p.diver.certs };
  }
  return { pieces: inv.gear.pieces, maintenance: inv.gear.maintenance, usedByStart, nextService, profile, whole, anonymize };
}

/**
 * The core's UDDF file (`uri`, in the share folder), completed; the new file's URI, or `uri` when nothing was added.
 * @param {number[]} ids @param {boolean} anonymize @param {string} name @param {boolean} whole
 * @param {string} uri the file the core wrote
 * @returns {Promise<string>}
 */
export async function completeUddfFile(ids, anonymize, name, whole, uri) {
  /** @type {string} */
  let path = '';
  try {
    const data = await uddfExtrasData(ids, anonymize, whole);
    if (!data.pieces.length && !data.profile) return uri;
    const staged = await BenthicCore.exportDives({ ids, format: 'uddf', anonymize, name, stage: true });
    path = staged.path ?? '';
    if (!path || (staged.size ?? 0) > MAX_COMPLETED_BYTES) return uri;
    /** @type {Uint8Array[]} */
    const parts = [];
    let total = 0;
    while (total < (staged.size ?? 0)) {
      const { data: chunk } = await BenthicCore.readFileChunk({ path, offset: total, length: CHUNK });
      const bytes = fromBase64(chunk);
      if (!bytes.length) break;
      parts.push(bytes);
      total += bytes.length;
    }
    const all = new Uint8Array(total);
    let at = 0;
    for (const p of parts) {
      all.set(p, at);
      at += p.length;
    }
    const text = new TextDecoder().decode(all);
    const completed = completeUddf(text, data);
    if (completed === text) return uri;
    return (await BenthicCore.writeShareFile({ name, base64: toBase64(new TextEncoder().encode(completed)) })).uri;
  } catch (e) {
    console.error('UDDF: the equipment and the profile were left out', e);
    return uri;
  } finally {
    if (path) await BenthicCore.discardImport({ path }).catch(() => {});
  }
}
