// The computer's own data on the dive sheet (task 2026-12-20-634, app/src/lib/dc-data.js): « Déco de l'ordinateur » as the
// computer or the source software wrote it, and « Données de l'ordinateur », the other pairs as written.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computerDataPairs, computerDecoText, diveComputerDeco } from '../../app/src/lib/dc-data.js';

test('the deco model as each source writes it', () => {
  // Shearwater (libdivecomputer).
  assert.equal(computerDecoText([['Deco model', 'GF 30/70']]), 'GF 30/70');
  assert.equal(computerDecoText([['Deco model', 'VPM-B +2']]), 'VPM-B +2');
  assert.equal(computerDecoText([['Deco model', 'VPM-B/GFS +3 90%']]), 'VPM-B/GFS +3 90%');
  // Garmin (libdivecomputer), with Subsurface's GF Low / GF High beside it.
  assert.equal(computerDecoText([['Deco model', 'Buhlmann ZHL-16C 30/70'], ['GF Low', '30'], ['GF High', '70']]), 'Buhlmann ZHL-16C · GF 30/70');
  // MacDive (Benthic's stylesheet).
  assert.equal(computerDecoText([['Deco model', 'ZHL-16C GF 50/75'], ['GF Low', '50'], ['GF High', '75']]), 'ZHL-16C · GF 50/75');
  // Model only, GF only.
  assert.equal(computerDecoText([['Deco model', 'ZHL-16C']]), 'ZHL-16C');
  assert.equal(computerDecoText([['GF Low', '30'], ['GF High', '85']]), 'GF 30/85');
  assert.equal(computerDecoText([['Deco model', 'ZHL-16C'], ['GF Low', '40'], ['GF High', '85']]), 'ZHL-16C · GF 40/85');
  // UDDF writes fractions.
  assert.equal(computerDecoText([['GF Low', '0.3'], ['GF High', '0.85']]), 'GF 30/85');
  // OSTC: the model and its info, the GF not twice.
  assert.equal(computerDecoText([['Deco model', 'ZH-L16 GF'], ['Deco model info', 'GF 30/85'], ['GF Low', '30'], ['GF High', '85']]), 'ZH-L16 GF · GF 30/85');
});

test('nothing known, no deco', () => {
  assert.equal(computerDecoText(undefined), '');
  assert.equal(computerDecoText([]), '');
  assert.equal(computerDecoText([['FW Version', '94']]), '');
  // Half a pair of gradient factors says nothing.
  assert.equal(computerDecoText([['GF Low', '30']]), '');
  assert.equal(diveComputerDeco({ diveComputers: [{ extraData: [] }] }), '');
  assert.equal(diveComputerDeco({}), '');
  assert.equal(diveComputerDeco(null), '');
});

test('the main computer first, else another one', () => {
  const a = { extraData: [['Deco model', 'GF 30/70']] };
  const b = { extraData: [['Deco model', 'GF 45/85']] };
  assert.equal(diveComputerDeco({ diveComputers: [a, b] }), 'GF 30/70');
  assert.equal(diveComputerDeco({ diveComputers: [{ extraData: [] }, b] }), 'GF 45/85');
});

test('the computer data: names and values as written, without the deco keys', () => {
  const dc = {
    extraData: [
      ['FW Version', '94'],
      ['Deco model', 'GF 50/75'],
      ['Logversion', '13 (OC/CCR)'],
      ['GF Low', '50'],
      ['GF High', '75'],
      ['Battery type', '1.5V Alkaline'],
      ['Battery at start', ' 1.58 V '],
      ['Empty', ''],
      ['Serial', '3A2F1C07'],
    ],
  };
  assert.deepEqual(computerDataPairs(dc), [
    { name: 'FW Version', value: '94' },
    { name: 'Logversion', value: '13 (OC/CCR)' },
    { name: 'Battery type', value: '1.5V Alkaline' },
    { name: 'Battery at start', value: '1.58 V' },
    { name: 'Serial', value: '3A2F1C07' },
  ]);
  assert.deepEqual(computerDataPairs({}), []);
  assert.deepEqual(computerDataPairs(undefined), []);
});
