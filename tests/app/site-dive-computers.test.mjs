// SPDX-License-Identifier: GPL-2.0
// The list of dive computers, read from the pinned libdivecomputer at build time (task 2026-12-17-617, TODO #388):
// 336 models from 39 brands, no model read only by infrared, no « FIT » file import. The compatibility page shows only
// the Bluetooth ones (task 2026-12-28-688): 123 models from 21 brands.
// A new pin of Subsurface that changes these figures makes this test fail: check the page and the home page's
// « Dive computers » slide, then change the figures here with the reason in the commit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { LIBDC_SRC, bluetoothModels, garminModel, supportedModels } from '../../site/dive-computers.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const present = existsSync(join(root, LIBDC_SRC, 'descriptor.c'));
const skip = present ? false : 'libdivecomputer is not checked out (git submodule update --init, then in third_party/subsurface: git submodule update --init libdivecomputer)';

test('336 models from 39 brands, 17 of them with 5 models or more', { skip }, () => {
  const models = supportedModels(root);
  assert.equal(models.length, 336);
  assert.equal(new Set(models.map((m) => `${m.vendor}|${m.product}`)).size, 336, 'no model twice');
  const brands = Map.groupBy(models, (m) => m.vendor);
  assert.equal(brands.size, 39);
  assert.equal([...brands.values()].filter((list) => list.length >= 5).length, 17);
});

test('no model read only by infrared, no « FIT » file import, no line commented out', { skip }, () => {
  const models = supportedModels(root);
  const names = new Set(models.map((m) => `${m.vendor} ${m.product}`));
  for (const irda of ['Uwatec Smart Pro', 'Uwatec Galileo Sol', 'Uwatec Aladin Tec 2G', 'Uwatec Aladin 2G', 'Uwatec Aladin One', 'Uwatec Aladin Sport', 'Subgear XP-10', 'Subgear XP-3G', 'Subgear XP Air'])
    assert.ok(!names.has(irda), irda);
  assert.ok(!models.some((m) => m.vendor === 'FIT' || /file import/i.test(m.product)));
  for (const kept of ['Scubapro Aladin Sport Matrix', 'Subgear XP-Air', 'Uwatec Aladin Pro', 'Mares Quad Air', 'Ratio iX3M GPS Pro']) assert.ok(names.has(kept), kept);
  // Commented out in descriptor.c.
  for (const commented of ['Apeks DSX', 'Aqualung i330R Console']) assert.ok(!names.has(commented), commented);
  // Every model of the table whose transports are only DC_TRANSPORT_IRDA is left out, whatever its name.
  const table = readFileSync(join(root, LIBDC_SRC, 'descriptor.c'), 'utf8');
  for (const [, vendor, product] of table.matchAll(/^\s*\{\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*\w+\s*,\s*[^,]+,\s*DC_TRANSPORT_IRDA\s*,/gm)) {
    const sameElsewhere = [...table.matchAll(new RegExp(`\\{\\s*"${vendor}"\\s*,\\s*"${product.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*,[^\\n]*DC_TRANSPORT_(?!IRDA)`, 'g'))].length;
    if (!sameElsewhere) assert.ok(!names.has(`${vendor} ${product}`), `${vendor} ${product}`);
  }
});

test('Garmin: the Descent models, one per model (no region, no case size)', { skip }, () => {
  const garmin = supportedModels(root).filter((m) => m.vendor === 'Garmin').map((m) => m.product);
  assert.equal(garmin.length, 7);
  assert.ok(garmin.every((p) => /^Descent/.test(p) && !/APAC|\d+mm/.test(p)), garmin.join(', '));
  assert.equal(garminModel('Descent™ Mk2(i) APAC'), 'Descent™ Mk2(i)');
  assert.equal(garminModel('Descent™ Mk3(i) 43mm'), 'Descent™ Mk3(i)');
});

test('the site: Bluetooth models only, 123 from 21 brands, no Garmin (USB storage), no cable-only model', { skip }, () => {
  const models = bluetoothModels(root);
  assert.equal(models.length, 123);
  assert.equal(new Set(models.map((m) => `${m.vendor}|${m.product}`)).size, 123, 'no model twice');
  assert.equal(new Set(models.map((m) => m.vendor)).size, 21);
  const names = new Set(models.map((m) => `${m.vendor} ${m.product}`));
  for (const kept of ['Shearwater Perdix 2', 'Shearwater Teric', 'Suunto EON Steel', 'Mares Quad Air']) assert.ok(names.has(kept), kept);
  for (const cable of ['Uwatec Aladin Pro', 'Suunto Vyper', 'Cochran EMC-20H']) assert.ok(!names.has(cable), cable);
  assert.ok(!models.some((m) => m.vendor === 'Garmin'));
  // Every model kept has a Bluetooth transport in descriptor.c.
  const table = readFileSync(join(root, LIBDC_SRC, 'descriptor.c'), 'utf8');
  for (const m of models) {
    const lines = table.split('\n').filter((l) => new RegExp(`"\\s*${m.vendor}\\s*",\\s*"\\s*${m.product.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*"`).test(l));
    assert.ok(lines.some((l) => /DC_TRANSPORT_(BLUETOOTH|BLE)/.test(l)), `${m.vendor} ${m.product}`);
  }
});

test('the catalogue of pictures has no infrared Uwatec model any more', () => {
  const catalog = JSON.parse(readFileSync(join(root, 'data', 'dive-computer-images', 'catalog.json'), 'utf8'));
  for (const product of ['Aladin Sport', 'Galileo Sol', 'Aladin One', 'Aladin 2G', 'Aladin Tec 2G'])
    assert.ok(!catalog.some((e) => e.vendor === 'Uwatec' && e.product === product), product);
});
