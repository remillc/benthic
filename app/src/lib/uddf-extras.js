// @ts-check
// UDDF export, completed (to-do #175). The core's UDDF export (Subsurface's uddf-export.xslt, never modified) writes, of the
// diver, only the dive computers in `diver › owner › equipment`, an empty first and last name, and each dive's lead in
// `equipmentused`. Benthic keeps more: this module adds it to the exported text, as plain string insertions at the places
// UDDF 3.2.3 (uddf.xsd) puts it, so that the file stays valid for other software and Subsurface still imports it (its
// uddf.xslt reads none of the additions). Pure: the caller (lib/uddf-export.js) reads the device and passes the data.
//
// What is added, with the order the schema requires (`personType`: personal, address, contact, equipment, medical,
// education, divepermissions, diveinsurances, notes; `equipmentType`: the pieces by element name, alphabetically):
//   owner › personal       first and last name, birthdate, bloodgroup (profile; the schema's `xs:all`, no order)
//   owner › equipment      the inventory: one element per piece, with manufacturer, model, serial number, purchase date, next
//                          service date and, in `notes`, the note, the retirement and the maintenance rules and history
//   owner › medical        one `examination` per medical certificate (date, expiry and doctor in notes, link to the files)
//   owner › education      one `certification` per card (level, number, agency, instructor, dates)
//   owner › diveinsurances one `insurance` per insurance (insurer, start, end; policy, plan, emergency phone in notes)
//   owner › notes          links to the files of the cards and documents (`certificationType` has no link or notes)
//   mediadata › image      one entry per document file (name and format only: the bytes stay in the .benthic file)
//   dive › informationbeforedive › equipmentused › link   the pieces the dive used
// Left out: the emergency contact (UDDF has no field for one: `contact` is the person's own phone and e-mail), the other
// documents (« Autre »), the pieces typed by hand on a dive (no id to link), and the service interval (the schema does not
// say its unit; the rule is written in the piece's notes instead). The .benthic file stays the one complete copy.

/** @typedef {import('./inventory.js').Gear} Gear */
/** @typedef {import('./maintenance.js').MaintenanceItem} MaintenanceItem */
/** @typedef {import('./profile.js').Certification} Document */
/** @typedef {import('./profile.js').DiverInfo} DiverInfo */

/** @param {unknown} s */
export const escapeXml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** An xs:ID: a letter first, then letters, digits, `_`, `-`, `.`. @param {string} s */
const idOf = (s) => `gear-${String(s).replace(/[^A-Za-z0-9_.-]/g, '_')}`;

/** The UDDF element of each type of piece, `equipmentType`'s names. */
export const PIECE_ELEMENT = /** @type {Record<string, string>} */ ({
  computer: 'divecomputer',
  regulator: 'regulator',
  suit: 'suit',
  undersuit: 'suit',
  heatedUndersuit: 'suit',
  hood: 'variouspieces',
  cylinder: 'tank',
  rebreather: 'rebreather',
  o2Cells: 'variouspieces',
  bcd: 'buoyancycontroldevice',
  light: 'light',
  weights: 'lead',
  ankleWeights: 'lead',
  mask: 'mask',
  fins: 'fins',
  wetGloves: 'gloves',
  dryGloves: 'gloves',
  heatedGloves: 'gloves',
  heatedSocks: 'variouspieces',
  scooter: 'scooter',
  camera: 'camera',
  dsmb: 'variouspieces',
  floatBuoy: 'variouspieces',
  knife: 'knife',
  diveKnife: 'knife',
  compass: 'compass',
  boots: 'boots',
  slate: 'variouspieces',
  snorkel: 'variouspieces',
  speargun: 'variouspieces',
  transmitter: 'variouspieces',
  other: 'variouspieces',
});

/** The children of `equipment`, in the schema's order (the sequence is strict). */
export const EQUIPMENT_ORDER = [
  'boots', 'buoyancycontroldevice', 'camera', 'compass', 'compressor', 'divecomputer', 'equipmentconfiguration', 'fins', 'gloves',
  'knife', 'lead', 'light', 'mask', 'rebreather', 'regulator', 'scooter', 'suit', 'tank', 'variouspieces', 'videocamera', 'watch',
];

