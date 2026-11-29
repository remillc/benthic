// SPDX-License-Identifier: GPL-2.0
// Outils on a tablet (reports 214 and 222), run by tests/e2e/navigation.mjs (`--tools-home-only`): choosing Outils in the
// navigation rail shows the Tools home, not the tool last used, whether the diver comes from another section or taps
// Outils again while a tool is open.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function toolsHomeFlows(h) {
  const { openTab, sleep, settled, tapText, readStack, expect } = h;
  const route = async (t) => (await t.run(readStack)).current.replace(/\?.*$/, '');
  /** Waits for the route to be `wanted` (a page loaded on demand can take a moment), at most 8 s. */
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
  expect('tools home: the blender opens', '/tools/blender', await reach(tab, '/tools/blender'));
  await tapText(tab, '^\s*Sites\s*$', 'body');
  expect('tools home: Sites opens', '/sites/', await reach(tab, '/sites/'));
  await tapText(tab, '^\s*Outils\s*$', 'body');
  expect('tools home: Outils after another section shows the home, not the blender', '/tools/', await reach(tab, '/tools/'));
  await settled(tab, 'tools home: home after another section', { split: true });

  // 222: a tool, then Outils again.
  await tapText(tab, '^\s*Désaturation', '.bc-tools');
  expect('tools home: the desaturation opens', '/tools/desaturation', await reach(tab, '/tools/desaturation'));
  await tapText(tab, '^\s*Outils\s*$', 'body');
  expect('tools home: Outils again shows the home', '/tools/', await reach(tab, '/tools/'));
  await settled(tab, 'tools home: home after Outils again', { split: true });
}
