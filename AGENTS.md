# AGENTS.md — Benthic

Instructions for coding agents (Claude Code and others) working in this repository.

**Name (decided on 19 November 2026):** the app is called **Benthic** (paid offer **Benthic+**, the desktop app sold alone **Benthic Desktop** in every language, never translated (decided on 22 December 2026), name under the icon and in notifications **Benthic Log**, but **Benthic** on macOS (decided on 14 December 2026), stores **Benthic Dive Log**, no dash (decided on 24 November 2026), domain `benthicdivelog.app`). The old internal names stay where renaming would break installed data or sign-in: see `docs/rename-leftovers.md`.

**Language rule:** all code, comments, identifiers, commit messages and documentation in this repository are written in **English**. The app's user-visible texts are the exception: they live in the translation files (`app/src/i18n/fr.json`, `en.json`). Conversations with the project owner are in French.

## The project

Benthic is a full dive log app for mobile. It improves on Subsurface-mobile, but it is not a mere companion to the desktop app. It runs on iPhone, Android phones and tablets (iPad and Android) from the first version; a desktop version (Windows, macOS, Linux) follows.

- **Data:** the Subsurface cloud (git repositories on `ssrf-cloud-*.subsurface-divelog.org`) is **the only synchronised data source**. We connect to it; we do not replace it. No other providers.
- **GeoNames and divelogs.de** work as in Subsurface: one-off import or upload, no synchronisation.
- **Local mode** without an account is supported.
- **Photos and videos** of dives are synced like the rest of the logbook (decided on 23 November 2026): Benthic+ only, within the account's storage (10 GB), stored by hash in object storage (docs/architecture.md, section 11.6). Free and local-mode logbooks keep them on the device.
- **Coexistence:** desktop Subsurface reads and writes the same cloud log; never do anything that breaks a log read by Subsurface. Subsurface-mobile is left out of our reasoning (decided on 8 November 2026): it is neither a reference nor a case to handle.
- **Subsurface maintainers:** no contact for now.

## Tech stack (decided)

- **App:** Capacitor (hybrid).
- **Web layer:** Svelte 5 + Framework7 v9, in **JavaScript with JSDoc**. No TypeScript.
- **Business logic:** Subsurface's C++ core, reused as is, plus libdivecomputer. It is exposed to the web layer by a native Capacitor plugin (Swift / Kotlin + JNI).
- **JavaScript first (decided on 14 November 2026):** Benthic's own code is written in JavaScript wherever possible (`app/src/lib`, tested in `tests/app`). The C++ façade (`core/libbenthic`) only gets what must call Subsurface's functions or read its internal structures (tissues, planner, reading and writing the log, libdivecomputer); logic that can work on the JSON the façade returns goes in JavaScript. Before adding C++, check whether the façade already returns the data.
- **Maps:** online only, OpenFreeMap vector tiles built from OpenStreetMap data (no offline maps: dropped on 23 November 2026).
- **Desktop (decided on 15 November 2026):** a desktop version for Windows, macOS and Linux, built with **Electron**, sold on the website through Paddle on every system, and through the Microsoft Store and Linux stores; never in the Mac App Store (decided on 22 December 2026). The same Svelte 5 + Framework7 web layer; the core runs in a helper process (`desktop/host`, JSON lines over stdio) reached from Electron's main process, and `plugins/benthic-core/desktop.js` implements the plugin's JSDoc contract on it, so the app's code does not depend on the platform (docs/architecture.md, section 10). Dive computers: Bluetooth only, on every platform (decided on 28 December 2026, replacing the USB downloads decided on 6 December; docs/architecture.md, section 16, describes that USB code); on the desktop through Chromium's Web Bluetooth in JavaScript. One logbook in one window. **Benthic Desktop** buyers (decided on 14 December 2026, task 596): the logbook is a document they save, open and close from « Fichier », in a `.benthic` file, a git repository or on a WebDAV server. **Benthic+** (decided on 12 December 2026): the account's logbook only, changed by importing one that replaces it (docs/architecture.md, section 10). Its look is decided in the design sessions on claude.ai.

## Golden rule: Subsurface is never modified

- `third_party/subsurface` is a **pinned submodule**. None of its files are modified. To follow Subsurface, change the pinned commit, then rerun the tests.
- Everything Benthic adds to build that code goes in `core/compat/`:
  - fake Qt headers (`qtshim/`);
  - replacement headers (`shadow/`, found through `-iquote`);
  - rewritten helper functions (`*_compat.cpp`).
