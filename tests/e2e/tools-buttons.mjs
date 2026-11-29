// SPDX-License-Identifier: GPL-2.0
// Desktop Outils buttons (report 217), run by tests/e2e/navigation.mjs (`--tools-buttons-only`).
/**
 * Report 217, desktop: « Préparer ce mélange » of the best mix fits its content instead of the pane's width.
 * @param {object} h the harness of navigation.mjs
 */
export async function desktopBestMixButtonFlows(h) {
  const { openTab, sleep, tapText, expect } = h;
  console.log('Desktop, 1400x900: the best mix button fits its content');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await sleep(1500);
  await tapText(tab, '^\\s*Outils\\s*$', 'body');
  await sleep(800);
  await tapText(tab, 'Meilleur mélange', 'body');
  for (let i = 0; i < 50 && !(await tab.run(() => !!document.querySelector('.bc-desktop-best-mix--prepare'))); i++) await sleep(100);
  const read = await tab.run(() => {
    const b = document.querySelector('.bc-desktop-best-mix--prepare').getBoundingClientRect();
    const p = document.querySelector('.bc-desktop-best-mix--advised').getBoundingClientRect();
    return { button: Math.round(b.width), parent: Math.round(p.width) };
  });
  console.log('  widths', JSON.stringify(read));
  expect('best mix: the prepare button fits its content', { narrow: true }, { narrow: read.button < read.parent / 2 });
}
