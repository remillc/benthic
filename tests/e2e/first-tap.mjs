// SPDX-License-Identifier: GPL-2.0
// « Parfois le premier clic ne fait rien » (Christian, 21 December 2026): every way a tap on a button was lost, with real
// touches (run by tests/e2e/navigation.mjs, `--first-tap-only`), on the phone and the tablet in the Material look. A button
// put over the app counts its clicks; each line of TAPS is one tap and the clicks it must give.
//
//   - The finger slides a little. An Android WebView gives no click once the finger has moved about 8 px (measured on the
//     tablet: a click at 6 px, none at 9 px); headless Chrome is more patient (15 px). The page is opened with a switch that
//     holds back the browser's own click (`__noBrowserClick`, set before the app's listeners exist), as the WebView does:
//     the app then clicks by itself (lib/tap.js), but not after a scroll, a long press or a slide that went further.
//   - Framework7 drops a click on another element than the one the last touch began on: a label drawn again under the finger,
//     and a mouse click after a touch that scrolled, were lost. A click on another control (something opened under the
//     finger) is still dropped.
//   - The backdrop of a dialog that has just closed took the touches of the whole screen for 400 ms (theme.css). The
//     dialog itself, while it fades, still takes the touches on it: a second tap on its button does not reach what is under.
//   - The navigation entries (bottom bar, rail) follow the same rule as every button.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Before the app starts: the browser's own clicks are held back while `__noBrowserClick` is set. */
const HOLD_CLICKS = `window.addEventListener('click', (e) => { if (window.__noBrowserClick && e.isTrusted) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);`;

/** In the page: the counting button (an icon and a label, as the app's buttons) inside a box that can scroll, above where a dialog shows. */
function addButton() {
  const box = document.createElement('div');
  box.id = 'tap-box';
  box.style.cssText = 'position:fixed;left:60px;top:150px;width:240px;height:120px;z-index:12000;overflow:auto;background:#fff;';
  box.innerHTML =
    '<div style="height:400px;padding-top:36px"><button type="button" id="tap-button" style="display:flex;align-items:center;width:200px;height:48px;margin-left:20px;padding:0 16px">' +
    '<svg width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24"/></svg><span id="tap-label" style="display:block;width:100px;height:24px">Label</span></button></div>';
  document.body.append(box);
  window.__taps = 0;
  box.querySelector('button').addEventListener('click', () => window.__taps++);
  const r = document.getElementById('tap-label').getBoundingClientRect();
  return { x: r.left + 20, y: r.top + r.height / 2 };
}

