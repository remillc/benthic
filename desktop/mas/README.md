# Mac App Store build (task 2026-12-12-584)

The `mas` target of `desktop/package.json` builds the sandboxed package. Everything specific to it is gated on `process.mas`
(Electron's MAS variant) or lives in this folder, so the DMG, Windows and Linux builds are unchanged.

## Entitlements

`entitlements.mas.plist` (the main app):

| Entitlement | Why |
| --- | --- |
| `com.apple.security.app-sandbox` | Required by the Mac App Store. |
| `com.apple.security.files.user-selected.read-write` | Open, save, import, export and back up: only files the diver picks in a system dialog. |
| `com.apple.security.files.bookmarks.app-scope` | Benthic Bureau's logbook is a document again since task 596 (a `.benthic` file anywhere): « Ouvrir un carnet récent » and the logbook reopened at start keep a security-scoped bookmark of the file (`mas-access.cjs`). Without this right the bookmark cannot be made. |
| `com.apple.security.network.client` | The Benthic server, the Subsurface cloud, maps, the personal clouds. |
| `com.apple.security.network.server` | The loopback redirect of « Continuer avec Google » (`provider-sign-in.cjs` listens on 127.0.0.1). |
| `com.apple.security.device.usb` | Dive computers over USB (libdivecomputer in the core's helper). |
| `com.apple.security.device.bluetooth` | Dive computers over Bluetooth LE (Chromium's Web Bluetooth). Info.plist carries `NSBluetoothAlwaysUsageDescription`. |
| `com.apple.security.device.serial` | FTDI and other serial cables (`/dev/cu.*`). |

`com.apple.application-identifier`, `com.apple.developer.team-identifier` and `com.apple.security.application-groups` (`<team>.app.benthicdivelog`: Chromium's processes find each other through it in the sandbox) are added by `scripts/mas-entitlements.cjs` from the
team id, because they must match the provisioning profile; an ad-hoc package has neither.

`entitlements.mas.inherit.plist` (`benthic-host`, `benthic-storekit` and Electron's helper apps): `app-sandbox` and `com.apple.security.inherit`. A child
that inherits runs in the main app's sandbox with its rights, so USB, serial and Bluetooth work in the helper too.

No entitlement is needed for the in-app purchase (StoreKit); the « In-App Purchase » capability is in the App ID and its
provisioning profile.

Not asked for, on purpose: Downloads, Documents, Pictures folders, contacts, camera, microphone, location, `network.server` beyond the loopback, JIT
and unsigned memory (the MAS build is not hardened-runtime).

## Benthic Bureau bought in the App Store (tasks 586 and 587)

- Price, purchase, restore: Electron's `inAppPurchase` in the main process (`desktop/mas-store.cjs`), the account's
  appAccountToken (from `GET /v1/purchases/apple/token`) as the payment's `applicationUsername` (a UUID there becomes the
  transaction's `appAccountToken`). The app: `app/src/lib/desktop-store.js` (rules) and `desktop-store.svelte.js` (screens).
- The server (benthic-server task 585) grants Benthic Bureau only from StoreKit 2's signed transaction (JWS), which Electron's
  API does not give. `storekit/BenthicStoreKit.swift` builds `benthic-storekit`, put in `Contents/MacOS` (so that its main
  bundle is the app) and signed as a child of the sandbox; `mas-store.cjs` runs it (`all`, `entitlements`) and sends what it
  prints. If it gives nothing (it was never run with a real Apple account: whether StoreKit answers a child process of the app
  is the main unknown), a purchase still goes through: the app asks the server until the App Store's notification
  (`ONE_TIME_CHARGE`, same appAccountToken) has given the right, then says « Achat fait… » if it has not after a minute.
  Restoring and the silent check at start need the helper.
- Fallback if the helper does not work in the sandbox: move the same Swift code into a native Node module loaded by the main
  process (the app's own process), or let the server ask Apple for the signed transaction by id (App Store Server API, a key
  on the server). Both are bigger changes; the second changes the server.

## Links to the site's purchase (task 584, point 5)

In the Mac App Store build, each one now buys in the App Store or is hidden (task 586, point 5); the other builds are unchanged:

| Where | Every other build | Mac App Store build |
| --- | --- | --- |
| « Pour commencer », row « Acheter Benthic Bureau » (`DesktopActivation.svelte`) | the site's purchase page (Paddle) | StoreKit purchase, price from StoreKit |
| « Aucun forfait actif », same row | the site's purchase page | StoreKit purchase |
| Sample logbook band, « Acheter Benthic Bureau » (`DesktopAccessBanner.svelte`) | the site's purchase page | back to « Pour commencer » (its row buys) |
| Sample logbook band, link « Comparer les forfaits » | the site's comparison page (prices, purchase buttons) | hidden |
| Read-only band, « Acheter Benthic Bureau » | the site's purchase page | StoreKit purchase |

Left as they are (not a purchase): « Renouveler Benthic+ » and « Gérer l'abonnement » open the App Store's or Google Play's
subscription page; « Découvrir Benthic+ » opens the App Store page of the iPhone app; À propos links to the site's home page,
which shows prices. Whether App Review accepts the last one is not known.

## Licence (task 584, point 6), without a conclusion

- Benthic includes Subsurface's core (`third_party/subsurface`), licensed **GPL-2.0-only**, so the whole app is GPL-2.0 (also
  libdivecomputer, LGPL-2.1+). The GPL lets anyone copy, change and redistribute the program, and section 6 forbids adding
  « further restrictions on the recipients' exercise of the rights granted herein ».
- The Mac App Store's terms (Apple Media Services Terms, « Usage Rules ») limit how a buyer may use an app downloaded from the
  store (devices, accounts) and the store adds its own DRM (FairPlay) to the package. The question many lawyers raised (the FSF
  about VLC on iOS in 2010-2011, which Apple then removed) is whether these rules are « further restrictions » on the GPL code.
- Differences with that case: the Mac App Store's macOS apps run without a device limit tied to FairPlay as strict as iOS's,
  the source is published (this repository), and nothing stops a buyer from building or running the GPL version elsewhere.
  Other GPL apps are sold in the Mac App Store; that is a practice, not a rule.
- **Whose consent:** the GPL is granted by each copyright holder. Benthic's own code is Christian's, so he can add an exception
  for it. Subsurface's core is held by its many contributors (Linus Torvalds, Dirk Hohndel and others, no copyright
  assignment) and libdivecomputer by its authors (Jef Driesen and others): only they could allow a distribution the GPL might
  not allow, for example by an App Store exception, and only for their own code. AGENTS.md says no contact with the Subsurface
  maintainers for now.
- Ways sometimes used: publish the source and the build steps (done here); offer the same app free elsewhere (the DMG is sold,
  the source is free); ask the copyright holders; or take legal advice before submitting (docs/architecture.md, risk « GPLv2
  licence and App Store »). The iPhone app raises the same question. Christian decides.

## Files in the sandbox

- Benthic+: the logbook is the app's own, a git repository in the app's container (`<userData>/carnet`), which the sandbox always
  lets the app read and write.
- Benthic Bureau (task 596): the logbook is a document the diver opens and saves through the system dialogs (a `.benthic` file,
  a git repository, a WebDAV server). A file keeps a security-scoped bookmark (`mas-access.cjs`), so that the recent list and the
  start reopen it (a bookmark the system refuses: the file is tried as it is, and fails like a file not found).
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
