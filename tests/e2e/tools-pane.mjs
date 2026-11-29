// SPDX-License-Identifier: GPL-2.0
// Outils on a tablet and the desaturation changes (task 2026-11-29-428), run by tests/e2e/navigation.mjs (`--tools-pane-only`):
//  - tablet, 1280x800: a tool opens in the right pane beside the list (the open tool highlighted with the desktop's blue),
//    the gas tools on two columns (form 340 dp, results on the right, three tiles), « Meilleur mélange » in the pane like
//    the others, the blender's fields two by two;
//  - desaturation on a tablet, a phone and the desktop, with a fixed calculation (two dives of the day): « Avant de prendre
//    l'avion » first, « Dernières plongées » with its line and the dives that open the dive (chevron), the scale of the
//    chart, the warning triangle before the note, a smaller chart on the tablet, no « Voir dans le carnet » on the desktop.
// With BC_SHOTS=<folder>: a screenshot of each tool.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function toolsPaneFlows(h) {
  const { openTab, sleep, settled, tapText, expect, shot, readStack } = h;
  const until = async (t, check) => {
    for (let i = 0; i < 80; i++) {
      if (await t.run(check).catch(() => false)) return true;
      await sleep(100);
    }
    return false;
  };
  const route = async (t) => (await t.run(readStack)).current.replace(/\?.*$/, '');

  /** The calculation the core would give with two dives today: the tissues of a fresh dive, the wait before flying running. */
  const fixCalculation = (tab) =>
    tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      const [a, b] = logbook.dives.slice(0, 2).map((d) => d.id);
      const core = window.benthicDesktop.core;
      window.benthicDesktop.core = (method, args) => {
        if (method !== 'toolQuery' || args?.kind !== 'desaturation') return core(method, args);
        const dive = (id, date, endDate, durationSeconds) => ({ id, number: id, date, endDate, site: 'Northern Arch', maxDepthMm: 30000, durationSeconds });
        return Promise.resolve(
          JSON.stringify({
            now: '2026-11-29T15:30:00',
            surfaceSeconds: 5400,
            model: 'buehlmann',
            gfLow: 30,
            gfHigh: 75,
            vpmbConservatism: 0,
            dives: [dive(a, '2026-11-29T09:12:00', '2026-11-29T10:00:00', 2880), dive(b, '2026-11-29T13:40:00', '2026-11-29T14:35:00', 3300)],
            tissues: Array.from({ length: 16 }, (_, i) => ({ percent: 60 - i, surfaceGf: Math.max(2, 95 - i * 6), n2Bar: 1.5, heBar: 0, halfTimeMin: 5 + i * 20 })),
          }),
        );
      };
      return 1;
    });

  console.log('Tablet, 1280x800: Outils, the tool in the right pane');
  const tab = await openTab(1280, 800, false);
  await settled(tab, 'tools pane: logbook at start', { split: true });
  await tapText(tab, '^\\s*Outils\\s*$', 'body');
  await until(tab, () => !!document.querySelector('.bc-tools--content'));
  expect('tools pane: the home has no pane', { pane: false }, await tab.run(() => ({ pane: !!document.querySelector('.bc-tools--pane') })));
  await fixCalculation(tab);

  /** Opens a tool: from the home's card, then from the list's row. @param {string} id */
  const open = async (id) => {
    if (await tab.run(() => !!document.querySelector('.bc-tools--list'))) await tab.run((i) => (document.querySelector(`.bc-tools--list [data-tool="${i}"]`).click(), 1), id);
    else await tab.run((i) => (document.querySelector(`.bc-tools--content [data-tool="${i}"]`).click(), 1), id);
    await until(tab, () => !!document.querySelector('.bc-tools--pane-body > *:nth-child(2)'));
    await sleep(1000);
  };

  await open('blender');
  const blender = await tab.run(() => {
    const row = document.querySelector('.bc-tools--list [data-tool="blender"]');
    const inputs = document.querySelector('.bc-desktop-blender--inputs').getBoundingClientRect();
    const fill = document.querySelector('.bc-desktop-blender--fill').getBoundingClientRect();
    const fields = document.querySelectorAll('.bc-desktop-blender--inputs .bc-desktop-field');
    const o2 = fields[0]?.getBoundingClientRect();
    const second = fields[1]?.getBoundingClientRect();
    return {
      selected: row.classList.contains('bc-tools--selected'),
      color: getComputedStyle(row).backgroundColor,
      form: Math.round(inputs.width),
      resultsRight: fill.x > inputs.right,
      pairedFields: !!o2 && !!second && Math.abs(o2.y - second.y) < 4 && second.x > o2.x,
      tank: !!document.querySelector('.bc-desktop-blender--cylinder'),
      steps: document.querySelectorAll('.bc-desktop-blender--steps li').length,
      note: !!document.querySelector('.bc-desktop-blender--banner'),
      segmentsSmall: document.querySelector('.bc-desktop-segments').getBoundingClientRect().width < 260,
    };
  });
  expect(
    'tools pane: the blender, its row highlighted (#D4E2F2), the form 340 wide, the results and the tank on the right, fields two by two',
    { selected: true, color: 'rgb(212, 226, 242)', form: 340, resultsRight: true, pairedFields: true, tank: true, steps: 2, note: true, segmentsSmall: true },
    blender,
  );
  if (process.env.BC_SHOTS) await shot(tab, 'tools-pane-blender');

  await open('eadMod');
  const ead = await tab.run(() => {
    const tiles = [...document.querySelectorAll('.bc-desktop-result-card')].map((e) => e.getBoundingClientRect());
    const inputs = document.querySelector('.bc-desktop-ead-mod--fields').getBoundingClientRect();
    return { tiles: tiles.length, oneRow: tiles.every((r) => Math.abs(r.y - tiles[0].y) < 2), right: tiles[0].x > inputs.right, inside: tiles.every((r) => r.right <= innerWidth), form: Math.round(inputs.width), note: !!document.querySelector('.bc-desktop-ead-mod--note') };
  });
  expect('tools pane: EAD et MOD, the form on the left, three tiles in a row on the right, the note under them', { tiles: 3, oneRow: true, right: true, inside: true, form: 340, note: true }, ead);
  if (process.env.BC_SHOTS) await shot(tab, 'tools-pane-eadMod');

  await open('bestMix');
  const best = await tab.run(() => {
    const tiles = [...document.querySelectorAll('.bc-desktop-best-mix--cards .bc-desktop-result-card')].map((e) => e.getBoundingClientRect());
    const inputs = document.querySelector('.bc-desktop-best-mix > *').getBoundingClientRect();
    return {
      inPane: !!document.querySelector('.bc-tools--pane .bc-desktop-best-mix'),
      advised: !!document.querySelector('.bc-desktop-best-mix--advised'),
      prepare: !!document.querySelector('.bc-desktop-best-mix--prepare'),
      tiles: tiles.length,
      inside: tiles.every((r) => r.right <= innerWidth && r.x > inputs.right),
      selected: document.querySelector('.bc-tools--list [data-tool="bestMix"]').classList.contains('bc-tools--selected'),
    };
  });
  expect('tools pane: Meilleur mélange opens in the pane like the others, still on the Tools page (no page pushed over it), the advised mix and three tiles that fit', { inPane: true, advised: true, prepare: true, tiles: 3, inside: true, selected: true }, best);
  expect('tools pane: Meilleur mélange does not leave the Tools page', '/tools/', await route(tab));
  if (process.env.BC_SHOTS) await shot(tab, 'tools-pane-bestMix');

  await open('desaturation');
  const desat = await tab.run(() => {
    const svg = document.querySelector('.bc-desaturation--chart svg').getBoundingClientRect();
    return {
      first: document.querySelector('.bc-desaturation--tile-label').textContent.trim(),
      headings: [...document.querySelectorAll('.bc-desaturation--section')].map((e) => e.textContent.trim()).join('|'),
      recent: document.querySelector('.bc-desaturation--recent-line')?.textContent.trim(),
      rows: document.querySelectorAll('.bc-desaturation--dive').length,
      chevrons: document.querySelectorAll('.bc-desaturation--dive-chevron').length,
      chartWidth: Math.round(svg.width),
      chartHeight: Math.round(svg.height),
      warning: !!document.querySelector('.bc-desaturation--note-icon svg'),
      oldBlock: /Calculé à partir de/.test(document.querySelector('.bc-desaturation-panel').textContent),
    };
  });
  expect(
    'tools pane: desaturation, the wait first, « Dernières plongées » with its line and two dives with a chevron, the chart 260 x 112, the warning icon',
    {
      first: 'Avant de prendre l’avion', headings: 'Dernières plongées|Saturation des tissus', recent: 'Ces plongées entrent dans le calcul. Touchez-en une pour l’ouvrir.', rows: 2, chevrons: 2,
      chartWidth: 260, chartHeight: 112, warning: true, oldBlock: false,
    },
    desat,
  );
  const scale = await tab.run(() => [...document.querySelectorAll('.bc-desaturation--chart text')].map((e) => e.textContent.replace(/\s/g, ' ').trim()).join('|'));
  expect('tools pane: the chart has a scale 0 / 25 / 50 / 75 / 100 % on the left and « limite », « repos » on the right', '0 %|25 %|50 %|75 %|100 %|limite|rapides → lents|repos', scale);
  if (process.env.BC_SHOTS) await shot(tab, 'tools-pane-desaturation');
  await tab.run(() => (document.querySelector('.bc-desaturation--dive').click(), 1));
  for (let i = 0; i < 60 && !/^\/dives\//.test(await route(tab)); i++) await sleep(100);
  expect('tools pane: a dive of the calculation opens the dive', true, /^\/dives\//.test(await route(tab)));

  // Outils again: the home, with no pane.
  await tapText(tab, '^\\s*Outils\\s*$', 'body');
  await sleep(800);
  expect('tools pane: Outils shows the home again', { home: true, pane: false }, await tab.run(() => ({ home: !!document.querySelector('.bc-tools--content'), pane: !!document.querySelector('.bc-tools--pane') })));

  // Decided on 29 November 2026: the system Back (and Escape) closes the tool in the pane first, back to the list alone; a
  // link to a tool opens it in the pane, as a tap in the list does.
  await open('blender');
  expect('tools pane: a tool is open before Back', true, await tab.run(() => !!document.querySelector('.bc-tools--pane')));
  await tab.run(() => window.dispatchEvent(new Event('bc:back')));
  await sleep(600);
  expect('tools pane: Back closes the open tool and stays on Outils, the list alone', { pane: false, route: '/tools/' }, { pane: await tab.run(() => !!document.querySelector('.bc-tools--pane')), route: await route(tab) });
  await open('eadMod');
  await tab.run(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
  await sleep(600);
  expect('tools pane: Escape closes the open tool too', { pane: false, route: '/tools/' }, { pane: await tab.run(() => !!document.querySelector('.bc-tools--pane')), route: await route(tab) });
  await tab.run(() => import('/src/lib/open-link.js').then((m) => m.handleLink('benthic://tools/desaturation')));
  await until(tab, () => !!document.querySelector('.bc-tools--pane .bc-desaturation-panel'));
  expect('tools pane: the link benthic://tools/desaturation opens the tool in the right pane of Outils, not a page', { pane: true, selected: true, route: '/tools/' }, {
    pane: !!(await tab.run(() => document.querySelector('.bc-tools--pane .bc-desaturation-panel'))),
    selected: await tab.run(() => !!document.querySelector('.bc-tools--list [data-tool="desaturation"].bc-tools--selected')),
    route: await route(tab),
  });
  await tab.run(() => window.dispatchEvent(new Event('bc:back')));
  await sleep(600);
  expect('tools pane: Back after the link closes the pane first', { pane: false, route: '/tools/' }, { pane: await tab.run(() => !!document.querySelector('.bc-tools--pane')), route: await route(tab) });

  console.log('Phone, 390x844: the desaturation page');
  const phone = await openTab(390, 844, true);
  await settled(phone, 'tools pane: phone logbook', {});
  await tapText(phone, '^\\s*Outils\\s*$', 'body');
  await sleep(800);
  await fixCalculation(phone);
  await tapText(phone, '^\\s*Désaturation', '.page-current');
  await until(phone, () => !!document.querySelector('.bc-desaturation--dive'));
  const phoneRead = await phone.run(() => {
    const svg = document.querySelector('.bc-desaturation--chart svg').getBoundingClientRect();
    const card = document.querySelector('.bc-desaturation--chart').getBoundingClientRect();
    return {
      first: document.querySelector('.bc-desaturation--tile-label').textContent.trim(),
      rows: document.querySelectorAll('.bc-desaturation--dive').length,
      lastDiveSection: [...document.querySelectorAll('.bc-desaturation--section')].some((e) => /Dernière plongée$/.test(e.textContent.trim())),
      fullWidthChart: svg.width > 260 && svg.right <= card.right,
      pane: !!document.querySelector('.bc-tools--pane'),
    };
  });
  expect('phone: the desaturation page, the wait first, the dives of the calculation, a chart of the card width, no pane', { first: 'Avant de prendre l’avion', rows: 2, lastDiveSection: false, fullWidthChart: true, pane: false }, phoneRead);
  if (process.env.BC_SHOTS) await shot(phone, 'tools-pane-desaturation-phone');
  await phone.run(() => (document.querySelector('.bc-desaturation--dive').click(), 1));
  for (let i = 0; i < 60 && !/^\/dives\//.test(await route(phone)); i++) await sleep(100);
  expect('phone: a dive of the calculation opens the dive', true, /^\/dives\//.test(await route(phone)));
  await phone.run(() => import('/src/lib/open-link.js').then((m) => m.handleLink('benthic://tools/ead-mod')));
  for (let i = 0; i < 60 && (await route(phone)) !== '/tools/ead-mod'; i++) await sleep(100);
  expect('phone: the link to a tool still opens its page', { route: '/tools/ead-mod', pane: false }, { route: await route(phone), pane: await phone.run(() => !!document.querySelector('.bc-tools--pane')) });

  console.log('Desktop, 1400x900: the desaturation tool');
  const desk = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await sleep(1500);
  await tapText(desk, '^\\s*Outils\\s*$', 'body');
  await sleep(800);
  await fixCalculation(desk);
  await tapText(desk, 'Désaturation', '.bc-desktop-tools--list');
  await until(desk, () => !!document.querySelector('.bc-desktop-desaturation--dive'));
  const deskRead = await desk.run(() => {
    const labels = [...document.querySelectorAll('.bc-desktop-desaturation--label')].map((e) => e.textContent.trim());
    const cards = [...document.querySelectorAll('.bc-desktop-desaturation--card')].map((e) => e.getBoundingClientRect());
    const text = document.querySelector('.bc-desktop-desaturation').textContent;
    return {
      first: labels[0],
      beside: cards.length === 2 && Math.abs(cards[0].y - cards[1].y) < 2 && cards[1].x > cards[0].x,
      line: document.querySelector('.bc-desktop-desaturation--recent-line')?.textContent.trim(),
      rows: document.querySelectorAll('.bc-desktop-desaturation--dive').length,
      chevrons: document.querySelectorAll('.bc-desktop-desaturation--dive-chevron').length,
      seeInLogbook: /Voir dans le carnet/.test(text),
      calculatedFrom: /Calculé à partir de/.test(text),
      warning: !!document.querySelector('.bc-desktop-desaturation--note-icon svg'),
      scale: [...document.querySelectorAll('.bc-desktop-desaturation--chart text')].map((e) => e.textContent.replace(/\s/g, ' ').trim()).slice(0, 5).join('|'),
    };
  });
  expect(
    'desktop: the wait first, the dives card beside the chart with « Cliquez-en une », each dive a row with a chevron, no « Voir dans le carnet », the warning icon, the scale',
    { first: 'Avant de prendre l’avion', beside: true, line: 'Ces plongées entrent dans le calcul. Cliquez-en une pour l’ouvrir.', rows: 2, chevrons: 2, seeInLogbook: false, calculatedFrom: false, warning: true, scale: '0 %|25 %|50 %|75 %|100 %' },
    deskRead,
  );
  if (process.env.BC_SHOTS) await shot(desk, 'tools-pane-desaturation-desktop');
  await desk.run(() => (document.querySelector('.bc-desktop-desaturation--dive').click(), 1));
  await sleep(1200);
  expect('desktop: a dive of the calculation opens in the Carnet', 'logbook', await desk.run(async () => (await import('/src/lib/navigation.svelte.js')).navigation.section));
}
