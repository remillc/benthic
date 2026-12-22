// @ts-check
// The menu bar of the desktop app on Windows and Linux (task 2026-12-14-597; docs/mockups/bureau-menus.dc.html and
// bureau-menus-btplus.dc.html): its menus, what each item can do now, and the keys. Pure, so that node:test reads it; the Mac's
// bar is desktop/menu.cjs and components/MenuBar.svelte draws this one. Below 1200 px the logbook is the tablet's, without the
// selection or search field of the table: those items stay, dimmed. Importer, Exporter and Imprimer work at every width (task
// 2026-12-18-621); « Colonnes » only applies to the table, so below 1200 px it is left out, with its separator.

/**
 * @typedef {{ command: string, label: string, keys?: string, disabled?: boolean, items?: Item[] }} Item
 * @typedef {{ key: string, label: string, wide?: boolean, items: (Item|null)[] }} Menu `null`: a separator
 * @typedef {Object} MenuState
 * @property {boolean} documents the logbook is a document (Benthic Desktop): save, open, close
 * @property {boolean} profile « Mon profil de plongeur » (Benthic+)
 * @property {boolean} logbook a logbook is shown
 * @property {boolean} [canOpen] another logbook can be opened (default: `documents`)
 * @property {boolean} readOnly
 * @property {boolean} wide the desktop layout (1200 px)
 * @property {boolean} blocked a dialog or a screen over the section is open
 * @property {string} section the section shown
 * @property {number} selected dives selected in the table
 * @property {boolean} mergeable they can be merged
 * @property {boolean} typing the focus was in a text field when the menu opened
 * @property {{ id: string, name: string }[]} recents
 */

/** @param {MenuState} s @param {(key: string) => string} t @returns {Menu[]} */
export function menuBar(s, t) {
  const m = (/** @type {string} */ key) => t(`desktop.macMenu.${key}`);
  const b = (/** @type {string} */ key) => t(`desktop.menuBar.${key}`);
  const l = (/** @type {string} */ key) => t(`desktopLogbooks.menu.${key}`);
  /** @param {string} command @param {string} label @param {string} [keys] @param {boolean} [on] @returns {Item} */
  const item = (command, label, keys = '', on = true) => ({ command, label, ...(keys ? { keys } : {}), disabled: !on });
  const free = !s.blocked;
  const table = free && s.logbook && s.wide;
  const write = !s.readOnly;
  const inTable = table && s.section === 'logbook';
  const inSites = free && s.logbook && s.wide && s.section === 'sites';
  const dives = inTable && s.selected > 0;
  const file = free && s.logbook;
  const canOpen = free && (s.canOpen ?? s.documents);

  /** @type {(Item|null)[]} */
  const documents = [
    item('newLogbook', l('newDocument'), 'Ctrl+Shift+N', canOpen && s.documents),
    item('openLogbook', l('open'), 'Ctrl+O', canOpen),
    { ...item('', l('openRecent'), '', canOpen && s.recents.length > 0), items: s.recents.map((r) => item(`openRecent:${r.id}`, r.name)) },
    null,
    item('save', l('save'), 'Ctrl+S', free && s.logbook && write),
    item('saveAs', l('saveAs'), 'Ctrl+Shift+S', free && s.logbook),
    item('closeLogbook', l('closeLogbook'), 'Ctrl+W', free && s.logbook),
    null,
  ];

  return [
    {
      key: 'file',
      label: b('file'),
      wide: true,
      items: [
        ...(s.documents ? documents : []),
        item('new', m('newDive'), 'Ctrl+N', free && s.logbook && write),
        item('import', m('import'), 'Ctrl+I', file && write),
        item('export', m('export'), 'Ctrl+Shift+E', file),
        null,
        item('print', m('print'), 'Ctrl+P', file),
        null,
        item('settings', m('settings'), 'Ctrl+,', free),
        null,
        item('quit', b('quit'), 'Ctrl+Q'),
      ],
    },
    {
      key: 'edit',
      label: m('edit'),
      items: [
        item('undo', b('undo'), 'Ctrl+Z', s.typing || (free && s.logbook && s.wide && write)),
        item('redo', m('redo'), 'Ctrl+Shift+Z', s.typing || (free && s.logbook && s.wide && write)),
        null,
        item('cut', m('cut'), 'Ctrl+X', s.typing),
        item('copy', m('copy'), 'Ctrl+C', s.typing || dives),
        item('paste', b('paste'), 'Ctrl+V', s.typing || (inTable && write)),
        item('selectAll', m('selectAll'), 'Ctrl+A', s.typing || inTable),
        item('delete', m('delete'), 'Delete', s.typing || (dives && write)),
        null,
        item('find', m('find'), 'Ctrl+F', inTable || inSites),
      ],
    },
    {
      key: 'view',
      label: b('view'),
      items: [
        item('section:logbook', m('logbook'), 'Ctrl+1', free && s.logbook),
        item('section:sites', m('sites'), 'Ctrl+2', free && s.logbook),
        ...(s.profile ? [item('section:profile', b('profile'), 'Ctrl+Shift+P', free && s.logbook)] : []),
        item('section:statistics', m('statistics'), 'Ctrl+3', free && s.logbook),
        item('section:tools', m('tools'), 'Ctrl+4', free && s.logbook),
        null,
        ...(s.wide ? [item('columns', m('columns'), '', table), null] : []),
        item('text:bigger', m('textBigger'), 'Ctrl++'),
        item('text:smaller', m('textSmaller'), 'Ctrl+-'),
        item('text:actual', m('textActual'), 'Ctrl+0'),
        null,
        item('fullScreen', m('fullScreen'), 'F11'),
      ],
    },
    {
      key: 'dive',
      label: m('dive'),
      items: [
        item('edit', m('editDive'), 'Ctrl+E', dives && write),
        item('merge', m('merge'), '', dives && write && s.mergeable),
        // The core has no such function yet.
        item('split', m('split'), '', false),
        item('addToTrip', m('addToTrip'), '', dives && write),
      ],
    },
    { key: 'help', label: m('help'), items: [item('about', m('helpAbout'), '', free)] },
  ];
}

