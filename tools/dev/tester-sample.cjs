// SPDX-License-Identifier: GPL-2.0
// The testers' sample logbook (site/README.md): the last N dives of a Subsurface XML log, only their sites, people renamed,
// notes, pictures, serial numbers and computer fingerprints removed. Usage: node tools/dev/tester-sample.cjs <in.ssrf> <out.ssrf> [N]
const fs = require('fs');
const [, , input, output, nArg] = process.argv;
const N = Number(nArg || 100);
const xml = fs.readFileSync(input, 'utf8');

const head = xml.slice(0, xml.indexOf('<divesites>'));
const sitesPart = xml.slice(xml.indexOf('<divesites>') + '<divesites>'.length, xml.indexOf('</divesites>'));
const divesPart = xml.slice(xml.indexOf('<dives>') + '<dives>'.length, xml.indexOf('</dives>'));

// Top-level items of <dives>: trips (holding dives) and dives outside trips.
const items = [];
const re = /<trip\b[^>]*>[\s\S]*?<\/trip>|<dive\b[^>]*>[\s\S]*?<\/dive>/g;
for (const m of divesPart.matchAll(re)) items.push(m[0]);
const diveRe = /<dive\b[^>]*>[\s\S]*?<\/dive>/g;
const stamp = (d) => {
  const date = /\bdate='([^']*)'/.exec(d)?.[1] ?? '';
  const time = /\btime='([^']*)'/.exec(d)?.[1] ?? '';
  return `${date}T${time}`;
};
const all = items.flatMap((it) => (it.startsWith('<trip') ? [...it.matchAll(diveRe)].map((m) => m[0]) : [it]));
const kept = new Set(all.map((d) => [stamp(d), d]).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, N).map((x) => x[1]));

// People: the same real name always gets the same invented first name.
const NAMES = ['Alex', 'Sam', 'Charlie', 'Robin', 'Camille', 'Dominique', 'Jordan', 'Morgan', 'Noa', 'Eden', 'Sacha', 'Lou',
  'Maxime', 'Andrea', 'Claude', 'Jules', 'Kim', 'Lee', 'Toni', 'Yael', 'Ariel', 'Gabriel', 'Hayden', 'Quinn', 'Reese'];
const people = new Map();
const rename = (name) => {
  const k = name.trim();
  if (!k) return k;
  if (!people.has(k)) people.set(k, NAMES[people.size % NAMES.length] + (people.size >= NAMES.length ? ` ${Math.floor(people.size / NAMES.length) + 1}` : ''));
  return people.get(k);
};
const renameList = (text) => text.split(',').map((s) => rename(s)).filter(Boolean).join(', ');

const scrub = (d) => d
  .replace(/<notes>[\s\S]*?<\/notes>\s*/g, '')
  .replace(/<picture\b[^>]*\/>\s*/g, '')
  .replace(/<picture\b[^>]*>[\s\S]*?<\/picture>\s*/g, '')
  .replace(/<extradata key='(Serial|computerSerial)'[^>]*\/>\s*/g, '')
  .replace(/<buddy>([\s\S]*?)<\/buddy>/g, (_, t) => `<buddy>${renameList(t)}</buddy>`)
  .replace(/<divemaster>([\s\S]*?)<\/divemaster>/g, (_, t) => `<divemaster>${renameList(t)}</divemaster>`);

const out = [];
for (const it of items) {
  if (it.startsWith('<trip')) {
    const dives = [...it.matchAll(diveRe)].map((m) => m[0]).filter((d) => kept.has(d));
    if (!dives.length) continue;
    const open = /^<trip\b[^>]*>/.exec(it)[0];
    out.push(`${open}\n${dives.map(scrub).join('\n')}\n</trip>`);
  } else if (kept.has(it)) out.push(scrub(it));
}

const siteIds = new Set([...kept].map((d) => /\bdivesiteid='([^']*)'/.exec(d)?.[1]).filter(Boolean));
const sites = [...sitesPart.matchAll(/<site\b[^>]*?(?:\/>|>[\s\S]*?<\/site>)/g)].map((m) => m[0])
  .filter((s) => siteIds.has(/\buuid='([^']*)'/.exec(s)?.[1]))
  .map((s) => s.replace(/<notes>[\s\S]*?<\/notes>\s*/g, ''));

const settings = head
  .replace(/<fingerprint\b[^>]*\/>\s*/g, '')
  .replace(/<divecomputerid\b[^>]*\/>\s*/g, '');

const result = `${settings}<divesites>\n${sites.join('\n')}\n</divesites>\n<dives>\n${out.join('\n')}\n</dives>\n</divelog>\n`;
fs.writeFileSync(output, result);
const dates = [...kept].map(stamp).sort();
console.log(JSON.stringify({ dives: kept.size, sites: sites.length, siteRefs: siteIds.size, trips: out.filter((x) => x.startsWith('<trip')).length, people: people.size, from: dates[0], to: dates.at(-1), bytes: result.length }));
