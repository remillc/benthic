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
  const { openTab, sleep, settled, tapText, readStack, expect, shot } = h;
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
