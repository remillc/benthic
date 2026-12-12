// UDDF export completed with the equipment and the diver's profile (to-do #175): app/src/lib/uddf-extras.js.
// The structure is checked against uddf.xsd 3.2.3 (the orders of `personType`, `equipmentType`, `equipmentPieceType`,
// `certificationType`, `insuranceType`, `examinationType`, `informationbeforediveType`, the required elements, the unique
// ids, the links that name an id); and, with the real core (benthic-host), that Subsurface's own UDDF import reads the
// completed file as it reads the plain one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { completeUddf, PIECE_ELEMENT, EQUIPMENT_ORDER, documentFileName } from '../../app/src/lib/uddf-extras.js';
import { findHost, startCore, SAMPLE, XSLT_DIR } from './core-host.mjs';

// --- A small XML reader: elements, attributes, text -------------------------------------------------------------------

const unescape = (/** @type {string} */ t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** @typedef {{ name: string, attrs: Record<string, string>, children: Node[], text: string }} Node */
/** @param {string} xml @returns {Node} */
function parse(xml) {
  const root = { name: '#root', attrs: {}, children: [], text: '' };
  /** @type {Node[]} */
  const stack = [root];
  const re = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    const top = stack[stack.length - 1];
    if (m[1]) {
      assert.equal(top.name, m[1], `closing </${m[1]}> but <${top.name}> is open`);
      stack.pop();
    } else if (m[2]) {
      /** @type {Record<string, string>} */
      const attrs = {};
      for (const a of m[3].matchAll(/([\w:.-]+)="([^"]*)"/g)) attrs[a[1]] = unescape(a[2]);
      const node = { name: m[2], attrs, children: [], text: '' };
      top.children.push(node);
      if (!m[4]) stack.push(node);
    } else if (m[5] && top) top.text += unescape(m[5]);
  }
  assert.equal(stack.length, 1, 'every element is closed');
  return root.children[0];
}
const kids = (/** @type {Node} */ n, /** @type {string} */ name) => n.children.filter((c) => c.name === name);
const kid = (/** @type {Node} */ n, /** @type {string} */ name) => n.children.find((c) => c.name === name);
const names = (/** @type {Node} */ n) => n.children.map((c) => c.name);

/** The children of an element are in the schema's order (an element of `seq` may repeat; none may come back after a later one). */
function assertSequence(/** @type {Node} */ n, /** @type {string[]} */ seq, label = n.name) {
  let at = -1;
  for (const c of n.children) {
    const i = seq.indexOf(c.name);
    assert.ok(i >= 0, `${label}: <${c.name}> is not allowed here`);
    assert.ok(i >= at, `${label}: <${c.name}> is out of order (${names(n).join(', ')})`);
    at = i;
  }
}
const all = (/** @type {Node} */ n, /** @type {Node[]} */ out = []) => {
  out.push(n);
  n.children.forEach((c) => all(c, out));
  return out;
};

const PERSON = ['personal', 'address', 'contact', 'equipment', 'medical', 'education', 'divepermissions', 'diveinsurances', 'notes'];
const PIECE = ['name', 'aliasname', 'link', 'manufacturer', 'model', 'serialnumber', 'purchase', 'serviceinterval', 'nextservicedate', 'notes'];
const BEFORE = ['link', 'divenumber', 'divenumberofday', 'internaldivenumber', 'datetime', 'airtemperature', 'surfaceintervalbeforedive', 'altitude', 'equipmentused', 'apparatus', 'platform', 'purpose', 'tripmembership'];

