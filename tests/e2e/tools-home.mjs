// SPDX-License-Identifier: GPL-2.0
// Outils on a tablet (reports 214 and 222; the tool opens in the right pane since task 2026-11-29-428), run by tests/e2e/navigation.mjs (`--tools-home-only`): choosing Outils in the
// navigation rail shows the Tools home, not the tool last used, whether the diver comes from another section or taps
// Outils again while a tool is open.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function toolsHomeFlows(h) {
  const { openTab, sleep, settled, tapText, readStack, expect } = h;
  const route = async (t) => (await t.run(readStack)).current.replace(/\?.*$/, '');
  /** Waits for the route to be `wanted` (a page loaded on demand can take a moment), at most 8 s. */
  /** Waits for the pane to hold the tool (its row highlighted in the list), at most 8 s. */
  const paneOf = async (t, id) => {
    for (let i = 0; i < 80; i++) {
      if (await t.run((x) => !!document.querySelector(`.bc-tools--list [data-tool="${x}"].bc-tools--selected`) && !!document.querySelector('.bc-tools--pane-body > *:nth-child(2)'), id)) return true;
      await sleep(100);
    }
    return false;
  };
  const reach = async (t, wanted) => {
    for (let i = 0; i < 80 && (await route(t)) !== wanted; i++) await sleep(100);
    return route(t);
  };

  console.log('Tablet, 1280x800: choosing Outils shows the Tools home');
  const tab = await openTab(1280, 800, false);
  await settled(tab, 'tools home: logbook at start', { split: true });
  await tapText(tab, '^\s*Outils\s*$', 'body');
  expect('tools home: Outils opens the home', '/tools/', await reach(tab, '/tools/'));

  // 214: a tool, another section, then Outils.
  await tapText(tab, '^\s*Mélangeur de gaz', '.bc-tools');
  expect('tools home: the blender opens in the pane', true, await paneOf(tab, 'blender'));
  await tapText(tab, '^\s*Sites\s*$', 'body');
  expect('tools home: Sites opens', '/sites/', await reach(tab, '/sites/'));
  await tapText(tab, '^\s*Outils\s*$', 'body');
  expect('tools home: Outils after another section shows the home, not the blender', '/tools/', await reach(tab, '/tools/'));
  expect('tools home: the home shows no tool pane after another section', true, await tab.run(() => !document.querySelector('.bc-tools--pane') && !!document.querySelector('.bc-tools--content')));
  await settled(tab, 'tools home: home after another section', { split: true });

  // 222: a tool, then Outils again.
  await tapText(tab, '^\s*Désaturation', '.bc-tools');
  expect('tools home: the desaturation opens in the pane', true, await paneOf(tab, 'desaturation'));
  await tapText(tab, '^\s*Outils\s*$', 'body');
  expect('tools home: Outils again shows the home', '/tools/', await reach(tab, '/tools/'));
  expect('tools home: the home shows no tool pane after Outils again', true, await tab.run(() => !document.querySelector('.bc-tools--pane') && !!document.querySelector('.bc-tools--content')));
  await settled(tab, 'tools home: home after Outils again', { split: true });
}
