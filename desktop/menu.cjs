// SPDX-License-Identifier: GPL-2.0
// The macOS menu bar (task 2026-11-15-169, section 6; docs/system-design.md, section 7).
// Each item sends a command to the interface, which acts as its own shortcut does (Undo
// in a text field undoes the typing, in the logbook the last change). Windows and Linux
// have their menu bar in the page (app/src/components/MenuBar.svelte, task 2026-12-14-597).
'use strict';

/**
 * The menu bar's content (tests/desktop/menu.test.mjs reads it without Electron).
 * @param {any} texts the app's translations (app/src/i18n/<lang>.json)
 * @param {(command: string) => void} send
 * @param {{ profileAvailable?: boolean, wide?: boolean, documents?: { on: boolean, recents: { id: string, name: string }[] }, actions?: { openProfile?: () => void, closeLogbook?: () => void } }} [logbooks]
 *   what the logbook items do in the main process (one logbook since 12 December 2026); `documents`: the logbook is a document
 *   of Benthic Desktop (task 2026-12-14-596), with its own Fichier menu
 * @returns {import('electron').MenuItemConstructorOptions[]}
 */
function menuTemplate(texts, send, logbooks = {}) {
  // « Colonnes » only applies to the table of the wide layout (1200 px): in a narrower window it is left out, with its separator.
  const wide = logbooks.wide !== false;
  const m = texts.desktop.macMenu;
  const l = texts.desktopLogbooks.menu;
  const actions = logbooks.actions ?? {};
  const item = (/** @type {string} */ label, /** @type {string} */ command, /** @type {string} */ accelerator = '') => ({
    label,
    ...(accelerator ? { accelerator } : {}),
    click: () => send(command),
  });
  const closeItem = { label: l.closeLogbook, accelerator: 'Cmd+W', click: () => actions.closeLogbook?.() };
  const recents = logbooks.documents?.recents ?? [];
  const logbookItems = logbooks.documents?.on
    ? [
        item(l.newDocument, 'newLogbook', 'Shift+Cmd+N'),
        item(l.open, 'openLogbook', 'Cmd+O'),
        { label: l.openRecent, enabled: recents.length > 0, submenu: recents.map((r) => item(r.name, `openRecent:${r.id}`)) },
        { type: 'separator' },
        item(l.save, 'save', 'Cmd+S'),
        item(l.saveAs, 'saveAs', 'Shift+Cmd+S'),
        closeItem,
      ]
    : // « Renommer le carnet… » is in the logbook's ⋮ menu, not here (task 2026-12-16-611).
      [item(l.newLogbook, 'newLogbook', 'Shift+Cmd+N'), { type: 'separator' }, closeItem];
  return [
    {
      label: 'Benthic',
      submenu: [
        item(m.about, 'about'),
        { type: 'separator' },
        { label: m.profile, accelerator: 'Shift+Cmd+P', enabled: !!logbooks.profileAvailable, click: () => actions.openProfile?.() },
        item(m.settings, 'settings', 'Cmd+,'),
        { type: 'separator' },
        { role: 'services', label: m.services },
        { type: 'separator' },
        { role: 'hide', label: m.hide },
        { role: 'hideOthers', label: m.hideOthers },
        { role: 'unhide', label: m.showAll },
        { type: 'separator' },
        { role: 'quit', label: m.quit },
      ],
    },
    {
      label: m.file,
      submenu: [
        ...logbookItems,
        { type: 'separator' },
        item(m.newDive, 'new', 'Cmd+N'),
        item(m.import, 'import', 'Cmd+I'),
        item(m.export, 'export', 'Shift+Cmd+E'),
        { type: 'separator' },
        item(m.print, 'print', 'Cmd+P'),
      ],
    },
    {
      label: m.edit,
      submenu: [
        item(m.undo, 'undo', 'Cmd+Z'),
        item(m.redo, 'redo', 'Shift+Cmd+Z'),
        { type: 'separator' },
        { role: 'cut', label: m.cut },
        item(m.copy, 'copy', 'Cmd+C'),
        { role: 'paste', label: m.paste },
        item(m.selectAll, 'selectAll', 'Cmd+A'),
        item(m.delete, 'delete', 'Backspace'),
        { type: 'separator' },
        item(m.find, 'find', 'Cmd+F'),
      ],
    },
    {
      label: m.view,
      submenu: [
        item(m.logbook, 'section:logbook', 'Cmd+1'),
        item(m.sites, 'section:sites', 'Cmd+2'),
        item(m.statistics, 'section:statistics', 'Cmd+3'),
        item(m.tools, 'section:tools', 'Cmd+4'),
        { type: 'separator' },
        ...(wide ? [item(m.columns, 'columns'), { type: 'separator' }] : []),
        // « Taille du texte » (task 2026-11-15-202): the app's three sizes, not Chromium's free zoom.
        item(m.textBigger, 'text:bigger', 'Cmd+Plus'),
        item(m.textSmaller, 'text:smaller', 'Cmd+-'),
        item(m.textActual, 'text:actual', 'Cmd+0'),
        { type: 'separator' },
        { role: 'togglefullscreen', label: m.fullScreen },
      ],
    },
    {
      label: m.dive,
      submenu: [item(m.editDive, 'edit', 'Cmd+E'), item(m.merge, 'merge'), item(m.split, 'split'), item(m.addToTrip, 'addToTrip')],
    },
    // Electron's own window menu is in English only.
    {
      role: 'window',
      label: m.window,
      submenu: [{ role: 'minimize', label: m.minimize }, { role: 'zoom', label: m.zoom }, { type: 'separator' }, { role: 'front', label: m.bringAllToFront }],
    },
    // « Aide » holds « À propos » only (task 2026-12-14-594). macOS puts its search field in the menu declared as the Help
    // menu, and in one of its own choosing when none is: a hidden menu is declared instead.
    { label: m.help, submenu: [item(m.helpAbout, 'about')] },
    { role: 'help', label: 'Help', visible: false, submenu: [{ label: 'Help', visible: false }] },
  ];
}

/** @param {Parameters<typeof menuTemplate>} args @returns {import('electron').Menu} */
const buildMenu = (...args) => require('electron').Menu.buildFromTemplate(menuTemplate(...args));

module.exports = { buildMenu, menuTemplate };
