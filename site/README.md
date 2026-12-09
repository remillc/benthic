# Public web pages

The pages of benthicdivelog.app, one folder per language: the home page, Benthic Bureau, its purchase page (Paddle's checkout) and its thank-you page, the comparison of Benthic, Benthic Bureau and Benthic+, the download page of Benthic Bureau, Help, the privacy policy, the Benthic+ terms of use and the terms of sale of Benthic Bureau (tasks 486, 489, 491, 492, 541). The terms of sale (`site/sale-terms/<language>.html`, `/sale-terms`, `/fr/conditions-de-vente`, `/de/verkaufsbedingungen`, `/es/condiciones-de-venta`, decided on 7 December 2026) are a page of their own, in the look of the other legal pages, so that the Benthic+ terms the server asks to accept do not change; the purchase page links to them, and Paddle needs them to verify the live account. The mock-ups are the canvas « Benthic — Site public », copied in `docs/mockups/site-*.dc.html` (computer, 1440 px) and `site-m-*.dc.html` (phone, 390 px), with their sizes in `docs/mockups/site-canvas.json`; the canvas is drawn with this folder's `site.css` and `build.mjs`'s markup, so a page and its mock-up differ only where the canvas was changed. Every page has the same header (Benthic, Benthic Bureau, Benthic+, Help, the language menu) and footer (privacy policy, terms, source code, « Write to us » = `mailto:support@benthicdivelog.app`). The language menu (added with German and Spanish on 8 December 2026; no mock-up draws it) is a `<details>` element: the current language, then the list of the four languages, each in its own language, leading to the same page; it works without JavaScript, and a small script closes it on Escape or a click outside. Up to 720 px wide the header's links wrap under the name and the pages are one column, as the phone mock-ups draw them.

- **Sources:** `app/public/privacy/en.html` and `fr.html` (the privacy policy; the app shows them in About → Privacy policy), `app/public/terms/en.html` and `fr.html` (the Benthic+ terms of use; the app shows them from « Avant de commencer »). The app and the web pages never differ: edit only these files. On the site they are shown in the site's look (task 507): `build.mjs` moves the update date (`bc-about-text--updated`) to the head, gives each `h2` an id for « Sur cette page », and puts the policy's « En bref » in a box; the app's About keeps its own look.
- **Build:** `node site/build.mjs` writes `build/site/` (not in git): the pages, the body font (the app's Source Sans 3, `app/src/fonts`) and the app's logo, `site.css`, the store badges (`site/badges/`, see its README), the pictures of the app (`site/images/`, below) and `_redirects`. It prints a warning for each placeholder still in `build.mjs`.
- **Languages:** English (the root), French (`/fr/`), German (`/de/`) and Spanish (`/es/`, 8 December 2026).
- **Adding a language:** add it to `languages` and to each row of `PATHS` in `site/build.mjs`, with its terms (`app/public/terms/<language>.html`), its terms of sale (`site/sale-terms/<language>.html`), the app's pictures (below) and its store badges (`site/badges/`); the app must have its translation file. A language without its own privacy policy (`app/public/privacy/<language>.html`) links to the English one: German and Spanish do for now (the policy is being rewritten), and the build makes no `/de/privacy` or `/es/privacy`. A language without its official badges shows the English ones, with a warning.

Addresses are on `https://benthicdivelog.app`; the folders of `build/site` follow them (`de/vergleich.html` is `/de/vergleich`).

| Page | Address once published (en, fr, de, es) |
| --- | --- |
| `build/site/404.html` | any unknown address: links to the four languages |
| `build/site/index.html`, `fr/index.html`, … | `/`, `/fr/`, `/de/`, `/es/` |
| `build/site/privacy.html`, `fr/privacy.html` | `/privacy`, `/fr/privacy` (German and Spanish link to `/privacy`) |
| `build/site/terms.html`, `fr/terms.html` | `/terms`, `/fr/terms`, `/de/terms`, `/es/terms` |
| `build/site/desktop.html`, `fr/bureau.html` | `/desktop`, `/fr/bureau`, `/de/desktop`, `/es/escritorio` |
| `build/site/desktop/buy.html`, `fr/bureau/achat.html` | `/desktop/buy`, `/fr/bureau/achat`, `/de/desktop/kaufen`, `/es/escritorio/comprar` (not indexed) |
| `build/site/desktop/thanks.html`, `fr/bureau/merci.html` | `/desktop/thanks`, `/fr/bureau/merci`, `/de/desktop/danke`, `/es/escritorio/gracias` (not indexed) |
| `build/site/compare.html`, `fr/comparer.html` | `/compare`, `/fr/comparer`, `/de/vergleich`, `/es/comparar` |
| `build/site/help.html`, `fr/aide.html` | `/help`, `/fr/aide`, `/de/hilfe`, `/es/ayuda` |
| `build/site/download.html`, `fr/telecharger.html` | `/download`, `/fr/telecharger`, `/de/download`, `/es/descargar` |
| `build/site/compatible-dive-computers.html`, `fr/ordinateurs-compatibles.html` | `/compatible-dive-computers`, `/fr/ordinateurs-compatibles`, `/de/kompatible-tauchcomputer`, `/es/ordenadores-compatibles` (task 506: built from `data/dive-computer-images/catalog.json`, the pictures from `https://api.benthicdivelog.app/v1/dc-images/128/`) |

`desktop.html` sits beside the folder `desktop/` (and `bureau.html` beside `bureau/`): after the first deployment, check that `/desktop` and `/fr/bureau` answer 200 without a redirect to a trailing slash.

The former addresses `/privacy` and `/privacy/fr` are redirected to these (`_redirects`, 301).

## The pictures of the app (home page, Benthic Bureau)

**Rule (Christian, 5 December 2026): every screenshot of the app on the site is in the visitor's language.** A new picture of the app is made by a script, one per site language, like the one below; never a single picture for every language.

The hero of the home page shows Benthic on an Android tablet, in a dark frame (task 492). The pictures are made from the app, one per site language, by `site/screenshots/capture.mjs`:

```sh
tools/dev/worktree-setup.sh          # in a worktree: the core host of the desktop build
(cd app && npm ci)
node site/screenshots/capture.mjs    # --lang fr,en by default; --lang de,es for German and Spanish
```

It runs the app's development build in headless Chrome as `tests/e2e/navigation.mjs` does (it needs `CHROME` and `BENTHIC_HOST`, see that file; `BC_E2E_PORT` if 5541 is taken) with the core's sample logbook, at the size of a 2000 × 1200 tablet (1500 × 900 CSS pixels at 4/3, Material look), without the development switches (route badge, performance overlay, development accounts). For each language it sets the app's language, selects the dive « Lock 23 » in the logbook (the list beside the dive's details) and keeps the box below Android's status bar and above its buttons (2000 × 968). It writes `site/images/tablet-<language>-1400.webp` and `-700.webp` (`srcset`; each under 150 KB, printed) with ImageMagick 7 (`magick`). Commit the pictures; `build.mjs` copies them.

The same script makes Benthic Bureau's picture (task 505): the desktop layout (`?desktop=1`, Windows) in a 1440 × 900 window at twice the pixels, the sample logbook with the dive « Lock 23 » selected (the list on the left, its details and profile on the right). It writes `site/images/desktop-<language>-1200.webp` and `-600.webp`. `--only tablet` or `--only desktop` makes one of the two. A new site language: run the script with `--lang <code>` once the app speaks it.

## Google Play listing graphics

The store listing's graphics of Benthic Dive Log are made from the app by `site/screenshots/store.mjs`, in English, French, German and Spanish; the listing's texts are in `docs/store-listing.md`.

```sh
tools/dev/worktree-setup.sh          # in a worktree: the core host of the desktop build
(cd app && npm ci)
node site/screenshots/store.mjs      # --lang en,fr by default, also de,es; --only icon|feature|phone|tablet
```

It uses the same harness as `capture.mjs` (`CHROME`, `BENTHIC_HOST`, no development switches) with the sample logbook plus a decompression dive on the Kinghorn wreck (its profile shown with the temperature, tissues and ceiling layers), as a Benthic+ account. Before the pictures it writes into the app's own inventory, as « Mon profil › Équipement » would, the diver's pieces in the language of the pictures (regulator, backplate and wing, drysuit, undersuit, computer, light, cylinder), the kit « Lake / fresh water » worn on the Kinghorn dive and four service reminders, the regulator's service three weeks overdue (shown in red), the cylinder's visual inspection due next month, the others up to date; it names the dive's suit and its computer after those pieces. It writes into `build/store/` (not in git): `icon-512.png` (512 × 512, RGBA), `feature-<lang>.png` (1024 × 500, no alpha: the logo, the wordmark and the site's headline on the hero blue), seven phone screenshots `phone-<lang>-<n>.png` (1236 × 2472, Material phone look: 1 logbook, 2 the Kinghorn dive's details and profile, 3 its Equipment (kit, computer, suit), 4 the cylinder's inspection due next month, on its own page, 5 statistics, 6 the planner's result, 7 best mix) and five 10-inch tablet screenshots `tablet10-<lang>-<n>.png` (2560 × 1600, 1280 × 800 dp with two panes; no 7-inch set, since a 7-inch tablet shows one pane and Google does not require it) (1 logbook with the Kinghorn dive, 2 its Equipment tab, 3 the service reminders with the cylinder's inspection due next month opened beside them, 4 statistics with a chart, 5 planner). Outside the numbered sets, for reference: `service-overdue-<device>-<lang>.png` for `phone` and `tablet10` (the overdue regulator opened, in red; on the phone its own page) and `service-list-phone-<lang>.png` (the list of reminders, one overdue, one due soon). There is no enlarged profile: only the desktop layout enlarges it. It prints each file's size; Google wants each side within 320–3840 px, the long side at most twice the short one, and files under 8 MB. No map screen: CDP screenshots do not draw the WebGL maps.

