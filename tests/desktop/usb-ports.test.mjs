// The USB serial ports of the desktop download (desktop/usb-ports.cjs): what each system gives, and what is left out.
// Run: node --test tests/desktop/usb-ports.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseSerialComm, macPorts, linuxPorts, listSerialPorts } = require('../../desktop/usb-ports.cjs');

const REG = [
  '',
  'HKEY_LOCAL_MACHINE\\HARDWARE\\DEVICEMAP\\SERIALCOMM',
  '    \\Device\\Serial0    REG_SZ    COM1',
  '    \\Device\\VCP0    REG_SZ    COM12',
  '    \\Device\\Silabser0    REG_SZ    COM4',
  '    \\Device\\BthModem0    REG_SZ    COM7',
  '    \\Device\\USBSER000    REG_SZ    COM3',
  '',
].join('\r\n');

test('Windows: the registry\'s serial ports without the onboard and Bluetooth ones, by number', () => {
  assert.deepEqual(parseSerialComm(REG), [
    { address: 'COM3', driver: 'USBSER' },
    { address: 'COM4', driver: 'Silabser' },
    { address: 'COM12', driver: 'VCP' },
  ]);
  assert.deepEqual(parseSerialComm(''), []);
});

test('Windows: listed through reg query; no key at all is an empty list', async () => {
  const calls = [];
  const ports = await listSerialPorts({ platform: 'win32', execFile: async (cmd, args) => (calls.push([cmd, ...args]), REG) });
  assert.deepEqual(calls, [['reg', 'query', 'HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM']]);
  assert.deepEqual(ports.map((p) => p.address), ['COM3', 'COM4', 'COM12']);
  assert.equal(ports[0].vid, 0);
  assert.deepEqual(await listSerialPorts({ platform: 'win32', execFile: async () => '' }), []);
});

test('macOS: the call-out devices of USB serial chips only', () => {
  const ports = macPorts(['tty.usbserial-A1', 'cu.usbserial-A1', 'cu.Bluetooth-Incoming-Port', 'cu.usbmodem14101', 'cu.SLAB_USBtoUART', 'cu.debug-console', 'disk0']);
  assert.deepEqual(ports.map((p) => p.address), ['/dev/cu.SLAB_USBtoUART', '/dev/cu.usbmodem14101', '/dev/cu.usbserial-A1']);
});

test('Linux: ttyUSB and ttyACM, with the USB ids and strings found above them in sysfs', () => {
  const files = {
    '/sys/devices/pci0000:00/usb1/1-2/idVendor': '0403\n',
    '/sys/devices/pci0000:00/usb1/1-2/idProduct': 'f680\n',
    '/sys/devices/pci0000:00/usb1/1-2/manufacturer': 'FTDI\n',
    '/sys/devices/pci0000:00/usb1/1-2/product': 'Suunto USB Serial Cable\n',
    '/sys/devices/pci0000:00/usb1/1-3/idVendor': '04d8\n',
    '/sys/devices/pci0000:00/usb1/1-3/idProduct': '000a\n',
  };
  const ports = linuxPorts({
    readdir: () => ['ttyS0', 'ttyS1', 'ttyUSB0', 'ttyACM0', 'tty1', 'rfcomm0'],
    realpath: (p) =>
      p.includes('ttyUSB0') ? '/sys/devices/pci0000:00/usb1/1-2/1-2:1.0/ttyUSB0' : '/sys/devices/pci0000:00/usb1/1-3/1-3:1.0',
    readFile: (p) => files[p] ?? null,
  });
  assert.deepEqual(ports, [
    { address: '/dev/ttyACM0', vid: 0x04d8, pid: 0x000a, manufacturer: '', name: '', driver: 'ACM' },
    { address: '/dev/ttyUSB0', vid: 0x0403, pid: 0xf680, manufacturer: 'FTDI', name: 'Suunto USB Serial Cable', driver: 'USB' },
  ]);
  assert.deepEqual(linuxPorts({ readdir: () => { throw new Error('no sysfs'); }, realpath: () => '', readFile: () => null }), []);
});
