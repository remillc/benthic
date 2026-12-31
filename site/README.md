# Public web pages

The pages of benthicdivelog.app, one folder per language: the home page, Benthic Desktop, its purchase page (Paddle's checkout) and its thank-you page, the comparison of Benthic, Benthic Desktop and Benthic+, the download page of Benthic Desktop, « Quoi de neuf ? » and its three release-notes pages (task 600), Help, the privacy policy, the Benthic+ terms of use and the terms of sale of Benthic Desktop (tasks 486, 489, 491, 492, 541). The terms of sale (`site/sale-terms/<language>.html`, `/sale-terms`, `/fr/conditions-de-vente`, `/de/verkaufsbedingungen`, `/es/condiciones-de-venta`, `/it/condizioni-di-vendita`, `/ja/sale-terms`, `/ko/sale-terms`, `/zh/sale-terms`, decided on 7 December 2026) are a page of their own, in the look of the other legal pages, so that the Benthic+ terms the server asks to accept do not change; the purchase page links to them, and Paddle needs them to verify the live account. The mock-ups are the canvas « Benthic — Site public », copied in `docs/mockups/site-*.dc.html` (computer, 1440 px) and `site-m-*.dc.html` (phone, 390 px), with their sizes in `docs/mockups/site-canvas.json`; the canvas is drawn with this folder's `site.css` and `build.mjs`'s markup, so a page and its mock-up differ only where the canvas was changed. Every page has the same header (Benthic, Benthic+, Benthic Desktop, What's new, Help, the language menu; Benthic+ before Benthic Desktop since task 2026-12-17-616) and footer (privacy policy, terms, source code, « Write to us » = `mailto:support@benthicdivelog.app`). The language menu (added with German and Spanish on 8 December 2026; no mock-up draws it) is a `<details>` element: the current language, then the list of the eight languages, each in its own language, leading to the same page; it works without JavaScript, and a small script closes it on Escape or a click outside. Up to 720 px wide the header's links wrap under the name and the pages are one column, as the phone mock-ups draw them.

- **Sources:** `app/public/privacy/en.html` and `fr.html` (the privacy policy, the sources of its six translations `de`, `es`, `it`, `ja`, `ko`, `zh`, to keep in step by hand; the app shows them in About → Privacy policy), `app/public/terms/en.html` and `fr.html` (the Benthic+ terms of use; the app shows them from « Avant de commencer »). The app and the web pages never differ: edit only these files. On the site they are shown in the site's look (task 507): `build.mjs` moves the update date (`bc-about-text--updated`) to the head, gives each `h2` an id for « Sur cette page », and puts the policy's « En bref » in a box; the app's About keeps its own look.
- **Release notes** (14 December 2026): `/whats-new` and its three pages read `app/src/release-notes.js`, the same source as the app's « Nouveautés » (rules: AGENTS.md, « Release notes »), and show the version of `app/package.json`, never the one being prepared. The labels' words are the app's (`about.releaseLabels`). **At each release, build and publish the site again** once the version and its notes are changed.
- **Build:** `node site/build.mjs` (into another folder with `SITE_OUT`) writes `build/site/` (not in git): the pages, the body font (the app's Source Sans 3, `app/src/fonts`) and the app's logo, `site.css`, the store badges (`site/badges/`, see its README), the pictures of the app (`site/images/`, below) and `_redirects`. It prints a warning for each placeholder still in `build.mjs`.
- **Languages:** English (the root), French (`/fr/`), German (`/de/`) and Spanish (`/es/`, 8 December 2026); Japanese (`/ja/`), Italian (`/it/`), Korean (`/ko/`) and Simplified Chinese for mainland China (`/zh/`, 18 December 2026, the second wave). Japanese, Korean and Chinese keep the English addresses (ASCII); Italian has its own. Simplified Chinese is tagged `zh-CN` in `lang` and `hreflang` (`langTag()` in `build.mjs`), `zh-Hans` for Paddle's checkout.
- **CJK fonts:** the body font (Source Sans 3) and the title font have no Japanese, Korean or Chinese characters: `site.css` puts each language's system font after them (`--bc-cjk-font` under `:lang(ja)`, `:lang(ko)`, `:lang(zh)`: Hiragino / Apple SD Gothic Neo / PingFang on Apple systems, Yu Gothic / Malgun Gothic / Microsoft YaHei on Windows, Noto on Linux; Android picks its Noto CJK font from the page's `lang`). Korean breaks lines between words (`word-break: keep-all`). `site/check-seo.mjs` checks shorter titles and descriptions in these three languages (`LENGTHS`).
- **Adding a language:** add it to `languages` and to each row of `PATHS` in `site/build.mjs`, with its terms (`app/public/terms/<language>.html`), its terms of sale (`site/sale-terms/<language>.html`), the app's pictures (below) and its store badges (`site/badges/`); the app must have its translation file. The privacy policy (`app/public/privacy/<language>.html`, translated from `en.html` and `fr.html`) exists in the eight languages and each has its own page and footer link; a language added later without its policy links to the English one (and has no page of its own, nor an hreflang alternate) until its file exists. A language without its official badges shows the English ones, with a warning.