/** @param {object} h the harness of navigation.mjs */
export async function firstTapFlows(h) {
  const { openTab, expect } = h;
  for (const [device, width, height, mobile] of [['phone', 390, 844, true], ['tablet', 1280, 800, false]]) {
    console.log(`${device}, ${width}x${height}: a tap on a button is a click`);
    const tab = await openTab(width, height, mobile, false, false, { initScript: HOLD_CLICKS });
    await sleep(800);
    const at = await tab.run(addButton);
    const down = (x = at.x, y = at.y) => tab.touch('touchStart', x, y);
    const up = () => tab.touch('touchEnd');
    /** A touch that slides `px` to the right in three steps, held `hold` ms. */
    const slide = async (px, hold = 30) => {
      await down();
      await sleep(hold);
      for (let i = 1; i <= 3 && px; i++) {
        await tab.touch('touchMove', at.x + (px * i) / 3, at.y);
        await sleep(16);
      }
      await up();
    };
    const hold = (on) => tab.run((on) => { window.__noBrowserClick = on; }, on);
    /** Each tap: its name, whether the browser's click is held back, what the finger does, the clicks expected. */
    const TAPS = [
      ['a steady tap', false, () => slide(0), 1],
      ['a tap that slides 10 px', false, () => slide(10), 1],
      ['a steady tap the browser gives no click for', true, () => slide(0), 1],
      ['a tap that slides 10 px, no click from the browser', true, () => slide(10), 1],
      ['a slide of 30 px is not a tap', true, () => slide(30), 0],
      ['a long press is not a tap', true, () => slide(0, 600), 0],
      ['a touch that scrolled is not a tap', true, async () => {
        await down();
        await tab.run(() => { document.getElementById('tap-box').scrollTop = 4; });
        await sleep(60);
        await up();
        await sleep(300);
        await tab.run(() => { document.getElementById('tap-box').scrollTop = 0; });
      }, 0],
      ['a touch that stops a scroll still gliding is not a tap', true, async () => {
        await tab.run(() => { document.getElementById('tap-box').scrollTop = 4; });
        await sleep(50);
        await tab.run(() => { document.getElementById('tap-box').scrollTop = 0; });
        await sleep(50);
        await slide(0);
      }, 0],
      ['a tap whose finger a second finger joins is not a tap', true, async () => {
        await down();
        await tab.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y, id: 0 }, { x: at.x + 60, y: at.y, id: 1 }] });
        await sleep(30);
        await up();
      }, 0],
      ['the label is drawn again under the finger', false, async () => {
        await tab.run(() => document.getElementById('tap-button').addEventListener('touchstart', () => {
          const label = document.getElementById('tap-label');
          label.replaceWith(label.cloneNode(true));
        }, { once: true, passive: true }));
        await slide(0);
      }, 1],
      ['another control opens under the finger: its click is dropped', false, async () => {
        await tab.run(() => document.getElementById('tap-button').addEventListener('touchend', () => {
          const over = document.createElement('button');
          over.id = 'tap-over';
          over.style.cssText = 'position:fixed;inset:0;z-index:12001;opacity:0';
          over.addEventListener('click', () => (window.__taps += 10));
          document.body.append(over);
        }, { once: true, passive: true }));
        await slide(0);
        await sleep(300);
        await tab.run(() => document.getElementById('tap-over')?.remove());
      }, 0],
      ['a mouse click after a touch that scrolled the page', false, async () => {
        const mid = { x: Math.round(width / 2), y: 560 };
        await tab.touch('touchStart', mid.x, mid.y);
        for (let i = 1; i <= 6; i++) {
          await tab.touch('touchMove', mid.x, mid.y - i * 20);
          await sleep(16);
        }
        await up();
        await sleep(500);
        const p = { x: at.x, y: at.y, button: 'left', clickCount: 1, pointerType: 'mouse' };
        await tab.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p });
        await tab.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p });
      }, 1],
      ['a tap 150 ms after a dialog closed', false, async () => {
        await tab.run(() => { document.getElementById('view-logbook').f7View.app.dialog.alert('Test'); });
        await sleep(700);
        const ok = await tab.run(() => { const r = document.querySelector('.dialog.modal-in .dialog-button').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        await tab.tapAt(ok.x, ok.y);
        await sleep(150);
        await slide(0);
      }, 1],
    ];
    for (const [name, held, run, clicks] of TAPS) {
      await tab.run(() => { window.__taps = 0; });
      await hold(held);
      await run();
      await sleep(600);
      await hold(false);
      expect(`${device}: ${name}`, { clicks }, { clicks: await tab.run(() => window.__taps) });
    }
    await tab.run(() => document.getElementById('tap-box').remove());

    // The app's own navigation entries: a tap that slides 10 px, without a click from the browser, changes the section.
    const entry = await tab.run(() => {
      const el = [...document.querySelectorAll('.bc-navigation-bar--item, .bc-nav-rail--item')].find((a) => a.getClientRects().length && a.getAttribute('href') === '#sites');
      const r = el?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    });
    if (!entry) throw new Error(`${device}: no « Sites » entry in the navigation`);
    await hold(true);
    await tab.touch('touchStart', entry.x, entry.y);
    await sleep(30);
    await tab.touch('touchMove', entry.x + 5, entry.y + 2);
    await sleep(16);
    await tab.touch('touchMove', entry.x + 10, entry.y + 3);
    await sleep(16);
    await up();
    await sleep(900);
    await hold(false);
    expect(`${device}: a sliding tap on « Sites » opens the section`, { sites: true }, { sites: await tab.run(() => !!document.querySelector('#view-sites.tab-active')) });
  }
}
