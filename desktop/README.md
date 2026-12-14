# Benthic desktop

The desktop app is Electron (Windows, macOS, Linux). The Svelte app is the same as on phones; the
core (Subsurface's C++ code through the facade) runs in a helper process.

## Bridge

```
renderer (app/)                      main process                        helper process
core-api.js                          desktop/bridge.cjs                  desktop/host/host.cpp
  -> plugins/benthic-core/           ipc 'od:*' handlers   <-- stdio -->  benthic-host
     desktop.js  -> window.benthicDesktop   + HostProcess (restarts it)          (the facade)
                    (desktop/preload.cjs)
```

- **`plugins/benthic-core/desktop.js`** is the desktop twin of `BenthicCorePlugin.kt`: the same
  methods, option names, resolved shapes and rejection codes. `core-api.js` registers it as the
  plugin's `web` implementation; without `window.benthicDesktop` (a plain browser) its methods reject with
  `UNAVAILABLE`.
- **`desktop/preload.cjs`** exposes `window.benthicDesktop`; **`desktop/bridge.cjs`** (`setupBridge`) answers
  it. The full list of the preload API, the checks on paths and the ipc channels is at the top of
  `bridge.cjs`.
- **`desktop/host/host.cpp`** is the desktop twin of `benthic_jni.cpp`: one handler per `NativeCore`
  function, the same names, arguments, results and errors.

Wiring in `desktop/main.cjs`:

```js
const { setupBridge } = require('./bridge.cjs');
setupBridge({ ipcMain, app, safeStorage, hostPath, resourcesDir });
// webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true }
```

« Renommer le carnet » changes the logbook's display name. It is kept in `logbooks.json` and in the app's own
`bc.logbookName`; the logbook, its account and the core process are unchanged.

`resourcesDir` holds `xslt/` (Subsurface's stylesheets, as `native/build-android.sh` copies them to the
Android assets) and `SampleDivesV2.ssrf`. By default: `<process.resourcesPath>/resources` when
packaged, else `desktop/resources`.

### Host protocol

One JSON object per line over stdio, UTF-8, nothing else on stdout (logs go to stderr).
The bridge omits only the core's missing CCR diluent-cylinder diagnostic from the desktop stderr
log. Other diagnostics and the core's return values are unchanged.

```
-> {"id":7,"method":"editDive","args":{"id":12,"changes":"{...}"}}
<- {"id":7,"result":<value>}        a string stays a string, even when it holds JSON
<- {"id":7,"error":"message"}       where the JNI function would throw
<- {"event":"syncProgress","data":{"message":"..."}}
```

`args` is a flat object (strings, integers, booleans, arrays of strings or integers; `null` reads as
absent). A function that returns nothing gives `"result":null`. Requests run in order on one core
thread; `cloudProbe` and `gitCheck` run on a second thread (they run beside a load), and
`downloadCancel`, `setCaFile`, `setXsltDir`, `dcFromBluetoothName`, `dcBluetoothModels` and `ping` run at
once. When stdin closes, the requests already received finish and the process exits.

The bridge calls `init`, `setCaFile` (a PEM file written from Node's root certificates) and
`setXsltDir` before any other call, and again after a restart of the host; the renderer cannot call
them. After a restart the plugin emits `coreRestarted`: what was loaded in the core is gone.

`downloadDives` gets the Bluetooth packets from the window (Web Bluetooth, `plugins/benthic-core/web-bluetooth.js`):

```
<- {"event":"btRequest","data":{"seq":4,"op":"write","timeoutMs":12000,"service":"…","characteristic":"…","data":"7e00…","withResponse":false}}
-> {"method":"btReply","args":{"seq":4,"ok":true}}                         no id: no reply
-> {"method":"btNotify","args":{"characteristic":"…","data":"7e00…"}}      a notification; {"disconnected":true} when the link drops
```

The operations are `connect` (address, random), `discover` (the answer's `services`: one line per item, "S <uuid>", "C <uuid> <properties>", "D <uuid>"), `writeDescriptor`, `write`, `read` (the answer's `data`) and `close`; bytes are lower-case hex. A request without `id` gets no reply. The window's device choice is `desktop/bluetooth.cjs` (docs/architecture.md, section 10).

### Tests

```sh
poc/build.sh                                   # Linux or WSL: the core objects
desktop/host/build-linux-test.sh               # build/desktop/benthic-host
BENTHIC_HOST=build/desktop/benthic-host node --test tests/desktop/host.test.mjs
node --test tests/desktop/bridge.test.mjs      # the bridge, with a fake host: no native build needed
node --import ./tests/app/register.mjs --test tests/app/desktop-plugin.test.mjs
node --import ./tests/app/register.mjs --test tests/app/web-bluetooth.test.mjs
node --test tests/desktop/bluetooth.test.mjs   # the device choice, with a fake webContents
# the download from a simulated McLean Extreme through the plugin, the bridge and the real host:
BENTHIC_HOST=build/desktop/win-x64/bin/benthic-host.exe node --import ./tests/app/register.mjs --test tests/desktop/ble-download.test.mjs
```

### Uninstall

The Windows uninstaller (`nsis/uninstall.nsh`) runs the installed program once with `--benthic-uninstall-sign-out` before
removing it (never for an update). `uninstall-sign-out.cjs` ends the Benthic server session of this device
(`POST /v1/auth/sign-out`, 4 s at most), deletes the stored credentials and exits (8 s at most); the logbook is untouched.
Details and the other packages: docs/architecture.md, section 10. Test: `node --test tests/desktop/uninstall-sign-out.test.mjs`.

### Sign-in clients

Personal clouds (Google Drive, OneDrive, Dropbox, WebDAV) are no longer reached by the desktop app: its cloud logbooks were removed on 12 December 2026 (one logbook, see docs/architecture.md, section 10). `desktop/oauth-clients.local.json` (git-ignored, never logged) holds the client of « Continuer avec Google » (`desktop/provider-sign-in.cjs`, system browser and loopback with PKCE): `{ "googleSignIn": { "clientId": "...", "clientSecret": "..." } }`; without it the button answers « not available ». « Continuer avec Apple » on the desktop needs `VITE_APPLE_SERVICES_ID` (app/README.md, "Sign in with Google and Apple"). Test: `node --test tests/desktop/provider-sign-in.test.mjs`.

A packaged app reads the file next to its resources: `scripts/prepare.cjs` stages it (`scripts/stage-oauth-clients.cjs`, from `BC_OAUTH_CLIENTS_JSON` when set, else `desktop/oauth-clients.local.json`) and electron-builder copies it there (`extraResources`). A build without it prints a WARNING, and in it « Continuer avec Google » answers « not available ». The macOS packages of the desktop workflow take it from the repository secret `DESKTOP_OAUTH_CLIENTS` (the file's content). Test: `node --test tests/desktop/stage-oauth-clients.test.mjs`.

The logbook: `logbooks.cjs` and `windows.cjs`, tested by `tests/desktop/logbooks.test.mjs`, `tests/desktop/windows.test.mjs` and `tests/desktop/startup.test.mjs` (the app always opens its logbook; « Carnet fermé » after « Fermer le carnet », task 2026-12-12-589).

### Hover audit

`node desktop/scripts/hover-audit.mjs <DevTools port>` checks the current page of a running desktop app: every visible element that shows the hand pointer must change its look under `:hover` (docs/system-design.md, section 8, « Pointer »). It forces `:hover` through the DevTools protocol and compares the computed styles of the element, its descendants and their pseudo-elements; the elements with no change are listed (exit code 1). Open the screen or the state to check first, then run it; `--verbose` also lists the elements that pass.

`node desktop/scripts/overflow-audit.mjs <DevTools port> [--size 768x560] [--reload] [--pre "<js>"] [--shot file.png] [--json]` checks the current page of a running desktop app against the fluid layout rule (docs/system-design.md, section 7, « Fluid desktop layout »): horizontal overflow of the document and of any element (a scrollbar, or content cut off at the right or the bottom), page-level vertical overflow, an element that sticks out of its box or the window, visible scrollbars, and panes that scroll although they are not marked as lists (`data-bc-scroll`). `--size` emulates a window of that size for the audit (the smallest the app allows is 768x560; the desktop layout starts at 1200 wide); `--reload` loads the page again at that size first (what a diver who opens the app at that size sees); `--pre` runs a script in the page (a click that opens the screen or the dialog) before the audit; with a popup, a sheet or a dialog open, only that layer is looked at (`--root` names another). It also reports anything fixed to the window (the rail and its account button) that is cut off at the bottom. Exit code 1 when a problem is found; port 9333 is refused. Run it on your own Electron (own `BC_USER_DATA`, own port), never on the developer's window.
