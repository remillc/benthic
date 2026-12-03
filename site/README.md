# Public web pages

The pages of benthicdivelog.app, one folder per language: a home page, the privacy policy, the Benthic+ terms of use and the download page of Benthic Bureau. Every page has the same header (Benthic, Benthic Bureau, Benthic+, Help, the other language) and footer (privacy policy, terms, source code, « Write to us » = `mailto:support@benthicdivelog.app`). The header already points to pages that task 486 will build: `/fr/bureau` `/en/desktop`, `/fr/comparer` `/en/compare`, `/fr/aide` `/en/help`.

- **Sources:** `app/public/privacy/en.html` and `fr.html` (the privacy policy; the app shows them in About → Privacy policy), `app/public/terms/en.html` and `fr.html` (the Benthic+ terms of use; the app shows them from « Avant de commencer »). The app and the web pages never differ: edit only these files.
- **Build:** `node site/build.mjs` writes `build/site/` (not in git): the pages, the app's body font and logo, `site.css`, and `_redirects`.
- **Adding a language:** add it to `languages` in `site/build.mjs`; the app must have its policy and translation files.

| Page | Address once published |
| --- | --- |
| `build/site/index.html` | `https://benthicdivelog.app/`, sends the visitor to their language |
| `build/site/en/index.html`, `fr/index.html` | `https://benthicdivelog.app/en/`, `https://benthicdivelog.app/fr/` |
| `build/site/en/privacy.html`, `fr/privacy.html` | `https://benthicdivelog.app/en/privacy`, `https://benthicdivelog.app/fr/privacy` |
| `build/site/en/terms.html`, `fr/terms.html` | `https://benthicdivelog.app/en/terms`, `https://benthicdivelog.app/fr/terms` |
| `build/site/en/download.html`, `fr/telecharger.html` | `https://benthicdivelog.app/en/download`, `https://benthicdivelog.app/fr/telecharger` |

The former addresses `/privacy` and `/privacy/fr` are redirected to these (`_redirects`, 301).

## Download page

The version, the three installer URLs (macOS, Windows, Linux) and their sizes are in one place: `DESKTOP_RELEASE` in `build.mjs`. No release carries desktop installers yet, so it holds placeholders (the app's version, the releases page, no size) and the build prints a warning; set `placeholder: false` once they are filled. The visitor's system is found by a small inline script (`navigator.userAgentData.platform`, else the user agent): its card comes first, the two others below. Without JavaScript, or on a phone or tablet, the three systems are equal cards.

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

## Publishing on Cloudflare Pages

Once, in the Cloudflare dashboard: **Workers & Pages** → **Create** → **Pages** → **Upload assets**, project name `opendives`, then **Custom domains** → `benthicdivelog.app`.

Then, after each change of the policy:

```sh
node site/build.mjs
npx wrangler pages deploy build/site --project-name opendives
```

`wrangler` asks to sign in to Cloudflare the first time.