const para = (/** @type {string} */ text) => `<para>${escapeXml(text)}</para>`;
const dateTime = (/** @type {string} */ day) => `<datetime>${escapeXml(day)}T00:00:00</datetime>`;
const isDay = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const notesOf = (/** @type {string[]} */ paras, /** @type {string[]} */ links = []) =>
  paras.length || links.length ? `<notes>${paras.map(para).join('')}${links.map((l) => `<link ref="${escapeXml(l)}"/>`).join('')}</notes>` : '';

/** « every 12 months or 100 dives » @param {MaintenanceItem} m */
function ruleText(m) {
  const parts = [];
  if (m.intervalMonths != null) parts.push(`${m.intervalMonths} months`);
  if (m.intervalDives != null) parts.push(`${m.intervalDives} dives`);
  return parts.join(' or ');
}

/**
 * The notes of a piece: its note, what it was retired for, the fields of its type, its reminders and their history.
 * @param {Gear} g @param {MaintenanceItem[]} items
 */
function pieceNotes(g, items) {
  /** @type {string[]} */
  const lines = [];
  if (g.note) lines.push(g.note);
  if (g.retired) lines.push(`Retired${g.retiredOn ? ` on ${g.retiredOn}` : ''}${g.retiredReason ? ` (${g.retiredReason})` : ''}`);
  if (g.firmware) lines.push(`Firmware: ${g.firmware}`);
  for (const [k, v] of Object.entries(g.details ?? {})) if (String(v ?? '').trim()) lines.push(`${k}: ${v}`);
  for (const m of items) {
    const label = m.label || m.task;
    const rule = ruleText(m);
    if (rule) lines.push(`Reminder, ${label}: every ${rule}`);
    for (const h of m.history ?? []) {
      const by = h.doneBy ? ` by ${h.doneBy}` : '';
      const cost = h.cost != null ? `, cost ${h.cost}` : '';
      const note = h.notes ? `: ${h.notes}` : '';
      lines.push(`${h.doneOn} ${h.kind === 'service' ? label : h.kind}${by}${cost}${note}`);
    }
  }
  return lines;
}

/**
 * One piece, in `equipmentPieceType`'s order: name, link, manufacturer, model, serialnumber, purchase, nextservicedate, notes.
 * @param {Gear} g
 * @param {{ anonymize: boolean, items: MaintenanceItem[], nextService?: string }} o
 * @param {string} element the UDDF element it is written as
 */
function pieceXml(g, { anonymize, items, nextService }, element) {
  const id = idOf(g.id);
  const own = element === 'camera' ? `<body id="${id}">` : `<${element} id="${id}">`;
  const close = element === 'camera' ? '</body>' : `</${element}>`;
  let xml = `${own}<name>${escapeXml(g.name || g.model || g.type)}</name>`;
  if (g.brand) xml += `<manufacturer id="${id}-manufacturer"><name>${escapeXml(g.brand)}</name></manufacturer>`;
  if (g.model) xml += `<model>${escapeXml(g.model)}</model>`;
  if (!anonymize) {
    if (g.serial) xml += `<serialnumber>${escapeXml(g.serial)}</serialnumber>`;
    if (isDay(g.purchasedOn)) xml += `<purchase>${dateTime(/** @type {string} */ (g.purchasedOn))}</purchase>`;
    if (isDay(nextService)) xml += `<nextservicedate>${dateTime(/** @type {string} */ (nextService))}</nextservicedate>`;
    xml += notesOf(pieceNotes(g, items));
  }
  if (element === 'suit') {
    const t = g.details?.suitType;
    xml += `<suittype>${g.type === 'suit' ? (t === 'dry' ? 'dry-suit' : t === 'wet' || t === 'semi' ? 'wet-suit' : 'other') : 'other'}</suittype>`;
  } else if (element === 'tank') {
    const m = g.details?.material;
    if (m === 'aluminium' || m === 'steel') xml += `<tankmaterial>${m}</tankmaterial>`;
  }
  xml += close;
  return element === 'camera' ? `<camera id="${id}-camera">${xml}</camera>` : xml;
}

/**
 * The text of the children of `equipment` the inventory adds, merged with what the export already holds (its dive computers).
 * @param {string} existing the inner text of the exported `<equipment>`
 * @param {string[]} elements the UDDF element of each added piece, parallel to `xmls`
 * @param {string[]} xmls
 */
