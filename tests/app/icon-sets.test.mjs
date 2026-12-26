// SPDX-License-Identifier: GPL-2.0
// Tasks 2026-11-23-364 and 365: 89 keys of Icon.svelte are Material Symbols Rounded glyphs (`symbols`), 18 stay Benthic stroke
// drawings (`paths`), and every icon name a caller uses exists in one of the two.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const icon = read('app/src/components/Icon.svelte');

/** The `'key': 'd'` lines of one table of Icon.svelte. */
function table(start, end) {
  const body = icon.slice(icon.indexOf(start), icon.indexOf(end, icon.indexOf(start)));
  return Object.fromEntries([...body.matchAll(/^\s*([a-zA-Z0-9]+): '([^']*)',/gm)].map((m) => [m[1], m[2]]));
}
const paths = table('const paths = {', '\n  };');
const symbols = table('const symbols = {', '\n  };');

const DRAWINGS = ['account', 'bestMix', 'blank', 'blender', 'computer', 'depthGauge', 'desktop', 'diveComputer', 'folderDownload', 'git', 'logbook', 'notebook', 'plan', 'plusMark', 'simplifyProfile', 'trip', 'tripRemove', 'ungroup', 'wristComputer', 'shieldCheck', 'handset', 'keyLine', 'padlock', 'tick', 'chevronLine', 'cart', 'sampleBook', 'wifiOff', 'monitor', 'monitorPlus', 'renew', 'accountSwitch', 'signOutLine', 'syncArrows', 'backupShield', 'cylinderTag', 'certCard', 'cloudOutline', 'person', 'offerBackup', 'offerGear', 'offerCert', 'offerBell', 'keyTilted', 'bluetoothLock', 'bluetoothCrossed', 'suitcase', 'coverPhoto', 'encryptedLock', 'kitLayers', 'undergarment', 'foldedMap', 'photo', 'gasCylinder', 'thumbUp', 'handsetPlus', 'fileDownload', 'benthicFile', 'swapArrows', 'fileCode', 'table', 'pictureSquare', 'picture', 'qrPhone', 'qrLine', 'qrRounded', 'pinLine', 'globeLine', 'codeMarks', 'eye', 'eyeSlash', 'pageLine', 'branchLine', 'globeWide', 'chevronThin', 'eyeLine', 'eyeLineOff', 'cloudLine', 'phoneLine', 'warningLine', 'historyLine', 'exportLine', 'usb', 'usbOff', 'mergeDown', 'pencilLine', 'arrowDownLine', 'renumberFrom', 'planIos', 'shareIos', 'qrCard', 'eventBookmark', 'eventCylinder', 'eventAscent', 'eventExclaim', 'eventBattery', 'eventSafetyStop', 'eventDeepStop', 'eventMissedStop', 'eventCeiling', 'eventNdl', 'eventDepth', 'eventClock', 'eventRbt', 'eventGauge', 'eventSignal', 'eventWorkload', 'eventHeading', 'eventSurface', 'eventInfo', 'arrowBackLine', 'chevronBack', 'shareLine', 'leaf', 'fish', 'cameraLine', 'asterisk', 'heart', 'heartCross', 'globeThin', 'externalLine', 'arrowForwardLine', 'permissionPin', 'permissionCamera', 'permissionBell', 'permissionBluetooth', 'fileLine', 'downloadLine', 'cloudDownloadLine', 'qrMarks'];

test('97 keys are Material Symbols glyphs, the others Benthic drawings (blender is a drawing since task 365; people, star, tag and waves added by task 376; directions by task 398; flag and addLocation by task 399; the six drawings of the encrypted-data step by task 466; ellipsis by task 468; cart, sampleBook, wifiOff, monitor, monitorPlus and renew by task 483; syncArrows, backupShield, cylinderTag and certCard by task 493; cloudOutline and person for the iPhone free account sheet; offerBackup, offerGear, offerCert and offerBell by task 498; keyTilted by task 500; bluetoothLock and bluetoothCrossed by task 501; suitcase by task 523; encryptedLock, kitLayers, undergarment, foldedMap, photo and gasCylinder by tasks 518 and 527; thumbUp by task 530; handsetPlus by task 528; fileDownload, benthicFile, swapArrows, fileCode and table by task 556; the share sheet tiles by their mock-ups; accountSwitch and signOutLine by task 587; cloudLine, phoneLine, warningLine, historyLine and exportLine by task 603; usb for the USB download, usbOff by task 612; mergeDown, pencilLine and arrowDownLine by task 614; renumberFrom, planIos and shareIos by task 622; qrCard for the full-screen button of a certification, as in its mock-ups; the event icons of the profile and the full-screen back arrow and chevron by task 639; coverPhoto, the missing trip cover, by task 656; shareLine, Partager of a trip photo, by task 659; menuBook, globeThin, externalLine and arrowForwardLine by task 661)', () => {
  // 96 Material Symbols glyphs, plus `ellipsis` (task 468): the iOS « Plus d’options » drawn as SF Symbols draws it, three filled
  // dots, so it sits on the same filled 960 grid rather than with the stroked drawings.
  assert.equal(Object.keys(symbols).filter((k) => k !== 'ellipsis').length, 97);   // task 2026-12-23-661: menuBook (menu_book)
  assert.ok('ellipsis' in symbols);
  // `blank` is the empty placeholder, not an icon: the 24 drawings are the 25 minus it (task 466 added shieldCheck, handset, keyLine, padlock, tick and chevronLine, drawn as its mock-ups draw them).
  assert.deepEqual(Object.keys(paths).sort(), [...DRAWINGS].sort());
  // Task 483 added the six drawings of the desktop activation (cart, sampleBook, wifiOff, monitor, monitorPlus, renew), as its mock-ups draw them.
  // Task 493 added the four tiles of « Découvrir Benthic+ » on the desktop (syncArrows, backupShield, cylinderTag, certCard).
  // 5 December 2026: the iPhone free account sheet's cloud and person (cloudOutline, person), as ios-compte-gratuit.dc.html draws them.
  // Task 498: the phone offer tiles (offerBackup, offerGear, offerCert, offerBell), as android-btplus-offre and ios-btplus-offre draw them.
  // Task 500: the recovery key's tile of the locked « Mon profil » (keyTilted), as *-chiffre-verrouille draw it.
  // Task 501: the desktop pairing code's Bluetooth with a padlock and crossed-out Bluetooth (bluetoothLock, bluetoothCrossed), as bureau-telechargement-code*.dc.html draw them.
  // Task 523: the suitcase of « Voyages » in the profile, as profil-voyages-ligne-android draws it.
  // Task 656: the photo of a trip without a cover (coverPhoto), as profil-voyage-vide-android draws it.
  // Tasks 518 and 527: the new rows of « Tout ce qui est inclus » (encryptedLock, kitLayers, undergarment, foldedMap, photo, gasCylinder), as android-btplus-complet draws them.
  // Task 530: the thumb up of « J’y retournerais », as bureau-profil-voyage draws it.
  // Task 556: « Partager › Fichier » of a dive and its four formats (fileDownload, benthicFile, swapArrows, fileCode, table), as
  // android-tablette-partage-fichier-paysage draws them.
  // 8 December 2026: the share sheets drawn as their mock-ups (picture, pictureSquare, qrPhone, qrLine, qrRounded, pinLine, globeLine,
  // codeMarks): the tiles of android-tablette-partage-paysage, bureau-partage and the site share mock-ups.
  // To-do #356: the iOS show/hide button of a password field (eye, eyeSlash), as SF Symbols draws them.
  // Task 2026-12-14-596: the dialogs of the logbook document (pageLine, branchLine, globeWide, chevronThin, eyeLine, eyeLineOff), as
  // bureau-enregistrer-*.dc.html draw them.
  // Task 2026-12-15-603: the logbook cards after a sign-in (cloudLine, phoneLine, warningLine, historyLine, exportLine), as
  // *-serveur-conserver* and *-serveur-deux-carnets* draw them.
  // 5 December 2026: the USB circle of « Branché par USB » (usb), the download's rows without a photo.
  // Task 2026-12-16-612: the USB trident redrawn as android-telechargement-usb-* draw it, and crossed out (usbOff) for « Câble débranché ».
  // Task 2026-12-17-614: mergeDown, pencilLine and arrowDownLine for the merge of noted dives.
  // Task 2026-12-18-622: renumberFrom (« Renuméroter à partir d’ici », as validation-menu-android draws it), and the iOS
  // « Planifier » and « Partager » of the dive's menu (planIos, shareIos, as detail2-ios-menu draws them): three drawings more, 88. The certification full-screen button (qrCard), as its mock-ups draw it: 89.
  // Task 2026-12-21-639: the profile's 14 event icons and the full-screen profile's back arrow and chevron (bureau-profil-evenements,
  // detail-zoom-plein-ecran-evenements-android, ios-profil-plein-ecran): 16 drawings more, 105.
  // Task 2026-12-23-656: the photo of a trip without a cover (coverPhoto, profil-voyage-vide-android): 106.
  // Task 2026-12-23-659: the trip photo viewer's Partager (shareLine, *profil-voyage-photo*): 107.
  // Task 2026-12-22-653: « Faune et flore » (leaf, fish, cameraLine); task 2026-12-23-660: the profile header (asterisk, heart,
  // heartCross): 113. Task 2026-12-23-661: a species' Wikipedia attribution and « Voir les N plongées dans le carnet » (globeThin,
  // externalLine, arrowForwardLine, as *-profil-especes-onglets-* draw them): 116.
  // Task 2026-12-24-672: an icon for every computer event type (eventDeepStop, eventCeiling, eventNdl, eventRbt, eventGauge and
  // eventWorkload added, eventDeco folded into eventCeiling): 121.
  // Task 2026-12-26-679: the centred icon of a permission's explanation (permissionPin, permissionCamera, permissionBell,
  // permissionBluetooth, as *-autorisation-* and *-sync-notif-explication draw them); the empty logbook's choices (fileLine,
  // downloadLine, cloudDownloadLine, qrMarks, as android-etat-vide and ios-etat-vide draw them): 129.
  assert.equal(Object.keys(paths).filter((k) => k !== 'blank').length, 129);
  for (const k of Object.keys(symbols)) assert.ok(!(k in paths), `${k} is in both tables`);
  assert.ok(!('blender' in symbols));
  assert.match(paths.blender, /^M13\.5 10a3\.5 3\.5 0 0 1 7 0v9\.5/);
  // A Rounded glyph is a filled shape on the 960 grid: no stroke tweak applies.
  for (const [k, d] of Object.entries(symbols)) assert.match(d, /^[Mm]-?[\d.]+/, k);
  assert.ok(!/name === 'more'/.test(icon), 'the 4 px stroke of « more » is gone');
});

test('the shared glyphs are the same shape (delete and trash, place and sites, device and phone, export and upload, tools and tune)', () => {
  for (const [a, b] of [['delete', 'trash'], ['place', 'sites'], ['device', 'phone'], ['export', 'upload'], ['tools', 'tune']]) assert.equal(symbols[a], symbols[b], `${a} / ${b}`);
});

/** Every .svelte and .js file under a folder. */
function sources(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = new URL(name, dir);
    if (statSync(p).isDirectory()) out.push(...sources(new URL(`${name}/`, dir)));
    else if (/\.(svelte|js)$/.test(name)) out.push(p);
  }
  return out;
}

test('every icon name a caller uses exists in `paths` or `symbols`', () => {
  const known = new Set([...Object.keys(paths), ...Object.keys(symbols)]);
  const missing = new Set();
  for (const file of sources(new URL('app/src/', root))) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/<Icon\s+name="([A-Za-z]+)"/g)) if (!known.has(m[1])) missing.add(`${m[1]} (${file.pathname.split('/').pop()})`);
  }
  assert.deepEqual([...missing], []);
});
