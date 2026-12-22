// @ts-check
// The gear of an imported dive file, for the Benthic+ inventory (decided by Christian on 20 December 2026). Subsurface's core
// keeps no gear: its MacDive.xslt drops the `<gear>` block and its uddf.xslt reads only the dive computer and the cylinders. Before
// the core reads a file, Benthic reads the gear itself from the original text: each piece becomes a piece of the inventory
// (once, however many dives list it) and each dive is tied to the pieces it used (`dive-equipment/<id>.json`). Benthic+ only:
// without it nothing of the gear is imported (lib/inventory.svelte.js `importGear`).
//
// Formats read: MacDive's XML export (`<dive>` › `<gear>` › `<item>`: type, manufacturer, name, serial) and UDDF 3.x (the
// owner's `<equipment>` and each dive's `<equipmentused>` › `<link ref>`). Pure functions: no store, no core.

import { deriveId } from './short-id.js';
import { sameComputer } from './dc-model.js';

/** @typedef {import('./inventory.js').Gear} Gear */

/** An undersuit and a heated undersuit go in a dive's undergarment slot (as lib/inventory.js `isUndersuitType`). @param {string} type */
const isUndersuitType = (type) => type === 'undersuit' || type === 'heatedUndersuit';
/** @typedef {import('./inventory.js').GearType} GearType */

/**
 * One piece as the file gives it, mapped to a Benthic type.
 * @typedef {Object} ImportedPiece
 * @property {GearType} type
 * @property {string} brand
 * @property {string} model
 * @property {string} serial
 * @property {string} sourceType the file's own type text (« Lamp », « Drysuit », « battery »), kept as the free type name of « Autre »
 * @property {Record<string, string>} [details] fields of the type the file tells (a suit's `suitType`)
 */

/**
 * The gear a file gives: the dives by their start time (local, `YYYY-MM-DDTHH:MM:SS`, as the core lists them) with their pieces.
 * @typedef {{ dives: { start: string, pieces: ImportedPiece[] }[] }} GearRead
 */

/** Files whose gear is read are at most this big (the text is read whole). */
export const MAX_GEAR_FILE_BYTES = 64 * 1024 * 1024;

/** Whether a file name may hold gear Benthic reads. @param {string} name */
export const mayHoldGear = (name) => /\.(xml|uddf)$/i.test(name ?? '');

// --- A small XML reader -------------------------------------------------------------------------------------------------------