function mergeEquipment(existing, elements, xmls) {
  let out = '';
  let placedExisting = false;
  const placeExisting = () => {
    if (!placedExisting) out += existing;
    placedExisting = true;
  };
  for (const name of EQUIPMENT_ORDER) {
    if (name === 'divecomputer') placeExisting();
    elements.forEach((e, i) => {
      if (e === name) out += xmls[i];
    });
  }
  placeExisting();
  return out;
}

/** The file name a document file is given in `mediadata`. @param {import('./profile.js').DocumentFile} f */
export const documentFileName = (f) => {
  const ext = f.mime === 'application/pdf' ? 'pdf' : f.mime === 'image/png' ? 'png' : f.mime === 'image/webp' ? 'webp' : 'jpg';
  return `document-${String(f.hash).slice(0, 16)}-${f.side}${f.page ? f.page : ''}.${ext}`;
};

/**
 * The profile's part of the file. `mediadata` gets one image per document file; the owner gets its personal data,
 * `medical`, `education`, `diveinsurances` and the `notes` with the links.
 * @param {{ info: DiverInfo, documents: Document[] }} profile
 */
function profileParts({ info, documents }) {
  /** @type {string[]} */
  const images = [];
  let n = 0;
  /** @param {Document} d @returns {string[]} the ids of its files */
  const fileIds = (d) =>
    (d.documents ?? []).map((f) => {
      const id = `document-${++n}`;
      images.push(`<image id="${id}" format="${escapeXml(f.mime || 'image/jpeg')}"><title>${escapeXml(d.title || d.level || d.insurer || d.kind)}</title><objectname>${escapeXml(documentFileName(f))}</objectname></image>`);
      return id;
    });

  const name = (info.fullName ?? '').trim();
  const cut = name.indexOf(' ');
  const first = cut < 0 ? name : name.slice(0, cut);
  const last = cut < 0 ? '' : name.slice(cut + 1);
  const blood = info.bloodGroup && info.bloodGroup !== 'unknown' ? info.bloodGroup.replace(/−/g, '-') : '';
  const personal =
    `<personal><firstname>${escapeXml(first)}</firstname><lastname>${escapeXml(last)}</lastname>` +
    (isDay(info.dateOfBirth) ? `<birthdate>${dateTime(info.dateOfBirth)}</birthdate>` : '') +
    (blood ? `<bloodgroup>${escapeXml(blood)}</bloodgroup>` : '') +
    '</personal>';

  /** @type {string[]} */
  const ownerNotes = [];
  /** @type {string[]} */
  const ownerLinks = [];
  /** @param {string} label @param {string[]} ids */
  const linkFiles = (label, ids) => {
    if (!ids.length) return;
    ownerNotes.push(label);
    ownerLinks.push(...ids);
  };
  const byKind = (/** @type {string} */ k) => documents.filter((d) => d.kind === k);

  const exams = byKind('medical').map((d, i) => {
    const ids = fileIds(d);
    const lines = [];
    if (d.doctor) lines.push(`Doctor: ${d.doctor}`);
    if (d.expiresOn) lines.push(`Valid until ${d.expiresOn}`);
    if (d.notes) lines.push(d.notes);
    return `<examination id="examination-${i + 1}">${isDay(d.issuedOn) ? dateTime(d.issuedOn) : ''}${ids[0] ? `<link ref="${ids[0]}"/>` : ''}${notesOf(lines, ids.slice(1))}</examination>`;
  });

  const certs = byKind('certification').map((d) => {
    const ids = fileIds(d);
    linkFiles(`Certification card: ${[d.level, d.agency === 'other' ? d.agencyName : d.agency].filter(Boolean).join(', ')}`, ids);
    const [ifirst, ...ilast] = (d.instructor ?? '').trim().split(' ');
    const i = d.id;
    return (
      `<certification><level>${escapeXml(d.level || (d.agency === 'other' ? d.agencyName : d.agency) || 'Unknown')}</level>` +
      (d.number ? `<certificatenumber>${escapeXml(d.number)}</certificatenumber>` : '') +
      (d.agency ? `<organization>${escapeXml(d.agency === 'other' ? d.agencyName || 'Other' : d.agency)}</organization>` : '') +
      (ifirst ? `<instructor id="instructor-${escapeXml(String(i).replace(/[^A-Za-z0-9_.-]/g, '_'))}"><personal><firstname>${escapeXml(ifirst)}</firstname><lastname>${escapeXml(ilast.join(' '))}</lastname></personal></instructor>` : '') +
      (isDay(d.issuedOn) ? `<issuedate>${dateTime(d.issuedOn)}</issuedate>` : '') +
      (isDay(d.expiresOn) ? `<validdate>${dateTime(d.expiresOn)}</validdate>` : '') +
      '</certification>'
    );
  });

  const insurances = byKind('insurance').map((d) => {
    const ids = fileIds(d);
    const lines = [];
    if (d.policyNumber) lines.push(`Policy number: ${d.policyNumber}`);
    if (d.emergencyPhone) lines.push(`Emergency phone: ${d.emergencyPhone}`);
    if (d.notes) lines.push(d.notes);
    return (
      `<insurance><name>${escapeXml(d.insurer || 'Insurance')}</name>` +
      (d.plan ? `<aliasname>${escapeXml(d.plan)}</aliasname>` : '') +
      (isDay(d.startsOn) ? `<issuedate>${dateTime(d.startsOn)}</issuedate>` : '') +
      (isDay(d.expiresOn) ? `<validdate>${dateTime(d.expiresOn)}</validdate>` : '') +
      `${notesOf(lines, ids)}</insurance>`
    );
  });

  const owner =
    (exams.length ? `<medical>${exams.join('')}</medical>` : '') +
    (certs.length ? `<education>${certs.join('')}</education>` : '') +
    (insurances.length ? `<diveinsurances>${insurances.join('')}</diveinsurances>` : '') +
    notesOf(ownerNotes, ownerLinks);
  return { personal, owner, images };
}