/** What the schema requires and allows of the file as a whole, for the parts this export touches. */
function assertValid(/** @type {string} */ xml, /** @type {boolean} */ onlyOurs = false) {
  const root = parse(xml);
  assert.equal(root.name, 'uddf');
  // The core's own file is not ID-clean (its gas mixes and sites repeat): with `onlyOurs`, only what Benthic adds is held to it.
  const ours = (/** @type {string} */ id) => !onlyOurs || /^(gear-|document-|examination-|instructor-)/.test(id);
  const ids = all(root).map((n) => n.attrs.id).filter(Boolean);
  const mine = ids.filter(ours);
  assert.equal(new Set(mine).size, mine.length, 'ids are unique');
  for (const id of mine) assert.match(id, /^[A-Za-z_][\w.-]*$/, `${id} is an xs:ID`);
  for (const n of all(root).filter((x) => x.name === 'link' && ours(x.attrs.ref))) assert.ok(ids.includes(n.attrs.ref), `link ${n.attrs.ref} names an id of the file`);
  const owner = kid(/** @type {Node} */ (kid(root, 'diver')), 'owner');
  assert.ok(owner, 'owner');
  assertSequence(owner, PERSON, 'owner');
  const personal = /** @type {Node} */ (kid(owner, 'personal'));
  assert.ok(kid(personal, 'firstname') && kid(personal, 'lastname'), 'personal needs firstname and lastname');
  const equipment = kid(owner, 'equipment');
  if (equipment) {
    assertSequence(equipment, EQUIPMENT_ORDER, 'equipment');
    for (const p of equipment.children) {
      assert.ok(p.attrs.id, `${p.name} has an id`);
      if (p.name === 'camera') {
        for (const b of p.children) assertSequence(b, ['name', 'aliasname', 'link', 'manufacturer', 'model', 'serialnumber', 'purchase', 'serviceinterval', 'nextservicedate', 'notes'], 'camera body');
        continue;
      }
      assertSequence(p, p.name === 'suit' ? [...PIECE, 'suittype'] : p.name === 'tank' ? [...PIECE, 'tankmaterial', 'tankvolume'] : PIECE, p.name);
      assert.ok(kid(p, 'name'), `${p.name} needs a name`);
      const maker = kid(p, 'manufacturer');
      if (maker) assert.ok(maker.attrs.id && kid(maker, 'name'), 'manufacturer: id and name');
      const buy = kid(p, 'purchase');
      if (buy) assert.match(kid(buy, 'datetime')?.text ?? '', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
      const t = kid(p, 'suittype');
      if (t) assert.ok(['dive-skin', 'wet-suit', 'dry-suit', 'hot-water-suit', 'other'].includes(t.text));
    }
  }
  const medical = kid(owner, 'medical');
  if (medical) {
    assert.ok(medical.children.length >= 1);
    for (const e of medical.children) {
      assert.equal(e.name, 'examination');
      assert.ok(e.attrs.id);
      assertSequence(e, ['datetime', 'doctor', 'link', 'examinationresult', 'totallungcapacity', 'vitalcapacity', 'notes'], 'examination');
    }
  }
  const education = kid(owner, 'education');
  if (education) {
    for (const c of education.children) {
      assert.equal(c.name, 'certification');
      assertSequence(c, ['level', 'specialty', 'certificatenumber', 'organization', 'instructor', 'issuedate', 'validdate'], 'certification');
      assert.ok(kid(c, 'level') || kid(c, 'specialty'), 'certification needs a level or a specialty');
      const ins = kid(c, 'instructor');
      if (ins) assert.ok(ins.attrs.id && kid(kid(ins, 'personal') ?? { children: [] }, 'firstname') && kid(/** @type {Node} */ (kid(ins, 'personal')), 'lastname'));
    }
  }
  const insurances = kid(owner, 'diveinsurances');
  if (insurances) {
    for (const i of insurances.children) {
      assert.equal(i.name, 'insurance');
      assertSequence(i, ['name', 'aliasname', 'issuedate', 'validdate', 'notes'], 'insurance');
      assert.ok(kid(i, 'name'));
    }
  }
  for (const n of all(root).filter((x) => x.name === 'issuedate' || x.name === 'validdate' || x.name === 'birthdate' || x.name === 'nextservicedate')) {
    assert.equal(n.children.length, 1);
    assert.equal(n.children[0].name, 'datetime');
  }
  for (const n of all(root).filter((x) => x.name === 'notes')) for (const c of n.children) assert.ok(c.name === 'para' || c.name === 'link', `notes holds para and link, not ${c.name}`);
  for (const d of all(root).filter((x) => x.name === 'informationbeforedive')) {
    assertSequence(d, BEFORE, 'informationbeforedive');
    const eq = kid(d, 'equipmentused');
    if (eq) assertSequence(eq, ['leadquantity', 'link'], 'equipmentused');
  }
  const media = kid(root, 'mediadata');
  if (media) {
    assertSequence(media, ['audio', 'image', 'video'], 'mediadata');
    for (const i of media.children) assert.ok(i.attrs.id && kid(i, 'objectname'), 'a medium has an id and an objectname');
  }
  return root;
}

// --- The data -------------------------------------------------------------------------------------------------------------

/** @param {Record<string, any>} o @returns {any} */
const gear = (o) => ({ format: 1, createdAt: '', updatedAt: '', retired: false, ...o });
const PIECES = Object.keys(PIECE_ELEMENT).map((type, i) => gear({ id: `p${i}`, type, name: `Piece & ${type}`, brand: i % 2 ? 'Apeks' : '', model: 'XTX "50"', serial: `SN-${i}`, purchasedOn: '2024-03-05', details: type === 'suit' ? { suitType: 'dry' } : type === 'cylinder' ? { material: 'steel', valve: 'din' } : undefined, note: i === 3 ? 'Spare <one>' : undefined }));
const idOf = (type) => PIECES.find((p) => p.type === type).id;
const MAINT = [{ id: 'm1', gearId: idOf('regulator'), task: 'service', label: '', intervalMonths: 12, intervalDives: 100, history: [{ id: 'h1', kind: 'service', doneOn: '2025-02-01', doneBy: 'Dive shop', cost: 120, notes: 'New seals' }] }];
const PROFILE = {
  info: { fullName: 'Marie Anne Tremblay', dateOfBirth: '1980-05-17', bloodGroup: 'O−', emergency: { name: 'Jean', relation: 'Spouse', phone: { country: 'CA', number: '5145551234' } } },
  documents: [
    { id: 'c1', kind: 'certification', agency: 'PADI', agencyName: '', level: 'Advanced Open Water', number: '12345', issuedOn: '2015-07-01', instructor: 'Paul Roy', expiresOn: '', documents: [{ hash: 'abcdef0123456789abcdef', mime: 'image/jpeg', size: 10, side: 'front' }, { hash: '1111111111111111aaaa', mime: 'image/jpeg', size: 10, side: 'back' }] },
    { id: 'c2', kind: 'certification', agency: 'other', agencyName: 'Local club', level: '', number: '', issuedOn: '', instructor: '', expiresOn: '', documents: [] },
    { id: 'i1', kind: 'insurance', insurer: 'DAN', plan: 'Master', policyNumber: 'P-9', emergencyPhone: '+1 919 684 9111', startsOn: '2026-01-01', expiresOn: '2026-12-31', notes: '', documents: [{ hash: '2222222222222222bbbb', mime: 'application/pdf', size: 10, side: 'page', page: 1 }] },
    { id: 'm2', kind: 'medical', issuedOn: '2026-02-02', expiresOn: '2027-02-02', doctor: 'Dr Lavoie', notes: 'Fit to dive', documents: [{ hash: '3333333333333333cccc', mime: 'image/png', size: 10, side: 'page', page: 1 }] },
    { id: 'o1', kind: 'other', title: 'Passport', documents: [] },
  ],
};

/** What the core writes for two dives (pretty-printed, like libxslt's output), one with a lead and one without equipmentused. */
const SUBSURFACE = `<?xml version="1.0" encoding="utf-8"?>
<uddf xmlns="http://www.streit.cc/uddf/3.2/" version="3.2.0">
  <generator>
    <name>Subsurface Divelog</name>
  </generator>
  <mediadata/>
  <diver>
    <owner id="owner">
      <personal>
        <firstname/>
        <lastname/>
      </personal>
      <equipment>
        <divecomputer id="d1">
          <name>Perdix</name>
          <model>Perdix</model>
        </divecomputer>
      </equipment>
    </owner>
    <buddy id="b1">
      <personal>
        <firstname>Alex</firstname>
      </personal>
    </buddy>
  </diver>
  <profiledata>
    <repetitiongroup id="rg1">
      <dive id="dv1">
        <informationbeforedive>
          <link ref="b1"/>
          <divenumber>1</divenumber>
          <datetime>2025-03-30T09:40:00</datetime>
          <equipmentused>
            <leadquantity>4</leadquantity>
          </equipmentused>
          <tripmembership ref="tr1"/>
        </informationbeforedive>
        <informationafterdive>
          <greatestdepth>10</greatestdepth>
        </informationafterdive>
      </dive>
      <dive id="dv2">
        <informationbeforedive>
          <divenumber>2</divenumber>
          <datetime>2025-03-31T10:00:00</datetime>
          <airtemperature>285.15</airtemperature>
          <altitude>0</altitude>
          <apparatus>open-scuba</apparatus>
        </informationbeforedive>
        <informationafterdive>
          <greatestdepth>12</greatestdepth>
        </informationafterdive>
      </dive>
      <dive id="dv3">
        <informationbeforedive>
          <divenumber>3</divenumber>
          <datetime>2025-04-01T10:00:00</datetime>
        </informationbeforedive>
        <informationafterdive>
          <greatestdepth>12</greatestdepth>
        </informationafterdive>
      </dive>
    </repetitiongroup>
  </profiledata>
</uddf>
`;
const used = new Map([
  ['2025-03-30T09:40:00', [idOf('regulator'), idOf('suit')]],
  ['2025-03-31T10:00:00', [idOf('cylinder'), 'gone']],
]);
const NEXT = { [idOf('regulator')]: '2026-02-01' };
const data = { pieces: PIECES, maintenance: MAINT, usedByStart: used, nextService: NEXT, profile: PROFILE, whole: true };
const FIXTURE = SUBSURFACE;

test('the output is the same UDDF file, valid, with every piece of the inventory in the schema order', () => {
  const out = completeUddf(FIXTURE, data);
  const root = assertValid(out);
  const eq = kid(kid(/** @type {Node} */ (kid(root, 'diver')), 'owner'), 'equipment');
  assert.equal(eq.children.length, PIECES.length + 1, 'every piece, and the computer of the export');
  assert.equal(kids(eq, 'divecomputer')[0].attrs.id, 'd1', 'the export\'s computer is kept');
  assert.ok(names(eq).indexOf('divecomputer') < names(eq).lastIndexOf('divecomputer'), 'the pieces of type computer come with the export\'s computer');
  for (const type of Object.keys(PIECE_ELEMENT)) assert.ok(names(eq).includes(PIECE_ELEMENT[type]), `${type} is written as ${PIECE_ELEMENT[type]}`);
  assert.equal(kids(eq, 'divecomputer').length, 2, 'the inventory\'s computer comes after the export\'s');
});

test('a piece carries its manufacturer, model, serial number, purchase date, next service date and notes', () => {
  const root = parse(completeUddf(FIXTURE, data));
  const eq = kid(kid(/** @type {Node} */ (kid(root, 'diver')), 'owner'), 'equipment');
  const reg = kids(eq, 'regulator')[0];
  assert.equal(reg.attrs.id, `gear-${idOf('regulator')}`);
  assert.equal(kid(reg, 'name').text, 'Piece & regulator');
  assert.equal(kid(reg, 'model').text, 'XTX "50"');
  assert.equal(kid(reg, 'serialnumber').text, `SN-${PIECES.findIndex((p) => p.type === 'regulator')}`);
  assert.equal(kid(kid(reg, 'purchase'), 'datetime').text, '2024-03-05T00:00:00');
  assert.equal(kid(kid(reg, 'nextservicedate'), 'datetime').text, '2026-02-01T00:00:00');
  const notes = kids(kid(reg, 'notes'), 'para').map((p) => p.text);
  assert.ok(notes.includes('Reminder, service: every 12 months or 100 dives'));
  assert.ok(notes.some((l) => l.startsWith('2025-02-01 service by Dive shop, cost 120: New seals')));
  const suit = kids(eq, 'suit').find((s) => kid(s, 'name').text.includes('Piece & suit'));
  assert.equal(kid(suit, 'suittype').text, 'dry-suit');
  assert.equal(kid(kids(eq, 'suit').find((s) => kid(s, 'name').text.includes('undersuit')), 'suittype').text, 'other');
  assert.equal(kid(kids(eq, 'tank')[0], 'tankmaterial').text, 'steel');
  const cam = kids(eq, 'camera')[0];
  assert.equal(kid(cam, 'body').attrs.id, `gear-${idOf('camera')}`, 'a camera is a camera with its body');
  assert.ok(out(data).includes('Piece &amp; regulator') && out(data).includes('Spare &lt;one&gt;'), 'text is escaped');
});
const out = (d) => completeUddf(FIXTURE, d);

test('each dive lists the pieces it used, after its lead, and a dive without equipmentused gets one in the right place', () => {
  const root = parse(out(data));
  const dives = all(root).filter((n) => n.name === 'dive');
  const before = dives.map((d) => kid(d, 'informationbeforedive'));
  const e1 = kid(before[0], 'equipmentused');
  assert.deepEqual(names(e1), ['leadquantity', 'link', 'link']);
  assert.deepEqual(kids(e1, 'link').map((l) => l.attrs.ref), [`gear-${idOf('regulator')}`, `gear-${idOf('suit')}`]);
  const e2 = kid(before[1], 'equipmentused');
  assert.deepEqual(kids(e2, 'link').map((l) => l.attrs.ref), [`gear-${idOf('cylinder')}`], 'a piece that is not in the file is not linked');
  assert.deepEqual(names(before[1]).slice(0, 5), ['divenumber', 'datetime', 'airtemperature', 'altitude', 'equipmentused']);
  assert.equal(kid(before[2], 'equipmentused'), undefined, 'a dive that used nothing is left as it is');
});

test('the profile: name, birth date, blood group, certifications, insurances, medical certificates and the links to their files', () => {
  const root = assertValid(out(data));
  const owner = kid(/** @type {Node} */ (kid(root, 'diver')), 'owner');
  assert.deepEqual(names(owner), ['personal', 'equipment', 'medical', 'education', 'diveinsurances', 'notes']);
  const p = kid(owner, 'personal');
  assert.equal(kid(p, 'firstname').text, 'Marie');
  assert.equal(kid(p, 'lastname').text, 'Anne Tremblay');
  assert.equal(kid(kid(p, 'birthdate'), 'datetime').text, '1980-05-17T00:00:00');
  assert.equal(kid(p, 'bloodgroup').text, 'O-', 'the minus sign is the plain one');
  const certs = kids(kid(owner, 'education'), 'certification');
  assert.equal(certs.length, 2);
  assert.equal(kid(certs[0], 'level').text, 'Advanced Open Water');
  assert.equal(kid(certs[0], 'certificatenumber').text, '12345');
  assert.equal(kid(certs[0], 'organization').text, 'PADI');
  assert.equal(kid(kid(certs[0], 'instructor'), 'personal').children.map((c) => c.text).join('|'), 'Paul|Roy');
  assert.equal(kid(kid(certs[0], 'issuedate'), 'datetime').text, '2015-07-01T00:00:00');
  assert.equal(kid(certs[1], 'level').text, 'Local club', 'a card without a level takes its agency');
  assert.equal(kid(certs[1], 'organization').text, 'Local club');
  const ins = kid(kid(owner, 'diveinsurances'), 'insurance');
  assert.equal(kid(ins, 'name').text, 'DAN');
  assert.equal(kid(ins, 'aliasname').text, 'Master');
  assert.equal(kid(kid(ins, 'validdate'), 'datetime').text, '2026-12-31T00:00:00');
  assert.ok(kids(kid(ins, 'notes'), 'para').some((n) => n.text === 'Policy number: P-9'));
  const exam = kid(kid(owner, 'medical'), 'examination');
  assert.equal(kid(exam, 'datetime').text, '2026-02-02T00:00:00');
  // The files: one image per file, in mediadata, named after the hash; the card's own links are in the owner's notes.
  const images = kids(kid(root, 'mediadata'), 'image');
  assert.equal(images.length, 4);
  assert.ok(images.some((i) => kid(i, 'objectname').text === documentFileName(PROFILE.documents[0].documents[0])));
  assert.equal(kid(images.find((i) => i.attrs.format === 'application/pdf'), 'objectname').text.endsWith('.pdf'), true);
  assert.equal(kids(kid(owner, 'notes'), 'link').length, 2, 'the two sides of the card');
  assert.equal(kid(exam, 'link').attrs.ref, images.find((i) => kid(i, 'objectname').text.endsWith('.png')).attrs.id);
  assert.ok(!out(data).includes('Passport') && !out(data).includes('Jean') && !out(data).includes('5145551234'), 'other documents and the emergency contact have no place in UDDF');
});

test('an export of a selection holds the pieces its dives used, and no profile', () => {
  const root = assertValid(completeUddf(FIXTURE, { ...data, whole: false, profile: null }));
  const owner = kid(/** @type {Node} */ (kid(root, 'diver')), 'owner');
  assert.deepEqual(names(owner), ['personal', 'equipment']);
  const eq = kid(owner, 'equipment');
  assert.deepEqual(names(eq).sort(), ['divecomputer', 'regulator', 'suit', 'tank']);
  assert.equal(kid(kid(owner, 'personal'), 'firstname').text, '');
});

test('anonymized: no serial numbers, purchase dates, notes or services, and no profile', () => {
  const text = completeUddf(FIXTURE, { ...data, anonymize: true });
  const root = assertValid(text);
  const owner = kid(/** @type {Node} */ (kid(root, 'diver')), 'owner');
  assert.deepEqual(names(owner), ['personal', 'equipment']);
  for (const p of kid(owner, 'equipment').children.filter((c) => c.attrs.id?.startsWith('gear-'))) {
    for (const forbidden of ['serialnumber', 'purchase', 'nextservicedate', 'notes']) assert.equal(kid(p, forbidden), undefined, `${p.name} has no ${forbidden}`);
  }
  assert.ok(!text.includes('Dive shop') && !text.includes('Tremblay') && !text.includes('SN-'));
  assert.ok(text.includes(`gear-${idOf('regulator')}`), 'the pieces and the links stay');
});

test('a file written without whitespace and a file without anything to add are handled', () => {
  const compact = FIXTURE.replace(/>\s+</g, '><');
  assertValid(completeUddf(compact, data));
  assert.equal(completeUddf(FIXTURE, { pieces: [], whole: true }), FIXTURE, 'nothing to add: the file is returned as it is');
  assert.equal(completeUddf('<not-uddf/>', data), '<not-uddf/>');
});

test('the export\'s own computer stays the first one (Subsurface\'s import reads the first); with none, the inventory\'s computers are various pieces', () => {
  const bare = completeUddf(FIXTURE.replace(/<divecomputer id="d1">[\s\S]*?<\/divecomputer>/, ''), { ...data, profile: null });
  assertValid(bare);
  assert.ok(!bare.includes('<divecomputer'), 'no divecomputer is written when the export has none');
  const text = completeUddf(FIXTURE, { ...data, whole: true, profile: null });
  const eq = kid(kid(/** @type {Node} */ (kid(parse(text), 'diver')), 'owner'), 'equipment');
  const comps = kids(eq, 'divecomputer');
  assert.equal(comps[0].attrs.id, 'd1');
  assert.ok(comps.length >= 2);
});

// --- The real core -----------------------------------------------------------------------------------------------------

const host = findHost();
const skip = !host || !XSLT_DIR || !existsSync(SAMPLE) ? 'no core helper (set BENTHIC_HOST) or no Subsurface XSLT' : false;

test('Subsurface\'s own UDDF import reads the completed file like the plain one', { skip, timeout: 120000 }, async () => {
  const work = path.join(tmpdir(), `bc-uddf-${process.pid}-${Date.now()}`);
  const a = await startCore(/** @type {string} */ (host), path.join(work, 'a'));
  try {
    await a.call('importFile', { source: SAMPLE, repo: `${a.home}/carnet[main]` });
    const dives = JSON.parse(await a.call('listLoadedDives'));
    assert.ok(dives.length > 10);
    const plainPath = path.join(work, 'plain.uddf');
    await a.call('exportDives', { ids: dives.map((d) => d.id), format: 'uddf', anonymize: false, path: plainPath });
    const plain = readFileSync(plainPath, 'utf8');
    // The inventory's pieces are used by the dives of the log: every dive uses the regulator and the suit.
    const real = new Map(dives.map((d) => [String(d.date).slice(0, 19), [idOf('regulator'), idOf('suit'), idOf('computer')]]));
    const completed = completeUddf(plain, { ...data, usedByStart: real });
    assert.notEqual(completed, plain);
    const root = assertValid(completed, true);
    assert.equal(all(root).filter((n) => n.name === 'dive').length, dives.length);
    assert.equal(all(root).filter((n) => n.name === 'equipmentused' && kids(n, 'link').length === 3).length, dives.length, 'every dive of the real export got its links');
    // Both files go through Subsurface's import; what the log holds afterwards is the same.
    const completedPath = path.join(work, 'completed.uddf');
    writeFileSync(completedPath, completed);
    /** @param {string} file @param {string} name */
    const imported = async (file, name) => {
      const c = await startCore(/** @type {string} */ (host), path.join(work, name));
      try {
        const n = await c.call('importFile', { source: file, repo: `${c.home}/carnet[main]` });
        const out = path.join(work, `${name}.ssrf`);
        await c.call('saveLogbookFile', { path: out });
        return { n, ssrf: readFileSync(out, 'utf8').replace(/<divelog[^>]*>/, '<divelog>') };
      } finally {
        c.close();
      }
    };
    const [x, y] = [await imported(plainPath, 'b'), await imported(completedPath, 'c')];
    assert.equal(y.n, x.n, 'the same number of dives');
    assert.equal(y.n, dives.length);
    assert.equal(y.ssrf, x.ssrf, 'the dives import identically');
  } finally {
    a.close();
  }
});