Addresses are on `https://benthicdivelog.app`; the folders of `build/site` follow them (`de/vergleich.html` is `/de/vergleich`).

| Page | Address once published (en, fr, de, es, it; ja, ko and zh have the English address under their folder) |
| --- | --- |
| `build/site/404.html` | any unknown address: links to the eight languages |
| `build/site/index.html`, `fr/index.html`, … | `/`, `/fr/`, `/de/`, `/es/`, `/it/`, `/ja/`, `/ko/`, `/zh/` |
| `build/site/privacy.html`, `fr/privacy.html`, … | `/privacy`, `/fr/privacy`, `/de/datenschutz`, `/es/privacidad`, `/it/informativa-privacy`, `/ja/privacy`, `/ko/privacy`, `/zh/privacy` |
| `build/site/terms.html`, `fr/terms.html` | `/terms`, `/fr/terms`, `/de/terms`, `/es/terms`, `/it/terms` |
| `build/site/desktop.html`, `fr/bureau.html` | `/desktop`, `/fr/bureau`, `/de/desktop`, `/es/escritorio`, `/it/desktop` |
| `build/site/desktop/buy.html`, `fr/bureau/achat.html` | `/desktop/buy`, `/fr/bureau/achat`, `/de/desktop/kaufen`, `/es/escritorio/comprar`, `/it/desktop/acquista` (not indexed) |
| `build/site/desktop/thanks.html`, `fr/bureau/merci.html` | `/desktop/thanks`, `/fr/bureau/merci`, `/de/desktop/danke`, `/es/escritorio/gracias`, `/it/desktop/grazie` (not indexed) |
| `build/site/compare.html`, `fr/comparer.html` | `/compare`, `/fr/comparer`, `/de/vergleich`, `/es/comparar`, `/it/confronta` |
| `build/site/help.html`, `fr/aide.html` | `/help`, `/fr/aide`, `/de/hilfe`, `/es/ayuda`, `/it/aiuto` |
| `build/site/download.html`, `fr/telecharger.html` | `/download`, `/fr/telecharger`, `/de/download`, `/es/descargar`, `/it/scarica` |
| `build/site/whats-new.html`, `fr/quoi-de-neuf.html`, … | `/whats-new`, `/fr/quoi-de-neuf`, `/de/neuheiten`, `/es/novedades`, `/it/novita` |
| `build/site/whats-new/*.html`, `fr/quoi-de-neuf/*.html`, … | under the address above: `/benthic`, `/benthic-plus`, `/benthic-bureau` |
| `build/site/compatible-dive-computers.html`, `fr/ordinateurs-compatibles.html` | `/compatible-dive-computers`, `/fr/ordinateurs-compatibles`, `/de/kompatible-tauchcomputer`, `/es/ordenadores-compatibles`, `/it/computer-subacquei-compatibili` (task 506; since task 2026-12-28-688 every model of libdivecomputer's `descriptor.c` that has a Bluetooth transport (classic or Low Energy), read at build time by `bluetoothModels()` in `site/dive-computers.mjs`: Benthic downloads by Bluetooth only, so no other model and no Garmin; the pictures from `data/dive-computer-images/catalog.json` at `https://api.benthicdivelog.app/v1/dc-images/128/`, else the brand's logo of `logos.json`, else an outline. The figures shown (models and brands, rounded down to ten models, `DC_COUNTS` in `build.mjs`) come from the same list. Check: `node tests/visual/site-compat.mjs`, which serves the pictures from the output of `tools/dc-images` and the benthic-server copy) |

`desktop.html` sits beside the folder `desktop/` (and `bureau.html` beside `bureau/`): after the first deployment, check that `/desktop` and `/fr/bureau` answer 200 without a redirect to a trailing slash.

The former addresses `/privacy` and `/privacy/fr` are redirected to these (`_redirects`, 301).

## The pictures of the app (home page, Benthic Desktop)

**Rule (Christian, 5 December 2026): every screenshot of the app on the site is in the visitor's language.** A new picture of the app is made by a script, one per site language, like the one below; never a single picture for every language.

The hero of the home page shows Benthic on an Android tablet, in a dark frame (task 492). The pictures are made from the app, one per site language, by `site/screenshots/capture.mjs`:

```sh
tools/dev/worktree-setup.sh          # in a worktree: the core host of the desktop build
(cd app && npm ci)
node site/screenshots/capture.mjs    # --lang fr,en by default; --lang de,es,ja,it,ko,zh for the others
```