/**
 * The inner start/end of the first element `name` of `xml` (`<name …>…</name>` or `<name/>`), from `from`.
 * @param {string} xml @param {string} name @param {number} [from]
 * @returns {{ start: number, innerStart: number, innerEnd: number, end: number }|null}
 */
function findElement(xml, name, from = 0) {
  const open = new RegExp(`<${name}(\\s[^>]*)?(/?)>`, 'g');
  open.lastIndex = from;
  const m = open.exec(xml);
  if (!m) return null;
  const start = m.index;
  if (m[2] === '/') return { start, innerStart: start + m[0].length, innerEnd: start + m[0].length, end: start + m[0].length };
  const closeTag = `</${name}>`;
  const close = xml.indexOf(closeTag, start + m[0].length);
  if (close < 0) return null;
  return { start, innerStart: start + m[0].length, innerEnd: close, end: close + closeTag.length };
}

/**
 * The exported UDDF, completed.
 * @param {string} xml the core's export
 * @param {{
 *   pieces: Gear[],
 *   maintenance?: MaintenanceItem[],
 *   usedByStart?: Map<string, string[]>|Record<string, string[]>,
 *   nextService?: Record<string, string>,
 *   profile?: { info: DiverInfo, documents: Document[] }|null,
 *   whole?: boolean,
 *   anonymize?: boolean,
 * }} data `usedByStart`: for each dive's start time (`YYYY-MM-DDTHH:MM:SS`) the ids of the pieces it used. `whole`: the
 *   whole logbook, so the whole inventory; otherwise the pieces the exported dives used. `anonymize`: no serial numbers,
 *   purchase dates, notes, services or profile. `profile`: left out (null) when not to be written.
 * @returns {string} the same text when there is nothing to add or the text is not the expected UDDF
 */
