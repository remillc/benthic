# Android application skeleton

**Goal:** check that the application runs on a real phone and shows dives read by the unmodified Subsurface C++ core, in git format. This is not the final interface.

**Result (5 November 2026):** the criterion is met on a Pixel 10 Pro XL running Android 17. The 29 dives of `SampleDivesV2.ssrf` are displayed, and a second launch reads them back from git.

## What works

- **Application:** Capacitor 7, Svelte 5, Framework7 v9 and Vite, in JavaScript with JSDoc. The automatic theme gives the Material look on Android. A single screen: the logbook, grouped by trip.
- **Core:** the 69 files of the POC, built for `arm64-v8a` and `x86_64`. The Subsurface submodule has no modifications.
- **`BenthicCore` plugin (Kotlin + JNI):**
  - `importSample()` saves the sample as a git repository with `parse_file` then `save_dives("<path>[main]")`.
  - `listDives()` reads this repository back with `parse_file` and returns the JSON.
  - The core runs on a single dedicated thread.

## Checks performed

| Check | Result |
| --- | --- |
| First launch (phone log) | Repository missing, 29 dives saved, then 29 read back |
| Second launch after a force stop | Repository present, 29 dives read back, no import |
| Repository copied from the phone to the development machine | `git fsck` without errors; 1 commit |
| Comparison with the same import done on the development machine | Identical git tree (`9ed06c7`) |
| Reading the copy with the POC program | 29 dives, 16 sites, 4 trips; XML export identical to the development machine's |
| Round-trip test under WSL (development machine) | 97 passed, 1 known failure (`TestDiveSeabearNewFormat.xml`) |

The `x86_64` application was built and bundled, but not launched on an emulator.

## Sizes

| Item | Size |
| --- | --- |
| Debug APK, two architectures | 12.9 MB (12,949,731 bytes) |
| Debug APK, `arm64-v8a` only | 8.8 MB (8,808,203 bytes) |
| `libbenthic.so`, `arm64-v8a` | 4.1 MB (4,103,240 bytes) |
| `libbenthic.so`, `x86_64` | 4.1 MB (4,137,944 bytes) |
| JavaScript, then CSS (uncompressed) | 897 KB, then 505 KB |
| Bundled sample log (uncompressed) | 1.7 MB |

The libraries already contain all dependencies, except the system zlib. No release APK has been produced: it will be smaller.

## Problems encountered