It runs the app's development build in headless Chrome as `tests/e2e/navigation.mjs` does (it needs `CHROME` and `BENTHIC_HOST`, see that file; `BC_E2E_PORT` if 5541 is taken) with the core's sample logbook, at the size of a 2000 × 1200 tablet (1500 × 900 CSS pixels at 4/3, Material look), without the development switches (route badge, performance overlay, development accounts). For each language it sets the app's language, selects the dive « Lock 23 » in the logbook (the list beside the dive's details) and keeps the box below Android's status bar and above its buttons (2000 × 968). It writes `site/images/tablet-<language>-1400.webp` and `-700.webp` (`srcset`; each under 150 KB, printed) with ImageMagick 7 (`magick`). Commit the pictures; `build.mjs` copies them.

The same script makes Benthic Desktop's picture (task 505): the desktop layout (`?desktop=1`, Windows) in a 1440 × 900 window at twice the pixels, the sample logbook with the dive « Lock 23 » selected (the list on the left, its details and profile on the right). It writes `site/images/desktop-<language>-1200.webp` and `-600.webp`. `--only tablet`, `--only desktop` or `--only dive` makes one of the three.

It also makes the picture of Benthic Desktop's « Full size » carousel slide (`--only dive`): the desktop layout in a 1600 × 1000 window, the real rebreather dive « Rockport Wall » of the MacDive export `tests/data/real-logs/macdive-imperial-gear.xml` (anonymised), written as a Subsurface log with its logged setpoints by `site/screenshots/ccr-dive.mjs` (Subsurface's MacDive stylesheet reads it as open circuit), imported into the sample logbook through the app (as a file the diver chose), selected, and its profile's Temperature, Gas (the « Rebreather » band), ppO₂, Computed ceiling and Tissues layers turned on by their buttons (Setpoint stays off, the full-screen button is hidden); it keeps the profile card (`PROFILE_SHOT` in `site/features.mjs`) and writes `site/images/profile-<language>-960.webp` and `-480.webp`. Units are the app's defaults for the language. The import needs a core host (`BENTHIC_HOST`). A new site language: run the script with `--lang <code>` once the app speaks it.

## Google Play listing graphics

The store listing's graphics of Benthic Dive Log are made from the app by `site/screenshots/store.mjs`, in English, French, German, Spanish, Japanese, Italian, Korean and Simplified Chinese; the listing's texts are in `docs/store-listing.md`. The App Store's graphics come from the same script (below).

```sh
tools/dev/worktree-setup.sh          # in a worktree: the core host of the desktop build
(cd app && npm ci)
node site/screenshots/store.mjs      # --lang en,fr by default, also de,es,ja,it,ko,zh; --only icon|feature|phone|tablet
```

It uses the same harness as `capture.mjs` (`CHROME`, `BENTHIC_HOST`, no development switches) with the sample logbook plus a decompression dive on the Kinghorn wreck (its profile shown with the temperature, tissues and ceiling layers), as a Benthic+ account. Before the pictures it writes into the app's own inventory, as « Mon profil › Équipement » would, the diver's pieces in the language of the pictures (regulator, backplate and wing, drysuit, undersuit, computer, light, cylinder), the kit « Lake / fresh water » worn on the Kinghorn dive and four service reminders, the regulator's service three weeks overdue (shown in red), the cylinder's visual inspection due next month, the others up to date; it names the dive's suit and its computer after those pieces. It writes into `build/store/` (not in git): `icon-512.png` (512 × 512, RGBA), `feature-<lang>.png` (1024 × 500, no alpha: the logo, the wordmark and the site's headline on the hero blue), seven phone screenshots `phone-<lang>-<n>.png` (1236 × 2472, Material phone look: 1 logbook, 2 the Kinghorn dive's details and profile, 3 its Equipment (kit, computer, suit), 4 the cylinder's inspection due next month, on its own page, 5 statistics, 6 the planner's result, 7 best mix) and five 10-inch tablet screenshots `tablet10-<lang>-<n>.png` (2560 × 1600, 1280 × 800 dp with two panes; no 7-inch set, since a 7-inch tablet shows one pane and Google does not require it) (1 logbook with the Kinghorn dive, 2 its Equipment tab, 3 the service reminders with the cylinder's inspection due next month opened beside them, 4 statistics with a chart, 5 planner). Outside the numbered sets, for reference: `service-overdue-<device>-<lang>.png` for `phone` and `tablet10` (the overdue regulator opened, in red; on the phone its own page) and `service-list-phone-<lang>.png` (the list of reminders, one overdue, one due soon). There is no enlarged profile: only the desktop layout enlarges it. It prints each file's size; Google wants each side within 320–3840 px, the long side at most twice the short one, and files under 8 MB. No map screen: CDP screenshots do not draw the WebGL maps. The screenshots are flattened (no alpha).

