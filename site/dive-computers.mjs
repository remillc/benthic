// SPDX-License-Identifier: GPL-2.0
// The dive computers Benthic downloads, read from libdivecomputer's own list at build time (task 2026-12-17-617,
// TODO #388), so that the compatibility page follows each update of the library: the table `g_descriptors` of
// src/descriptor.c and the Garmin models of src/garmin-models.h (GARMIN_MODEL_LIST).
//
// - The pairs vendor/product are trimmed and merged (a model can be listed once per transport or per family).
// - Lines commented out in the table are ignored.
// - A model whose only transport is infrared (DC_TRANSPORT_IRDA) is left out: Benthic does not read infrared, on any
//   device.
// - « FIT, File import » is left out: it is a file import, not a dive computer.
// - Garmin: the Descent models of GARMIN_MODEL_LIST, one per model: the regional variants (« APAC ») and the case sizes
//   (« 43mm », « 51mm ») are the same model.
//
// The public site lists only bluetoothModels() (task 2026-12-28-688): Benthic downloads by Bluetooth only (classic
// Bluetooth or Bluetooth Low Energy), on every device. supportedModels() stays the whole
// list, for the app's tests that need every brand libdivecomputer knows.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** Where the pinned libdivecomputer is, from the repository's root. */
export const LIBDC_SRC = join('third_party', 'subsurface', 'libdivecomputer', 'src');

/** A model's name for merging: no « ™ », no region, no case size. @param {string} name */
export const garminModel = (name) => name.replace(/\s+APAC$/, '').replace(/\s+\d+mm$/, '').trim();

/**
 * The supported models, in libdivecomputer's order, Garmin's at the end.
 * @param {string} root the repository's root
 * @returns {{ vendor: string, product: string }[]}
 */
export function supportedModels(root) {
  const { list, src } = readModels(root);
  const garmin = readFileSync(join(src, 'garmin-models.h'), 'utf8');
  const descents = new Set([...garmin.matchAll(/MODEL\("([^"]+)"/g)].map(([, name]) => name).filter((n) => /^Descent/.test(n)).map(garminModel));
  return [...list.map(({ vendor, product }) => ({ vendor, product })), ...[...descents].map((product) => ({ vendor: 'Garmin', product }))];
}

/** The transports that are Bluetooth: classic (Android, the desktop) and Low Energy. */
const BLUETOOTH = ['DC_TRANSPORT_BLUETOOTH', 'DC_TRANSPORT_BLE'];

/**
 * The models Benthic downloads, as the public site lists them: those with a Bluetooth transport, in libdivecomputer's
 * order. Garmin's Descent models are left out: libdivecomputer reads them as USB storage only.
 * @param {string} root the repository's root
 * @returns {{ vendor: string, product: string }[]}
 */
export function bluetoothModels(root) {
  return readModels(root)
    .list.filter((m) => BLUETOOTH.some((t) => m.transports.has(t)))
    .map(({ vendor, product }) => ({ vendor, product }));
}

/**
 * The table of descriptor.c, merged by vendor and product, without the « FIT » import and the infrared-only models.
 * @param {string} root
 */
function readModels(root) {
  const src = join(root, LIBDC_SRC);
  const descriptorFile = join(src, 'descriptor.c');
  if (!existsSync(descriptorFile))
    throw new Error(`${descriptorFile} is missing: run « git submodule update --init third_party/subsurface » then « git -C third_party/subsurface submodule update --init libdivecomputer »`);
  const text = readFileSync(descriptorFile, 'utf8');
  const start = text.indexOf('g_descriptors[] = {');
  const table = text
    .slice(start, text.indexOf('\n};', start))
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  /** @type {Map<string, { vendor: string, product: string, transports: Set<string> }>} */
  const models = new Map();
  for (const [, vendor, product, transport] of table.matchAll(/\{\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*\w+\s*,\s*[^,]+,\s*([^,]+),/g)) {
    const key = `${vendor.trim()}|${product.trim()}`;
    const m = models.get(key) ?? { vendor: vendor.trim(), product: product.trim(), transports: new Set() };
    for (const t of transport.split('|')) m.transports.add(t.trim());
    models.set(key, m);
  }
  const list = [...models.values()].filter((m) => m.vendor !== 'FIT' && ![...m.transports].every((t) => t === 'DC_TRANSPORT_IRDA'));
  return { list, src };
}
