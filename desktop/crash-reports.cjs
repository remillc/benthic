// SPDX-License-Identifier: GPL-2.0
'use strict';
// Error reports (task #102), desktop side: what the main process, the renderer and the core's helper cannot report themselves
// (a main-process exception, a renderer or helper process that died) is written to one file in the app's data folder.
// At the next launch the interface reads it (bc:crash) and sends it only with the diver's consent (task 2026-12-06-528),
// else forgets it; clearing deletes the file. Nothing leaves the device from here. Counterpart of CrashReporter.kt /
// CrashReporter.swift.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const FILE = 'crash-report.json';
const MAX_STACK = 12000;

/**
 * @param {{ dir: string, osVersion?: string, device?: string, now?: () => Date, fsImpl?: typeof fs }} options
 *   `osVersion` and `device` come from Electron (process.getSystemVersion(), the platform and architecture)
 */
function createCrashStore({ dir, osVersion = '', device = '', now = () => new Date(), fsImpl = fs }) {
  const file = path.join(dir, FILE);
  return {
    /** Keeps one crash (the last). @param {string} where @param {unknown} error */
    write(where, error) {
      try {
        const e = /** @type {any} */ (error);
        const message = error instanceof Error ? `${e.name}: ${e.message}` : typeof error === 'string' ? error : JSON.stringify(error) ?? String(error);
        const report = {
          occurredAt: now().toISOString(),
          osVersion,
          device,
          message: `${where}: ${message}`.slice(0, 2000),
          stack: (error instanceof Error && e.stack ? e.stack : '').slice(0, MAX_STACK),
        };
        fsImpl.mkdirSync(dir, { recursive: true });
        fsImpl.writeFileSync(file, JSON.stringify(report));
      } catch {
        // A fault while saving must not hide the crash itself.
      }
    },
    /** The saved crash as JSON text, or an empty string. */
    pending() {
      try {
        return fsImpl.readFileSync(file, 'utf8');
      } catch {
        return '';
      }
    },
    clear() {
      try {
        fsImpl.rmSync(file, { force: true });
      } catch {
        // Already gone.
      }
    },
  };
}

/**
 * Whether a renderer or child process that went away is a crash worth a report. Not when it exited cleanly or was killed,
 * nor while the app is quitting (Electron then ends its GPU and utility processes, which report « crashed (143) »: the
 * SIGTERM they were sent), nor for an exit code that is a termination signal (143 SIGTERM, 137 SIGKILL) (to-do #334).
 * @param {{ reason?: string, exitCode?: number }} details
 * @param {boolean} quitting
 */
function isCrashWorthReport(details, quitting) {
  if (quitting) return false;
  if (!details || details.reason === 'clean-exit' || details.reason === 'killed') return false;
  return details.exitCode !== 143 && details.exitCode !== 137;
}

/**
 * What an error report says of the computer (task 2026-12-06-528): free and total memory, free space where the app keeps
 * its data, in bytes. A value the system does not give is left out.
 * @param {{ dir: string, osImpl?: typeof os, fsImpl?: typeof fs }} options
 * @returns {{ memoryFree?: number, memoryTotal?: number, storageFree?: number }}
 */
function deviceInfo({ dir, osImpl = os, fsImpl = fs }) {
  /** @type {{ memoryFree?: number, memoryTotal?: number, storageFree?: number }} */
  const out = {};
  try {
    out.memoryFree = osImpl.freemem();
    out.memoryTotal = osImpl.totalmem();
  } catch {
    // Not given.
  }
  try {
    const stat = fsImpl.statfsSync(dir);
    out.storageFree = Number(stat.bavail) * Number(stat.bsize);
  } catch {
    // Not given (an older Node, or the folder is missing).
  }
  return out;
}

module.exports = { createCrashStore, deviceInfo, isCrashWorthReport, FILE };