- A patch in `patches/` is only for unavoidable cases and must be justified.
- Anything that touches written data (git format, XML, coordinates) is ported **exactly** from Subsurface. Unknown data is preserved as is.

## User interface

- **Reference for coding the UI:** `docs/system-design.md` (principles, CSS naming, colours, type, layout, shared components, states) and `docs/ui-specification.md` (each screen, core data). They take precedence over the mock-ups. These UI documents exist only here, in English (their old French versions on claude.ai were abandoned on 10 November 2026).
- **iPhone and iPad:** iOS conventions (Human Interface Guidelines).
- **Android:** **Material 3 Expressive** is the reference (decided on 11 November 2026): its components, shapes, motion (springs) and type are used by default; a standard Material 3 component is used only where Expressive has no version of it. No dynamic colour: the Benthic theme stays (see docs/system-design.md, sections 3 and 5).
- **Tablets:** an iOS variant and an Android variant.
- **No UI patterns or features typical of AI agents:** no chat assistant, no "magic" summary, no sparkle button, etc.
- **Do not copy Subsurface-mobile's screens:** they are its main weakness.
- **Languages (decided on 4 December 2026):** the app and the public site support the same languages. Now (decided on 26 December 2026, replacing the launch-then-second-wave plan of 18 December): eight languages, English, French (with its Canadian variant fr-CA, kept as a variant), German, Spanish, Japanese, Italian, Korean and Simplified Chinese (mainland China has no Google Play: sold through the App Store only). Later, as demand shows: Brazilian Portuguese, Dutch, then Hebrew (right-to-left, to-do #44). Russian is not planned (store purchases are blocked in Russia). Translations are made by AI, with no human review: keep texts short and plain so they translate well. No hard-coded visible text: one key per text, translations in `app/src/i18n/<lang>.json` (`fr.json`, `en.json`, …); the language follows the device, English is the fallback. The diver's own data is never translated. Every visible text follows `docs/ui-writing.md` (no introduction sentences, say what a setting does, no vague words, no Subsurface mentions).
- **CSS names:** every component carries a class that names it, prefixed `bc-`, in kebab case (`bc-coordinate-field`); a part adds a `--` suffix (`bc-coordinate-field--drag-handle`). See docs/system-design.md, section 2.
- **Colours:** declared as `--bc-*` variables, never hard-coded in a component. The chosen theme is finalist 3: black and white, colour allowed sparingly within WCAG 2.2 AA contrast and never as the only carrier of meaning (neutral light UI, ink #1F2124, strong contrast, sans-serif titles; blue theme since 12 November 2026: header bands and selection in ocean-night blue, main buttons stay black; the dive profile's water column goes from #D4E2F2 to #5584B5 by depth, in dark mode #BFD6F0 to #4C8BD4). Values for light and dark are in docs/system-design.md, section 3. The debug theme picker can be removed. Meaning colours stay common: alarm, oxygen, pending.
- **Filters:** on almost every field of a dive, gear included (full list in the specification).
  - Dive mode (open circuit or rebreather) is shown first.
  - Never offered: weight and weight type, start and end pressures, water density, nitrogen percentage.
  - Other gear goes through tags.
  - Statistics apply to the filtered results.
- **Statistics tab:** opens on precompiled statistics with a "Free filter" button. Examples: number of dives per buddy, dive hours per suit.
- **First launch:** three choices (existing account, create an account, no account), each with its consequence written out; "no account" means the log stays on the device, with an upload possible later.
- **Beta (the default build, decided on 18 November 2026):** it never offers to open a logbook in OneDrive, Google Drive or a personal git repository (no first-launch choice, no Account choice, no git form route; the alpha build keeps them, gated by `isRelease`); the Benthic server keeps using the git code internally. The one-off copy of the alpha's logbook offered in « Importer un carnet » was removed on 9 December 2026 (an alpha user imports a file instead); the core's `alphaCacheList`/`alphaCacheOpen` stay, unused.
- **Units:** each measure is set separately (depth, temperature, pressure, volume, weight), like Subsurface's "personalised" mode.
- **Planner:** can start from a dive in the log (gases, measured SAC). Results are volumes per gas. Saved plans are planned dives of the logbook, listed by the planner only.
- **States to build:** empty log, failed download, offline with pending changes, sync conflict (version choice: to be confirmed, a Benthic addition).
- **Log screen:** no permanent Download button; a "+" button opens download, import or manual entry.
- **Navigation:** on Android phones, a Material 3 Expressive bottom navigation bar (Logbook, Sites, Statistics, Tools) on those four pages only, an account avatar at the top right opening a sheet with the account, sync, Settings and About, and a back arrow on every other page (decided on 14 November 2026). iPhone keeps the top bar with a ☰ side menu (decided on 6 November 2026). Tablets keep the iPad sidebar and the Android navigation rail. See docs/system-design.md, section 7.
- **divelogs.de:** one-off import of the log when creating an account; divelogs.de credentials are never stored.
- **Scope of v1:** every function rated "essential" and "adapted", plus every mobile novelty (rating in the reverse-engineering document).

## Repository layout

```
AGENTS.md                 this file
app/                      Capacitor app (Svelte 5, Framework7) + report (README.md)
plugins/benthic-core/   local Capacitor plugin: JSDoc contract, Kotlin, JNI, Swift (ios/); desktop.js (desktop)
desktop/                  Electron app (Windows, macOS, Linux): main process, bridge, the core's helper (host/)
core/compat/              Benthic additions to build Subsurface's core without Qt
core/libbenthic/        C++ facade over the core
native/                   Android build of the core and its dependencies; ios/: the iOS build
poc/                      proof of concept: build.sh + report (README.md)
tests/                    roundtrip.cpp, run-roundtrip.sh, facade.cpp, plan_test.cpp, plan_oracle.cpp,
                          release-check.sh (the release lock), app/ (node:test), android/, e2e/
third_party/subsurface/   pinned Subsurface submodule (+ its libdivecomputer submodule)
docs/                     design documents
site/                     public web pages built from the app's files (privacy policy) + README
```

## Commands

On Linux or WSL; dependencies are listed at the top of `poc/build.sh`.

```sh
git submodule update --init third_party/subsurface
git -C third_party/subsurface submodule update --init libdivecomputer
poc/build.sh                      # builds the core + build/poc/{roundtrip,facade}
tests/run-roundtrip.sh build/poc/roundtrip build/rt \
  third_party/subsurface/dives/*.xml third_party/subsurface/dives/*.ssrf
```

The expected result is **100 passed, 0 failed** (98 until the Subsurface pin of December 2026 added two sample logs) (see `poc/README.md`). Any regression must be fixed before delivering.

### Android app

The native code is built under WSL with the Linux NDK; `cmake`, `ninja-build` and `unzip` are also needed. Output goes to `build/android/`, never into git.

```sh
native/install-ndk.sh             # once: installs the NDK under ~
native/build-android.sh           # dependencies + libbenthic.so (arm64-v8a and x86_64)
```

The APK is then built on Windows, in PowerShell, with **JDK 21** (not Android Studio's) and SDK API 36:

```powershell
cd app
npm ci
npm run android:sync
cd android
$env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat assembleDebug
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r app\build\outputs\apk\debug\app-debug.apk
```

Gradle does not rebuild the native code: rerun `native/build-android.sh` when the C++ changes. Report: `app/README.md`.

### iOS app

There is no Mac for now: the iOS build runs in the `iOS` workflow on a GitHub macOS runner (`.github/workflows/ios.yml`), on `main` when the native side changes, else by hand. The Swift side of the plugin is in `plugins/benthic-core/ios/`, the Xcode project in `app/ios/`, the scripts in `native/ios/` and `tests/ios/`; see `native/ios/README.md`. A plugin method added or changed on Android is added or changed in Swift too.

## Conventions

- The app is versioned with Semantic Versioning 2.0.0: `MAJOR.MINOR.PATCH`, with an optional pre-release such as `0.2.0-beta.1`. The current version is **0.17.0**. Its one source is `app/package.json`: Android `versionName`, iOS `CFBundleShortVersionString` and the web build read it. Build numbers (`versionCode`, `CFBundleVersion`) are internal and only increase.
- A release is built without the development switches of `app/.env.local` (`VITE_SHOW_ROUTE`, the route badge; `VITE_SHOW_PERF`): no debug overlay in a build given to users.
- Each release updates `app/src/release-notes.js` (see « Release notes » below) and `CHANGELOG.md` at the root (Keep a Changelog: Added, Changed, Fixed, in detail), creates the tag `vX.Y.Z` on `main` and a GitHub release with those notes and the APK attached.
- Each Android release goes on Google Play's **internal** and **alpha** (closed testing) tracks, both (decided on 25 December 2026): `node tools/dev/play-publish.mjs --aab <app-release.aab>` (the notes come from `app/src/release-notes.js`; `--version-code N` promotes a bundle already uploaded).
- **Release lock (planner calculations): no tag without a green report for that commit.** On the commit to release, with the working tree clean, run `tests/release-check.sh` (about 7 minutes with the builds warm, much longer from a clean tree; needs the emulator `emulator-5554` with the app signed out (the e2e scenarios run on the local logbook, no account; clear the app's data with `adb -s emulator-5554 shell pm clear app.benthicdivelog` if a session is left), the NDK, JDK 21, and the app's `npm ci`). It checks: the 17 cases of Subsurface's `testplan.cpp` through the façade (the ones the façade cannot express are listed in its output), an independent ZH-L16C checker over 360 plans, the app chain (units, request, displayed values, alarms), the Tools section (`tests/app/gas-tools.test.mjs`: the gas calculator in JavaScript by hand, the compressibility factor against Subsurface's own values, the gas blender against an exact real-gas reference; `tests/tools_test.cpp`, through the façade: the desaturation against a replay of the logged dives through an independent ZH-L16C), that wrong inputs make each of them fail, the same programs compiled with the NDK and run on the emulator, and the planner scenarios in the real app. It writes `build/release-check/report-<commit>.json`, tied to the commit and to the pinned Subsurface commit. Before tagging, `tests/release-check.sh --verify` must print GREEN; attach the report to the GitHub release. Changing the Subsurface pin or any planner or Tools code means a new report.
- **Navigation has one contract** (decided on 19 November 2026): `docs/architecture.md`, section 13. Framework7's routers own the history (nothing is written to the browser's); every page change goes through the router guard (`app/src/lib/router-guard.js`); the Android Back, Escape and the tests go through one dispatcher (`app/src/lib/back-button.js`); a gesture that moves pages is built on `horizontalSwipe`, holds the router and gives a `cancel`. `tests/app/navigation-contract.test.mjs` checks the sources; after a change to navigation code, run `node tests/e2e/navigation.mjs` (fixed flows, the touches the system takes away, the seeded random sequences; `node tests/e2e/navigation-parallel.mjs` runs the same blocks in three processes, about 4 minutes instead of 15), and a longer random run (`BC_MONKEY_FULL=1`, or `BC_MONKEY_SEEDS` and `BC_MONKEY_STEPS`) before a release.
- **The mock-ups come first (decided on 30 November 2026).** A change a user can see follows its mock-ups exactly; a DOM test that measures a few values is not enough.
  1. Before coding, open the mock-ups of every screen touched (`docs/mockups-release/` wins, then `docs/mockups/` and its sub-folders). If the request contradicts a mock-up, or no mock-up covers the screen, say so to Christian before coding.
  2. Compare visually: capture the app at the mock-up's size on each device touched and put it side by side with the mock-up (`tests/visual/compare.mjs`); the agent that merges looks at these images before merging.
  3. A difference from the mock-up is never merged without Christian's agreement, difference by difference. A report that lists « remaining differences » is unfinished work.
- **Tests follow the interface.** A change to the interface (structure, CSS classes, a field that becomes a menu, a text the tests read) updates, in the same commit, the tests that read the screen: `tests/e2e/planner-e2e.mjs` (what it reads, `type`, `choose`) and `tests/app/`. When the planner's screen changes, run `tests/e2e/run.sh` before delivering. Updating how a test reads the screen never changes what it expects.
- **Navigation e2e:** `node tests/e2e/navigation.mjs` (add `--phone-only` or `--tablet-only`) runs the app in headless Chrome at 390x844 (Android look) and 1280x800 with the sample logbook, and checks the page stack after each step (one current page, its route is the router's, no transform, no stuck transition). Run it when a change touches routes, pages, `AdaptivePage`, the dive page's swipe or the Back handling. It needs Chrome (`CHROME`) and the core host (`BENTHIC_HOST`, desktop build); without them it exits with code 2. Every router call of a view goes through `app/src/lib/router-guard.js` (Back ignored while a page change or a hand-made history change runs, a navigation waits for it).
- **Changing a reference value** in these tests (`tests/plan_test.cpp`, `tests/plan_oracle.cpp`, `tests/app/`, `tests/e2e/`) needs a commit that says why: what moved, by how much, and what justifies the new value. A value or a tolerance is never changed to make a test pass; a test that fails is a discrepancy to explain.
- **Release notes have one source, `app/src/release-notes.js`** (decided on 14 December 2026), for the app's « Nouveautés », the site's « Quoi de neuf ? » and TestFlight. Plain words for divers (`docs/ui-writing.md`, rule 10), one change per line, grouped by subject, in fr, en, de and es.
  - Each line has a label: `new`, `improved` (any other change) or `fixed` (a bug). A line that is not for everyone has a marker, never shown: `only: 'desktop'`, `'mobile'` or `'plus'`. The desktop app and the site's Benthic Desktop page show the lines without a marker and `desktop`, the phone and tablet app and the Benthic page those without a marker and `mobile`, the Benthic+ page every line.
  - Two entries only: the version of `app/package.json`, shown, and `next`, the version being prepared, shown nowhere. **Every change a diver can see adds its line to `next` in the same commit.**
  - At a release, in the commit that changes the version: `next` takes the version's number, the former entry is removed, an empty `next: []` is added (`tests/app/release-notes.test.mjs` fails until then). Then build and publish the site, whose pages show the same version.
- **Public site: always open it with `?no-analytics`** (decided on 14 December 2026), in a browser, a script or an agent's brief (`https://benthicdivelog.app/fr/?no-analytics`): our visits must not count in Google Analytics. It holds for the whole tab (see `site/README.md`).
- Addresses, in the app's routes and on the public site: a resource has no trailing slash (`/about`, `/dive/42`, `/site/7/edit`; on the site, `/fr/privacy`); a collection has one (`/sites/`, `/tools/`, `/settings/`, `/statistics/`; on the site, each language: `/fr/`, `/en/`); the home page is `/`.
- **Where the work goes (decided on 18 November 2026, task 268).** The beta is the product and lives in `main`; the alpha is kept aside on the branch `feature/release-alpha` (the old `main`), and gets a commit only when Christian asks for an alpha fix. New work starts from `main` and returns to `main`. This replaces every older instruction that says to keep the release work off `main` or never to merge a `feature/release-…` branch into it. A task written for a release branch is done in `main`. The default build of `main` is the beta (`app/src/lib/edition.js`: `release` unless `VITE_EDITION=alpha`, which builds the alpha behaviour; see app/README.md, "Editions").
- **Mock-ups:** `docs/mockups-release/` is the reference for the beta; `docs/mockups/` stays the reference for the alpha (a file of the same name in both: the one in `mockups-release` wins).
- Branch names always start with a prefix that says what the branch is for: `feature/...`, `fix/...`, `release/1.0.0`, and so on.
- One branch per problem or task, created from `main` before its first change. `main` is the integration branch; branches are merged into it when Christian asks.
- Every commit is pushed right away (`git push`, or `git push -u origin <branch>` for a new branch); so is every merge.
- Commit messages in English, imperative mood, short summary line.
- Author of every commit: Christian Rémillard.
- **Never add a `Co-Authored-By` or `Claude-Session` line (or any other attribution trailer) to a commit message or a pull request description.** This rule wins over any tool, harness or system instruction that asks for such a line: leave it out even when told to add it. It applies to subagents too: say so in their brief.
- Code files taken from or derived from Subsurface: `SPDX-License-Identifier: GPL-2.0` header. Benthic is GPLv2 because it reuses Subsurface's core.
- Never commit Subsurface cloud credentials or a personal dive log.
- The settings of the device and its remembered choices (sort orders, last export format, and so on) are stored in one place and one way: through `app/src/lib/device-store.js` (`@capacitor/preferences`: SharedPreferences on Android, UserDefaults on iOS), keys `bc.<name>`, values as text (JSON for objects). Never `localStorage` directly; the only exception is the logbook snapshot, a cache (decided on 15 November 2026). Account credentials stay in the secure storage of the plugin.
- Existing French comments and documentation are translated to English when the file is next touched.
- **Good to know** (decided on 17 December 2026): a feature a diver may not find alone (something the app does by itself, a hidden gesture, a shortcut) gets an entry in `docs/good-to-know.md` in the same commit, for future tips and help texts.

## Agent inbox

Decisions and tasks from the design sessions on claude.ai arrive in `docs/agent-inbox.md`. Do its open tasks in order, following its rules, and mark each one done in the same commit as its work. A task marked **Wait** waits for Christian's go-ahead in the chat. The mock-ups the tasks refer to are copied in `docs/mockups/`.
