// SPDX-License-Identifier: GPL-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { siteGpx, siteGpxName } from '../../app/src/lib/site-gpx.js';

test('a site is one GPX waypoint with six decimals', () => {
  const gpx = siteGpx({ name: 'Lake Coleridge', latUdeg: -43365300, lonUdeg: 171527800 });
  assert.match(gpx, /<wpt lat="-43\.365300" lon="171\.527800">/);
  assert.match(gpx, /<name>Lake Coleridge<\/name>/);
  assert.doesNotMatch(gpx, /<desc>/);
});

test('the name, the description and the notes are escaped', () => {
  const gpx = siteGpx({ name: 'A & B <1>', latUdeg: 0, lonUdeg: 0, description: 'Entrée "nord"', notes: 'Marée > 2 m' });
  assert.match(gpx, /<name>A &amp; B &lt;1&gt;<\/name>/);
  assert.match(gpx, /<desc>Entrée &quot;nord&quot;\n\nMarée &gt; 2 m<\/desc>/);
});

test('the file name keeps letters and digits only', () => {
  assert.equal(siteGpxName('Cap-de-Bon-Désir', 'site'), 'cap-de-bon-desir.gpx');
  assert.equal(siteGpxName('', 'site'), 'site.gpx');
});
