<script>
  // @ts-check
  // Download from the dive computer (spec, section 5, "Download": pairing the first time, then one gesture,
  // progress, failure explained), redrawn by tasks 2026-11-23-357 and 358: one tap on « Télécharger » of a computer
  // starts it. The same steps on the Android phone and tablet, the iPhone and the desktop dialog, only the frame
  // changes (`kind`): choice or search, connection, progress, connection lost, nothing new, done, done with a new
  // computer. Over Bluetooth Low Energy and Bluetooth Classic, as Subsurface-mobile on Android. The USB path (Android's
  // USB serial cables, the desktop's serial ports and USB HID computers; lib/usb.js) is off: USB_DOWNLOADS.
  //
  // 1. Bluetooth and its permission, asked here and only here.
  // 2. The computers: the remembered ones (Settings, dive computers) and the
  //    devices found by the scan whose name is a dive computer (all of them
  //    with "Show all Bluetooth devices"; their model is then chosen).
  // 3. The download (BenthicCore.downloadDives, Subsurface's own code):
  //    the computer, the progress and the dives received so far. Closing
  //    the screen cancels it.
  // 4. The new dives are one undoable step, shown on the « done » step: « Terminer » goes back to the logbook with
  //    "3 dives downloaded" and "Annuler", « Voir dans le carnet » shows them. A computer not found opens "Download
  //    failed"; a connection lost after it was made stays here (« Connexion perdue »): the dives received are kept
  //    in the logbook and « Réessayer » reads on from where the computer stopped.
  import { onDestroy, onMount } from 'svelte';
  import { Page, Navbar, Link, List, Popover, theme, f7 } from 'framework7-svelte';
  import MenuItem from '../components/MenuItem.svelte';
  import { confirmedComputer } from '../lib/bluetooth-names.js';
  import { hiddenBluetooth, hideBluetooth, showBluetooth } from '../lib/hidden-bluetooth.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { BenthicCore } from 'benthic-core';
  import ExternalMark from '../components/ExternalMark.svelte';
  import Icon from '../components/Icon.svelte';
  import PermissionAsk from '../components/PermissionAsk.svelte';
  import ChoiceDialog from '../components/ChoiceDialog.svelte';
  import LoadingIndicator from '../components/LoadingIndicator.svelte';
  import DownloadRing from '../components/DownloadRing.svelte';
  import DownloadDives from '../components/DownloadDives.svelte';
  import { navigation, showSection } from '../lib/navigation.svelte.js';
  import { showDives } from '../lib/filter.svelte.js';
  import { recordDownload, recordOf } from '../lib/download-history.js';
  import { afterDownload, logbook, mergeNotedDives, undoLastChange } from '../lib/logbook.svelte.js';
  import { computerOffer, addOfferedComputer, putOffComputer } from '../lib/inventory.svelte.js';
  import { settings, setAppSetting } from '../lib/settings.svelte.js';
  import { layout, desktopApp, desktopMac } from '../lib/layout.svelte.js';
  import { downloadSalinity } from '../lib/tools.js';
  import { takeClockCard, clockTexts } from '../lib/computer-clock.js';
  import { errorCode } from '../lib/account.js';
  import { askReviewAfterDownload } from '../lib/review-prompt.js';
  import { addressFor, announceDownload, diveIdsNow, keepReceived, startQuickEntry, lastAttempt, macOf } from '../lib/download.js';
  import { setReportComputer } from '../lib/error-reports.svelte.js';
  import { ProgressSmoother } from '../lib/progress-smoothing.js';
  import { TimeLeft, expectedNumbers, keepNearKey, overUsb } from '../lib/download-progress.js';
  import { formatDateTime, formatInstantDate } from '../lib/format.js';
  import { t } from '../lib/i18n.js';
  import DcTile from '../components/DcTile.svelte';
  import PairingCodeField from '../components/PairingCodeField.svelte';
  import { boxCount, pairingCodeComplete, pinLength } from '../lib/pairing-code.js';
  import { USB_DOWNLOADS, cableKey, isPlugged, usbChoices, usbRows, usbTransportOf } from '../lib/usb.js';
  import { deviceStore } from '../lib/device-store.js';
  import SearchClear from '../components/SearchClear.svelte';
  import { escapeHtml } from '../lib/html.js';
  import NotedMerge from '../components/NotedMerge.svelte';
  import { notedMergeOffer, takeImportOffer } from '../lib/noted-merge.svelte.js';
  import { chosenPairs, whenParts } from '../lib/noted-merge.js';
  import { offerUndo } from '../lib/undo.js';

  /** @typedef {import('../lib/download.js').Computer} Computer */
  /** @typedef {import('benthic-core').BluetoothDevice} BluetoothDevice */
  /** @typedef {import('benthic-core').ReceivedDive} ReceivedDive */

  /**
   * `imported` (route /import/merge, task 2026-12-17-614): the merge step after a file import, alone (lib/noted-merge.svelte.js,
   * afterImport); its end is the logbook and a message, as an import's.
   * @type {{ f7router: any, retry?: boolean, imported?: boolean }}
   */
  let { f7router, retry = false, imported = false } = $props();
  // "Réessayer" of the failure screen: the last attempt again, at once.
  // svelte-ignore state_referenced_locally
  let retryPending = retry;

  /**
   * checking; none (no Bluetooth on this device); permission (to ask),
   * denied, off (Bluetooth off); choose (scan and list; the search screen while nothing is found and no computer
   * is remembered); downloading (the connection, then the progress); finished (the dives, the new computer offer);
   * nothing (no new dive); lost (the connection dropped after it was made). Desktop, Windows and Linux (task 2026-12-05-501):
   * pairing (the computer asks for a code while the download waits), pairingFailed (the code did not match),
   * unpaired (the pairing was cancelled). Android over USB (task 2026-12-16-612): usbDenied (the diver refused Android's
   * USB permission); `lost` with `unplugged` is « Câble débranché ». merge (task 2026-12-17-614): dives noted by hand may take
   * the new dives' measurements, before « finished ».
   * @type {'checking'|'none'|'permission'|'denied'|'off'|'choose'|'downloading'|'merge'|'finished'|'nothing'|'lost'|'pairing'|'pairingFailed'|'unpaired'|'usbDenied'}
   */
  let phase = $state('checking');
  /**
   * Bluetooth on the choice step: 'on' (the scan runs), 'off' (a cable is plugged in and Bluetooth is off: only the USB
   * section, and « Activer le Bluetooth »), 'other' (a cable is plugged in, Bluetooth cannot be used here: no permission,
   * no Bluetooth).
   */
  let bluetooth = $state(/** @type {'on'|'off'|'other'} */ ('on'));
  /** The connection lost over USB was the cable pulled out (« Câble débranché »). */
  let unplugged = $state(false);
  let scanning = $state(false);
  /** Found devices by MAC address. @type {Record<string, BluetoothDevice>} */
  let found = $state({});
  // svelte-ignore state_referenced_locally
  let forceDownload = $state(retryPending ? lastAttempt.forceDownload : false);
  /** @type {import('benthic-core').BluetoothVendor[]} */
  let models = $state([]);

  /** The download running. @type {Computer|null} */
  let computer = $state(null);
  let connected = $state(false);
  /** Bluetooth Low Energy failed: the second attempt, over Classic. */
  let retrying = $state(false);
  /** Cancel pressed: the core finishes the dive it is reading first. */
  let stopping = $state(false);
  /** The fraction shown, smoothed. */
  let fraction = $state(0);
  const smoother = new ProgressSmoother();
  /** The time left under the ring (lib/download-progress.js): null when it is not shown. */
  const timeLeftEstimate = new TimeLeft();
  let timeLeft = $state(/** @type {import('../lib/download-progress.js').TimeLeftValue|null} */ (null));
  /** Moves the bar on and the time left with it. @param {number} now */
  function tickProgress(now) {
    fraction = smoother.tick(now);
    timeLeft = timeLeftEstimate.update({ now, fraction, dives: received.length });
  }
  /** @type {ReceivedDive[]} */
  let received = $state([]);
  let leaving = false;
  /** Each download's number: the end of an earlier one, still running when « Réessayer » started another, is ignored. */
  let runs = 0;
  /** The core's download running, waited for before the next one starts. @type {Promise<unknown>} */
  let running = Promise.resolve();

  /**
   * The pairing the computer asks for (the desktop on Windows and Linux; the other systems show their own prompt):
   * 'providePin', a code to type; 'confirmPin', a code the computer shows, to confirm.
   */
  let pairingKind = $state(/** @type {'providePin'|'confirmPin'} */ ('providePin'));
  /** The code typed, or the one to confirm. */
  let pairingCode = $state('');
  /** « Réessayer » waits for the download that ended to be over. */
  let pairingRetry = false;

  /** Choice of the model of a device whose name says nothing (a Bluetooth device, or a USB one: `usb`). */
  let choosing = $state(
    /** @type {{ step: 'vendor'|'product', device: BluetoothDevice|null, vendor: string, usb?: ReturnType<typeof usbRows>[number], fromVendor?: boolean }|null} */ (null),
  );

  /** The USB dive computers plugged in (BenthicCore.usbDevices), looked at again every 2 s on the choice step. @type {import('benthic-core').UsbDevice[]} */
  let usbDevices = $state([]);
  /** The models that download over USB, for the chooser. @type {import('benthic-core').UsbVendor[]} */
  let usbModels = $state([]);
  /** The USB chooser's search field. */
  let pickerQuery = $state('');

  /** The models chosen for cables (lib/usb.js cableKey), so that a cable shows its computer the next time. */
  const CABLES_KEY = 'bc.usbCableModels';
  /** @returns {Record<string, {vendor: string, product: string}>} */
  function readCables() {
    try {
      return JSON.parse(deviceStore.getItem(CABLES_KEY) ?? '{}') ?? {};
    } catch {
      return {};
    }
  }
  let cables = $state(readCables());
  /** @param {import('benthic-core').UsbDevice} device @param {string} vendor @param {string} product */
  function rememberCable(device, vendor, product) {
    cables = { ...cables, [cableKey(device)]: { vendor, product } };
    deviceStore.setItem(CABLES_KEY, JSON.stringify(cables));
  }

  async function refreshUsb() {
    if (!USB_DOWNLOADS) return;
    try {
      usbDevices = await BenthicCore.usbDevices();
    } catch (e) {
      console.error('USB devices', e);
      usbDevices = [];
    }
  }

  /** @type {{ remove: () => Promise<void> }[]} */
  const listeners = [];

  /** The model's transports, from the core's list. @param {string} vendor @param {string} product */
  function transportsOf(vendor, product) {
    return models.find((m) => m.vendor === vendor)?.products.find((p) => p.name === product) ?? null;
  }

  const remembered = $derived(
    (logbook.prefs.diveComputers ?? [])
      .filter((dc) => dc.vendor && dc.product && dc.device && (USB_DOWNLOADS || !usbTransportOf(dc.device)))
      .map((dc) => ({ vendor: dc.vendor, product: dc.product, address: dc.device, name: dc.name })),
  );
  const rememberedMacs = $derived(new Set(remembered.map((c) => macOf(c.address))));
  /** « Branché par USB »: the plugged devices that are not a remembered computer. */
  const usbList = $derived(usbRows(usbDevices, remembered, cables));
  /** « Votre ordinateur »: every remembered computer; with Bluetooth unusable, only those plugged in by USB. */
  const rememberedShown = $derived(bluetooth === 'on' ? remembered : remembered.filter((c) => usbTransportOf(c.address) && isPlugged(c, usbDevices)));
  const nearby = $derived(
    Object.values(found)
      .filter((d) => !rememberedMacs.has(d.mac) && !hiddenBluetooth.addresses.includes(d.mac))
      .filter((d) => d.computer || (settings.showAllBluetooth && d.name))
      .sort((a, b) => Number(!!b.computer) - Number(!!a.computer) || a.name.localeCompare(b.name)),
  );

  const uid = $props.id();
  const deviceMenuId = `bc-download-menu-${uid}`;
  const pinHelpId = `bc-download-pin-help-${uid}`;
  let menuDevice = $state(/** @type {BluetoothDevice|null} */ (null));

  /** @param {MouseEvent} e @param {BluetoothDevice} d */
  function openDeviceMenu(e, d) {
    menuDevice = d;
    f7.popover.open(`#${deviceMenuId}`, /** @type {HTMLElement} */ (e.currentTarget));
  }

  /** "Not a dive computer": hidden for good, undone from the snackbar or in Settings. */
  function hideDevice() {
    f7.popover.close(`#${deviceMenuId}`);
    const d = menuDevice;
    if (!d) return;
    hideBluetooth(d.mac);
    showSnackbar(t('download.hidden', { name: d.computer ? d.computer.product : d.name }), {
      action: t('dialog.cancel'),
      onAction: () => showBluetooth(d.mac),
    });
  }

  /** Bluetooth and its permission, then the scan. */
  async function check() {
    phase = 'checking';
    await refreshUsb();
    try {
      const status = await BenthicCore.bluetoothStatus();
      // A computer plugged in by USB needs no Bluetooth: the choice step, without the scan (task 2026-12-16-612: no
      // « Bluetooth désactivé » screen then, a line under the USB section).
      bluetooth = 'on';
      const usbOnly = () => {
        if (!usbDevices.length) return false;
        bluetooth = status.permission === 'granted' && status.bluetooth === 'off' ? 'off' : 'other';
        phase = 'choose';
        if (retryPending && lastAttempt.computer?.transport) {
          retryPending = false;
          download(lastAttempt.computer);
        }
        return true;
      };
      if (status.permission !== 'granted') {
        if (usbOnly()) return;
        // iPhone (task 2026-12-26-679, ios-autorisation-bluetooth*): Benthic's explanation over the search, then iOS's
        // request; a refusal is the alert « Bluetooth non autorisé ».
        if (system === 'iphone') {
          phase = 'choose';
          if (status.permission === 'denied') bluetoothRefused();
          else bluetoothAsk = true;
          return;
        }
        phase = status.permission === 'denied' ? 'denied' : 'permission';
        return;
      }
      if (status.bluetooth === 'none') {
        if (!usbOnly()) phase = 'none';
      } else if (status.bluetooth === 'off') {
        if (!usbOnly()) phase = 'off';
      } else {
        phase = 'choose';
        if (retryPending && lastAttempt.computer) {
          retryPending = false;
          download(lastAttempt.computer);
        } else {
          scan();
        }
      }
    } catch (e) {
      console.error('Bluetooth status', e);
      phase = 'none';
    }
  }

  /** iPhone: the explanation of the Bluetooth permission is on screen (ios-autorisation-bluetooth). */
  let bluetoothAsk = $state(false);

  /** « Continuer »: iOS's request; allowed, the search starts. */
  async function continueBluetooth() {
    bluetoothAsk = false;
    try {
      const status = await BenthicCore.requestBluetoothPermission();
      if (status.permission === 'granted') check();
      else bluetoothRefused();
    } catch (e) {
      console.error('Bluetooth permission', e);
      bluetoothRefused();
    }
  }

  /** « Plus tard »: the download closes; the next one asks again. */
  function laterBluetooth() {
    bluetoothAsk = false;
    leaving = true;
    f7router.back();
  }

  /** iPhone: the alert « Bluetooth non autorisé » (ios-autorisation-bluetooth-refusee); then the refused state's screen. */
  function bluetoothRefused() {
    f7.dialog
      .create({
        title: t('permission.bluetooth.refusedTitle'),
        text: t('permission.bluetooth.refusedText'),
        buttons: [
          { text: t('dialog.ok'), onClick: () => (phase = 'denied') },
          {
            text: t('permission.settings'),
            bold: true,
            onClick: () => {
              phase = 'denied';
              void BenthicCore.openAppSettings().catch(() => {});
            },
          },
        ],
      })
      .open();
  }

  async function askPermission() {
    try {
      const status = await BenthicCore.requestBluetoothPermission();
      if (status.permission === 'granted') check();
      else phase = 'denied';
    } catch (e) {
      console.error('Bluetooth permission', e);
      phase = 'denied';
    }
  }

  async function turnOn() {
    try {
      await BenthicCore.enableBluetooth();
    } catch (e) {
      console.error('Turning Bluetooth on', e);
    }
    check();
  }

  async function scan() {
    found = {};
    try {
      await BenthicCore.startBluetoothScan({ durationMs: 60000 });
      scanning = true;
    } catch (e) {
      const code = errorCode(e);
      console.error('Bluetooth scan', code);
      scanning = false;
      if (code === 'BLUETOOTH_OFF') phase = 'off';
      else if (code === 'PERMISSION') phase = 'permission';
      else if (code === 'NO_BLUETOOTH') phase = 'none';
    }
  }

  /** A found device: its model when the name tells it, else chosen by the diver. @param {BluetoothDevice} d */
  function pick(d) {
    if (d.computer) {
      const { vendor, product } = d.computer;
      download(withClassic({ vendor, product, name: d.name, address: addressFor(d, transportsOf(vendor, product)) }));
    } else {
      choosing = { step: 'vendor', device: d, vendor: '' };
    }
  }

  /**
   * A plugged USB device: its model when it is known, else chosen by the diver among the USB models (from the vendor
   * when only the vendor is known).
   * @param {ReturnType<typeof usbRows>[number]} row
   */
  function pickUsb(row) {
    const { device, computer: model, label } = row;
    const transport = device.transport;
    if (model?.vendor && model.product) {
      download({ vendor: model.vendor, product: model.product, name: label, address: device.address, transport });
    } else {
      const vendor = model?.vendor && usbChoices(usbModels, transport).some((m) => m.vendor === model.vendor) ? model.vendor : '';
      pickerQuery = '';
      choosing = { step: vendor ? 'product' : 'vendor', device: null, vendor, usb: row, fromVendor: !vendor };
    }
  }

  /** A model touched in the USB chooser: remembered for this cable, then the download. @param {string} product */
  function pickUsbModel(product) {
    const c = choosing;
    if (!c?.usb || !product) return;
    choosing = null;
    rememberCable(c.usb.device, c.vendor, product);
    download({ vendor: c.vendor, product, name: c.usb.label, address: c.usb.device.address, transport: c.usb.device.transport });
  }

  /** The chooser answers the system Back (bc-cancel) with one step back. @param {HTMLElement} node */
  function backStep(node) {
    node.addEventListener('bc-cancel', pickerBack);
    return () => node.removeEventListener('bc-cancel', pickerBack);
  }

  /** ← of the USB chooser, Back, Escape: the models back to the makers (when it started there), else the list. */
  function pickerBack() {
    if (!choosing?.usb) return;
    pickerQuery = '';
    if (choosing.step === 'product' && choosing.fromVendor) choosing = { ...choosing, step: 'vendor', vendor: '' };
    else choosing = null;
  }

  /**
   * Over Bluetooth Low Energy, a device also paired as Bluetooth Classic is
   * tried once over Classic when the BLE link fails (Christian's choice):
   * its MAC goes with the request when the model has Classic.
   * @param {Computer} c
   * @returns {Computer}
   */
  function withClassic(c) {
    if (c.transport) return c;
    const d = found[macOf(c.address)];
    const classic = c.address.startsWith('LE:') && d?.classic && transportsOf(c.vendor, c.product)?.classic;
    return classic ? { ...c, classicAddress: d.mac } : c;
  }

  /**
   * `resume`: « Réessayer » after the connection was lost: the dives received before stay on the screen and count
   * with the new ones.
   * @param {Computer} c
   * @param {{ resume?: boolean }} [options]
   */
  async function download(c, { resume = false } = {}) {
    const run = ++runs;
    // A remembered computer over USB: its address says so.
    const usb = c.transport ?? usbTransportOf(c.address);
    if (usb) c = { ...c, transport: usb };
    c = withClassic(c);
    computer = c;
    retrying = false;
    lastAttempt.computer = c;
    lastAttempt.forceDownload = forceDownload;
    connected = false;
    stopping = false;
    unplugged = false;
    waitingCable = false;
    fraction = 0;
    smoother.reset();
    timeLeftEstimate.reset();
    timeLeft = null;
    if (!resume) {
      received = [];
      earlier = 0;
      divesBefore = diveIdsNow();
      lastBefore = lastOfLogbook();
    }
    phase = 'downloading';
    scanning = false;
    clockCard = null;
    console.info('Download from', c.vendor, c.product, c.address);
    // An error report of this path names the computer (task 2026-12-06-528).
    setReportComputer(`${c.vendor} ${c.product}`);
    try {
      const syncTime = settings.syncComputerClock;
      const call = BenthicCore.downloadDives({ ...c, forceDownload, defaultSalinity: downloadSalinity(settings.downloadWater), syncTime });
      running = call.catch(() => {});
      const result = await call;
      setReportComputer(`${c.vendor} ${c.product}`, result.firmware);
      await afterDownload(result);
      if (leaving || run !== runs) return;
      clockCard = takeClockCard(result, syncTime);
      recordDownload(c.address, received.map((d) => d.date));
      // The result stays on the screen: « Terminer » leaves (the quick entry and the message follow), « Voir dans le
      // carnet » shows the new dives. A computer that is not in the equipment yet (Benthic+) is offered on this
      // screen (task 2026-11-19-306).
      finished = result;
      // Dives noted by hand that these dives may complete (task 2026-12-17-614): offered before « finished ».
      const offer = result.downloaded ? await notedMergeOffer().catch((e) => (console.error('Dives noted by hand', e), null)) : null;
      if (leaving || run !== runs) return;
      if (offer) {
        mergeOffer = offer;
        merge.manual = !offer.plan.automatic;
        merge.choice = Object.fromEntries(offer.plan.guess);
        merge.open = 0;
        phase = 'merge';
        return;
      }
      phase = result.downloaded + earlier ? 'finished' : 'nothing';
    } catch (e) {
      const code = errorCode(e);
      console.error('Download', code, /** @type {any} */ (e)?.message);
      await afterDownload(null);
      if (run !== runs) return;
      // The pairing failed (a wrong code) or was cancelled: nothing was read, the dialog says so.
      if (code === 'PAIRING_FAILED' || code === 'PAIRING_CANCELLED' || phase === 'unpaired') {
        if (!leaving) phase = code === 'PAIRING_FAILED' && phase !== 'unpaired' ? 'pairingFailed' : 'unpaired';
        return;
      }
      // The dives received before the failure, offered as Subsurface-mobile does.
      let kept = 0;
      if (code === 'CANCELLED' || code === 'NOT_FOUND' || code === 'FAILED') {
        try {
          kept = (await BenthicCore.downloadPartial({ action: 'count' })).dives;
        } catch (err) {
          console.error('Dives received', err);
        }
      }
      if (leaving) {
        if (kept) BenthicCore.downloadPartial({ action: 'discard' }).catch(() => {});
        return;
      }
      if (code === 'CANCELLED') {
        leaving = true;
        f7router.back();
        if (kept) offerPartial(kept);
        else toast(t('download.cancelled'));
      } else if (code === 'NOT_FOUND') {
        leaving = true;
        f7router.navigate(
          `/download/failed?computer=${encodeURIComponent(c.product)}&reason=notFound&received=${kept}`,
          { reloadCurrent: true },
        );
      } else if (code === 'FAILED') {
        // Connection lost: the dives received are kept in the logbook (as « Garder » did on the failure screen), and
        // « Réessayer » reads on from where the computer stopped.
        if (kept) {
          try {
            await afterDownload(await BenthicCore.downloadPartial({ action: 'keep' }));
            earlier += kept;
          } catch (err) {
            console.error('Keeping the dives received', err);
          }
        }
        // Over USB, the cable pulled out: « Câble débranché » (task 2026-12-16-612).
        if (c.transport) {
          await refreshUsb();
          unplugged = !isPlugged(c, usbDevices);
        }
        phase = 'lost';
      } else if (code === 'USB_PERMISSION') {
        // Android's USB permission refused (task 2026-12-16-612): « Autorisation refusée », « Réessayer » asks again.
        phase = 'usbDenied';
      } else if (code === 'BLUETOOTH_OFF' || code === 'PERMISSION') {
        check();
      } else {
        phase = 'choose';
        const key = code === 'WRITE_LOCKED' ? 'edit.writeLocked' : 'download.cannotAdd';
        f7.dialog.create({ title: t('download.title'), text: t(key), buttons: [{ text: t('dialog.ok') }] }).open();
        scan();
      }
    }
  }

  /** Cancelled after some dives arrived: keep them or not (MD3 dialog). @param {number} n */
  function offerPartial(n) {
    f7.dialog
      .create({
        title: t('download.cancelledTitle'),
        text: t('download.cancelledKeep', { n }),
        buttons: [
          {
            text: t('download.dropReceived'),
            onClick: () => {
              BenthicCore.downloadPartial({ action: 'discard' }).catch(() => {});
              toast(t('download.cancelled'));
            },
          },
          { text: t('download.keepReceived', { n }), onClick: () => keepReceived() },
        ],
      })
      .open();
  }

  /** @param {string} text */
  function toast(text) {
    showSnackbar(text);
  }

  /** Back on the logbook after a download: the system may ask for a review, and the toast says what arrived. @param {import('benthic-core').DownloadResult} result */
  function afterSuccess(result) {
    // Merged with dives noted by hand: the last change is the merge, which the message offers to undo.
    if (mergedCount) return void offerMergedUndo();
    // After a file import whose merge was taken back: the import's own message.
    if (imported) return void offerUndo(importMessage);
    const done = { ...result, downloaded: doneCount };
    if (done.downloaded) setTimeout(() => askReviewAfterDownload({ dives: logbook.dives.length, error: !!logbook.error, conflict: !!logbook.conflict }), 1500);
    // New dives without a site: « Compléter la plongée » first, the message when it closes.
    if (done.downloaded && !startQuickEntry(f7router, done, divesBefore)) announceDownload(done);
  }

  /** The dive ids before the download, to tell the new dives. @type {Set<number>} */
  let divesBefore = new Set();
  /** The logbook's highest number and latest dive before the download: the numbers the new dives will take. */
  let lastBefore = { number: 0, date: '' };
  function lastOfLogbook() {
    let number = 0;
    let date = '';
    for (const d of logbook.dives) {
      if ((d.number ?? 0) > number) number = d.number ?? 0;
      if (d.date > date) date = d.date;
    }
    return { number, date };
  }

  /** The download that ended (new dives, or none). @type {import('benthic-core').DownloadResult|null} */
  let finished = $state(null);
  /** What the computer's clock did, shown above the dives (task 2026-12-01-473). @type {ReturnType<typeof takeClockCard>} */
  let clockCard = $state(null);
  /** Dives of earlier attempts of this download, kept in the logbook after a lost connection. */
  let earlier = $state(0);
  /** Every new dive of this download, those kept before a lost connection included. */
  const doneCount = $derived((finished?.downloaded ?? 0) + earlier);

  // ---- Dives noted by hand (task 2026-12-17-614, mock-ups *-telechargement-fusion*) ----

  /** What the merge step offers. @type {import('../lib/noted-merge.svelte.js').MergeOffer|null} */
  let mergeOffer = $state(null);
  /** The merge step's state: the screen where the diver pairs the dives, the noted dive chosen for each, the picker open. */
  let merge = $state({ manual: false, choice: /** @type {Record<number, number>} */ ({}), open: 0 });
  /** The dives merged: the end step says « N plongées complétées »; 0 when kept separate or undone. */
  let mergedCount = $state(0);
  let merging = $state(false);
  /** The pairs « Fusionner » takes: the guesses on the automatic screen, the diver's choices on the other. */
  const mergePairs = $derived(
    mergeOffer
      ? chosenPairs(mergeOffer.measured, merge.manual ? new Map(Object.entries(merge.choice).map(([k, v]) => [Number(k), v])) : mergeOffer.plan.guess)
      : [],
  );

  /** « Fusionner les N plongées »: one undoable step, then the end step with « N plongées fusionnées » and « Annuler ». */
  async function mergeNoted() {
    if (merging || !mergePairs.length) return;
    merging = true;
    try {
      await mergeNotedDives(mergePairs);
      mergedCount = mergePairs.length;
      phase = 'finished';
      offerMergedUndo();
    } catch (e) {
      console.error('Merge the dives noted by hand', e);
      const key = errorCode(e) === 'WRITE_LOCKED' ? 'edit.writeLocked' : 'download.cannotAdd';
      f7.dialog.create({ title: t('download.title'), text: t(key), buttons: [{ text: t('dialog.ok') }] }).open();
    } finally {
      merging = false;
    }
    if (!leaving) phase = 'finished';
  }

  /** « N plongées fusionnées » with « Annuler »: the dives come back separate, and the end step says so. */
  async function offerMergedUndo() {
    const n = mergedCount;
    await offerUndo(t('notedMerge.merged', { n }), () => {
      mergedCount = 0;
    });
    // On the end step the message sits above its buttons (android-telechargement-fin-fusion), not over them.
    const bar = phase === 'finished' && !desktopApp ? document.querySelector('.page.bc-download .bc-download--actions') : null;
    const shown = [...document.querySelectorAll('.toast.bc-undo-toast')].at(-1);
    if (bar && shown instanceof HTMLElement) shown.style.bottom = `${Math.round(window.innerHeight - bar.getBoundingClientRect().top + 8)}px`;
    // The desktop: at the bottom of the window, 420 px wide, over the dialog (bureau-telechargement-fin-fusion).
    if (desktopApp && shown instanceof HTMLElement) shown.classList.add('bc-download--merged-toast');
  }

  /** « Garder séparées »: the dives stay as they were added, the end step of today (after an import: its message). */
  function keepSeparate() {
    if (imported) {
      leaving = true;
      f7router.back();
      offerUndo(importMessage);
      return;
    }
    mergeOffer = null;
    phase = 'finished';
  }

  /** After a file import: « N plongées importées », the message « Garder séparées » shows. */
  let importMessage = '';

  async function addComputer() {
    const piece = await addOfferedComputer();
    if (piece) showSnackbar(t('gear.computerOffer.added', { name: piece.name }));
  }

  /** « Voir dans le carnet »: back, then the Logbook shows the new dives only. */
  function seeInLogbook() {
    if (!finished) return;
    const result = finished;
    const added = [...diveIdsNow()].filter((id) => !divesBefore.has(id));
    const ids = added.length ? added : (result.list?.mergedIds ?? []);
    putOffComputer();
    leaving = true;
    f7router.back();
    if (!imported) setTimeout(() => askReviewAfterDownload({ dives: logbook.dives.length, error: !!logbook.error, conflict: !!logbook.conflict }), 1500);
    if (mergedCount) offerMergedUndo();
    else if (imported) offerUndo(importMessage);
    else announceDownload({ ...result, downloaded: doneCount });
    showSection('logbook');
    if (ids.length) showDives(ids, logbook.prefs);
  }

  /** « Tout retélécharger… » of the « nothing new » step: asks first, then reads every dive of the same computer again. */
  function downloadAllAgain() {
    const c = lastAttempt.computer;
    if (!c) return;
    f7.dialog
      .create({
        title: t('download.nothing.confirmTitle'),
        text: t('download.forceAllText'),
        buttons: [
          { text: t('dialog.cancel') },
          {
            text: t('download.nothing.confirmButton'),
            onClick: () => {
              forceDownload = true;
              download(c);
            },
          },
        ],
      })
      .open();
  }

  /** « Réessayer » after the connection was lost; after « Câble débranché », once the cable is back. */
  function retryLost() {
    const c = lastAttempt.computer;
    if (!c) return;
    if (unplugged && !isPlugged(c, usbDevices)) {
      waitingCable = true;
      return;
    }
    download(c, { resume: true });
  }
  /** « Réessayer » touched with the cable still out: the download resumes when it is plugged back in. */
  let waitingCable = $state(false);
  $effect(() => {
    if (!waitingCable || phase !== 'lost') return;
    const c = lastAttempt.computer;
    if (c && isPlugged(c, usbDevices)) {
      waitingCable = false;
      download(c, { resume: true });
    }
  });

  /** The pairing's boxes: the code shown when it is to confirm, else the length the computer uses, or 6 when it is not known. */
  const pinKnown = $derived(pinLength(computer?.vendor ?? ''));
  const pinBoxes = $derived(pairingKind === 'confirmPin' ? Math.max(pairingCode.length, 1) : boxCount(pinKnown));
  const pinComplete = $derived(pairingKind === 'confirmPin' || pairingCodeComplete(pairingCode, pinKnown));

  /** « Appairer », Enter, « Oui, appairer »: the code goes to the system and the download goes on. */
  function pair() {
    if (phase !== 'pairing' || !pinComplete) return;
    phase = 'downloading';
    const pin = pairingKind === 'providePin' ? pairingCode : undefined;
    BenthicCore.answerBluetoothPairing({ confirmed: true, pin }).catch((e) => console.error('Pairing', e));
  }

  /** « Annuler », « Non », Escape, ✕ on a pairing step: the system's request is refused, then « Appairage annulé ». */
  function cancelPairing() {
    if (phase === 'pairing') BenthicCore.answerBluetoothPairing({ confirmed: false }).catch((e) => console.error('Pairing', e));
    phase = 'unpaired';
  }

  /** « Réessayer » after a wrong code or a cancelled pairing: the download again, which asks for a code again. */
  async function retryPairing() {
    const c = lastAttempt.computer;
    if (!c || pairingRetry) return;
    pairingRetry = true;
    try {
      await running;
    } finally {
      pairingRetry = false;
    }
    if (!leaving) download(c);
  }

  /** « Choisir un autre ordinateur »: back to the list. */
  function chooseAnother() {
    if (phase === 'usbDenied') {
      check();
      return;
    }
    phase = 'choose';
    scan();
  }

  /** « Réessayer » after Android's USB permission was refused: the download again, which asks again. */
  function retryUsbPermission() {
    if (lastAttempt.computer) download(lastAttempt.computer);
  }

  /** Escape on a pairing step cancels it (the dialog is a page: the back dispatcher leaves it alone). @param {KeyboardEvent} e */
  function onKeydown(e) {
    // The desktop's Ctrl+Z (⌘Z) undoes the merge from its end step, as « Annuler » of the message does.
    if (desktopApp && phase === 'finished' && mergedCount && (desktopMac ? e.metaKey : e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoLastChange()
        .then(() => (mergedCount = 0))
        .catch((err) => console.error('Undo', err));
      return;
    }
    if (e.key === 'Escape' && !e.isComposing && picking && !document.querySelector('.modal-in:not(.toast)')) {
      e.preventDefault();
      pickerBack();
      return;
    }
    if (e.key !== 'Escape' || e.isComposing || (phase !== 'pairing' && phase !== 'pairingFailed')) return;
    e.preventDefault();
    cancelPairing();
  }

  function close() {
    if (imported && phase !== 'finished') return keepSeparate();
    if (phase === 'pairing' || phase === 'pairingFailed') {
      cancelPairing();
      return;
    }
    if ((phase === 'finished' || phase === 'merge') && finished) {
      putOffComputer();
      leaving = true;
      f7router.back();
      afterSuccess(finished);
      return;
    }
    if (phase === 'downloading') {
      // The core stops at its next step (up to a dive's read); the screen
      // closes once it has.
      stopping = true;
      BenthicCore.cancelDownload().catch(() => {});
      return;
    }
    leaving = true;
    f7router.back();
  }

  onMount(async () => {
    navigation.downloadPanes++;
    if (imported) {
      const held = takeImportOffer();
      if (!held) {
        leaving = true;
        f7router.back();
        return;
      }
      importMessage = held.message;
      mergeOffer = held.offer;
      // The end step lists the imported dives as a download's, newest first as received (mock-ups *-telechargement-fin-fusion).
      divesBefore = diveIdsNow();
      received = [...held.offer.measured].reverse().map((d) => ({ date: d.date, maxDepthMm: d.maxDepthMm, durationSeconds: d.durationSeconds, profile: /** @type {any} */ (d).profile ?? [] }));
      finished = /** @type {any} */ ({ downloaded: 0 });
      merge.manual = !held.offer.plan.automatic;
      merge.choice = Object.fromEntries(held.offer.plan.guess);
      phase = 'merge';
      return;
    }
    listeners.push(
      await BenthicCore.addListener('bluetoothDevice', (/** @type {BluetoothDevice} */ d) => {
        found = { ...found, [d.mac]: { ...d, computer: confirmedComputer(d.name, d.computer) } };
      }),
      await BenthicCore.addListener('bluetoothScanStopped', () => {
        scanning = false;
      }),
      // The desktop on Windows and Linux: the computer asks for a code (task 2026-12-05-501).
      await BenthicCore.addListener('bluetoothPairing', (/** @type {{kind: string, pin?: string}} */ d) => {
        if (leaving || (phase !== 'downloading' && phase !== 'pairing')) {
          BenthicCore.answerBluetoothPairing({ confirmed: false }).catch(() => {});
          return;
        }
        pairingKind = d.kind === 'confirmPin' ? 'confirmPin' : 'providePin';
        pairingCode = pairingKind === 'confirmPin' ? String(d.pin ?? '').replace(/\D/g, '') : '';
        phase = 'pairing';
      }),
      await BenthicCore.addListener('downloadProgress', (/** @type {import('benthic-core').DownloadProgress} */ p) => {
        if (p.state === 'retrying') {
          // BLE failed: the dives of the first attempt are read again over Classic.
          retrying = true;
          received = [];
          fraction = 0;
          smoother.reset();
          timeLeftEstimate.reset();
          timeLeft = null;
          return;
        }
        connected = p.state === 'connected';
        const now = Date.now();
        smoother.report(p.fraction, now);
        for (let i = 0; i < p.newDives.length; i++) smoother.diveReceived(now);
        if (p.newDives.length) received = [...p.newDives.slice().reverse(), ...received];
        tickProgress(now);
      }),
    );
    if (USB_DOWNLOADS) try {
      usbModels = await BenthicCore.usbModels();
    } catch (e) {
      console.error('USB models', e);
    }
    try {
      models = await BenthicCore.bluetoothModels();
      // The remembered computers as the core holds them now.
      logbook.prefs = await BenthicCore.getPrefs();
    } catch (e) {
      console.error('Bluetooth models', e);
    }
    check();
  });

  // A cable plugged in or pulled out shows on the choice step; after « Câble débranché », « Réessayer » waits for it.
  $effect(() => {
    if (!USB_DOWNLOADS || (phase !== 'choose' && !(phase === 'lost' && unplugged))) return;
    const timer = setInterval(refreshUsb, 2000);
    return () => clearInterval(timer);
  });

  // Bluetooth unusable and the last cable pulled out: the Bluetooth screens again.
  $effect(() => {
    if (phase === 'choose' && bluetooth !== 'on' && !usbDevices.length && !choosing) check();
  });

  // The bar moves on between the core's reports (lib/progress-smoothing.js).
  $effect(() => {
    if (phase !== 'downloading') return;
    const timer = setInterval(() => tickProgress(Date.now()), 250);
    return () => clearInterval(timer);
  });

  onDestroy(() => {
    setReportComputer('');
    // Left with Back or the menu while downloading: the download stops.
    const downloading = (phase === 'downloading' || phase === 'pairing') && !leaving;
    navigation.downloadPanes--;
    leaving = true;
    for (const l of listeners) l.remove();
    BenthicCore.stopBluetoothScan().catch(() => {});
    if (phase === 'pairing') BenthicCore.answerBluetoothPairing({ confirmed: false }).catch(() => {});
    if (downloading) BenthicCore.cancelDownload().catch(() => {});
  });

  /** The chooser's models: the Bluetooth ones, or the USB ones with the device's transport. */
  const chooserModels = $derived(choosing?.usb ? usbChoices(usbModels, choosing.usb.device.transport) : models);
  const vendorOptions = $derived(chooserModels.map((m) => ({ value: m.vendor, label: m.vendor })));
  const chosenVendor = $derived(choosing ? choosing.vendor : '');
  const productOptions = $derived(
    (chooserModels.find((m) => m.vendor === chosenVendor)?.products ?? []).map((p) => ({ value: p.name, label: p.name })),
  );
  /** Which device the texts and the frame are for (« le téléphone », « l’iPhone », « la tablette »; the desktop dialog). */
  const kind = $derived(desktopApp ? 'desktop' : !layout.phone ? 'tablet' : theme.ios ? 'iphone' : 'phone');
  /** Which system's words: the permission texts name Android or iOS, the settings are those of the Android device, the iPhone or the iPad. */
  const system = $derived(!theme.ios ? 'android' : layout.split ? 'ipad' : 'iphone');
  /** The Android phone and tablet « Autoriser le Bluetooth » of task 679 (android-telechargement-autorisation): the bold
   * line, the 48 px icon and the blue 56 px button; the desktop and iOS keep theirs. */
  const androidPermission = $derived(phase === 'permission' && !theme.ios && !desktopApp);
  const percent = $derived(Math.round(fraction * 100));
  const product = $derived(computer?.product ?? '');
  /** The hint pill under the ring; none over USB (task 2026-12-05-515). */
  const keepNear = $derived(keepNearKey(kind, product, overUsb(computer)));
  /** « 2 plongées reçues », with « · environ 1 min restante » when the time left shows. */
  const receivedLine = $derived.by(() => {
    const count = received.length ? t('download.progress.received', { n: received.length }) : t('download.progress.none');
    if (!timeLeft) return count;
    const time = timeLeft.unit === 'less' ? t('download.progress.timeLeft.less') : t('download.progress.timeLeft.min', { n: timeLeft.n });
    return t('download.progress.withTime', { received: count, time });
  });

  /** The first time and nothing seen yet: the search step (the desktop dialog lists its sections instead). */
  const searching = $derived(phase === 'choose' && !desktopApp && !remembered.length && !nearby.length && !usbList.length);
  /** The connection step: nothing came from the computer yet (the desktop's pairing goes through the system). */
  const connecting = $derived(phase === 'downloading' && !connected && !received.length && !desktopApp);
  /** The USB chooser (task 2026-12-16-612): « Choisir le fabricant », then « Choisir le modèle », in the page itself. */
  const picking = $derived(phase === 'choose' && !!choosing?.usb);
  const pickerTitle = $derived(picking ? (choosing?.step === 'vendor' ? t('download.usbPicker.vendorTitle') : t('download.chooseModel')) : '');
  /** The steps with a ⋮ menu. */
  const hasMenu = $derived(phase === 'choose' && !picking);
  /** Leaving at once is « Annuler » while a choice or a download is open, « Fermer » once it ended. */
  // The merge's end step keeps « Annuler », as drawn (ios-telechargement-fin-fusion).
  const closeText = $derived((phase === 'finished' && !mergedCount) || phase === 'nothing' || phase === 'lost' || phase === 'unpaired' ? t('download.close') : t('download.cancel'));
  const showActions = $derived(['downloading', 'merge', 'finished', 'nothing', 'lost', 'permission', 'denied', 'off', 'pairing', 'pairingFailed', 'unpaired', 'usbDenied'].includes(phase));

  /** The dives of the list, newest first; once they are in the logbook, with their number. */
  const diveRows = $derived.by(() => {
    const numbers = new Map(phase === 'finished' || phase === 'lost' ? logbook.dives.filter((d) => !divesBefore.has(d.id)).map((d) => [d.date, d.number]) : []);
    const rows = received.map((d, i) => ({ key: `${d.date}-${i}`, ...d, number: numbers.get(d.date) }));
    // While the download runs, the numbers the dives will take (« Plongée 12 », mock-ups *-telechargement-encours).
    const expected = expectedNumbers(rows, lastBefore);
    // Merged with dives noted by hand: « N° 41 · Mary’s Place » (mock-ups *-telechargement-fin-fusion).
    const sites = new Map(mergedCount ? logbook.dives.filter((d) => !divesBefore.has(d.id)).map((d) => [d.date, d.site]) : []);
    return rows.map((r, i) => {
      const number = r.number || expected[i];
      const site = sites.get(r.date);
      return { ...r, number, title: site && number ? t('notedMerge.diveTitle', { n: number, site }) : undefined };
    });
  });
  /** iOS: the merge's screens draw « Annuler » as plain text under a ruled bar, not in a glass pill (ios-telechargement-*fusion*). */
  const plainNav = $derived(theme.ios && (phase === 'merge' || (phase === 'finished' && !!mergedCount)));
  /** After a merge the list reads oldest first, as the mock-ups *-telechargement-fin-fusion draw it. */
  const endRows = $derived(mergedCount ? [...diveRows].reverse() : diveRows);
  /** « 2026-11-08, 8 h 05 » on the merge's end step, as drawn (whatever the formats of Settings). @param {string} iso */
  const mergedWhen = (iso) => t('download.diveWhen', { date: t('notedMerge.date', whenParts(iso)), time: t('notedMerge.time', whenParts(iso)) });

  /** « Shearwater · dernier téléchargement le … », or the vendor alone before any download from this device. @param {Computer} c */
  function lastLine(c) {
    const record = recordOf(c.address);
    if (record) return t('download.lastDownload', { vendor: c.vendor, date: formatInstantDate(Date.parse(record.at)) });
    return usbTransportOf(c.address) ? usbCableLine(c.vendor) : t('download.vendorBluetooth', { vendor: c.vendor });
  }

  /** « Suunto · câble USB », « FTDI · câble USB » (task 2026-12-16-612). @param {string} maker */
  function usbCableLine(maker) {
    return t('download.vendorUsb', { vendor: maker });
  }

  /** « Dernière plongée reçue : … » of the computer just read, when this device knows it. */
  const lastDiveText = $derived.by(() => {
    const date = lastAttempt.computer ? recordOf(lastAttempt.computer.address)?.lastDive : '';
    return date ? t('download.nothing.last', { date: formatDateTime(date) }) : '';
  });

  const moreMenuId = `bc-download-more-${uid}`;
  /** @param {MouseEvent} e */
  function openMore(e) {
    f7.popover.open(`#${moreMenuId}`, /** @type {HTMLElement} */ (e.currentTarget));
  }

  /** « Aide au téléchargement »: what to check, as a numbered list. */
  function openHelp() {
    const steps = [t('download.search.on'), t('download.search.bluetooth'), t(`download.search.near.${kind}`), t('download.search.otherApp')];
    f7.dialog
      .create({
        title: t('download.help'),
        content: `<div class="dialog-text"><ol class="bc-download--help">${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol></div>`,
        buttons: [{ text: t('download.helpClose') }],
      })
      .open();
  }
</script>

{#snippet avatar(/** @type {string} */ vendor, /** @type {string} */ product, /** @type {number} */ size = 40, /** @type {'bluetooth'|'usb'} */ link = 'bluetooth', /** @type {number|undefined} */ radius = undefined)}
  {#snippet bluetoothAvatar()}
    <span class="bc-download--avatar" class:bc-download--avatar-usb={link === 'usb'} style:--bc-download-avatar="{size}px" aria-hidden="true"><Icon name={link} size={Math.round(size / 2)} /></span>
  {/snippet}
  <!-- A model with a photo shows it (40 dp tile in the rows, 72 dp on the remembered computer's card); the others keep the Bluetooth or USB circle (tasks 2026-11-19-303). -->
  {#if product}
    <span class="bc-download--photo" aria-hidden="true"><DcTile model={product} {vendor} {size} {radius} fallback={bluetoothAvatar} /></span>
  {:else}
    {@render bluetoothAvatar()}
  {/if}
{/snippet}

<svelte:window onkeydown={onKeydown} />

<Page class="bc-download bc-download--{kind}">
  {#if !desktopApp}
    <Navbar class={plainNav ? 'bc-download--plain-nav' : ''} title={pickerTitle || (imported ? t('logbook.importTitle') : t('download.title'))}>
      {#snippet left()}
        {#if picking}
          <Link iconOnly onClick={pickerBack}><Icon name="arrowBack" /><span class="bc-sr-only">{t('common.back')}</span></Link>
        {:else if theme.ios}
          <Link onClick={close}>{closeText}</Link>
        {:else}
          <Link iconOnly onClick={close}>
            <Icon name="close" /><span class="bc-sr-only">{closeText}</span>
          </Link>
        {/if}
      {/snippet}
      {#snippet right()}
        {#if hasMenu}
          <Link iconOnly onClick={openMore}>
            <Icon name={theme.ios ? 'ellipsis' : 'more'} size={theme.ios ? 28 : 24} weight={theme.ios ? 1.8 : 4} /><span class="bc-sr-only">{t('download.menu')}</span>
          </Link>
        {/if}
      {/snippet}
    </Navbar>
  {/if}

  {#snippet offerIcon()}
    <span class="bc-download--offer-icon" aria-hidden="true"><Icon name="wristComputer" size={28} weight={1.8} /></span>
  {/snippet}

  <!-- The Bluetooth states (task 2026-11-24-378): the flow's own layout, a blue 96 px disc, a centred title and text; the buttons are the bar's. -->
  {#snippet bluetoothState()}
    <div class="bc-download--center" class:bc-download--center-permission={phase === 'permission'}>
      <span class="bc-download--disc bc-download--disc-bluetooth" aria-hidden="true"><Icon name={phase === 'none' ? 'bluetoothOff' : 'bluetooth'} size={androidPermission ? 48 : 44} weight={2} /></span>
      <h1 class="bc-download--title">{t(`download.${phase}.title`)}</h1>
      <p class="bc-download--text">
        {phase === 'permission' ? t(`download.permission.text.${system === 'android' ? 'android' : 'ios'}`) : phase === 'denied' ? t(`download.denied.text.${system}`) : t(`download.${phase}.text`)}
        <!-- The bold sentence of every permission's explanation (task 2026-12-26-679, android-telechargement-autorisation). -->
        {#if androidPermission}<br /><strong class="bc-download--text-action">{t('download.permission.action')}</strong>{/if}
      </p>
    </div>
  {/snippet}

  <!-- « Votre ordinateur »: the remembered computer on a large card, its state, and the button that starts the download. -->
  {#snippet mine(/** @type {Computer} */ c, /** @type {boolean} */ interactive)}
    {@const overUsb = !!usbTransportOf(c.address)}
    {@const seen = overUsb ? isPlugged(c, usbDevices) : !!found[macOf(c.address)]}
    <div class="bc-download--mine">
      <div class="bc-download--mine-head">
        {@render avatar(c.vendor, c.product, desktopApp ? 48 : 72, overUsb ? 'usb' : 'bluetooth')}
        <span class="bc-download--texts">
          <span class="bc-download--name">{c.product}</span>
          <span class="bc-download--supporting">{lastLine(c)}</span>
          {#if interactive}
            <span class="bc-download--seen" class:bc-download--seen-ok={seen}>
              {#if seen && overUsb}<span class="bc-download--seen-icon" aria-hidden="true"><Icon name="usb" size={16} /></span>{:else}<span class="bc-download--dot" aria-hidden="true"></span>{/if}{seen ? t(overUsb ? 'download.plugged' : 'download.inRange') : t('download.notSeen')}
            </span>
          {/if}
        </span>
        {#if interactive && desktopApp}
          <button type="button" class="bc-download--primary" aria-label={t('download.downloadFrom', { name: c.product })} onclick={() => download(c)}>
            <Icon name="download" size={20} />{t('download.action')}
          </button>
        {/if}
      </div>
      {#if interactive && !desktopApp}
        <button type="button" class="bc-download--primary bc-download--primary-block" aria-label={t('download.downloadFrom', { name: c.product })} onclick={() => download(c)}>
          <Icon name="download" size={22} />{t('download.action')}
        </button>
      {/if}
    </div>
  {/snippet}

  <!-- The computer's clock after the download (task 2026-12-01-473): one card above the dives. -->
  {#snippet clock()}
    {#if clockCard}
      {@const texts = clockTexts(clockCard, product)}
      <div class="bc-download--clock" class:bc-download--clock-set={clockCard.kind === 'set'} role="status">
        <span class="bc-download--clock-icon" aria-hidden="true"><Icon name="clock" size={24} /></span>
        <span class="bc-download--texts">
          <span class="bc-download--clock-title">{texts.title}</span>
          {#if texts.text}<span class="bc-download--supporting">{texts.text}</span>{/if}
        </span>
      </div>
    {/if}
  {/snippet}

  {#snippet diveList(/** @type {boolean} */ chip, /** @type {boolean} */ heading = true, /** @type {string} */ title = t('download.received'))}
    {#if received.length}
      {#if heading}<h2 class="bc-download--subheader bc-download--list-heading">{title}</h2>{/if}
      <div class="bc-download--dives"><DownloadDives dives={endRows} prefs={logbook.prefs} {chip} whenText={mergedCount ? mergedWhen : undefined} minutes={!!mergedCount} /></div>
    {/if}
  {/snippet}

  {#snippet actions()}
    <div class="bc-download--actions" class:bc-download--actions-bar={!desktopApp} class:bc-download--actions-hug={phase === 'downloading'}>
      {#if phase === 'permission'}
        <button type="button" class="bc-download--filled" class:bc-download--filled-permission={androidPermission} onclick={askPermission}>{t('download.permission.button')}</button>
      {:else if phase === 'denied'}
        <button type="button" class="bc-download--filled" onclick={() => BenthicCore.openAppSettings()}>{t('download.denied.button')}<ExternalMark size={theme.ios ? 17 : 15} /></button>
        <button type="button" class="bc-text-button" onclick={askPermission}>{t('download.denied.again')}</button>
      {:else if phase === 'off'}
        <button type="button" class="bc-download--filled bc-download--filled-blue" onclick={turnOn}>{t('download.off.button')}</button>
      {:else if phase === 'downloading'}
        <button type="button" class="bc-outlined-button" disabled={stopping} onclick={close}>{stopping ? t('download.stopping') : t('download.stop')}</button>
      {:else if phase === 'pairing' && pairingKind === 'confirmPin'}
        <button type="button" class="bc-download--pair" onclick={pair}>{t('download.pairing.yes')}</button>
        <button type="button" class="bc-text-button bc-download--pair-text" onclick={cancelPairing}>{t('download.pairing.no')}</button>
      {:else if phase === 'pairing'}
        <button type="button" class="bc-download--pair" disabled={!pinComplete} onclick={pair}>{t('download.pairing.pair')}</button>
        <button type="button" class="bc-text-button bc-download--pair-text" onclick={cancelPairing}>{t('download.cancel')}</button>
      {:else if phase === 'pairingFailed'}
        <button type="button" class="bc-download--pair" onclick={retryPairing}>{t('download.pairing.retry')}</button>
        <button type="button" class="bc-text-button bc-download--pair-text" onclick={cancelPairing}>{t('download.cancel')}</button>
      {:else if phase === 'unpaired'}
        <button type="button" class="bc-download--pair" onclick={retryPairing}>{t('download.pairing.retry')}</button>
        <button type="button" class="bc-text-button bc-download--pair-text" onclick={chooseAnother}>{t('download.pairing.cancelled.other')}</button>
      {:else if phase === 'usbDenied'}
        <button type="button" class="bc-download--primary" onclick={retryUsbPermission}>{#if !desktopApp}<Icon name="refresh" size={20} />{/if}{t('download.lost.retry')}</button>
        <button type="button" class="bc-text-button" onclick={chooseAnother}>{t('download.pairing.cancelled.other')}</button>
      {:else if phase === 'lost'}
        <button type="button" class="bc-download--primary" disabled={waitingCable} onclick={retryLost}>{#if !desktopApp}<Icon name="refresh" size={20} />{/if}{t('download.lost.retry')}</button>
        <button type="button" class="bc-text-button" onclick={close}>{t('download.close')}</button>
      {:else if phase === 'nothing'}
        <button type="button" class="bc-download--primary" onclick={close}>{t('download.end')}</button>
        <button type="button" class="bc-text-button" onclick={downloadAllAgain}>{t('download.forceAllEllipsis')}</button>
      {:else if phase === 'merge'}
        {#if !merge.manual && !desktopApp}
          <button type="button" class="bc-text-button bc-download--merge-pairs bc-download--merge-link" onclick={() => (merge.manual = true)}><Icon name="pencilLine" size={18} weight={2} />{t('notedMerge.changePairs')}</button>
        {/if}
        <button type="button" class="bc-download--primary" disabled={merging || !mergePairs.length} onclick={mergeNoted}>{t('notedMerge.merge', { n: mergePairs.length })}</button>
        <button type="button" class="bc-text-button bc-download--merge-link" disabled={merging} onclick={keepSeparate}>{t('notedMerge.keepSeparate')}</button>
        {#if !merge.manual && desktopApp}
          <button type="button" class="bc-text-button bc-download--merge-pairs bc-download--merge-link" onclick={() => (merge.manual = true)}><Icon name="pencilLine" size={18} weight={2} />{t('notedMerge.changePairs')}</button>
        {/if}
      {:else if phase === 'finished'}
        <button type="button" class="bc-download--primary" onclick={seeInLogbook}>{t('download.seeInLogbook')}</button>
        {#if !(desktopApp && computerOffer.computer)}
          <button type="button" class="bc-text-button" class:bc-download--merge-link={mergedCount} class:bc-download--merge-end={mergedCount} onclick={close}>{t('download.end')}</button>
        {/if}
      {/if}
    </div>
  {/snippet}

  <div class={desktopApp ? 'bc-download--dialog' : 'bc-download--frame'}>
    {#if desktopApp}
      <header class="bc-download--dialog-head" class:bc-download--dialog-head-merged={phase === 'finished' && !!mergedCount}>
        {#if picking}
          <button type="button" class="bc-icon-button bc-download--back" aria-label={t('common.back')} onclick={pickerBack}><Icon name="arrowBack" /></button>
        {/if}
        <h1>{pickerTitle || (imported ? t('logbook.importTitle') : t('download.title'))}</h1>
        {#if hasMenu}
          <button type="button" class="bc-icon-button" aria-label={t('download.menu')} onclick={openMore}><Icon name="more" weight={4} /></button>
        {/if}
        <button type="button" class="bc-icon-button" aria-label={closeText} onclick={close}><Icon name="close" /></button>
      </header>
    {/if}

    <div class="bc-download--content" class:bc-download--with-bar={showActions && !desktopApp} class:bc-download--with-merge-bar={phase === 'merge' && !desktopApp}>
      {#if phase === 'checking'}
        <div class="bc-download--state" aria-busy="true"></div>
      {:else if phase === 'none' || phase === 'permission' || phase === 'denied' || phase === 'off'}
        {@render bluetoothState()}
      {:else if searching}
        <!-- First time, nothing found yet: pulsing rings around a Bluetooth disc and the three things to do. -->
        <div class="bc-download--center">
          <DownloadRing size={200}><span class="bc-download--bt-disc"><Icon name="bluetooth" size={40} /></span></DownloadRing>
          <h1 class="bc-download--title">{t('download.search.title')}</h1>
          <p class="bc-download--text">{t('download.search.text')}</p>
          <ol class="bc-download--steps">
            {#each ['on', 'bluetooth', 'near'] as step, i (step)}
              <li>
                <span class="bc-download--number" aria-hidden="true">{i + 1}</span>
                <span>{step === 'near' ? t(`download.search.near.${kind}`) : t(`download.search.${step}`)}</span>
              </li>
            {/each}
          </ol>
          <button type="button" class="bc-text-button" onclick={openHelp}>{t('download.search.missing')}</button>
          {#if !scanning}<button type="button" class="bc-text-button" onclick={scan}>{t('download.searchAgain')}</button>{/if}
        </div>
      {:else if phase === 'choose' && picking && choosing?.usb}
        <!-- The USB chooser (task 2026-12-16-612, *-telechargement-usb-fabricant and -modele): the makers whose computers
             download by USB, then that maker's USB models; touching a model starts the download. -->
        {@const row = choosing.usb}
        {@const vendorStep = choosing.step === 'vendor'}
        {@const query = pickerQuery.trim().toLowerCase()}
        {@const options = (vendorStep ? vendorOptions : productOptions).filter((o) => !query || o.label.toLowerCase().includes(query))}
        <!-- The system Back (lib/back-button.js) sends bc-cancel: one step back. -->
        <div class="bc-download--picker" class:bc-download--picker-wide={kind === 'tablet'} {@attach backStep}>
          <p class="bc-download--picker-intro">
            <span class="bc-download--picker-cable"><Icon name="usb" size={16} />{usbCableLine(row.maker)}{vendorStep ? '' : ` · ${choosing.vendor}`}</span>
            {#if vendorStep}<br />{t('download.usbPicker.vendorText')}{/if}
          </p>
          <label class="bc-download--picker-search">
            <Icon name="search" size={20} />
            <input type="search" bind:value={pickerQuery} placeholder={vendorStep ? t('download.usbPicker.vendorSearch') : t('download.usbPicker.productSearch')} aria-label={vendorStep ? t('download.usbPicker.vendorSearch') : t('download.usbPicker.productSearch')} enterkeyhint="search" />
            {#if pickerQuery}<SearchClear onclear={() => (pickerQuery = '')} />{/if}
          </label>
          <h2 class="bc-download--subheader">{vendorStep ? t('download.usbPicker.vendors') : t('download.usbPicker.products', { vendor: choosing.vendor })}</h2>
          {#if options.length}
            <ul class="bc-download--rows bc-download--picker-list">
              {#each options as o (o.value)}
                <li>
                  <button
                    type="button"
                    class="bc-download--picker-row"
                    onclick={() => {
                      if (!choosing) return;
                      if (vendorStep) {
                        pickerQuery = '';
                        choosing = { ...choosing, step: 'product', vendor: o.value };
                      } else pickUsbModel(o.value);
                    }}
                  >
                    <span class="bc-download--picker-name">{o.label}</span><Icon name="chevron" size={20} />
                  </button>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="bc-download--empty">{t('download.noneFound')}</p>
          {/if}
          {#if !vendorStep}<p class="bc-download--picker-note">{t('download.usbPicker.remember')}</p>{/if}
        </div>
      {:else if phase === 'choose'}
        <p class="bc-download--hint">{bluetooth !== 'on' ? t('download.hintUsbOnly') : usbDevices.length && (kind === 'phone' || kind === 'tablet') ? t(`download.hintUsb.${kind}`) : t(`download.hint.${kind}`)}</p>
        {#if forceDownload}<p class="bc-download--force" role="status">{t('download.forceOn')}</p>{/if}

        {#if rememberedShown.length}
          <h2 class="bc-download--subheader">{rememberedShown.length > 1 ? t('download.mineMany') : t('download.mine')}</h2>
          {#each rememberedShown as c (c.address)}{@render mine(c, true)}{/each}
        {/if}

        {#if usbList.length}
          <!-- « Branché par USB » (task 2026-12-16-612, *-telechargement-usb-*): each plugged computer, its model or
               « Choisir le modèle »; a device that cannot be read, greyed and inert. -->
          <h2 class="bc-download--subheader">{t('download.usb')}</h2>
          <ul class="bc-download--rows bc-download--usb">
            {#each usbList as row (row.device.address)}
              {@const known = !!(row.computer?.vendor && row.computer.product)}
              {#if !row.supported}
                <li class="bc-download--nearby bc-download--unsupported" aria-disabled="true">
                  <div class="bc-download--row">
                    {@render avatar('', '', 40, 'usb')}
                    <span class="bc-download--texts">
                      <span class="bc-download--headline">{row.device.name || t('download.usbUnknownDevice')}</span>
                      <span class="bc-download--supporting">{t('download.usbUnsupported')}</span>
                    </span>
                  </div>
                </li>
              {:else}
                <li class="bc-download--nearby">
                  <div class="bc-download--row">
                    {@render avatar(row.computer?.vendor ?? '', known ? (row.computer?.product ?? '') : '', 40, 'usb')}
                    <span class="bc-download--texts">
                      <span class="bc-download--headline">{known ? row.computer?.product : usbCableLine(row.label)}</span>
                      <span class="bc-download--supporting">{known ? usbCableLine(row.computer?.vendor ?? '') : t('download.unknownModel')}</span>
                    </span>
                    {#if known}
                      <button type="button" class="bc-tonal-button bc-download--get" aria-label={t('download.downloadFrom', { name: row.computer?.product ?? '' })} onclick={() => pickUsb(row)}>{t('download.action')}</button>
                    {:else}
                      <button type="button" class="bc-outlined-button" onclick={() => pickUsb(row)}>{t('download.chooseModel')}</button>
                    {/if}
                  </div>
                </li>
              {/if}
            {/each}
          </ul>
        {/if}

        {#if bluetooth === 'off'}
          <p class="bc-download--bt-off">
            {t('download.bluetoothOffUsb')}
            <button type="button" class="bc-download--link" onclick={turnOn}>{t('download.off.button')}</button>
          </p>
        {/if}

        {#if bluetooth === 'on'}
        {@const btHeading = desktopApp || usbDevices.length > 0}
        <h2 class="bc-download--subheader">
          {btHeading ? t('download.bluetoothNearby') : t('download.others')}
          {#if scanning}{#if theme.ios}<span class="bc-download--spinner" role="status" aria-label={t('download.searching')}></span>{:else}<LoadingIndicator size={20} label={t('download.searching')} />{/if}{/if}
        </h2>
        {#if nearby.length}
          <ul class="bc-download--rows">
            {#each nearby as d (d.mac)}
              <li class="bc-download--nearby">
                <div class="bc-download--row">
                  {@render avatar(d.computer?.vendor ?? '', d.computer?.product ?? '')}
                  <span class="bc-download--texts">
                    <span class="bc-download--headline">{d.computer ? d.computer.product : d.name}</span>
                    <span class="bc-download--supporting">
                      {d.computer ? (btHeading ? d.computer.vendor : t('download.vendorBluetooth', { vendor: d.computer.vendor })) : t('download.unknownModel')}
                    </span>
                  </span>
                  {#if d.computer}
                    <button type="button" class="bc-tonal-button bc-download--get" aria-label={t('download.downloadFrom', { name: d.computer.product })} onclick={() => pick(d)}>{t('download.action')}</button>
                  {:else}
                    <button type="button" class="bc-outlined-button" onclick={() => pick(d)}>{t('download.chooseModel')}</button>
                  {/if}
                </div>
                <button type="button" class="bc-download--more" aria-label={t('download.moreFor', { name: d.computer ? d.computer.product : d.name })} onclick={(e) => openDeviceMenu(e, d)}><Icon name="more" weight={4} /></button>
              </li>
            {/each}
          </ul>
          <Popover id={deviceMenuId} class="bc-menu" backdrop={false}>
            <List noChevron>
              <MenuItem icon="visibilityOff" text={t('download.notAComputer')} onclick={hideDevice} />
            </List>
          </Popover>
        {:else}
          <p class="bc-download--empty">{scanning ? t('download.searching') : t('download.noneFound')}</p>
        {/if}
        {#if !scanning}
          <div class="bc-download--again"><button type="button" class="bc-outlined-button" onclick={scan}>{t('download.searchAgain')}</button></div>
        {/if}
        {/if}
      {:else if phase === 'pairing' || phase === 'pairingFailed'}
        <!-- The computer asks for a code (desktop, Windows and Linux; mock-ups bureau-telechargement-code and -code-erreur). -->
        {@const confirming = pairingKind === 'confirmPin'}
        {@const failed = phase === 'pairingFailed'}
        <div class="bc-download--center bc-download--pairing">
          <span class="bc-download--disc bc-download--disc-pairing" aria-hidden="true"><Icon name="bluetoothLock" size={48} weight={2} /></span>
          <h1 class="bc-download--title">{confirming ? t('download.pairing.confirmTitle', { product }) : t('download.pairing.title', { product })}</h1>
          {#if !confirming}<p class="bc-download--text">{t('download.pairing.text', { product })}</p>{/if}
        </div>
        <PairingCodeField
          bind:value={pairingCode}
          length={pinBoxes}
          accessibleLabel={pinKnown || confirming ? t('download.pairing.field', { n: pinBoxes }) : t('download.pairing.fieldRange')}
          complete={failed || pinComplete}
          readonly={confirming || failed}
          error={failed}
          describedby={confirming ? undefined : pinHelpId}
          autofocus={!failed && !confirming}
          onsubmit={failed ? retryPairing : pair}
        />
        {#if failed}
          <p class="bc-download--pin-help bc-download--pin-error" id={pinHelpId} role="alert">
            <Icon name="error" size={18} />{t('download.pairing.wrong', { product })}
          </p>
        {:else if !confirming}
          <p class="bc-download--pin-help" id={pinHelpId}>{pinKnown ? t('download.pairing.help', { n: pinKnown, product }) : t('download.pairing.helpRange', { product })}</p>
        {/if}
        {#if !confirming}
          <p class="bc-download--note"><Icon name="info" size={20} /><span>{t('download.pairing.note', { product })}</span></p>
        {/if}
      {:else if phase === 'unpaired'}
        <!-- The pairing was cancelled (mock-up bureau-telechargement-code-annule). -->
        <div class="bc-download--center bc-download--pairing">
          <span class="bc-download--disc bc-download--disc-unpaired" aria-hidden="true"><Icon name="bluetoothCrossed" size={48} weight={2} /></span>
          <h1 class="bc-download--title">{t('download.pairing.cancelled.title')}</h1>
          <p class="bc-download--text">{t('download.pairing.cancelled.text', { product })}</p>
        </div>
        <p class="bc-download--note"><Icon name="info" size={20} /><span>{t('download.pairing.cancelled.note', { product })}</span></p>
      {:else if connecting}
        <!-- Connection: the computer's picture in pulsing rings; the system's pairing dialog shows over it the first time. -->
        <div class="bc-download--center">
          <DownloadRing size={200}>{@render avatar(computer?.vendor ?? '', product, 88)}</DownloadRing>
          <h1 class="bc-download--title">{product ? t('download.connect.title', { product }) : t('download.connect.titleNoName')}</h1>
          {#if kind !== 'desktop'}<p class="bc-download--text">{t(`download.connect.pairing.${kind}`)}</p>{/if}
        </div>
      {:else if phase === 'downloading'}
        <div class="bc-download--center bc-download--progress">
          <DownloadRing value={fraction} percent={fraction > 0 ? `${percent} %` : ''} label={t('download.progressLabel')} size={168}>
            {@render avatar(computer?.vendor ?? '', product, 72, undefined, 16)}
          </DownloadRing>
          <!-- Task 2026-12-05-515: what is happening, the dives received and the time left, the hint pill (none over USB). -->
          <h1 class="bc-download--reading">
            {#if product}
              {forceDownload ? t('download.progress.readingAll', { product }) : t('download.progress.reading', { product })}
            {:else}
              {t('download.progress.readingNoName')}
            {/if}
          </h1>
          <p class="bc-download--received">{receivedLine}</p>
          {#if keepNear}<p class="bc-download--keep-near"><Icon name={overUsb(computer) ? 'usb' : 'bluetooth'} size={16} />{t(keepNear, { product })}</p>{/if}
          {#if retrying}<p class="bc-download--retrying" role="status">{t('download.retryingClassic')}</p>{/if}
        </div>
        {@render diveList(true)}
      {:else if phase === 'lost'}
        <div class="bc-download--center">
          {#if unplugged}
            <!-- The cable pulled out during the download (task 2026-12-16-612, *-telechargement-usb-debranche). -->
            <span class="bc-download--disc bc-download--disc-alarm" aria-hidden="true"><Icon name="usbOff" size={48} weight={1.8} /></span>
            <h1 class="bc-download--title">{t('download.unplugged.title')}</h1>
            <p class="bc-download--text">{earlier ? t('download.unplugged.text', { n: earlier }) : t('download.unplugged.text.none')}</p>
          {:else}
            <span class="bc-download--disc bc-download--disc-alarm" aria-hidden="true"><Icon name="bluetoothOff" size={40} /></span>
            <h1 class="bc-download--title">{t('download.lost.title')}</h1>
            <p class="bc-download--text">{earlier ? t('download.lost.text', { n: earlier }) : t('download.lost.text.none')}</p>
          {/if}
        </div>
        {@render diveList(false, true, t('download.lost.kept'))}
      {:else if phase === 'usbDenied'}
        <!-- Android's USB permission refused (task 2026-12-16-612, *-telechargement-usb-refusee). -->
        <div class="bc-download--center">
          <span class="bc-download--disc bc-download--disc-bluetooth" aria-hidden="true"><Icon name="usb" size={44} weight={2} /></span>
          <h1 class="bc-download--title">{t('download.denied.title')}</h1>
          <p class="bc-download--text">{t('download.usbDeniedText')}</p>
        </div>
      {:else if phase === 'nothing'}
        <div class="bc-download--center">
          <span class="bc-download--disc bc-download--disc-neutral" aria-hidden="true"><Icon name="checkCircle" size={40} /></span>
          <h1 class="bc-download--title">{t('download.nothing.title')}</h1>
          <p class="bc-download--text">{product ? t('download.nothing.text', { product }) : t('download.nothing.textNoName')}</p>
          {#if lastDiveText}<p class="bc-download--text">{lastDiveText}</p>{/if}
        </div>
        {@render clock()}
      {:else if phase === 'merge' && mergeOffer}
        <NotedMerge offer={mergeOffer} {merge} {product} {imported} prefs={logbook.prefs} />
      {:else if phase === 'finished'}
        <div class="bc-download--center" class:bc-download--center-merged={mergedCount}>
          <span class="bc-download--disc bc-download--disc-ok" class:bc-download--disc-merged={mergedCount} aria-hidden="true"><Icon name="check" size={40} weight={2.4} /></span>
          {#if mergedCount}
            <h1 class="bc-download--title bc-download--title-merged">{t('notedMerge.doneTitle', { n: mergedCount })}</h1>
            <p class="bc-download--text">{imported ? t('notedMerge.doneTextImported') : product ? t('notedMerge.doneText', { product }) : t('notedMerge.doneTextNoName')}</p>
          {:else}
            <h1 class="bc-download--title">{t('download.doneTitle', { n: doneCount })}</h1>
            <p class="bc-download--text">{product ? t('download.doneText', { product }) : t('download.doneTextNoName')}</p>
          {/if}
        </div>
        {@render clock()}

        {#if computerOffer.computer}
          <div class="bc-download--offer" role="group" aria-label={t('gear.computerOffer.title', { name: product })}>
            <div class="bc-download--offer-head">
              <DcTile model={computerOffer.computer.model} size={56} radius={12} fallback={offerIcon} />
              <span class="bc-download--texts">
                <span class="bc-download--offer-title">{t('gear.computerOffer.title', { name: product })}</span>
                <span class="bc-download--supporting">{t('gear.computerOffer.text')}</span>
              </span>
            </div>
            <div class="bc-download--offer-actions">
              <button type="button" class="bc-download--offer-later" onclick={putOffComputer}>{t('gear.computerOffer.later')}</button>
              <button type="button" class="bc-download--offer-add" onclick={addComputer}>{t('gear.computerOffer.add')}</button>
            </div>
          </div>
        {/if}
        {@render diveList(false, !!clockCard || !!mergedCount, t('download.receivedDone'))}
      {/if}
    </div>

    {#if desktopApp && showActions}
      <footer class="bc-download--dialog-foot" class:bc-download--dialog-foot-ruled={phase === 'pairing' || phase === 'pairingFailed' || phase === 'unpaired' || (phase === 'finished' && !!mergedCount)}>{@render actions()}</footer>
    {/if}
  </div>

  {#if hasMenu}
    <!-- The ⋮ menu (the iPhone's pull-down menu): « Tout retélécharger » is only here, no longer a row of the screen. -->
    <Popover id={moreMenuId} class="bc-menu" backdrop={false}>
      <List noChevron>
        <MenuItem icon="refresh" text={t('download.forceAll')} supporting={forceDownload ? t('download.menuOn') : ''} onclick={() => (forceDownload = !forceDownload)} />
        <MenuItem icon="visibility" text={t('download.showAll')} supporting={settings.showAllBluetooth ? t('download.menuOn') : ''} onclick={() => setAppSetting('showAllBluetooth', !settings.showAllBluetooth)} />
        <MenuItem icon="info" text={t('download.help')} onclick={openHelp} />
      </List>
    </Popover>
  {/if}

  {#snippet fixedContent()}
    {#if showActions && !desktopApp}{@render actions()}{/if}
  {/snippet}
</Page>

{#if bluetoothAsk}
  <PermissionAsk
    icon="permissionBluetooth"
    title={t('permission.bluetooth.title')}
    text={t('permission.bluetooth.text')}
    note={t('permission.bluetooth.note')}
    action={t('permission.bluetooth.action')}
    oncontinue={continueBluetooth}
    onlater={laterBluetooth}
  />
{/if}

<!-- The Bluetooth chooser; a USB cable's is the page itself (picking). -->
{#if choosing && !choosing.usb && choosing.step === 'vendor'}
  <ChoiceDialog
    title={t('download.chooseVendor')}
    options={vendorOptions}
    value=""
    oncancel={() => (choosing = null)}
    onselect={(vendor) => {
      if (choosing && vendor) choosing = { ...choosing, step: 'product', vendor };
    }}
  />
{:else if choosing && !choosing.usb && choosing.step === 'product'}
  <ChoiceDialog
    title={t('download.chooseProduct', { vendor: choosing.vendor })}
    options={productOptions}
    value=""
    oncancel={() => (choosing = null)}
    onselect={(product) => {
      const c = choosing;
      choosing = null;
      if (c?.device && product)
        download({ vendor: c.vendor, product, name: c.device.name, address: addressFor(c.device, transportsOf(c.vendor, product)) });
    }}
  />
{/if}

<style>
  @layer bc.components {
    /* MD3 lists (Android): 14 sp subheaders, two-line 72 dp items with a
       40 dp leading avatar; iOS keeps the same order with its sizes. */
    /* The frame. Phone: the page itself. Tablet (task 2026-11-23-358): the content centred in a 640 dp column, the bottom
       buttons in a 420 dp column, a 72 dp top bar. Desktop: a 640 px dialog (28 px corners, at most 820 px high). */
    :global(.bc-download--tablet) {
      --f7-navbar-height: 72px;
    }

    .bc-download--content {
      box-sizing: border-box;
      padding-bottom: 24px;
    }

    :global(.bc-download--tablet) .bc-download--content {
      max-width: 640px;
      margin-inline: auto;
    }

    .bc-download--with-bar {
      padding-bottom: calc(168px + var(--f7-safe-area-bottom, 0px));
    }

    /* The merge step's three buttons (mock-ups *-telechargement-fusion): « Modifier les paires », « Fusionner », « Garder séparées ». */
    .bc-download--with-merge-bar {
      padding-bottom: calc(200px + var(--f7-safe-area-bottom, 0px));
    }

    .bc-download--merge-pairs {
      gap: 6px;
    }

    /* Its text buttons are in the link blue. */
    .bc-text-button.bc-download--merge-link {
      color: var(--bc-noted-merge-link);
    }

    /* On the desktop « Modifier les paires » is on the left of the footer (bureau-telechargement-fusion). */
    .bc-download--dialog-foot .bc-download--merge-pairs {
      margin-inline-end: auto;
    }

    /* A row's « Télécharger » (android-telechargement-usb-choix, android-telechargement): the selection's pale blue, not the grey tint. */
    .bc-tonal-button.bc-download--get {
      background: var(--bc-table-selected);
      color: var(--bc-on-table-selected);
      font-weight: 600;
    }
    .bc-download--actions {
      display: flex;
      gap: 8px;
    }

    .bc-download--actions-bar {
      position: absolute;
      inset-inline: 0;
      bottom: 0;
      z-index: 10;
      box-sizing: border-box;
      width: min(100% - 32px, 420px);
      margin-inline: auto;
      padding-bottom: calc(24px + var(--f7-safe-area-bottom, 0px));
      display: grid;
      justify-items: stretch;

      > button {
        justify-content: center;
        text-align: center;
      }
    }

    /* « Arrêter le téléchargement » at its text width, centred (mock-ups *-telechargement-encours). */
    .bc-download--actions-hug {
      justify-items: center;
    }

    :global(.bc-download--desktop) {
      :global(.page-content) {
        background: linear-gradient(var(--bc-scrim), var(--bc-scrim)), var(--bc-background);
        box-sizing: border-box;
        height: 100%;
        padding: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
    }

    .bc-download--dialog {
      box-sizing: border-box;
      width: 640px;
      max-width: 100%;
      max-height: min(820px, 100%);
      display: flex;
      flex-direction: column;
      border-radius: 28px;
      background: var(--bc-dialog);
      overflow: hidden;

      .bc-download--content {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding-bottom: 8px;
      }
    }

    .bc-download--dialog-head {
      flex: none;
      min-height: 72px;
      padding: 0 16px 0 24px;
      display: flex;
      align-items: center;
      gap: 4px;

      h1 {
        flex: 1;
        margin: 0;
        font-size: 24px;
        line-height: 32px;
        font-weight: 400;
      }
    }

    .bc-download--dialog-foot {
      flex: none;
      padding: 16px 24px 24px;

      .bc-download--actions {
        flex-direction: row-reverse;
        justify-content: flex-start;
        align-items: center;
      }
    }

    /* The pairing steps (bureau-telechargement-code*): a rule above the actions, which sit closer to it. */
    .bc-download--dialog-foot-ruled {
      padding: 12px 24px 20px;
      border-top: 1px solid var(--bc-row-divider);
    }

    /* Hint under the bar, then sections. */
    .bc-download--hint {
      margin: 16px 16px 8px;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);

      :global(.ios) & {
        font-size: 15px;
        line-height: 20px;
      }
    }

    .bc-download--force {
      margin: 0 16px 8px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text);
    }

    .bc-download--subheader {
      margin: 16px 0 0;
      padding: 0 16px;
      min-height: 48px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 0.1px;
      color: var(--bc-text-2);

      :global(.ios) & {
        min-height: 0;
        margin: 24px 16px 6px;
        padding: 0;
        font-size: 13px;
        font-weight: 400;
      }
    }

    /* « Votre ordinateur »: a large white card (28 dp corners; 10 pt on iPhone). */
    .bc-download--mine {
      margin: 0 16px;
      padding: 16px;
      border-radius: 28px;
      background: var(--bc-surface);
      display: flex;
      flex-direction: column;
      gap: 16px;

      :global(.ios) & {
        border-radius: 12px;
      }

      :global(.bc-download--desktop) & {
        border-radius: 16px;
        padding: 16px;
        background: var(--bc-surface);
      }
    }

    .bc-download--mine-head {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .bc-download--name {
      font-size: 22px;
      line-height: 28px;
      font-weight: 500;

      :global(.ios) & {
        font-size: 20px;
        line-height: 25px;
        font-weight: 600;
      }

      :global(.bc-download--desktop) & {
        font-size: 18px;
        line-height: 24px;
      }
    }

    .bc-download--seen {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-download--seen-ok {
      color: var(--bc-text);
    }

    .bc-download--dot {
      width: 8px;
      height: 8px;
      border-radius: 4px;
      background: var(--bc-text-2);
      opacity: 0.6;

      .bc-download--seen-ok & {
        background: var(--bc-status-ok);
        opacity: 1;
      }
    }

    /* The button that starts the download: filled, 56 dp (50 pt on iPhone, 48 px on the desktop). */
    .bc-download--primary {
      flex: none;
      width: auto;
      height: 48px;
      padding: 0 24px;
      border: none;
      border-radius: 24px;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 0.1px;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;

      &:disabled {
        opacity: 0.5;
      }

      :global(.ios) & {
        height: 50px;
        border-radius: 12px;
        font-size: 17px;
        font-weight: 600;
        letter-spacing: 0;
      }
    }

    .bc-download--primary-block {
      width: 100%;
      height: 56px;
      border-radius: 28px;
      font-size: 16px;

      :global(.ios) & {
        height: 50px;
        border-radius: 12px;
      }
    }

    @media (hover: hover) and (pointer: fine) {
      .bc-download--primary:not(:disabled):hover {
        box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
      }
    }

    /* The other computers: a row with its own button. */
    .bc-download--rows {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;

      :global(.ios) & {
        margin: 0 16px;
        gap: 0;
        border-radius: 12px;
        background: var(--bc-surface);
        overflow: hidden;
      }
    }

    .bc-download--nearby {
      margin: 0 16px;
      border-radius: 16px;
      background: var(--bc-surface);
      display: flex;
      align-items: center;

      :global(.ios) & {
        margin: 0;
        border-radius: 0;
      }
    }

    .bc-download--row {
      box-sizing: border-box;
      flex: 1;
      min-width: 0;
      min-height: 72px;
      padding: 8px 0 8px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--bc-text);
    }

    .bc-download--more {
      flex: none;
      width: 48px;
      height: 48px;
      margin-inline-end: 4px;
      padding: 0;
      border: none;
      background: none;
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .bc-download--photo {
      display: contents;
    }

    .bc-download--avatar {
      flex: none;
      width: var(--bc-download-avatar, 40px);
      height: var(--bc-download-avatar, 40px);
      border-radius: 50%;
      background: var(--bc-surface-2);
      color: var(--bc-text);
      display: flex;
      align-items: center;
      justify-content: center;

      /* Android: the computer icon in tertiary. */
      :global(.md) & {
        background: var(--bc-tertiary-container);
        color: var(--bc-tertiary);
      }
    }

    /* USB (task 2026-12-16-612, *-telechargement-usb-*): the USB circle in the secondary container, « Branché par USB,
       prêt » with the USB trident, a device that cannot be read greyed, and the line when Bluetooth is off. */
    .bc-download--avatar-usb {
      background: var(--bc-secondary-container);
      color: var(--bc-on-secondary-container);

      :global(.md) & {
        background: var(--bc-secondary-container);
        color: var(--bc-on-secondary-container);
      }
    }

    .bc-download--seen-icon {
      display: flex;
      color: var(--bc-status-ok);
    }

    .bc-download--seen-ok:has(.bc-download--seen-icon) {
      color: var(--bc-status-ok);
      font-weight: 600;
    }

    .bc-download--unsupported {
      .bc-download--headline {
        color: var(--bc-text-2);
      }

      .bc-download--avatar,
      :global(.md) & .bc-download--avatar {
        background: var(--bc-surface-2);
        color: var(--bc-text-2);
      }
    }

    .bc-download--bt-off {
      margin: 12px 16px 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-download--link {
      display: inline;
      width: auto;
      height: auto;
      min-height: 0;
      line-height: inherit;
      padding: 0;
      border: none;
      background: none;
      font: inherit;
      font-weight: 600;
      color: var(--bc-dialog-link);
      cursor: pointer;
    }

    /* The USB chooser: the cable, the search bar (56 dp pill; 48 px on the desktop), the makers or models in one card
       with dividers, the note under it. */
    .bc-download--picker-intro {
      margin: 0 16px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-download--picker-cable {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .bc-download--picker-search {
      box-sizing: border-box;
      margin: 8px 16px 0;
      height: 56px;
      padding: 0 4px 0 16px;
      border-radius: 28px;
      background: var(--bc-surface-2);
      color: var(--bc-text-2);
      display: flex;
      align-items: center;
      gap: 12px;

      :global(.bc-download--desktop) & {
        margin-top: 12px;
        height: 48px;
        border-radius: 24px;
      }

      input {
        flex: 1;
        min-width: 0;
        height: 100%;
        padding: 0;
        border: none;
        background: none;
        outline: none;
        font: inherit;
        font-size: 16px;
        color: var(--bc-text);

        &::placeholder {
          color: var(--bc-text-2);
          opacity: 1;
        }

        &::-webkit-search-cancel-button {
          display: none;
        }
      }
    }

    .bc-download--picker .bc-download--subheader {
      margin-top: 20px;
      min-height: 40px;
      font-weight: 600;
    }

    .bc-download--picker-list {
      margin: 0 16px;
      gap: 0;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;

      li + li {
        position: relative;

        &::before {
          content: '';
          position: absolute;
          top: 0;
          left: 16px;
          right: 0;
          height: 1px;
          background: var(--bc-row-divider);
        }
      }
    }

    .bc-download--picker-row {
      box-sizing: border-box;
      width: 100%;
      min-height: 72px;
      padding: 8px 16px;
      border: none;
      background: none;
      font: inherit;
      color: var(--bc-text);
      text-align: start;
      display: flex;
      align-items: center;
      gap: 16px;
      cursor: pointer;

      :global(.bc-download--desktop) & {
        min-height: 56px;
        padding: 4px 16px;
      }

      /* The tablet's pane draws them 48 dp high (android-tablette-telechargement-usb-fabricant-paysage). */
      .bc-download--picker-wide & {
        min-height: 48px;
        padding: 0 16px;
      }

      :global(svg) {
        flex: none;
        color: var(--bc-text-2);
      }
    }

    .bc-download--picker-name {
      flex: 1;
      min-width: 0;
      font-size: 16px;
      line-height: 24px;
    }

    .bc-download--picker-note {
      margin: 12px 16px 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-download--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-download--headline {
      font-size: 16px;
      line-height: 24px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;

      :global(.ios) & {
        font-size: 17px;
      }
    }

    .bc-download--supporting {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);

      :global(.ios) & {
        font-size: 13px;
        line-height: 18px;
      }
    }

    .bc-download--retrying {
      margin: 8px 0 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-download--empty {
      margin: 0 16px;
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-download--again {
      margin: 12px 16px 0;
    }

    /* The centred steps: search, connection, progress, connection lost, nothing new, done. */
    .bc-download--center {
      margin: 24px 24px 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 8px;
    }

    /* Android phone (android-telechargement-*): the bar's row starts 8 dp under the status bar, as drawn; the page under it
       does not move. Only this page's bar; the others keep Framework7's. */
    :global(.md .page.bc-download--phone > .navbar .navbar-inner) {
      transform: translateY(8px);
    }

    /* Android phone « Autoriser le Bluetooth » (android-telechargement-autorisation, task 679): the disc 48 px under the bar, the
       title 20 px under the disc. */
    :global(.bc-download--phone) .bc-download--center.bc-download--center-permission {
      margin-top: 56px;

      .bc-download--title {
        margin-top: 12px;
      }
    }

    .bc-download--title {
      margin: 16px 0 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;

      :global(.ios) & {
        font-size: 28px;
        line-height: 34px;
        font-weight: 700;
      }
    }

    /* iOS, the merge's screens: « Annuler » in plain text, the bar ruled below (ios-telechargement-*fusion*). */
    :global(.ios .navbar.bc-download--plain-nav) {
      border-bottom: 0.5px solid var(--bc-separator);
    }

    :global(.ios .navbar.bc-download--plain-nav .left) {
      background: none;
      box-shadow: none;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }

    :global(.ios .navbar.bc-download--plain-nav .left a.link) {
      padding: 0;
      color: var(--bc-secondary);
      font-size: 17px;
    }

    /* The title centred in the bar, 60 px kept free on each side for « Annuler » (as drawn). */
    /* Framework7 places an iOS title by an inline offset it computes; this bar centres it on the whole width instead. */
    :global(.ios .navbar.bc-download--plain-nav .navbar-inner) {
      position: absolute;
    }

    :global(.ios .navbar.bc-download--plain-nav .title) {
      position: absolute;
      left: 84px !important;
      right: 84px !important;
      transform: none !important;
      margin: 0;
      text-align: center;
      font-size: 17px;
      font-weight: 600;
      pointer-events: none;
    }

    /* « Terminer » of the merge's end, as drawn on iOS: 14 px, semibold, the link blue. */
    :global(.ios) .bc-text-button.bc-download--merge-end {
      font-size: 14px;
      font-weight: 600;
    }

    /* The desktop's « N plongées fusionnées »: 420 px wide, 24 px from the bottom of the window, above the dialog. */
    :global(.toast.bc-download--merged-toast) {
      width: 420px;
      max-width: calc(100vw - 48px);
      bottom: 24px;
      z-index: 13600;
    }

    /* The merge's end step (mock-ups *-telechargement-fin-fusion): an 88 px disc 8 px under the bar, the title 20 px under it;
       on the desktop a 68 px title row (20 px above, 8 below). */
    .bc-download--center.bc-download--center-merged {
      margin-top: 8px;

      .bc-download--disc {
        width: 88px;
        height: 88px;
      }

      .bc-download--title {
        margin-top: 12px;
      }

      .bc-download--text {
        max-width: none;
      }
    }

    .bc-download--dialog-head.bc-download--dialog-head-merged {
      min-height: 0;
      padding: 20px 12px 8px 24px;
    }

    /* The merge's end keeps the merge step's title, on iOS too (ios-telechargement-fin-fusion). */
    .bc-download--title.bc-download--title-merged {
      font-size: 24px;
      line-height: 32px;
      font-weight: 400;
    }

    .bc-download--text {
      margin: 0;
      max-width: 420px;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);

      :global(.ios) & {
        font-size: 17px;
        line-height: 22px;
      }
    }

    /* « Touchez « Autoriser » pour lui permettre d’utiliser le Bluetooth. » (task 2026-12-26-679). */
    .bc-download--text-action {
      font-weight: 600;
      color: var(--bc-text);
    }

    /* The progress (task 2026-12-05-515, mock-ups *-telechargement-encours): what is happening 20 px under the ring
       (22 px semibold), the dives received and the time left 4 px under it (16 px secondary, tabular figures), the
       hint pill 14 px under them (32 px high, 16 px corners, 14 px semibold, the Bluetooth icon 16 px). */
    .bc-download--progress {
      margin-top: 8px;
      gap: 0;

      /* Android phone: the ring 8 px under a 72 px bar, as drawn (the bar here is 64). */
      :global(.md .bc-download--phone) & {
        margin-top: 16px;
      }

      /* The desktop dialog: the ring right under its title row. */
      :global(.bc-download--desktop) & {
        margin-top: 0;
      }
    }

    .bc-download--reading {
      margin: 20px 0 0;
      font-size: 22px;
      line-height: 28px;
      font-weight: 600;
    }

    .bc-download--received {
      margin: 4px 0 0;
      font-size: 16px;
      line-height: 24px;
      color: var(--bc-text-2);
      font-variant-numeric: tabular-nums;
    }

    .bc-download--keep-near {
      margin: 14px 0 0;
      box-sizing: border-box;
      min-height: 32px;
      padding: 6px 14px;
      border-radius: 16px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--bc-download-hint);
      color: var(--bc-on-download-hint);
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;

      :global(svg) {
        flex: none;
      }
    }

    /* The pairing steps of the desktop (task 2026-12-05-501, mock-ups bureau-telechargement-code*): a 96 px disc, the title 20 px
       under it, the text 8 px under the title; the code's help, then a white note card; 40 px buttons in the foot. */
    .bc-download--pairing {
      margin: 16px 32px 0;
      gap: 0;

      .bc-download--title {
        margin-top: 20px;
      }

      .bc-download--text {
        margin-top: 8px;
        max-width: none;
      }
    }

    .bc-download--disc-pairing {
      background: var(--bc-pairing-disc);
      color: var(--bc-on-pairing-disc);
    }

    .bc-download--disc-unpaired {
      background: var(--bc-chip-fill);
      color: var(--bc-text-2);
    }

    .bc-download--pin-help {
      margin: 12px auto 0;
      max-width: 420px;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      gap: 6px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
      text-align: center;

      :global(.bc-icon) {
        margin-top: 1px;
      }
    }

    .bc-download--pin-error {
      color: var(--bc-code-error);
    }

    .bc-download--note {
      margin: 24px 24px 0;
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--bc-surface);
      display: flex;
      gap: 12px;
      align-items: flex-start;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);

      :global(.bc-icon) {
        margin-top: 1px;
        color: var(--bc-on-pairing-disc);
      }
    }

    .bc-download--pair {
      flex: none;
      /* Framework7 gives every button width: 100%. */
      width: auto;
      height: 40px;
      padding: 0 24px;
      border: none;
      border-radius: 20px;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;

      &:disabled {
        background: var(--bc-pairing-disabled);
        color: var(--bc-on-pairing-disabled);
        cursor: default;
      }
    }

    @media (hover: hover) and (pointer: fine) {
      .bc-download--pair:not(:disabled):hover {
        box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
      }
    }

    .bc-download--pair-text {
      height: 40px;
      padding: 0 12px;
      color: var(--bc-dialog-link);
      font-size: 14px;
      font-weight: 600;
    }

    .bc-download--bt-disc {
      width: 88px;
      height: 88px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-download--disc {
      width: 96px;
      height: 96px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-download--bt-disc {
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
    }

    /* The Bluetooth states: the white icon in the blue disc (tasks 2026-11-23-351 and 2026-11-24-378). */
    .bc-download--disc-bluetooth {
      background: var(--bc-bluetooth-disc);
      color: var(--bc-on-bluetooth-disc);
    }

    .bc-download--disc-alarm {
      background: var(--bc-alarm-tint);
      color: var(--bc-alarm);
    }

    .bc-download--disc-ok {
      background: var(--bc-status-ok);
      color: var(--bc-background);
    }

    /* The merge's end: a pale green disc and a dark check (mock-ups *-telechargement-fin-fusion). */
    .bc-download--disc-ok.bc-download--disc-merged {
      background: var(--bc-noted-merge-done-disc);
      color: var(--bc-on-noted-merge-done-disc);
    }

    .bc-download--disc-neutral {
      background: var(--bc-secondary-container);
      color: var(--bc-on-secondary-container);
    }

    .bc-download--steps {
      margin: 16px 0 8px;
      padding: 0;
      list-style: none;
      text-align: start;
      max-width: 420px;

      li {
        display: flex;
        align-items: flex-start;
        gap: 16px;
        padding: 8px 0;
        font-size: 16px;
        line-height: 24px;
      }
    }

    .bc-download--number {
      flex: none;
      width: 24px;
      height: 24px;
      border-radius: 12px;
      background: var(--bc-tint);
      color: var(--bc-on-tint);
      font-size: 12px;
      font-weight: 500;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-download--dives {
      margin: 0 16px;
    }

    /* « Reçues jusqu’ici », « Plongées reçues » over the dives' card (mock-ups *-telechargement-encours, *-fin*): the same on every device. */
    .bc-download--subheader.bc-download--list-heading {
      margin: 20px 0 0;
      padding: 0 16px;
      min-height: 40px;
      gap: 10px;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0;
    }

    :global(.bc-download--help) {
      margin: 0;
      padding: 0 0 0 20px;
      text-align: start;
    }

    .bc-download--spinner {
      width: 16px;
      height: 16px;
      border: 2px solid var(--bc-separator);
      border-top-color: var(--bc-text);
      border-radius: 50%;
      animation: bc-download-spin 0.9s linear infinite;
    }


    /* « Ajouter le … à votre équipement ? »: a pale blue card, the photo, two lines, « Plus tard » and « Ajouter ». */
    .bc-download--offer {
      margin: 16px 16px 0;
      padding: 16px;
      border-radius: 20px;
      background: var(--bc-release-note);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    /* The computer's clock (android-telechargement-fin-heure): a card, the clock in green once set, grey else. */
    .bc-download--clock {
      margin: 16px 16px 0;
      padding: 14px 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      display: flex;
      gap: 14px;
      align-items: flex-start;
      text-align: start;

      :global(.ios) & {
        border-radius: 10px;
      }
    }

    .bc-download--clock-icon {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-download--clock-set .bc-download--clock-icon {
      color: var(--bc-status-ok);
    }

    .bc-download--clock-title {
      font-size: 16px;
      line-height: 22px;
      color: var(--bc-text);

      :global(.ios) & {
        font-size: 17px;
      }
    }

    .bc-download--offer-head {
      display: flex;
      gap: 12px;
      align-items: flex-start;
    }

    .bc-download--offer-title {
      font-size: 16px;
      line-height: 24px;
      font-weight: 600;
      color: var(--bc-text);
    }

    .bc-download--offer-icon {
      width: 56px;
      height: 56px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-surface);
      color: var(--bc-text-2);
    }

    .bc-download--offer-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    .bc-download--offer-later,
    .bc-download--offer-add {
      width: auto;
      height: 40px;
      border: none;
      border-radius: 20px;
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    .bc-download--offer-later {
      padding: 0 16px;
      background: transparent;
      color: var(--bc-secondary);
    }

    .bc-download--offer-add {
      padding: 0 20px;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
    }

    /* The first check: nothing to show yet. */
    .bc-download--state {
      margin: 24px 24px 0;
    }

    /* MD3 filled button; iOS large filled button. */
    .bc-download--filled {
      flex: none;
      width: auto;
      height: 48px;
      padding: 0 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      border: none;
      border-radius: 24px;
      background: var(--bc-primary-action);

      /* « Ouvrir les réglages » leaves the app (task 2026-12-01-471): its mark 6 px after the text, the 8 px gap less 2. */
      :global(.bc-external-mark) {
        margin-inline-start: -2px;
      }
      color: var(--bc-on-primary-action);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;

      :global(.ios) & {
        height: 50px;
        border-radius: 12px;
        font-size: 17px;
        font-weight: 600;
      }
    }

    /* « Activer le Bluetooth »: the blue filled button on every device (task 2026-11-23-353). */
    .bc-download--filled-blue {
      background: var(--bc-bluetooth-action);
      color: var(--bc-on-bluetooth-action);
    }

    /* Android « Autoriser »: the blue 56 px button of the permission screens (android-telechargement-autorisation). */
    .bc-download--filled.bc-download--filled-permission {
      height: 56px;
      border-radius: 28px;
      background: var(--bc-bluetooth-action);
      color: var(--bc-on-bluetooth-action);
      font-size: 16px;
      font-weight: 600;
    }

    @keyframes bc-download-spin {
      to {
        transform: rotate(360deg);
      }
    }
  }

  /* The desktop dialog is centred on the whole window, not in the detail pane of the logbook (Framework7 places a detail page
     beside the list; its rules are not in a layer, so this one is not either). */
  :global(.view-master-detail > .page-master-detail.bc-download--desktop) {
    inset: 0;
    width: 100%;
    z-index: 1000;
  }
</style>
