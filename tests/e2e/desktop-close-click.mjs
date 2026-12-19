// SPDX-License-Identifier: GPL-2.0
// One click of the mouse closes every dialog of the desktop app (Christian, 19 December 2026: on the Mac, the « × » of
// « À propos » took two clicks). Each dialog is opened, then its « × », « Fermer » or « Annuler » gets one press and one release
// of the left button at its centre (CDP Input.dispatchMouseEvent: the browser's own mouse, no touch, no element.click()), and
// the dialog must be gone. The over-pages of the wide layout (« Nouvelle plongée », the filter…) count as dialogs: their « × » too. The wide layout, as the Mac (its window strip) and as Windows.
//
//   node tests/e2e/desktop-close-click.mjs          (the same setting up as tests/e2e/navigation.mjs: CHROME, BENTHIC_HOST)
const { openPlusTab, sleep, cleanup } = await import('./navigation.mjs');

const over = (p) => `import('/src/lib/navigation.svelte.js').then((m) => { m.openOver('${p}'); return 1; })`;
const nav = (change) => `import('/src/lib/navigation.svelte.js').then((m) => { ${change}; return 1; })`;
const show = (section) => `[...document.querySelectorAll('a[href="#${section}"]')].filter((e) => e.getClientRects().length).slice(0, 1).map((e) => (e.click(), 1))[0] ?? 0`;

/** The dialogs, how each opens, and which of its controls closes it. */
const DIALOGS = [
  { name: 'about ×', open: [nav('m.openAbout()')], close: '.bc-about-card--x' },
  { name: 'about Fermer', open: [nav('m.openAbout()')], close: '.bc-about-card--close' },
  { name: 'new-dive', open: [over('/dives/new')], top: '.page-current.bc-new-dive' },
  { name: 'download', open: [over('/download')], top: '.page-current.bc-download' },
  { name: 'edit-dive', open: [over('/dives/5/edit')] },
  { name: 'filter', open: [over('/filter')], top: '.page-current.bc-filter' },
  { name: 'new-site', open: [over('/sites/new')], top: '.page-current.bc-site-edit' },
  { name: 'new-statistic', open: [show('statistics'), over('/statistics/new')] },
  { name: 'import', open: [over('/account/import')], top: '.page-current.bc-bring-logbook' },
  // Benthic+'s account menu has no « × »: a click beside it closes it.
  { name: 'account-sheet', open: [nav('m.navigation.accountOpen = true')], top: '.bc-desktop-account', outside: { x: 1100, y: 450 } },
  { name: 'manage-account', open: [nav('m.openManageAccount()')] },
  { name: 'backup', open: [nav('m.openBackup()')] },
];

/** Runs in the page: what lies on top (the last open modal), and its closing control. */
function topModal(given) {
  const visible = (e) => e.getClientRects().length && e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const modals = [...document.querySelectorAll(given.top ?? '.popup.modal-in, .sheet-modal.modal-in, .bc-md3-dialog, .dialog.modal-in, .bc-desktop-account')].filter(visible);
  const modal = modals.at(-1);
  if (!modal) return null;
  const words = /^(fermer|close|annuler|cancel|retour|back|×)$/i;
  if (given.outside) {
    modal.setAttribute('data-bc-close-probe', '');
    return { modal: modal.className.toString().split(' ')[0], control: 'a click beside it', ...given.outside };
  }
  const controls = [...modal.querySelectorAll('button, a, [role=button]')].filter(visible);
  const control =
    (given.close && controls.find((e) => e.matches(given.close))) ||
    controls.find((e) => e.matches('.popup-close, .sheet-close, .bc-desktop-account--close')) ||
    controls.find((e) => words.test((e.getAttribute('aria-label') || e.textContent || '').trim()));
  if (!control) return { modal: modal.className.toString().slice(0, 60), control: null };
  control.setAttribute('data-bc-close-probe', '');
  const r = control.getBoundingClientRect();
  return { modal: modal.className.toString().split(' ')[0], control: `${control.tagName.toLowerCase()}.${control.className.toString().split(' ')[0]} « ${(control.getAttribute('aria-label') || control.textContent).trim().slice(0, 20)} »`, x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

let failures = 0;
let checks = 0;
for (const platform of ['darwin', 'win32']) {
  const tab = await openPlusTab(1440, 900, false, false, true, { theme: 'md', scale: 1, platform, mouse: true });
  try {
    for (const dialog of DIALOGS) {
      for (const step of dialog.open) {
        await tab.run(new Function(`return (async () => (${step}))()`));
        await sleep(1200);
      }
      const before = await tab.run(topModal, dialog);
      checks++;
      if (!before?.control) {
        failures++;
        console.log(`  FAIL ${platform} ${dialog.name}: ${before ? `no closing control in ${before.modal}` : 'nothing opened'}`);
        await tab.run(() => import('/src/lib/back-button.js').then((m) => m.handleBack?.()).catch(() => {}));
        await sleep(800);
        continue;
      }
      await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: before.x, y: before.y, button: 'none' });
      await sleep(150);
      await tab.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: before.x, y: before.y, button: 'left', buttons: 1, clickCount: 1 });
      await sleep(60);
      await tab.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: before.x, y: before.y, button: 'left', buttons: 0, clickCount: 1 });
      await sleep(1200);
      const gone = await tab.run(() => !document.querySelector('[data-bc-close-probe]')?.isConnected || !document.querySelector('[data-bc-close-probe]').getClientRects().length || !!document.querySelector('[data-bc-close-probe]').closest('.modal-out, [inert], [aria-hidden=true]'));
      if (!gone) failures++;
      console.log(`  ${gone ? 'ok  ' : 'FAIL'} ${platform} ${dialog.name}: ${before.control} in ${before.modal}`);
      // Whatever stayed open is closed before the next one.
      for (let i = 0; i < 3 && (await tab.run(topModal, dialog)); i++) {
        await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(800);
      }
      await tab.run(new Function(`return (async () => (${show('logbook')}))()`));
      await sleep(800);
    }
  } finally {
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
}
console.log(`\n${checks - failures} of ${checks} passed`);
cleanup();
setTimeout(() => process.exit(failures ? 1 : 0), 300);
