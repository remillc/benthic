// Dive computers plugged in by USB, as the download screen sees them (app/src/lib/usb.js; docs/architecture.md,
// section 16): the transport of a remembered address, Subsurface's guesses from a cable's USB ids, the rows of
// « Branché par USB » and the chooser's models.
// Run: node --test tests/app/usb.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cableKey, chipMaker, describeUsb, guessUsbComputer, isPlugged, usbChoices, usbRows, usbTransportOf } from '../../app/src/lib/usb.js';

test('the address of a remembered computer tells its transport', () => {
  assert.equal(usbTransportOf('usbhid:1493:0030'), 'usbhid');
  assert.equal(usbTransportOf('usb:0403:f680'), 'serial');
  assert.equal(usbTransportOf('COM3'), 'serial');
  assert.equal(usbTransportOf('com12'), 'serial');
  assert.equal(usbTransportOf('/dev/ttyUSB0'), 'serial');
  assert.equal(usbTransportOf('/dev/cu.usbserial-A1B2'), 'serial');
  assert.equal(usbTransportOf('LE:00:13:43:0D:72:1C'), null);
  assert.equal(usbTransportOf('00:13:43:0D:72:1C'), null);
  assert.equal(usbTransportOf(''), null);
});

test('a cable is guessed as Subsurface does (serial_usb_android.cpp, guessVendorProduct)', () => {
  assert.deepEqual(guessUsbComputer({ vid: 0x0403, pid: 0x6015, name: 'HeinrichsWeikamp OSTC3' }), { vendor: 'Heinrichs Weikamp', product: 'OSTC 3' });
  assert.deepEqual(guessUsbComputer({ vid: 0x0403, pid: 0x6001, name: 'HeinrichsWeikamp OSTC 2N' }), { vendor: 'Heinrichs Weikamp', product: 'OSTC 2N' });
  assert.deepEqual(guessUsbComputer({ vid: 0x0403, pid: 0xf680 }), { vendor: 'Suunto', product: '' });
  assert.deepEqual(guessUsbComputer({ vid: 0x0403, pid: 0xf460 }), { vendor: 'Oceanic', product: '' });
  assert.deepEqual(guessUsbComputer({ vid: 0x0403, pid: 0x87d0 }), { vendor: 'Cressi', product: '' });
  assert.deepEqual(guessUsbComputer({ vid: 0xffff, pid: 0x0005 }), { vendor: 'Mares', product: 'Icon HD' });
  // A plain FTDI or CP210x chip says nothing.
  assert.equal(guessUsbComputer({ vid: 0x0403, pid: 0x6001, name: 'FT232R USB UART' }), null);
  assert.equal(guessUsbComputer({ vid: 0x10c4, pid: 0xea60 }), null);
  // Windows and macOS give no ids: nothing to guess.
  assert.equal(guessUsbComputer({ vid: 0, pid: 0 }), null);
});

const port = (address, extra = {}) => ({ transport: 'serial', address, vid: 0, pid: 0, manufacturer: '', name: '', permission: true, ...extra });

test('a USB HID computer keeps the model its filter told; a serial port is guessed, else named by its vendor or its chip', () => {
  const hid = { transport: 'usbhid', address: 'usbhid:1493:0033', vid: 0x1493, pid: 0x0033, manufacturer: '', name: '', permission: true, computer: { vendor: 'Suunto', product: 'EON Core' } };
  assert.deepEqual(describeUsb(hid).computer, { vendor: 'Suunto', product: 'EON Core' });
  const suunto = describeUsb(port('usb:0403:f680', { vid: 0x0403, pid: 0xf680, manufacturer: 'FTDI', name: 'Suunto USB Serial Cable' }));
  assert.deepEqual(suunto.computer, { vendor: 'Suunto', product: '' });
  // Task 2026-12-16-612: « Suunto · câble USB »; the chooser names the chip (« FTDI · câble USB · Suunto »).
  assert.equal(suunto.label, 'Suunto');
  assert.equal(suunto.maker, 'FTDI');
  assert.equal(suunto.supported, true);
  const com = describeUsb(port('COM3'));
  assert.equal(com.computer, null);
  assert.equal(com.label, 'COM3');
  assert.equal(describeUsb(port('/dev/ttyUSB0', { manufacturer: 'Prolific' })).label, 'Prolific');
});

