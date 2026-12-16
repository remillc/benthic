// SPDX-License-Identifier: GPL-2.0
// Access to the diver's files in the Mac App Store build (tasks 2026-12-12-584 and 2026-12-14-596). In the App Sandbox the app only
// reaches a file the diver chose in a system dialog, and only until the app quits: to reopen it at the next start
// it keeps a security-scoped bookmark of the file (Electron: `securityScopedBookmarks` on the dialogs,
// `app.startAccessingSecurityScopedResource`). Everywhere else (`process.mas` is not set) this module does
// nothing: `enabled` is false, every call answers as if the files were reachable, and no bookmark is written.
// Electron's `app` is passed in, so that tests/desktop/mas-access.test.mjs runs it with a fake one.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const STORE_FILE = 'bookmarks.json';

/**
 * @param {object} options
 * @param {{ startAccessingSecurityScopedResource?: (bookmark: string) => (() => void) }} options.app
 * @param {string} options.userData where bookmarks.json lives (a bookmark is not a secret: it only works for this app)
 * @param {boolean} [options.enabled] the Mac App Store build (`process.mas`)
 */
function createMasAccess({ app, userData, enabled = false }) {
  const file = path.join(userData, STORE_FILE);
  /** @type {Map<string, () => void>} document id -> the function that ends the access */
  const open = new Map();

  /** @returns {Record<string, string>} document id -> bookmark (base64) */
  function read() {
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch {
      return {};
    }
  }

  /** @param {Record<string, string>} data */
  function write(data) {
    fs.mkdirSync(userData, { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  }

  return {
    enabled,

    /** The dialogs' extra option: ask for a bookmark of what the diver picks. */
    dialogOptions: () => (enabled ? { securityScopedBookmarks: true } : {}),

    /**
     * Keeps the bookmark a dialog gave for a logbook. The dialog's own access lasts until the app quits, so the
     * file is reachable now; the bookmark brings it back at the next start.
     * @param {string} id @param {string|undefined} bookmark
     */
    remember(id, bookmark) {
      if (!enabled || typeof bookmark !== 'string' || !bookmark) return false;
      this.end(id); // an older, stale access is replaced by the one of the new bookmark
      write({ ...read(), [id]: bookmark });
      return true;
    },

    /** A logbook that is no longer in the recent list needs no bookmark. @param {string} id */
    forget(id) {
      if (!enabled) return;
      this.end(id);
      const data = read();
      if (id in data) {
        delete data[id];
        write(data);
      }
    },

    /**
     * The document's file was renamed, and its id with it: the bookmark follows the file (the system resolves it to the new name).
     * @param {string} from @param {string} to
     */
    rename(from, to) {
      if (!enabled || from === to) return;
      const data = read();
      if (from in data) {
        data[to] = data[from];
        delete data[from];
        write(data);
      }
      const stop = open.get(from);
      if (stop) {
        open.delete(from);
        open.set(to, stop);
      }
    },

    /**
     * Opens the access to a logbook's file with its bookmark (before the file is read or written). Resolves true
     * when the file can be read after that. A file chosen through the system (a double click, « Open with ») has no
     * bookmark but is reachable for this session: the file is simply tried.
     * @param {string} id @param {string} location the file path
     */
    begin(id, location) {
      if (!enabled) return true;
      if (!open.has(id)) {
        const bookmark = read()[id];
        if (bookmark && typeof app.startAccessingSecurityScopedResource === 'function') {
          try {
            open.set(id, app.startAccessingSecurityScopedResource(bookmark));
          } catch {
            // A bookmark the system refuses: the file is tried as it is, and the diver asked if it fails.
          }
        }
      }
      return this.reachable(location);
    },

    /** Gives the access back (the window closed). @param {string} id */
    end(id) {
      const stop = open.get(id);
      if (!stop) return;
      open.delete(id);
      try {
        stop();
      } catch {
        // Already ended.
      }
    },

    /** Ends every access (the app quits). */
    endAll() {
      for (const id of [...open.keys()]) this.end(id);
    },

    /** The file can be read now. @param {string} location */
    reachable(location) {
      if (!enabled) return fs.existsSync(location);
      try {
        fs.accessSync(location, fs.constants.R_OK);
        return true;
      } catch {
        return false;
      }
    },

    /** The ids that have a bookmark. */
    ids: () => (enabled ? Object.keys(read()) : []),

    /** For tests: the ids with an open access. */
    openIds: () => [...open.keys()],
  };
}

module.exports = { createMasAccess };