/** @param {string} text the inside of an element: CDATA unwrapped, entities decoded, trimmed */
export function xmlText(text) {
  return String(text ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => inner.replace(/&/g, '\u0000'))
    .replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\u0000/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const TOKEN = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!(?!\[CDATA\[)[^>]*>|<(\/?)([A-Za-z_][\w.:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;

/**
 * The elements at the top level of a piece of XML, in order: name (without namespace prefix, lowercase), attributes, inside.
 * @param {string} xml
 * @returns {{ name: string, attrs: Record<string, string>, inner: string }[]}
 */
export function xmlChildren(xml) {
  /** @type {{ name: string, attrs: Record<string, string>, inner: string }[]} */
  const out = [];
  let depth = 0;
  /** @type {{ name: string, attrs: Record<string, string>, start: number }|null} */
  let open = null;
  TOKEN.lastIndex = 0;
  let m;
  while ((m = TOKEN.exec(xml))) {
    if (!m[2]) continue;
    const name = m[2].replace(/^.*:/, '').toLowerCase();
    if (m[1]) {
      depth--;
      if (depth === 0 && open) {
        out.push({ name: open.name, attrs: open.attrs, inner: xml.slice(open.start, m.index) });
        open = null;
      }
      continue;
    }
    if (depth === 0) {
      /** @type {Record<string, string>} */
      const attrs = {};
      for (const a of m[3].matchAll(/([\w.:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) attrs[a[1].toLowerCase()] = a[3] ?? a[4] ?? '';
      if (m[4]) out.push({ name, attrs, inner: '' });
      else open = { name, attrs, start: m.index + m[0].length };
    }
    if (!m[4]) depth++;
  }
  return out;
}

/** The text of the first child element of that name. @param {{ name: string, inner: string }[]} children @param {string} name */
const childText = (children, name) => xmlText(children.find((c) => c.name === name)?.inner ?? '');

/** A file's date as the core's start key: `2026-12-14 12:05:53` → `2026-12-14T12:05:53`. @param {string} text */
export function startOf(text) {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2})?/.exec(String(text ?? '').trim());
  return m ? `${m[1]}T${m[2]}${m[3] ?? ':00'}` : '';
}

// --- Types ---------------------------------------------------------------------------------------------------------------------

/**
 * The type texts of other programs (MacDive's types are typed by the diver: any case, any language), first match wins. Tested
 * on the type text first, then on the piece's name (a type left empty, or « underwear » for « Heated Gloves »).
 * @type {[RegExp, GearType, Record<string, string>?][]}
 */
export const TYPE_RULES = [
  [/\bheated\b.*\bgloves?\b|\bgloves?\b.*\bheated\b|gants? chauffants?/i, 'heatedGloves'],
  [/\bheated\b.*\bsocks?\b|\bsocks?\b.*\bheated\b|chaussettes? chauffantes?/i, 'heatedSocks'],
  [/\bheated\b|\bheating\b|chauffant/i, 'heatedUndersuit'],
  [/under ?(suit|garment|wear)|base ?layer|sous-v[eê]tement/i, 'undersuit'],
  [/\bo2 ?(cells?|sensors?)\b|oxygen (cells?|sensors?)|cellules?/i, 'o2Cells'],
  [/rebreather|\b(ccr|scr)\b|recycleur/i, 'rebreather'],
  [/\bhood\b|cagoule/i, 'hood'],
  [/\bslate\b|ardoise|wet ?notes?/i, 'slate'],
  [/snorkel|\btuba\b/i, 'snorkel'],
  [/spear ?gun|arbal[èe]te|\bfusil\b/i, 'speargun'],
  [/dry ?gloves?|gants? [ée]tanches?/i, 'dryGloves'],
  [/\bgloves?\b|\bgants?\b/i, 'wetGloves'],
  [/dry ?suit|\bdry\b|[ée]tanche/i, 'suit', { suitType: 'dry' }],
  [/semi[- ]?dry|semi[- ]?[ée]tanche/i, 'suit', { suitType: 'semi' }],
  [/wet ?suit|shorty|\bskin\b|humide/i, 'suit', { suitType: 'wet' }],
  [/\bsuit\b|combinaison/i, 'suit'],
  // Task 2026-12-22-652: after the suits (« Drysuit with boots »), before the fins (« fin boots ») and the computer (« transmitter for the computer »).
  [/\bboots?\b|\bbottes?\b|bottillons?|chaussons?/i, 'boots'],
  [/transmitter|transmetteur|[ée]metteur/i, 'transmitter'],
  [/computer|ordinateur/i, 'computer'],
  [/regulator|\breg\b|first stage|second stage|\bocto(pus)?\b|d[ée]tendeur/i, 'regulator'],
  [/\bbcd?\b|\bwing\b|buoyancy|\bstab\b|gilet|veste/i, 'bcd'],
  [/ankle/i, 'ankleWeights'],
  [/weight|\blead\b|\blest\b|plomb/i, 'weights'],
  [/\b(tank|cylinder|bottle|stage)s?\b|bouteille|\bbloc\b/i, 'cylinder'],
  [/\b(lamp|light|torch)s?\b|lampe|phare/i, 'light'],
  [/\bmask\b|masque/i, 'mask'],
  [/\bfins?\b|palmes?/i, 'fins'],
  [/scooter|\bdpv\b|propulseur/i, 'scooter'],
  [/\bd?smb\b|sausage|marker buoy|parachute|saucisse/i, 'dsmb'],
  [/\bfloat\b|surface buoy|dive flag|bou[ée]e/i, 'floatBuoy'],
  [/line cutter|\bcutter\b|shears|coupe-?fil|ciseaux/i, 'knife'],
  [/\bknife\b|couteau/i, 'diveKnife'],
  [/compass|boussole|compas/i, 'compass'],
  [/\bcamera\b|\bvideo\b|appareil photo|cam[ée]ra/i, 'camera'],
];

/** Drysuit brands and models: a piece without type named so is a drysuit (« DUI CF200 »). */
const DRYSUIT_NAMES = /\b(cf ?200|tls ?350|flx|cls ?280|trilam)\b/i;
const DRYSUIT_BRANDS = /^(dui|diving unlimited( international)?|santi|otter|ursuit)$/i;

/** Types whose pieces the name can make more precise. */
const CLOTHING = new Set(['suit', 'undersuit', 'heatedUndersuit', 'hood', 'boots', 'wetGloves', 'dryGloves', 'heatedGloves', 'heatedSocks']);

/** @param {string} text @returns {{ type: GearType, details?: Record<string, string> }|null} */
function ruleFor(text) {
  if (!text.trim()) return null;
  for (const [pattern, type, details] of TYPE_RULES) if (pattern.test(text)) return details ? { type, details: { ...details } } : { type };
  return null;
}

/**
 * The Benthic type of a piece from its type text, its name and its brand. The name refines a type that stands for several
 * (a « Drysuit » named « Powerstrech underwear » is an undersuit, an « underwear » named « Heated Gloves » heated gloves) and
 * names the type when it is empty; what is still unknown is « Autre », with the file's type text as its free type name.
 * @param {string} sourceType @param {string} name @param {string} brand
 * @returns {{ type: GearType, details?: Record<string, string> }}
 */
export function mapGearType(sourceType, name, brand) {
  const byType = ruleFor(sourceType);
  const byName = ruleFor(name);
  if (byName && !byType) return byName;
  // Clothing the name says more precisely about: a heated piece, an undergarment, dry gloves.
  if (byName && byType && CLOTHING.has(byType.type) && CLOTHING.has(byName.type)) return byName;
  if (byType) return byType;
  if (DRYSUIT_NAMES.test(name) || DRYSUIT_BRANDS.test(brand.trim())) return { type: 'suit', details: { suitType: 'dry' } };
  return { type: 'other' };
}

/**
 * One piece of the file as an ImportedPiece; null when it names nothing (no brand, no name, no serial number).
 * @param {{ sourceType: string, brand: string, name: string, serial: string, details?: Record<string, string> }} raw
 * @returns {ImportedPiece|null}
 */
export function importedPiece({ sourceType, brand, name, serial, details }) {
  if (!brand && !name && !serial) return null;
  const mapped = mapGearType(sourceType, name, brand);
  const all = { ...(mapped.details ?? {}), ...(details ?? {}) };
  return { type: mapped.type, brand, model: name, serial, sourceType, ...(Object.keys(all).length ? { details: all } : {}) };
}

// --- MacDive -------------------------------------------------------------------------------------------------------------------

/** Whether a text is a MacDive XML export (its `<dives>` root with MacDive's doctype or `<schema>`). @param {string} head */
export const isMacDive = (head) => /<dives[\s>]/.test(head) && /mac-dive\.com|<schema>/i.test(head);

/**
 * The gear of a MacDive export: each `<dive>`'s `<date>` and `<gear>` items. The `<events>` « Set Point » entries are a
 * rebreather's setpoint changes, not gear: they are not read.
 * @param {string} xml
 * @returns {GearRead}
 */
export function readMacDiveGear(xml) {
  /** @type {GearRead} */
  const read = { dives: [] };
  let at = 0;
  for (;;) {
    const open = xml.indexOf('<dive>', at);
    if (open < 0) break;
    const close = xml.indexOf('</dive>', open);
    const end = close < 0 ? xml.length : close;
    const block = xml.slice(open, end);
    at = end + 1;
    const gearAt = block.indexOf('<gear>');
    if (gearAt < 0) continue;
    const gearEnd = block.indexOf('</gear>', gearAt);
    const start = startOf(xmlText(/<date>([\s\S]*?)<\/date>/.exec(block)?.[1] ?? ''));
    /** @type {ImportedPiece[]} */
    const pieces = [];
    for (const item of xmlChildren(block.slice(gearAt + 6, gearEnd < 0 ? block.length : gearEnd))) {
      if (item.name !== 'item') continue;
      const c = xmlChildren(item.inner);
      const piece = importedPiece({ sourceType: childText(c, 'type'), brand: childText(c, 'manufacturer'), name: childText(c, 'name'), serial: childText(c, 'serial') });
      if (piece) pieces.push(piece);
    }
    if (start && pieces.length) read.dives.push({ start, pieces });
  }
  return read;
}

// --- UDDF ----------------------------------------------------------------------------------------------------------------------

/**
 * UDDF's equipment elements and their Benthic type. Left out: the dive computer and the tanks (Subsurface's own import keeps
 * them: the logbook's computers become pieces through lib/computer-pieces.js, the cylinders are the dive's), the compressor
 * and the configurations (a configuration's links are followed).
 * @type {Record<string, { type: GearType, sourceType: string }>}
 */
export const UDDF_TYPES = {
  boots: { type: 'boots', sourceType: '' },
  buoyancycontroldevice: { type: 'bcd', sourceType: '' },
  camera: { type: 'camera', sourceType: '' },
  videocamera: { type: 'camera', sourceType: '' },
  compass: { type: 'compass', sourceType: '' },
  fins: { type: 'fins', sourceType: '' },
  gloves: { type: 'wetGloves', sourceType: 'Gloves' },
  knife: { type: 'diveKnife', sourceType: '' },
  lead: { type: 'weights', sourceType: '' },
  light: { type: 'light', sourceType: '' },
  mask: { type: 'mask', sourceType: '' },
  rebreather: { type: 'rebreather', sourceType: '' },
  regulator: { type: 'regulator', sourceType: '' },
  scooter: { type: 'scooter', sourceType: '' },
  suit: { type: 'suit', sourceType: 'Suit' },
  variouspieces: { type: 'other', sourceType: '' },
  watch: { type: 'other', sourceType: 'Watch' },
};

/** UDDF `<suittype>` values. @type {Record<string, string>} */
const UDDF_SUIT_TYPES = { 'dive-skin': 'wet', 'wet-suit': 'wet', 'dry-suit': 'dry' };

/** Whether a text is a UDDF file. @param {string} head */
export const isUddf = (head) => /<(\w+:)?uddf[\s>]/i.test(head);

/**
 * The gear of a UDDF file: the owner's equipment, and for each dive the pieces its `<equipmentused>` links to (through an
 * `<equipmentconfiguration>` too).
 * @param {string} xml
 * @returns {GearRead}
 */
export function readUddfGear(xml) {
  /** @type {GearRead} */
  const read = { dives: [] };
  const owner = /<owner\b[^>]*>([\s\S]*?)<\/owner>/i.exec(xml)?.[1] ?? '';
  const equipment = /<equipment\b[^>]*>([\s\S]*?)<\/equipment>/i.exec(owner)?.[1] ?? '';
  if (!equipment) return read;
  /** @type {Map<string, ImportedPiece>} */
  const byId = new Map();
  /** @type {Map<string, string[]>} */
  const configurations = new Map();
  for (const item of xmlChildren(equipment)) {
    const id = item.attrs.id ?? '';
    const c = xmlChildren(item.inner);
    if (item.name === 'equipmentconfiguration') {
      configurations.set(id, c.filter((x) => x.name === 'link').map((x) => x.attrs.ref ?? ''));
      continue;
    }
    const known = UDDF_TYPES[item.name];
    if (!known || !id) continue;
    const manufacturer = c.find((x) => x.name === 'manufacturer');
    const brand = manufacturer ? childText(xmlChildren(manufacturer.inner), 'name') || xmlText(manufacturer.inner) : '';
    const name = childText(c, 'model') || childText(c, 'name');
    const serial = childText(c, 'serialnumber');
    if (!brand && !name && !serial) continue;
    /** @type {ImportedPiece} */
    let piece = { type: known.type, brand, model: name, serial, sourceType: known.sourceType };
    if (item.name === 'suit' || item.name === 'gloves') {
      // The name can say more: « Heated vest » under suits, « Dry gloves ».
      const byName = mapGearType(item.name === 'gloves' ? 'Gloves' : '', name, brand);
      if (byName.type !== 'other') piece = { ...piece, type: byName.type, ...(byName.details ? { details: byName.details } : {}) };
      const suitType = UDDF_SUIT_TYPES[childText(c, 'suittype').toLowerCase()];
      if (piece.type === 'suit' && suitType) piece.details = { suitType };
    }
    if (piece.type !== 'other') piece.sourceType = '';
    byId.set(id, piece);
  }
  for (const m of xml.matchAll(/<informationbeforedive\b[^>]*>([\s\S]*?)<\/informationbeforedive>/gi)) {
    const block = m[1];
    const start = startOf(xmlText(/<datetime>([\s\S]*?)<\/datetime>/i.exec(block)?.[1] ?? ''));
    const used = /<equipmentused\b[^>]*>([\s\S]*?)<\/equipmentused>/i.exec(block)?.[1] ?? '';
    const refs = [...used.matchAll(/<link\b[^>]*\bref\s*=\s*["']([^"']*)["']/gi)].map((r) => r[1]);
    /** @type {ImportedPiece[]} */
    const pieces = [];
    for (const ref of refs.flatMap((r) => configurations.get(r) ?? [r])) {
      const piece = byId.get(ref);
      if (piece && !pieces.includes(piece)) pieces.push(piece);
    }
    if (start && pieces.length) read.dives.push({ start, pieces });
  }
  return read;
}

/**
 * The gear of a dive file, from its name and text; null when the file is of no format read here or names no gear.
 * @param {string} name @param {string} text
 * @returns {GearRead|null}
 */
export function readGear(name, text) {
  if (!mayHoldGear(name)) return null;
  const head = text.slice(0, 4096);
  const read = isMacDive(head) ? readMacDiveGear(text) : isUddf(head) ? readUddfGear(text) : null;
  return read?.dives.length ? read : null;
}

// --- Into the inventory ---------------------------------------------------------------------------------------------------------

/** @param {string|undefined} s */
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Whether a piece of the inventory is the imported piece: same type, then the serial number when both have one, else the same
 * brand and model (case and spacing aside). A computer is compared as the logbook's computers are (lib/dc-model.js).
 * @param {Partial<Gear>} piece @param {ImportedPiece} imported
 */
export function samePiece(piece, imported) {
  if (piece.type !== imported.type) return false;
  if (imported.type === 'computer' && sameComputer(/** @type {any} */ (piece), { model: [imported.brand, imported.model].filter(Boolean).join(' '), serial: imported.serial })) return true;
  if (norm(piece.serial) && norm(imported.serial)) return norm(piece.serial) === norm(imported.serial);
  const full = norm([imported.brand, imported.model].filter(Boolean).join(' '));
  if (norm(piece.brand) === norm(imported.brand) && norm(piece.model) === norm(imported.model)) return true;
  // A piece typed by hand may hold its brand and model in its name only.
  return !norm(piece.model) && !!full && norm(piece.name) === full && (!norm(piece.brand) || norm(piece.brand) === norm(imported.brand));
}

/** The id of a piece made by an import: the same on every device for the same piece. @param {ImportedPiece} p */
export const importedPieceId = (p) => deriveId(`imported-gear|${p.type}|${norm(p.brand)}|${norm(p.model)}|${norm(p.serial)}`);

/**
 * The inventory file of a new piece.
 * @param {ImportedPiece} p @param {string} id @param {string} at the stamp
 * @returns {Gear}
 */
export function newPieceFile(p, id, at) {
  const fullName = [p.brand, p.model].filter(Boolean).join(' ');
  /** @type {Record<string, string>} */
  const details = { ...(p.details ?? {}) };
  if (p.type === 'other' && p.sourceType) details.typeName = p.sourceType;
  /** @type {Gear} */
  const piece = { format: 1, createdAt: at, updatedAt: at, retired: false, id, type: p.type, name: fullName || p.sourceType || p.serial };
  if (p.brand) piece.brand = p.brand;
  if (p.model) piece.model = p.model;
  if (p.serial) piece.serial = p.serial;
  if (Object.keys(details).length) piece.details = details;
  return piece;
}

/**
 * What an import adds to the inventory: the pieces no piece already is (each once), and for each dive found in the logbook the
 * pieces it used, added to what its record holds (a suit goes in the suit slot when it is empty, undergarments in theirs, the
 * rest in « Autre équipement »; a dive holds one suit, so a second one is not ticked; a computer is not ticked on a dive: a dive's computers come from its data).
 * @param {GearRead} read
 * @param {Gear[]} pieces the inventory's pieces, retired ones included
 * @param {(start: string) => string} keyOfStart the dive key (lib/inventory.js `diveKeyOf`) of the logbook's dive with that start; '' for none
 * @returns {{ create: ImportedPiece[], links: { diveKey: string, suitGearId: string, undersuitGearIds: string[], gearIds: string[] }[], idOf: (p: ImportedPiece) => string }}
 */
export function planGearImport(read, pieces, keyOfStart) {
  /** @type {{ piece: ImportedPiece, id: string }[]} */
  const created = [];
  /** @param {ImportedPiece} p */
  const idOf = (p) => {
    const have = pieces.find((g) => samePiece(g, p));
    if (have) return have.id;
    const made = created.find((c) => samePiece({ ...c.piece, name: '' }, p));
    if (made) return made.id;
    const id = importedPieceId(p);
    created.push({ piece: p, id });
    return id;
  };
  /** @type {Map<string, { diveKey: string, suitGearId: string, undersuitGearIds: string[], gearIds: string[] }>} */
  const links = new Map();
  for (const dive of read.dives) {
    const ids = dive.pieces.map((p) => ({ p, id: idOf(p) }));
    const diveKey = keyOfStart(dive.start);
    if (!diveKey) continue;
    const link = links.get(diveKey) ?? { diveKey, suitGearId: '', undersuitGearIds: [], gearIds: [] };
    for (const { p, id } of ids) {
      if (p.type === 'computer') continue;
      // A dive has one suit (Subsurface's `suit`): a second one listed is not ticked.
      if (p.type === 'suit') {
        if (!link.suitGearId) link.suitGearId = id;
      } else if (isUndersuitType(p.type)) {
        if (!link.undersuitGearIds.includes(id)) link.undersuitGearIds.push(id);
      } else if (!link.gearIds.includes(id)) link.gearIds.push(id);
    }
    links.set(diveKey, link);
  }
  return { create: created.map((c) => c.piece), links: [...links.values()], idOf };
}

/**
 * The import's message with the pieces it added to the Benthic+ inventory: « 3 plongées importées. 7 pièces ajoutées à
 * l’inventaire »; the message alone when none was added (and always without Benthic+, which imports no gear).
 * @param {string} message « 3 plongées importées »
 * @param {number} pieces
 * @param {(key: string, params?: Record<string, unknown>) => string} t
 */
export function withGearCount(message, pieces, t) {
  if (!(pieces > 0)) return message;
  return t('logbook.importedWithGear', { dives: message, gear: t('logbook.gearAdded', { n: pieces }) });
}