## App Store graphics

The same script makes the App Store's graphics of Benthic Dive Log with `--store apple`, in the iOS look (Framework7's `ios` theme), from the same logbook, account and equipment, in English, French (for fr-FR and fr-CA), German, Spanish, Japanese, Italian, Korean and Simplified Chinese (zh-Hans):

```sh
node site/screenshots/store.mjs --store apple --lang en,fr,de,es,ja,it,ko,zh     # --only iphone|ipad|header
```

It writes into `build/store/appstore/<lang>/` (not in git), every file a PNG without alpha (Apple refuses alpha):

- `iphone/NN-<scene>.png`: 1320 × 2868, the 6.9-inch display Apple asks for (440 × 956 points at 3); the Play phone set's seven scenes: `01-logbook`, `02-dive`, `03-equipment`, `04-service`, `05-statistics`, `06-planner`, `07-best-mix`.
- `ipad/NN-<scene>.png`: 2752 × 2064, the 13-inch display in landscape (1376 × 1032 points at 2), where the iPad shows its panes side by side; the Play tablet set's five scenes: `01-logbook`, `02-equipment`, `03-service`, `04-statistics`, `05-planner`.
- `header.png`: 5244 × 2950, the product page's header image: the logo, the name and the site's headline in the middle of the picture, on the hero blue, with a dive profile's water column along the bottom. Apple crops the header to the shape of the screen, so the logo and the text stay inside its art safe area (1402 × 962 px, from x 1921 and y 660); the profile and the rays may be cut.

The app's safe area is set as on the device (iPhone 62 points at the top and 34 at the bottom, iPad 24 and 20) and an iOS status bar is drawn over it (9:41, full signal, Wi-Fi and battery; white over the blue header band, black over a light page). The « Feedback » tab and the development switches are off in every store picture. Apple's other rules: 1 to 10 screenshots per device and language; the pictures must show the app as it runs on that device, with no other platform's interface.

To put them on the iOS version being prepared in App Store Connect (screenshots and header; nothing is submitted):

```sh
ASC_ISSUER_ID=<issuer id> node tools/dev/appstore-media.mjs --dry-run   # then without --dry-run
```

The API key, the issuer id and the options are described at the top of the script.

## Download page