/** The keys as the language writes them: « Ctrl+Maj+S », « Strg+Umschalt+S ». @param {string} keys @param {(key: string) => string} t */
export const keysText = (keys, t) => keys.replace('Ctrl', t('desktop.menuBar.ctrl')).replace('Shift', t('desktop.menuBar.shift')).replace(/^Delete$/, t('desktop.menuBar.deleteKey'));

/**
 * The command of a key that no page handles itself. The others (Ctrl+N, Ctrl+E, Ctrl+Z, Ctrl+C, Ctrl+F…) belong to the section shown.
 * @param {{ key: string, code?: string, ctrlKey: boolean, shiftKey: boolean, altKey: boolean, metaKey: boolean }} e @param {{ documents: boolean, profile: boolean }} offers
 */
export function menuKey(e, { documents, profile }) {
  if (e.altKey || e.metaKey) return '';
  if (e.key === 'F11' && !e.ctrlKey && !e.shiftKey) return 'fullScreen';
  if (!e.ctrlKey) return '';
  const key = e.key.toLowerCase();
  if (e.shiftKey) {
    if (key === 'p') return profile ? 'section:profile' : '';
    if (key === 'e') return 'export';
    if (!documents) return '';
    return key === 's' ? 'saveAs' : key === 'n' ? 'newLogbook' : '';
  }
  // The key itself on keyboards whose digits need Shift.
  const digit = /^Digit([1-4])$/.exec(e.code ?? '')?.[1] ?? key;
  const section = { 1: 'logbook', 2: 'sites', 3: 'statistics', 4: 'tools' }[digit];
  if (section) return `section:${section}`;
  if (key === 'q') return 'quit';
  if (key === 'p') return 'print';
  if (key === 'i') return 'import';
  if (!documents) return '';
  return key === 'o' ? 'openLogbook' : key === 's' ? 'save' : key === 'w' ? 'closeLogbook' : '';
}

/** A letter without its accent, in lower case. @param {string} c */
const plain = (c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The letter that Alt opens each menu with: the first of its name no menu before it has. @param {string[]} labels
 * @returns {{ at: number, letter: string }[]} where it is in the name (-1: none left)
 */
export function menuLetters(labels) {
  /** @type {Set<string>} */
  const taken = new Set();
  return labels.map((label) => {
    const at = [...label].findIndex((c) => /\p{L}/u.test(c) && !taken.has(plain(c)));
    const letter = at < 0 ? '' : plain([...label][at]);
    if (letter) taken.add(letter);
    return { at, letter };
  });
}

/** The next item that starts with the letter typed in an open menu, round the end; -1: none. @param {(Item|null)[]} items @param {number} at @param {string} letter */
export function letterItem(items, at, letter) {
  for (let i = 1; i <= items.length; i++) {
    const next = (at + i + items.length) % items.length;
    const item = items[next];
    if (item && !item.disabled && plain(item.label.charAt(0)) === plain(letter)) return next;
  }
  return -1;
}

/** The item of a command, wherever it is. @param {Menu[]} menus @param {string} command @returns {Item|undefined} */
export function findItem(menus, command) {
  for (const menu of menus) {
    for (const item of menu.items) {
      if (item?.command === command) return item;
      const sub = item?.items?.find((i) => i.command === command);
      if (sub) return sub;
    }
  }
  return undefined;
}

/** The next item the arrows can reach, round the ends. @param {(Item|null)[]} items @param {number} at -1: none yet @param {1|-1} step */
export function nextItem(items, at, step) {
  for (let i = 1; i <= items.length; i++) {
    const next = (((at < 0 && step < 0 ? 0 : at) + step * i) % items.length + items.length) % items.length;
    if (items[next] && !items[next]?.disabled) return next;
  }
  return -1;
}