export function completeUddf(xml, { pieces, maintenance = [], usedByStart = new Map(), nextService = {}, profile = null, whole = false, anonymize = false }) {
  const owner = findElement(xml, 'owner');
  if (!owner || !/<uddf[\s>]/.test(xml)) return xml;
  const used = usedByStart instanceof Map ? usedByStart : new Map(Object.entries(usedByStart));
  const usedIds = new Set([...used.values()].flat());
  const chosen = pieces.filter((g) => PIECE_ELEMENT[g.type] && (whole || usedIds.has(g.id)));
  const known = new Set(chosen.map((g) => g.id));

  // The dives first (later positions first would shift the owner's: the owner comes before the dives, so work backwards).
  let out = xml;
  if (known.size) {
    const diveStart = /<dive\b[^>]*>/g;
    /** @type {{ at: number, text: string, drop?: number }[]} */
    const edits = [];
    let m;
    while ((m = diveStart.exec(out))) {
      const end = out.indexOf('</dive>', m.index);
      const before = findElement(out, 'informationbeforedive', m.index);
      if (end < 0 || !before || before.start > end) continue;
      const when = /<datetime>([^<]*)<\/datetime>/.exec(out.slice(before.innerStart, before.innerEnd))?.[1]?.trim().slice(0, 19) ?? '';
      const ids = [...new Set(used.get(when) ?? [])].filter((i) => known.has(i));
      if (!ids.length) continue;
      const links = ids.map((i) => `<link ref="${idOf(i)}"/>`).join('');
      const eq = findElement(out, 'equipmentused', before.innerStart);
      if (eq && eq.end <= before.innerEnd) {
        if (eq.innerStart === eq.end) edits.push({ at: eq.start, text: `<equipmentused>${links}</equipmentused>`, drop: eq.end - eq.start });
        else edits.push({ at: eq.innerEnd, text: links });
      } else {
        // After the last of datetime, airtemperature, surfaceintervalbeforedive, altitude: the schema's order.
        const inner = out.slice(before.innerStart, before.innerEnd);
        const after = ['</altitude>', '</surfaceintervalbeforedive>', '</airtemperature>', '</datetime>'].map((t) => (inner.lastIndexOf(t) < 0 ? -1 : inner.lastIndexOf(t) + t.length));
        const pos = Math.max(...after);
        if (pos < 0) continue;
        edits.push({ at: before.innerStart + pos, text: `<equipmentused>${links}</equipmentused>` });
      }
    }
    for (const e of edits.reverse()) out = out.slice(0, e.at) + e.text + out.slice(e.at + (e.drop ?? 0));
  }

  // The owner: re-found, the dives' edits are after it.
  const o = findElement(out, 'owner');
  if (!o) return out;
  let inner = out.slice(o.innerStart, o.innerEnd);

  const eq0 = findElement(inner, 'equipment');
  /** @type {string[]} */
  const elements = [];
  /** @type {string[]} */
  const xmls = [];
  // Subsurface's import reads the first `divecomputer` of the file (its model and serial number) for every dive: a computer of
  // the inventory is written as one only when the export already holds its own, which then stays first; else as a various piece.
  const hasComputer = !!eq0 && /<divecomputer[\s>]/.test(inner.slice(eq0.innerStart, eq0.innerEnd));
  for (const g of chosen) {
    const element = g.type === 'computer' && !hasComputer ? 'variouspieces' : PIECE_ELEMENT[g.type];
    elements.push(element);
    xmls.push(pieceXml(g, { anonymize, items: maintenance.filter((m) => m.gearId === g.id), nextService: nextService[g.id] }, element));
  }

  const parts = profile && !anonymize ? profileParts(profile) : { personal: '', owner: '', images: /** @type {string[]} */ ([]) };

  // personal: replaced by the one with the profile's data (the export's is empty).
  if (parts.personal) {
    const p = findElement(inner, 'personal');
    inner = p ? inner.slice(0, p.start) + parts.personal + inner.slice(p.end) : parts.personal + inner;
  }
  // equipment: merged in the schema's order, then the profile's elements after it (medical, education, diveinsurances, notes).
  const eq = findElement(inner, 'equipment');
  if (xmls.length || parts.owner) {
    const merged = xmls.length ? mergeEquipment(eq ? inner.slice(eq.innerStart, eq.innerEnd) : '', elements, xmls) : eq ? inner.slice(eq.innerStart, eq.innerEnd) : '';
    const block = merged ? `<equipment>${merged}</equipment>` : '';
    inner = eq ? inner.slice(0, eq.start) + block + inner.slice(eq.end) + parts.owner : inner + block + parts.owner;
  }
  out = out.slice(0, o.innerStart) + inner + out.slice(o.innerEnd);

  // mediadata: the document files, after the images the export already holds.
  if (parts.images.length) {
    const md = findElement(out, 'mediadata');
    const images = parts.images.join('');
    if (md && md.innerStart === md.end) out = out.slice(0, md.start) + `<mediadata>${images}</mediadata>` + out.slice(md.end);
    else if (md) out = out.slice(0, md.innerEnd) + images + out.slice(md.innerEnd);
    else {
      const diver = findElement(out, 'diver');
      if (diver) out = out.slice(0, diver.start) + `<mediadata>${images}</mediadata>` + out.slice(diver.start);
    }
  }
  return out;
}
