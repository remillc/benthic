// @ts-check
// Dive computers plugged in by USB, for the download screen (docs/architecture.md, section 16). Pure functions: the
// list itself comes from the plugin (BenthicCore.usbDevices: Android's USB serial cables, the desktop's serial ports
// and USB HID computers).
//
// A USB serial cable says little about the computer behind it: Subsurface guesses a few from the cable's USB ids and
// strings (core/serial_usb_android.cpp, guessVendorProduct), ported here; the others are chosen by the diver, as a
// Bluetooth device whose name says nothing. A USB HID computer is told by libdivecomputer's own filter (the helper).

/** @typedef {import('benthic-core').UsbDevice} UsbDevice */
/** @typedef {{ vendor: string, product: string }} Model */

/**
 * The transport of a remembered computer's address: "usbhid" ("usbhid:1493:0030"), "serial" (Android's
 * "usb:0403:f680", a port "COM3", "/dev/ttyUSB0", "/dev/cu.usbserial-…"), or null (a Bluetooth address).
 * @param {string} address
 * @returns {'serial'|'usbhid'|null}
 */
export function usbTransportOf(address) {
  const a = String(address ?? '');
  if (/^usbhid(:|$)/i.test(a)) return 'usbhid';
  if (/^usb:/i.test(a) || /^COM\d+$/i.test(a) || a.startsWith('/dev/')) return 'serial';
  return null;
}

/**
 * The computer a USB serial cable stands for, as far as Subsurface can tell (guessVendorProduct): a model, a vendor
 * alone (product empty), or null.
 * @param {{ vid?: number, pid?: number, name?: string }} device
 * @returns {Model|null}
 */
export function guessUsbComputer(device) {
  const name = String(device?.name ?? '');
  const vid = device?.vid ?? 0;
  const pid = device?.pid ?? 0;
  if (name.includes('HeinrichsWeikamp OSTC3')) return { vendor: 'Heinrichs Weikamp', product: 'OSTC 3' };
  if (name.includes('HeinrichsWeikamp OSTC 2N')) return { vendor: 'Heinrichs Weikamp', product: 'OSTC 2N' };
  if (vid === 0x0403 && pid === 0xf460) return { vendor: 'Oceanic', product: '' };
  if (vid === 0x0403 && pid === 0xf680) return { vendor: 'Suunto', product: '' };
  if (vid === 0x0403 && pid === 0x87d0) return { vendor: 'Cressi', product: '' };
  if (vid === 0xffff && pid === 0x0005) return { vendor: 'Mares', product: 'Icon HD' };
  return null;
}

/**
 * What the screen knows of a plugged device: its model (`computer`, product empty when only the vendor is known) and
 * a label for it when the model is not known (its USB name, else its maker, else its address).
 * @param {UsbDevice} d
 * @returns {{ device: UsbDevice, computer: Model|null, label: string }}
 */
export function describeUsb(d) {
  const computer = d.computer?.vendor ? { vendor: d.computer.vendor, product: d.computer.product ?? '' } : guessUsbComputer(d);
  const label = String(d.name || d.manufacturer || d.address);
  return { device: d, computer, label };
}

/**
 * The rows of « Branché par USB »: the plugged devices that are not a remembered computer (which shows on its own
 * card), described, in the plugin's order.
 * @param {UsbDevice[]} devices
 * @param {{ address: string }[]} remembered
 */
export function usbRows(devices, remembered) {
  const known = new Set(remembered.map((c) => c.address.toLowerCase()));
  return (devices ?? []).filter((d) => !known.has(String(d.address).toLowerCase())).map(describeUsb);
}

/**
 * Whether a remembered computer is plugged in now.
 * @param {{ address: string }} c
 * @param {UsbDevice[]} devices
 */
export function isPlugged(c, devices) {
  const a = c.address.toLowerCase();
  return (devices ?? []).some((d) => String(d.address).toLowerCase() === a);
}

/**
 * The models of the chooser for a USB device: those with the device's transport, each vendor with its products.
 * @param {import('benthic-core').UsbVendor[]} models
 * @param {'serial'|'usbhid'} transport
 * @returns {{ vendor: string, products: { name: string }[] }[]}
 */
export function usbChoices(models, transport) {
  const key = transport === 'usbhid' ? 'hid' : 'serial';
  return (models ?? [])
    .map((m) => ({ vendor: m.vendor, products: m.products.filter((p) => p[key]).map((p) => ({ name: p.name })) }))
    .filter((m) => m.products.length);
}
