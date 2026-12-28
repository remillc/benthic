// SPDX-License-Identifier: GPL-2.0
// The desktop's full-screen profile, zoomed: a drag with the left button moves the time window sideways (the guide follows the
// pointer, so a press must not grab it), and with the whole dive shown it only reads the values. Run by
// tests/e2e/navigation.mjs (`--profile-mouse-pan-only`).

/** @param {object} h the harness of navigation.mjs */
export async function profileMousePanFlows(h) {
  const { openTab, sleep, expect } = h;
  console.log('Desktop, 1400x900: dragging the zoomed full-screen profile with the mouse');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md', mouse: true });
  const waitFor = async (check) => {
    for (let i = 0; i < 80; i++) {
      if (await tab.run(check).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  await waitFor(() => !!document.querySelector('.bc-desktop-logbook--row'));
  await tab.run(() => document.querySelector('.bc-desktop-logbook--row').click());
  await waitFor(() => !!document.querySelector('.bc-dive-profile--expand'));
  await sleep(500);
  await tab.run(() => document.querySelector('.bc-dive-profile--expand').click());
  await waitFor(() => !!document.querySelector('.bc-profile-fullscreen .bc-dive-profile--frame svg'));
  await sleep(800);

  /** The time window (the overview strip's two sliders, in seconds) and where the guide is drawn. */
  const state = () => tab.run(() => {
    const view = document.querySelector('.bc-profile-fullscreen');
    const [start, end] = [...view.querySelectorAll('[role="slider"]')].map((s) => Number(s.getAttribute('aria-valuenow')));
    return { start, end, guide: Number(view.querySelector('.bc-dive-profile--cursor')?.getAttribute('x1') ?? NaN) };
  });
  const mouse = (type, x, y, buttons = 0) => tab.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
  /** Presses the left button in the middle of the plot (the guide there, under the pointer) and moves 200 px left. */
  const drag = async () => {
    const at = await tab.run(() => {
      const r = document.querySelector('.bc-profile-fullscreen .bc-dive-profile--frame svg').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await mouse('mouseMoved', at.x, at.y);
    await sleep(200);
    const before = await state();
    await mouse('mousePressed', at.x, at.y, 1);
    for (let i = 1; i <= 10; i++) {
      await mouse('mouseMoved', at.x - 20 * i, at.y, 1);
      await sleep(30);
    }
    await mouse('mouseReleased', at.x - 200, at.y);
    await sleep(400);
    return { before, after: await state() };
  };

  const whole = await drag();
  expect('the whole dive shown: the drag leaves the window', { start: whole.before.start, end: whole.before.end }, whole.after);
  expect('the whole dive shown: the drag moves the guide', { moved: true }, { moved: whole.after.guide < whole.before.guide });

  for (let i = 0; i < 2; i++) {
    await tab.run(() => [...document.querySelectorAll('.bc-profile-fullscreen--zoom')][1].click());
    await sleep(300);
  }
  const zoomed = await drag();
  const span = (w) => w.end - w.start;
  expect('zoomed', { zoomed: true }, { zoomed: span(zoomed.before) < span(whole.before) });
  expect('zoomed: the drag to the left moves the window later', { later: true }, { later: zoomed.after.start > zoomed.before.start && zoomed.after.end > zoomed.before.end });
  // The two ends are rounded to the second apart.
  expect('zoomed: the drag keeps the zoom', { kept: true }, { kept: Math.abs(span(zoomed.after) - span(zoomed.before)) <= 1 });
  tab.ws.close();
}