## Download page

The version and the sizes of the installers are in one place: `DESKTOP_RELEASE` in `build.mjs`; the addresses are built from that version by `installerUrl()` (see below). No release carries desktop installers yet, so it holds placeholders (the app's version, no size) and the build prints a warning; set `placeholder: false` once they are filled. The visitor's system is found by a small inline script (`navigator.userAgentData.platform`, else the user agent): its card comes first, the two others below. Without JavaScript, or on a phone or tablet, the three systems are equal cards. The thank-you page uses the same addresses and puts the visitor's system first, filled.

## Publishing the installers (Cloudflare R2)

Decided on 4 and 7 December 2026: the installers are served from a public Cloudflare R2 bucket on `https://downloads.benthicdivelog.app`, and the site links to **fixed addresses** that never change with a release, so publishing a desktop release never needs the site to be rebuilt:

| System | Fixed address (the site's links) | Redirects to |
| --- | --- | --- |
| Windows | `/desktop/latest/windows` | `/desktop/Benthic-<version>-win.exe` |
| macOS | `/desktop/latest/mac` | `/desktop/Benthic-<version>-mac.dmg` |
| Linux | `/desktop/latest/linux` | `/desktop/Benthic-<version>-linux.AppImage` |

- **Names:** `desktop/package.json` sets `artifactName` for `nsis`, `dmg` and `appImage`, so electron-builder writes these names itself. Its `publish` setting (generic provider, `https://downloads.benthicdivelog.app/desktop`) makes it write the update files `latest.yml`, `latest-mac.yml` and `latest-linux.yml` (version, file, size, sha512), which the desktop app reads to update itself (electron-updater, `desktop/updates.cjs`). On macOS a `.zip` is built beside the `.dmg` (Squirrel.Mac installs from it): publish it with its `.blockmap` and `latest-mac.yml`. The Microsoft Store (appx), the Mac App Store (mas) and Flatpak packages go through their stores, not through these addresses.
- **Redirects:** the downloads Worker (`desktop/downloads-worker`, routed on `/desktop/latest/*` only) reads the system's update file in the bucket and answers 302 to the installer it names (cached 60 s). Everything else on the domain is the bucket itself. No release yet: 404.
- **Publishing:** `node desktop/scripts/publish-installers.mjs [folder] [--dry-run]` uploads, for the version of `app/package.json`, every installer and `.blockmap` found in the folder (`build/desktop/dist` by default) to `desktop/` (cached a year: a versioned name never changes), then the update files last (never cached), so a fixed address only moves once its installer is there. It refuses an update file of another version. Former versions stay in the bucket (electron-updater's partial downloads use their `.blockmap`).
- The page `/download` still shows the version and the sizes from `DESKTOP_RELEASE` in `build.mjs`; reading them from the update files instead waits for its mock-up (to-do #338).
- macOS: one `dmg` name for both architectures; the published one must be universal or Apple silicon (to decide with the signed build: the x64 and arm64 builds of the CI write the same names and two `latest-mac.yml`).

**Once, in Cloudflare:**
1. Done on 4 December 2026: the R2 bucket `benthic-downloads`, connected to `downloads.benthicdivelog.app` (Custom Domains, active).
2. Deploy the Worker: `npx wrangler login`, then `npx wrangler deploy` in `desktop/downloads-worker` (its `wrangler.toml` holds the route and the bucket binding).
3. For the uploads, `npx wrangler login` on the machine that publishes (or `CLOUDFLARE_API_TOKEN` with R2 write access and `CLOUDFLARE_ACCOUNT_ID`).

**For a release:** build the packages on each system (`npm run dist` in `desktop/`), gather them in one folder with their `latest*.yml`, run `publish-installers.mjs` with `--dry-run`, then without. The server's purchase e-mail links (`BUREAU_DOWNLOAD_*_URL` in benthic-server's `.env.production`) are the fixed addresses too.

## Store badges

The badges are the official artwork of Apple and Google, in `site/badges/` (see its README). The addresses they link to are in one place, `STORES` in `build.mjs`: placeholders until the apps are published (Google Play's is the address the package will have; the App Store's needs the app's id). Set `placeholder: false` once both are real.

## Paddle checkout (Benthic Bureau)

« Acheter Benthic Bureau » (Benthic Bureau's page, its banner included, and the comparison) is a plain link to the purchase page, `/desktop/buy` or `/fr/bureau/achat` (task 541). That page draws the order summary and the trust lines; Paddle's inline checkout (Paddle Billing, Paddle.js v2, multi-page: contact details, then payment) draws only its form, in a frame. How the checkout is opened is `PADDLE_CHECKOUT_SETTINGS` in `build.mjs`; the summary follows Paddle's events (`checkout.loaded`, `checkout.customer.created` / `updated` / `removed` with the totals of the buyer's country, `checkout.payment.initiated` / `failed`, `checkout.completed`). If Paddle's script or frame does not load within about 15 s, the page shows an error card with « Réessayer ». The build reads its settings from the environment, never from the code:

| Variable | Value |
| --- | --- |
| `PADDLE_CLIENT_TOKEN` | the client-side token (Paddle → **Developer tools** → **Authentication**); a sandbox token starts with `test_` |
| `PADDLE_PRICE_ID` | the price of Benthic Bureau (`pri_…`, Paddle → **Catalog** → **Products**) |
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

## Publishing on Cloudflare Pages

Once, in the Cloudflare dashboard: **Workers & Pages** → **Create** → **Pages** → **Upload assets**, project name `benthic`, then **Custom domains** → `benthicdivelog.app`.

Then, after each change of the policy:

```sh
node site/build.mjs
npx wrangler pages deploy build/site --project-name benthic --branch main
```

`wrangler` asks to sign in to Cloudflare the first time.

Until the launch, `robots.txt` forbids indexing (decided on 4 December 2026: the site is published to be tried, not found). Build with `SITE_INDEX=1` to let search engines in. The Paddle settings of the sandbox build are kept with the other keys, outside the repository.
