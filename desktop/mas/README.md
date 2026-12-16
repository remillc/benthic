# Mac App Store build (task 2026-12-12-584)

The `mas` target of `desktop/package.json` builds the sandboxed package. Everything specific to it is gated on `process.mas`
(Electron's MAS variant) or lives in this folder, so the DMG, Windows and Linux builds are unchanged.

## Entitlements

`entitlements.mas.plist` (the main app):

| Entitlement | Why |
| --- | --- |
| `com.apple.security.app-sandbox` | Required by the Mac App Store. |
| `com.apple.security.files.user-selected.read-write` | Import, export and back up: only files the diver picks in a system dialog, for that one operation. |
| `com.apple.security.network.client` | The Benthic server, the Subsurface cloud, maps, the personal clouds. |
| `com.apple.security.network.server` | The loopback redirect of « Continuer avec Google » (`provider-sign-in.cjs` listens on 127.0.0.1). |
| `com.apple.security.device.usb` | Dive computers over USB (libdivecomputer in the core's helper). |
| `com.apple.security.device.bluetooth` | Dive computers over Bluetooth LE (Chromium's Web Bluetooth). Info.plist carries `NSBluetoothAlwaysUsageDescription`. |
| `com.apple.security.device.serial` | FTDI and other serial cables (`/dev/cu.*`). |

`com.apple.application-identifier`, `com.apple.developer.team-identifier` and `com.apple.security.application-groups` (`<team>.app.benthicdivelog`: Chromium's processes find each other through it in the sandbox) are added by `scripts/mas-entitlements.cjs` from the
team id, because they must match the provisioning profile; an ad-hoc package has neither.

`entitlements.mas.inherit.plist` (`benthic-host` and Electron's helper apps): `app-sandbox` and `com.apple.security.inherit`. A child
that inherits runs in the main app's sandbox with its rights, so USB, serial and Bluetooth work in the helper too.

Not asked for, on purpose: security-scoped bookmarks (`files.bookmarks.app-scope`: the logbook lives in the app's container, see
below), Downloads, Documents, Pictures folders, contacts, camera, microphone, location, `network.server` beyond the loopback, JIT
and unsigned memory (the MAS build is not hardened-runtime).

## Files in the sandbox

- The logbook is the app's own (one logbook, decided on 12 December 2026): a git repository in the app's container
  (`<userData>/carnet`), which the sandbox always lets the app read and write. No file of the diver is kept open between two
  starts, so no bookmark is kept. (Until then the desktop opened `.ssrf` files as logbooks, and this build kept a bookmark of each
  to reopen it; that was removed with them.)
- Import: the file the diver picks (the page's file input, or a `.benthic` given by the system) is read once and copied into the
  temp area. Export and backup: the system's save dialog gives the one file to write.
- « Enregistrer dans Téléchargements » (`saveVisible`) becomes a save dialog that starts in Downloads (`bridge.cjs`, option `mas`).
- The sample logbook, the XSLT stylesheets and the helper are inside the app bundle, which the sandbox lets the app read.

## Build

`gh workflow run desktop.yml --ref <branch> -f system=mas`. With the secrets `APPLE_TEAM_ID`, `MAS_APP_CERT_P12`,
`MAS_APP_CERT_PASSWORD`, `MAS_INSTALLER_CERT_P12`, `MAS_INSTALLER_CERT_PASSWORD` and `MAS_PROVISIONING_PROFILE` (the certificates and
the profile in base64) the job builds the signed `.pkg`; without one of them it builds the same sandboxed app signed ad hoc, and an
unsigned `.pkg` (`scripts/mas-adhoc.sh`), which cannot be submitted. Nothing is sent to Apple.

The ad-hoc package (no certificate) is sandboxed and its signature verifies, but it does not start: without a team id and its application group the sandbox
refuses Chromium's Mach port rendezvous (`bootstrap_check_in ... Permission denied`, seen on a GitHub runner on 12 December 2026). It shows that
the package builds and what it weighs; running it needs the signed package, from a Mac whose developer certificates and provisioning profile are installed.
