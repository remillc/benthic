// SPDX-License-Identifier: GPL-2.0
// One optional suit and any number of undergarments per dive (task 2026-12-02-476), run by tests/e2e/navigation.mjs
// (`--dive-suit-only`), on the five looks: iPhone, Android phone, Android tablet, iPad and the desktop. In the dive's
// Équipement, « Protection thermique » has no « Combinaison | Étanche » choice; the suit is one row with a ✕ (iPhone and iPad: a red ⊖),
// « + Ajouter » only while there is none; with Benthic+, the undergarments are rows, several can be added and removed, they
// stay after the page is read again, and a record written before the list (one undergarment) shows one row. With
// BC_SHOTS=<folder> each look is saved as a screenshot.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function diveSuitFlows(h) {
  const { openTab, closeOtherTabs, sleep, shot, expect } = h;

  /** Polls the page until `check` is true. @param {any} tab @param {(a?: any) => boolean} check */
  const waitFor = async (tab, check, arg) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };

  /** What « Protection thermique » shows: its two parts, their rows and their « Ajouter ». */
  const read = () => {
    const visible = (/** @type {Element} */ x) => x.getBoundingClientRect().width > 0;
    const part = (/** @type {string} */ name) => {
      const el = [...document.querySelectorAll(`.bc-dive-worn-rows[data-field="${name}"]`)].find(visible);
      if (!el) return null;
      const ios = el.classList.contains('bc-dive-worn-rows--ios');
      const rows = ios
        ? [...el.querySelectorAll('.bc-dive-worn-rows--row:not(.bc-dive-worn-rows--add-row):not(.bc-dive-worn-rows--none)')]
        : [...el.querySelectorAll('.bc-desktop-other-gear--tile')];
      return {
        ios,
        label: el.querySelector('.bc-dive-worn-rows--label')?.textContent?.trim() ?? '',
        rows: rows.map((r) => (r.querySelector('.bc-dive-worn-rows--name, .bc-desktop-other-gear--name')?.textContent ?? '').trim()).join(' | '),
        count: rows.length,
        removes: rows.filter((r) => r.querySelector(ios ? '.bc-dive-worn-rows--minus' : '.bc-desktop-other-gear--remove')).length,
        icons: rows.filter((r) => r.querySelector('.bc-desktop-other-gear--icon svg')).length,
        add: !!el.querySelector(ios ? '.bc-dive-worn-rows--add-row' : '.bc-dive-worn-rows--add'),
        addText: (el.querySelector('.bc-dive-worn-rows--add-row')?.textContent ?? '').trim(),
      };
    };
    return {
      protection: [...document.querySelectorAll('[data-field="protection"]')].some(visible) || !![...document.querySelectorAll('[data-card="protection"] .bc-button-group')].find(visible),
      suit: part('suit'),
      undersuits: part('undersuits'),
    };
  };

  /** Clicks the « Ajouter » of a part (the label's button, or the iPad's last row). */
  const add = (name) => {
    const el = [...document.querySelectorAll(`.bc-dive-worn-rows[data-field="${name}"]`)].find((x) => x.getBoundingClientRect().width > 0);
    /** @type {HTMLElement|null|undefined} */ (el?.querySelector('.bc-dive-worn-rows--add, .bc-dive-worn-rows--add-row'))?.click();
    return 1;
  };
  /** Clicks the ✕ (or ⊖) of the row of that name in a part. */
  const remove = ([name, row]) => {
    const el = [...document.querySelectorAll(`.bc-dive-worn-rows[data-field="${name}"]`)].find((x) => x.getBoundingClientRect().width > 0);
    const rows = [...(el?.querySelectorAll('.bc-desktop-other-gear--tile, .bc-dive-worn-rows--row') ?? [])];
    const target = rows.find((r) => (r.querySelector('.bc-dive-worn-rows--name, .bc-desktop-other-gear--name')?.textContent ?? '').trim() === row);
    /** @type {HTMLElement|null|undefined} */ (target?.querySelector('.bc-desktop-other-gear--remove, .bc-dive-worn-rows--minus'))?.click();
    return target ? 1 : 0;
  };
  const sheetOpen = () => !!document.querySelector('.bc-detail-sheet--list');

  /** Opens the dive and its Équipement, as Benthic+, with three undergarments in the inventory; gives their ids and names. */
  const open = async (tab, mobile, phone, tag) => {
    await waitFor(tab, () => !!document.querySelector('a[href^="/dives/"], .bc-dive-detail [role="tab"]'));
    await sleep(1200);
    await tab.run(async () => {
      await import('/src/lib/benthic-plus-state.svelte.js');
      window.__benthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' });
      return 1;
    });
    await sleep(1200);
    if (phone) {
      await tab.run(() => ([...document.querySelectorAll('#view-logbook a[href^="/dives/"]')].find((a) => a.getBoundingClientRect().top > 60 && a.getBoundingClientRect().width > 0)?.click(), 1));
    }
    await waitFor(tab, () => [...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].some((x) => x.getBoundingClientRect().width > 0));
    await sleep(800);
    const pieces = await tab.run(async (t) => {
      const { change, gear } = await import('/src/lib/inventory.svelte.js');
      const names = [`Arctic ${t}`, `Xerotherm ${t}`, `Chauffant ${t}`];
      const ids = [];
      for (const [i, name] of names.entries()) {
        const have = gear.pieces.find((g) => g.name === name && !g.retired);
        ids.push(have ? have.id : (await change((inv) => inv.saveGear({ type: i === 2 ? 'heatedUndersuit' : 'undersuit', name }))).id);
      }
      return { ids, names };
    }, tag);
    await tab.run(() => ([...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].find((x) => x.getBoundingClientRect().width > 0)?.click(), 1));
    await waitFor(tab, () => [...document.querySelectorAll('.bc-dive-worn-rows[data-field="undersuits"]')].some((x) => x.getBoundingClientRect().width > 0));
    await sleep(600);
    await tab.run(() => ([...document.querySelectorAll('[data-card="protection"]')].find((x) => x.getBoundingClientRect().width > 0)?.scrollIntoView({ block: 'center' }), 1));
    await sleep(400);
    return pieces;
  };

  for (const [name, width, height, mobile, desktop, theme, phone] of [
    ['iPhone', 390, 844, true, false, 'ios', true],
    ['Android phone', 390, 844, true, false, 'md', true],
    ['Android tablet', 1280, 800, true, false, 'md', false],
    ['iPad', 1180, 820, true, false, 'ios', false],
    ['desktop', 1400, 900, false, true, 'md', false],
  ]) {
    console.log(`Suit and undergarments: ${name}, ${width}x${height}`);
    const tab = await openTab(width, height, mobile, false, desktop, { theme });
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    const tag = name.replace(/\W+/g, '-').toLowerCase();
    const { ids, names } = await open(tab, mobile, phone, tag);
    const ios = name === 'iPad' || name === 'iPhone';

    let r = await tab.run(read);
    expect(`${name}: no « Combinaison | Étanche » choice; « Combinaison » and « Sous-vêtements » parts${ios ? ' as iOS rows' : ''}`, { protection: false, suitLabel: 'Combinaison', undersuitsLabel: 'Sous-vêtements', ios }, { protection: r.protection, suitLabel: r.suit?.label, undersuitsLabel: r.undersuits?.label, ios: !!r.suit?.ios && !!r.undersuits?.ios });

    // --- The suit: none, then one; « + Ajouter » only while there is none.
    if (r.suit?.count) {
      await tab.run(remove, ['suit', r.suit.rows.split(' | ')[0]]);
      await sleep(1200);
      r = await tab.run(read);
    }
    expect(`${name}: no suit, « Ajouter » shows`, { rows: 0, add: true, ...(ios ? { addText: 'Ajouter une combinaison' } : {}) }, { rows: r.suit?.count, add: r.suit?.add, ...(ios ? { addText: r.suit?.addText } : {}) });
    if (process.env.BC_SHOTS) await shot(tab, `suit-${tag}-none`);
    const suitName = `Santi ${tag}`;
    await tab.run(add, 'suit');
    await waitFor(tab, sheetOpen);
    await tab.run((v) => {
      const input = /** @type {HTMLInputElement|null} */ (document.querySelector('.bc-detail-sheet--search-input'));
      if (!input) return 0;
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return 1;
    }, suitName);
    await sleep(300);
    await tab.run(() => (/** @type {HTMLElement|null} */ (document.querySelector('.bc-detail-sheet--new'))?.click(), 1));
    await waitFor(tab, (v) => {
      const el = [...document.querySelectorAll('.bc-dive-worn-rows[data-field="suit"]')].find((x) => x.getBoundingClientRect().width > 0);
      return !!el && el.textContent.includes(v);
    }, suitName);
    await sleep(600);
    r = await tab.run(read);
    expect(`${name}: one suit, a row with ${ios ? 'its ⊖' : 'its icon and ✕'}, no « Ajouter »`, { rows: suitName, removes: 1, add: false, ...(ios ? {} : { icons: 1 }) }, { rows: r.suit?.rows, removes: r.suit?.removes, add: r.suit?.add, ...(ios ? {} : { icons: r.suit?.icons }) });

    // --- The undergarments: start from none, add three, remove the middle one.
    for (const row of r.undersuits?.count ? r.undersuits.rows.split(' | ') : []) {
      await tab.run(remove, ['undersuits', row]);
      await sleep(900);
    }
    for (const id of ids) {
      await tab.run(add, 'undersuits');
      await waitFor(tab, sheetOpen);
      await sleep(400);
      const picked = await tab.run((v) => {
        const b = /** @type {HTMLElement|null} */ (document.querySelector(`.bc-detail-sheet--row[data-value="${v}"]`));
        b?.click();
        return !!b;
      }, id);
      if (!picked) console.log(`  the picker had no row for ${id}`);
      await waitFor(tab, () => !document.querySelector('.bc-detail-sheet--list'));
      await sleep(900);
    }
    r = await tab.run(read);
    expect(`${name}: three undergarments in the order added, each with ${ios ? 'a ⊖' : 'its icon and a ✕'}; « Ajouter » stays`, { rows: names.join(' | '), removes: 3, add: true, ...(ios ? { addText: 'Ajouter un sous-vêtement' } : { icons: 3 }) }, { rows: r.undersuits?.rows, removes: r.undersuits?.removes, add: r.undersuits?.add, ...(ios ? { addText: r.undersuits?.addText } : { icons: r.undersuits?.icons }) });
    if (process.env.BC_SHOTS) await shot(tab, `suit-${tag}`);
    await tab.run(remove, ['undersuits', names[1]]);
    await sleep(1200);
    r = await tab.run(read);
    expect(`${name}: the middle one removed, the others in order`, { rows: `${names[0]} | ${names[2]}` }, { rows: r.undersuits?.rows });

    // --- Saved: the record holds the list; the page read again shows the same rows.
    const stored = await tab.run(async (want) => {
      const { inventoryApi } = await import('/src/lib/inventory.svelte.js');
      const rec = (await inventoryApi().listDiveEquipment()).find((x) => JSON.stringify(x.undersuitGearIds) === JSON.stringify(want));
      return { found: !!rec, first: rec?.undersuitGearId === want[0], protection: rec ? 'protection' in rec : false, id: rec?.id ?? '' };
    }, [ids[0], ids[2]]);
    expect(`${name}: the dive's equipment record holds both, in order (and the first as the older field)`, { found: true, first: true, protection: false }, { found: stored.found, first: stored.first, protection: stored.protection });
    await tab.run(async () => {
      const { loadInventory } = await import('/src/lib/inventory.svelte.js');
      await loadInventory();
      return 1;
    });
    await tab.run(() => ([...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="gas"]')].find((x) => x.getBoundingClientRect().width > 0)?.click(), 1));
    await sleep(700);
    await tab.run(() => ([...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].find((x) => x.getBoundingClientRect().width > 0)?.click(), 1));
    await sleep(900);
    r = await tab.run(read);
    expect(`${name}: read again, the same suit and undergarments`, { suit: suitName, rows: `${names[0]} | ${names[2]}` }, { suit: r.suit?.rows, rows: r.undersuits?.rows });

    // --- A record written before the list (one undergarment, a « protection » value): one row.
    await tab.run(async ([id, one]) => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      await change(async (inv) => {
        const rec = (await inv.listDiveEquipment()).find((x) => x.id === id);
        const { undersuitGearIds, ...old } = rec;
        await inv.store.write(`dive-equipment/${id}.json`, { ...old, undersuitGearId: one, protection: 'dry' });
      });
      return 1;
    }, [stored.id, ids[1]]);
    await sleep(900);
    r = await tab.run(read);
    expect(`${name}: an older record with one undergarment shows one row`, { rows: names[1], protection: false }, { rows: r.undersuits?.rows, protection: r.protection });

    // Leave the dive as the sample had it: no undergarment of this run.
    await tab.run(remove, ['undersuits', names[1]]);
    await sleep(900);
    tab.ws.close();
  }
}