The version and the sizes of the installers are in one place: `DESKTOP_RELEASE` in `build.mjs`; the addresses are built from that version by `installerUrl()` (see below). No release carries desktop installers yet, so it holds placeholders (the app's version, no size) and the build prints a warning; set `placeholder: false` once they are filled. The visitor's system is found by a small inline script (`navigator.userAgentData.platform`, else the user agent): its card comes first, the two others below. Without JavaScript, or on a phone or tablet, the three systems are equal cards. The thank-you page uses the same addresses and puts the visitor's system first, filled.

## Publishing the installers (Cloudflare R2)

Decided on 4 and 7 December 2026: the installers are served from a public Cloudflare R2 bucket on `https://downloads.benthicdivelog.app`, and the site links to **fixed addresses** that never change with a release, so publishing a desktop release never needs the site to be rebuilt:

| System | Fixed address (the site's links) | Redirects to |
| --- | --- | --- |
| Windows | `/desktop/latest/windows` | `/desktop/Benthic-<version>-win.exe` |
| macOS | `/desktop/latest/mac` | `/desktop/Benthic-<version>-mac.dmg` |
| Linux | `/desktop/latest/linux` | `/desktop/Benthic-<version>-linux.AppImage` |

- **Names:** `desktop/package.json` sets `artifactName` for `nsis`, `dmg` and `appImage`, so electron-builder writes these names itself. Its `publish` setting (generic provider, `https://downloads.benthicdivelog.app/desktop`) makes it write the update files `latest.yml`, `latest-mac.yml` and `latest-linux.yml` (version, file, size, sha512), which the desktop app reads to update itself (electron-updater, `desktop/updates.cjs`). On macOS a `.zip` is built beside the `.dmg` (Squirrel.Mac installs from it): publish it with its `.blockmap` and `latest-mac.yml`. The Microsoft Store (appx) and Flatpak packages go through their stores, not through these addresses.
- **Redirects:** the downloads Worker (`desktop/downloads-worker`, routed on `/desktop/latest/*` only) reads the system's update file in the bucket and answers 302 to the installer it names (cached 60 s). Everything else on the domain is the bucket itself. No release yet: 404.
- **Download count:** each redirect of a visitor (a GET whose user agent does not look like a bot) sends the system and the version, and nothing about the visitor, to the server (`COUNT_URL` in `wrangler.toml`, `POST /v1/desktop-downloads`), after the answer, so it never delays or breaks a download. The console's « Statistiques » shows the figures. Updates (electron-updater) do not pass through the Worker and are not counted.
- **Publishing:** `node desktop/scripts/publish-installers.mjs [folder] [--dry-run]` uploads, for the version of `app/package.json`, every installer and `.blockmap` found in the folder (`build/desktop/dist` by default) to `desktop/` (cached a year: a versioned name never changes), then the update files last (never cached), so a fixed address only moves once its installer is there. It refuses an update file of another version. Former versions stay in the bucket (electron-updater's partial downloads use their `.blockmap`).
- The page `/download` still shows the version and the sizes from `DESKTOP_RELEASE` in `build.mjs`; reading them from the update files instead waits for its mock-up (to-do #338).
- **macOS: one universal package** (Apple silicon + Intel), decided on 12 December 2026. The workflow `Desktop core`, system `mac-app` (`gh workflow run desktop.yml --ref <branch> -f system=mac-app`), builds `benthic-host` on an Intel and an Apple silicon runner (job `mac-core`), joins the two with `lipo`, stages the app once and runs `electron-builder --mac dmg zip --universal`: one `Benthic-<version>-mac.dmg`, one `.zip` with its `.blockmap`, one `latest-mac.yml` (artifact `benthic-desktop-mac-universal`; the log prints `lipo -info` of the main binary and of `benthic-host`). The app is named « Benthic » on macOS (`-c.productName=Benthic` on every macOS build command; `Benthic Log` on the other systems; the bundle id `app.benthicdivelog` is the same). The names of the files did not change, so `publish-installers.mjs` and the downloads Worker need no change. Nothing is published by the workflow.
- **macOS signing and notarisation** (same job; `desktop/package.json` `mac`: hardened runtime, `desktop/mac/entitlements.mac*.plist`: JIT and unsigned memory for Electron, library validation off, Bluetooth and USB for the dive computers; Bluetooth usage text in Info.plist). electron-builder signs the app, its helper apps and `benthic-host` with the certificate, then notarises and staples. Repository secrets (Settings > Secrets and variables > Actions), in place since 14 December 2026; the certificate expires on 13 January 2028:
  - `MAC_DEVID_CERT_P12`: the « Developer ID Application » certificate with its private key, exported from Keychain Access as a .p12, then `base64 -i cert.p12 | pbcopy`.
  - `MAC_DEVID_CERT_PASSWORD`: the password chosen at that export.
  - `ASC_KEY_P8_BASE64`, `ASC_KEY_ID`, `ASC_ISSUER_ID`: the App Store Connect API key, the same one as the iOS workflow's TestFlight upload.
  Without the certificate the job builds an **unsigned** package; with the certificate but without the API key it signs but does **not notarise**. Both print a warning and still succeed; neither package can be published for users. With everything the check step runs `codesign --verify --deep --strict`, `stapler validate` and `spctl --assess`.

**Once, in Cloudflare:**
1. Done on 4 December 2026: the R2 bucket `benthic-downloads`, connected to `downloads.benthicdivelog.app` (Custom Domains, active).
2. Deploy the Worker: `npx wrangler login`, then `npx wrangler deploy` in `desktop/downloads-worker` (its `wrangler.toml` holds the route and the bucket binding).
   For the download count, `npx wrangler secret put COUNT_TOKEN` in the same folder, with the value of the server's `DOWNLOADS_COUNT_TOKEN` (deploy the server first). Without the secret, nothing is counted.
3. For the uploads, `npx wrangler login` on the machine that publishes (or `CLOUDFLARE_API_TOKEN` with R2 write access and `CLOUDFLARE_ACCOUNT_ID`).

**For a release:** build the packages on each system (`npm run dist` in `desktop/`), gather them in one folder with their `latest*.yml`, run `publish-installers.mjs` with `--dry-run`, then without. The server's purchase e-mail links (`BUREAU_DOWNLOAD_*_URL` in benthic-server's `.env.production`) are the fixed addresses too.

## Store badges

The badges are the official artwork of Apple and Google, in `site/badges/` (see its README). The addresses they link to are in one place, `STORES` in `build.mjs` (set on 10 December 2026): Google Play's page of the package `app.benthicdivelog` and the App Store's page of the app's Apple ID (`APPLE_APP_ID`, 6838812331). The Apple ID also gives Safari's install banner on iPhone and iPad (`<meta name="apple-itunes-app">`) on the pages about the mobile app (`APP_BANNER_PAGES`), not on Benthic Desktop's.

## Paddle checkout (Benthic Desktop)

« Acheter Benthic Desktop » (Benthic Desktop's page, its banner included, and the comparison) is a plain link to the purchase page, `/desktop/buy` or `/fr/bureau/achat` (task 541). That page draws the order summary and the trust lines; Paddle's inline checkout (Paddle Billing, Paddle.js v2, multi-page: contact details, then payment) draws only its form, in a frame. How the checkout is opened is `PADDLE_CHECKOUT_SETTINGS` in `build.mjs`; the summary follows Paddle's events (`checkout.loaded`, `checkout.customer.created` / `updated` / `removed` with the totals of the buyer's country, `checkout.payment.initiated` / `failed`, `checkout.completed`). If Paddle's script or frame does not load within about 15 s, the page shows an error card with « Réessayer ». The build reads its settings from the environment, never from the code:

| Variable | Value |
| --- | --- |
| `PADDLE_CLIENT_TOKEN` | the client-side token (Paddle → **Developer tools** → **Authentication**); a sandbox token starts with `test_` |
| `PADDLE_PRICE_ID` | the price of Benthic Desktop (`pri_…`, Paddle → **Catalog** → **Products**) |
| `PADDLE_ENVIRONMENT` | `sandbox` (the default) or `production` |

```sh
PADDLE_CLIENT_TOKEN=test_… PADDLE_PRICE_ID=pri_… node site/build.mjs
```

Without them the button leads to the download page, the purchase page shows its error card, and the build warns. When the purchase completes (`checkout.completed`), the page sends the buyer to the thank-you page with `?email=` (the address given at checkout) and `?order=` (Paddle's transaction id). Opened without them, the thank-you page leaves out the address lines. Paddle must allow the site's domain: Paddle → **Checkout** → **Checkout settings** → default payment link / approved domains.

**Going live:** `docs/paddle-go-live.md` (the live account is separate: catalog, checkout, styling, notifications, keys).

**Paddle's styling** (light theme, primary button #1F2124, fields, links, errors, font) is `PADDLE_STYLING` in `build.mjs`: the values to write to Paddle's checkout styling (dashboard **Checkout** → **Checkout settings**, or Paddle's API). Nothing reads it at run time; keep it and Paddle's settings the same.

**Pictures of the purchase page:** `tests/visual/site-purchase.mjs` captures the six states of the page next to their mock-ups, on a computer and a phone; it answers Paddle's script with `tests/visual/paddle-stub.js` (never published), so no Paddle account is needed. Build first with any Paddle values (`PADDLE_CLIENT_TOKEN=test_stub PADDLE_PRICE_ID=pri_stub node site/build.mjs`).

## Links that open the app

The build also writes what the app's links need (decided on 13 November 2026):

| File | Purpose |
| --- | --- |
| `.well-known/assetlinks.json` | Android App Links: the package `org.benthicdivelog.app` and the SHA-256 fingerprints of the signing keys (the debug key now). **Release key:** add its fingerprint to `RELEASE_FINGERPRINTS` in `build.mjs` before publishing the app. |
| `.well-known/apple-app-site-association` | iOS Universal Links. `APPLE_TEAM_ID` in `build.mjs` is the placeholder `TEAMID`: replace it by the Team ID of the Apple developer account. |
| `_headers` | serves both files as `application/json`; Cloudflare Pages does not redirect them |
| `open.html`, `_redirects` | the page shown when an app link (`/dives/at/*`, `/sites/*`, `/plan/*`, `/plans/*`, `/tools/*`, `/statistics/*`) is opened in a browser: a 200 rewrite keeps the address; French and English; a button tries `benthic://` |

The paths are the app's intent filters (`app/android/app/src/main/AndroidManifest.xml`) and, on iOS, `App.entitlements` (`applinks:benthicdivelog.app`). Check the files after publishing: `https://benthicdivelog.app/.well-known/assetlinks.json` must answer 200 with `application/json` and no redirect.

Addresses follow the rule of the project: a resource (a page) has no trailing slash, a collection has one; the home page is `/`.

## The testers' sample logbook

`/carnet-exemple.benthic` (9 December 2026) is a sample logbook for the testers, linked from no page and never indexed (`X-Robots-Tag: noindex`, served as a download). It is made from Christian's own logbook, so it never goes into git: the build copies it from `site/private/carnet-exemple.benthic` (git-ignored) when it is there, and warns otherwise.

To make it again: convert the logbook to XML (`build/poc/roundtrip "<cloud repository>[<branch>]" full.ssrf`), keep the last 100 dives with `node tools/dev/tester-sample.cjs full.ssrf sample.ssrf 100` (only their sites; buddies and guides renamed with invented first names; notes, pictures, serial numbers and computer fingerprints removed), then put `sample.ssrf` in a `.benthic` archive as `logbook/logbook.ssrf` with its `manifest.json` (format 1, its size and SHA-256, as lib/full-export.js writes it).

`/carnet-exemple.uddf` (10 December 2026) is the same kind of sample as a UDDF 3.2 export of Subsurface (206 dives), linked from no page and never indexed. Unlike the `.benthic` one it is in git (`site/carnet-exemple.uddf`, 18 MB, no LFS): it was anonymised by a script (every buddy renamed with an invented name, the same everywhere, in notes too; pictures, local paths, e-mails and device ids removed; sites, GPS, profiles, gases and tanks unchanged). Never commit the original export.

## The feature carousels (task 2026-12-17-616)

The home page (5 slides, after the hero), the Benthic+ page (7, after the plan cards) and Benthic Desktop's page (5, before the price card) each have a feature carousel: one component, `carousel()` in `site/features.mjs`, whose slides are data translated like the rest of the site (`FEATURE_TEXTS`: eyebrow, title, paragraph and the words of the illustration, drawn in HTML and CSS, `.bc-feature-art` in `site.css`). Mock-ups: `docs/mockups/site-accueil-carrousel.dc.html`, `site-btplus-carrousel-1` and `-2`, `site-bureau-carrousel` and their phone versions (`site-m-…`). On a computer, round arrows on the sides (disabled at the ends, no looping) and the dots at the bottom; on a phone, a swipe and the dots under the illustration. ← and → move while the focus is inside; no autoplay; with `prefers-reduced-motion` the slides change without animation. A slide about a Benthic+ feature can carry the Benthic+ pill (`plus: true`), shown on the pages other than Benthic+ (none does today). The home page's « Dive computers » slide and Benthic Desktop's « Where » slide take their figures from the build (`DC_COUNTS`, `IMPORT_FORMAT_COUNT`); the Benthic+ « Species » slide takes the catalogue's size from `SPECIES_COUNT` (environment, default 50 000, rounded down to ten thousand). The two maps (Roatán, Bonaire) are OpenFreeMap renders made by `node site/screenshots/maps.mjs` (Chrome, MapLibre from `app/node_modules`), one per language, in `site/images/`; the photos are free-licence pictures from `docs/mockups/site-photos`, their author and licence in `PHOTOS` (`site/features.mjs`), shown under each picture.

Screen readers (Christian, 17 December 2026) follow the WAI-ARIA Authoring Practices carousel pattern: a `<section>` with `aria-roledescription` « carousel » and a name; each slide a `group` with `aria-roledescription` « slide » and « 1 of 5 »; the slides not shown are `inert` (set by the script, so that without JavaScript every slide stays reachable); the arrows and the dots are buttons with names, the current dot has `aria-current`; a polite live region (`.bc-feature-carousel--status`, not shown) reads « 2 of 5: title » after a change, never on load; each illustration is `role="img"` with a short description (`pictures` in `FEATURE_TEXTS`), its drawn words hidden (`.bc-feature-art--drawing`, `aria-hidden`). The dots are buttons with `aria-current`, not the tabs variant of the pattern.

After a change: `node site/build.mjs && node tests/visual/site-carousel.mjs` checks the menu order, the carousels, the plan cards in Chrome, and writes the pictures beside the mock-ups (in every language).

## Google Analytics and its banner (task 602)

`site/analytics.js` is put in every page by `build.mjs`, after the banner (`docs/mockups/site-temoins.dc.html`). Google's script is loaded only after « Accepter », on `benthicdivelog.app` only (a local copy or a preview is never measured), and never on `open.html` (a link of the app can hold a dive's date or a plan) nor `404.html`. Google gets a page's address without its parameters, except `utm_*`, and of the visitor's previous site its domain only; advertising signals are off. The choice is kept 12 months in localStorage (`bc.analytics`); « Témoins » / « Cookies » in the footer opens the banner again, and « Refuser » erases the `_ga*` cookies. The property keeps the data 14 months, as the privacy policy says: change both together.

**The purchase of Benthic Desktop** is measured as Google's e-commerce events: `view_item` (Benthic Desktop's page), `begin_checkout` (Paddle's form shown), `add_payment_info` (contact details given, payment step), `purchase` (value without taxes, tax, currency, Paddle's transaction id), plus `checkout_error` (`reason`: `not_loaded` or `payment_failed`) and `desktop_download` (`system`: a click on an installer). Each step counts once per page, nothing with Paddle's sandbox, and never anything about the buyer. Paddle stays the reference for the sales: a visitor who declines is not counted. In Google Analytics, `purchase` and `desktop_download` are key events.

**`?no-analytics`** in an address (`https://benthicdivelog.app/fr/?no-analytics`) turns the measurement off for the whole tab, without the banner, whatever the kept choice. Agents and scripts that open the public site always use it (Christian, 14 December 2026).

After a change: `node site/build.mjs && node tests/visual/site-consent.mjs` checks in Chrome what is sent, the cookies and the choice, without reaching Google, and writes the pictures beside the mock-ups.

## Help: the WebDAV addresses

The Help page has, under its questions, a section « Où trouver l'adresse WebDAV » (task 599; no mock-up draws it), which says where Nextcloud, ownCloud and other providers show their WebDAV address. The desktop app links to it: its id, `webdav`, is the same in every language and never changes (`/help#webdav`, `/fr/aide#webdav`, `/de/hilfe#webdav`, `/es/ayuda#webdav`). Each line was checked on the provider's own documentation; check it there again before changing it.

## Search engines and sharing (SEO)

`build.mjs` writes, for every language (10 December 2026):

- **Titles and descriptions:** `SEO` holds, per language and per indexed page, the title of the `<head>` (50 to 60 characters, with « Benthic » and the language's main words: en « dive log app », fr « carnet de plongée », de « Tauchlogbuch », es « diario de buceo »), its meta description (140 to 160 characters) and its short name in the breadcrumb. They are unique per page and language. The legal pages show their own description under their title. A page missing from `SEO` (purchase, thank-you) keeps its title, is not indexed and is not in the sitemap.
- **Addresses:** a canonical link to the page itself on every indexed page; hreflang alternates on every page, absolute (`https://benthicdivelog.app`), with `x-default` on English, and only to the languages the page exists in (the privacy policy: all eight languages).
- **Sharing:** Open Graph (`og:title`, `og:description`, `og:url`, `og:type`, `og:locale` and its alternates, `og:site_name`, `og:image` 1200 × 630) and the Twitter card `summary_large_image`. The pictures are `site/images/og-<language>.png` (the hero's blue, the logo, the home page's heading and the tablet picture, in the language), made by `site/screenshots/og-images.mjs` with Chrome and ImageMagick after a build (it reads the heading in `build/site`); commit them, the build copies them.
- **Structured data (JSON-LD):** the organization on every indexed page; `MobileApplication` (iOS, Android, free) on the home page; `SoftwareApplication` for Benthic Desktop on its page, with the price the pages show (`price.bureau`); `FAQPage` on Help, made from its questions and answers; `BreadcrumbList` on the other pages.
- **`sitemap.xml`** lists the indexed pages with their hreflang alternates; `robots.txt` names it. `robots.txt` lets every robot in.
- **Cache:** every asset address carries a fingerprint (`?v=`), so `_headers` gives `/assets/*` a year (`immutable`); the pages keep Cloudflare's default (revalidated on each visit).
- **Hero pictures:** the home page's tablet and Benthic Desktop's picture have `fetchpriority="high"` and a preload in the `<head>` with the same `imagesrcset` and `imagesizes`.

**Subsurface on the site (Christian, 10 December 2026):** the public site may name Subsurface where it helps search, factually and in every language: the home page's meta description says Benthic imports Subsurface logbooks, the compatibility page's lists Subsurface files (.ssrf, .xml) among the imported formats. Never a Subsurface logo, never a word that suggests an affiliation or an endorsement; where Subsurface is named prominently on a page, add « Benthic is not affiliated with the Subsurface project ». The app's own texts still never mention Subsurface (AGENTS.md, docs/ui-writing.md).

**Visible text for search (Christian, 10 December 2026):** the home page, the compatibility page and the comparison page carry the main words in their visible text, in every language, even where it departs from the mock-ups (only headings, paragraphs and alt texts; the structure stays): the H1 holds the page's main words (en « dive log app », « compatible dive computers »; fr « application carnet de plongée », « ordinateurs de plongée compatibles »; de « Tauchlogbuch-App », « kompatible Tauchcomputer »; es « app de diario de buceo », « ordenadores de buceo compatibles »), the compatibility page names the main brands it supports, and the comparison page ends on « A Subsurface alternative, free on mobile » with « Benthic is not affiliated with the Subsurface project ». The home page heading is also in the sharing pictures: run `og-images.mjs` again when it changes.

**Check:** `node site/check-seo.mjs` after a build: canonical, hreflang (absolute, x-default, every target exists), title and description lengths and uniqueness, Open Graph and its picture, JSON-LD (parses, expected types), sitemap against the pages.

## Publishing on Cloudflare Pages

Once, in the Cloudflare dashboard: **Workers & Pages** → **Create** → **Pages** → **Upload assets**, project name `benthic`, then **Custom domains** → `benthicdivelog.app`.

Then, after each change of the policy:

```sh
node site/build.mjs
npx wrangler pages deploy build/site --project-name benthic --branch main
```

`wrangler` asks to sign in to Cloudflare the first time.

Since 31 December 2026, `robots.txt` lets every robot index the site (it kept them out from 4 December 2026, while the site was published to be tried, not found). The Paddle settings of the sandbox build are kept with the other keys, outside the repository.
