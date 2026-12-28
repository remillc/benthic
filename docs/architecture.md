# Benthic — Proposed architecture

2026-11-05 · Christian Rémillard

English copy of the French original kept on claude.ai ([online](https://claude.ai/artifact/Q3xMEsTfLkAqTnwT4m33Z9)).

## 1. Summary

Benthic is built in **three layers**. At the top, a JavaScript web interface in Capacitor, designed for phone and tablet. In the middle, a thin native bridge in Swift (iOS) and Kotlin (Android). At the bottom, a **shared C++ core** that reuses Subsurface's business code, freed from Qt, with libdivecomputer and libgit2. All calculations, the Git format and downloading from dive computers live in the core. The interface only displays and sends commands.

**Decisions made (5 November 2026)**

| Topic | Decision |
| --- | --- |
| Data | Connection to the existing Subsurface cloud, which remains the only data source; local mode without an account also supported |
| Technology | Capacitor: web interface in JavaScript documented with JSDoc (not TypeScript) inside a native iOS and Android app |
| Scope of the first version | All "essential" and "adapted" features, all new mobile features, and the tablet version |
| Photos | Stay on the device; only the reference is synchronised |
| Services | GeoNames (places), divelogs.de (import and upload, no synchronisation), OpenStreetMap (maps, offline too) |
| Coexistence with Subsurface-mobile | Handled explicitly (format fidelity, conflicts, version, Bluetooth, duplicates, signed commits) |
| Relationship with the Subsurface project | No approach for now; to revisit before publication |

Interface: Svelte 5 + Framework7 v9 (decided). The code coming from Subsurface stays up to date with Subsurface (decided). Maps: online OpenFreeMap vector tiles from OpenStreetMap data (offline maps dropped on 23 November 2026). All architecture decisions are made.

## 2. Overview

> *Diagram: Benthic architecture · 4 layers, 4 external services — visible in [the online document](https://claude.ai/artifact/Q3xMEsTfLkAqTnwT4m33Z9).*

The interface only talks to the BenthicCore plugin. The plugin translates each call for the C++ core and handles what depends on the system: Bluetooth, USB, keychain, widget. Only the core talks to the Subsurface cloud and web services. Only map tiles are loaded directly by the interface. This split guarantees that a dive gives the same figures as in Subsurface, since the same code does the calculation.

## 3. The shared C++ core

Subsurface's core is already largely written in standard C++. It can therefore be extracted from Qt without a rewrite: a few utility functions and system accesses just need replacing. Measured in `core/` (commit `258beb4`), 89 files out of 200 use Qt. The essential files depend on it little or not at all.

| Part of the core | Qt dependency | Handling |
| --- | --- | --- |
| Git reading, model, dive, dive computer, trips, sites, deco, planner, cylinder pressures, statistics, units | None | Reused as is |
| Git writing, XML (reading and writing), profile, list and log, gas, planner notes | A utility header (`qthelper.h`) or a lock (`QMutex`) | Small replacement module in standard C++ (translation, dates, notifications) |
| Remote Git access | Qt regular expressions and proxy | `std::regex`; proxy provided by the platform |
| Filters and full-text search | `QString` used throughout | Minimal `QString` provided by `compat/`, without touching Subsurface's code (the largest part of `compat/`) |
| Download (`libdivecomputer.cpp`) | Device names as `QString` | Light adaptation |
| Bluetooth, serial, network, cloud account, settings, Android | Qt Bluetooth, Qt Network, QSettings, Qt JNI | **Not reused**: replaced by adapters provided by the native bridge |
| Undo and redo (`commands/`) | `QUndoCommand` | Command logic reused, stack rewritten in standard C++ |

**Proposed organisation.** Subsurface's code is included as is as a Git submodule, pinned to a precise commit. Replacements live in a Benthic `compat/` folder that provides the same functions as `qthelper.h`. Changes to Subsurface's code are thus kept to a minimum. Following its evolution, including the Git format, then means updating the submodule and rerunning the tests.

**Following Subsurface (decision of 5 November 2026).** Subsurface's code is never modified in Benthic. Everything that differs goes through `compat/` or the facade. If a Subsurface file absolutely must be touched, the change is kept as a **separate patch** (`patches/` folder), reapplied automatically at each update. These patches are written so they can later be offered to Subsurface. Every week, continuous integration builds Benthic with the latest Subsurface and runs the tests (Git round trip and calculations). This shows immediately whether a Subsurface improvement can be taken in, and what it breaks. The update itself stays a deliberate act: advance the submodule, review format changes, release.

**The facade.** Above Subsurface's code, a small layer (`libbenthic`) exposes a stable and simple API to the native bridge. It converts data to JSON, keeps the state of the open log, runs commands with undo/redo and reports progress. The rest of Benthic never sees Subsurface's internal structures.

## 4. The native bridge: the API between the interface and the core

The interface calls a single plugin, **BenthicCore**, with asynchronous commands (JavaScript promises) and receives **events** for long operations. The shapes of the exchanged data are described in JSDoc (`@typedef`) in a single file, `core-api.js`, which serves as the contract between the web and native sides.

| Group | Main commands | Notes |
| --- | --- | --- |
| Log | `openLog`, `closeLog`, `getLogInfo` | Opens the local repository (cloud or local only) |
| Account and sync | `signIn`, `createAccount`, `verifyPin`, `resetPassword`, `deleteAccount`, `sync`, `attachCloud` | Credentials kept by the bridge in the keychain, never passed to the interface |
| Reading | `listDives(page, filter, sort)`, `getDive(id)`, `getProfile(id, dc)`, `listTrips`, `listSites`, `searchSites(near)`, `getStats(query)` | Pagination for large logbooks; the profile arrives computed (curves, ceiling, ppO2, events), ready to draw |
| Writing | `applyEdit(type, target, values)`, `undo`, `redo`, `canUndo` | Every change goes through an undoable command, taken from `commands/` |
| Operations | `mergeDives`, `splitDive`, `shiftTime`, `renumber`, `mergeSites`, `groupTrip`… | Also undoable |
| Dive computers | `scanDevices`, `listKnownDevices`, `downloadDives(device, options)`, `cancelDownload` | Progress and received dives sent as events |
| Planning and gas | `planDive(parameters)`, `gasMod`, `bestMix` | Calculated in the core, structured result and plan text |
| Files | `importFile(path, format)`, `exportDives(selection, format)` | XML, UDDF, FIT, CSV…; sharing through the system share sheet |
| Services | `reverseGeocode(gps)`, `divelogsUpload`, `divelogsImport` | GeoNames and divelogs.de called on the native side |
| Events | `downloadProgress`, `syncProgress`, `logChanged`, `conflictResolved`, `error` | `logChanged` says what changed so that only what is needed is refreshed |

**Bridge rules.**

- Values stay in whole SI units, as in the core (mm, mbar, mK, s). Conversion to m/ft, bar/psi, °C/°F happens in the interface, at display time.
- The core runs on a dedicated thread; no call blocks the interface.
- Large data (profile, list) is sent as compact arrays rather than objects, to limit JSON size.
- An error carries a stable code (`AUTH_FAILED`, `FORMAT_NEWER`, `DEVICE_BUSY`…) that the interface translates.

## 5. Dive computers

libdivecomputer knows each dive computer's protocol, but not the transport. It delegates reading and writing bytes to functions it is given (`dc_custom_open`), and Subsurface already uses this for BLE and Android USB. Benthic does the same: the **transport is written natively** in the bridge, and the **protocol stays in the core**. Bytes never go through the web interface.

| Transport | iOS | Android | Implementation |
| --- | --- | --- | --- |
| Bluetooth LE | Yes | Yes | Core Bluetooth (Swift), BluetoothGatt (Kotlin), Web Bluetooth on the desktop (section 10); choice of service and characteristics taken from `qt-ble.cpp` (Telit, u-blox, known serial services) |
| Classic Bluetooth | No (iOS limit) | Yes | RFCOMM socket (Kotlin) |
| USB serial | No | Yes | usb-serial-for-android library (FTDI, CP210x, CDC…), already used by Subsurface; the desktop opens the serial port itself (section 16) |
| USB HID | No | No | Desktop only, libdivecomputer through hidapi (section 16) |
| Files (FIT, logs) | Yes | Yes | File import, no transport |

**How a download runs**

1. The bridge looks for nearby devices. The core recognises the manufacturer and model from the Bluetooth name (tables from `btdiscovery.cpp`).
2. The user confirms once; the device is remembered with its nickname.
3. The core starts libdivecomputer on a dedicated thread. Reads are blocking, with a timeout: the bridge serves them from a byte queue fed by Bluetooth.
4. The **fingerprint** of the last downloaded dive (saved in the Git repository) stops the download at dives already known, even if they were downloaded by Subsurface on another device.
5. Received dives are merged with Subsurface's import rules (duplicates, trips), then saved in a single undoable commit.
6. The bridge **releases the connection** at the end or on error, so Subsurface-mobile or another app can connect (coexistence decision).

**Platform constraints.** The screen stays on during the download: iOS and Android cut Bluetooth for background apps. Bluetooth permissions are requested on first use, not at launch. The iOS simulator has no Bluetooth: tests run on a real device, or with a simulated transport that replays byte captures.

## 6. Storage, synchronisation, local mode and coexistence

The whole logbook lives in **a local Git repository**, in the app's private storage, in Subsurface's exact format. The cloud is just one more remote. Local mode and cloud mode therefore share the same code: the only difference is the presence of a remote.

| Situation | Behaviour |
| --- | --- |
| Local mode (no account) | Git repository without a remote; manual import and export possible |
| Moving to the cloud | If the account is empty: the local repository is sent as is. If it already holds dives: the local dives are **imported** into it with the duplicate rules, never overwritten (`classify_git_save`) |
| Saving | Each validated command produces a local commit, signed "Benthic", with the text of the action as the message |
| Synchronisation | On opening, when returning to the foreground, a few seconds after a change, and on demand. Offline, commits wait for the network |
| Conflict | libgit2 merge as in Subsurface; if one side won, the user is told and the dive is flagged |
| Newer format | If the format version in `00-Subsurface` is newer than the one Benthic knows, the logbook opens **read only**, with a message asking to update the app |
| Credentials | Cloud password in the iOS keychain or the Android Keystore, read only by the bridge |

**Format fidelity.** Since Git reading and writing are Subsurface's own code, everything Subsurface writes is read back and rewritten identically. This holds for the Subsurface version included in Benthic; the version guard covers newer formats. An automatic test checks it: loading then saving real repositories, without any difference.

**Photos and videos.** The repository only keeps the reference of each media item (file name and offset within the dive), like Subsurface. Benthic also keeps, locally and outside the repository, a table linking each reference to the photo in the device gallery. On another device, the dive shows that a media item exists without being able to display it.

**Settings.** ~~Settings that change calculations (GF, max ppO2, default SAC) and units follow Subsurface: saved in the repository when Subsurface does so, otherwise on the device. Benthic's display settings stay on the device.~~ Replaced (decided on 30 November 2026): the settings belong to the account. The device keeps them in its device store (`lib/device-store.js`, the fast and offline copy, plus `bc.settingsSetAt`, the time of each change); the account data holds `settings/settings.json` on the `benthic` branch, merged key by key, the newer change winning (`lib/settings-sync.js`, `docs/account-sync.md`, « Settings »). Without Benthic+ the copy is never sent. What Subsurface writes into the logbook is unchanged: when the core saves, `save_settings` writes `00-Subsurface` with the units (`units METRIC|IMPERIAL|PERSONALIZE …`, vertical speed included), `prefs TANKBAR`, `DCCEILING`, `SHOW_SETPOINT`, `SHOW_SENSORS`, `PO2_GRAPH`, `autogroup` and the dive computers' nicknames, from the core's preferences of the moment; on load `apply_log_prefs` reads them back, then the app sets the diver's own values again (`prefsAfterLoad`).

**One logbook on a phone or a tablet (decided on 18 November 2026).** The core holds one logbook; moving to another one goes through Subsurface files. "Remplacer ce carnet" (`app/src/lib/replace-logbook.js`, `replace-logbook-ui.js`, `replaceDeviceLogbook` in `logbook.svelte.js`) removes the dives and sites of the device logbook and imports the file with the core's own import, after taking an `.ssrf` copy it puts back if the import fails. It refuses a logbook connected to an account (cloud, git, Benthic+ server), because those deletions would be synchronised. The core has no notion of several logbooks in one file: an archive with several `.ssrf` is read in JavaScript (`filesInZip`) and only the main one is handed to the core.

## 7. The interface

The interface is a single-page web app in **modern JavaScript (ES modules) documented with JSDoc**, bundled by Vite and embedded by Capacitor. It contains no business rule: it displays what the core returns and sends it commands. Its visual design is set out in the [System design](system-design.md), the [UI foundations](ui-foundations.md) and the [UI specification](ui-specification.md).

| Need | Proposal | Why |
| --- | --- | --- |
| Mobile components | Framework7 v9 (decided) | Native iOS 26 and Material You (MD3) rendering, stack navigation with swipe back, list + detail for tablets; official Svelte 5 support |
| App framework | Svelte 5 (decided) | Concise, compiled, light code that writes well in JavaScript with JSDoc. Preferred to Vue 3 + Ionic, which offers no MD3 or iOS 26 rendering without third-party themes |
| Type checking | JSDoc + `// @ts-check`, checked in the editor and in continuous integration | Plain JavaScript is kept, with type errors caught before running |
| Dive profile | 2D `canvas` drawing, written for Benthic | Thousands of points, several curves, pinch zoom: a generic chart is not enough |
| Statistics | Chart.js (MIT licence) | Ready-made bars and scatter plots; licence compatible with GPLv2 (see section 8) |
| Maps | MapLibre GL JS with OpenStreetMap vector tiles | Fast, offline possible, no Google account |
| Languages | JSON translation files (French and English to start) | Simple format for translators |
| Units | A single conversion module, from the core's SI values | Same rounding rules everywhere |

**Offline maps: a constraint to know.** The [OpenStreetMap Foundation tile usage policy](https://operations.osmfoundation.org/policies/tiles/) forbids offline use on its servers, including "download a city for later" features. It recommends self-hosted tiles or a provider that explicitly allows offline use. Decision C: Benthic hosts its own vector tile packages per region (PMTiles format), built from OpenStreetMap data. The app uses them online and downloads them for offline use, without ever calling the OpenStreetMap Foundation's servers. *Offline maps were dropped on 23 November 2026 (TODO #103): Benthic only shows online maps.*

**Tablet.** The same screens adapt to the width: list and detail side by side on tablets, one after the other on phones. Features marked "more complete version" on tablets (statistics, planner, bulk editing) gain extra panels, not different screens.

**New mobile features**

| Feature | Implementation |
| --- | --- |
| GPS position of the site | Capacitor geolocation plugin, then GeoNames for country and region |
| Gallery photos | Media picker plugin; the capture time places the photo on the profile |
| Sharing as an image | The profile is rendered to PNG by the interface, then the system share sheet takes over |
| Home-screen widget | Separate native code (WidgetKit on iOS, Glance on Android), fed by a small summary written by the core |
| Reminders | Local notifications computed by the core (end of desaturation, no-fly time), without a server |

## 8. Repository, build, tests and licence

**Organisation of the `remillc/benthic` repository**

| Folder | Content |
| --- | --- |
| `app/` | Web interface: JavaScript sources, translations, Vite configuration |
| `plugins/benthic-core/` | Capacitor plugin: `ios/` (Swift), `android/` (Kotlin), `core-api.js` (JSDoc contract) |
| `core/` | C++ facade `libbenthic`, `compat/` module that replaces Qt, core tests |
| `third_party/` | Pinned submodules: Subsurface, libdivecomputer (Subsurface branch), libgit2, libxml2, libxslt, SQLite, libzip |
| `ios/`, `android/` | Native projects generated by Capacitor, with the widgets (WidgetKit, Glance) |
| `docs/` | Analysis, reverse engineering, architecture, decisions |

**Build.** The core builds with CMake: as `.so` libraries per architecture for Android (NDK, arm64 and x86_64), as an XCFramework for iOS (device and simulator). **Warning: building for iOS requires a Mac.** From a Windows machine, Android builds locally, and iOS goes through a Mac or continuous integration (GitHub Actions, macOS runners). Continuous integration builds the core and runs its tests on Linux, builds both apps and checks the JavaScript (lint and `@ts-check`).

**Tests, in order of importance**

1. **Git round trip:** load then rewrite real Subsurface repositories, and check there is **no difference**. This is the guarantee of compatibility with the cloud.
2. **Calculations:** compare SAC, deco, CNS and plans with Subsurface's results on the sample files in its repository (159 files in `dives/`), reusing its tests (`tests/`, 17,600 lines).
3. **Coexistence:** automated scenarios with desktop Subsurface on a test account (changes on both sides, conflicts, newer format).
4. **Download:** simulated transport replaying Bluetooth captures, then trials on real dive computers.
5. **Interface:** unit tests (Vitest) and end-to-end flows on emulators.

**Licence.** By reusing Subsurface's code, published under **GPLv2 only** ("GPL-2.0", without "or later"), Benthic must itself be published under GPLv2. The other components are compatible: libdivecomputer (LGPL-2.1 or later), libgit2 (GPLv2 with a linking exception), Capacitor, Framework7 and Svelte (MIT), MapLibre (BSD), Chart.js (MIT). Libraries under Apache-2.0, often considered incompatible with GPLv2 only, must be avoided. Two delicate points need checking by a lawyer before publication: distribution on the App Store (Subsurface-mobile is published there, though) and static linking of libdivecomputer on iOS. This is not legal advice.

## 9. Decisions and risks

**Decisions before coding**

- [x] **A. Interface app framework:** decided on 5 November 2026: Svelte 5 + Framework7 v9. Accepted risk: Framework7 relies mostly on one maintainer; the interface stays thin so it can be replaced. To validate with a one-day trial on a real Android phone and an iPhone.
- [x] **B. Reusing Subsurface's code:** decided on 5 November 2026: the code coming from Subsurface must be updatable when Subsurface improves. Hence a pinned submodule + `compat/` module, with no modified copy of the code.
- [x] **C. Tiles for the offline map:** decided on 5 November 2026: PMTiles packages per region, built from OpenStreetMap data and hosted by Benthic, used online and offline. To plan: static file hosting, periodic regeneration of the packages and the "© OpenStreetMap contributors" credit. *Offline download dropped on 23 November 2026 (TODO #103): no per-region download for offline use.*

**Risks**

| Risk | Consequence | Mitigation |
| --- | --- | --- |
| Data loss during a Git write | Corrupted logbooks for Subsurface users | Subsurface's Git code reused as is, round-trip test mandatory before each release, format version guard |
| Format changes by Subsurface | Benthic stuck in read-only mode | Follow Subsurface releases, update the submodule, automatic tests |
| Subsurface servers | The project could restrict an unknown client; no approach is planned for now | Clearly identified client (User-Agent, signed commits), sparing synchronisation; decision to revisit before publication |
| Bluetooth quirks of each manufacturer | Downloads failing on some models | Reuse Subsurface's BLE settings, simulated transport, betas with divers using varied models |
| GPLv2 licence and App Store | iOS publication challenged | Legal advice before publication; Subsurface-mobile serves as a precedent |
| Data volume across the bridge | Slowness on large logbooks | Pagination, compact arrays, profiles computed in the core |
| iOS build | Impossible from Windows | Spare Mac or macOS continuous integration |

**Proposed next step.** With A, B and C settled, interface design could start in parallel with a first **technical proof of concept**: build the core without Qt for Android, open a real cloud logbook, show it in a list, and achieve the Git round trip without differences. Both have since been done (see [the proof of concept](../poc/README.md)).

## 10. The desktop app (decided on 15 November 2026)

Benthic also runs on **Windows, macOS and Linux**, as an **Electron** app (task 2026-11-15-170). The interface is the same web layer as on the phones and tablets; only the shell and the way to reach the core change.

| Piece | Where | Role |
| --- | --- | --- |
| Electron's main process | `desktop/main.cjs`, `windows.cjs`, `menu.cjs`, `window-state.cjs` | The window (size and place remembered), the interface served from `app://benthic/` (from `app/dist`, or the Vite server in development), the macOS menu bar (on Windows and Linux the page draws the menus, below) |
| The bridge | `desktop/bridge.cjs`, `desktop/preload.cjs` | Starts the core's helper, passes the calls of the interface to it, keeps the account credentials (Electron `safeStorage`), and gives the interface a few checked file operations. The interface sees `window.benthicDesktop` only (contract at the top of `bridge.cjs`) |
| The core's helper | `desktop/host/host.cpp` → `benthic-host` | Subsurface's core, `core/compat` and the façade, compiled natively for the system (`native/desktop/`), in a **separate process** that speaks JSON lines on its standard input and output: one handler per function of the Android bridge (`benthic_jni.cpp`), with the same names and results |
| The plugin | `plugins/benthic-core/desktop.js` | The desktop implementation of `BenthicCore`, method by method as `BenthicCorePlugin.kt`, built on `window.benthicDesktop`; `core-api.js` registers it as the plugin's web implementation, so the app's code does not know it runs on a computer |

**Why a helper process and not a Node module.** A Node module must be built with the compiler Electron was built with (Visual Studio on Windows) against each Electron version. A separate program builds with any compiler (gcc on Linux, clang on macOS, llvm-mingw from Linux for Windows), does not change when Electron does, and a crash of the core does not take the window down: the bridge starts it again. The core works on one logbook at a time from one thread, so one long-lived process fits; its replies are already JSON.

**Build.** `native/desktop/build.sh <target>` builds the core's dependencies and `benthic-host` in `build/desktop/<target>/` (`linux-x64`, `win-x64`, `mac-arm64`, `mac-x64`); `npm run dist` in `desktop/` gathers the interface (built without the development switches; `BC_DEV_SWITCHES=1` keeps those of `app/.env.local` for a development build, such as the route badge), the helper, Subsurface's XSLT stylesheets and the sample logbook (`desktop/scripts/prepare.cjs`), then electron-builder makes the packages: NSIS and APPX (Microsoft Store) on Windows (the NSIS installer is assisted: it asks « for me only » or « for all users of this computer », the second with administrator rights, and the folder; `/currentuser` or `/allusers` chooses in a silent install; decided on 7 December 2026), DMG on macOS (no Mac App Store package since 22 December 2026, task 647), AppImage and Flatpak on Linux. The `desktop` GitHub workflow builds the three systems; it is started by hand.

**What the desktop does not have yet.** The gauge camera, QR codes and Apple Health answer as on a device without them (`desktop.js` lists each one). Bluetooth Classic is not there: Web Bluetooth is Bluetooth Low Energy only. USB downloads are (section 16).

**Dive computer download (Bluetooth LE, Web Bluetooth).** The same screens and the same plugin contract as on the phones; the transport is split as on Android, only the radio changes. libdivecomputer and the port of `qt-ble.cpp` (`core/compat/bluetooth_compat.cpp`) run in the core's helper, which implements `bt_transport.h` with `WindowBtTransport` (`desktop/host/host.cpp`): each GATT operation (connect, discover, write a descriptor, write, read, close) goes out as a `btRequest` event and blocks the core thread until the window answers (`btReply`) or the timeout expires; notifications come back unasked (`btNotify`, hex bytes, sent without an id so the helper does not answer them) into a queue that serves libdivecomputer's blocking reads with their timeouts, as the Kotlin `BluetoothTransport` does; a disconnection or `downloadCancel` ends every wait. In the window, `plugins/benthic-core/web-bluetooth.js` runs these operations on `navigator.bluetooth` one at a time; the CCCD write becomes `startNotifications()` (Web Bluetooth forbids writing it). Web Bluetooth reaches only the services named in the request: the serial services of `qt-ble.cpp` and the McLean Extreme's (`SERVICES`). The device is chosen in the main process (`desktop/bluetooth.cjs`): Electron's `select-bluetooth-device` lists the devices around (the scan: `bluetoothDevice` events, Chromium's ids are the MAC addresses on Windows and Linux, a name Chromium makes up for a device without one is dropped) and the download's device is handed to the window's pending `requestDevice()` by its address; the request is started from the main process with `executeJavaScript(…, true)`, which gives it the user gesture Chromium asks for. Pairing that asks only for a confirmation is accepted; a PIN cannot be typed yet. libdivecomputer's log is `<userData>/libdivecomputer.log`. The display stays on during the download, as on the phones (`desktop/power.cjs`, Electron's `powerSaveBlocker` "prevent-display-sleep", one per window, released at the end, on failure, on cancel and when the window closes); `keepScreenAwake` uses it too. Tests: `tests/desktop/ble-download.test.mjs` downloads from a simulated McLean Extreme (`tests/desktop/fake-mclean-ble.mjs`, libdivecomputer's protocol behind a simulated `navigator.bluetooth`) through the plugin, the bridge, the device choice and the real helper; `tests/app/web-bluetooth.test.mjs` and `tests/desktop/bluetooth.test.mjs` test each side.

**Metered connection (task 2026-11-15-202).** « Seulement sur Wi-Fi ou câble » stops the automatic sync (edits sent after a change, the retry, the exchange at start, the catch-up when the network returns) on a metered or tethered link; « Synchroniser maintenant » always works. Chromium has no such signal on desktop, so the main process asks the system (`desktop/network.cjs`, `window.benthicDesktop.network`): Windows, WinRT `GetConnectionCost()` through PowerShell (Fixed or Variable, or a mobile broadband profile, is metered; a phone's Wi-Fi hotspot is marked so by Windows); Linux, NetworkManager `nmcli ... GENERAL.METERED` (yes or yes (guessed)); macOS, the default route's hardware port (iPhone USB, cellular modem), the iPhone hotspot's gateway 172.20.10.1 or DHCP option ANDROID_METERED (written from the system's documented output, not run on a Mac). When nothing can tell (no `nmcli`, a failed command, a timeout, an unsupported system) the answer is `unknown` and the sync is allowed. The answer is cached, asked again when the network interfaces change (a 15 s in-process check, only while a window watches) or after 5 minutes, and the commands are asynchronous with an 8 s timeout, so the interface never waits on them except the start-up exchange, which waits at most 2.5 s when the switch is on. `BC_NETWORK_COST=metered|unmetered|unknown` forces the answer for checks.

**One logbook, one window (decided on 12 December 2026, task 2026-12-12-589).** The desktop app keeps one logbook, `<userData>/carnet` (local, or the Benthic+ server's repository as on the phones; a git repository of the diver in the alpha only), in one window with one core helper. The window's title is « Benthic ». `desktop/windows.cjs` owns that window and answers the interface's `bc:logbooks` messages (`recent`, `open`, `close`, `rename`, `transition`, `transitionStage`, `transitionDone`, `create`); `desktop/logbooks.cjs` keeps the logbook's name, when it was opened and its dive and site counts at the last close (`<userData>/logbooks.json`, version 2). The preload gives the interface `window.benthicDesktop.logbook`: `{id: 'main', kind: 'main', name, location: ''}`, or `null` while the logbook is closed. The app always opens its logbook at start; there is no start-up choice. The diver changes logbook only by importing one from outside and accepting that it replaces the current one (the phones' « Remplacer ce carnet » flow); files come in only through Importer and leave only through Exporter, and a file dropped on the window does nothing. Commands: on macOS, the Fichier menu (Nouveau carnet… ⇧⌘N, Renommer le carnet…, Fermer le carnet ⌘W, Nouvelle plongée ⌘N, Importer… ⌘I, Exporter… ⇧⌘E, Imprimer… ⌘P); on Windows and Linux, the Fichier menu of the title bar (tasks 2026-12-14-597 and 601, below; the « Mon carnet ▾ » selector is gone). « Nouveau carnet… » (`components/DesktopNewLogbook.svelte`) asks for the name and, when the logbook has dives, warns that they will be replaced, with « Exporter d'abord… », « Annuler » and « Remplacer »; replacing empties the logbook in place through the phones' replace path, with its safety copy (`replaceOpenLogbook(null)`). « Renommer le carnet » changes the name in `logbooks.json` and `bc.logbookName` together. « Fermer le carnet » saves the counts, stops the helper and reloads the window on « Carnet fermé » (`components/DesktopLogbookClosed.svelte`): the logbook's card with « Ouvrir », then « Importer un carnet… » and « Nouveau carnet… », which reopen the logbook and then replace it after confirmation; the rail's sections are dimmed and inert. The first launch's own « Nouveau carnet » (the release edition's « Pour commencer ») goes through the main process: after a native confirmation, the old `carnet` and its credentials are moved to `<userData>/replaced/` (only the last one is kept).

The `file` (a `.ssrf` opened in place), `git` (a repository per window) and `cloud` (Google Drive, OneDrive, Dropbox, WebDAV) kinds, « Ouvrir un carnet… », « Carnets récents », « Ouvrir au démarrage », the « Fichier du carnet » settings, opening a dropped or double-clicked `.ssrf` as a logbook, several windows were removed on 12 December 2026 (`desktop/cloud.cjs` with them). **Migration.** At the first start after the change, `adoptLegacyLogbook` (`logbooks.cjs`) runs once (marker `single: 1`) on the logbook shown at start (the first of those open at the last quit, else the most recently opened). If it was `main`, nothing moves. If it was a file or cloud logbook with no dive and no site, nothing moves either and no transition screen shows; one already offered is withdrawn and the logbook set aside for it is put back (13 December 2026). If it was a `.ssrf` file, or a file in a personal cloud, that Benthic can still read, `carnet` and its credentials are set aside in `<userData>/before-single-logbook/`, the app starts on an empty logbook and the transition screen « Benthic garde maintenant votre carnet » (`components/DesktopTransition.svelte`) shows once: « Importer {fichier} » (with the dive count when Benthic's git copy is still the file as it last wrote it, its folder, « le dernier carnet ouvert »; a cloud logbook names its service and imports the copy Benthic downloaded), « Importer un autre fichier », « Commencer avec un carnet vide ». The file is copied to the import area before the import; it is never written to nor deleted. If the file is out of reach, or the logbook was a git repository (alpha), its git copy (`<userData>/logbooks/<id>/repo`) becomes `carnet` (the old one set aside first), a git logbook's token becomes `git-remote.bin`, and its name is kept; in the window, `adoptLegacyStorage` (`app/src/lib/window-logbook.js`) moves that logbook's per-id snapshot and column keys to the plain keys. The other caches in `<userData>/logbooks/` stay on disk, untouched.

**The logbook document of Benthic Desktop (task 2026-12-14-596).** For a Benthic Desktop buyer on the desktop, and nobody else, the open logbook is a document the diver saves: in a `.benthic` file, in a git repository or on a WebDAV server, or nowhere yet. A Benthic+ subscriber's desktop app, the phones and the tablets keep the path of section 11: `documentMode` (`lib/desktop-access.js`) is the one gate, and the engine does nothing, not even create its folder, before the interface asks for `adopt`, which refuses a logbook that has the access of an account.

| Piece | Where | Role |
| --- | --- | --- |
| The engine | `desktop/document.cjs` (`bc:document`) | The operations, one at a time: save, open, new, close, recover, ignore, the recent list, the checks of a connection. It holds the places, the passwords and the paths: the page gets a word for each choice (`choice`), never a path to choose nor a password back |
| Its memory | `desktop/document-store.cjs`, `<userData>/document/` | `document.json` (the document, the recent ones, the change in progress), the data of the last save, `access/` (passwords, encrypted with `safeStorage`; without it they last the session), `set-aside/`. `bridge.cjs` refuses these paths to the page |
| The places | `document-file.cjs`, `document-webdav.cjs`, `document-git.cjs`, `git-objects.cjs` | What each one compares and how it writes (below) |
| The screens | `app/src/lib/document-ui.svelte.js`, `document-state.svelte.js`, `document-form.js`, `components/DocumentHost.svelte` and `Document*.svelte` | Every command and question in one place (below) |
| The page's half | `app/src/lib/desktop-document.js`, `desktop-document-data.js`, `desktop-document.svelte.js` | Builds and reads the content, and replaces the Benthic data of the store |

- **The working copy is written as before.** Every edit goes to `<userData>/carnet` and the page's store at once. A save pins the logbook's commit (`benthic-document-save`) and takes the data at one moment, then writes that version: an edit made meanwhile leaves the document modified. **Modified** is a comparison, not a flag: the logbook's tree and the SHA-256 of the Benthic data against those of the last save, so an edit undone is no change. The device's own lists (cylinder and weight types, dismissed suits and computers) are saved but do not count; opening a document adds to them.
- **File.** The full export with the photos and videos, the personal data in clear, and what this computer cannot open copied still sealed (`benthic/sealed/`, docs/benthic-format.md). Written beside the file, flushed, read back, then renamed over it; where nothing can be written beside it, written in place with the old content kept until the new one was read back. Conflict: size and date, then the SHA-256.
- **WebDAV.** The same file, replaced with `If-Match` on the ETag last seen (`If-None-Match: *` for a new one). When the answer is lost, the file is read again to know whether it arrived.
- **Git.** The logbook's tree byte for byte on the diver's branch, the rest on the branch `benthic` (one JSON file per item). One save is one commit on each branch that changed, then a push, `benthic` first; never a forced push: « replace anyway » is a commit on top of the server's head. Without a network the commit waits in `document/git/<id>/` (`pendingPush`) and leaves with the next save. **The certifications, the insurance, the medical certificates, the other documents and the files of trips are written in clear**, with their scans and PDFs (`certifications/photos/`, `trips/files/`), whether the repository is private or public; opened elsewhere, they are sealed with that computer's key. What this computer cannot open is written sealed, as it is (`documents/<hash>.json`), and never removed. The profile (emergency contact, blood group, date of birth) and the photos and videos of dives never go there: they stay on the computer (`document/residue/`, `media/`). A push the host refuses for a file that is too big (GitHub: 100 MB) is the error `TOO_BIG`, and the document stays modified. At the connection only, one request without the diver's credentials tells whether the repository is `public`, `private` or `unknown`; it is advice for the interface and changes nothing.
- **Changing the open logbook** (open, new, close, ignore): the new one is built beside, checked, then the change is written in `document.json` (the point of no return), the folders are exchanged, the page writes its data and the window starts again. A stop before that point changes nothing; after it, the next start finishes.
- **At the start** `start` answers `ready`, `recover` (the app stopped with unsaved changes: keep them, or go back to the last save), `unreachable` (file or server), `restarting` (another computer saved since: the document is opened again) or `closed`.
- **The buyer's logbook of before** becomes an unsaved document where it is. If its owner leaves it without saving, it goes to `document/set-aside/<date>/` with its data, and the app never deletes it.
- **To the Benthic+ account (task 2026-12-14-598).** When the account of a document's owner has Benthic+, the document stays one (`documentMode` keeps it, the account's synchronisation waits) until it is moved. `lib/document-transfer.js` holds the order, which is the safety: `transferBegin` writes the answer in `document.json`, the account's repository is connected, « Conserver » sends the logbook as a new version on top of the account's (`two-logbooks.js` `keepDevice`, never a forced push), and only then `leave` ends the document in one write. A failure or a stop before that write leaves the document whole: at the next start the account's access is forgotten and the move starts again, without asking when the answer was « Conserver ». The document's file, repository or WebDAV file is neither written nor deleted; its passwords are dropped. What « Ne pas conserver » leaves and its place does not have goes to `document/set-aside/`. The state of any earlier synchronisation is dropped (`forgetAccountSync`), so the first one joins the two sides and deletes nothing in the account. A session signed in before the subscription does not hold the address of the account's repository: the app asks to sign in again.

- **The screens.** `lib/document-ui.svelte.js` is the only caller of the engine: the menus' commands, the start screen (« Carnet fermé » with the recent logbooks), a double-clicked `.benthic`, the import of another app's logbook and « Sauvegarde et restauration » (the history of a git document) all go through it, one at a time, and whatever leaves the open logbook asks about its changes first (`leaveFlow`). It looks at the document every 1.5 s to keep the title (`bc:documentWindow`), and again before each question, so an edit of the last second counts.
- **Closing and quitting.** The window's close button, « Quitter » and the end of the system's session hold the window (`windows.cjs`), and the page asks (`bc:closing`): it answers `heard`, then `cancel`, `now`, or `afterChange` (« Ne pas enregistrer » puts the last saved version back first). A page that does not answer in 8 s lets the window go: its changes are offered at the next start. The quit waits for the core's helpers, those of closed windows included.
- **The title bar of Windows and Linux (tasks 2026-12-14-597 and 601).** No native menu and no system title bar: `components/MenuBar.svelte` draws one 36 px bar (`--bc-menu-bar-h`) with the logo, the menus and the document's name, over the whole window, for both offers. `titleBarStyle: 'hidden'` with `titleBarOverlay` keeps the system's own buttons; the page tells the main process the theme and whether a dialog's scrim covers the bar, and the buttons take its colours. The contents of the menus and what each item can do now are `lib/menu-bar.js` (pure, tested); the commands reach the pages through `lib/menu-commands.js`, the same as the Mac's native menu. `--system-title-bar` (Linux only) keeps the desktop's own title bar with the HTML bar right under it, for a desktop where the overlay does not work.

Tests: `tests/desktop/document*.test.mjs` (two computers, each place, conflicts, failures, a power cut at each step; with the real core when `BENTHIC_HOST` is set) and `tests/app/desktop-document-data.test.mjs`, `document-form.test.mjs`, `menu-bar.test.mjs`. Side by side with the mock-ups: `tests/visual/document-596.json`, `tests/visual/transfer-598.json`.

**Interface.** From 1200 dp wide the desktop app shows the logbook as a table beside the detail (`pages/DesktopLogbook.svelte`, `lib/desktop-table.js`); below, the tablet layout. `lib/layout.svelte.js` tells the desktop app (`desktopApp`, `desktopMac`) and its width (`layout.desktop`). See docs/system-design.md, section 7, and docs/ui-specification.md, « Desktop logbook ».

**Uninstalling signs the device out (to-do 369, Windows NSIS only).** `desktop/nsis/uninstall.nsh` (`customUnInstall`, which runs before the program files are removed and not for an update, `${isUpdated}`) starts the installed program once with the private switch `--benthic-uninstall-sign-out`, whatever the answer to the question about deleting the data, then asks that question. `desktop/main.cjs` handles the switch before anything else (no window, no single-instance lock, no logbook opened) and `desktop/uninstall-sign-out.cjs` does the work: it reads `server-session.bin` with `safeStorage`, calls `POST /v1/auth/sign-out` with the session token (the call « Se déconnecter » makes; the server ends the session and drops its push tokens) with a limit of 4 seconds, deletes `server-session.bin`, `git-remote.bin` and `cloud-account.bin` (what « Se déconnecter » deletes; the data key and the logbook stay), and exits with code 0. The process ends itself after 8 seconds whatever happens, so an uninstall is never blocked. The server's address is the build's: `prepare.cjs` writes `server-url.json` in the resources (https only; http to this machine in a development run). The switch only signs this device out. Limits: an administrator's uninstall of an all-users install that runs under another Windows account cannot decrypt this user's session (DPAPI), so nothing is ended and the session expires on the server; a running Benthic is closed first by the uninstaller itself. The Microsoft Store package (`appx`), the macOS app (`dmg`) and the Linux packages (AppImage, Flatpak) run no code at removal: their session stays on the server, listed as a device of the account, until the diver ends it from the account's devices or it expires, and their local data is removed by the system or stays. Tests: `tests/desktop/uninstall-sign-out.test.mjs`.

**Updates (decided on 7 December 2026, built by task 2026-12-08-558).** The packages downloaded after a purchase (NSIS on Windows, DMG on macOS, AppImage on Linux) update themselves with **electron-updater** (electron-builder's `generic` provider). The update files (`latest.yml`, `latest-mac.yml`, `latest-linux.yml`, the installers, their `.blockmap`, and on macOS a `.zip` beside the `.dmg`, which Squirrel.Mac needs) are published with the installers on `https://downloads.benthicdivelog.app` (the R2 bucket of site/README.md, « Publishing the installers »; Cloudflare Pages refuses files over 25 MiB). The app checks at start-up, then every hour; a found update downloads in the background, its sha512 is checked, and it is installed when the app restarts. Store packages (`appx`, Flatpak) never check: their store updates them (`process.windowsStore`, `FLATPAK_ID`). `desktop/updates.cjs` holds it: `updatesAllowed` decides whether the build checks (packaged, not a store package, on Linux an AppImage only); `createUpdateService` is the state machine over electron-updater's events (`checking`, `current`, `downloading` with its progress, `ready`, `failed` with the phase `check`, `download` or `install`), checks at start-up then every hour (no more once an update is ready), and sets `autoDownload` and `autoInstallOnAppQuit`; « Redémarrer maintenant » is `quitAndInstall(true, true)` (silent, then started again). The interface reads it through `window.benthicDesktop.updates` (`bc:updates`; `{ status: 'off' }` where nothing checks, and then nothing is shown): the version line of the desktop « À propos » (`components/DesktopUpdateLine.svelte`) and the notice « Mise à jour prête » (`components/DesktopUpdateNotice.svelte`, once per downloaded version: the answer is kept in `<userData>/updates.json`). Installed for all users on Windows (the program folder cannot be written), the texts say an administrator will be asked and « Redémarrer maintenant » carries a shield. An installation asked when Benthic quit is remembered in `updates.json`; if Benthic starts again at the same version (the administrator's authorisation refused), the line shows the failure until « Réessayer », and nothing checks by itself in that session. Texts and states: `lib/desktop-updates.js`; tests: `tests/desktop/updates.test.mjs`, `tests/app/desktop-updates.test.mjs`. Signing: macOS updates need a Developer ID signed and notarised app; Windows installers are not signed at launch (decided on 7 December 2026): electron-updater works without a signature and SmartScreen warns only on the first install; Azure Artifact Signing (about 10 USD a month, the only offer that accepts an individual in Canada, a sold GPL app and shows the developer's own name) comes once sales justify it. Certum Open Source is excluded (revoked for software distributed commercially); SignPath Foundation would show itself as the publisher.

## 11. Benthic server (release edition)

Decided on 16 November 2026. **Release edition** (the default build, in `main` since 18 November 2026; `VITE_EDITION=alpha` builds the alpha behaviour): the app keeps working without any server (local mode; the Subsurface cloud and the own git repository are the alpha's: the beta never offers to open a logbook in a cloud drive or a personal git repository, decided on 18 November 2026, and the git code stays for the Benthic server). The Subsurface cloud mode of section 6 is unchanged: there the log stays in Subsurface's format and desktop Subsurface reads and writes it (see AGENTS.md, "Coexistence"). This section is only the Benthic-server edition. The server code, the development stack and the hosting plan live in a **private repository** (`benthic-server`); this section only fixes what the app and the server agree on. The logbook format (11.3) was decided finally on 18 November 2026: the dives stay in Subsurface's git format, and this decision replaces the earlier ones of this section.

### 11.1 Components and what lives where

```
                      app (phone, tablet, desktop)
            ┌──────────────┬──────────────────┬─────────────────┐
            │ HTTPS JSON   │ git over HTTPS   │ HTTPS (signed   │
            │ /v1/...      │ (scoped token)   │ object URLs)    │
            ▼              ▼                  ▼                 │
     ┌─────────────┐  ┌───────────┐    ┌────────────────┐      │
     │ Benthic   │  │ Git       │    │ Object storage │      │
     │ API         │─▶│ hosting   │    │ (S3-compatible)│◀─────┘
     │ (sign-in,   │  │ 1 repo /  │    │ photos, videos,│
     │  sharing)   │  │ user      │    │ encrypted docs │
     └──────┬──────┘  └───────────┘    └────────────────┘
            │ SQL
            ▼
     ┌─────────────┐
     │ PostgreSQL  │  accounts, sessions, opt-in shared data
     │ + PostGIS   │  (friends, public site base)
     └─────────────┘
```

| What | Where | Notes |
| --- | --- | --- |
| The dives (with sites, trips, cylinders) | Git repository, branch `main`, **Subsurface's git format**, read and written by the core | One engine for the alpha and OD+ (section 11.3). |
| Everything Benthic-only (inventory, kits, maintenance, gas analyses, certifications, diver profile, settings) | Same repository, branch `benthic`, JSON files | Never read or written by Subsurface's code (section 11.3). |
| Accounts, sessions, friends, public site base | PostgreSQL + PostGIS | Sharing is **opt-in** (section 11.7). |
| Photos, videos, encrypted documents | S3-compatible object storage | Referenced by content hash (section 11.6). |
| Sign-in | Benthic API | E-mail code, no password (section 11.2). |

The API never holds the logbook itself: the app talks to the git hosting directly with a scoped token that the API hands out at sign-in. Git gives what the logbook needs: history, offline work on the device and a merge when two devices changed the same logbook.

### 11.2 Sign-in contract (API v1)

All bodies are JSON (`Content-Type: application/json`), UTF-8. Addresses are lower-cased by the server. The account is created at the first successful verification: the app has no separate "create account" call.

**`POST /v1/auth/code`** sends a 6-digit code to the address.

Request: `{ "email": "diver@example.org" }`

Response `200`: `{ "ok": true, "expiresInSeconds": 600, "resendAfterSeconds": 30 }`. The response is the same whether the account exists or not.

**`POST /v1/auth/verify`** checks the code and signs in (and creates the account if it is new).

Request: `{ "email": "diver@example.org", "code": "123456" }`

Response `200`:

```json
{
  "sessionToken": "opaque, 64 hex characters",
  "sessionExpiresInSeconds": 7776000,
  "user": { "id": "17", "email": "diver@example.org", "isNew": true },
  "repository": {
    "url": "https://git.example.org/<user>/logbook.git",
    "branch": "main"
  },
  "git": {
    "username": "<user>",
    "token": "scoped git token",
    "scopes": ["read:repository", "write:repository"]
  }
}
```

`repository` and `git` are present only when the account holds Benthic+ (git sync is Benthic+ only); any other account gets the session and `user` alone, and the purchase answer then carries a fresh sign-in answer with them. The git token only reaches the repositories of that user. The app keeps `sessionToken` and `git.token` in the platform's secure storage (Keychain, Keystore), never in the device store or in logs. Each successful verification issues a new git token for that session only; the server revokes it when the session ends (sign-out, a device ended in the console, expiry) and when Benthic+ ends, so a git call refused with 401 means the session or the subscription is over.

**`GET /v1/health`** returns `{ "status": "ok" | "degraded", "db": true, "forgejo": true }`, without authentication. The app can use it for the "server unreachable" state.

**Errors.** Every error is `{ "error": { "code": "...", "message": "...", "retryAfterSeconds": 600 } }` (`retryAfterSeconds` only when relevant; also sent as the `Retry-After` header). The `message` is for logs only: the app shows its own translated text for each `code`.

| HTTP | `code` | When | App behaviour |
| --- | --- | --- | --- |
| 400 | `INVALID_ADDRESS` | The address is not a valid e-mail address | Error under the address field |
| 400 / 401 | `WRONG_CODE` | The code is malformed (400) or does not match (401) | Error under the code field; the person can retry |
| 410 | `CODE_EXPIRED` | The code is older than 10 minutes, or already used | "Get a new code" |
| 429 | `TOO_MANY_ATTEMPTS` | 5 wrong codes, or 5 codes requested in 10 minutes: the address is locked for 10 minutes | Message with the wait (`retryAfterSeconds`); both buttons disabled until then |
| 429 | `RESEND_TOO_SOON` | A second code was asked within 30 seconds | None: a guard only. "Send the code again" stays disabled during the countdown (from `resendAfterSeconds`), so the app never calls early and shows no separate message |
| 502 | `UNREACHABLE` | The server could not send the e-mail or finish provisioning | Same screen as a network failure |
| 404 / 500 | `NOT_FOUND`, `SERVER_ERROR` | Unknown route, unexpected error | Same screen as a network failure |
| (no response) | `UNREACHABLE` | Client side: no network, timeout, TLS failure, a 5xx without a JSON body | "Server unreachable": **Try again** and **Choose another place** |

The 6-digit code, the 10-minute expiry, the 5-attempt limit and the 10-minute wait are the values of the design tasks 259 and 260. They are server constants: the app reads the actual delays from `expiresInSeconds`, `resendAfterSeconds` and `retryAfterSeconds`, never from its own copy.

**In the app (tasks 2026-11-16-259 and 260).** The server's address is the build's `VITE_SERVER_URL`; while developing (`vite`) it defaults to `http://10.0.2.2:8080` on Android and `http://127.0.0.1:8080` elsewhere, and a built app without the variable has no address and shows « Le serveur ne répond pas » (`lib/server-url.js`). A release gets the production server, `https://api.benthicdivelog.app`, from `app/scripts/release-env.cjs` (Android: `npm run android:release`; desktop: `desktop/scripts/prepare.cjs` without `BC_DEV_SWITCHES`) and from the iOS workflow, which writes the same address for every build that is not a development build. Only https, or http to the development server of this machine, is accepted; the Android debug build alone allows clear text to those two addresses (`app/android/app/src/debug`). The calls go through the native HTTP client on a phone and the main process on the desktop (the API sends no CORS headers). The session (session token and git token) is kept by the plugin (`serverSessionSave`, Keystore, Keychain, `safeStorage`), never in the device store. The download (`lib/server-logbook.js`) lists the branch through the git host's HTTP interface and fetches the small JSON files; loading them into the core is the open point below and is not built, so the screen says the logbook cannot be opened yet.

**Creating a logbook and Benthic+ (tasks 2026-11-17-265 and 266).** The verify answer carries `user.subscribed` (boolean); an account that is not subscribed goes to the offer and nothing of it is kept on the device. The app writes a new logbook itself, with the session's git token, through the git host's HTTP interface (`POST .../contents`, several files per commit): sites and trips with the first dive that needs them, the dives in small commits (5 dives each), and `benthic.json` last, so that a logbook with a marker is a complete one. Which dives are on the server is read from the branch's tree; the device keeps only the ids it gave and the name (`bc.serverUpload`, no token), so an interrupted upload resumes with the same files and is offered again at the next start. An empty repository answers the tree request with 400 « sha not found » on Forgejo; the app reads that as empty. The dives come from the core as JSON (`getDive`) and are mapped in JavaScript (`lib/server-logbook-format.js`); the samples written are the core's plot samples. Not built yet: loading a logbook of the server into the core (the open point below), syncing later edits, Google and Apple sign-in and the store purchase (`lib/benthic-plus-billing.js`, one inert function each).

### 11.3 The logbook on the server (decided on 18 November 2026)

This replaces the earlier proposal of a Benthic-own JSON format for dives. **The dives stay in Subsurface's git format.**

- **One repository per diver** on the server's git host. The server is one more git host: the app syncs an OD+ logbook with the core's existing git code (libgit2), exactly as it already syncs a Subsurface logbook with the diver's own git repository ("Use my own git repository").
- **One engine: Subsurface's core**, for the alpha and for OD+. Filters, statistics, planner, calculations, edits and undo are never rewritten: every screen works on an OD+ logbook as it does today. Dives, sites, trips, cylinders, dive numbers and profiles are Subsurface's own data, read and written by the core.
- **Two branches in the same repository:**

| Branch | Content | Read and written by |
| --- | --- | --- |
| `main` | The dives, in Subsurface's git format | The core (Subsurface's code), as today |
| `benthic` | Benthic-only data, as JSON files (below) | The app, through generic git calls of the façade; Subsurface's code never reads or writes it |

- Subsurface desktop could open the `main` branch of an OD+ repository, but the supported way to use the dives in Subsurface remains the export (section 11.4). **The `benthic` branch must never be pushed to a Subsurface cloud repository** (alpha): on the Subsurface cloud nothing changes (AGENTS.md, "Coexistence").

#### What goes in the dive's extra data

Subsurface keeps the extra data (key-value pairs) of a dive when it loads and saves the git format (the `keyvalue` handling of `load-git.cpp` and `save-git.cpp`); unknown entries survive a round trip. Benthic stores there:

- the dive's **stable identifier** (decided on 23 November 2026): the key **`Benthic id`**, the short id of to-do #149 (10 characters of lowercase Crockford base32, `app/src/lib/short-id.js`), created once, never recomputed, never reused. The Subsurface dive number can change, the core's in-memory ids change at every read of the log, and the start time can be edited; this id cannot. Where it lives and how it is made:
  - **On the first dive computer** of the dive (`divecomputer::extra_data` of `dcs[0]`), next to `Benthic plan` and `Benthic title`. A dive is read by the first dive computer that holds the key (`benthic_id_of`, `core/libbenthic/internal.h`), so a merge of two dives keeps the first one's id; the second one's stays in its own computer, unread. Subsurface keeps it through its git round trip (`keyvalue` lines of `Divecomputer`); `tests/data/benthic-id.ssrf` is a roundtrip case for it.
  - **The id is made by the app, never by the core**: one generator (`newId()`), JavaScript first. The façade only stores what it is given: `benthicIds({ action: 'audit' })` lists every dive of the log, hidden ones (planned, invalid) included, with its id and start time; `benthicIds({ action: 'assign', assignments })` writes `{ "<core id>": "<Benthic id>" }` (`benthic_ids_json` and `assign_benthic_ids` in `core/libbenthic/benthic.h`). `createDive` takes a `benthicId` field, so a dive made by hand has its id from its creation. The lists (`listDives`, `listLoadedDives`, `listPlans`) and `getDive` return `benthicId`; the core's calls still take the core's id, and the app converts at one place (`app/src/lib/dive-id.js`: `coreIdOf`, `benthicIdOf`, `coreIdOfParam`).
  - **All dives at once (option a).** After each load or sync of the logbook, the app audits the log, and the dives that lack an id get one in one change, saved as **one commit named `Benthic ids`** (`ensureBenthicIds`, `logbook.svelte.js`; fire and forget, never blocking, once per list of dives). The change is **not an undo step** (an undo must never take an id away, and the copies of a dive that the undo history holds get the id too) and it counts as an unsaved change until the next save. A log that cannot be written (a locked cloud log, a version opened read only) is left as it is and tried at the next load. Dives downloaded, imported or planned in Benthic get their id by the same pass right after (a plan is saved first, then the pass looks at the whole log).
  - **Duplicates.** Two dives with the same id (Subsurface desktop split a dive, or a copy): the earliest by start time keeps it, the later one gets a new id through the same operation (`planBenthicIds`; the table order breaks a tie). The same happens to a value that is not a Benthic id.
  - **What refers to a dive uses this id:** the routes (`/dives/<id>`, `/dives/<id>/edit`, `/dives/<id>/complete`, `/plan/<id>`, `/trips/<trip>/dives/<id>`; an old numeric address is still read, once, as a core id of the running session), the links the app shares (`https://benthicdivelog.app/dives/<id>`; the links by start time, `/dives/at/...`, still open the dive), and the files of the `benthic` branch below;
- the **links to equipment**: the ids of the inventory items used (`gear/<id>`), of the kit used (`kits/<id>`), and the free description of a piece used that is not in the inventory.

Key-value is judged sufficient for OD+. The entries use the `Benthic ` prefix (the same mechanism as `Benthic title` for saved plans). Files on the `benthic` branch refer to a dive by this id (`"diveId"`).

**Equipment already in the logbook (decided on 18 November 2026).** Subsurface gives equipment no identity of its own, except dive computers. Dive computers are matched by what Subsurface already records (model, device id, serial number): no key is written. The suit, cylinders and weights are text in each dive; when a logbook enters OD+, the app lists their distinct values with their dive counts and the diver turns them into inventory pieces (merging variants, skipping rented items). The result is a **mapping rule** on the `benthic` branch (`gear-mapping.json`: text value → piece id): past dives are linked through it and are **not rewritten**. The extra data of a dive is written only when the dive is saved in Benthic (its id, the pieces used, pieces not in the inventory, the kit), and it always wins over the mapping rule; it also settles ambiguous cases such as two pieces with the same description.

#### The `benthic` branch

Renamed on 22 November 2026 (it was `opendives`, with `opendives.json` and the kind `opendives-data`), before the first store release and **without any compatibility in the app**: a repository still on the old branch is migrated on the server by `scripts/migrate-branch-opendives-to-benthic.mjs` (benthic-server, docs/server-migration.md there). In the same rename, the device's own history kept in the account's clone moved from `refs/opendives/device/` to `refs/benthic/device/` (renamed when the working copy is opened), and the extra data of the planned dives, which live in the diver's logbook shared with Subsurface, became `Benthic plan` and `Benthic title`: the core reads both the new and the old keys, writes the new ones, and a dive that is saved loses its old keys.

```
benthic.json                   { "format": 1, "kind": "benthic-data", "minReader": 1, "createdAt": "..." }
gear/<id>.json                     inventory item: cylinder, regulator, suit, ... (#42)
kits/<id>.json                     kit: a name and the `gearId`s of its pieces (#42, added on 17 November 2026)
cylinder-types/<id>.json           a cylinder type the diver added (task 2026-11-23-373): { format: 1, id, name, ml, mbar, createdAt, updatedAt }; one file per type, never in the Subsurface log. Two files with the same normalised name (letters and digits, case and accents ignored) merge in the clean-up pass: earliest id, the later `updatedAt`'s size, the other file removed. The core's default table (`default_tank_info_table()`) is code, not data: it is never copied or synced, only offered as « Tailles courantes »
maintenance/<id>.json              reminder or service record (#47)
gas-analyses/<id>.json             analysis of a cylinder's gas (#49)
certifications/<id>.json           certification or document (#48), sensitive: encrypted
profile/diver.json                 diver profile (#63): plain fields + one encrypted block
settings/settings.json             the diver's settings (30 November 2026, replacing the planned units.json, planner.json and computers.json): { format: 1, values: { "app.<name>"|"core.<name>": value }, setAt: { key: ISO time }, updatedAt }; only the keys the diver changed; merged key by key (docs/account-sync.md, « Settings »). The remembered dive computers stay on the device
keys/wrapped.json                  data key wrapped for the optional recovery phrase (section 11.5)
gear-photos/<id>.json              a photo of a piece or of an invoice, as a data URL (`photoId`, `invoicePhotoId`); moved from `media/` by a one-time migration
media/<dive id>.json               photos and videos of a dive, by hash (section 11.6)
dive-validations/<id>.json        validation of one or several dives by a buddy or an instructor (#37, task 309): signer, role, instructor number, method, date, signature PNG, and for each dive its id (`{ "benthicId", "hash" }`, a hash of the dive at the time of signing: "modified after the validation"); one record may hold several dives. Never written into the Subsurface dive file; the record sits beside the logbook keyed like `dive-equipment/` (by the dive's Benthic id; `{ "start" }` until the one-time move of 23 November 2026, `docs/account-sync.md`, « Dive ids »)
```

- **`<id>` is a short id (10 characters of lowercase Crockford base32, 50 random bits), created once on the device that creates the item, never recomputed, never reused.** It is a field of the file (`"id"`) and the file name. (Before 24 November 2026 it was a UUID v4; the old ids are rewritten deterministically, see docs/account-sync.md, « Short ids ». The *dive's* stable identifier above is a different thing.)
- A maintenance item holds the `gearId` of its item; a link to a dive is `"diveId": "<the dive's Benthic id>"`.
- JSON is written with sorted keys, two-space indent and a final newline, so that equal data gives equal files and text diffs stay readable.
- Commits on this branch are made by the app, signed "Benthic", one per validated action.

```json
// gear/<id>.json
{ "format": 1, "id": "...", "createdAt": "...", "updatedAt": "...",
  "type": "regulator", "name": "...", "brand": "...", "model": "...", "serial": "...",
  "purchasedOn": "2024-05-01", "tags": ["travel"], "retired": false }

// maintenance/<id>.json
{ "format": 1, "id": "...", "createdAt": "...", "updatedAt": "...",
  "gearId": "<uuid>", "task": "service", "intervalMonths": 24, "intervalDives": 100,
  "startOn": "2026-11-18", "lastDoneOn": "2026-03-10", "notifyDays": 30, "warnInDive": true,
  "history": [ { "id": "...", "kind": "service", "doneOn": "2026-03-10", "doneBy": "...", "cost": 185, "notes": "", "invoicePhotoId": "..." } ] }
// task: service | inspection | hydrostatic | battery | seals | travelCheck | custom (+ "label").
// Either interval may be null (not both for an active reminder). Dives counted: those where the piece is in the
// dive's equipment, after lastDoneOn (from startOn before a first service). The first criterion reached wins.

// gas-analyses/<id>.json
{ "format": 1, "id": "...", "createdAt": "...", "updatedAt": "...",
  "diveId": "<uuid>", "gearId": "<cylinder uuid>",
  "o2Percent": 32.0, "hePercent": 0.0, "pressureBar": 200, "analysedAt": "..." }

// certifications/<id>.json   (sensitive: the whole payload is encrypted, section 11.5)
{ "format": 1, "id": "...", "createdAt": "...", "updatedAt": "...",
  "enc": { "v": 1, "alg": "A256GCM", "kid": "...", "nonce": "<base64>", "ct": "<base64>" } }
// plaintext: agency, level, number, issuedOn, expiresOn,
// "documents": [ { "hash": "<sha256>", "mime": "application/pdf", "size": 123456 } ]

// profile/diver.json   (plain fields + one encrypted block)
{ "format": 1, "updatedAt": "...", "displayName": "...", "homeAirport": "...",
  "enc": { "v": 1, "alg": "A256GCM", "kid": "...", "nonce": "...", "ct": "..." } }
// plaintext of enc: fullName, dateOfBirth, bloodGroup, allergies, medicalNotes, emergencyContact { name, phone }
```

#### Kits and what a dive used (added on 17 November 2026, task 267)

```json
// kits/<id>.json
{ "format": 1, "id": "<uuid>", "createdAt": "...", "updatedAt": "...", "name": "Cold water", "gearIds": ["<uuid>", "<uuid>"] }
```

- `gear/<id>.json` also takes the optional fields `note` (the line under the name), `computerModel` and `computerSerial` (tie a dive computer to the dives it recorded), `firmware` and `firmwareReadAt` (read at a download, never typed). A dive computer enters the inventory at its first download.
- What a dive used goes in `dive.json`: `"gear": { "suitGearId", "undersuitGearId", "gearIds": [...], "adhoc": [ { "id", "name" } ], "kitId" }`. `adhoc` pieces (borrowed, rented) live only there and never enter the inventory. Weights stay in `weights`, outside the inventory.
- **On the device, beside the logbook:** the on-device logbook is still the Subsurface core's, so the content is kept in `dive-equipment/<id>.json` with `"diveKey": { "benthicId": "<the dive's Benthic id>" }`. The id does not change when the start time is edited (before 23 November 2026 the key was `{ "start": "<local start time to the second>" }` and editing the start re-keyed the file; those files are moved once, `docs/account-sync.md`, « Dive ids »). When the logbook is read in this format, the file's content moves into the dive's `dive.json` and the file goes away. The working copy is held in a file store with this layout (`app/src/lib/file-store.js`, IndexedDB until a file plugin is chosen), and `meta/state.json` and `meta/pending.json` (files changed here and not sent) stay on the device.
- After a Benthic+ subscription ends the inventory is read only for 30 days (the app writes nothing to it), then lost unless the diver subscribes again or exports it.

#### Versions and unknown fields

- Every file carries `"format": <integer>`; `benthic.json` carries `minReader`, the lowest app format that may write the branch.
- An app that finds `minReader` above its own format leaves the branch **read only** and says why; it never rewrites anything.
- A file with a `format` newer than the app knows, on a branch the app may write, is kept byte for byte and shown read only for that item.
- **Unknown fields are preserved.** The app reads a file as a JSON object, changes only the keys it owns and writes the object back; it never rebuilds a file from its own model.
- Adding an optional field is not a format change; changing the meaning of a field or removing one is, and raises `format`.

#### Merge and conflicts

- **`main`** (the dives): merged by the core's git code, as for any Subsurface logbook; the existing conflict handling applies.
- **`benthic`**: granularity is **the file** first, then **the field**. The device does the merge, never the server: the server only accepts fast-forward pushes. A device whose push is refused fetches, merges, then pushes again; offline work is a list of local commits that go through the same path when the network is back.
  1. Two devices that changed **different files** never conflict (git merges them).
  2. Two devices that changed **the same file**: the app does a three-way merge of the JSON objects (base = common ancestor, ours, theirs), key by key, instead of git's text merge. A key changed on one side only takes that change. Arrays (`tags`, `documents`, ...) are one value: changed on one side only, taken; changed on both, a conflict on that key. A key changed on both sides to the same value is not a conflict.
  3. A conflict on a key goes to the choice screen already built for the cloud conflicts (the "sync conflict" state, version choice). Until the person chooses, the later `updatedAt` is kept in the working copy and the other version stays in the history, so nothing is lost and a silent sync never blocks.
  4. Deleting an item deletes its file (git keeps the history). Deleted on one side and changed on the other: the change wins and the file stays; the person can delete it again.
  5. Two devices that **create** items never collide: the ids are random (50 bits), so the paths differ.
  6. For an encrypted file the app decrypts base, ours and theirs, merges the plaintext objects, and encrypts the result with a fresh nonce.

The merge of these JSON files is JavaScript in `app/src/lib`, tested in `tests/app`; it only needs the files, which the façade's git calls hand over.

#### Git on the device (decided on 18 November 2026)

The app keeps a real git working copy of the repository on the device, in the app's data directory, and talks to the server with git over HTTPS. **Git is libgit2, already linked in the core.** The core's own git code syncs the dives (`main`). For the `benthic` branch, the façade exposes a few generic libgit2 calls: clone, fetch and merge, commit of a list of files, push, status. This is a deliberate exception to "JavaScript first": git is not a Subsurface function, and isomorphic-git in JavaScript was rejected as too slow on a simulated mid-range phone (1,000 dives: 13 to 24 s to clone, 5 to 13 s per edit round trip; `docs/spike-git-on-device.md` on branch `spike/git-on-device`). A first push that is too big may be split into several pushes. The git host's web API is not used for the logbook.

#### Versions, backup and restore (decided on 19 November 2026, task 290)

Each sync of a Benthic+ logbook is a commit, and **a commit is a version**. The screens « Sauvegarde et restauration » read the versions from the **local clone** the core keeps for the configured logbook (libgit2, no network), through one façade call, `history_call(action, args)` (`core/libbenthic/benthic.cpp`; the plugin method `history`, `BenthicCore.history(action, args)`), which uses the generic `bgit_history_*` calls of `core/libbenthic/bgit.h`:

- `info`, `log` (the commits of the branch, newest first, with the files each one changed), `stats` (dives, sites and, on the `benthic` branch, pieces at a commit), `diff` (the files that differ between two commits), `read` and `files` (a file, or the files, as of a commit);
- `restore`: adds a **new commit** on the local branch whose content is that of the chosen commit, all of it or only some paths (one dive's folder). It never rewrites history and never forces a push; the log in memory is read again from the new commit and the sync sends it like any change. Restoring the newest version restores back what a restore replaced;
- `open` / `close`: a version loaded **read only**. The old objects are read from the logbook's own repository (a bare repository that borrows them through `objects/info/alternates`, nothing copied) and loaded with the core's usual local-git loading (`<folder>[v]`). The log in memory then has no address, so nothing can be saved or sent from it, and sync is paused in the app (`logbook.browsing`); `close` reads the logbook again.

What the screens know about a version comes from JavaScript (`app/src/lib/backup-history.js`, tested in `tests/app/backup-history.test.mjs` on real git repositories, and against the dev server in `tests/desktop/backup-restore.test.mjs`): a dive is the folder `YYYY/MM/[trip/]DD-Ddd-HH=MM=SS[~id]/` with a `Dive[-n]` file (core/save-git.cpp), and its **start time is its identity** across versions (a move into a trip or a renumbering does not make it another dive). Counts per version are those of the tree; « what changed since » is the diff with the current version; the changes of a dive are read from its files (site, buddy, notes, tags, ...); the deleted dives are the dives removed by a commit and absent from the current version, found by reading the whole history, so a deleted dive is **always recoverable**. The `benthic` branch has the same primitives (`bgit_history_*` take a folder and a branch); the screens count its pieces once the branch is on the device.

**Before the account:** the device's own logbook (`<files>/carnet`, one commit per save) is kept on the device when an account is created or the logbook is sent, so its history, deletions included, is not lost. `history_call("adopt")` (the plugin passes the device's logbook folder itself) fetches its head into the clone as `refs/benthic/device/<sha>` (`bgit_history_adopt`: local, nothing is sent, nothing is forced, each new head gets its own reference); `bgit_history_log` then lists those commits after the branch's own, so versions, a dive's versions and the deleted dives cover both periods, and a restore works from any of their commits (the objects are in the clone). The screens call `adopt` before their first read (`app/src/lib/backup.svelte.js`); the history is on this device only, it is not pushed to the server.

**Photos and videos are not in git** (decided on 19 November 2026): a deleted one is kept 90 days on the server (moved to `trash/`, purged by the bucket's lifecycle rule and by a job), then erased; the screens say so where deleting or restoring media is mentioned. **Deleting the account** erases the whole history with the repository, deleted dives included, and the objects with their trash (the confirmation says it). The server side is in the private repository.

### 11.4 Export to Subsurface and full export

An OD+ logbook already holds Subsurface data, so **the export to Subsurface is direct**: the core writes the dives it holds in Subsurface's format (XML or git), and the extra data (the `Benthic ` entries) stays in them, so that re-importing the export into Benthic maps to the same dives. Nothing is converted and nothing is dropped from the dives. Import from Subsurface (XML, `.ssrf` or a Subsurface git logbook) is the core's import as today; a dive already in the logbook is skipped when one of its computers has the same `deviceId` and `diveId`, or, for a manual dive, the same start and duration.

Using the dives in Subsurface desktop is supported **through this export**. Opening the `main` branch of the repository directly is technically possible but not the supported way. Data that Subsurface has no place for (inventory, kits, maintenance, certifications, gas analyses, diver profile) lives on the `benthic` branch and is not in the Subsurface export.

**Full export (decided on 17 November 2026):** a separate « export all my data » action, asked for by the diver (for example from the account), writes everything: the dives, the files of the `benthic` branch, the media files, and the decrypted sensitive items after the device unlocks them. It is the diver's copy of their data, distinct from the Subsurface export.

**Packaging (decided on 18 November 2026, engine in `app/src/lib/full-export.js` and `zip-stream.js`):** one ZIP archive in open formats, named `<logbook>.benthic` (task 2026-11-22-323: the same ZIP, with its own extension and MIME type `application/vnd.benthic+zip`):

- `manifest.json` at the root: format version, app version, export date, whether the media are in it, whether it holds sensitive data, and every file with its size and SHA-256 (the files not fetched are listed under `skipped`);
- `logbook/logbook.ssrf`: the logbook in Subsurface's format, written by the core's own export, compressed by the core (6 December 2026): `exportDives({ stage: true, deflate: true })` writes the staged file, then `deflate_file` (`core/libbenthic/benthic.cpp`; zlib, 256 KB pieces, never the whole file in memory) replaces it by a raw DEFLATE stream (ZIP method 8) and answers its compressed `size`, the `uncompressedSize`, the `crc32` and the `sha256` of the plain bytes (the manifest needs the SHA-256). The archive copies those bytes as they are (`zip.addDeflated`) instead of reading 50 MB across the plugin bridge and deflating them in JavaScript (1,359 dives on a Tab S6 Lite: about 6 MB read instead of 50 MB). Android (JNI `deflateFile`), iOS (`BenthicNative.deflateFile`) and the desktop (host call `deflateFile`) do the same; a plugin that does not know `deflate` answers a plain file and the archive compresses it in JavaScript as before (`openStagedLogbook`);
- `benthic/`: what only Benthic keeps, as JSON: `gear/`, `kits/`, `maintenance/`, `dive-equipment/` (as stored, unknown fields kept), `profile/diver.json`, `certifications/<id>.json` with their card photos in `certifications/photos/`, `gear-photos/` (photos of pieces and invoices), `settings.json` (the device's settings and the core's preferences). The device's own state (`meta/`: data key, pending list) and the account's credentials are never exported;
- `dive-media/`: the original photos and videos of the dives, **only when the diver chooses it at export time** (the screen shows the size with and without them; originals only on the Benthic server count as « to download »);
- the **sensitive items are in clear text** in the archive (date of birth, emergency contact, blood group, certifications and their photos): the device opens them with its key before writing. An explicit warning screen comes before the export. The archive is not encrypted. Legacy health-consent metadata remains in the export for compatibility and no longer controls the blood group.

It is written chunk by chunk (a streaming ZIP writer, stored or deflated entries, ZIP64 for entries of 4 GiB and more) to a file in the app's cache (phone) or temp folder (desktop), so memory stays flat with large videos; it reports its progress in bytes (for the time-left estimator), can be cancelled, and deletes the partial file on cancel or failure. The last step is the system's: the share sheet on the phone, the save dialog on the desktop; the cache copy is deleted afterwards.

**Import of a `.benthic` file (task 2026-11-23-360; engine `app/src/lib/benthic-import.js`, reader `zip-read.js`, screens `BenthicProgressSteps`, `FirstLaunchBenthic`, `BenthicImportOverlay`):** the inverse of the full export, **all or nothing**. The archive is read through a byte source (a picked `File` slice, or a staged file through `readFileChunk`; the desktop reads its staged copy through the bridge), never as one buffer. Order: (1) `inspectBenthic` reads the end of the archive and `manifest.json` only (counts for « Ce que le fichier contient »); (2) `verifyBenthic` reads every file of the manifest once and checks its size and SHA-256, and a missing or different file makes the file « incomplet » (nothing else runs); (3) the logbook entry is staged to the cache in 3 MB pieces and counted by the core, the Benthic JSON is read, and the profile and certifications (in clear in the archive) are sealed with this device's key into a scratch store; (4) the originals of the dives go to a media hook; (5) only then `writeData` changes the real store in one `trackedBatch` transaction (ordinary local edits, recorded as not sent yet; the folders of a group the file brings are replaced as a whole: equipment, kits, maintenance, dive use, gear photos; profile, certifications, documents), then the existing logbook path runs (`replaceDeviceLogbook`, or the new device logbook and `importData`). If that last step fails the store is put back; a cancel before the write, or any failure before it, changes nothing and deletes what was staged. Replacing is offered only for a logbook of this device (`replaceEligibility`): a logbook linked to an account is never deleted or overwritten from a file. The imported files meet an account later through the join step of `account-join.js` (natural keys, the server's ids kept, nothing sent before the diver has seen the summary). `settings.json` is verified but not applied. The media hook (`deps.media`) needs the plugin's `mediaAdopt` (branch `feature/dive-media`); without it the originals are verified and counted, not kept (`skipped`).

### 11.5 Sensitive data: encrypted on the device

The server and its operator must not be able to read the **sensitive items**: documents and certifications (#48), the profile's full name, date of birth, blood group, allergies, medical notes and emergency contact (#63). The rest of the logbook is readable by the server; the app and the privacy policy say this plainly. Because the sensitive items are encrypted on the device, the physical location of the object storage does not matter for them: they are unreadable wherever they are stored.

An older profile with a clear-text date of birth is migrated to the encrypted block when read, preserving its other fields and retrying if another edit changed it. Read-only profiles are not written: migration waits until writes are allowed. Such a legacy file must not be uploaded before migration. When merging a historical legacy profile, the date is treated as an encrypted field and never returned in clear text; a conflicting clear and encrypted date is rejected. This does not erase any clear text already present in Git history.

1. **Data key.** At first use, the device creates a random 256-bit key. It lives in the platform's secure storage and never reaches the server in clear.
2. **Encryption.** Sensitive payloads are encrypted on the device with AES-256-GCM (a fresh random nonce each time, the item id and `format` as authenticated data) before the commit or the upload. The file keeps `enc: { v, alg, kid, nonce, ct }`; `kid` names the key so that it can be rotated.
3. **Documents** (scans, PDFs) are encrypted the same way and stored in object storage under the hash of the **ciphertext**; the certification item holds the hash list.
4. **Getting the key on a new device**, in this order:
   - **Platform keychain.** iOS: the key is a synchronisable Keychain item (iCloud Keychain), so a new iPhone or iPad of the same Apple account receives it. Android: Google Block Store, with the system backup as a second route, restores it on a new Android device of the same Google account.
   - **Device-to-device QR transfer.** On a device that has the key, "Add a device" shows QR codes; the new device scans them and keeps the key in its own secure storage. The transfer is local (camera and screen), with the animated-code mechanism the app already has for dives and plans (`qr-send.js`, `qr-receive.svelte.js`); nothing passes through the server. The codes appear only after the person confirms on the old device.
   - **Recovery phrase (optional).** The person can ask for a generated phrase; the data key is then also stored **wrapped** in `keys/wrapped.json` (encrypted with a key derived by Argon2id from the phrase, parameters stored in the file). Off by default.
5. **Limits, said plainly in the app:**
   - The keychains do not cross platforms: there is **no transfer from an iPhone to an Android phone (or the reverse) through the keychain**. Changing platform needs the QR transfer or the recovery phrase.
   - **Desktop** (Windows, macOS, Linux) has no synchronised keychain: it relies on the QR transfer from a phone, or on the recovery phrase if the person made one.
   - The keychain routes depend on the platform account (Apple, Google) and on iCloud Keychain, or the Android backup, being turned on.
   - If every device and every platform backup is lost **and** there is no recovery phrase, the sensitive items cannot be read again, by anyone. The app says so, once, when the key is created.

Until the key routes are built, the single-device case works with the device's own secure storage alone.

### 11.6 Photos and videos: by hash

- **Synced like the rest (decided on 23 November 2026, replaces the opt-in).** For a Benthic+ account, the photos and videos of every dive are uploaded and synced to the diver's other devices, within the account's storage (10 GB). Free and local-mode logbooks keep them on the device; their references in the logbook are never touched.
- An uploaded file is stored once, under the **SHA-256 of its content** (`media/<hash>`), so the same photo uploaded twice, or from two devices, is one object.
- The reference lives in `media/<benthic id>.json` on the `benthic` branch: `{ "format": 1, "diveId": "<benthic id>", "items": [ { "hash": "...", "mime": "image/jpeg", "size": 0, "takenAt": "...", "caption": "" } ] }`. Merge: `items` are merged by `hash` (union); the caption is a field of the item.
- The app holds no storage credentials: it asks the API for short-lived signed URLs to upload or download an object. The API only signs for objects the person owns or that were shared with them (section 11.7).
- Originals are never altered or recompressed on upload.
- **Offline (decided on 18 November 2026).** Uploads made offline wait and leave when the network returns, like other changes. On the diver's other devices: **thumbnails are always downloaded and kept**, so the whole logbook stays readable offline; **originals are downloaded on Wi-Fi only**, following a setting « Toutes », « Celles des 12 derniers mois », « À la demande »; the default is « Celles des 12 derniers mois » for photos and « À la demande » for videos (they follow the setting if the diver changes it). An original not downloaded opens on demand when the network is there.
- **As built (task 2026-11-23-359).** The server signs and stores; it never sees a byte (`benthic-server/docs/media-sync.md`: `POST /v1/media/upload-url`, `download-url`, `have`, `GET /v1/media/usage`; 413 `QUOTA_EXCEEDED`; 403 without Benthic+). **Thumbnails are made by the app** (a 256 px JPEG drawn in the web view) and uploaded as objects of their own, named by `thumb` in the item: the server holds no image code, the app already decodes the picture, and R2 and MinIO treat them as any object. The plugin’s `media*` calls (`mediaAdopt`, `mediaPutBytes`, `mediaStat`, `mediaUpload`, `mediaDownload`, `mediaDelete`) keep the files in the device’s media folder and stream between a file and a signed URL (Android `HttpURLConnection`, iOS `URLSession` file tasks, desktop `desktop/media.cjs` in the main process; the web layer sends paths and hashes only; a picked file reaches the folder through `stageImport` in pieces, as an import does). The item adds `thumb`, `durationMs`, `width`, `height`, `name` to the format above. **Removing an item (task 2026-11-23-367).** `media/<dive id>.json` also holds `removed: [{ "hash", "removedAt" }]`, the tombstones of items taken off the dive. A removed item leaves `items`; the merge unions the tombstones (the latest removal of a hash) and drops an item whose `addedAt` is not later than its tombstone, so a removal reaches every device. Adding the same file again gives the item an `addedAt` later than the removal and it shows again. The objects stay on the server and the files on the devices; the quota counting is unchanged. **Deleting a photo from the logbook, on every device (tasks 2026-12-22-645; Christian, 22 December 2026).** « Supprimer la photo » (a trip's form) takes the item off as above, then, once « Annuler » is gone, writes `deleted: true` and the item's `thumb` into its tombstone (`{ "hash", "removedAt", "deleted", "thumb" }`; `withDeletion` in `lib/dive-media.js`). That mark is the only thing that deletes a copy: a plain tombstone (« Retirer de la plongée », or a deletion still undoable) never does. The merge keeps the mark of the latest removal of a hash (two tombstones of the same time join their marks; a later removal without the mark wins). The deleting device then deletes its original and thumbnail from its media folder and queues them for the server's trash (`POST /v1/media/trash`, sent once, by that device only). Every other device gets the marked tombstone through the account sync; each media run (`lib/media-sync.js`, `purge`, after every account sync and at start) deletes from its media folder every object a marked tombstone names that no reference file shows any more (the same photo in a dive or another trip is kept), and does not call the server. **Safety:** a copy is deleted only from that explicit mark, and only after every `media/*.json` file was read and parsed (`readStrict`); one file that does not read stops the deletions until the next run; a logbook not loaded yet has no marked tombstone, so nothing goes. **A closed app:** the deletion is noted in the device-store (`bc.mediaDeletions`: the file, the hashes and thumbnails) as soon as the photo leaves the trip, and removed by « Annuler »; one left over (the app killed while « Annuler » showed) is finished by the next media run (mark, copies, trash), unless the photo shows in its file again (put back or added again), in which case it is dropped and nothing is deleted. A file that does not read keeps the note for 30 days, then the note is dropped and the copies kept. Items also carry `addedAt` and, from EXIF, `takenAt` (the camera clock) and `camera`. The depth under a thumbnail is the profile depth at `takenAt` minus the dive start (JavaScript, from the profile samples). « Remplacer la photo du site » is kept as `media/site-<position>.json` (one item); nothing displays it yet. Not built: uploading the pictures the Subsurface logbook already references (the core returns only their count, not their file names).

### 11.7 Shared data: opt-in

Everything social lives in PostgreSQL + PostGIS, never in the logbook.

- **Off by default.** The account works fully with nothing shared. Each kind of sharing is a separate switch, each with a sentence that says exactly what leaves the device: for example "Follow friends" (name and the dives a friend chooses to show) and "Contribute my sites to the public site base" (site name, position, water type; no dive, no date, no name). **Exception for Benthic+ (decided on 19 November 2026):** the shared base of dive sites has no switch, because the terms of use say so; see 11.10.
- Sharing a site to the public base copies only the listed fields; the person's own logbook entry is not modified. Withdrawing deletes the copy.
- A follow needs the other person's acceptance.
- Nothing from the sensitive items (section 11.5) is ever shared.

### 11.8 Where the rest lives

The server code, the local development stack (containers, seed data, smoke test) and the hosting plan (hosting, backups, restore, monitoring, privacy-law notes, go-live checklist) are in the **private repository `benthic-server`**. They are deliberately not described here: this repository only holds what the app depends on.

### 11.9 Error and crash reports (decided on 19 November 2026; sent on their own with consent since 6 December 2026, task 528)

- **Consent.** One setting per device, `bc.errorReports.consent` (`true`/`false`, unset = false, not synced; `app/src/lib/error-reports.svelte.js`), off by default (Quebec's Law 25, art. 9.1): the checkbox « Envoyer les rapports d’erreurs » on the first launch (production edition) and in the Benthic+ conditions, the switch in Réglages › Avancé (phones, tablets, desktop). Without consent nothing is sent and nothing is kept: a native crash file found at the next start is deleted. Turning it off deletes the waiting reports, the installation id, the crash count and the recent keys. There is no dialog.
- **Sending.** With consent, each report goes to the server in the background, with no screen. Offline or refused for a while (`429`, `5xx`, no answer, an answer that is not the API's), it waits on the device (at most `MAX_PENDING` = 5, the oldest dropped) and is tried again at the next start and when the network comes back (`online`). A native crash is written at crash time and sent at the next start. The same report (kind, message, first three lines of the stack) is taken at most once every 10 minutes per device (`bc.errorReports.recent`), and at most 20 a session.
- **Content.** App version and edition (`alpha`, `beta`), platform, system version, device model, error message and stack, the route at the time (path only, e.g. `/dive/42`) the last lines of the app's own log (a ring of 40 lines of warnings, errors and routes) and, after them in the same `log` field, the navigation trace (section 13.5: at most 60 lines that start with `nav `, paths and events only). Then, each only when known: `buildCommit` (short git commit of the build, 4 to 40 hex characters, Vite `__BUILD_COMMIT__`), `coreVersion` (Subsurface's version and pinned commit, `__CORE_VERSION__`), `locale`, `utcOffset` (minutes east of UTC), `memoryFree`, `memoryTotal`, `storageFree` (bytes; plugin method `reportDeviceInfo`), `sessionSeconds`, `plan` (`free` or `plus`, never the account), `diveCount` (a number only), `diveComputer` (`{ model, firmware }`, the firmware once the core read it, errors of the Download page only), `installId` (random UUID per installation, `[A-Za-z0-9_-]{6,64}`, `bc.errorReports.install`; new after a reinstall, detected by the install time the plugin gives, or after the consent was turned off), `crashesLast30Days` (native crashes of this installation). Never a dive, a site, a name, a buddy, an e-mail address, an account identifier, a position, a token or a user name in a path: `app/src/lib/error-scrub.js` removes e-mails, tokens, coordinates and home folders from every text before it is sent.
- **The same log in a feedback** (Christian, 12 December 2026). Every feedback of the « Feedback » tab (`POST /v1/feedback`, benthic-server's docs/feedback.md) carries this `log` too, without the consent above (the tester taps « Envoyer »): `reportLog` in `app/src/lib/error-report.js` builds it for both, from the app's log and the navigation trace as they were when the tab was tapped, scrubbed by `error-scrub.js` the same way; at most 100 lines of 300 characters (40 + 60), 30 000 characters, within the server's limits (200 lines of 500, 30 000 in all). No box in the dialog; the privacy policy says so.
- **Caught.** Errors of the web layer (`error`, `unhandledrejection`), failures returned by the core through the plugin (code `CORE_ERROR`), uncaught Kotlin exceptions and Objective-C exceptions (`CrashReporter.kt`, `CrashReporter.swift`: written to a file, read at the next launch through the plugin methods `pendingCrashReport` and `clearCrashReport`), and on the desktop the main process, the renderer and the core's helper (`desktop/crash-reports.cjs`; a child process that ends while the app quits, is killed or ends on a termination signal, exit code 143 or 137, is not a crash). Native C++ crashes (signals) are not captured.
- **Contract.** `POST /v1/error-reports` on the Benthic API, no authentication, JSON body of at most 64 KB:

  ```json
  { "kind": "js" | "core" | "native", "appVersion": "0.3.0", "edition": "alpha" | "beta" | "release",
    "platform": "android", "osVersion": "Android 15", "device": "Pixel 8", "route": "/dive/42",
    "occurredAt": "2026-11-19T10:00:00Z", "message": "...", "stack": "...", "log": ["..."],
    "buildCommit": "a8af43c", "coreVersion": "6.0.5738 258beb4", "locale": "fr-CA", "utcOffset": -300,
    "memoryFree": 1500000000, "memoryTotal": 8000000000, "storageFree": 42000000000, "sessionSeconds": 62,
    "plan": "free" | "plus", "diveCount": 312, "diveComputer": { "model": "Shearwater Perdix 2", "firmware": "92" },
    "installId": "3f0c9a52-6d1e-4b7a-9c43-2a1f5e8d7b10", "crashesLast30Days": 2 }
  ```

  Required: `kind`, `appVersion`, `edition`, `platform`, `message`; the fields after `log` are optional, left out when unknown or outside the server's rules (`contextFields` in `app/src/lib/error-report.js` follows benthic-server's `api/src/error-reports.js`: `utcOffset` -840 to 840, bytes up to 2^50, `diveCount` up to 1 000 000, `crashesLast30Days` up to 100 000, `plan` `free` or `plus`). The server refuses an unknown field, `diveComputer.<other>` included, with `400` (task 529); texts are cut (message 2000, stack 12000, log 200 lines of 500). Answers: `200 { "ok": true, "id": "..." }`; `400 INVALID_REQUEST`; `413` over 64 KB; `429 TOO_MANY_REPORTS` with `Retry-After` and `error.retryAfterSeconds` (30 reports an hour per address and per `installId`). On `429` the app keeps the report and tries nothing before that wait (`bc.errorReports.retryAt`, 15 minutes when none is given, kept between one minute and six hours; one timer, also read at the next start): it never loops. It keeps the report on `5xx` or no answer too (tried again at the next start or when the network returns), and drops it on the API's own `400`, `413` or `422`. Reports are kept 180 days. The address is the server of the build (`VITE_SERVER_URL` in development); without one nothing is kept or sent.
- **Reading them.** The console's « Rapports d’erreurs » groups them by fingerprint (benthic-server, task 529).

### 11.10 Shared dive sites (decided on 19 November 2026, task 315)

Every Benthic+ diver's sites feed one **shared base of dive sites**, read as the « Carte mondiale » of the Sites tab. This replaces the opt-in "public site base" of 11.7 for Benthic+: the terms of use say so, there is **no opt-out**, neither global nor site by site. Only non-personal data goes to the base: **name, position, country, region, water type, depth, number of dives**. Never the notes, never the diver's name; diver names are shown nowhere, not even to the administrator. The server matches and merges duplicates by itself; a merge **never changes the divers' logbooks**.

All calls are JSON with `Authorization: Bearer <sessionToken>` (11.2). Base site ids are decimal strings. Errors use the format of 11.2. The calls need a Benthic+ account (`403 SUBSCRIPTION_REQUIRED` otherwise), except where a switch says more (below).

**Who may read the map.** The server has one switch: `subscribers` (default: Benthic+ only), `signed-in` (free accounts read) or `public` (no account; the website). The world map stays for subscribers for now. Reading calls answer `403 SUBSCRIPTION_REQUIRED` for a free account; the app shows its Benthic+ offer on that code and does not hard-code who may read. Contributing and the terms are Benthic+ only whatever the switch says.

The server imports OpenDiving Commons automatically and credits the catalogue and its sources on the map, the site card and About. `GET /v1/sites/open-data` publishes the derived geographic database under ODbL 1.0, without individual logbook sources or dive statistics. It is separate from the subscriber-only map; the export includes Commons source identifiers and the FWC source metadata.

**Terms of use.** Accepted once per account and version, before the first contribution.

- `GET /v1/sites/terms` returns `{ "currentVersion": "2026-11-22", "accepted": false, "acceptedVersion": null, "acceptedAt": null }`. Any signed-in account may read it. `accepted` is true only for the **current** version: when the server raises the version, the app shows the terms screen again.
- `POST /v1/sites/terms/accept` with `{ "version": "2026-11-22" }` (the `currentVersion` the app showed) returns the same object with the date. `409 TERMS_VERSION_MISMATCH` when the version is not the current one (reread the status); `403 SUBSCRIPTION_REQUIRED` for a free account. Accepting again keeps the first date.

**Contributing.** `PUT /v1/sites/contribution` with the diver's **whole** list of sites, each time (a site missing from the list leaves the base):

```json
{ "sites": [
  { "id": "<the site's id in the logbook, any text up to 80>", "name": "Poor Knights", "lat": -35.46, "lon": 174.74,
    "country": "Nouvelle-Zélande", "region": "Northland", "waterType": "salt",
    "depthMm": 30000, "diveCount": 6, "recentDives": 2, "baseSiteId": "123" } ] }
```

Required: `id`, `name`, `lat`, `lon`, `diveCount` (>= 1, the number of the diver's dives on this site). Optional: `country`, `region`, `waterType` (`fresh`, `salt`, `brackish`), `depthMm` (the depth the diver usually notes there, in mm), `recentDives` (dives of the last 12 months, counted by the app at each sync), `baseSiteId` (set when the diver added the site from the base: the server joins it to that site without matching). Any other field is ignored, so the app must not put a note or a name in it. Texts are cut (name 120, country and region 80).

Answer `200`: `{ "ok": true, "sites": [{ "id": "<local id>", "baseSiteId": "123" }], "removed": 0, "skipped": [{ "id": "...", "reason": "no-dives" | "no-position" | "no-name" | "invalid" }], "total": 4 }`. `sites` gives the base site of every kept site: the app stores it with the site (in the logbook's extra data, `benthic` branch) to mark « Dans vos sites » and to open its card; ids can change when the server merges two sites (below). A site with no dive, no position or at 0/0 is skipped, not an error. Errors: `403 TERMS_REQUIRED` (the current terms are not accepted: show the terms), `400 INVALID_REQUEST`, `413` (over 2 MB or 5000 sites), `429 TOO_MANY_REQUESTS` with `Retry-After` (20 per hour and account). Send it after the terms are accepted, then after each sync that changed sites or dives.

**Reading the base.**

- `GET /v1/sites/base?bbox=west,south,east,north&zoom=Z&limit=N` (`zoom` 0 to 22, default 10; `limit` 1 to 500, default 200; `west` greater than `east` crosses the antimeridian) returns `{ "mode": "sites" | "clusters", "total": 214, "zoom": 10, "sites": [Site], "clusters": [{ "lat": 0, "lon": 0, "count": 12 }] }`. In `sites` mode (zoom 13 and above, or few sites in the box) `clusters` is empty and `sites` has them all. In `clusters` mode the server has grouped the crowded cells into `clusters` (numbered teal markers; zoom in on tap) and returns the lone sites of the other cells in `sites`. Ask again when the map stops moving.
- `GET /v1/sites/base/list?bbox=west,south,east,north&limit=N&after=ID` returns `{ "sites": [Site], "next": ID | null }` in ascending ID order, including sites inside clusters. The list under the mobile map reads pages until `next` is null, restarting when the map moves. The same read permissions and bounding-box rules apply as for the map.
- `GET /v1/sites/base/nearby?lat=&lon=&radiusM=&limit=&q=` (`radiusM` 1 to 50000, default 5000; `limit` 1 to 100, default 30; `q` filters by name) returns `{ "sites": [Site + "distanceM"] }`, nearest first: « Choisir un site » and the suggestion « La carte mondiale a déjà un site à 160 pi » when the diver creates a site (call it with the new site's position and a small radius, for example 300).
- `GET /v1/sites/base/{id}` returns the card:

  ```json
  { "id": "123", "name": "Poor Knights", "lat": -35.46, "lon": 174.74, "country": "Nouvelle-Zélande", "region": "Northland",
    "waterType": "salt", "closed": false, "dives": 214, "fewDives": false,
    "carnets": { "waterType": "salt", "depthMm": 30000, "depthRangeMm": [18000, 40000], "divesLast12Months": 38, "fewDivesLast12Months": false } }
  ```

  `carnets` is « Ce que disent les carnets ». A **Site** (in lists) is the same without `carnets`. Under 5 dives the server sends `dives: null` and `fewDives: true`: the app writes « Moins de 5 plongées », and likewise for `divesLast12Months` / `fewDivesLast12Months`. The number of logbooks is never sent. A site merged into another answers **the other site** with `redirectedFrom` set to the id asked: the app replaces the id it stored. `404 SITE_GONE` when the site left the base. `closed: true` is a site reported and marked closed or forbidden.
- `POST /v1/sites/base/{id}/link` (empty body) returns `{ "baseSiteId": "123", "site": { "name", "lat", "lon", "country", "region", "waterType" } }`: what « Ajouter à mes sites » copies into the diver's logbook, with the current id (after merges) to keep as `baseSiteId` of that site. The copy is the diver's own: the base never changes it.

Reading is limited to 240 calls a minute and account (`429 TOO_MANY_REQUESTS`).

**Reporting.** `POST /v1/sites/base/{id}/report` with

```json
{ "reason": "wrong_position" | "duplicate" | "wrong_name_or_country" | "closed_or_forbidden" | "other",
  "details": "free text, up to 500, optional", "position": { "lat": -35.4586, "lon": 174.7421 }, "otherSiteId": "456" }
```

returns `{ "ok": true, "id": "..." }`. For « Mauvaise position » the app sends the diver's own position of that site as `position` (the administrator moves the site to the mean of the reports); for « Doublon d'un autre site » `otherSiteId` when the diver names one. Reports are anonymous to the administrator. One open report per account, site and reason (a second one replaces the first); `400 INVALID_REQUEST`, `429 TOO_MANY_REPORTS` (20 a day). A report needs a session even when the map is `public`.

**What the app never does.** It never sends a note, a diver's name or a dive date in these calls; it never writes to the base other than through `PUT /v1/sites/contribution`; it does not merge or edit base sites (the administrator does, on the server side: undecidable pairs, reports, positions).

## 12. Dive computer images (decided on 19 November 2026)

A catalog of normalized pictures of dive computers (512 and 128 px, one per libdivecomputer model) is built by `tools/dc-images` from `data/dive-computer-images/` (README there). The public repository holds the catalog (`catalog.json`, without image bytes) and the manual crops (`crops.json`); the webp files live on the Benthic server (`GET /v1/dc-images/{512|128}/<slug>.webp`, public, immutable, cacheable; `GET /v1/dc-images/catalog.json`).

App behaviour (built in tasks 2026-11-19-302 and 303; `app/src/lib/dc-model.js`, `dc-images.js`, `dc-image-state.js`, `components/DcTile.svelte`): the model text Subsurface keeps ("Shearwater Perdix AI") is matched to a catalog entry by vendor and product, ignoring case, spacing and "+"/"plus" (the product alone is accepted when it is unique). The catalog is fetched without an account, kept on the device and refreshed at most once a day when online; a picture is fetched the first time a model needs it and kept for good (Android and iOS: `@capacitor/filesystem`, `Directory.Data/dc-images/`, shown through `Capacitor.convertFileSrc`; desktop and browser: IndexedDB, shown as data addresses; the desktop main process fetches the bytes, `server.request` with `binary: true`). Nothing is bundled. A tile shows the generic icon while the picture loads or when it cannot be fetched (no message), asks again when the device is back online or at the next display after five minutes, and fades the picture in only when it came from the network. A model without a picture, or a download that fails, shows the usual placeholder; the picture is never required. Pictures whose catalog entry has `approx: true` are of a close model (low confidence).

The diver's own photo of a computer ("Changer d'image" in "Modifier l'ordinateur de plongée") is **account data, not shared data**: it belongs to that inventory piece, is kept compressed (longest side 1024 px, JPEG 80 %) in the inventory store (`gear-photos/<id>.json`, with the piece's other Benthic data, which will sync with the account's `benthic` data), and is never uploaded to `/v1/dc-images` nor added to the catalog or to the device's picture cache. The piece's own photo, when set, wins over the catalog photo wherever that piece is shown.

## 13. Navigation (decided on 19 November 2026)

This section is the contract of everything that moves the app from one screen to another. It replaces the patches of 13 to 19 November 2026 (the router guard of 18 November stays, as one part of it). `tests/app/navigation-contract.test.mjs` checks the sources against it; `tests/e2e/navigation.mjs` checks the running app.

### 13.1 The model

- **One owner of the history: Framework7's routers.** Each view (the five sections `#view-logbook`, `#view-sites`, `#view-profile` (Benthic+ only, task 347: created while `navigation.profile` is true, its routers guarded when `viewInit` fires), `#view-statistics`, `#view-tools`, `#view-account`, the first launch's view inside its popup, the desktop's side windows) has its own router and its own history, in memory. `browserHistory` is off. **Nothing is written to the browser's history**: no `pushState`, no `history.back()`, no fragment in the address, no `popstate` listener but the trace's. The account sheet's « #compte » entry (task 2026-11-18-281, point 5) is gone: what the task wanted (Back closes the sheet, no orphan entry) is done by the Back dispatcher, like every other sheet.
- **One passage for page changes: the router guard** (`app/src/lib/router-guard.js`), put on every router when its view starts. `router.back()` is ignored while a page change runs or while the router is held; `router.navigate()` waits for them to end (the latest one only; dropped after 3 s, or when another page change went through first). Code that follows a finger holds the router (`lockRouter`) and uses the guard's own doors: `heldNavigate`, `heldBack`, `dropPreviousPage`. No other file calls the router's original methods, edits a history, removes a page or writes `allowPageChange`.
- **One Back dispatcher** (`app/src/lib/back-button.js`, `goBack(source)`): the Android Back key and gesture (Capacitor's `backButton`), the keyboard's Escape, and the tests (`bc:back`). It closes the topmost thing that can close, one per press: a map's card or full screen, a row menu, a dropdown, a suggestion list (`lib/float-menu.js`), the side menu, the « + » choices, the topmost dialog, sheet, popup or popover (a form with unsaved changes asks first; the first launch goes one step back), a tool open in the right pane of Outils on a tablet (the pane closes, back to the list alone; Escape too), the logbook's selection, a search; then one page back through the guard; then the Logbook; then the app goes to the background. Escape stops before the pages, and only acts when no component answered the key. The navbar's arrow (`<Link back>`, or a form's own « attempt ») calls `router.back`, that is the guard.
- **One swipe back** (`app/src/lib/swipe-back.js`), Benthic's own, under the guard. Framework7's (`mdSwipeBack`, `iosSwipeBack`) is off; `preloadPreviousPage` keeps the page under the current one in the document, as Framework7 did for its own swipe. The gesture only moves the two pages; going back is one `heldBack({ animate: false })` once they are in place.
- **A touch can be taken away.** Every swipe that follows a finger is built on `horizontalSwipe` (`app/src/lib/swipe.js`): it hears the moves and the end of a touch on the element the touch started on (they are sent there even when that element has left the document), a `touchcancel` calls `cancel` (everything back in place at once, no animation: the system's Back can follow in the same instant), a new touch ends whatever was still followed, and a touch that starts in the system's Back gesture zone is not followed (the zone comes from the window's `systemGestures` insets through `SafeAreaInsets.java` and `lib/safe-area.js`). Framework7's own gestures (a sheet or a popup dragged down, the side menu, a swipeout) only end on `touchend`: `lib/nav-health.js` gives them the cancelled touch as their end. The Android manifest does not opt in to the predictive back animation (`enableOnBackInvokedCallback`): Capacitor's `backButton` arrives once, when the gesture is committed, on old and new Android versions alike.
- **The pages of a view stay in the order of its history**, in the component list as in the document (`app/src/lib/page-order.js`; 13.3, point 8).
- **Nothing can stay blocked.** A page animation whose end does not come is ended by the guard (the length of the CSS animation plus 700 ms, counted from its first frames); a router closed for more than 5 s with no animation running is reopened; a hold kept more than 8 s is released; a sheet or dialog still closing after 2 s gets its end; an `async` route whose load fails is rejected (`safeAsync`, `lib/lazy-route.js`), never left pending.

### 13.2 Everything that changes the navigation state

| What | Where | Goes through |
|---|---|---|
| A link, a row, `f7router.navigate(...)` in a page (about a hundred calls) | pages and components | the guard's `navigate` |
| The navbar's arrow, `f7router.back(...)`, a form's « leave » | pages, `components/BackLink.svelte`, `components/LeaveGuard.svelte` | the guard's `back` |
| Android Back key and gesture, Escape | `lib/back-button.js` | the dispatcher, then the guard's `back` for the page layer |
| Swipe back (any page with a page under it, except `no-swipeback`) | `lib/swipe-back.js` | holds the router, then `heldBack` |
| The dive page's neighbour dive, side by side (phone) | `pages/DiveDetail.svelte`, `sideBySide` | holds the router, `heldNavigate`, then `dropPreviousPage` or `heldBack` |
| Swipe between sections, and from Compte to Réglages to À propos (phone) | `lib/navigation.svelte.js`, `enableSectionSwipes` | `f7.tab.show`; the guard's `navigate` and `back` for the pages |
| A section chosen (bottom bar, rail, side menu), Réglages, À propos, the profile opened over a section | `lib/navigation.svelte.js` (`showSection`, `goToSection`, `openOver`, `backToFirstScreen`) | `f7.tab.show`, the guard |
| The account sheet, the sync failure sheet, the error report sheet, dialogs, the computers sheet, the « + » choices | Svelte state (`navigation.accountOpen`, `errorReport.open`, …) and Framework7 modals | closed by their own controls or by the dispatcher; never a history entry |
| Route popups: Edit dive and « Modifier ensemble » on a tablet, « Nouvelle statistique », À propos on the desktop | routes of `App.svelte` resolved as `{ popup }` | the guard (`navigate` opens, closing calls `router.back`) |
| The first launch and the Benthic+ screens | `components/Welcome.svelte` (a popup with its own view), steps in `lib/first-launch.svelte.js` | its steps are a stack of its own; Back reaches it through the dispatcher (`lib/first-launch-back.js`) |
| Detail pane of a tablet (`reloadDetail`), a page replaced in place (`reloadCurrent`: next dive, a saved plan, a new site) | pages | the guard's `navigate` |
| The desktop window crossing 1200 dp | `components/AdaptivePage.svelte`, `lib/adaptive-handoff.js` | swaps the page's element in place (the one other file that touches a router's pages); its hand-over uses the guard's `navigate` |
| Deep links | `lib/open-link.js` | the guard's `navigate` |
| Repair of a broken view | `lib/nav-health.js` | `tidyView`, or `reloadAll` on the view's first screen |

### 13.3 What went wrong before, and what closes it

1. **The system took a swipe back away (the root cause of the reports of 18 and 19 November 2026).** On Android with gesture navigation, a swipe from the edge is the system's Back. The page receives the touch and its first moves, Framework7's swipe back starts (it was active from anywhere on the page), then the system takes the touch: `touchcancel`, never `touchend`. Framework7's swipe back has no `touchcancel` handler: the two pages stayed where the finger had put them (the page half-way, the one underneath beside it), `router.swipeBackActive` stayed true, and Framework7 refuses `back()` and `navigate()` while it is: the Back the system then sent did nothing, and neither did any link. The next touch anywhere went on with the old swipe. It depended on whether a move reached the page before the system took the touch: sporadic. `tests/e2e/navigation-gestures.mjs` plays it; on the code of 19 November it fails 9 checks out of 12 and stops; the phone's own log of that day shows the system's Back gesture starting on the app's window with the pointers taken away 54 ms later.
2. **A second finger, or a list drawn again under the finger, during a swipe.** The swipe's end never reached its listener: the router stayed held (dive page) or the pages stayed shifted. Closed by `horizontalSwipe` (13.1).
3. **Back during the release of a swipe.** A hold was kept while a « not through » swipe animated back; a system Back in that window was ignored. A cancelled touch now resets at once; a released swipe still holds the router for its animation (at most 300 ms plus the limit).
4. **A page change whose end never comes (the third root cause on the phone).** Framework7 waits for one page's `animationend`; a page that is not drawn never sends it. The common way in: a dive is tapped, then another section of the bottom bar while the dive page comes in. The Logbook view is hidden in the middle of its page change, the animation never ends there, and the view stayed closed for good (`router-transition-forward`, the dive waiting as `page-next`, every Back and every tap on the list refused): four times in three seeds of the random sequences on the code of 19 November. (Also the list left « stacked » by the dive swipe, 18 November.) The guard's `animate` watchdog ends it.
5. **A route that never resolves.** A page loaded on demand whose import failed left `allowPageChange` false for good. `safeAsync` rejects it; the guard reopens a router closed for 5 s.
6. **Two owners of the history.** « #compte » was pushed and popped in the browser's history beside the routers' own; the tests of the iPhone look expected a fragment that only Android wrote. Gone (13.1).
7. **A snackbar counted as a modal** (fixed earlier on 19 November): Back right after a save was swallowed for 6 s.
8. **A page removed with another one (the second root cause, found by the random sequences).** When Framework7 loads the page under the current one ahead of time (after each Back), Framework7-Svelte adds its component first in the view's list. In a view that keeps its first page in the document (the Logbook view: its list is a master page, on a phone too), the new page is then drawn before the list, and Framework7 moves its element down to just before the current page, inside the part of the document Svelte counts as the current page's own. At the next Back the current page is removed and the page just shown goes with it: the view has no page left, its route says otherwise, and Back does nothing. Every stack four pages deep in the Logbook view ended that way on the second Back: a dive, its planner, the plans, a new plan; Réglages, « Types de bouteilles », a new type. It always happened on those paths, not now and then: Réglages opened from the account sheet, a subpage, a page under it, Back, Back is the « Réglages, then Back » of the reports. `app/src/lib/page-order.js` puts the new component right before the current page's in the list: nothing is moved by hand any more. `tests/e2e/navigation-regressions.mjs` plays both paths: 13 failures out of 28 checks on the code of 19 November, none after.
9. **The list loaded a second time.** A page of a list-and-detail pair (a dive of the Logbook) asked while the view shows a page that is neither the list nor one of its details (the planner opened from a dive, Réglages over the Logbook; a dive tapped in the list of a tablet, a link opened from outside): Framework7 loads the list again, as a new page on top of the history, then the detail. The view ended with two lists and a history that went through the list twice. `navigateKeepingMaster` (the guard) tells Framework7 that the list is already there.
10. **Only the first page removed.** When a row of the list replaces a detail pane that holds more than one page (a tablet: a dive, its planner opened in the pane, then another dive tapped), Framework7 hands every page of the pane to be removed and Framework7-Svelte removes the first one only; the others stayed under the new page, still « current » (« 3 current pages »), and the next tap in the list added another. `app/src/lib/page-order.js` removes each page it is given, and makes sure its element leaves the document (which also covers what `lib/detail-pages.js` did for one page).
11. **A form's leave guard on a destroyed popup.** `components/LeaveGuard.svelte` wrote back two settings of its popup when the form left; Framework7 has emptied a popup it destroyed, the write threw in the middle of the form's removal (a tablet, « Modifier la plongée » left with « Quitter »). It now checks first.

12. **A page replaced in place at start (report 35, 24 November 2026, Samsung SM-P613).** The Profil view's home page replaced itself with « Informations » once it was shown (`reloadCurrent` from `pageAfterIn`), while the view was still hidden and the app was starting. On a loaded or slow tablet the replacement and the view's own start overlapped and the old page stayed in the document beside the new one (« 2 current pages »). On a wide screen the view now starts on `/profile/info` (`App.svelte`), so nothing navigates at start; `tests/e2e/navigation.mjs --cold-profile-only` starts the tablet with a Benthic+ account (`openTab(…, { plus: true })`) and checks that the Profil view has no navigation in its trace.
13. **A view hidden in the middle of its page change (report 33, 23 November 2026).** `goToSection` closed Réglages in the Account view (`router.back()`) and showed the other section in the same call. On a tablet, Framework7's Back from the pane, once a row of Réglages had replaced the detail page, left the Réglages list in place of the Account page, and the view was hidden before it ended: « 0 current pages (list and detail) ». `goToSection` and `openProfilePath` now wait for the screen to close (`closeOverPages` is `async`, the router must be free again) before they show the section; in a master-detail view the first screen is loaded again with `reloadAll` through the guard instead of a Back. The Back dispatcher also drops a press that would show the Logbook (`f7.tab.show`) while the view's router is changing page. `tests/e2e/navigation.mjs --account-back-only` plays the sequence at 1280x800 and 1340x800.
14. **Réglages' back arrow on a tablet (Christian's report of 9 December 2026).** On a tablet Réglages is the list of the Account view, a subpage beside it. Its back arrow was the router's own Back: from there Framework7 removed the subpage and the list together and went to `/account` without drawing it, the right column went empty, the view had no current page and was reloaded (« 0 current pages (list and detail) »). The arrow now calls `leaveSettings` (`lib/navigation.svelte.js`): Réglages closes as when a section is chosen (`closeOverPages`, the first screen loaded again through the guard), then the section it was opened over shows again; on a phone it stays one page back. The Back key that leaves Réglages shows that section too instead of the Logbook (`settingsReturn`). `tests/e2e/navigation.mjs --settings-leave-only` plays it on the Android tablet, the Android phone and the iPhone.

### 13.4 Invariants

`app/src/lib/nav-invariants.js` holds them, as pure functions on a snapshot of the page; the app and the tests run the same code. Once a navigation has settled, for every view: exactly one current page (the list and its detail in a master-detail view); the current page's route is the router's current route and the last entry of its history; no page waits as `page-next`; no transition, swipe or push class is left on the view or its pages; the current page has no transform and sits at the view's edge; the router accepts page changes and is not held. For the app: no fragment in the address, one section shown, no scrim with nothing above it.

`app/src/lib/nav-health.js` checks them 700 ms after the last navigation event (and again while the pages still move, up to 10 s). A page stuck moving for 10 s (as seen by checks that follow each other, with no finger on the screen) counts as broken too; a fragment in the address is refused by the tests only. A broken state is written to the trace, **repaired at once** (`tidyView`: classes, styles and switches put back; when the pages and the history no longer agree, the view is loaded again on its first screen) and **offered as an error report** with the trace.

### 13.5 The navigation trace

`app/src/lib/nav-trace.js` keeps the last 200 events in memory: `nav`, `nav-queued`, `nav-dropped`, `back`, `back-ignored`, `sys-back` (source and what answered), `route` (view, path, depth of the history), `tab`, `lock`, `unlock`, `lock-timeout`, `anim`, `anim-end`, `anim-forced`, `busy-forced`, `swipe`, `swipe-end`, `drop`, `modal` (open, close, closed), `modal-forced`, `panel`, `app` (hidden, shown), `touchcancel`, `popstate` (must never appear), `broken`, `repair`. Routes are kept as paths only (no query).

Where to read it: every error report carries it after the log (lines that start with `nav `, several events a line; section 11.9); « Question / signaler un problème » in À propos adds its last lines to the mail; development builds have « Journal de navigation » in the development menu (copy or share).

### 13.6 Tests

- `tests/e2e/navigation.mjs`: the fixed flows (phone, first launch, tablet, desktop), then `navigation-gestures.mjs` (the touches the system takes away, the swipe back), `navigation-regressions.mjs` (the shortest path to each fault the random sequences found, with its seed), then `navigation-monkey.mjs`: seeded random sequences (taps, arrow, system Back, swipe back, the system's gesture with and without Back, section and dive swipes, the account sheet, the app hidden and shown; half of the steps chained inside a transition; one seed in three with « Remove animations », one in three on a slow processor) on the Android phone, the iPhone look and the tablet, with the invariants checked after each settled step, plus « the middle of the screen belongs to the top layer » and « Back does something visible within a second ». Three seeds of 45 steps by default (one per configuration); `BC_MONKEY_FULL=1` runs the five of the release check; `BC_MONKEY_SEEDS=1,2,3 BC_MONKEY_STEPS=400` for a long run; `BC_MONKEY_SEED=<n> BC_MONKEY_CONFIG=<phone-md|phone-ios|tablet-md>` replays a failure, which prints its seed, its last actions and the trace. The feature screens (equipment, certifications, Settings, profile information) are checked on the layouts that differ (Android phone and tablet; the desktop and iOS looks only where they draw differently), and the rules behind them in `tests/app`. `tests/e2e/navigation-parallel.mjs` runs the same blocks in three processes (`--shards=N`, each with its own server, Chrome and core; the blocks are shared by their usual duration): about 4 minutes instead of 15. `settled` with `setup: true` prepares the next step, checks it and reports a fault, but counts for nothing when it passes; the summary at the end of a run gives the checks and seconds of each block.
- `tests/app/`: `router-guard`, `swipe-back`, `page-order`, `nav-invariants`, `nav-health`, `nav-trace`, `navigation-contract` (the sources against this section).

### 13.7 Rules for new code

- Navigate with `f7router.navigate` and `f7router.back` (or `openOver`, `showSection`); never keep a reference to a router's original methods.
- A new sheet, dialog or menu is closed by the dispatcher: a Framework7 modal needs nothing; a component of ours listens to `bc-cancel` and is added to the dispatcher's list in its place in the order.
- A new gesture that moves pages is built on `horizontalSwipe`, holds the router while it runs and gives a `cancel` that puts everything back at once.
- A new `async` route uses `lazyRoute` or `safeAsync`.
- Nothing is written to the browser's history.

### 13.8 Taps (21 December 2026)

A tap has one definition, in `app/src/lib/tap.js`, for every control of the app; a component never adds its own.

- **A finger that slides a little still taps.** An Android WebView gives no click once the finger has moved past its slop (measured on a tablet, WebView 159: a click at 6 px, none at 9 px, which is 1.4 mm), even where nothing scrolls; a native button clicks as long as the finger is lifted on it. `installTolerantTaps` (started in `start.js`) follows every touch of the window: a touch on a control (`TAPPABLE`: links, buttons, labels, the pressable roles, `bc-press`) lifted within `TAP_SLOP` (12 px, also Framework7's threshold and where the swipe back starts) waits 120 ms for the browser's click (300 ms on iPhone and iPad, not measured there), then clicks the element first touched itself. Never when the touch scrolled something, stopped a scroll still gliding, lasted 400 ms (a long press), had a second finger, was taken by the system, or was refused by the code (`preventDefault` on its `touchstart` or `touchend`). That click is given by the code: what needs the browser's own gesture (a file picker, the share sheet) does not open from it.
- **Framework7's click filter.** Framework7 remembers the element a touch began on and drops the next click on any other element. The memory outlived its touch: after a touch that gave no click (a scroll), the next click of a mouse or of the code was dropped; a control drawn again under the finger lost its click. `guardFrameworkClicks` (App.svelte) asks the filter only for the click of the touch it remembers when it lands on another control (something opened under the finger: that click stays dropped), and for Framework7's own clicks.
- **A closing backdrop takes no touch.** The backdrop of a Framework7 dialog, sheet, popup, action sheet or menu fades for 400 ms after it closes, over the whole screen; `theme.css` gives it `pointer-events: none` as soon as it is no longer `backdrop-in`. The closing dialog itself still takes the touches on it while it fades, so a second tap on its button does not reach what is under it.
- Tests: `tests/app/tap.test.mjs` (the rules), `tests/e2e/first-tap.mjs` (`node tests/e2e/navigation.mjs --first-tap-only`: real touches, with the browser's click held back as the WebView does).

## 14. The push channel (to-do #185, task 2026-11-23-356)

The Benthic server tells an open app that something is new; the app then syncs at once instead of waiting for its own triggers. Transport: **Server-Sent Events** (`GET <server>/v1/events`, `Authorization: Bearer <session token>`; the server half is `benthic-server/docs/push-events.md`: `hello` with the heads of `main` and `benthic`, `changed` on every push, `: ping` every 25 s, `retry: 5000`).

- **Best effort, never in the way.** The channel is started fire-and-forget once the logbook is open (`push-sync.svelte.js`, from `App.svelte`) and nothing waits for it. Its failures are logged once per outage at debug level and never shown; the sync status (offline, pending changes) stays driven by the real syncs. Every existing trigger (start, return to the app, after a change, network back, the retries) is unchanged and is the fallback.
- **Native side only streams lines.** Plugin methods `pushStreamOpen({id, url, token})` / `pushStreamClose({id})`, one plugin event `pushStream` `{id, kind: 'open'|'line'|'closed', line?, status?, message?}`. Android: `PushStream.kt` (`HttpURLConnection` on a daemon thread, 15 s connect timeout, no read timeout, every throwable caught). iOS: `PushStream.swift` (`URLSession` data task, delegate, lines cut on newline). Desktop: the main process (`bridge.cjs`, `bc:push`, Node `fetch` with a 15 s wait for the answer, only https or this machine's http), events reach the window as the core event `pushStream`. The page cannot stream itself (no CORS; the WebView is `https://localhost` and mixed content blocks the dev server).
- **Only while the app is used (decided on 23 November 2026, `app/src/lib/push-front.js`).** On a phone or a tablet the connection closes 30 s after the app leaves the screen and opens again when it comes back. The server sends no data on this channel, only a doorbell: its `hello` gives the heads of `main` and `benthic`, the app compares them with its own and, when they differ, runs its usual sync through git. The transfer always goes through git, started by the device. This replaces « foreground or background »: an app that is not on screen holds no connection, costs the server nothing and wakes no radio. An access request still reaches a closed or hidden app as a push notification. The desktop keeps its connection while it runs.
- **`push-events.js` owns the protocol** (tested in `tests/app/push-events.test.mjs` with a fake stream and clock): the SSE parser; reconnection with `retry` as the base and a doubling delay capped at 60 s (an attempt that gets no answer in 20 s, or an open connection silent for 70 s, is dropped and counts as a failure); the hooks `resume()` (a connection quiet for over 30 s is replaced, which brings a fresh `hello`, the catch-up after a background period) and `online()`; 401 and 403 stop the retries until the next resume. The stream is closed on sign-out and when the app process ends. No foreground service, no wake lock: the system decides how long a background app stays connected (Android keeps the process for a while, iOS suspends it soon after leaving the front; the page reconnects on resume).
- **What an event triggers.** For a head (`hello` after 1.5 s, `changed` after 0.8 s, so that a burst is one sync): if the network rule allows, read the local head (`main`: `listCloudDives({cached: true}).head`; `benthic`: `meta/sync.json` `head`); equal means this device pushed it or already has it, nothing starts. Otherwise `main` calls `syncFromPush()` (the automatic dives sync; `busy` while a load or sync runs, asked again after 3 s, five times at most) and `benthic` triggers the account runner (`trigger('push')`, one run at a time, as every trigger) and looks for access requests at once. The same head is not asked twice within 30 s.
- **Network rule.** « Seulement sur Wi-Fi ou câble »: the connection stays open on a metered link (an idle stream costs a ping every 25 s), but nothing is synced from an event; the sync that the network allowing again triggers catches up.
- **Pairing requests.** While the channel is live (the `hello` of the open connection came), the 15 s polling of access requests rests (`push-state.js`, read by `watchRequests`); when the channel drops, the polling is back with one look at once.
- **Left for later:** push notifications for access requests when the app is closed (FCM, APNs), removing the « Synchroniser » button.

## 15. The rights to the desktop app (decided on 27 November 2026, tasks 2026-11-27-414 and 416)

Two products. **Benthic+** is an annual subscription bought in the app stores (Google Play now, the App Store later); it opens the app on phone, tablet and desktop. **Benthic Desktop** is a one-time purchase on the web (Paddle or Lemon Squeezy, not chosen yet); it opens the app on the desktop only and has **no end date**. There is no other way in: buying the phone or tablet app is buying Benthic+. The desktop app has no licence key: signing in to a Benthic account that holds either right unlocks it. The server side (the two rights, the purchase webhook, the test provider) is in the server repository, `docs/desktop-access.md`.

- **What the server says.** `GET /v1/account` returns `benthicPlus { active, endsOn, endedOn }`, `benthicDesktop { purchased, purchasedOn }` and the desktop access computed from them, `desktopAccess { granted, source }` (granted = Benthic+ active OR Benthic Desktop purchased); the sign-in answers carry `user.desktopAccess`. A Benthic Desktop buyer is not a Benthic+ member: `afterSignIn(user, desktop)` (`lib/benthic-plus.js`) keeps the session of such an account on the desktop only, while a phone still sends it to the offer.
- **Where it applies.** The release edition's main desktop window only (`accessEnforced` in `lib/desktop-access.svelte.js`): phones, tablets, the alpha and the Mac's separate Réglages and profile windows are never read only. `VITE_DESKTOP_ACCESS=off` builds a desktop app without it (development); `VITE_DESKTOP_PURCHASE_URL` is where « Acheter Benthic Desktop » and « Renouveler » go (the payment provider is not chosen yet).
- **The check.** At start, each time the network returns, after a sign-in and on « Réessayer », the app asks the server (`accountOverview`, read by `rightFromOverview`) and keeps the answer, the day the Benthic+ subscription ended and the time of the check through `lib/device-store.js` (`bc.desktopAccess*`). A failed check changes nothing: the grace period runs.
- **Grace period (`lib/desktop-access.js`, pure, the clock given).** 30 days from the last successful check, the count restarting at each success. Day 0 to 24: nothing. From day 25: a yellow band « Connectez-vous à Internet d’ici N jours pour garder l’accès » with « Réessayer ». Past 30 days (to the millisecond): read only. The latest time seen is kept, so that a clock set back gives no day back. The server's « no » stands whatever the time. A Benthic Desktop purchase never ends, so it never leads to read-only mode: only the offline grace period can. Reasons of a read-only logbook: `never` (no account signed in), `none` (an account with neither product), `ended` (the Benthic+ subscription ended: the band says « Votre abonnement Benthic+ a pris fin le … »), `graceOver`.
- **Read only, one mechanism.** `lib/desktop-access.js` decides; `DesktopAccessBanner.svelte` shows the grey band with « Exporter le carnet », « Se connecter » and « Renouveler ». The screens hide what writes (no + button, no editing menu entry or shortcut, fields as plain text with « — » for an empty one, no drop import, no automatic sync). Under the screens, `plugins/benthic-core/read-only.js` lists the plugin methods that write and `core-api.js` refuses them (`READ_ONLY`) when the app has switched the lock on, so that a screen that was forgotten cannot write; `tests/app/desktop-access.test.mjs` checks that every writing method of `desktop.js` is on the list. Viewing and every export stay possible: a diver is never locked out of their own logbook data. This is the equipment inventory's read-only idea (`ReadOnlyNotice.svelte`, `gear.readOnly`), extended to the whole logbook.
- **First launch.** A window with no logbook and no right shows « Benthic sur ordinateur demande Benthic+ ou Benthic Desktop » (the Benthic+ connect step with its own texts, `flow.desktopAccess`) with the three ways to sign in, « Acheter Benthic Desktop » and « Ouvrir un carnet en lecture seule » (the start screen without anything that creates or imports). « Se connecter » of the band opens the same screen over a read-only logbook.
- **Tests.** `tests/app/desktop-access.test.mjs` (Benthic+ only, Benthic Desktop only, both, neither, Benthic+ ended with Benthic Desktop still bought; the grace period at 0, 24, 25, 30 and 31 days; the read-only lists; the sources of the screens); `tests/e2e/desktop-access.mjs` (`navigation.mjs --access-only`) drives the three screens of the mock-ups `bureau-acces-*.dc.html`.

## 16. Downloads over USB (5 December 2026)

**Off since 28 December 2026: Bluetooth only, on every platform.** `USB_DOWNLOADS` (`app/src/lib/usb.js`) is false: the download screen never asks for plugged devices nor shows remembered USB computers. The code below stays, for a return.

Android phones and tablets (USB OTG) and the desktop download from a dive computer on a USB cable, besides Bluetooth. iPhone and iPad have no generic USB access: Bluetooth only. Which models get a USB path is libdivecomputer's own list (`dc_descriptor_get_transports`): its **serial** transport (USB serial cables and computers with a USB serial chip: FTDI, Silicon Labs CP210x, Prolific PL2303, WCH CH34x, CDC-ACM; e.g. Suunto, Mares, Oceanic, Heinrichs Weikamp OSTC, Shearwater) and its **USB HID** transport (Suunto EON Steel, EON Core, D5; Scubapro G2 family, Aladin Square). Its **USB** (libusb) transport, only the Atomic Aquatics Cobalt and Cobalt 2, is left out: libusb needs the WinUSB driver on Windows. **USB storage** (Garmin Descent) needs nothing new: the watch's .fit files are imported as files (the import screen), as before.

**One download path.** The request of `download_dives` (benthic.h) gets `transport`: `bluetooth` (the default), `serial` or `usbhid`. Over USB, `download.cpp` calls the same Subsurface `do_libdivecomputer_import()` with `bluetooth_mode` off, so Subsurface's own `divecomputer_device_open()` picks the transport, as in Subsurface's desktop download dialog. The progress comes from Subsurface's `dev_info()` messages (« Starting import ... » once the device is open, then every progress event and dive), since there is no Bluetooth stream to watch. The computer is remembered with its USB address, which says the transport again on the next download (`lib/usb.js`, `usbTransportOf`).

**Android.** No permission in the manifest, only `<uses-feature android:name="android.hardware.usb.host" android:required="false">`. `UsbSerialDevices` (Kotlin) lists the devices usb-serial-for-android has a driver for, with the dive computer makers' ids Subsurface adds (Suunto, Oceanic and Cressi FTDI ids, Mares and Zeagle Prolific ids, the Mares Icon HD); `usbDevices` gives them as `usb:<vid>:<pid>` with their USB strings, without asking anything. `downloadDives` with `transport: "serial"` first asks the system for the device (its own dialog, « Autoriser Benthic à accéder à … »; `USB_PERMISSION` when refused), then runs the core with a `UsbSerialTransport`: the core reaches it through Subsurface's Android path (`device_data_t.androidUsbDeviceDescriptor` → `serial_usb_android_open()`), ported without Qt in `core/compat/usb_serial_compat.cpp` over `core/compat/serial_transport.h` (JNI: `JniSerialTransport` in `benthic_jni.cpp`). libdivecomputer's serial semantics (read until the size or the timeout, poll, purge per direction) are in the C++; the Kotlin side only reads, writes and sets the line. USB HID is not offered on Android: libdivecomputer has no hidapi there (Subsurface leaves it out too), and every USB HID model but the Aladin Square also downloads over Bluetooth Low Energy. The app does not open itself when a cable is plugged in (no `USB_DEVICE_ATTACHED` filter).

**Desktop.** The helper opens the device itself: `dc_serial_open()` on the port named in the request ("COM3", "/dev/ttyUSB0", "/dev/cu.usbserial-…"), `dc_usbhid_open()` on the first USB HID device of the model. libdivecomputer is built with **hidapi** (0.14, BSD licence; `native/desktop/build-deps.sh`): the system's HID API on Windows (hid.dll, no driver to install) and macOS (IOKit), hidraw on Linux (libudev, linked from the system; the build needs `libudev-dev`). The serial ports are asked of the system in the main process, in JavaScript (`desktop/usb-ports.cjs`): the registry's SERIALCOMM list on Windows without the onboard and Bluetooth ports, ttyUSB*/ttyACM* in sysfs with their USB ids on Linux, the USB serial call-out devices in /dev on macOS. The USB HID computers come from the helper (`usbHidDevices`: libdivecomputer's own enumeration with each model's filter, so the model is known, or only its vendor when a family shares the ids). `desktop.js` merges both in `usbDevices`. Linux needs read and write access to the device files: membership of `dialout` (serial) and a udev rule for hidraw, or the store package's USB permission (Snap `raw-usb`/`serial-port`, Flatpak `--device=all`).

**Screen.** The download screen asks `usbDevices` on opening and every 2 s on the choice step. A plugged device that is not a remembered computer is a row of « Branché par USB » (the section of `bureau-telechargement`; on the phones and tablets the same section above « À proximité », not in their mock-ups): its model when known (USB HID; the few cables Subsurface recognises: OSTC 3 and 2N, Icon HD), with « Télécharger »; else its USB name or port with « Choisir le modèle », the chooser listing the USB models of its transport (from the vendor when the cable tells it). A remembered USB computer keeps its card, « Branché, prêt » while plugged in. A plugged computer makes the choice step reachable even without Bluetooth (no adapter, Bluetooth off or not allowed). The models without a photo show a USB circle instead of the Bluetooth one.

**Tests.** `tests/download_test.cpp`: the serial stream against a scripted cable (reads across chunks, short reads, timeout 0, no timeout, poll, purge per direction, unplugged), the USB models, and the requests over USB (unknown transport, a model without it, a port that does not exist: NOT_FOUND without any Bluetooth transport, the computer remembered with its port). `tests/app/usb.test.mjs` (addresses, Subsurface's guesses, rows, chooser) and `tests/desktop/usb-ports.test.mjs` (the three systems' listings). Not tested: a real download over USB on any platform (no dive computer at hand), Android's permission dialog and usb-serial-for-android with a real chip (the emulator has no USB), hidapi on macOS and Linux.
