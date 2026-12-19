// SPDX-License-Identifier: GPL-2.0
// The texts the app builds from a value (`t(\`gear.inventory.type.${type}\`)`) exist for every value the code knows, in each
// language; a value from outside (synced data written by a newer version, a stored setting, the server, the core) never asks
// for a missing text (feedback #19: `tools.waterTypes.` with an empty water type). text-keys.test.mjs checks the whole keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { t, tValue } from '../../app/src/lib/i18n.js';
import { GEAR_TYPES, GROUPS, RETIRE_REASONS, groupOfType } from '../../app/src/lib/inventory.js';
import { SPECS, detailFields, detailRows } from '../../app/src/lib/gear-fields.js';
import { TASKS, SUGGESTIONS } from '../../app/src/lib/maintenance.js';
import { taskLabel } from '../../app/src/lib/maintenance-text.js';
import { TRIP_KINDS } from '../../app/src/lib/trips.js';
import { ROLES } from '../../app/src/lib/validation.js';
import { DEVICE_KINDS, ownDeviceClass } from '../../app/src/lib/account-sync-screens.js';
import { USES_NAMED, useKey } from '../../app/src/lib/cylinder-use.js';
import { DIVE_MODES } from '../../app/src/lib/desktop-detail.js';
import { GRANT_REASONS } from '../../app/src/lib/account-sheet.js';
import { FEEDBACK_TYPES } from '../../app/src/lib/feedback.js';
import { WATER_TYPES } from '../../app/src/lib/tools.js';
import { failureCause } from '../../app/src/lib/sync-failure.js';
import { transferFailure } from '../../app/src/lib/document-transfer.js';
import { CRITERIA } from '../../app/src/lib/statistics.svelte.js';

const LANGUAGES = ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh'];
const catalogs = Object.fromEntries(LANGUAGES.map((l) => [l, JSON.parse(readFileSync(new URL(`../../app/src/i18n/${l}.json`, import.meta.url), 'utf8'))]));
/** A text: a string, or the forms of a plural. @param {unknown} v */
const isText = (v) => typeof v === 'string' || (!!v && typeof v === 'object' && typeof (/** @type {any} */ (v)).other === 'string');
const lookup = (/** @type {any} */ texts, /** @type {string} */ key) => key.split('.').reduce((o, part) => (o && Object.hasOwn(o, part) ? o[part] : undefined), texts);

/** Asserts that each key is a text in every language. @param {string} family @param {string[]} keys */
function exist(family, keys) {
  for (const lang of LANGUAGES) assert.deepEqual(keys.filter((key) => !isText(lookup(catalogs[lang], key))), [], `${family} (${lang})`);
}
/** @param {string} prefix @param {readonly string[]} values @param {string} [suffix] */
const family = (prefix, values, suffix = '') => exist(prefix, values.map((v) => `${prefix}.${v}${suffix}`));

test('gear: types, groups, retire reasons, fields and their choices', () => {
  family('gear.inventory.type', GEAR_TYPES);
  family('gear.inventory.typePlural', GEAR_TYPES);
  family('gear.pieceNew.tile', GEAR_TYPES);
  family('gear.inventory.group', [...new Set([...GROUPS, ...GEAR_TYPES.map(groupOfType)])]);
  family('gear.retire.reason', RETIRE_REASONS);
  family('gear.retire.reasonLine', RETIRE_REASONS);
  const keys = [];
  for (const type of GEAR_TYPES) {
    const { before, after, late } = detailFields(/** @type {any} */ (type));
    for (const f of [...before, ...after, ...late]) {
      keys.push(`gear.field.${f.key}`);
      if (f.hint || f.kind === 'stamp') keys.push(`gear.fieldHint.${f.hintKey ?? f.key}`);
      for (const o of f.options ?? []) keys.push(`gear.fieldOption.${f.key}.${o}`);
    }
    const spec = /** @type {any} */ (SPECS)[type] ?? {};
    if (spec.serialHint) keys.push(`gear.pieceNew.serialHint_${spec.serialHint}`);
    if (spec.noteHint) keys.push(`gear.pieceEdit.noteHint_${spec.noteHint}`);
  }
  exist('gear fields', keys);
});

test('maintenance: tasks, kinds of a note, suggestions', () => {
  // `battery` and `travelCheck` are no longer offered, but files may still hold them.
  family('maintenance.task', [...TASKS.filter((task) => task !== 'custom'), 'battery', 'travelCheck']);
  family('maintenance.kind', ['service', 'inspection', 'adjustment', 'other']);
  family('maintenance.kindHelp', ['service', 'inspection', 'adjustment', 'other']);
  family('maintenance.reminderCard.suggest', Object.keys(SUGGESTIONS).filter((type) => SUGGESTIONS[type].length && type !== 'cylinder' && type !== 'rebreather'));
});