test('« Branché par USB » leaves out a remembered computer, which has its own card', () => {
  const devices = [port('COM3'), port('COM5')];
  const remembered = [{ vendor: 'Suunto', product: 'Vyper', address: 'com3', name: '' }];
  assert.deepEqual(usbRows(devices, remembered).map((r) => r.device.address), ['COM5']);
  assert.equal(isPlugged(remembered[0], devices), true);
  assert.equal(isPlugged({ address: 'COM9' }, devices), false);
  assert.equal(isPlugged({ address: 'LE:00:13:43:0D:72:1C' }, devices), false);
  assert.deepEqual(usbRows([], remembered), []);
});

test('the chooser offers the models with the device\'s transport', () => {
  const models = [
    { vendor: 'Scubapro', products: [{ name: 'G2', serial: false, hid: true }, { name: 'Aladin Tec', serial: true, hid: false }] },
    { vendor: 'Suunto', products: [{ name: 'Vyper', serial: true, hid: false }] },
  ];
  assert.deepEqual(usbChoices(models, 'serial'), [
    { vendor: 'Scubapro', products: [{ name: 'Aladin Tec' }] },
    { vendor: 'Suunto', products: [{ name: 'Vyper' }] },
  ]);
  assert.deepEqual(usbChoices(models, 'usbhid'), [{ vendor: 'Scubapro', products: [{ name: 'G2' }] }]);
});

test('the chip\'s maker, from the USB ids, else the driver the system gave the port (task 2026-12-16-612)', () => {
  assert.equal(chipMaker({ vid: 0x0403 }), 'FTDI');
  assert.equal(chipMaker({ vid: 0x10c4 }), 'Silicon Labs');
  assert.equal(chipMaker({ vid: 0x067b }), 'Prolific');
  assert.equal(chipMaker({ vid: 0x1a86 }), 'WCH');
  assert.equal(chipMaker({ vid: 0, driver: 'VCP' }), 'FTDI');
  assert.equal(chipMaker({ vid: 0, driver: 'Silabser' }), 'Silicon Labs');
  assert.equal(chipMaker({ vid: 0, driver: 'SLAB_USBtoUART' }), 'Silicon Labs');
  assert.equal(chipMaker({ vid: 0, driver: 'wchusbserial' }), 'WCH');
  assert.equal(chipMaker({ vid: 0, driver: 'USBSER', manufacturer: 'Acme' }), 'Acme');
  assert.equal(chipMaker({}), '');
  // « FTDI · câble USB »: an FTDI cable that tells no computer is named by its chip.
  const ftdi = describeUsb(port('usb:0403:6001', { vid: 0x0403, pid: 0x6001, manufacturer: 'FTDI', name: 'FT232R USB UART' }));
  assert.equal(ftdi.computer, null);
  assert.equal(ftdi.label, 'FTDI');
});

test('a model chosen for a cable is found again, by its ids and serial number, or its port (task 2026-12-16-612)', () => {
  const ftdi = port('usb:0403:6001', { vid: 0x0403, pid: 0x6001 });
  assert.equal(cableKey(ftdi), '0403:6001');
  assert.equal(cableKey({ ...ftdi, serial: 'A9XK2' }), '0403:6001:a9xk2');
  assert.equal(cableKey(port('COM3')), 'serial:com3');
  const cables = { '0403:6001': { vendor: 'Suunto', product: 'Vyper Air' } };
  assert.deepEqual(describeUsb(ftdi, cables).computer, { vendor: 'Suunto', product: 'Vyper Air' });
  // Android tells the serial number once the permission is given: the model chosen before it is still found.
  assert.deepEqual(describeUsb({ ...ftdi, serial: 'A9XK2' }, cables).computer, { vendor: 'Suunto', product: 'Vyper Air' });
  assert.deepEqual(usbRows([ftdi], [], cables)[0].computer, { vendor: 'Suunto', product: 'Vyper Air' });
  // Another cable with the same chip and its own serial number is not that one.
  assert.equal(describeUsb({ ...ftdi, serial: 'B7' }, { '0403:6001:a9xk2': { vendor: 'Suunto', product: 'Vyper Air' } }).computer, null);
});

test('a USB device the download cannot open is kept, marked unsupported (task 2026-12-16-612)', () => {
  const row = describeUsb(port('usb:05ac:1234', { vid: 0x05ac, pid: 0x1234, supported: false }));
  assert.equal(row.supported, false);
  assert.equal(describeUsb(port('COM3')).supported, true);
});
