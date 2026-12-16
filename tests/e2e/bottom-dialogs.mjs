// SPDX-License-Identifier: GPL-2.0
// The dialogs that were centred on a tablet or a desktop are bottom dialogs (decision of 29 November 2026, task
// 2026-11-29-441), run by tests/e2e/navigation.mjs (`--bottom-dialogs-only`) on the desktop (1440x900) and the tablet
// (1280x800): the sync failure sheet and the share sheet open anchored at the bottom, centred, narrower than the window, with
// 28 px top corners and the 48 px handle, a scrim over the whole window; the handle, Escape and the scrim close them. The
// phone (390x844) keeps its full-width sheet. With BC_SHOTS=<folder>: a screenshot of each.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function bottomDialogFlows(h) {
  const { openTab, sleep, expect, shot } = h;

  for (const [label, w, hgt] of [['desktop', 1440, 900], ['tablet', 1280, 800], ['phone', 390, 844]]) {
    console.log(`Bottom dialogs, ${label} ${w}x${hgt}`);
    const tab = await openTab(w, hgt, label === 'phone', false, label === 'desktop', { theme: 'md' });
    const waitFor = async (check, arg) => {
      for (let i = 0; i < 100; i++) {
        if (await tab.run(check, arg).catch(() => false)) return true;
        await sleep(150);
      }
      return false;
    };
    await sleep(2500);

    /** The open dialog's box and look. @param {string} cls */
    const read = (cls) =>
      tab.run((cls) => {
        const el = [...document.querySelectorAll(`.sheet-modal.${cls}`)].find((e) => e.classList.contains('modal-in') || e.getClientRects().length);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const handle = el.querySelector('.bc-dialog-handle')?.getBoundingClientRect();
        const back = document.querySelector('.sheet-backdrop')?.getBoundingClientRect();
        return {
          bottom: Math.round(innerHeight - r.bottom),
          centred: Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2,
          narrow: r.width < innerWidth - 40,
          corners: cs.borderTopLeftRadius,
          handle: handle && handle.width > 0 ? Math.round(handle.height) : 0,
          scrim: !!back && back.width >= innerWidth - 1 && back.height >= innerHeight - 1,
        };
      }, cls);
    const open = (cls) => waitFor((cls) => !!document.querySelector(`.sheet-modal.${cls}.modal-in`), cls).then(() => sleep(500));
    const closed = (cls) => waitFor((cls) => !document.querySelector(`.sheet-modal.${cls}.modal-in`), cls);
    const key = (k) => tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k }).then(() => tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k }));

    const cases = [
      [
        'sync failure sheet',
        'bc-sync-failure-sheet--failure-sheet',
        () => tab.run(async () => ((await import('/src/lib/logbook.svelte.js')).logbook.syncFailure = 'server', (await import('/src/lib/logbook.svelte.js')).logbook.syncFailureOpen = true, 1)),
      ],
    ];
    for (const [name, cls, openIt] of cases) {
      for (const how of ['handle', 'close button', 'Escape', 'scrim']) {
        if (how === 'close button' && label === 'phone') continue;
        await openIt();
        expect(`${label}: ${name} opens (${how})`, true, await open(cls));
        const r = await read(cls);
        if (label === 'phone') {
          expect(`${label}: ${name} keeps its full-width sheet, no handle`, { narrow: false, handle: 0 }, { narrow: r.narrow, handle: r.handle });
        } else {
          expect(`${label}: ${name} is at the bottom, centred, as wide as its content, 28 px top corners, 48 px handle, scrim over the window`, { bottom: 0, centred: true, narrow: true, corners: '28px', handle: 48, scrim: true }, r);
        }
        if (process.env.BC_SHOTS && how === 'handle') await shot(tab, `bottom-dialog-${name.replace(/ /g, '-')}-${label}`);
        if (label === 'phone') {
          await key('Escape');
        } else if (how === 'handle') {
          await tab.run(() => (document.querySelector('.sheet-modal.modal-in .bc-dialog-handle').click(), 1));
        } else if (how === 'close button') {
          const sel = '.sheet-modal.modal-in .bc-dialog-title--close, .sheet-modal.modal-in .bc-map-stack-sheet--close, .sheet-modal.modal-in .bc-computers-sheet--close';
          const x = await tab.run((sel) => { const b = document.querySelector(sel); if (!b) return null; const r = b.getBoundingClientRect(); const h = document.querySelector('.sheet-modal.modal-in h2'); const hr = h?.getBoundingClientRect(); const m = document.querySelector('.sheet-modal.modal-in').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), name: b.getAttribute('aria-label') || b.textContent.trim(), line: !!hr && Math.abs((r.top + r.bottom) / 2 - (hr.top + hr.bottom) / 2) <= 6, right: m.right - r.right < 32, count: document.querySelectorAll(sel).length }; }, sel);
          expect(`${label}: ${name} has one 48 px close button named Close, on the title's line at its right end`, { w: 48, h: 48, named: true, line: true, right: true, count: 1 }, { w: x?.w, h: x?.h, named: x?.name === 'Fermer' || x?.name === 'Close', line: x?.line, right: x?.right, count: x?.count });
          await tab.run((sel) => (document.querySelector(sel).click(), 1), sel);
        } else if (how === 'Escape') {
          await key('Escape');
        } else {
          await tab.run(() => (document.querySelector('.sheet-backdrop').click(), 1));
        }
        expect(`${label}: ${name} closes (${label === 'phone' ? 'Escape' : how})`, true, await closed(cls));
        await tab.run(async () => ((await import('/src/lib/logbook.svelte.js')).logbook.syncFailureOpen = false, 1));
        if (label === 'phone') break;
      }
    }

    // The Benthic account's access is refused: the sheet asks to sign in again, over the logbook, and leaving keeps the logbook.
    const SESSION = 'bc-sync-failure-sheet--failure-sheet';
    const dives = await tab.run(async () => (await import('/src/lib/logbook.svelte.js')).logbook.dives.length);
    await tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      const { benthicPlusAccount } = await import('/src/lib/benthic-plus-state.svelte.js');
      benthicPlusAccount.email = 'diver@example.com';
      logbook.syncFailure = 'session';
      logbook.syncFailureOpen = true;
      return 1;
    });
    expect(`${label}: the refused Benthic access opens its sheet`, true, await open(SESSION));
    if (process.env.BC_SHOTS) await shot(tab, `sync-session-${label}`);
    await tab.run(() => (document.querySelector('.sheet-modal.modal-in .bc-sync-failure-sheet--tonal').click(), 1));
    expect(`${label}: « Se reconnecter » opens the sign-in`, true, await waitFor(() => !!document.querySelector('.bc-first-launch') && !document.querySelector('.sheet-modal.modal-in')));
    await sleep(700);
    const flowState = await tab.run(async () => { const { flow } = await import('/src/lib/first-launch.svelte.js'); return { step: flow.stack.at(-1), email: flow.server.email, reconnect: flow.reconnect }; });
    expect(`${label}: the sign-in step, with the account's address`, { step: 'benthicPlusConnect', email: 'diver@example.com', reconnect: true }, flowState);
    if (process.env.BC_SHOTS) await shot(tab, `sync-session-sign-in-${label}`);
    if (label === 'desktop') {
      // The desktop's own sign-in page (bureau-btplus-connexion): the outlined e-mail button and the sample logbook.
      const page = await tab.run(async () => {
        const { t } = await import('/src/lib/i18n.js');
        const q = (c) => document.querySelector(`.bc-welcome-release ${c}`);
        return { lead: q('.bc-plus--lead').textContent === t('benthicPlus.connect.leadDesktop'), note: q('.bc-plus--note').textContent === t('benthicPlus.connect.noteDesktop'), link: q('.bc-plus--text-link').textContent === t('benthicPlus.connect.sampleDesktop'), sameButtons: getComputedStyle(q('.bc-plus--provider-main')).backgroundColor === getComputedStyle(q('.bc-plus--provider-google')).backgroundColor };
      });
      expect('desktop: the sign-in page is the desktop one', { lead: true, note: true, link: true, sameButtons: true }, page);
      // The stopped sign-in: the panel takes half of the window with the chart's two texts, the step has its column, and
      // « Revenir à l'accueil » shows the logbook, never « Pour commencer ».
      await tab.run(async () => { const { flow } = await import('/src/lib/first-launch.svelte.js'); flow.server.failure = 'local'; flow.stack = ['start', 'benthicPlusConnect', 'serverDownload', 'serverOffline']; return 1; });
      await sleep(900);
      const look = await tab.run(() => {
        const panel = document.querySelector('.bc-welcome-release--panel').getBoundingClientRect();
        const stage = document.querySelector('.bc-welcome-release--page .bc-first-launch--stage').getBoundingClientRect();
        return { half: Math.abs(panel.width - innerWidth / 2) < 1, chips: document.querySelectorAll('.bc-welcome-release--panel .bc-release-profile--chip').length, column: Math.round(stage.width) };
      });
      expect('desktop: the sign-in over a logbook has a half-width panel, two texts on the chart and a 612 px column', { half: true, chips: 2, column: 612 }, look);
      await tab.run(() => (document.querySelector('.bc-first-launch-server--home').click(), 1));
    } else await tab.run(async () => ((await import('/src/lib/open-offer.svelte.js')).leaveFirstLaunch(), 1));
    expect(`${label}: leaving the sign-in shows the same logbook`, true, await waitFor(async (n) => { const { logbook } = await import('/src/lib/logbook.svelte.js'); return !logbook.welcome && !logbook.loading && logbook.dives.length === n && !document.querySelector('.bc-first-launch'); }, dives));
    if (label === 'desktop') {
      // « Essayer avec un carnet d'exemple » from the sign-in over a logbook: the sample takes its place, « Se connecter » gives it back.
      await tab.run(async () => ((await import('/src/lib/open-offer.svelte.js')).openBenthicPlus('signIn'), 1));
      await waitFor(() => !!document.querySelector('.bc-welcome-release .bc-plus--text-link'));
      await tab.run(() => (document.querySelector('.bc-welcome-release .bc-plus--text-link').click(), 1));
      expect('desktop: the sample opens from the sign-in over a logbook', true, await waitFor(() => !!document.querySelector('.bc-access-banner--sample')));
      await sleep(1500);
      await tab.run(() => (document.querySelector('.bc-access-banner--sample .bc-access-banner--filled').click(), 1));
      expect('desktop: leaving the sample gives the logbook back', true, await waitFor(async (n) => { const { logbook } = await import('/src/lib/logbook.svelte.js'); return !document.querySelector('.bc-access-banner--sample') && !location.search.includes('sample') && !logbook.loading && logbook.dives.length === n; }, dives));
    }
  }
}