- **libgit2 and the NDK:** libgit2 forces `-std=c90`, where the NDK headers do not know `inline`. Fixed with `-Dinline=__inline__` in `native/build-deps.sh`, without touching its sources.
- **Vite and the local plugin:** since the plugin is a link to `../plugins`, Vite could not find `@capacitor/core`. Fixed with `resolve.dedupe`.
- **Java:** Android Studio 2026.2 bundles Java 25. Builds are run with a JDK 21, as Capacitor 7 requires. In Android Studio, this JDK must be selected as the "Gradle JDK".
- **Two-stage build:** libdivecomputer uses autotools. The native part is therefore built under WSL and the APK under Windows. Gradle does not rebuild the native part: rerun `native/build-android.sh` if the C++ changes.
- **Minimum API:** it goes from 23 (Capacitor's value) to 24, the native part's.

## Worth knowing for later

- **Commit author:** commits are signed "Subsurface", the core's default behaviour, whereas the architecture calls for "Benthic". Nothing is set up for this yet.
- **Error message on save:** the core writes `origin lookup failed` for a repository without a remote, and the save still succeeds. Local mode will have to avoid showing this message.
- **`HEAD` branch:** `git_create_local_repo` leaves `HEAD` on `master`, with no commit, whereas the data is on `main`. This is Subsurface's code, and the core does read `main`.
- **Trips on screen:** the file declares 4, but it also enables automatic grouping. `listDives` therefore returns 6, with 5 different names, because two isolated dives each form an automatic trip. The location "Hoodsport" appears twice, because these are two separate trips.
- **Trip identifiers:** they change on every load and must not be stored.
- **Screen:** the time and the status bar icons, in white, are hard to read on the light background. Values are written "4.1 m", not "4,1 m" (French format). To be revisited with the real interface.
- **Application identifier:** `app.benthicdivelog` is provisional, to be confirmed before any release.
- **Outside this skeleton:** iOS, download from a dive computer, editing dives, upload to the cloud.

## Read-only Subsurface cloud (5 November 2026)

**Result:** on the same phone, the app reads the log of a development account: 1,353 dives, on `ssrf-cloud-eu.subsurface-divelog.org`.

| Situation | Result |
| --- | --- |
| First launch: clone by the core | 1,353 dives displayed; 3.7 s in native code, from the probe to the JSON |
| Following launches: cache update | 1,353 dives, `synced=true`, 4.0 to 5.4 s |
| Transient network error ("Software caused connection abort") | Before the fix: failure. Since then: the local copy is read |
| Offline with cache (on the development machine, without network) | 1,353 dives, `synced=false`, reason displayed |
| Offline without cache (on the development machine) | Clear error, nothing is created |
| Phone cache and server, before and after | Same head, `89a1e6a`: nothing was pushed |

**How it works:**

- **Network:**
  - libgit2 is built with HTTPS through OpenSSL 3.4.4, the version Subsurface uses on Android.
  - The server check (`canReachCloudServer`) reuses `https_openssl.cpp`, already tested under Linux.
- **Certificates:** Android does not provide a certificate file readable by OpenSSL.
  - At launch, the plugin exports the system's trusted authorities (`AndroidCAStore`) as PEM: 120 on this phone.
  - This file is handed to libgit2 and to the server check.
- **Façade:** `cloud_list_dives()` chains the following steps.
  1. Read-only probe of the branch. If the branch is missing on the server, the façade refuses to load, because the core would create it by pushing.
  2. Load by the core.
  3. Copy of the log's settings (`apply_log_prefs`).
  4. Production of the JSON.
  - If the server does not respond, the façade reads the local copy with `git_local_only`, like Subsurface when offline.
- **Writes:** the app never saves into the cloud cache. So nothing can be pushed.

**Credentials: TEMPORARY development solution.** The plugin reads `files/cloud-dev.env`, in the app's private storage. This file is neither in the APK nor in git, and the password is never logged. Without this file, the app falls back to the sample log. The real sign-in screen, with the Android keystore, remains to be done.

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
# install (the file is read on the development machine, never displayed)
Get-Content -Raw "$env:USERPROFILE\.opendives\cloud-dev.env" | & $adb shell "run-as app.benthicdivelog sh -c 'umask 077; cat > files/cloud-dev.env'"
# remove
& $adb shell "run-as app.benthicdivelog rm files/cloud-dev.env"
```

**Deviations from the architecture:** the server check uses OpenSSL in native code rather than Android's network stack. It therefore does not follow the system proxy, which must be revisited with the sign-in screen. The list of 1,353 dives is rendered in one block, without a virtual list.

## Logbook and Dive detail (5 November 2026)

First real screens, following `docs/specification-interface.md`, checked on the Pixel 10 Pro XL with the sample log and the cloud log (1,353 dives, read-only).

| Logbook (sample log) | Detail, cursor placed |
| --- | --- |
| ![Logbook](captures/carnet.png) | ![Detail](captures/detail.png) |

The screenshots come from the Subsurface sample log, never from a personal log.

**What works:**

- **Façade:**
  - `list_dives` gives, for each dive, an identifier, a thumbnail of about 40 points (time and depth) and the trip.
  - `get_dive` returns the facts, the cylinders and gases, the gas changes, the buddies, the suit, the tags, the notes and the dive computer. The profile is computed by the core (`create_plot_info_new`), with the cylinder breathed, the ppO2 and the ceiling if there is one.
  - `get_prefs` gives the units (the log's, when it has a "units" line) and every core preference shown in Settings, with Subsurface's defaults; `set_prefs` changes them (settings.cpp). The app keeps the values changed on the device (`localStorage`, `lib/settings.svelte.js`) and sets them again in the core at each start, before the logbook is read. Trip grouping is the log's `autogroup` (`trips_autogroup`, an undoable step); cylinder types follow Subsurface's cylinder-type manager (`cylinder_types`, `cylinder_type_action`, `cylinder_type_rename`), the device's library kept by the app.
- **Theme:**
  - The `--bc-*` color tokens are declared, in light and dark.
  - `colors.primary` is `#1E4D3A`, with cream backgrounds in light mode.
  - The CSS is organised in layers: `framework7`, `bc.tokens`, `bc.base`, `bc.components`.
  - The `--f7-*` overrides stay outside any layer, otherwise the colors Framework7 injects at startup would override them. They were checked in the WebView: primary is #1e4d3a in light and #8fcfae in dark.
- **Components:** `<ProfileThumbnail>`, `<DiveRow>`, `<TripRow>`, `<DiveProfile>` (water column, finger cursor, Gas layer) and `<SyncStatus>`, plus icons drawn for the project.
- **Logbook:**
  - List from newest to oldest, collapsed trips that expand with a tap.
  - Search on site, trip, number or date.
  - Sync status: cloud, offline or device only.
  - "+" button opening the three choices, with no action for now.
  - Greyed-out rows while loading; empty and error states.
- **Detail:**
  - Profile, facts, cylinders and gases.
  - Buddies and tags in two separate blocks, then notes.
  - "Plan from this dive" in mandarin, with no action for now.
- **Navigation:**
  - Bottom bar with four sections; Sites, Statistics and Tools are empty.
  - The Android Back key closes a sheet, goes back to the previous screen or to the Logbook, then sends the app to the background (`@capacitor/app` plugin, MIT).
- **Numbers and units:**
  - The format follows the device language: in French, « 4,1 m », « 11,5 l/min », « 1er juin 2013 ».
  - Each quantity follows the log's setting: feet and °C in the cloud log, metres in the sample log.
  - An unknown depth (0) is not displayed.

**Checks performed on the phone:**

| Check | Result |
| --- | --- |
| Light | Compliant |
| Dark | System surfaces and dark fir green compliant. **Water column and trace: see "To be decided"** |
| Text at 200% | Text grows without overlapping. The four labels of the bottom bar fit. Changing the text size does restart the Android screen, however, and so reloads the logbook. The profile's tick labels stay small |
| TalkBack (accessibility tree captured with uiautomator) | Each row is read "site, date, maximum depth, duration". Profile and thumbnails have alternative text, the Gas chip is a toggle button, "+" and Back have a name, and no icon name is read. TalkBack itself was not turned on |
| Sample log, cloud log | Both are displayed, with their respective units |

**Problems encountered and fixed:**

- **Framework7 icons read aloud:** they are font ligatures inserted by CSS, and TalkBack read "chevron_right". They now get empty alternative text (`content: … / ''`).
- **`Fab` component of framework7-svelte 9:** it calls `onclick` twice and leaves the link without a name. The "+" button is therefore written by hand.
- **Previous page still readable:** Framework7 keeps the previous page in the document, and TalkBack could go there. It now gets `inert`.
- **Back link:** in MD3, Framework7 hides its text, and it was read "#". It is replaced by a link named "back to the logbook" (« Retour au carnet » in French).
- **Android Back key:** it closed the application. It is now wired to the router.
- **Transient Capacitor error:** "Cannot read properties of undefined (reading 'triggerEvent')" appears once, on the first launch after a reinstall. It comes from Capacitor, not from Benthic.

**Languages (rule of 5 November 2026):**

- **Catalogs:** no visible text is hard-coded. Each text has a key in `src/i18n/fr.json` (reference) and `src/i18n/en.json`; both have 87 keys, and a check verifies that they are identical.
- **Language:** `src/lib/i18n.js` picks the first translated language of the device, with English as the fallback. Plurals go through `Intl.PluralRules` (in French, « 1 plongée », « 27 plongées »).
- **Formats:** numbers and dates follow the device language, and units come from the catalog (« pi » in French, "ft" in English).
- **Diver data:** site names, notes, tags and gas names given by the core are not translated.
- **Check:** English was checked on the phone with Android's per-app language (`cmd locale set-app-locales`), without changing the phone's language.
- **Still to do:** the language setting inside the app does not exist yet.

**To be decided (specification):**

- **Water column in dark mode (theme under revision with Claude Desktop):** in dark mode, the two fir-green color tokens (#8FCFAE and #BFD9CB) are two light greens.
  - The gradient barely encodes depth any more: a dive to 91 feet looks like a dive to 48 feet.
  - The profile trace color token (#EAF5EF) on this background has a contrast of about 1.3:1 to 1.6:1, below the 3:1 expected for a graph.
  - The thumbnail background disappears on the dark surface.
- **Already open in the specification:** Alarm and Waiting colors in dark mode (the light values are kept in the meantime), distinguishing oxygen from fir green.

**What is missing:**

- Ceiling, ppO2 and Tissues layers; full-screen profile in landscape.
- Tablet layout.
- iOS rendering, which could not be seen.
- Actions of the "+" button and of the planner.
- Virtual list: the 1,353 dives are rendered in one block.
- `svelte-check` in continuous integration: a `jsconfig.json` was added for the editor, but it still reports typing errors in the framework7-svelte components.

**Sizes:** debug APK of 27.7 MB (two architectures). `libbenthic.so` is 9.3 MB on arm64 and 9.6 MB on x86_64, OpenSSL included.

## Colour themes, compared on the phone (5 November 2026)

A debug-only picker compared four palettes on the Pixel with the real cloud log: "Pine and tangerine", "Black and white", "Black blocks" and "Color in the data". **"Color in the data" (finalist 3) was chosen, and the picker has since been removed:** `theme.css` now declares a single palette in `:root`, with its dark values under `html.dark`; `src/lib/theme.js`, the "Development" section of Settings and the plugin's `getAppInfo` are gone.

- **Tokens:** `--bc-background`, `--bc-surface`, `--bc-surface-2`, `--bc-text`, `--bc-text-2`, `--bc-separator`, `--bc-action`, `--bc-on-action`, `--bc-water-top`, `--bc-water-bottom`, `--bc-trace`, `--bc-block`, `--bc-on-block`, `--bc-trace-block`, plus `--bc-primary-action`, `--bc-cursor`, `--bc-tint` and `--bc-thumbnail-background`. Alarm, oxygen and pending stay common. Dark mode uses the same values for every theme.
- **Bottom bar labels:** 12 px, and the WebView scales them with the system text size.

**Contrast, measured in the WebView** (each text against its actual opaque background; 4.5:1 for text, 3:1 for graphics). Every text passed in "Black and white" and "Color in the data". Below the threshold:

| Theme | Element | Ratio |
| --- | --- | --- |
| Black blocks | Latest dive row: site, date and depth (black on the black block) | 1.0 to 1.9. **Fixed** (Framework7 computes the list text colours on the whole list; they are now set again inside `.bc-block`), not re-measured since |
| Black blocks | Water top (#5A5E63) on the black block | 2.5 |
| Black blocks | White trace on the deepest water (#F4F4F2) | 1.1 |
| Black and white | Trace (#1F2124) on the deepest water (#1F2124) | 1.0 |
| Pine | Trace on the deepest water (both #1E4D3A) | 1.0 |
| Pine | Tangerine cursor on the cream background | 2.9 |
| All | Water top on the background around the profile | 1.2 to 1.4 |

The trace and the deepest water share a colour by design in three themes: the curve stays visible against the background below it, not against the water above it. "Color in the data" passes both. The pale top of the water column is only an area edge, not information. The pine measurement was taken once; a second pass was interrupted.

The comparison screenshots were taken with the real (personal) log, so they are not committed.

## Dive detail, reworked (5 November 2026)

`app/src/pages/DiveDetail.svelte` follows the "Détail d'une plongée, repensé" mock-ups (`detail2-android` and its open-menu board), with no new core data:

- **Navbar:** back on the left. On the right, Edit (a pencil on Android, a text button on iOS) and an overflow menu (more_vert on Android, ellipsis.circle on iOS). The menu is a Framework7 popover styled as an MD3 menu. Its only item, "Plan from this dive", opens a placeholder page until the planner exists, and Edit does the same until the edit screen exists.
- **Header:** the dive number in bold at the start of the date line, then the site as the large title. The "Number" row and the bottom "Plan" button are gone.
- **Key figures:** max depth, duration and water temperature, then the profile in a rounded white block.
- **Facts:** a three-column grid, in this order: entry, exit, mean depth, mode, computer, CNS, OTU, SAC, suit, trip. A fact without a value is hidden.
- **Gases:** pills named the way divers write them (Air, O2, Nx 32, Tx 18/45). On a rebreather, the diluent and oxygen cylinders are the rebreather gases, and the open-circuit cylinders are bailout, shown as outlined pills.
- **Buddies and tags:** separate rows of pills. A row is hidden when it is empty.
- **Status bar:** the Android theme now asks for dark status bar icons in light mode (`values/styles.xml`) and light ones in dark mode (`values-night/styles.xml`). They were white on white before.
- **Differences from the mock-up:** the profile keeps its axis labels, its touch read-out and its Gas layer. Only the Android boards were checked on the phone; the iOS variant is written but not seen.

## Dive detail, complete (5 November 2026)

The detail follows the "Détail complet" mock-ups (`detail3`). Checked on the Pixel with `TestDiveDivelogsDE.xml` (open circuit) and `test-apd-inspiration-reference.xml` (rebreather), in light and dark mode.

- **Façade:** `get_dive` now also returns, per cylinder, the gas used computed by the core (`get_gas_used`, `gasUsedMl`); the site's taxonomy (`siteLocation`: city, region, country); and the weight systems (`weights`: grams and description). Neither the gas used nor the SAC is computed in JavaScript.
- **Location line:** under the site title, "city or region, country", from the taxonomy; hidden when unknown. The sample files have no taxonomy, so this line was not seen on the phone.
- **"Gas and equipment" block:** one entry per cylinder (long gas name such as "Nitrox 32", type and volume, "start → end" pressures, a 6 px bar of the pressure left, "<volume> used" and "<n> % left"); then SAC, only when computed and never on a rebreather; the suit; the weights (total, plus one line per entry with its translated position when there are several). On a rebreather, the gases stay as pills (rebreather gases, outlined bailout).
- **Notes:** shown in full (`white-space: pre-line`).
- **Dark mode:** water #E5B961 to #EF7625; line #F4F4F2, 2 px, over a #121314 outline of 4.5 px. Light mode is unchanged.
- **Checked on the phone:** Sund Rock (#1): Nitrox 32, Steel 11.7 L, 165 → 69 bar, 1 080 L used, 42 % left, SAC 15.5 L/min, weights 16 kg. Northern Arch (#942): no SAC, rebreather and bailout pills.
- **Pitfall:** Framework7 styles the global classes `.card` (margins, shadow) and `.panel` (hidden side panel); the block therefore uses the class `group`.
- **Data shown as stored:** the cylinder description ("Steel") is diver data and is not translated.

## Navigation and logbook loading (6 November 2026)

Checked on the Pixel with the cloud log (1,353 dives).

- **Navigation (phone layout, below 768 px):** the bottom bar is replaced by a ☰ button on the left of each section's top bar and a 300 px side menu (Framework7 panel, `swipeOnlyClose`: a swipe to the left closes it, the screen edge never opens it). Active section with `aria-current="page"`; while open, the screens behind are `inert` and the focus goes to the active section, then back to ☰ on close. The Settings gear is gone from the Logbook. The system back closes the menu first. Wider screens keep the bottom bar until the iPad sidebar and the Android rail exist. Only Android was seen.
- **"+" on Android:** a floating button whose three labelled choices open above it over a scrim; it closes on the scrim, the system back or a choice. The choices have no action yet. iOS and the empty logbook keep the action sheet.
- **Logbook:** the latest dive no longer has its own background (a leftover of the "black blocks" theme). A line under the search gives the number of dives, and "n of total" while searching.
- **Virtual list:** Framework7's VirtualList with `renderExternal`; about 20 rows are in the document instead of 1,353. Rows have different heights (text size, site names on two lines): each rendered row is measured and its height kept by row key, so that expanding a trip does not make the list jump.
- **Loading time:** cold start to the full list went from about 8.2 s to about 0.5 s.
  - `cloud_list_cached_dives()` reads the device's copy of the cloud log without network (430 ms for 1,353 dives); the list is shown with "Syncing with the Subsurface cloud…".
  - At the same time, on a separate network thread, `cloud_probe()` asks the server for the head of the branch. When it is the commit of the copy shown, nothing else is done, as Subsurface's `remote_repo_uptodate()` decides. Otherwise `cloud_list_dives()` syncs and reads the log again, and the list is replaced.
  - The probe takes 1.5 to 2.8 s on the phone, all of it in `git_remote_connect`: with a 204 ms round trip to `ssrf-cloud-eu`, two HTTPS requests (the first one refused with 401 before the credentials are sent) make about 8 round trips. It runs in the background: the list is already shown.
  - The plugin passes the core's JSON as a string, parsed once in JavaScript, instead of parsing it into `JSObject` and serialising it again.
- **Sync line:** the Logbook shows it only when offline; synced, syncing and device-only states are in the side menu only.
- **Rows:** site, then "N° 1234 · date" right under it; depth and duration on the right, centred on the row, with Framework7's centred chevron (`chevron-center`). Trip dives are indented on the left only.
- **Skeleton:** greyed bars (Framework7 `skeleton-block`, wave effect) laid out like a real row and one line of text high, so that nothing moves when the dives arrive; count and sync lines included. Framework7's skeleton font did not apply in the WebView, hence the bars.
- **Known limit:** if the server has new commits, the list is replaced after the sync and dive identifiers change; a detail opened from the old list in the meantime cannot be read again.
- **Tests:** round trip 97 passed, 1 known failure.

## Start-up time (6 November 2026)

Measured on the emulator (1,353 dives), cold starts after `am force-stop`; times in ms from the process start, medians of 9 to 10 runs. The WebView logs `[perf] name ms` marks (`src/lib/perf.js`, tag Capacitor/Console, ms since the navigation started; only with `VITE_SHOW_PERF=1` in `app/.env.local`) and the plugin logs `perf:` lines (tag Benthic).

| | before | after |
| --- | --- | --- |
| Launch screen replaced by the WebView | 720 (then a white WebView until 1,175) | held until the first content is painted: about 1,450 |
| First content on screen | 1,175 (loading bars) | about 1,450 (the top of the list, 16 rows, real data from the last load) |
| Real list painted | 1,787 | about 1,800 |
| Probe of the cloud done | 2,650 | about 1,850 |

The emulator is shared and its speed drifted between sessions (the WebView navigation started at 555 ms before, 700 ms after): measured from the navigation start, the real list is painted at 1,230 before and 1,160 after, the first content at 620 (bars) before and 750 (rows) after.

- **Snapshot** (`lib/snapshot.js`): after each load the first 16 entries (dives and collapsed trips, 12 KB) are kept in `localStorage`; at the next start they are drawn at once, as the same `DiveRow` and `TripRow`, not tappable (their dive identifiers belong to the previous load), then replaced by the virtual list. Forgotten when signing out or deleting the account.
- **Calls at once** (`boot()` in `lib/logbook.svelte.js`): settings, account, device copy and probe are sent from `main.js`, before the screens are built, in the order the core runs them; the first load takes their answers. Before, each step waited for a turn of the busy main thread.
- **Plugin:** the certificates and regions work no longer holds the core thread (it took 450 to 600 ms, of which reading Android's store is the main part): the file of the last start is used at once and checked again 20 s later. Calls that reach the network wait for it; the ones that start the logbook do not.
- **Bundle:** MapLibre (800 KB) is loaded when a map is first shown; the main script went from 2.3 to 1.3 MB.
- **Launch screen:** kept until the WebView paints its first content (4 s at most), WebView background in the app's colour.
- **Left as is:** the core reads the 1,353 dives in 380 to 500 ms; the cloud probe (1 to 2.6 s, network).

## Editions (15 November 2026)

Since 18 November 2026 (task 268) `main` holds the beta work, and the alpha is kept on `feature/release-alpha`. The edition switch below is unchanged; the code of the release edition is in `main` and is no longer kept off it.

One source, two editions, chosen at build time by `VITE_EDITION`, read in one place (`src/lib/edition.js`, which exports `edition` and `isRelease`):

- unset, or any value other than `alpha`: the **release** edition (the beta, the default).
- `VITE_EDITION=alpha`: the **alpha** behaviour, kept buildable from `main`: its first launch is `pages/WelcomeStart.svelte` (tasks 210 and 211), without the diver's profile, the equipment inventory or the server. The alpha itself is maintained on `feature/release-alpha`.

Details of the release edition: On tablets (from 768 px) its first launch is `pages/WelcomeStartRelease.svelte`, in steps (task 218): « Pour commencer », « Nouveau carnet », then the cloud, git, import and open steps (`components/FirstLaunchSteps.svelte`, order in `lib/first-launch-steps.js`). Its empty logbook on a tablet has its own layout (task 220, `components/ReleaseEmptyLogbook.svelte`). On a phone it still shows the beta screen: the release edition's phone layout comes in a later task. `App.svelte` picks the page; the other screens are the same in both editions.

```sh
npx vite                               # development server, release edition (the default)
npm run build                          # build for the release edition (then npm run android:sync)
npm run android:release                # a release for the stores: production server, no development switch
VITE_EDITION=alpha npx vite            # development server, alpha behaviour
VITE_EDITION=alpha npm run build       # build with the alpha behaviour
```

On Windows PowerShell: `$env:VITE_EDITION = "alpha"` first. A line `VITE_EDITION=alpha` in `.env.local` does the same. In the release edition, every cloud action (« Se connecter à {service} » and the others) only says that the cloud comes in a later version (idea #74). The logbook's name is kept as a label on the device (`bc.logbookName`); renaming the device logbook file needs a native change (see task 218). In a development build, `window.__firstLaunch` exposes the first launch's state for headless checks.

## Reproduce

The commands are in [AGENTS.md](../AGENTS.md#commands).

## Sign in with Google and Apple (6 December 2026)

« Continuer avec Google » and « Continuer avec Apple » (first launch, `FirstLaunchBenthicPlus.svelte`) call one function each (`lib/benthic-plus-billing.js`, `signInWithGoogle` and `signInWithApple`), which ask the server for a single-use nonce (`server-api.js`, `authNonce` → `POST /v1/auth/nonce`; an older server without the route answers 404 and the nonce is made here), call the plugin (`googleSignIn`, `appleSignIn`; contract in `plugins/benthic-core/core-api.js`) and hand the token and the raw nonce to the Benthic server (`server-api.js`: `signInGoogle` → `POST /v1/auth/google`, `signInApple` → `POST /v1/auth/apple`), which checks them (benthic-server `docs/sign-in-with-google.md`, `docs/sign-in-with-apple.md`). Nothing is kept on the device. `lib/provider-config.js` says which bridge each platform gets; without the ids below the button answers « not available » as before, and the development build keeps its simulated Google sheet (`VITE_DEV_ACCOUNTS`).

| Platform | Google | Apple |
|---|---|---|
| Android | Credential Manager (`ProviderSignIn.kt`), token made for the **Web** client | Apple's web page in a Custom Tab (Services ID), back by `benthic://auth/apple` |
| iPhone, iPad | system web sign-in session + PKCE (`GoogleWebSignIn.swift`, no SDK, no URL scheme to declare), the **iOS** client | Apple's sheet (bundle id), as before |
| Desktop (Electron) | system browser + loopback + PKCE (`desktop/provider-sign-in.cjs`) | Apple's web page in the system browser, back by a loopback address |

### Values to provide

Build-time, in `app/.env.local` or the CI's environment (none is a secret):

```
# optional: Benthic's Web client (1098683733019-…) is the default in lib/provider-config.js
VITE_GOOGLE_WEB_CLIENT_ID=<web client>.apps.googleusercontent.com
# optional: Benthic's iOS client (1098683733019-5b4r…) is the default in lib/provider-config.js
VITE_GOOGLE_IOS_CLIENT_ID=<ios client>.apps.googleusercontent.com
# optional: Benthic's Services ID (app.benthicdivelog.web) is the default in lib/provider-config.js
VITE_APPLE_SERVICES_ID=app.benthicdivelog.web
```

Desktop: `desktop/oauth-clients.local.json` (git-ignored, with the clouds' clients), key `googleSignIn`; a "Desktop app" client's secret is not confidential:

```json
{ "googleSignIn": { "clientId": "<desktop client>.apps.googleusercontent.com", "clientSecret": "GOCSPX-..." } }
```

Server (`benthic-server`): `GOOGLE_CLIENT_IDS` = the Web, iOS and Desktop client ids, comma separated; `APPLE_SERVICES_ID`.

### Google Cloud console (one project, OAuth consent screen: external, scopes `openid email profile`, in production)

1. **Web application** client: no redirect needed. Its id is `VITE_GOOGLE_WEB_CLIENT_ID` and goes in the server's `GOOGLE_CLIENT_IDS`.
2. **Android** client: package `app.benthicdivelog` and the SHA-1 of each key that signs a build: the debug keystore, the upload key, and the **Play app signing** key (Play Console, App integrity). Its id is not used anywhere in the code; it must exist in the same project.
3. **iOS** client: bundle id `app.benthicdivelog`. Its id is `VITE_GOOGLE_IOS_CLIENT_ID` and goes in `GOOGLE_CLIENT_IDS`. The redirect is its reversed id (`com.googleusercontent.apps.<id>:/oauth2redirect`), which the session catches by itself.
4. **Desktop app** client: id and secret in `oauth-clients.local.json`; its id goes in `GOOGLE_CLIENT_IDS`.

### Apple Developer account

A **Services ID** (Identifiers › Services IDs, for example `app.benthicdivelog.web`): Sign in with Apple enabled, primary App ID `app.benthicdivelog`, domain = the API's host, return URL `https://<api host>/v1/auth/apple/callback`. Apple needs https and a public domain: the web flow cannot be tried against the local stack.

Status: the JavaScript, the server routes, the desktop module and their tests run (`node --test tests/app/provider-sign-in.test.mjs tests/desktop/provider-sign-in.test.mjs`); the Android code is built by Gradle; the **Swift file is not built** (the iOS build runs in CI only). Nothing was tried with real Google or Apple accounts.
