// SPDX-License-Identifier: GPL-2.0
'use strict';
// The USB serial ports for the download, main-process side (docs/architecture.md, section 16).
//
// A dive computer on a USB serial cable (FTDI, Silicon Labs CP210x, Prolific PL2303, WCH CH34x, CDC-ACM) is a serial
// port of the system: libdivecomputer opens it by name in the core's helper ("COM3", "/dev/ttyUSB0",
// "/dev/cu.usbserial-…"), as Subsurface's desktop download does. Which ports exist, and which of them are USB ones, is
// asked of the system here, in JavaScript:
//   - Windows: the registry's list of serial ports (HKLM\HARDWARE\DEVICEMAP\SERIALCOMM, `reg query`), each with the
//     driver that made it; the onboard ports (\Device\Serial…) and the Bluetooth ones (\Device\BthModem…) are left out.
//     Windows gives no USB ids there.
//   - Linux: the ttyUSB* and ttyACM* devices of /sys/class/tty, with the USB ids and strings of the device above them.
//   - macOS: the call-out devices of USB serial chips in /dev (cu.usbserial-…, cu.usbmodem…, cu.SLAB_USBtoUART…,
//     cu.wchusbserial…). macOS gives no USB ids there either.
// USB HID dive computers are not serial ports: the helper finds them itself (usbHidDevices, hidapi).
//
// ipc: 'bc:usb' (invoke): 'serialPorts' -> [{address, vid, pid, manufacturer, name, driver, serial?}] (vid and pid 0 when the
// system does not tell them).

const path = require('node:path');

/** Windows drivers of onboard and Bluetooth serial ports: not a cable. */
const NOT_USB_WINDOWS = /^\\Device\\(Serial\d+|BthModem\d+|BtModem\d+)$/i;

/**
 * The ports of `reg query HKLM\HARDWARE\DEVICEMAP\SERIALCOMM`: lines "    \Device\VCP0    REG_SZ    COM3".
 * @param {string} text
 * @returns {{address: string, driver: string}[]}
 */
function parseSerialComm(text) {
  const ports = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = /^\s*(\S.*?)\s+REG_SZ\s+(\S+)\s*$/.exec(line);
    if (!m) continue;
    const [, device, address] = m;
    if (NOT_USB_WINDOWS.test(device)) continue;
    ports.push({ address, driver: device.replace(/^\\Device\\/i, '').replace(/\d+$/, '') });
  }
  return ports.sort((a, b) => portNumber(a.address) - portNumber(b.address) || a.address.localeCompare(b.address));
}

/** @param {string} name "COM12" -> 12 */
function portNumber(name) {
  const m = /(\d+)$/.exec(name);
  return m ? Number(m[1]) : 0;
}

/** macOS call-out devices of USB serial chips. */
const MAC_PORT = /^cu\.(usbserial|usbmodem|SLAB_USBtoUART|wchusbserial|usbmodemfd)/;

/** @param {string[]} names the entries of /dev */
function macPorts(names) {
  return names
    .filter((n) => MAC_PORT.test(n))
    .sort()
    .map((n) => ({ address: `/dev/${n}`, vid: 0, pid: 0, manufacturer: '', name: '', driver: n.replace(/^cu\.|[-\d]+$|-.*$/g, '') }));
}

/**
 * Linux: the ttyUSB* and ttyACM* devices, with the ids of the USB device above them in sysfs.
 * @param {{ readdir: (dir: string) => string[], realpath: (p: string) => string, readFile: (p: string) => string|null }} fsApi
 */
function linuxPorts(fsApi) {
  let names = [];
  try {
    names = fsApi.readdir('/sys/class/tty');
  } catch {
    return [];
  }
  const ports = [];
  for (const n of names.filter((x) => /^tty(USB|ACM)\d+$/.test(x)).sort()) {
    const port = { address: `/dev/${n}`, vid: 0, pid: 0, manufacturer: '', name: '', driver: n.replace(/\d+$/, '').replace(/^tty/, '') };
    try {
      // ttyUSB: …/1-1/1-1:1.0/ttyUSB0; ttyACM: …/1-1/1-1:1.0. The USB device (idVendor) is a level or two up.
      let dir = fsApi.realpath(`/sys/class/tty/${n}/device`);
      for (let i = 0; i < 4 && dir && dir !== '/'; i++, dir = path.posix.dirname(dir)) {
        const vid = fsApi.readFile(`${dir}/idVendor`);
        if (vid == null) continue;
        port.vid = parseInt(vid, 16) || 0;
        port.pid = parseInt(fsApi.readFile(`${dir}/idProduct`) ?? '', 16) || 0;
        port.manufacturer = (fsApi.readFile(`${dir}/manufacturer`) ?? '').trim();
        port.name = (fsApi.readFile(`${dir}/product`) ?? '').trim();
        // The serial number, when the cable has one: a chosen model is remembered for this cable (task 2026-12-16-612).
        const serial = (fsApi.readFile(`${dir}/serial`) ?? '').trim();
        if (serial) port.serial = serial;
        break;
      }
    } catch {
      // No sysfs details: the port alone.
    }
    ports.push(port);
  }
  return ports;
}

/**
 * The USB serial ports now.
 * @param {{ platform?: string, execFile?: (cmd: string, args: string[]) => Promise<string>, fs?: any }} [options]
 */
async function listSerialPorts({ platform = process.platform, execFile, fs = require('node:fs') } = {}) {
  if (platform === 'win32') {
    const run =
      execFile ??
      ((cmd, args) =>
        new Promise((resolve) => {
          require('node:child_process').execFile(cmd, args, { windowsHide: true, timeout: 5000 }, (error, stdout) =>
            // No SERIALCOMM key at all (no serial port on this computer): `reg` fails, the list is empty.
            resolve(error ? '' : String(stdout)),
          );
        }));
    const text = await run('reg', ['query', 'HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM']);
    return parseSerialComm(text).map((p) => ({ address: p.address, vid: 0, pid: 0, manufacturer: '', name: '', driver: p.driver }));
  }
  if (platform === 'darwin') {
    try {
      return macPorts(fs.readdirSync('/dev'));
    } catch {
      return [];
    }
  }
  return linuxPorts({
    readdir: (dir) => fs.readdirSync(dir),
    realpath: (p) => fs.realpathSync(p),
    readFile: (p) => {
      try {
        return fs.readFileSync(p, 'utf8');
      } catch {
        return null;
      }
    },
  });
}

/** @param {{ ipcMain: any, log?: (line: string) => void }} options */
function setupUsbPorts({ ipcMain, log = (line) => console.error(`[usb] ${line}`) }) {
  ipcMain.handle('bc:usb', async (_event, op) => {
    try {
      if (op === 'serialPorts') return { ok: true, value: await listSerialPorts() };
      return { ok: false, error: `unknown operation ${op}` };
    } catch (e) {
      log(`serial ports: ${e?.message ?? e}`);
      return { ok: false, error: String(e?.message ?? e) };
    }
  });
}

module.exports = { parseSerialComm, macPorts, linuxPorts, listSerialPorts, setupUsbPorts };
