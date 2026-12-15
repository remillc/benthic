// SPDX-License-Identifier: GPL-2.0
// Statistics on a tablet (task 2026-11-28-425), run by tests/e2e/navigation.mjs (`--stats-pane-only`): a chart card
// opens the chart, larger, in the right pane, the card outlined; « Où je plonge le plus » is a still picture in the list
// (no full-screen button) that opens the live heat map in the pane, with its full-screen button, the legend on the map
// and the three figures. On a phone nothing changes: the cards are plain content and the heat map keeps its own
// full-screen button. With BC_SHOTS=<folder>: a screenshot of each pane.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function statsPaneFlows(h) {
  const { openTab, sleep, settled, tapText, hardwareBack, readStack, expect, shot } = h;
  const route = async (t) => (await t.run(readStack)).current.replace(/\?.*$/, '');
  /** Waits for the route to be `wanted` (a page loaded on demand can take a moment), at most 8 s. */
  const reach = async (t, wanted) => {
    for (let i = 0; i < 80 && (await route(t)) !== wanted; i++) await sleep(100);
    return route(t);
  };
  /** Waits for `check` (run in the page) to be true, at most 8 s. */
  const until = async (t, check) => {
    for (let i = 0; i < 80; i++) {
      if (await t.run(check).catch(() => false)) return true;
      await sleep(100);
    }
    return false;
  };

  // The logbook's band in the narrow list (to-do #211), read on an Android phone held sideways (915 x 412, the 360 dp list):
  // since 15 December 2026 a tablet's list is 468 dp wide in landscape (App.svelte) and the sample logbook's summary fits on
  // one line there, so the tablet no longer shows the wrap this checks. The expectation is the same.
  const narrow = await openTab(915, 412, true);
  await settled(narrow, 'stats pane: logbook at start, phone held sideways', { split: true });
  // The logbook's band in the narrow list (to-do #211): a part of the summary that starts a line has no « · » before it
  // on screen and begins with a capital (« Dernière plongée … »); every other part stays on its predecessor's line.
  await until(narrow, () => document.querySelectorAll('.page-master.bc-logbook .bc-section-band--summary .bc-section-band--part').length > 0);
  await sleep(300);
  const band = await narrow.run(() => {
    const parts = [...document.querySelectorAll('.page-master.bc-logbook .bc-section-band--summary .bc-section-band--part')];
    const starts = parts.filter((p) => p.classList.contains('bc-section-band--line-start'));
    return {
      parts: parts.length,
      wrapped: starts.length > 0,
      sepHidden: starts.every((p) => getComputedStyle(p.previousElementSibling).visibility === 'hidden'),
      capital: starts.every((p) => getComputedStyle(p, '::first-letter').textTransform === 'uppercase'),
      sameLine: parts.every((p, i) => !i || p.classList.contains('bc-section-band--line-start') || Math.abs(p.getBoundingClientRect().top - parts[i - 1].getBoundingClientRect().top) < 2),
    };
  });
  expect('narrow list: the band summary wraps without a « · » at the end of a line, the next line starting with a capital', { parts: 3, wrapped: true, sepHidden: true, capital: true, sameLine: true }, band);
  if (process.env.BC_SHOTS) await shot(narrow, 'band-summary-narrow');
  narrow.ws.close();
  console.log('Tablet, 1280x800: Statistics, the charts and « Où je plonge le plus » in the right pane');
  const tab = await openTab(1280, 800, false);
  await settled(tab, 'stats pane: logbook at start', { split: true });
  await tapText(tab, '^\\s*Statistiques\\s*$', 'body');
  await reach(tab, '/statistics/');
  await until(tab, () => !!document.querySelector('.page-master .bc-statistics--chart-link'));
  await settled(tab, 'stats pane: the statistics list', { split: true });
  const list = await tab.run(() => ({
    chartLinks: document.querySelectorAll('.page-master a.bc-statistics--chart-link[data-reload-detail]').length,
    heatLink: !!document.querySelector('.page-master a.bc-stats-heatmap--link[data-reload-detail]'),
    heatButton: !!document.querySelector('.page-master .bc-stats-heatmap .bc-map-fullscreen-button'),
  }));
  expect('stats pane: the two chart cards and the heat map are links; the still map has no full-screen button', { chartLinks: 2, heatLink: true, heatButton: false }, list);

  await tapText(tab, '^\\s*Plongées par année', '.page-master');
  const chartRoute = await reach(tab, '/statistics/chart');
  await until(tab, () => !!document.querySelector('.bc-statistics-chart .bc-bar-chart--value'));
  await settled(tab, 'stats pane: the chart beside the list', { split: true });
  const chart = await tab.run(() => ({
    // Framework7 puts the subtitle inside the title: its own text is the first node.
    title: document.querySelector('.page.bc-statistics-chart .navbar .title')?.firstChild?.textContent.trim() ?? '',
    values: document.querySelectorAll('.bc-statistics-chart .bc-bar-chart--value').length > 0,
    outlined: document.querySelector('.page-master a.bc-statistics--chart-link')?.classList.contains('bc-statistics--chart-selected') ?? false,
  }));
  expect('stats pane: « Plongées par année » opens larger, the values above the bars, the card outlined', { route: '/statistics/chart', title: 'Plongées par année', values: true, outlined: true }, { route: chartRoute, ...chart });
  if (process.env.BC_SHOTS) await shot(tab, 'stats-pane-chart');

  await tapText(tab, '^\\s*Où je plonge le plus', '.page-master');
  const heatRoute = await reach(tab, '/statistics/heatmap');
  await until(tab, () => !!document.querySelector('.bc-statistics-heatmap .bc-statistics-heatmap--figures'));
  await settled(tab, 'stats pane: the heat map beside the list', { split: true });
  const heat = await tab.run(() => {
    const pane = document.querySelector('.page.bc-statistics-heatmap');
    return {
      button: !!pane?.querySelector('.bc-map-fullscreen-button'),
      legendOnMap: !!pane?.querySelector('.bc-site-map .bc-stats-heatmap--pane-legend'),
      figures: pane?.querySelectorAll('.bc-statistics-heatmap--figures dt').length ?? 0,
      outlined: document.querySelector('.page-master .bc-stats-heatmap--link')?.classList.contains('bc-stats-heatmap--selected') ?? false,
      chartOutlined: document.querySelector('.page-master .bc-statistics--chart-selected') !== null,
    };
  });
  expect('stats pane: the live heat map, its full-screen button, the legend on the map, three figures; only its card outlined',
    { route: '/statistics/heatmap', button: true, legendOnMap: true, figures: 3, outlined: true, chartOutlined: false }, { route: heatRoute, ...heat });
  if (process.env.BC_SHOTS) { await sleep(3000); await shot(tab, 'stats-pane-heatmap'); } // the map's tiles first

  // A dive opened from the dives of a row (Christian, 29 November 2026): it opens over that list in the pane, so its
  // top bar has a Back button that returns to the list (it replaced the list, without Back, before).
  // The section is under the charts and the heat map: brought on screen first (a tap only reaches what shows).
  await tab.run(() => ([...document.querySelectorAll('.page-master .bc-statistics--toggle')].find((b) => /Par combinaison/.test(b.textContent))?.scrollIntoView({ block: 'center' }), 1));
  await sleep(300);
  await tapText(tab, '^\\s*Par combinaison', '.page-master');
  await until(tab, () => !!document.querySelector('.page-master a.bc-statistics--row'));
  await tab.run(() => (document.querySelector('.page-master a.bc-statistics--row').click(), 1));
  await reach(tab, '/statistics/dives/');
  await until(tab, () => !!document.querySelector('.page-current.bc-statistics-dives a.bc-dive-row--link'));
  await tab.run(() => (document.querySelector('.page-current.bc-statistics-dives a.bc-dive-row--link').click(), 1));
  let diveRoute = '';
  for (let i = 0; i < 80 && !/^\/dives\//.test(diveRoute); i++) { diveRoute = await route(tab); await sleep(100); }
  await settled(tab, 'stats pane: a dive of a row beside the list', { split: true });
  const back = await tab.run(() => ({
    back: [...document.querySelectorAll('.page-current .navbar .left a.back, .page-current .navbar .left .link.back')].some((e) => e.getClientRects().length > 0),
  }));
  expect('stats pane: a dive opened from a row\'s dives has a Back button', { dive: true, back: true }, { dive: /^\/dives\//.test(diveRoute), ...back });
  await hardwareBack(tab);
  expect('stats pane: Back returns to the row\'s dives', { route: '/statistics/dives/' }, { route: await reach(tab, '/statistics/dives/') });
  tab.ws.close();

  console.log('Phone, 390x844: Statistics unchanged');
  const phone = await openTab(390, 844, true);
  await settled(phone, 'stats pane, phone: logbook at start');
  await tapText(phone, '^\\s*Statistiques\\s*$', 'body');
  await reach(phone, '/statistics/');
  await until(phone, () => !!document.querySelector('.page-current .bc-statistics--chart-card'));
  const onPhone = await phone.run(() => ({
    chartLinks: document.querySelectorAll('.page-current a.bc-statistics--chart-link').length,
    cards: document.querySelectorAll('.page-current section.bc-statistics--chart-card').length,
    heatButton: !!document.querySelector('.page-current .bc-stats-heatmap .bc-map-fullscreen-button'),
  }));
  expect('stats pane, phone: plain chart cards, the heat map with its own full-screen button', { chartLinks: 0, cards: 2, heatButton: true }, onPhone);
  phone.ws.close();
}