test('dives: modes, cylinder uses, water types, signatures, trips', () => {
  for (const prefix of ['detail.modes', 'detail.computerModes', 'multiDive.modes', 'multiDive.modesShort', 'desktopDetail.diveType.long', 'desktopDetail.diveType.short']) family(prefix, DIVE_MODES);
  exist('edit.uses', [...USES_NAMED, '', 'bailout', 'unknown'].flatMap((use) => DIVE_MODES.map((mode) => useKey(use, mode))));
  family('tools.waterTypes', WATER_TYPES.map((w) => w.id));
  family('detail.waterTypes', WATER_TYPES.map((w) => w.id));
  family('validation.roles', ROLES);
  family('validation.method', ['signature', 'qr']);
  family('trips.kinds', TRIP_KINDS);
});

test('account and sync: devices, grants, sign-in, failures, stages', () => {
  family('accountSync.device', DEVICE_KINDS);
  family('accountSync.encrypted.your', DEVICE_KINDS);
  family('accountSync.encrypted.the', DEVICE_KINDS);
  const own = [false, true].flatMap((phone) => [false, true].flatMap((ios) => [false, true].map((desktop) => ownDeviceClass({ phone, ios, desktop }))));
  family('accountSync.encrypted.this', own);
  family('accountSync.encrypted.thisStart', own);
  family('account.manage.grant', GRANT_REASONS);
  family('account.manage.signedIn', ['google', 'apple', 'email']);
  const causes = new Set();
  for (const gitMode of [false, true]) for (const refused of [false, true]) for (const benthic of [false, true]) causes.add(failureCause({ online: true, gitMode, refused, benthic }));
  causes.delete(null);
  for (const part of ['row', 'title', 'intro', 'action']) family('sync.failure', /** @type {string[]} */ ([...causes]), `.${part}`);
  for (const flavour of ['', 'Git', 'Server']) exist('sync flavours', [`sync.syncing${flavour}`, `sync.cloud${flavour}`, `sync.stages.connect${flavour}`, `sync.failure.server.row${flavour}`, `sync.failure.server.rowManual${flavour}`, `sync.failure.server.title${flavour}`, `sync.failure.server.intro${flavour}`]);
  family('sync.stages', ['connect', 'receive', 'merge', 'send', 'read']);
  family('document.transfer', [...new Set([transferFailure(new Error('x')), 'UNREACHABLE', 'REFUSED', 'SERVER', 'FAILED'])]);
});

test('planner errors: every code the core can give', () => {
  // core/libbenthic/plan.cpp, error_name(): the codes, and UNKNOWN for a code a newer core would add.
  const source = readFileSync(new URL('../../core/libbenthic/plan.cpp', import.meta.url), 'utf8');
  const body = /const char \*error_name\([^)]*\)\s*\{([\s\S]*?)\n\}/.exec(source)?.[1] ?? '';
  const codes = [...body.matchAll(/return "([A-Z_]+)"/g)].map((m) => m[1]);
  assert.ok(codes.length >= 4, `only ${codes.length} codes read`);
  family('plan.errors', codes);
});

test('settings, statistics and feedback choices', () => {
  family('settings.paperSize', ['letter', 'a4', 'auto']);
  family('settings.coordinates', ['decimal', 'minutes', 'seconds']);
  family('settings.display', ['light', 'dark']);
  family('settings.unitSystem', ['metric', 'imperial', 'personalize']);
  family('desktopSettings.contrast', ['system', 'off', 'on']);
  family('slate.files', ['pdf', 'png', 'text']);
  family('stats.criteria', CRITERIA);
  family('feedback.types', FEEDBACK_TYPES);
});

test('a value from outside never asks for a missing text', () => {
  const warned = [];
  const warn = console.warn;
  console.warn = (/** @type {unknown[]} */ ...args) => warned.push(args.join(' '));
  try {
    for (const value of ['', undefined, null, 'kayak', 'constructor', 'toString', '__proto__', 'a.b', 42]) {
      assert.equal(tValue('gear.inventory.type', value, 'other'), t('gear.inventory.type.other'), String(value));
      assert.equal(tValue('trips.kinds', value), '', String(value));
    }
    assert.equal(tValue('gear.inventory.type', 'mask'), t('gear.inventory.type.mask'));
    // A key whose value is a group of texts is not a text.
    assert.equal(tValue('gear', 'inventory'), '');
    assert.equal(useKey('', 'OC'), 'edit.uses.OC-gas');
    assert.equal(useKey('rebreather gas', 'OC'), 'edit.uses.OC-gas');
    assert.equal(taskLabel({ task: 'polish', label: 'Polir' }), 'Polir');
    assert.equal(taskLabel({ task: 'polish' }), '');
    const rows = detailRows('suit', { suitType: 'paper' }, { label: (k) => k, option: (k, id) => t(`gear.fieldOption.${k}.${id}`), yes: 'yes', date: (d) => d });
    assert.deepEqual(rows, []);
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(warned.filter((w) => w.startsWith('Missing text')), []);
});
