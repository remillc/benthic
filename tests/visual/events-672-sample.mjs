// SPDX-License-Identifier: GPL-2.0
// The sample logbook with every kind of dive computer event (task 2026-12-24-672), for tests/visual/events-672.json:
// dive 40 gets bookmark to maxdepth, dive 39 divetime to « Deco stop missed » and an unknown « Something new ».
//
//   node tests/visual/events-672-sample.mjs <out.ssrf>
//   BENTHIC_SAMPLE=<out.ssrf> node tests/visual/compare.mjs --list tests/visual/events-672.json
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = process.argv[2];
if (!out) throw new Error('usage: node tests/visual/events-672-sample.mjs <out.ssrf>');
let s = readFileSync(path.join(root, 'core/sample/SampleLogbook.ssrf'), 'utf8');
const ev = (min, type, name, flags = 0, value = 0, extra = '') =>
  `  <event time='${min}:00 min' type='${type}'${flags ? ` flags='${flags}'` : ''}${value ? ` value='${value}'` : ''} name='${name}'${extra} />`;
const A = [ev(4, 8, 'bookmark'), ev(8, 11, 'gaschange', 0, 32, " cylinder='1' o2='32.0%'"), ev(12, 3, 'ascent', 1), ev(14, 3, 'ascent', 2), ev(17, 20, 'pO₂'), ev(21, 26, 'Low battery'), ev(25, 10, 'safety stop'), ev(29, 14, 'deepstop'), ev(33, 7, 'violation'), ev(37, 4, 'ceiling'), ev(41, 26, 'NDL reached'), ev(45, 18, 'maxdepth')];
const B = [ev(4, 17, 'divetime'), ev(7, 2, 'rbt'), ev(10, 19, 'OLF'), ev(13, 6, 'transmitter'), ev(16, 5, 'workload'), ev(19, 23, 'heading', 0, 270), ev(22, 9, 'surface'), ev(25, 26, 'Something new'), ev(29, 12, 'safety stop (voluntary)'), ev(33, 15, 'ceiling (safety stop)'), ev(37, 1, 'deco stop'), ev(41, 26, 'Deco stop missed')];
function inject(num, events, secondCylinder) {
  const i = s.indexOf(`<dive number='${num}' `);
  const j = s.indexOf('<sample', i);
  let head = s.slice(i, j);
  if (secondCylinder) head = head.replace(/(<cylinder [^>]*\/>\n)/, `$1  <cylinder size='11.094 l' workpressure='206.843 bar' description='AL80' o2='32.0%' start='200.0 bar' end='150.0 bar' />\n`);
  s = s.slice(0, i) + head + events.join('\n') + '\n  ' + s.slice(j);
}
inject(40, A, true);
inject(39, B, false);
writeFileSync(out, s);
