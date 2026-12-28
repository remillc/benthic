// @ts-check
// Dive computers plugged in by USB, for the download screen (docs/architecture.md, section 16). Pure functions: the
// list itself comes from the plugin (BenthicCore.usbDevices: Android's USB serial cables, the desktop's serial ports
// and USB HID computers).
//
// A USB serial cable says little about the computer behind it: Subsurface guesses a few from the cable's USB ids and
// strings (core/serial_usb_android.cpp, guessVendorProduct), ported here; the others are chosen by the diver, as a
// Bluetooth device whose name says nothing. A USB HID computer is told by libdivecomputer's own filter (the helper).

/**
 * Downloads over USB are off (decided on 28 December 2026: Bluetooth only, on every platform). The download screen
 * then never lists plugged devices nor shows remembered USB computers; the code stays for a later return.
 */
export const USB_DOWNLOADS = false;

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

/** "0403" from 0x0403. @param {number} n */
const hex4 = (n) => (Number(n) || 0).toString(16).padStart(4, '0');

/**
 * The maker of a cable's USB serial chip (« FTDI · câble USB », task 2026-12-16-612): from its USB vendor id, else from
 * the driver the system gave the port (Windows and macOS tell no ids), else the cable's own maker string; '' when
 * nothing tells it.
 * @param {{ vid?: number, driver?: string, manufacturer?: string }} device
 */
export function chipMaker(device) {
  const byVid = { 0x0403: 'FTDI', 0x10c4: 'Silicon Labs', 0x067b: 'Prolific', 0x1a86: 'WCH' }[device?.vid ?? 0];
  if (byVid) return byVid;
  const driver = String(device?.driver ?? '');
  if (/^(VCP|FTDI|usbserial)/i.test(driver)) return 'FTDI';
  if (/silab|SLAB_USBtoUART/i.test(driver)) return 'Silicon Labs';
  if (/prolific|PL2303/i.test(driver)) return 'Prolific';
  if (/CH34|wch/i.test(driver)) return 'WCH';
  return String(device?.manufacturer ?? '');
}

/**
 * The key a chosen model is remembered under for a cable (task 2026-12-16-612): its USB ids and its serial number
 * when the system tells them, else its transport and address (a Windows or macOS port, which tell no ids).
 * @param {UsbDevice} d
 */
export function cableKey(d) {
  if (d.vid || d.pid) return `${hex4(d.vid)}:${hex4(d.pid)}${d.serial ? `:${d.serial}` : ''}`.toLowerCase();
  return `${d.transport}:${d.address}`.toLowerCase();
}

/**
 * What the screen knows of a plugged device: whether it can be read at all (`supported`: a USB device that is not a
 * USB serial cable nor a dive computer cannot), its model (`computer`, product empty when only the vendor is known:
 * the one a USB HID filter told, else the one chosen for this cable before, else Subsurface's guess), and `label`:
 * what names it when its model is not known (the computer's vendor, else `maker`: the chip's maker, else its USB name,
 * else its address).
 * @param {UsbDevice} d
 * @param {Record<string, Model>} [cables] the models chosen before, by cableKey
 * @returns {{ device: UsbDevice, computer: Model|null, label: string, maker: string, supported: boolean }}
 */
export function describeUsb(d, cables = {}) {
  // Android tells the serial number only once the permission is given: a model chosen before it is kept under the ids.
  const chosen = cables[cableKey(d)] ?? (d.serial ? cables[cableKey({ ...d, serial: '' })] : undefined);
  const computer = d.computer?.vendor
    ? { vendor: d.computer.vendor, product: d.computer.product ?? '' }
    : chosen?.vendor && chosen.product
      ? { vendor: chosen.vendor, product: chosen.product }
      : guessUsbComputer(d);
  const maker = String(chipMaker(d) || d.name || d.address);
  return { device: d, computer, label: String(computer?.vendor || maker), maker, supported: d.supported !== false };
}

/**
 * The rows of « Branché par USB »: the plugged devices that are not a remembered computer (which shows on its own
 * card), described, in the plugin's order.
 * @param {UsbDevice[]} devices
 * @param {{ address: string }[]} remembered
 * @param {Record<string, Model>} [cables] the models chosen before, by cableKey
 */
export function usbRows(devices, remembered, cables = {}) {
  const known = new Set(remembered.map((c) => c.address.toLowerCase()));
  return (devices ?? []).filter((d) => !known.has(String(d.address).toLowerCase())).map((d) => describeUsb(d, cables));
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
