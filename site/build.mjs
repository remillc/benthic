// Builds the public web pages of Benthic from the app's own files, into
// build/site/ (not in git), ready to be published on Cloudflare Pages. English, the default
// language, is at the root (decided on 5 December 2026); every other language has its folder:
//   build/site/index.html               /              home page
//   build/site/desktop.html             /desktop       Benthic Desktop, its buy buttons lead to /desktop/buy (fr: /fr/bureau)
//   build/site/desktop/buy.html         /desktop/buy   the purchase, Paddle's inline checkout (fr: /fr/bureau/achat)
//   build/site/desktop/thanks.html      /desktop/thanks  after the purchase (fr: /fr/bureau/merci)
//   build/site/compare.html             /compare       Benthic, Benthic Desktop and Benthic+ compared (fr: /fr/comparer)
//   build/site/download.html            /download      the installers of Benthic Desktop (fr: /fr/telecharger)
//   build/site/whats-new.html           /whats-new     « What's new »: the latest version of Benthic, Benthic+ and Benthic Desktop (fr: /fr/quoi-de-neuf)
//   build/site/whats-new/*.html         /whats-new/benthic, /benthic-plus, /benthic-bureau  the release notes of each (app/src/release-notes.js)
//   build/site/help.html                /help          answers to the frequent questions (fr: /fr/aide)
//   build/site/compatible-dive-computers.html  /compatible-dive-computers  compatibility: the dive computers and file formats Benthic reads (fr: /fr/ordinateurs-compatibles)
//   build/site/privacy.html             /privacy       privacy policy
//   build/site/terms.html               /terms         Benthic+ terms of use
//   build/site/free-terms.html          /free-terms    terms of use of the free version (fr: /fr/conditions-gratuites)
//   build/site/sale-terms.html          /sale-terms    terms of sale and refund of Benthic Desktop (fr: /fr/conditions-de-vente)
//   build/site/fr/, de/, es/, ja/, it/, ko/, zh/  the same pages in French, German, Spanish, Japanese, Italian, Korean
//                                       and Simplified Chinese (addresses: PATHS)
//   build/site/_redirects               the former addresses of the policy; the app's links to open.html
//   build/site/_headers                 a year of cache for the fingerprinted assets; application/json for the two .well-known files
//   build/site/robots.txt, sitemap.xml  search engines (robots forbids them until SITE_INDEX=1); the indexed pages with their hreflang
//   build/site/open.html                the page of an app link opened without the app (every language)
//   build/site/.well-known/             assetlinks.json (Android App Links), apple-app-site-association (iOS), Paddle's Apple Pay file
//   build/site/assets/                  the app's body font and logo, site.css, the store badges, the pictures of the app (tablet, desktop)
// Cloudflare Pages serves page.html at /page and folder/index.html at
// /folder/: a page (a resource) has no trailing slash, a collection has one.
// The policy is app/public/privacy/<language>.html, the terms app/public/terms/<language>.html:
// one source for the app and the site.
// Run from anywhere: node site/build.mjs (Paddle's settings: see PADDLE below)
import { existsSync, readFileSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { FORMAT_COLUMNS, IMPORT_FORMAT_COUNT, formatsOf } from '../app/src/lib/import-formats.js';
import { highlights, releaseNotes, shortVersion } from '../app/src/lib/release-notes.js';
import { DIVE_FORMATS, exportExtension, isUpload } from '../app/src/lib/desktop-export.js';
import { CAROUSEL_SCRIPT, FEATURE_TEXTS, SHARED_IMAGES, carousel, carouselImages } from './features.mjs';
import { bluetoothModels } from './dive-computers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Where the pages go: build/site, or the folder SITE_OUT names (a test that builds its own copy). */
const out = process.env.SITE_OUT || join(root, 'build', 'site');
const SOURCE = 'https://github.com/remillc/benthic';
/** The specification of the `.benthic` file (docs/benthic-format.md), linked from the compatibility page and from Help (task 519); the archive's README has the same address (`FORMAT_SPEC_URL`, lib/full-export.js). */
const FORMAT_SPEC = `${SOURCE}/blob/main/docs/benthic-format.md`;
/** The older versions, linked from « Quoi de neuf ? » and the release-notes pages (task 2026-12-14-600). */
const CHANGELOG = `${SOURCE}/blob/main/CHANGELOG.md`;
/** The address of « Nous écrire » / « Write to us » in the footer of every page (task 489). */
const SUPPORT = 'support@benthicdivelog.app';
/**
 * The species of the server's catalogue, as the Benthic+ carousel's « Espèces » slide and the comparison table say it (tasks 2026-12-28-688 and 2026-12-29-690,
 * TODO #419): SPECIES_COUNT at build time (the catalogue's count, read from the server), rounded down to ten thousand;
 * without it, 50 000 (53 287 animals and plants on 24 December 2026).
 */
const SPECIES_COUNT = Math.floor(Number(process.env.SPECIES_COUNT || 50000) / 10000) * 10000;
const appVersion = JSON.parse(await readFile(join(root, 'app', 'package.json'), 'utf8')).version;
/** Google Analytics and its banner, the same script in every page (task 2026-12-14-602), without its comments. */
/**
 * Every dive computer the app downloads, read from the pinned libdivecomputer at each build (site/dive-computers.mjs,
 * task 2026-12-17-617): Bluetooth models only (task 2026-12-28-688), no « FIT » file import. Each
 * with its picture in the catalogue, if any (the same vendor and product).
 */
const DIVE_COMPUTERS = (() => {
  const catalog = JSON.parse(readFileSync(join(root, 'data', 'dive-computer-images', 'catalog.json'), 'utf8'));
  return bluetoothModels(root).map((m) => ({
    ...m,
    picture: catalog.find((/** @type {any} */ c) => c.hasImage && c.vendor === m.vendor && c.product === m.product)?.image128 ?? null,
  }));
})();

const ANALYTICS_SCRIPT = (await readFile(join(root, 'site', 'analytics.js'), 'utf8')).replace(/\r\n/g, '\n').replace(/^\s*\/\/.*\n|^\s*\/\*\*.*\*\/\n/gm, '');
/** The app's texts (app/src/i18n), for the names of the file formats (task 510). */
const APP_TEXTS = {
  en: JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', 'en.json'), 'utf8')),
  fr: JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', 'fr.json'), 'utf8')),
  de: JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', 'de.json'), 'utf8')),
  es: JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', 'es.json'), 'utf8')),
  ja: JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', 'ja.json'), 'utf8')),
  it: JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', 'it.json'), 'utf8')),
  ko: JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', 'ko.json'), 'utf8')),
  zh: JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', 'zh.json'), 'utf8')),
};

// --- The installers of Benthic Desktop (tasks 486 and 489): the one place for them -------
/**
 * Where the installers are published: a public Cloudflare R2 bucket served on this domain
 * (decided on 4 December 2026). See site/README.md, « Publishing the installers ».
 */
const DOWNLOADS = 'https://downloads.benthicdivelog.app';
/**
 * The desktop release the pages offer (download page, thank-you page). No release carries
 * desktop installers yet (v0.4.0 has only the APK): until then the version is the app's
 * (app/package.json) and the sizes are null (not shown). When a release's installers are
 * uploaded, put its version here and the three sizes in megabytes, then set placeholder: false.
 * @type {{ version: string, placeholder: boolean, sizeMB: Record<'mac'|'windows'|'linux', number|null> }}
 */
const DESKTOP_RELEASE = {
  version: appVersion, // PLACEHOLDER: the app's version until a desktop release exists
  placeholder: true,
  sizeMB: { mac: null, windows: null, linux: null },
};
/**
 * The fixed address of a system's installer (decided on 7 December 2026): it never changes with a
 * release. The downloads Worker (desktop/downloads-worker) reads the latest*.yml that
 * desktop/scripts/publish-installers.mjs uploads with the installers and redirects to the latest one,
 * so a desktop release never needs the site to be rebuilt for its links.
 * @param {'mac'|'windows'|'linux'} s @returns {string}
 */
function installerUrl(s) {
  return `${DOWNLOADS}/desktop/latest/${s}`;
}

// --- The store pages of the mobile app (task 491): the one place for them -------------
/**
 * The addresses of the app in the stores, linked from the official badges (set on 10 December 2026): Google Play's
 * page of the package, the App Store's page of the app's Apple ID. The Apple ID also gives Safari's smart banner on
 * iPhone and iPad (`apple-itunes-app`, see APP_BANNER_PAGES).
 */
const APPLE_APP_ID = '6838812331';
const STORES = {
  placeholder: false,
  appStore: `https://apps.apple.com/app/id${APPLE_APP_ID}`,
  googlePlay: 'https://play.google.com/store/apps/details?id=app.benthicdivelog',
};
/** The pages about the mobile app, where Safari shows its banner to install Benthic; Benthic Desktop's pages have none. */
const APP_BANNER_PAGES = new Set(['home', 'compare', 'news', 'newsBenthic', 'newsPlus', 'help', 'compatible', 'privacy', 'terms', 'freeTerms']);

// --- Paddle checkout (tasks 486 and 541) -------------------------------------------------
/**
 * Benthic Desktop is sold through Paddle's inline checkout (Paddle Billing, Paddle.js v2), embedded
 * in our own purchase page (/desktop/buy, /fr/bureau/achat; task 541). The client-side token and
 * the price id come from the build's environment, never from this file:
 *   PADDLE_CLIENT_TOKEN  the client-side token (Paddle > Developer tools > Authentication)
 *   PADDLE_PRICE_ID      the price of Benthic Desktop (pri_…)
 *   PADDLE_ENVIRONMENT   sandbox (the default) or production
 * Without them, « Acheter Benthic Desktop » leads to the download page and the build warns.
 */
const PADDLE = {
  token: process.env.PADDLE_CLIENT_TOKEN || '',
  priceId: process.env.PADDLE_PRICE_ID || '',
  environment: process.env.PADDLE_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
};
const paddleReady = Boolean(PADDLE.token && PADDLE.priceId);
/**
 * How the purchase page opens Paddle's inline checkout (Paddle.Checkout.open, `settings`).
 * Multi-page: the contact details first, then the payment, so the buyer sees the taxes and the
 * total in our summary before typing a card. The inline checkout draws only its form: the order
 * summary is ours (buyBody). The frame takes the column's width (500 px on a computer, the
 * content's width on a phone, never under Paddle's 286 px minimum) and Paddle sizes its height
 * to its content; 450 is Paddle's recommended starting height.
 */
const PADDLE_CHECKOUT_SETTINGS = {
  displayMode: 'inline',
  variant: 'multi-page',
  frameTarget: 'bc-buy-paddle',
  frameInitialHeight: '450',
  frameStyle: 'width: 100%; min-width: 286px; background-color: transparent; border: none;',
  theme: 'light',
};
/**
 * The look of Paddle's checkout (task 541, point 7): the values Christian writes to Paddle's
 * checkout styling (dashboard: Checkout > Checkout settings > Styling, or the same settings
 * through Paddle's API), kept here so that they stay in the repository. Nothing reads this
 * object at run time: Paddle applies its stored styling to the frame. Light theme only (the
 * site has no dark mode). The colours are the site's (--bc-* in site/site.css).
 */
const PADDLE_STYLING = {
  // As set in the Sandbox on 7 December 2026 (and to set again in the live account: docs/paddle-go-live.md).
  theme: 'light',
  overall: { maxWidth: '500px' },
  font: { family: 'Lato (Paddle does not offer Source Sans 3)', fontSize: '16px' },
  primaryButton: { height: '48px', borderRadius: '24px', background: '#1F2124', hoverBackground: '#4A4D52', text: '#FFFFFF', hoverText: '#FFFFFF' },
  secondaryButton: { height: '48px', borderRadius: '24px', border: '#75787C', hoverBorder: '#1F2124', hoverText: '#1F2124', fontSize: '16px' },
  label: { position: 'top', fontSize: '14px', color: '#4A4D52' },
  field: { height: '48px', borderRadius: '8px', border: '#75787C', shadow: 'none', fontSize: '16px' },
  focus: { color: '#1F5C99', shadow: '#D4E2F2' },
  paymentMethodSelector: { color: '#1F5C99' },
  messages: { fontSize: '14px', borderRadius: '8px' },
};

// --- Links that open the app (decided on 13 November 2026) -----------------------
/** The Android package and the iOS bundle identifier of the app. */
const ANDROID_PACKAGE = 'app.benthicdivelog';
const IOS_BUNDLE_ID = 'app.benthicdivelog';
/** SHA-256 fingerprints of the certificates that sign the Android app: the debug key now. */
const DEBUG_FINGERPRINT = '7D:01:A3:29:6D:F9:18:27:45:48:41:A1:40:DC:49:A2:AB:11:AE:00:09:11:F9:F5:1F:94:D5:17:D6:4E:8A:90';
/**
 * RELEASE KEY: add here the SHA-256 fingerprint of the key that signs the published app
 * (keytool -list -v -keystore <release keystore>; with Google Play App Signing, the
 * "App signing key certificate" of the Play Console, Setup > App signing). Until it is
 * there, only builds signed with the debug key open https links in the app.
 * @type {string[]}
 */
const RELEASE_FINGERPRINTS = [
  // Google Play's app signing key (Play Console, Test and release > App integrity > App signing), 12 December 2026:
  // it signs the app installed from Google Play.
  'B0:B7:3F:6A:19:47:6E:69:DC:13:58:65:86:B5:CD:9C:E5:7C:B0:74:3F:F7:D7:44:47:FE:09:3C:A7:55:A3:5F',
  // The upload key (benthic-upload.jks): it signs the APK of the GitHub releases and the one installed with adb.
  '2D:83:3B:E3:B0:DF:95:24:FB:9E:28:0C:F4:85:9D:AE:DC:36:9A:26:AA:E6:72:D9:54:DD:B4:67:5B:D2:09:AA',
];
/**
 * The Apple Team ID, ten characters (developer.apple.com > Membership).
 */
const APPLE_TEAM_ID = 'Q9555WKT28';
/** The paths of the app's https links: the app's intent filters and Associated Domains cover them. */
const APP_PATHS = ['/dives/at/*', '/sites/*', '/plan/*', '/plans/*', '/tools/*', '/statistics/*'];

/** A non-breaking space (docs/ui-writing.md, section 8: never between a number and its unit). */
const NB = ' ';

/**
 * Typography of every text of a language, applied once to its texts: a « · » separator never
 * starts a line, a number keeps its unit; in French, a non-breaking space before « : ? ! ; » and
 * « $ % », and inside « ». Functions are wrapped so that what they return is treated too.
 * @template T @param {T} texts @param {boolean} french @returns {T}
 */
function typeset(texts, french) {
  /** @param {string} s */
  const fix = (s) => {
    let t = s.replace(/ · /g, `${NB}· `).replace(/(\d) (m|min|Mo|Go|MB|GB|jours|days)\b/g, `$1${NB}$2`);
    if (french) t = t.replace(/ ([:?!;»$%])/g, `${NB}$1`).replace(/« /g, `«${NB}`).replace(/N° /g, `N°${NB}`).replace(/n° /g, `n°${NB}`);
    return t;
  };
  /** @param {any} v @returns {any} */
  const walk = (v) => {
    if (typeof v === 'string') return fix(v);
    if (typeof v === 'function') return (/** @type {any[]} */ ...a) => walk(v(...a));
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(texts);
}

/**
 * The rows of the comparison table (task 491, docs/mockups/site-comparer.dc.html), exactly as
 * the mock-up draws them; the names are the app's « Tout ce qui est inclus » (task 488). A
 * cell is true (included), false (not included) or the key of a short text.
 * Columns: Benthic, Benthic Desktop, Benthic+. Each group restarts the stripes on a white row (task 2026-12-29-690,
 * which ended the grey first rows of 15 December 2026).
 */
const COMPARE_GROUPS = [
  {
    key: 'logbook',
    icon: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h11 M9 8h6',
    rows: [
      ['logbook', true, true, true],
      // Task 2026-12-29-690: the trip page and the species catalogue, Benthic+ only.
      ['tripSheet', false, false, true],
      ['species', false, false, true],
      ['download', true, true, true],
      ['import', true, true, true],
      ['health', false, false, true],
      // Task 2026-12-29-690: noted dives merged with downloaded ones, in every offer.
      ['merge', true, true, true],
      ['export', true, true, true],
      ['gauge', false, false, true],
    ],
  },
  {
    key: 'plan',
    icon: 'M4 19V5 M4 19h16 M8 15l3-4 3 2 5-6',
    rows: [
      ['planner', true, true, true],
      ['gasTools', true, true, true],
      ['statistics', true, true, true],
    ],
  },
  {
    key: 'sites',
    icon: 'M12 21s-6-5.6-6-10a6 6 0 0 1 12 0c0 4.4-6 10-6 10z M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
    rows: [
      ['siteMap', true, true, true],
      ['worldMap', false, false, true],
    ],
  },
  {
    key: 'devices',
    icon: 'M3 6h12v9H3z M7 18h4 M17 8h4v11h-4z',
    rows: [
      ['onDevice', true, 'onComputer', true],
      ['sync', false, false, true],
      ['anywhere', false, true, false],
      ['history', false, 'withGit', true],
      ['encrypted', false, false, true],
      ['desktopApp', 'withBureau', true, true],
      ['media', false, false, 'tenGB'],
    ],
  },
  {
    key: 'gear',
    icon: 'M8 3h8 M9 3v3a5 5 0 0 0-3 4.6V19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8.4A5 5 0 0 0 15 6V3 M10 13h4',
    rows: [
      ['inventory', false, false, true],
      ['kits', false, false, true],
      ['otherGear', false, false, true],
      ['reminders', false, false, true],
      // Task 2026-12-29-690: the diver profile, Benthic+ only.
      ['diverProfile', false, false, true],
      ['certifications', false, false, true],
      ['profile', false, false, true],
      // Task 2026-12-06-527: the trips of the profile, a Benthic+ feature.
      ['trips', false, false, true],
      ['gasAnalyses', false, false, true],
    ],
  },
  {
    key: 'buddies',
    icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M3 20a6 6 0 0 1 12 0 M16 11a3 3 0 1 0 0-6 M18 20a5 5 0 0 0-3-4.6',
    rows: [
      // Task 2026-12-18-627: a buddy's signature is Benthic+ only, by QR code or by hand.
      ['validation', false, false, 'qrOrHand'],
    ],
  },
];

/** The languages of the site. To add one: its texts here, and its files in the app. */
const languages = {
  en: typeset(
    {
      locale: 'en-US',
      name: 'English',
      languageLabel: 'Language',
      nav: { desktop: 'Benthic Desktop', plus: 'Benthic+', news: 'What’s new', help: 'Help' },
      consent: { title: 'Cookies', text: 'With your consent, this site uses Google Analytics cookies to see which pages are visited. The Benthic app itself measures nothing.', policy: 'Privacy policy', no: 'Decline', yes: 'Accept' },
      footer: { privacy: 'Privacy policy', terms: 'Benthic+ terms of use', freeTerms: 'Free version terms of use', saleTerms: 'Terms of sale', source: 'Source code', write: 'Write to us' },
      badges: { appStore: 'Download on the App Store', googlePlay: 'Get it on Google Play' },
      price: { plus: '$12.99 US', plusPer: 'a year (about $1 a month)', plusLife: 'or $49.99 US once, for life', bureau: '$29.99 US', once: 'once' },
      home: {
        title: 'Benthic: your dive log, on all your devices',
        description: 'A dive log for phones, tablets and computers: downloads from your dive computer, profiles, statistics and a map of your sites.',
        heading: 'The dive log app for all your devices.',
        sub: 'A free scuba dive log app for iPhone and Android. Your dives go from your dive computer to your digital dive log in one move: profiles, statistics and a map of your sites.',
        desktopButton: 'Benthic Desktop for computers',
        shotAlt: 'The Benthic dive log app on an Android tablet: the logbook and the details of a dive',
        choose: 'Choose your dive log',
        chooseSub: 'The app is free on phones and tablets. Pay only for what you want on top.',
        compareLink: 'Compare Benthic and Benthic+',
        free: 'Free',
        freeItems: ['Phone and tablet, Android and iPhone', 'Downloads from your dive computer', 'Planner, gas tools and statistics', 'Your logbook, kept on the device'],
        mostComplete: 'The most complete',
        plusItems: ['All of Benthic, plus the desktop app', 'Sync between devices and automatic backup', 'Equipment, services and certifications', 'Service notifications'],
        bureauItems: ['The desktop app: Windows, macOS and Linux', 'Your logbook, saved where you want', 'Logbook export and import', 'No subscription'],
        discover: 'Discover Benthic Desktop',
      },
      desktop: {
        title: 'Benthic Desktop: your dive log on your computer',
        description: 'Benthic Desktop, the dive log for Windows, macOS and Linux: $29.99 US once, no subscription.',
        badge: 'Benthic Desktop',
        heading: 'Your dive log, full size, on your computer.',
        sub: 'Download your dives, compare your profiles and plan on a big screen. Save your logbook where you want, for example in your Dropbox or OneDrive folder, with no subscription.',
        priceLine: 'once, no subscription',
        items: ['The Benthic app on your computers: Windows, macOS and Linux', 'Your logbook, saved where you want', 'Downloads from your dive computer, planner, statistics', `Import from ${IMPORT_FORMAT_COUNT} logbook formats, export to UDDF, Subsurface, CSV and PDF`],
        buy: 'Buy Benthic Desktop',
        secure: ['Secure payment by Paddle.', 'Your account is created with the purchase.'],
        havePlus: 'Already have Benthic+?',
        havePlusText: 'The desktop app is included. Download it and sign in with the email of your subscription.',
        tryFirst: 'Want to try it first?',
        tryFirstText: 'Download the app and explore it with a sample logbook, no account needed.',
        downloadLink: 'Download the desktop app',
        systems: 'Systems',
        systemItems: ['Windows 10 or later', 'macOS 12 or later', 'Linux (AppImage)'],
        heroPriceLine: 'one-time, no subscription',
        heroPlus: 'Have Benthic+? Download the desktop app',
        shotAlt: 'Benthic Desktop on Windows: the logbook and the details of a dive',
        questions: 'Questions',
        faq: [
          ['Benthic Desktop or Benthic+?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Benthic Desktop is a one-time purchase for the computer: you open and save your logbook yourself. Benthic+ is a subscription that syncs it on its own across all your devices, phone included, and offers more features. ${compare('Compare the plans')}`],
          ['Where can I save my logbook?', 'Wherever you want: in a .benthic file on your computer, for example in your Dropbox or OneDrive folder, in a git repository or on a WebDAV server. Save with File › Save (Ctrl+S, or ⌘S on a Mac).'],
          ['Can I install it on several computers?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Yes, on all your computers, with no limit: sign in with the email of your purchase. <strong>No automatic sync:</strong> save on one computer, open on the other. If the logbook has changed in the meantime, Benthic warns you. For one logbook on all your devices, choose ${compare('Benthic+')}.`],
          ['Is my dive computer compatible?', (/** @type {string} */ link) => `Benthic Desktop reads most dive computers, over Bluetooth, thanks to the libdivecomputer library. Look for yours in the ${link}.`],
        ],
        compatibleLink: 'list of compatible dive computers',
      },
      buy: {
        title: 'Buy Benthic Desktop',
        description: 'Buy Benthic Desktop: a one-time purchase, no subscription, for Windows, macOS and Linux.',
        eyebrow: 'Benthic Desktop',
        heading: 'Buy Benthic Desktop',
        lead: 'One-time purchase, no subscription. Windows, macOS and Linux.',
        step1: ['Step 1 of 2', 'Your details'],
        step2: ['Step 2 of 2', 'Payment'],
        loading: 'Loading the payment form…',
        summary: 'Your order',
        productSub: 'One-time purchase · no subscription',
        items: ['Windows, macOS and Linux', 'On all your computers', 'Your logbook, saved where you want'],
        price: 'Price',
        taxes: 'Taxes',
        total: 'Total',
        taxesPending: 'Calculated at the next step',
        plusTaxes: (/** @type {string} */ p) => `${p} + taxes`,
        converted: 'Price converted to your currency for your country.',
        show: 'Details',
        hide: 'Hide',
        trustPaddle: 'Secure payment by Paddle, our reseller. Your card is never sent to Benthic.',
        trustAccount: 'Your account is created with the purchase: sign in to the app with this email.',
        trustTerms: 'Terms of sale and refund',
        errorTitle: 'The payment form doesn’t show',
        errorText: 'A content blocker or the internet connection may be stopping it. Turn off the blocker for this site, check the connection, then try again.',
        retry: 'Try again',
      },
      thanks: {
        title: 'Thank you: Benthic Desktop is yours',
        description: 'Download Benthic Desktop and sign in with the email of your purchase.',
        heading: 'Thank you! Benthic Desktop is yours.',
        receipt: (email) => `Your receipt and these links are also in your email, at ${email}.`,
        step1: 'Download the app',
        step2: 'Install it and open Benthic',
        install: { mac: 'On macOS, drag Benthic to Applications.', windows: 'On Windows, open the downloaded file and follow the installer.', linux: 'On Linux, make the downloaded file executable, then open it.' },
        step3: 'Tap “Sign in” with this address',
        step3NoEmail: 'Tap “Sign in” with the email of your purchase',
        code: 'You will get a code by email. No password to remember.',
        problem: (write) => `A problem? ${write}.`,
        others: (a, b) => `Download for ${a} or ${b}`,
        order: (n) => `Order no. ${n}`,
      },
      compare: {
        title: 'Benthic, Benthic Desktop or Benthic+: compare',
        description: 'The free Benthic app, Benthic Desktop for computers and the Benthic+ subscription, feature by feature.',
        heading: 'Compare the Benthic dive log apps',
        sub: 'The mobile app is free, and stays free for good. Benthic Desktop puts it on your computer, with no subscription. Benthic+ adds everything that needs our servers: sync, backup, your equipment and sharing.',
        free: 'Free',
        freeText: 'The full logbook, the planner and the tools, on phone and tablet.',
        bureauText: 'The desktop app, with no subscription. Windows, macOS and Linux; save your logbook where you want.',
        buy: 'Buy Benthic Desktop',
        buyNote: 'Secure payment by Paddle · No subscription',
        mostComplete: 'The most complete',
        plusText: 'All of Benthic, plus sync on all your devices, backup, your equipment and the desktop app.',
        plusNote: 'Install the app, then subscribe from Account.',
        all: 'All features',
        included: 'Included',
        notIncluded: 'Not included',
        groups: { logbook: 'The logbook', plan: 'Plan and analyze', sites: 'Sites and maps', devices: 'Your devices', gear: 'Equipment and diver', buddies: 'Buddies' },
        rows: {
          logbook: 'Logbook, trips, search and filter',
          tripSheet: 'Full trip page: cover, dive centre, documents, memories',
          species: `Wildlife: over ${SPECIES_COUNT.toLocaleString('en-US')} aquatic species, with photo and description`,
          download: 'Downloads from your dive computer (Bluetooth)',
          import: `Logbook import: ${IMPORT_FORMAT_COUNT} formats, including Subsurface, UDDF, FIT and CSV`,
          health: 'Import from Apple Health and Garmin Connect',
          merge: 'Merge dives noted by hand with downloaded dives',
          export: 'Export, PDF sheet and QR code',
          gauge: 'Pressure gauge reading by photo',
          planner: 'Full dive planner: decompression, multiple gases, rebreather',
          gasTools: 'Gas tools: EAD, MOD, best mix, blender, desaturation and wait before flying',
          statistics: 'Statistics and heat map',
          siteMap: 'Your sites on a map',
          worldMap: 'World map of dive sites',
          onDevice: 'Logbook kept on the device',
          sync: 'Sync between devices and automatic backup',
          anywhere: 'Logbook saved where you want (file, git repository, WebDAV)',
          history: 'Version history and restore',
          encrypted: 'End-to-end encrypted information',
          desktopApp: 'Desktop app: Windows, macOS and Linux',
          media: 'Photos and videos kept online',
          inventory: 'Equipment inventory and services',
          kits: 'Equipment kits',
          otherGear: 'Undergarment and other equipment',
          reminders: 'Service reminders',
          diverProfile: 'Diver profile',
          certifications: 'Certifications and documents',
          profile: 'Emergency card',
          trips: 'Trips',
          gasAnalyses: 'Gas analyses',
          validation: 'Signed by a dive buddy',
        },
        cells: { onComputer: 'On the computer', withBureau: 'With Benthic Desktop', withGit: 'With a git repository', tenGB: '10 GB', qrOrHand: 'QR code or handwritten signature' },
        tryTitle: 'A Subsurface alternative, free on mobile',
        tryText: 'Benthic imports your Subsurface logbook (.ssrf, .xml) and exports to its format. Its dive core comes from the open-source code of Subsurface. Benthic is not affiliated with the Subsurface project.',
      },
      // « Quoi de neuf ? » and the three release-notes pages (task 2026-12-14-600); the notes are in app/src/release-notes.js.
      news: {
        title: 'What’s new in Benthic',
        description: 'What changed in the latest version of Benthic, Benthic+ and Benthic Desktop.',
        sub: 'What changed in the latest version of each offer. Choose yours.',
        version: (v) => `Version ${v}`,
        offers: { newsBenthic: 'Free, for phone and tablet', newsPlus: 'The subscription: your logbook on all your devices', newsBureau: 'The app for Windows, macOS and Linux' },
        all: 'See everything new',
        older: (link) => `Older versions are in the ${link}, on GitHub.`,
        olderLink: 'changelog',
        heading: (name) => `What’s new in ${name}`,
        subs: { newsBenthic: (v) => `What changed in version ${v} of the app for phone and tablet.`, newsPlus: (v) => `What changed in version ${v}, on all your devices.`, newsBureau: (v) => `What changed in version ${v}.` },
        buttons: { newsBenthic: 'Discover Benthic', newsPlus: 'Discover Benthic+', newsBureau: 'Download Benthic Desktop' },
        previous: 'What’s new in earlier versions',
      },
      download: {
        title: 'Download Benthic Desktop',
        description: 'The installers of Benthic Desktop for macOS, Windows and Linux.',
        heading: 'Download Benthic Desktop',
        version: (v) => `Benthic Desktop · Version ${v}`,
        anySystem: 'For Windows, macOS and Linux.',
        onComputer: 'Open this page on your computer to install the app.',
        appImage: 'An AppImage file',
        sub: (installer) => `${installer}. Download the app, then sign in with your purchase or your Benthic+ subscription, or try it with a sample logbook.`,
        buttonFor: (s) => `Download for ${s}`,
        otherSystems: (links) => `Other systems: ${links}`,
        news: (v) => `What’s new in version ${v}`,
        forYou: 'For your computer',
        for: (s) => `Benthic Desktop for ${s}`,
        button: 'Download',
        mb: 'MB',
        requirement: { mac: 'macOS 12 or later', windows: 'Windows 10 or later', linux: 'AppImage' },
        afterTitle: 'After installing',
        steps: [
          ['Install Benthic', 'Open the downloaded file and follow the installation steps.'],
          ['Sign in', 'Open Benthic and tap “Sign in” with the email of your purchase or of your Benthic+ subscription.'],
          ['Enter the code', 'Benthic sends you a code by email. Enter it: your logbook is ready.'],
        ],
        noPlan: (desktop, mail) => `No plan yet? ${desktop}, or open the app and try it with a sample logbook. A question? ${mail}`,
        discover: 'Discover Benthic Desktop',
      },
      help: {
        title: 'Help: Benthic',
        description: 'Answers to the most frequent questions about Benthic, Benthic Desktop and Benthic+.',
        heading: 'Help',
        sub: 'Answers to the most frequent questions about Benthic, Benthic Desktop and Benthic+.',
        topics: [
          { id: 'getting-started', title: 'Getting started', text: 'Install the app, sign in, try the sample logbook.', faq: [
            ['How do I start?', 'Install Benthic from Google Play or the App Store, then create a logbook or import yours. On a computer, download the desktop app.'],
            ['Can I try it without an account?', 'Yes. Open the app and choose “Try with a sample logbook”. Nothing is kept.'],
            ['How do I sign in?', 'Tap “Sign in” and enter your email. You receive a code; no password to remember.'],
          ] },
          { id: 'logbook', title: 'Your logbook', text: 'Import, export, download your dives.', faq: [
            ['Which dive computers are supported?', (/** @type {(text: string, id: string) => string} */ link) => `Most models that connect over Bluetooth. Benthic uses the libdivecomputer library. ${link('See the list of compatible dive computers', 'dive-computers')}.`],
            ['How do I import my old logbook?', (/** @type {(text: string, id: string) => string} */ link) => `Open “Import a logbook”: Benthic reads ${IMPORT_FORMAT_COUNT} formats, including Subsurface, UDDF, FIT and CSV, as well as your divelogs.de account. ${link('See the list of formats', 'formats')}.`],
            ['How do I keep a copy of my logbook?', `Export it to a Benthic file (.benthic): the whole logbook, with your equipment, profile and settings. With a Benthic+ subscription, the backup is automatic. The format is open: <a href="${FORMAT_SPEC}">read the specification</a>.`],
          ] },
          { id: 'desktop', title: 'Benthic Desktop', text: 'Activate the desktop app, change computers.', faq: [
            ['How do I activate Benthic Desktop?', 'Open the desktop app and tap “Sign in” with the email of your purchase.'],
            ['How do I move my logbook from one computer to another?', 'Save it in a folder that both computers can see (for example Dropbox or OneDrive), in a git repository or on a WebDAV server, then open it on the other computer with File › Open.'],
            ['Do I need the Internet?', 'To activate the app, then at least once every 30 days.'],
          ] },
          { id: 'benthic-plus', title: 'Benthic+', text: 'Subscribe, manage or cancel the subscription.', faq: [
            ['Which plan should I choose?', (/** @type {(text: string, id: string, page?: string) => string} */ link) => `Benthic is free. Benthic Desktop, the desktop app, is a one-time purchase. Benthic+ is a subscription that also includes the desktop app; it also comes for life, in a single payment. ${link('Compare the plans', '', 'compare')}.`],
            ['How do I subscribe?', 'In the app, open Account then “Discover Benthic+”. Payment goes through Google Play or the App Store.'],
            ['How do I cancel my subscription?', 'In the subscriptions of Google Play or the App Store, with the account that paid.'],
            ['What does “Benthic+ for life” mean?', 'A single payment of $49.99 US, in Google Play or the App Store, for Benthic+ with no end date, for as long as the Benthic service runs. The same features as the yearly subscription. Nothing to renew, nothing to cancel. If the service ever had to stop, we would tell you at least 90 days ahead, so you can export your logbook and your data.'],
            ['What happens to my data if I stop?', 'Your logbook stays on your devices. Your Benthic+ data stays available read-only for 30 days; export it before then.'],
          ] },
        ],
        webdav: {
          title: 'Where to find the WebDAV address',
          items: [
            ['Nextcloud', 'In Files, open the settings and copy the address of the WebDAV section. Use an app password rather than your own.'],
            ['ownCloud', 'The address of your ownCloud, followed by <code>/remote.php/webdav</code>.'],
            ['kDrive (Infomaniak)', '<code>https://123456.connect.kdrive.infomaniak.com</code>: replace 123456 with the number that follows “/drive/” in the address of your kDrive in the browser. WebDAV is not included in every plan.'],
            ['Koofr', '<code>https://app.koofr.net/dav/Koofr</code>, with your email and an application-specific password, created in your account’s preferences.'],
            ['pCloud', '<code>https://webdav.pcloud.com</code> for an account in the United States, <code>https://ewebdav.pcloud.com</code> for an account in Europe.'],
            ['Synology NAS', 'The address of your NAS, with <code>https://</code> in front and <code>:5006</code> after it. First turn on HTTPS in the WebDAV Server package.'],
            ['Another provider', 'Search for “WebDAV” in its help.'],
          ],
        },
        notFound: 'Can’t find your answer?',
        notFoundText: 'Write to us: a person answers you, not a robot.',
      },
      compatible: {
        title: 'Compatibility: dive computers and file formats',
        description: 'The dive computers and the files Benthic and Benthic Desktop can read and write.',
        heading: 'Compatible dive computers',
        sub: 'Download your dive computer to your phone, tablet or computer: Shearwater, Suunto, Mares, Scubapro, Cressi and more, over Bluetooth. Benthic also imports the files of other dive logs.',
        computers: 'Dive computers',
        computersId: 'dive-computers',
        intro: (n, m) => `The Benthic dive log app downloads your dives from ${n} models of ${m} brands, by Bluetooth.`,
        formats: 'File formats',
        formatsId: 'formats',
        formatsLead: 'Switch dive log apps without losing anything: Benthic imports Subsurface (.ssrf, .xml), UDDF, Garmin FIT, Shearwater Cloud, Suunto and CSV files, and writes open formats.',
        import: 'Import',
        formatCount: (n) => `${n} formats`,
        importWhere: 'In the app: “Import a logbook”.',
        export: 'Export',
        exportWhere: 'In the app: “Export”, from the logbook or a selection of dives.',
        exportWhole: 'The whole logbook',
        formatSpec: 'Open format: read the specification',
        exportDives: 'Dives',
        exportElsewhere: 'Elsewhere in the app',
        exportOthers: [
          ['A dive site', 'Its position, for a map or a GPS', ['.gpx']],
          ['Equipment', 'Inventory to print or for a spreadsheet', ['.pdf', '.csv']],
        ],
        online: 'online',
        search: 'Search your model, e.g. Perdix',
        searchShort: 'Search your model',
        brands: 'Brands',
        models: (n) => `${n} models`,
        more: (n) => (n === 1 ? 'Show 1 more model' : `Show ${n} more models`),
        others: 'Other brands',
        othersId: 'other-brands',
        none: 'No model matches.',
      },
      onThisPage: 'On this page',
      stopLabel: '5 m stop',
      privacy: {
        title: 'Benthic privacy policy',
        heading: 'Privacy policy',
        description: 'Which data the Benthic dive log uses, where it goes and how to erase it.',
      },
      terms: {
        title: 'Benthic+ terms of use',
        heading: 'Benthic+ terms of use',
        description: 'The terms of the Benthic+ subscription: your logbook, your encrypted data and the shared map of dive sites.',
      },
      freeTerms: {
        title: 'Terms of use of the free version',
        heading: 'Terms of use of the free version',
        description: 'The terms of the free version of Benthic: free software, your logbook stays with you, what goes to Benthic, no warranty.',
      },
      saleTerms: {
        title: 'Benthic Desktop terms of sale',
        heading: 'Terms of sale',
        description: 'Buying Benthic Desktop: what you buy, the payment through Paddle and the 30-day refund.',
      },
      sourceLink: 'Source code',
      open: {
        title: 'Open in Benthic',
        heading: 'This link opens in the Benthic app',
        text: 'It leads to a dive, a site or a tool of a Benthic dive log. If Benthic is installed on this phone or tablet, open the link from there.',
        button: 'Open in the app',
        install: 'Benthic is not installed yet? It is a free dive log for phones and tablets; the source code is open.',
      },
    },
    false,
  ),
  fr: typeset(
    {
      locale: 'fr-CA',
      name: 'Français',
      languageLabel: 'Langue',
      nav: { desktop: 'Benthic Desktop', plus: 'Benthic+', news: 'Quoi de neuf ?', help: 'Aide' },
      consent: { title: 'Témoins', text: 'Avec votre accord, ce site utilise des témoins de Google Analytics pour savoir quelles pages sont consultées. L’app Benthic, elle, ne mesure rien.', policy: 'Politique de confidentialité', no: 'Refuser', yes: 'Accepter' },
      footer: { privacy: 'Politique de confidentialité', terms: 'Conditions d’utilisation de Benthic+', freeTerms: 'Conditions de la version gratuite', saleTerms: 'Conditions de vente', source: 'Code source', write: 'Nous écrire' },
      badges: { appStore: 'Télécharger dans l’App Store', googlePlay: 'Disponible sur Google Play' },
      price: { plus: '12,99 $ US', plusPer: 'par an (environ 1 $ par mois)', plusLife: 'ou 49,99 $ US une fois, à vie', bureau: '29,99 $ US', once: 'une fois' },
      home: {
        title: 'Benthic : votre carnet de plongée, sur tous vos appareils',
        description: 'Un carnet de plongée pour téléphone, tablette et ordinateur : téléchargement depuis votre ordinateur de plongée, profils, statistiques et carte de vos sites.',
        heading: 'L’application carnet de plongée, sur tous vos appareils.',
        sub: 'Un carnet de plongée numérique gratuit pour iPhone et Android. Vos plongées passent de votre ordinateur de plongée à votre carnet en un geste : profils, statistiques et carte de vos sites.',
        desktopButton: 'Benthic Desktop pour ordinateur',
        shotAlt: 'L’app carnet de plongée Benthic sur une tablette Android : le carnet et le détail d’une plongée',
        choose: 'Choisissez votre carnet de plongée',
        chooseSub: 'L’app est gratuite sur téléphone et tablette. Payez seulement pour ce que vous voulez de plus.',
        compareLink: 'Comparer Benthic et Benthic+',
        free: 'Gratuit',
        freeItems: ['Téléphone et tablette, Android et iPhone', 'Téléchargement depuis votre ordinateur de plongée', 'Planificateur, outils de gaz et statistiques', 'Votre carnet, gardé sur l’appareil'],
        mostComplete: 'Le plus complet',
        plusItems: ['Tout Benthic, plus l’app de bureau', 'Synchro entre appareils et sauvegarde automatique', 'Équipement, entretiens et brevets', 'Notifications d’entretien'],
        bureauItems: ['L’app de bureau : Windows, macOS et Linux', 'Votre carnet, enregistré où vous voulez', 'Exportation et importation de carnets', 'Aucun abonnement'],
        discover: 'Découvrez Benthic Desktop',
      },
      desktop: {
        title: 'Benthic Desktop : votre carnet de plongée sur votre ordinateur',
        description: 'Benthic Desktop, le carnet de plongée pour Windows, macOS et Linux : 29,99 $ US une fois, sans abonnement.',
        badge: 'Benthic Desktop',
        heading: 'Votre carnet de plongée, en grand, sur votre ordinateur.',
        sub: 'Téléchargez vos plongées, comparez vos profils et planifiez sur un grand écran. Enregistrez votre carnet où vous voulez, par exemple dans votre dossier Dropbox ou OneDrive, sans abonnement.',
        priceLine: 'une fois, sans abonnement',
        items: ['L’app Benthic sur vos ordinateurs : Windows, macOS et Linux', 'Votre carnet, enregistré où vous voulez', 'Téléchargement depuis votre ordinateur de plongée, planificateur, statistiques', `Importation depuis ${IMPORT_FORMAT_COUNT} formats de carnets, exportation en UDDF, Subsurface, CSV et PDF`],
        buy: 'Acheter Benthic Desktop',
        secure: ['Paiement sécurisé par Paddle.', 'Votre compte est créé avec l’achat.'],
        havePlus: 'Vous avez déjà Benthic+ ?',
        havePlusText: 'L’app de bureau est incluse. Téléchargez-la et connectez-vous avec le courriel de votre abonnement.',
        tryFirst: 'Envie d’essayer d’abord ?',
        tryFirstText: 'Téléchargez l’app et explorez-la avec un carnet d’exemple, sans compte.',
        downloadLink: 'Télécharger l’app de bureau',
        systems: 'Systèmes',
        systemItems: ['Windows 10 ou plus récent', 'macOS 12 ou plus récent', 'Linux (AppImage)'],
        heroPriceLine: 'une fois, sans abonnement',
        heroPlus: 'Vous avez Benthic+ ? Téléchargez l’app de bureau',
        shotAlt: 'Benthic Desktop sur Windows : le carnet et le détail d’une plongée',
        questions: 'Questions',
        faq: [
          ['Benthic Desktop ou Benthic+ ?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Benthic Desktop est un achat unique pour l’ordinateur : vous ouvrez et enregistrez votre carnet vous-même. Benthic+ est un abonnement qui le synchronise tout seul sur tous vos appareils, téléphone compris, et offre plus de fonctions. ${compare('Comparer les offres')}`],
          ['Où puis-je enregistrer mon carnet ?', 'Où vous voulez : dans un fichier .benthic sur votre ordinateur, par exemple dans votre dossier Dropbox ou OneDrive, dans un dépôt git ou sur un serveur WebDAV. Enregistrez avec Fichier › Enregistrer (Ctrl+S, ou ⌘S sur Mac).'],
          ['Puis-je l’installer sur plusieurs ordinateurs ?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Oui, sur tous vos ordinateurs, sans limite : connectez-vous avec le courriel de votre achat. <strong>Pas de synchro automatique :</strong> enregistrez sur un ordinateur, ouvrez sur l’autre. Si le carnet a changé entre-temps, Benthic vous avertit. Pour un seul carnet sur tous vos appareils, prenez ${compare('Benthic+')}.`],
          ['Mon ordinateur de plongée est-il compatible ?', (/** @type {string} */ link) => `Benthic Desktop lit la plupart des ordinateurs de plongée, en Bluetooth, grâce à la bibliothèque libdivecomputer. Cherchez le vôtre dans la ${link}.`],
        ],
        compatibleLink: 'liste des ordinateurs compatibles',
      },
      buy: {
        title: 'Acheter Benthic Desktop',
        description: 'Achetez Benthic Desktop : achat unique, sans abonnement, pour Windows, macOS et Linux.',
        eyebrow: 'Benthic Desktop',
        heading: 'Acheter Benthic Desktop',
        lead: 'Achat unique, sans abonnement. Windows, macOS et Linux.',
        step1: ['Étape 1 sur 2', 'Vos coordonnées'],
        step2: ['Étape 2 sur 2', 'Paiement'],
        loading: 'Chargement du formulaire de paiement…',
        summary: 'Votre commande',
        productSub: 'Achat unique · sans abonnement',
        items: ['Windows, macOS et Linux', 'Sur tous vos ordinateurs', 'Votre carnet, enregistré où vous voulez'],
        price: 'Prix',
        taxes: 'Taxes',
        total: 'Total',
        taxesPending: 'Calculées à l’étape suivante',
        plusTaxes: (/** @type {string} */ p) => `${p} + taxes`,
        converted: 'Prix converti dans votre devise selon votre pays.',
        show: 'Détails',
        hide: 'Masquer',
        trustPaddle: 'Paiement sécurisé par Paddle, notre revendeur. Votre carte n’est jamais envoyée à Benthic.',
        trustAccount: 'Votre compte est créé avec l’achat : connectez-vous dans l’app avec ce courriel.',
        trustTerms: 'Conditions de vente et de remboursement',
        errorTitle: 'Le formulaire de paiement ne s’affiche pas',
        errorText: 'Un bloqueur de contenu ou la connexion Internet l’empêche peut-être. Désactivez le bloqueur pour ce site, vérifiez la connexion, puis réessayez.',
        retry: 'Réessayer',
      },
      thanks: {
        title: 'Merci : Benthic Desktop est à vous',
        description: 'Téléchargez Benthic Desktop et connectez-vous avec le courriel de votre achat.',
        heading: 'Merci ! Benthic Desktop est à vous.',
        receipt: (email) => `Votre reçu et ces liens sont aussi dans votre courriel, à ${email}.`,
        step1: 'Téléchargez l’app',
        step2: 'Installez-la et ouvrez Benthic',
        install: { mac: 'Sur macOS, glissez Benthic dans Applications.', windows: 'Sur Windows, ouvrez le fichier téléchargé et suivez l’installation.', linux: 'Sur Linux, rendez le fichier téléchargé exécutable, puis ouvrez-le.' },
        step3: 'Touchez « Se connecter » avec cette adresse',
        step3NoEmail: 'Touchez « Se connecter » avec le courriel de votre achat',
        code: 'Vous recevrez un code par courriel. Aucun mot de passe à retenir.',
        problem: (write) => `Un problème ? ${write}.`,
        others: (a, b) => `Télécharger pour ${a} ou ${b}`,
        order: (n) => `Commande n° ${n}`,
      },
      compare: {
        title: 'Benthic, Benthic Desktop ou Benthic+ : comparer',
        description: 'L’app Benthic gratuite, Benthic Desktop pour ordinateur et l’abonnement Benthic+, fonction par fonction.',
        heading: 'Comparer les carnets de plongée Benthic',
        sub: 'L’app mobile est gratuite, et le reste pour toujours. Benthic Desktop la met sur votre ordinateur, sans abonnement. Benthic+ ajoute tout ce qui demande nos serveurs : la synchro, la sauvegarde, votre équipement et le partage.',
        free: 'Gratuit',
        freeText: 'Le carnet complet, le planificateur et les outils, sur téléphone et tablette.',
        bureauText: 'L’app de bureau, sans abonnement. Windows, macOS et Linux ; enregistrez votre carnet où vous voulez.',
        buy: 'Acheter Benthic Desktop',
        buyNote: 'Paiement sécurisé par Paddle · Sans abonnement',
        mostComplete: 'Le plus complet',
        plusText: 'Tout Benthic, plus la synchro sur tous vos appareils, la sauvegarde, votre équipement et l’app de bureau.',
        plusNote: 'Installez l’app, puis abonnez-vous depuis Compte.',
        all: 'Toutes les fonctions',
        included: 'Inclus',
        notIncluded: 'Non inclus',
        groups: { logbook: 'Le carnet', plan: 'Planifier et analyser', sites: 'Sites et cartes', devices: 'Vos appareils', gear: 'Équipement et plongeur', buddies: 'Compagnons' },
        rows: {
          logbook: 'Carnet, voyages, recherche et filtre',
          tripSheet: 'Fiche de voyage complète : couverture, centre de plongée, documents, souvenirs',
          species: `Faune et flore : plus de ${SPECIES_COUNT.toLocaleString('fr-FR')} espèces aquatiques, avec photo et description`,
          download: 'Téléchargement depuis votre ordinateur de plongée (Bluetooth)',
          import: `Importation de carnets : ${IMPORT_FORMAT_COUNT} formats, dont Subsurface, UDDF, FIT et CSV`,
          health: 'Importation d’Apple Santé et de Garmin Connect',
          merge: 'Fusion des plongées notées à la main avec les plongées téléchargées',
          export: 'Exportation, fiche PDF et code QR',
          gauge: 'Lecture du manomètre par photo',
          planner: 'Planificateur de plongée complet : décompression, plusieurs gaz, recycleur',
          gasTools: 'Outils de gaz : EAD, MOD, meilleur mélange, mélangeur, désaturation et attente avant l’avion',
          statistics: 'Statistiques et carte de chaleur',
          siteMap: 'Vos sites sur une carte',
          worldMap: 'Carte mondiale des sites de plongée',
          onDevice: 'Carnet gardé sur l’appareil',
          sync: 'Synchro entre appareils et sauvegarde automatique',
          anywhere: 'Carnet enregistré où vous voulez (fichier, dépôt git, WebDAV)',
          history: 'Historique des versions et restauration',
          encrypted: 'Informations chiffrées de bout en bout',
          desktopApp: 'App de bureau : Windows, macOS et Linux',
          media: 'Photos et vidéos gardées en ligne',
          inventory: 'Inventaire de l’équipement et entretiens',
          kits: 'Kits d’équipement',
          otherGear: 'Sous-vêtement et autre équipement',
          reminders: 'Rappels d’entretien',
          diverProfile: 'Profil du plongeur',
          certifications: 'Brevets et documents',
          profile: 'Fiche d’urgence',
          trips: 'Voyages',
          gasAnalyses: 'Analyses de gaz',
          validation: 'Signature par un buddy de plongée',
        },
        cells: { onComputer: 'Sur l’ordinateur', withBureau: 'Avec Benthic Desktop', withGit: 'Avec un dépôt git', tenGB: '10 Go', qrOrHand: 'Code QR ou signature manuscrite' },
        tryTitle: 'Une alternative à Subsurface, gratuite sur mobile',
        tryText: 'Benthic importe votre carnet Subsurface (.ssrf, .xml) et exporte dans son format. Son moteur de plongée vient du code libre de Subsurface. Benthic n’est pas affilié au projet Subsurface.',
      },
      news: {
        title: 'Quoi de neuf dans Benthic',
        description: 'Ce qui a changé dans la dernière version de Benthic, de Benthic+ et de Benthic Desktop.',
        sub: 'Ce qui a changé dans la dernière version de chaque offre. Choisissez la vôtre.',
        version: (v) => `Version ${v}`,
        offers: { newsBenthic: 'Gratuit, pour téléphone et tablette', newsPlus: 'L’abonnement : votre carnet sur tous vos appareils', newsBureau: 'L’app pour Windows, macOS et Linux' },
        all: 'Toutes les nouveautés',
        older: (link) => `Les versions plus anciennes sont dans le ${link}, sur GitHub.`,
        olderLink: 'journal des modifications',
        heading: (name) => `Nouveautés de ${name}`,
        subs: { newsBenthic: (v) => `Ce qui a changé dans la version ${v} de l’app pour téléphone et tablette.`, newsPlus: (v) => `Ce qui a changé dans la version ${v}, sur tous vos appareils.`, newsBureau: (v) => `Ce qui a changé dans la version ${v}.` },
        buttons: { newsBenthic: 'Découvrez Benthic', newsPlus: 'Découvrez Benthic+', newsBureau: 'Téléchargez Benthic Desktop' },
        previous: 'Nouveautés des versions précédentes',
      },
      download: {
        title: 'Télécharger Benthic Desktop',
        description: 'Les installateurs de Benthic Desktop pour macOS, Windows et Linux.',
        heading: 'Télécharger Benthic Desktop',
        version: (v) => `Benthic Desktop · Version ${v}`,
        anySystem: 'Pour Windows, macOS et Linux.',
        onComputer: 'Ouvrez cette page sur votre ordinateur pour installer l’app.',
        appImage: 'Un fichier AppImage',
        sub: (installer) => `${installer}. Téléchargez l’app, puis connectez-vous avec votre achat ou votre abonnement Benthic+, ou essayez-la avec un carnet d’exemple.`,
        buttonFor: (s) => `Télécharger pour ${s}`,
        otherSystems: (links) => `Autres systèmes : ${links}`,
        news: (v) => `Nouveautés de la version ${v}`,
        forYou: 'Pour votre ordinateur',
        for: (s) => `Benthic Desktop pour ${s}`,
        button: 'Télécharger',
        mb: 'Mo',
        requirement: { mac: 'macOS 12 ou plus récent', windows: 'Windows 10 ou plus récent', linux: 'AppImage' },
        afterTitle: 'Après l’installation',
        steps: [
          ['Installez Benthic', 'Ouvrez le fichier téléchargé et suivez les étapes de l’installation.'],
          ['Connectez-vous', 'Ouvrez Benthic et touchez « Se connecter » avec l’adresse de votre achat ou de votre abonnement Benthic+.'],
          ['Entrez le code', 'Benthic vous envoie un code par courriel. Entrez-le : votre carnet est prêt.'],
        ],
        noPlan: (desktop, mail) => `Pas encore de forfait ? ${desktop}, ou ouvrez l’app et essayez-la avec un carnet d’exemple. Une question ? ${mail}`,
        discover: 'Découvrez Benthic Desktop',
      },
      help: {
        title: 'Aide : Benthic',
        description: 'Les réponses aux questions les plus fréquentes sur Benthic, Benthic Desktop et Benthic+.',
        heading: 'Aide',
        sub: 'Les réponses aux questions les plus fréquentes sur Benthic, Benthic Desktop et Benthic+.',
        topics: [
          { id: 'premiers-pas', title: 'Premiers pas', text: 'Installer l’app, se connecter, essayer le carnet d’exemple.', faq: [
            ['Comment commencer ?', 'Installez Benthic depuis Google Play ou l’App Store, puis créez un carnet ou importez le vôtre. Sur ordinateur, téléchargez l’app de bureau.'],
            ['Puis-je essayer sans compte ?', 'Oui. Ouvrez l’app et choisissez « Essayer avec un carnet d’exemple ». Rien n’est gardé.'],
            ['Comment me connecter ?', 'Touchez « Se connecter » et entrez votre courriel. Vous recevez un code ; aucun mot de passe à retenir.'],
          ] },
          { id: 'carnet', title: 'Votre carnet', text: 'Importer, exporter, télécharger vos plongées.', faq: [
            ['Quels ordinateurs de plongée sont pris en charge ?', (/** @type {(text: string) => string} */ link) => `La plupart des modèles qui se connectent en Bluetooth. Benthic utilise la bibliothèque libdivecomputer. ${link('Voir la liste des ordinateurs compatibles', 'ordinateurs')}.`],
            ['Comment importer mon ancien carnet ?', (/** @type {(text: string, id: string) => string} */ link) => `Ouvrez « Importer un carnet » : Benthic lit ${IMPORT_FORMAT_COUNT} formats, dont Subsurface, UDDF, FIT et CSV, ainsi que votre compte divelogs.de. ${link('Voir la liste des formats', 'formats')}.`],
            ['Comment garder une copie de mon carnet ?', `Exportez-le dans un fichier Benthic (.benthic) : tout le carnet, avec l’équipement, le profil et les réglages. Avec l’abonnement Benthic+, la sauvegarde est automatique. Le format est ouvert : <a href="${FORMAT_SPEC}">lire la spécification</a>.`],
          ] },
          { id: 'bureau', title: 'Benthic Desktop', text: 'Activer l’app de bureau, changer d’ordinateur.', faq: [
            ['Comment activer Benthic Desktop ?', 'Ouvrez l’app de bureau et touchez « Se connecter » avec le courriel de votre achat.'],
            ['Comment passer mon carnet d’un ordinateur à l’autre ?', 'Enregistrez-le dans un dossier que vos deux ordinateurs voient (par exemple Dropbox ou OneDrive), dans un dépôt git ou sur un serveur WebDAV, puis ouvrez-le sur l’autre ordinateur avec Fichier › Ouvrir.'],
            ['Ai-je besoin d’Internet ?', 'Pour activer l’app, puis au moins une fois tous les 30 jours.'],
          ] },
          { id: 'benthic-plus', title: 'Benthic+', text: 'S’abonner, gérer ou annuler l’abonnement.', faq: [
            ['Quelle offre choisir ?', (/** @type {(text: string, id: string, page?: string) => string} */ link) => `Benthic est gratuit. Benthic Desktop, l’app de bureau, s’achète une fois. Benthic+ est un abonnement qui inclut aussi l’app de bureau ; il existe aussi à vie, en un seul paiement. ${link('Comparer les offres', '', 'compare')}.`],
            ['Comment m’abonner ?', 'Dans l’app, ouvrez Compte puis « Découvrir Benthic+ ». Le paiement passe par Google Play ou l’App Store.'],
            ['Comment annuler mon abonnement ?', 'Dans les abonnements de Google Play ou de l’App Store, avec le compte qui a payé.'],
            ['Que veut dire « Benthic+ à vie » ?', 'Un seul paiement de 49,99 $ US, dans Google Play ou l’App Store, pour Benthic+ sans date de fin, aussi longtemps que le service Benthic existe. Les mêmes fonctions que l’abonnement annuel. Rien à renouveler, rien à annuler. Si le service devait un jour s’arrêter, nous vous préviendrons au moins 90 jours à l’avance, pour que vous puissiez exporter votre carnet et vos données.'],
            ['Que deviennent mes données si j’arrête ?', 'Votre carnet reste sur vos appareils. Les données de Benthic+ restent accessibles en lecture seule pendant 30 jours ; exportez-les avant.'],
          ] },
        ],
        webdav: {
          title: 'Où trouver l’adresse WebDAV',
          items: [
            ['Nextcloud', 'Dans Fichiers, ouvrez les paramètres et copiez l’adresse de la section WebDAV. Utilisez un mot de passe d’application plutôt que le vôtre.'],
            ['ownCloud', 'L’adresse de votre ownCloud, suivie de <code>/remote.php/webdav</code>.'],
            ['kDrive (Infomaniak)', '<code>https://123456.connect.kdrive.infomaniak.com</code> : remplacez 123456 par le nombre qui suit « /drive/ » dans l’adresse de votre kDrive, dans le navigateur. WebDAV n’est pas compris dans tous les forfaits.'],
            ['Koofr', '<code>https://app.koofr.net/dav/Koofr</code>, avec votre courriel et un mot de passe d’application, créé dans les préférences de votre compte.'],
            ['pCloud', '<code>https://webdav.pcloud.com</code> pour un compte aux États-Unis, <code>https://ewebdav.pcloud.com</code> pour un compte en Europe.'],
            ['NAS Synology', 'L’adresse de votre NAS, précédée de <code>https://</code> et suivie de <code>:5006</code>. Activez d’abord HTTPS dans le paquet WebDAV Server.'],
            ['Autre hébergeur', 'Cherchez « WebDAV » dans son aide.'],
          ],
        },
        notFound: 'Vous ne trouvez pas votre réponse ?',
        notFoundText: 'Écrivez-nous : une personne vous répond, pas un robot.',
      },
      compatible: {
        title: 'Compatibilité : ordinateurs de plongée et formats de fichiers',
        description: 'Les ordinateurs de plongée et les fichiers que Benthic et Benthic Desktop savent lire et écrire.',
        heading: 'Ordinateurs de plongée compatibles',
        sub: 'Téléchargez les plongées de votre ordinateur de plongée sur téléphone, tablette ou ordinateur : Shearwater, Suunto, Mares, Scubapro, Cressi et bien d’autres, en Bluetooth. Benthic importe aussi les fichiers des autres carnets de plongée.',
        computers: 'Ordinateurs de plongée',
        computersId: 'ordinateurs',
        intro: (n, m) => `Le carnet de plongée Benthic télécharge vos plongées depuis ${n} modèles de ${m} marques, en Bluetooth.`,
        formats: 'Formats de fichiers',
        formatsId: 'formats',
        formatsLead: 'Changez de carnet de plongée sans rien perdre : Benthic importe les fichiers Subsurface (.ssrf, .xml), UDDF, Garmin FIT, Shearwater Cloud, Suunto et CSV, et écrit dans des formats ouverts.',
        import: 'Importer',
        formatCount: (n) => `${n} formats`,
        importWhere: 'Dans l’app : « Importer un carnet ».',
        export: 'Exporter',
        exportWhere: 'Dans l’app : « Exporter », depuis le carnet ou une sélection de plongées.',
        exportWhole: 'Tout le carnet',
        formatSpec: 'Format ouvert : lire la spécification',
        exportDives: 'Des plongées',
        exportElsewhere: 'Ailleurs dans l’app',
        exportOthers: [
          ['Un site de plongée', 'Sa position, pour une carte ou un GPS', ['.gpx']],
          ['L’équipement', 'Inventaire à imprimer ou pour un tableur', ['.pdf', '.csv']],
        ],
        online: 'en ligne',
        search: 'Cherchez votre modèle, par exemple Perdix',
        searchShort: 'Cherchez votre modèle',
        brands: 'Marques',
        models: (n) => `${n} modèles`,
        more: (n) => (n === 1 ? 'Voir l’autre modèle' : `Voir les ${n} autres modèles`),
        others: 'Autres marques',
        othersId: 'autres',
        none: 'Aucun modèle ne correspond.',
      },
      onThisPage: 'Sur cette page',
      stopLabel: 'Palier 5 m',
      privacy: {
        title: 'Politique de confidentialité de Benthic',
        heading: 'Politique de confidentialité',
        description: 'Les données qu’utilise le carnet de plongée Benthic, où elles vont et comment les effacer.',
      },
      terms: {
        title: 'Conditions d’utilisation de Benthic+',
        heading: 'Conditions d’utilisation de Benthic+',
        description: 'Les conditions de l’abonnement Benthic+ : votre carnet, vos données chiffrées et la carte commune des sites de plongée.',
      },
      freeTerms: {
        title: 'Conditions d’utilisation de la version gratuite',
        heading: 'Conditions d’utilisation de la version gratuite',
        description: 'Les conditions de la version gratuite de Benthic : un logiciel libre, votre carnet reste à vous, ce qui part vers Benthic, sans garantie.',
      },
      saleTerms: {
        title: 'Conditions de vente de Benthic Desktop',
        heading: 'Conditions de vente',
        description: 'L’achat de Benthic Desktop : ce que vous achetez, le paiement par Paddle et le remboursement sous 30 jours.',
      },
      sourceLink: 'Code source',
      open: {
        title: 'Ouvrir dans Benthic',
        heading: 'Ce lien s’ouvre dans l’application Benthic',
        text: 'Il mène à une plongée, à un site ou à un outil d’un carnet Benthic. Si Benthic est installé sur ce téléphone ou cette tablette, ouvrez le lien depuis l’appareil.',
        button: 'Ouvrir dans l’application',
        install: 'Benthic n’est pas encore installé ? C’est un carnet de plongée libre pour téléphones et tablettes ; le code source est ouvert.',
      },
    },
    true,
  ),
  de: typeset(
    {
      locale: 'de-DE',
      name: 'Deutsch',
      languageLabel: 'Sprache',
      nav: { desktop: 'Benthic Desktop', plus: 'Benthic+', news: 'Neuheiten', help: 'Hilfe' },
      consent: { title: 'Cookies', text: 'Mit deiner Einwilligung verwendet diese Website Cookies von Google Analytics, um zu sehen, welche Seiten besucht werden. Die App Benthic selbst misst nichts.', policy: 'Datenschutzerklärung', no: 'Ablehnen', yes: 'Akzeptieren' },
      footer: { privacy: 'Datenschutzerklärung', terms: 'Nutzungsbedingungen von Benthic+', freeTerms: 'Bedingungen der kostenlosen Version', saleTerms: 'Verkaufsbedingungen', source: 'Quellcode', write: 'Schreib uns' },
      badges: { appStore: 'Laden im App Store', googlePlay: 'Jetzt bei Google Play' },
      price: { plus: '$12.99 US', plusPer: 'pro Jahr (etwa $1 pro Monat)', plusLife: 'oder $49.99 US einmalig, auf Lebenszeit', bureau: '$29.99 US', once: 'einmalig' },
      home: {
        title: 'Benthic: dein Tauchlogbuch, auf all deinen Geräten',
        description: 'Ein Tauchlogbuch für Smartphone, Tablet und Computer: Download vom Tauchcomputer, Profile, Statistik und eine Karte deiner Tauchplätze.',
        heading: 'Die Tauchlogbuch-App für all deine Geräte.',
        sub: 'Ein kostenloses digitales Tauchlogbuch für iPhone und Android. Deine Tauchgänge kommen mit einem Griff vom Tauchcomputer ins Logbuch: Profile, Statistik und eine Karte deiner Tauchplätze.',
        desktopButton: 'Benthic Desktop für den Computer',
        shotAlt: 'Die Tauchlogbuch-App Benthic auf einem Android-Tablet: das Logbuch und die Details eines Tauchgangs',
        choose: 'Wähle dein Tauchlogbuch',
        chooseSub: 'Die App ist auf Smartphone und Tablet kostenlos. Du zahlst nur für das, was du zusätzlich willst.',
        compareLink: 'Benthic und Benthic+ vergleichen',
        free: 'Kostenlos',
        freeItems: ['Smartphone und Tablet, Android und iPhone', 'Download vom Tauchcomputer', 'Planer, Gas-Tools und Statistik', 'Dein Logbuch, auf dem Gerät gespeichert'],
        mostComplete: 'Am vollständigsten',
        plusItems: ['Alles von Benthic, plus die Desktop-App', 'Sync zwischen Geräten und automatische Sicherung', 'Ausrüstung, Wartung und Brevets', 'Hinweise zur Wartung'],
        bureauItems: ['Die Desktop-App: Windows, macOS und Linux', 'Dein Logbuch, gespeichert, wo du willst', 'Export und Import von Logbüchern', 'Kein Abo'],
        discover: 'Benthic Desktop entdecken',
      },
      desktop: {
        title: 'Benthic Desktop: dein Tauchlogbuch auf dem Computer',
        description: 'Benthic Desktop, das Tauchlogbuch für Windows, macOS und Linux: $29.99 US einmalig, ohne Abo.',
        badge: 'Benthic Desktop',
        heading: 'Dein Tauchlogbuch, groß, auf deinem Computer.',
        sub: 'Lade deine Tauchgänge, vergleiche deine Profile und plane auf einem großen Bildschirm. Speichere dein Logbuch, wo du willst, zum Beispiel in deinem Dropbox- oder OneDrive-Ordner, ohne Abo.',
        priceLine: 'einmalig, ohne Abo',
        items: ['Die App Benthic auf deinen Computern: Windows, macOS und Linux', 'Dein Logbuch, gespeichert, wo du willst', 'Download vom Tauchcomputer, Planer, Statistik', `Import aus ${IMPORT_FORMAT_COUNT} Logbuchformaten, Export als UDDF, Subsurface, CSV und PDF`],
        buy: 'Benthic Desktop kaufen',
        secure: ['Sichere Zahlung über Paddle.', 'Dein Konto wird mit dem Kauf erstellt.'],
        havePlus: 'Du hast schon Benthic+?',
        havePlusText: 'Die Desktop-App ist enthalten. Lade sie und melde dich mit der E-Mail-Adresse deines Abos an.',
        tryFirst: 'Erst ausprobieren?',
        tryFirstText: 'Lade die App und probiere sie mit einem Beispiellogbuch aus, ohne Konto.',
        downloadLink: 'Desktop-App laden',
        systems: 'Systeme',
        systemItems: ['Windows 10 oder neuer', 'macOS 12 oder neuer', 'Linux (AppImage)'],
        heroPriceLine: 'einmalig, ohne Abo',
        heroPlus: 'Du hast Benthic+? Lade die Desktop-App',
        shotAlt: 'Benthic Desktop unter Windows: das Logbuch und die Details eines Tauchgangs',
        questions: 'Fragen',
        faq: [
          ['Benthic Desktop oder Benthic+?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Benthic Desktop ist ein einmaliger Kauf für den Computer: Du öffnest und speicherst dein Logbuch selbst. Benthic+ ist ein Abo, das es von allein auf all deinen Geräten synchronisiert, Smartphone inklusive, und mehr Funktionen bietet. ${compare('Angebote vergleichen')}`],
          ['Wo kann ich mein Logbuch speichern?', 'Wo du willst: in einer .benthic-Datei auf deinem Computer, zum Beispiel in deinem Dropbox- oder OneDrive-Ordner, in einem Git-Repository oder auf einem WebDAV-Server. Speichere mit Datei › Speichern (Strg+S, auf dem Mac ⌘S).'],
          ['Kann ich es auf mehreren Computern installieren?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Ja, auf all deinen Computern, ohne Grenze: Melde dich mit der E-Mail-Adresse deines Kaufs an. <strong>Kein automatischer Sync:</strong> Speichere auf einem Computer, öffne auf dem anderen. Hat sich das Logbuch inzwischen geändert, warnt dich Benthic. Für ein Logbuch auf all deinen Geräten wähle ${compare('Benthic+')}.`],
          ['Ist mein Tauchcomputer kompatibel?', (/** @type {string} */ link) => `Benthic Desktop liest die meisten Tauchcomputer, über Bluetooth, dank der Bibliothek libdivecomputer. Such deinen in der ${link}.`],
        ],
        compatibleLink: 'Liste der kompatiblen Tauchcomputer',
      },
      buy: {
        title: 'Benthic Desktop kaufen',
        description: 'Kauf Benthic Desktop: einmaliger Kauf, ohne Abo, für Windows, macOS und Linux.',
        eyebrow: 'Benthic Desktop',
        heading: 'Benthic Desktop kaufen',
        lead: 'Einmaliger Kauf, ohne Abo. Windows, macOS und Linux.',
        step1: ['Schritt 1 von 2', 'Deine Daten'],
        step2: ['Schritt 2 von 2', 'Zahlung'],
        loading: 'Zahlungsformular wird geladen…',
        summary: 'Deine Bestellung',
        productSub: 'Einmaliger Kauf · ohne Abo',
        items: ['Windows, macOS und Linux', 'Auf all deinen Computern', 'Dein Logbuch, gespeichert, wo du willst'],
        price: 'Preis',
        taxes: 'Steuern',
        total: 'Gesamt',
        taxesPending: 'Im nächsten Schritt berechnet',
        plusTaxes: (/** @type {string} */ p) => `${p} + Steuern`,
        converted: 'Preis in die Währung deines Landes umgerechnet.',
        show: 'Details',
        hide: 'Ausblenden',
        trustPaddle: 'Sichere Zahlung über Paddle, unseren Wiederverkäufer. Deine Karte wird nie an Benthic gesendet.',
        trustAccount: 'Dein Konto wird mit dem Kauf erstellt: Melde dich in der App mit dieser E-Mail-Adresse an.',
        trustTerms: 'Verkaufs- und Erstattungsbedingungen',
        errorTitle: 'Das Zahlungsformular erscheint nicht',
        errorText: 'Vielleicht blockiert ein Inhaltsblocker oder die Internetverbindung es. Schalte den Blocker für diese Seite aus, prüfe die Verbindung und versuche es erneut.',
        retry: 'Erneut versuchen',
      },
      thanks: {
        title: 'Danke: Benthic Desktop gehört dir',
        description: 'Lade Benthic Desktop und melde dich mit der E-Mail-Adresse deines Kaufs an.',
        heading: 'Danke! Benthic Desktop gehört dir.',
        receipt: (email) => `Deine Quittung und diese Links findest du auch in deiner E-Mail an ${email}.`,
        step1: 'Lade die App',
        step2: 'Installiere sie und öffne Benthic',
        install: { mac: 'Unter macOS ziehst du Benthic in den Ordner „Programme“.', windows: 'Unter Windows öffnest du die geladene Datei und folgst der Installation.', linux: 'Unter Linux machst du die geladene Datei ausführbar und öffnest sie dann.' },
        step3: 'Tippe auf „Anmelden“ mit dieser Adresse',
        step3NoEmail: 'Tippe auf „Anmelden“ mit der E-Mail-Adresse deines Kaufs',
        code: 'Du bekommst einen Code per E-Mail. Kein Passwort zum Merken.',
        problem: (write) => `Ein Problem? ${write}.`,
        others: (a, b) => `Für ${a} oder ${b} laden`,
        order: (n) => `Bestellung Nr. ${n}`,
      },
      compare: {
        title: 'Benthic, Benthic Desktop oder Benthic+: vergleichen',
        description: 'Die kostenlose App Benthic, Benthic Desktop für den Computer und das Abo Benthic+, Funktion für Funktion.',
        heading: 'Die Tauchlogbuch-Apps von Benthic im Vergleich',
        sub: 'Die mobile App ist kostenlos, und das bleibt so. Benthic Desktop bringt sie auf deinen Computer, ohne Abo. Benthic+ fügt alles hinzu, wofür es unsere Server braucht: Sync, Sicherung, deine Ausrüstung und Teilen.',
        free: 'Kostenlos',
        freeText: 'Das ganze Logbuch, der Planer und die Tools, auf Smartphone und Tablet.',
        bureauText: 'Die Desktop-App, ohne Abo. Windows, macOS und Linux; speichere dein Logbuch, wo du willst.',
        buy: 'Benthic Desktop kaufen',
        buyNote: 'Sichere Zahlung über Paddle · Ohne Abo',
        mostComplete: 'Am vollständigsten',
        plusText: 'Alles von Benthic, plus Sync auf all deinen Geräten, Sicherung, deine Ausrüstung und die Desktop-App.',
        plusNote: 'Installiere die App und schließ das Abo unter Konto ab.',
        all: 'Alle Funktionen',
        included: 'Enthalten',
        notIncluded: 'Nicht enthalten',
        groups: { logbook: 'Das Logbuch', plan: 'Planen und auswerten', sites: 'Tauchplätze und Karten', devices: 'Deine Geräte', gear: 'Ausrüstung und Taucher', buddies: 'Tauchpartner' },
        rows: {
          logbook: 'Logbuch, Reisen, Suche und Filter',
          tripSheet: 'Vollständige Reiseseite: Titelbild, Tauchcenter, Dokumente, Erinnerungen',
          species: `Tiere und Pflanzen: mehr als ${SPECIES_COUNT.toLocaleString('de-DE')} Wasserarten, mit Foto und Beschreibung`,
          download: 'Download vom Tauchcomputer (Bluetooth)',
          import: `Logbuch-Import: ${IMPORT_FORMAT_COUNT} Formate, darunter Subsurface, UDDF, FIT und CSV`,
          health: 'Import aus Apple Health und Garmin Connect',
          merge: 'Von Hand notierte Tauchgänge mit heruntergeladenen zusammenführen',
          export: 'Export, PDF-Blatt und QR-Code',
          gauge: 'Finimeter per Foto ablesen',
          planner: 'Vollständiger Tauchgangsplaner: Deko, mehrere Gase, Rebreather',
          gasTools: 'Gas-Tools: EAD, MOD, bestes Gemisch, Mischen, Desaturierung und Wartezeit vor dem Fliegen',
          statistics: 'Statistik und Heatmap',
          siteMap: 'Deine Tauchplätze auf einer Karte',
          worldMap: 'Weltkarte der Tauchplätze',
          onDevice: 'Logbuch auf dem Gerät gespeichert',
          sync: 'Sync zwischen Geräten und automatische Sicherung',
          anywhere: 'Logbuch, gespeichert, wo du willst (Datei, Git-Repository, WebDAV)',
          history: 'Versionsverlauf und Wiederherstellen',
          encrypted: 'Ende-zu-Ende-verschlüsselte Angaben',
          desktopApp: 'Desktop-App: Windows, macOS und Linux',
          media: 'Fotos und Videos online gespeichert',
          inventory: 'Inventar der Ausrüstung und Wartung',
          kits: 'Ausrüstungssets',
          otherGear: 'Unterzieher und weitere Ausrüstung',
          reminders: 'Erinnerungen an die Wartung',
          diverProfile: 'Taucherprofil',
          certifications: 'Brevets und Dokumente',
          profile: 'Notfallkarte',
          trips: 'Reisen',
          gasAnalyses: 'Gasanalysen',
          validation: 'Von einem Tauchpartner signiert',
        },
        cells: { onComputer: 'Auf dem Computer', withBureau: 'Mit Benthic Desktop', withGit: 'Mit einem Git-Repository', tenGB: '10 GB', qrOrHand: 'QR-Code oder handschriftliche Unterschrift' },
        tryTitle: 'Eine Alternative zu Subsurface, kostenlos auf dem Smartphone',
        tryText: 'Benthic importiert dein Subsurface-Logbuch (.ssrf, .xml) und exportiert in sein Format. Sein Rechenkern stammt aus dem offenen Quellcode von Subsurface. Benthic ist nicht mit dem Projekt Subsurface verbunden.',
      },
      news: {
        title: 'Neuheiten in Benthic',
        description: 'Was sich in der neuesten Version von Benthic, Benthic+ und Benthic Desktop geändert hat.',
        sub: 'Was sich in der neuesten Version jedes Angebots geändert hat. Wähle deines.',
        version: (v) => `Version ${v}`,
        offers: { newsBenthic: 'Kostenlos, für Smartphone und Tablet', newsPlus: 'Das Abo: dein Logbuch auf allen deinen Geräten', newsBureau: 'Die App für Windows, macOS und Linux' },
        all: 'Alle Neuheiten',
        older: (link) => `Ältere Versionen stehen im ${link} auf GitHub.`,
        olderLink: 'Änderungsprotokoll',
        heading: (name) => `Neuheiten in ${name}`,
        subs: { newsBenthic: (v) => `Was sich in der Version ${v} der App für Smartphone und Tablet geändert hat.`, newsPlus: (v) => `Was sich in der Version ${v} geändert hat, auf allen deinen Geräten.`, newsBureau: (v) => `Was sich in der Version ${v} geändert hat.` },
        buttons: { newsBenthic: 'Entdecke Benthic', newsPlus: 'Entdecke Benthic+', newsBureau: 'Benthic Desktop herunterladen' },
        previous: 'Neuheiten früherer Versionen',
      },
      download: {
        title: 'Benthic Desktop herunterladen',
        description: 'Die Installationsprogramme von Benthic Desktop für macOS, Windows und Linux.',
        heading: 'Benthic Desktop herunterladen',
        version: (v) => `Benthic Desktop · Version ${v}`,
        anySystem: 'Für Windows, macOS und Linux.',
        onComputer: 'Öffne diese Seite auf deinem Computer, um die App zu installieren.',
        appImage: 'Eine AppImage-Datei',
        sub: (installer) => `${installer}. Lade die App herunter und melde dich mit deinem Kauf oder deinem Benthic+-Abo an, oder teste sie mit einem Beispiellogbuch.`,
        buttonFor: (s) => `Für ${s} herunterladen`,
        otherSystems: (links) => `Andere Systeme: ${links}`,
        news: (v) => `Neuheiten der Version ${v}`,
        forYou: 'Für deinen Computer',
        for: (s) => `Benthic Desktop für ${s}`,
        button: 'Herunterladen',
        mb: 'MB',
        requirement: { mac: 'macOS 12 oder neuer', windows: 'Windows 10 oder neuer', linux: 'AppImage' },
        afterTitle: 'Nach der Installation',
        steps: [
          ['Installiere Benthic', 'Öffne die heruntergeladene Datei und folge den Schritten der Installation.'],
          ['Melde dich an', 'Öffne Benthic und tippe auf „Anmelden“ mit der E-Mail-Adresse deines Kaufs oder deines Benthic+-Abos.'],
          ['Gib den Code ein', 'Benthic sendet dir einen Code per E-Mail. Gib ihn ein: Dein Logbuch ist bereit.'],
        ],
        noPlan: (desktop, mail) => `Noch kein Angebot? ${desktop}, oder öffne die App und teste sie mit einem Beispiellogbuch. Eine Frage? ${mail}`,
        discover: 'Entdecke Benthic Desktop',
      },
      help: {
        title: 'Hilfe: Benthic',
        description: 'Antworten auf die häufigsten Fragen zu Benthic, Benthic Desktop und Benthic+.',
        heading: 'Hilfe',
        sub: 'Antworten auf die häufigsten Fragen zu Benthic, Benthic Desktop und Benthic+.',
        topics: [
          { id: 'erste-schritte', title: 'Erste Schritte', text: 'App installieren, anmelden, das Beispiellogbuch testen.', faq: [
            ['Wie fange ich an?', 'Installiere Benthic über Google Play oder den App Store, dann leg ein Logbuch an oder importiere deins. Am Computer lädst du die Desktop-App.'],
            ['Kann ich es ohne Konto testen?', 'Ja. Öffne die App und wähle „Mit Beispiellogbuch ausprobieren“. Nichts wird gespeichert.'],
            ['Wie melde ich mich an?', 'Tippe auf „Anmelden“ und gib deine E-Mail-Adresse ein. Du bekommst einen Code; kein Passwort zum Merken.'],
          ] },
          { id: 'logbuch', title: 'Dein Logbuch', text: 'Tauchgänge importieren, exportieren, laden.', faq: [
            ['Welche Tauchcomputer werden unterstützt?', (/** @type {(text: string, id: string) => string} */ link) => `Die meisten Modelle, die sich per Bluetooth verbinden. Benthic nutzt die Bibliothek libdivecomputer. ${link('Liste der kompatiblen Tauchcomputer ansehen', 'tauchcomputer')}.`],
            ['Wie importiere ich mein altes Logbuch?', (/** @type {(text: string, id: string) => string} */ link) => `Öffne „Logbuch importieren“: Benthic liest ${IMPORT_FORMAT_COUNT} Formate, darunter Subsurface, UDDF, FIT und CSV, sowie dein Konto bei divelogs.de. ${link('Liste der Formate ansehen', 'formate')}.`],
            ['Wie behalte ich eine Kopie meines Logbuchs?', `Exportiere es in eine Benthic-Datei (.benthic): das ganze Logbuch, mit Ausrüstung, Profil und Einstellungen. Mit dem Abo Benthic+ ist die Sicherung automatisch. Das Format ist offen: <a href="${FORMAT_SPEC}">Spezifikation lesen</a>.`],
          ] },
          { id: 'bureau', title: 'Benthic Desktop', text: 'Die Desktop-App aktivieren, den Computer wechseln.', faq: [
            ['Wie aktiviere ich Benthic Desktop?', 'Öffne die Desktop-App und tippe auf „Anmelden“ mit der E-Mail-Adresse deines Kaufs.'],
            ['Wie bringe ich mein Logbuch auf einen anderen Computer?', 'Speichere es in einem Ordner, den beide Computer sehen (zum Beispiel Dropbox oder OneDrive), in einem Git-Repository oder auf einem WebDAV-Server, dann öffne es auf dem anderen Computer mit Datei › Öffnen.'],
            ['Brauche ich Internet?', 'Zum Aktivieren der App, dann mindestens einmal alle 30 Tage.'],
          ] },
          { id: 'benthic-plus', title: 'Benthic+', text: 'Abo abschließen, verwalten oder kündigen.', faq: [
            ['Welches Angebot soll ich wählen?', (/** @type {(text: string, id: string, page?: string) => string} */ link) => `Benthic ist kostenlos. Benthic Desktop, die Desktop-App, kaufst du einmal. Benthic+ ist ein Abo, das die Desktop-App auch enthält; es gibt es auch auf Lebenszeit, mit einer einzigen Zahlung. ${link('Angebote vergleichen', '', 'compare')}.`],
            ['Wie schließe ich ein Abo ab?', 'Öffne in der App Konto und dann „Benthic+ entdecken“. Die Zahlung läuft über Google Play oder den App Store.'],
            ['Wie kündige ich mein Abo?', 'In den Abos von Google Play oder dem App Store, mit dem Konto, das bezahlt hat.'],
            ['Was bedeutet „Benthic+ auf Lebenszeit“?', 'Eine einzige Zahlung von $49.99 US über Google Play oder den App Store, für Benthic+ ohne Enddatum, solange es den Dienst Benthic gibt. Dieselben Funktionen wie das Jahresabo. Nichts zu verlängern, nichts zu kündigen. Sollte der Dienst eines Tages enden, sagen wir dir mindestens 90 Tage vorher Bescheid, damit du dein Logbuch und deine Daten exportieren kannst.'],
            ['Was passiert mit meinen Daten, wenn ich aufhöre?', 'Dein Logbuch bleibt auf deinen Geräten. Deine Daten von Benthic+ bleiben 30 Tage lang lesbar; exportiere sie vorher.'],
          ] },
        ],
        webdav: {
          title: 'Wo du die WebDAV-Adresse findest',
          items: [
            ['Nextcloud', 'Öffne in „Dateien“ die Einstellungen und kopiere die Adresse im Abschnitt WebDAV. Nimm ein App-Passwort statt deines eigenen.'],
            ['ownCloud', 'Die Adresse deiner ownCloud, gefolgt von <code>/remote.php/webdav</code>.'],
            ['kDrive (Infomaniak)', '<code>https://123456.connect.kdrive.infomaniak.com</code>: Ersetze 123456 durch die Zahl, die in der Adresse deines kDrive im Browser auf „/drive/“ folgt. WebDAV ist nicht in jedem Tarif enthalten.'],
            ['Koofr', '<code>https://app.koofr.net/dav/Koofr</code>, mit deiner E-Mail-Adresse und einem App-Passwort, das du in den Einstellungen deines Kontos erstellst.'],
            ['pCloud', '<code>https://webdav.pcloud.com</code> für ein Konto in den USA, <code>https://ewebdav.pcloud.com</code> für ein Konto in Europa.'],
            ['Synology NAS', 'Die Adresse deines NAS, mit <code>https://</code> davor und <code>:5006</code> dahinter. Aktiviere zuerst HTTPS im Paket WebDAV Server.'],
            ['Anderer Anbieter', 'Suche in seiner Hilfe nach „WebDAV“.'],
          ],
        },
        notFound: 'Keine Antwort gefunden?',
        notFoundText: 'Schreib uns: Ein Mensch antwortet dir, kein Roboter.',
      },
      compatible: {
        title: 'Kompatibilität: Tauchcomputer und Dateiformate',
        description: 'Die Tauchcomputer und Dateien, die Benthic und Benthic Desktop lesen und schreiben.',
        heading: 'Kompatible Tauchcomputer',
        sub: 'Übertrage deine Tauchgänge vom Tauchcomputer auf Smartphone, Tablet oder Computer: Shearwater, Suunto, Mares, Scubapro, Cressi und viele mehr, per Bluetooth. Benthic importiert auch die Dateien anderer Tauchlogbücher.',
        computers: 'Tauchcomputer',
        computersId: 'tauchcomputer',
        intro: (n, m) => `Das Tauchlogbuch Benthic lädt deine Tauchgänge von ${n} Modellen aus ${m} Marken, per Bluetooth.`,
        formats: 'Dateiformate',
        formatsId: 'formate',
        formatsLead: 'Wechsle das Tauchlogbuch, ohne etwas zu verlieren: Benthic importiert Dateien aus Subsurface (.ssrf, .xml), UDDF, Garmin FIT, Shearwater Cloud, Suunto und CSV und schreibt offene Formate.',
        import: 'Importieren',
        formatCount: (n) => `${n} Formate`,
        importWhere: 'In der App: „Logbuch importieren“.',
        export: 'Exportieren',
        exportWhere: 'In der App: „Exportieren“, im Logbuch oder für ausgewählte Tauchgänge.',
        exportWhole: 'Das ganze Logbuch',
        formatSpec: 'Offenes Format: Spezifikation lesen',
        exportDives: 'Tauchgänge',
        exportElsewhere: 'Anderswo in der App',
        exportOthers: [
          ['Ein Tauchplatz', 'Seine Position, für eine Karte oder ein GPS', ['.gpx']],
          ['Die Ausrüstung', 'Inventar zum Drucken oder für eine Tabelle', ['.pdf', '.csv']],
        ],
        online: 'online',
        search: 'Such dein Modell, z. B. Perdix',
        searchShort: 'Such dein Modell',
        brands: 'Marken',
        models: (n) => `${n} Modelle`,
        more: (n) => (n === 1 ? '1 weiteres Modell zeigen' : `${n} weitere Modelle zeigen`),
        others: 'Andere Marken',
        othersId: 'andere-marken',
        none: 'Kein Modell passt.',
      },
      onThisPage: 'Auf dieser Seite',
      stopLabel: 'Stopp 5 m',
      privacy: {
        title: 'Datenschutzerklärung von Benthic',
        heading: 'Datenschutzerklärung',
        description: 'Welche Daten das Tauchlogbuch Benthic nutzt, wohin sie gehen und wie du sie löschst.',
      },
      terms: {
        title: 'Nutzungsbedingungen von Benthic+',
        heading: 'Nutzungsbedingungen von Benthic+',
        description: 'Die Bedingungen des Abos Benthic+: dein Logbuch, deine verschlüsselten Daten und die gemeinsame Karte der Tauchplätze.',
      },
      freeTerms: {
        title: 'Nutzungsbedingungen der kostenlosen Version',
        heading: 'Nutzungsbedingungen der kostenlosen Version',
        description: 'Die Bedingungen der kostenlosen Version von Benthic: freie Software, dein Logbuch bleibt bei dir, was an Benthic geht, keine Gewährleistung.',
      },
      saleTerms: {
        title: 'Verkaufsbedingungen von Benthic Desktop',
        heading: 'Verkaufsbedingungen',
        description: 'Der Kauf von Benthic Desktop: was du kaufst, die Zahlung über Paddle und die Erstattung innerhalb von 30 Tagen.',
      },
      sourceLink: 'Quellcode',
      open: {
        title: 'In Benthic öffnen',
        heading: 'Dieser Link öffnet sich in der App Benthic',
        text: 'Er führt zu einem Tauchgang, einem Tauchplatz oder einem Tool in einem Benthic-Logbuch. Ist Benthic auf diesem Smartphone oder Tablet installiert, öffne den Link dort.',
        button: 'In der App öffnen',
        install: 'Benthic ist noch nicht installiert? Es ist ein freies Tauchlogbuch für Smartphones und Tablets; der Quellcode ist offen.',
      },
    },
    false,
  ),
  es: typeset(
    {
      locale: 'es-ES',
      name: 'Español',
      languageLabel: 'Idioma',
      nav: { desktop: 'Benthic Desktop', plus: 'Benthic+', news: 'Novedades', help: 'Ayuda' },
      consent: { title: 'Cookies', text: 'Con tu consentimiento, este sitio usa cookies de Google Analytics para saber qué páginas se visitan. La app Benthic no mide nada.', policy: 'Política de privacidad', no: 'Rechazar', yes: 'Aceptar' },
      footer: { privacy: 'Política de privacidad', terms: 'Condiciones de uso de Benthic+', freeTerms: 'Condiciones de la versión gratuita', saleTerms: 'Condiciones de venta', source: 'Código fuente', write: 'Escríbenos' },
      badges: { appStore: 'Descárgalo en el App Store', googlePlay: 'Disponible en Google Play' },
      price: { plus: '$12.99 US', plusPer: 'al año (unos $1 al mes)', plusLife: 'o $49.99 US una sola vez, de por vida', bureau: '$29.99 US', once: 'pago único' },
      home: {
        title: 'Benthic: tu diario de buceo, en todos tus dispositivos',
        description: 'Un diario de buceo para móvil, tableta y ordenador: descarga desde tu ordenador de buceo, perfiles, estadísticas y un mapa de tus sitios.',
        heading: 'La app de diario de buceo para todos tus dispositivos.',
        sub: 'Un logbook de buceo digital y gratuito para iPhone y Android. Tus inmersiones pasan de tu ordenador de buceo a tu diario en un solo gesto: perfiles, estadísticas y un mapa de tus sitios.',
        desktopButton: 'Benthic Desktop para ordenador',
        shotAlt: 'La app de diario de buceo Benthic en una tableta Android: el diario y los detalles de una inmersión',
        choose: 'Elige tu diario de buceo',
        chooseSub: 'La app es gratis en móvil y tableta. Paga solo por lo que quieras de más.',
        compareLink: 'Comparar Benthic y Benthic+',
        free: 'Gratis',
        freeItems: ['Móvil y tableta, Android y iPhone', 'Descarga desde tu ordenador de buceo', 'Planificador, herramientas de gas y estadísticas', 'Tu diario, guardado en el dispositivo'],
        mostComplete: 'El más completo',
        plusItems: ['Todo Benthic, más la app de escritorio', 'Sincronización entre dispositivos y copia de seguridad automática', 'Equipo, mantenimiento y certificaciones', 'Avisos de mantenimiento'],
        bureauItems: ['La app de escritorio: Windows, macOS y Linux', 'Tu diario, guardado donde quieras', 'Exportación e importación de diarios', 'Sin suscripción'],
        discover: 'Descubrir Benthic Desktop',
      },
      desktop: {
        title: 'Benthic Desktop: tu diario de buceo en tu ordenador',
        description: 'Benthic Desktop, el diario de buceo para Windows, macOS y Linux: $29.99 US en un pago único, sin suscripción.',
        badge: 'Benthic Desktop',
        heading: 'Tu diario de buceo, en grande, en tu ordenador.',
        sub: 'Descarga tus inmersiones, compara tus perfiles y planifica en una pantalla grande. Guarda tu diario donde quieras, por ejemplo en tu carpeta de Dropbox o OneDrive, sin suscripción.',
        priceLine: 'pago único, sin suscripción',
        items: ['La app Benthic en tus ordenadores: Windows, macOS y Linux', 'Tu diario, guardado donde quieras', 'Descarga desde tu ordenador de buceo, planificador, estadísticas', `Importación desde ${IMPORT_FORMAT_COUNT} formatos de diario, exportación a UDDF, Subsurface, CSV y PDF`],
        buy: 'Comprar Benthic Desktop',
        secure: ['Pago seguro con Paddle.', 'Tu cuenta se crea con la compra.'],
        havePlus: '¿Ya tienes Benthic+?',
        havePlusText: 'La app de escritorio está incluida. Descárgala e inicia sesión con el correo de tu suscripción.',
        tryFirst: '¿Quieres probarla antes?',
        tryFirstText: 'Descarga la app y explórala con un diario de ejemplo, sin cuenta.',
        downloadLink: 'Descargar la app de escritorio',
        systems: 'Sistemas',
        systemItems: ['Windows 10 o posterior', 'macOS 12 o posterior', 'Linux (AppImage)'],
        heroPriceLine: 'pago único, sin suscripción',
        heroPlus: '¿Tienes Benthic+? Descarga la app de escritorio',
        shotAlt: 'Benthic Desktop en Windows: el diario y los detalles de una inmersión',
        questions: 'Preguntas',
        faq: [
          ['¿Benthic Desktop o Benthic+?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Benthic Desktop es una compra única para el ordenador: tú abres y guardas tu diario. Benthic+ es una suscripción que lo sincroniza solo en todos tus dispositivos, móvil incluido, y ofrece más funciones. ${compare('Comparar los planes')}`],
          ['¿Dónde puedo guardar mi diario?', 'Donde quieras: en un archivo .benthic en tu ordenador, por ejemplo en tu carpeta de Dropbox o OneDrive, en un repositorio git o en un servidor WebDAV. Guarda con Archivo › Guardar (Ctrl+S, o ⌘S en Mac).'],
          ['¿Puedo instalarlo en varios ordenadores?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Sí, en todos tus ordenadores, sin límite: inicia sesión con el correo de tu compra. <strong>Sin sincronización automática:</strong> guarda en un ordenador y abre en el otro. Si el diario ha cambiado entretanto, Benthic te avisa. Para un solo diario en todos tus dispositivos, elige ${compare('Benthic+')}.`],
          ['¿Es compatible mi ordenador de buceo?', (/** @type {string} */ link) => `Benthic Desktop lee la mayoría de los ordenadores de buceo, por Bluetooth, gracias a la biblioteca libdivecomputer. Busca el tuyo en la ${link}.`],
        ],
        compatibleLink: 'lista de ordenadores de buceo compatibles',
      },
      buy: {
        title: 'Comprar Benthic Desktop',
        description: 'Compra Benthic Desktop: pago único, sin suscripción, para Windows, macOS y Linux.',
        eyebrow: 'Benthic Desktop',
        heading: 'Comprar Benthic Desktop',
        lead: 'Pago único, sin suscripción. Windows, macOS y Linux.',
        step1: ['Paso 1 de 2', 'Tus datos'],
        step2: ['Paso 2 de 2', 'Pago'],
        loading: 'Cargando el formulario de pago…',
        summary: 'Tu pedido',
        productSub: 'Pago único · sin suscripción',
        items: ['Windows, macOS y Linux', 'En todos tus ordenadores', 'Tu diario, guardado donde quieras'],
        price: 'Precio',
        taxes: 'Impuestos',
        total: 'Total',
        taxesPending: 'Se calculan en el paso siguiente',
        plusTaxes: (/** @type {string} */ p) => `${p} + impuestos`,
        converted: 'Precio convertido a la moneda de tu país.',
        show: 'Detalles',
        hide: 'Ocultar',
        trustPaddle: 'Pago seguro con Paddle, nuestro revendedor. Tu tarjeta nunca se envía a Benthic.',
        trustAccount: 'Tu cuenta se crea con la compra: inicia sesión en la app con este correo.',
        trustTerms: 'Condiciones de venta y reembolso',
        errorTitle: 'El formulario de pago no aparece',
        errorText: 'Puede que un bloqueador de contenido o la conexión a internet lo impida. Desactiva el bloqueador para este sitio, revisa la conexión y vuelve a intentarlo.',
        retry: 'Reintentar',
      },
      thanks: {
        title: 'Gracias: Benthic Desktop es tuyo',
        description: 'Descarga Benthic Desktop e inicia sesión con el correo de tu compra.',
        heading: '¡Gracias! Benthic Desktop es tuyo.',
        receipt: (email) => `Tu recibo y estos enlaces también están en tu correo, en ${email}.`,
        step1: 'Descarga la app',
        step2: 'Instálala y abre Benthic',
        install: { mac: 'En macOS, arrastra Benthic a Aplicaciones.', windows: 'En Windows, abre el archivo descargado y sigue el instalador.', linux: 'En Linux, haz ejecutable el archivo descargado y ábrelo.' },
        step3: 'Toca «Iniciar sesión» con esta dirección',
        step3NoEmail: 'Toca «Iniciar sesión» con el correo de tu compra',
        code: 'Recibirás un código por correo. Ninguna contraseña que recordar.',
        problem: (write) => `¿Algún problema? ${write}.`,
        others: (a, b) => `Descargar para ${a} o ${b}`,
        order: (n) => `Pedido n.º ${n}`,
      },
      compare: {
        title: 'Benthic, Benthic Desktop o Benthic+: comparar',
        description: 'La app gratuita Benthic, Benthic Desktop para ordenador y la suscripción Benthic+, función por función.',
        heading: 'Compara las apps de diario de buceo Benthic',
        sub: 'La app móvil es gratis, y lo seguirá siendo. Benthic Desktop la lleva a tu ordenador, sin suscripción. Benthic+ añade todo lo que requiere nuestros servidores: sincronización, copia de seguridad, tu equipo y compartir.',
        free: 'Gratis',
        freeText: 'El diario completo, el planificador y las herramientas, en móvil y tableta.',
        bureauText: 'La app de escritorio, sin suscripción. Windows, macOS y Linux; guarda tu diario donde quieras.',
        buy: 'Comprar Benthic Desktop',
        buyNote: 'Pago seguro con Paddle · Sin suscripción',
        mostComplete: 'El más completo',
        plusText: 'Todo Benthic, más la sincronización en todos tus dispositivos, la copia de seguridad, tu equipo y la app de escritorio.',
        plusNote: 'Instala la app y suscríbete desde Cuenta.',
        all: 'Todas las funciones',
        included: 'Incluido',
        notIncluded: 'No incluido',
        groups: { logbook: 'El diario', plan: 'Planificar y analizar', sites: 'Sitios y mapas', devices: 'Tus dispositivos', gear: 'Equipo y buceador', buddies: 'Compañeros' },
        rows: {
          logbook: 'Diario, viajes, búsqueda y filtro',
          tripSheet: 'Ficha de viaje completa: portada, centro de buceo, documentos, recuerdos',
          species: `Fauna y flora: más de ${SPECIES_COUNT.toLocaleString('es-ES')} especies acuáticas, con foto y descripción`,
          download: 'Descarga desde tu ordenador de buceo (Bluetooth)',
          import: `Importación de diarios: ${IMPORT_FORMAT_COUNT} formatos, entre ellos Subsurface, UDDF, FIT y CSV`,
          health: 'Importación desde Apple Salud y Garmin Connect',
          merge: 'Fusión de las inmersiones anotadas a mano con las descargadas',
          export: 'Exportación, ficha PDF y código QR',
          gauge: 'Lectura del manómetro con una foto',
          planner: 'Planificador de inmersiones completo: descompresión, varios gases, rebreather',
          gasTools: 'Herramientas de gas: EAD, MOD, mejor mezcla, mezclador, desaturación y espera antes de volar',
          statistics: 'Estadísticas y mapa de calor',
          siteMap: 'Tus sitios en un mapa',
          worldMap: 'Mapa mundial de sitios de buceo',
          onDevice: 'Diario guardado en el dispositivo',
          sync: 'Sincronización entre dispositivos y copia de seguridad automática',
          anywhere: 'Diario guardado donde quieras (archivo, repositorio git, WebDAV)',
          history: 'Historial de versiones y restauración',
          encrypted: 'Información cifrada de extremo a extremo',
          desktopApp: 'App de escritorio: Windows, macOS y Linux',
          media: 'Fotos y vídeos guardados en línea',
          inventory: 'Inventario del equipo y mantenimiento',
          kits: 'Kits de equipo',
          otherGear: 'Ropa interior térmica y otro equipo',
          reminders: 'Recordatorios de mantenimiento',
          diverProfile: 'Perfil de buceador',
          certifications: 'Certificaciones y documentos',
          profile: 'Ficha de emergencia',
          trips: 'Viajes',
          gasAnalyses: 'Análisis de gas',
          validation: 'Firmado por un compañero de buceo',
        },
        cells: { onComputer: 'En el ordenador', withBureau: 'Con Benthic Desktop', withGit: 'Con un repositorio git', tenGB: '10 GB', qrOrHand: 'Código QR o firma manuscrita' },
        tryTitle: 'Una alternativa a Subsurface, gratis en el móvil',
        tryText: 'Benthic importa tu diario de Subsurface (.ssrf, .xml) y exporta a su formato. Su motor de buceo viene del código abierto de Subsurface. Benthic no está afiliado al proyecto Subsurface.',
      },
      news: {
        title: 'Novedades de Benthic',
        description: 'Lo que ha cambiado en la última versión de Benthic, Benthic+ y Benthic Desktop.',
        sub: 'Lo que ha cambiado en la última versión de cada oferta. Elige la tuya.',
        version: (v) => `Versión ${v}`,
        offers: { newsBenthic: 'Gratis, para móvil y tableta', newsPlus: 'La suscripción: tu diario en todos tus dispositivos', newsBureau: 'La app para Windows, macOS y Linux' },
        all: 'Todas las novedades',
        older: (link) => `Las versiones anteriores están en el ${link}, en GitHub.`,
        olderLink: 'registro de cambios',
        heading: (name) => `Novedades de ${name}`,
        subs: { newsBenthic: (v) => `Lo que ha cambiado en la versión ${v} de la app para móvil y tableta.`, newsPlus: (v) => `Lo que ha cambiado en la versión ${v}, en todos tus dispositivos.`, newsBureau: (v) => `Lo que ha cambiado en la versión ${v}.` },
        buttons: { newsBenthic: 'Descubre Benthic', newsPlus: 'Descubre Benthic+', newsBureau: 'Descarga Benthic Desktop' },
        previous: 'Novedades de las versiones anteriores',
      },
      download: {
        title: 'Descargar Benthic Desktop',
        description: 'Los instaladores de Benthic Desktop para macOS, Windows y Linux.',
        heading: 'Descargar Benthic Desktop',
        version: (v) => `Benthic Desktop · Versión ${v}`,
        anySystem: 'Para Windows, macOS y Linux.',
        onComputer: 'Abre esta página en tu ordenador para instalar la app.',
        appImage: 'Un archivo AppImage',
        sub: (installer) => `${installer}. Descarga la app e inicia sesión con tu compra o tu suscripción a Benthic+, o pruébala con un diario de ejemplo.`,
        buttonFor: (s) => `Descargar para ${s}`,
        otherSystems: (links) => `Otros sistemas: ${links}`,
        news: (v) => `Novedades de la versión ${v}`,
        forYou: 'Para tu ordenador',
        for: (s) => `Benthic Desktop para ${s}`,
        button: 'Descargar',
        mb: 'MB',
        requirement: { mac: 'macOS 12 o posterior', windows: 'Windows 10 o posterior', linux: 'AppImage' },
        afterTitle: 'Después de instalar',
        steps: [
          ['Instala Benthic', 'Abre el archivo descargado y sigue los pasos de la instalación.'],
          ['Inicia sesión', 'Abre Benthic y toca «Iniciar sesión» con el correo de tu compra o de tu suscripción a Benthic+.'],
          ['Introduce el código', 'Benthic te envía un código por correo. Introdúcelo: tu diario está listo.'],
        ],
        noPlan: (desktop, mail) => `¿Aún sin plan? ${desktop}, o abre la app y pruébala con un diario de ejemplo. ¿Una pregunta? ${mail}`,
        discover: 'Descubre Benthic Desktop',
      },
      help: {
        title: 'Ayuda: Benthic',
        description: 'Respuestas a las preguntas más frecuentes sobre Benthic, Benthic Desktop y Benthic+.',
        heading: 'Ayuda',
        sub: 'Respuestas a las preguntas más frecuentes sobre Benthic, Benthic Desktop y Benthic+.',
        topics: [
          { id: 'primeros-pasos', title: 'Primeros pasos', text: 'Instalar la app, iniciar sesión, probar el diario de ejemplo.', faq: [
            ['¿Cómo empiezo?', 'Instala Benthic desde Google Play o el App Store, luego crea un diario o importa el tuyo. En el ordenador, descarga la app de escritorio.'],
            ['¿Puedo probarla sin cuenta?', 'Sí. Abre la app y elige «Probar con un diario de ejemplo». No se guarda nada.'],
            ['¿Cómo inicio sesión?', 'Toca «Iniciar sesión» y escribe tu correo. Recibes un código; ninguna contraseña que recordar.'],
          ] },
          { id: 'diario', title: 'Tu diario', text: 'Importar, exportar, descargar tus inmersiones.', faq: [
            ['¿Qué ordenadores de buceo son compatibles?', (/** @type {(text: string, id: string) => string} */ link) => `La mayoría de los modelos que se conectan por Bluetooth. Benthic usa la biblioteca libdivecomputer. ${link('Ver la lista de ordenadores compatibles', 'ordenadores')}.`],
            ['¿Cómo importo mi antiguo diario?', (/** @type {(text: string, id: string) => string} */ link) => `Abre «Importar un diario»: Benthic lee ${IMPORT_FORMAT_COUNT} formatos, entre ellos Subsurface, UDDF, FIT y CSV, además de tu cuenta de divelogs.de. ${link('Ver la lista de formatos', 'formatos')}.`],
            ['¿Cómo guardo una copia de mi diario?', `Expórtalo a un archivo Benthic (.benthic): todo el diario, con tu equipo, tu perfil y tus ajustes. Con la suscripción Benthic+, la copia de seguridad es automática. El formato es abierto: <a href="${FORMAT_SPEC}">leer la especificación</a>.`],
          ] },
          { id: 'bureau', title: 'Benthic Desktop', text: 'Activar la app de escritorio, cambiar de ordenador.', faq: [
            ['¿Cómo activo Benthic Desktop?', 'Abre la app de escritorio y toca «Iniciar sesión» con el correo de tu compra.'],
            ['¿Cómo paso mi diario de un ordenador a otro?', 'Guárdalo en una carpeta que vean los dos ordenadores (por ejemplo, Dropbox o OneDrive), en un repositorio git o en un servidor WebDAV, y ábrelo en el otro ordenador con Archivo › Abrir.'],
            ['¿Necesito internet?', 'Para activar la app, y luego al menos una vez cada 30 días.'],
          ] },
          { id: 'benthic-plus', title: 'Benthic+', text: 'Suscribirse, gestionar o cancelar la suscripción.', faq: [
            ['¿Qué plan elijo?', (/** @type {(text: string, id: string, page?: string) => string} */ link) => `Benthic es gratis. Benthic Desktop, la app de escritorio, se compra una vez. Benthic+ es una suscripción que también incluye la app de escritorio; también existe de por vida, con un solo pago. ${link('Comparar los planes', '', 'compare')}.`],
            ['¿Cómo me suscribo?', 'En la app, abre Cuenta y luego «Descubrir Benthic+». El pago se hace con Google Play o el App Store.'],
            ['¿Cómo cancelo mi suscripción?', 'En las suscripciones de Google Play o del App Store, con la cuenta que pagó.'],
            ['¿Qué significa «Benthic+ de por vida»?', 'Un solo pago de $49.99 US, en Google Play o el App Store, para tener Benthic+ sin fecha de fin, mientras exista el servicio Benthic. Las mismas funciones que la suscripción anual. Nada que renovar, nada que cancelar. Si el servicio tuviera que terminar algún día, te avisaremos con al menos 90 días de antelación, para que puedas exportar tu diario y tus datos.'],
            ['¿Qué pasa con mis datos si lo dejo?', 'Tu diario se queda en tus dispositivos. Tus datos de Benthic+ siguen disponibles en solo lectura durante 30 días; expórtalos antes.'],
          ] },
        ],
        webdav: {
          title: 'Dónde encontrar la dirección WebDAV',
          items: [
            ['Nextcloud', 'En Archivos, abre los ajustes y copia la dirección de la sección WebDAV. Usa una contraseña de aplicación en lugar de la tuya.'],
            ['ownCloud', 'La dirección de tu ownCloud, seguida de <code>/remote.php/webdav</code>.'],
            ['kDrive (Infomaniak)', '<code>https://123456.connect.kdrive.infomaniak.com</code>: cambia 123456 por el número que sigue a «/drive/» en la dirección de tu kDrive, en el navegador. WebDAV no está incluido en todos los planes.'],
            ['Koofr', '<code>https://app.koofr.net/dav/Koofr</code>, con tu correo y una contraseña de aplicación, creada en las preferencias de tu cuenta.'],
            ['pCloud', '<code>https://webdav.pcloud.com</code> para una cuenta en Estados Unidos, <code>https://ewebdav.pcloud.com</code> para una cuenta en Europa.'],
            ['NAS Synology', 'La dirección de tu NAS, con <code>https://</code> delante y <code>:5006</code> detrás. Activa antes HTTPS en el paquete WebDAV Server.'],
            ['Otro proveedor', 'Busca «WebDAV» en su ayuda.'],
          ],
        },
        notFound: '¿No encuentras tu respuesta?',
        notFoundText: 'Escríbenos: te responde una persona, no un robot.',
      },
      compatible: {
        title: 'Compatibilidad: ordenadores de buceo y formatos de archivo',
        description: 'Los ordenadores de buceo y los archivos que Benthic y Benthic Desktop pueden leer y escribir.',
        heading: 'Ordenadores de buceo compatibles',
        sub: 'Descarga las inmersiones de tu ordenador de buceo en tu móvil, tableta u ordenador: Shearwater, Suunto, Mares, Scubapro, Cressi y muchos más, por Bluetooth. Benthic también importa los archivos de otros diarios de buceo.',
        computers: 'Ordenadores de buceo',
        computersId: 'ordenadores',
        intro: (n, m) => `El diario de buceo Benthic descarga tus inmersiones desde ${n} modelos de ${m} marcas, por Bluetooth.`,
        formats: 'Formatos de archivo',
        formatsId: 'formatos',
        formatsLead: 'Cambia de diario de buceo sin perder nada: Benthic importa archivos de Subsurface (.ssrf, .xml), UDDF, Garmin FIT, Shearwater Cloud, Suunto y CSV, y escribe formatos abiertos.',
        import: 'Importar',
        formatCount: (n) => `${n} formatos`,
        importWhere: 'En la app: «Importar un diario».',
        export: 'Exportar',
        exportWhere: 'En la app: «Exportar», desde el diario o una selección de inmersiones.',
        exportWhole: 'Todo el diario',
        formatSpec: 'Formato abierto: leer la especificación',
        exportDives: 'Inmersiones',
        exportElsewhere: 'En otras partes de la app',
        exportOthers: [
          ['Un sitio de buceo', 'Su posición, para un mapa o un GPS', ['.gpx']],
          ['El equipo', 'Inventario para imprimir o para una hoja de cálculo', ['.pdf', '.csv']],
        ],
        online: 'en línea',
        search: 'Busca tu modelo, p. ej. Perdix',
        searchShort: 'Busca tu modelo',
        brands: 'Marcas',
        models: (n) => `${n} modelos`,
        more: (n) => (n === 1 ? 'Ver 1 modelo más' : `Ver ${n} modelos más`),
        others: 'Otras marcas',
        othersId: 'otras-marcas',
        none: 'Ningún modelo coincide.',
      },
      onThisPage: 'En esta página',
      stopLabel: 'Parada 5 m',
      privacy: {
        title: 'Política de privacidad de Benthic',
        heading: 'Política de privacidad',
        description: 'Qué datos usa el diario de buceo Benthic, adónde van y cómo borrarlos.',
      },
      terms: {
        title: 'Condiciones de uso de Benthic+',
        heading: 'Condiciones de uso de Benthic+',
        description: 'Las condiciones de la suscripción Benthic+: tu diario, tus datos cifrados y el mapa compartido de sitios de buceo.',
      },
      freeTerms: {
        title: 'Condiciones de uso de la versión gratuita',
        heading: 'Condiciones de uso de la versión gratuita',
        description: 'Las condiciones de la versión gratuita de Benthic: software libre, tu diario sigue siendo tuyo, lo que va a Benthic, sin garantía.',
      },
      saleTerms: {
        title: 'Condiciones de venta de Benthic Desktop',
        heading: 'Condiciones de venta',
        description: 'La compra de Benthic Desktop: lo que compras, el pago con Paddle y el reembolso en 30 días.',
      },
      sourceLink: 'Código fuente',
      open: {
        title: 'Abrir en Benthic',
        heading: 'Este enlace se abre en la app Benthic',
        text: 'Lleva a una inmersión, un sitio o una herramienta de un diario Benthic. Si Benthic está instalado en este móvil o tableta, abre el enlace desde allí.',
        button: 'Abrir en la app',
        install: '¿Benthic aún no está instalado? Es un diario de buceo libre para móviles y tabletas; el código fuente es abierto.',
      },
    },
    false,
  ),
  ja: typeset(
    {
      locale: 'ja-JP',
      name: '日本語',
      languageLabel: '言語',
      nav: { desktop: 'Benthic Desktop', plus: 'Benthic+', news: '新着情報', help: 'ヘルプ' },
      consent: { title: 'Cookie', text: 'ご同意いただいた場合、このサイトはどのページが閲覧されたかを知るために Google Analytics の Cookie を使います。Benthic アプリ自体は何も計測しません。', policy: 'プライバシーポリシー', no: '拒否', yes: '同意する' },
      footer: { privacy: 'プライバシーポリシー', terms: 'Benthic+ 利用規約', freeTerms: '無料版の利用規約', saleTerms: '販売条件', source: 'ソースコード', write: 'お問い合わせ' },
      badges: { appStore: 'App Store からダウンロード', googlePlay: 'Google Play で手に入れよう' },
      price: { plus: '$12.99 US', plusPer: '年額（月あたり約$1）', plusLife: 'または買い切り$49.99 US（永久）', bureau: '$29.99 US', once: '買い切り' },
      home: {
        title: 'Benthic：すべての端末で使えるダイブログ',
        description: 'スマートフォン、タブレット、コンピューター向けのダイブログ。ダイブコンピューターからのダウンロード、プロファイル、統計、ダイブサイトの地図に対応。',
        heading: 'すべての端末で使えるダイブログ アプリ。',
        sub: 'iPhone と Android 向けの無料のダイブログ アプリ。ダイブコンピューターからデジタルのログブックへ、ワンステップでダイブを取り込めます。プロファイル、統計、ダイブサイトの地図も。',
        desktopButton: 'コンピューター向けの Benthic Desktop',
        shotAlt: 'Android タブレット上のダイブログ アプリ Benthic：ログブックとダイブの詳細',
        choose: 'ダイブログを選ぶ',
        chooseSub: 'スマートフォンとタブレットでは無料です。必要な機能だけを追加できます。',
        compareLink: 'Benthic と Benthic+ を比較',
        free: '無料',
        freeItems: ['スマートフォンとタブレット、Android と iPhone', 'ダイブコンピューターからのダウンロード', 'プランナー、ガスツール、統計', 'ログブックは端末に保存'],
        mostComplete: '最も充実',
        plusItems: ['Benthic のすべてに加えて、デスクトップアプリ', '端末間の同期と自動バックアップ', '器材、メンテナンス、ライセンス', 'メンテナンスの通知'],
        bureauItems: ['デスクトップアプリ：Windows、macOS、Linux', 'ログブックは好きな場所に保存', 'ログブックのエクスポートとインポート', 'サブスクリプションなし'],
        discover: 'Benthic Desktop を見る',
      },
      desktop: {
        title: 'Benthic Desktop：コンピューターで使うダイブログ',
        description: 'Windows、macOS、Linux 向けのダイブログ Benthic Desktop：$29.99 US の買い切り、サブスクリプションなし。',
        badge: 'Benthic Desktop',
        heading: 'あなたのダイブログを、コンピューターの大画面で。',
        sub: 'ダイブをダウンロードし、プロファイルを見比べ、大きな画面でプランを立てられます。ログブックは好きな場所に保存できます。たとえば Dropbox や OneDrive のフォルダーに。サブスクリプションは不要です。',
        priceLine: '買い切り、サブスクリプションなし',
        items: ['コンピューターで使う Benthic アプリ：Windows、macOS、Linux', 'ログブックは好きな場所に保存', 'ダイブコンピューターからのダウンロード、プランナー、統計', `${IMPORT_FORMAT_COUNT}種類のログブック形式をインポート、UDDF、Subsurface、CSV、PDF にエクスポート`],
        buy: 'Benthic Desktop を購入',
        secure: ['お支払いは Paddle で安全に処理されます。', 'アカウントは購入時に作成されます。'],
        havePlus: 'Benthic+ をお持ちですか？',
        havePlusText: 'デスクトップアプリは含まれています。ダウンロードして、サブスクリプションのメールアドレスでサインインしてください。',
        tryFirst: 'まず試してみたいですか？',
        tryFirstText: 'アプリをダウンロードして、サンプルのログブックで試せます。アカウントは不要です。',
        downloadLink: 'デスクトップアプリをダウンロード',
        systems: '対応 OS',
        systemItems: ['Windows 10 以降', 'macOS 12 以降', 'Linux（AppImage）'],
        heroPriceLine: '買い切り、サブスクリプションなし',
        heroPlus: 'Benthic+ をお持ちですか？ デスクトップアプリをダウンロード',
        shotAlt: 'Windows 上の Benthic Desktop：ログブックとダイブの詳細',
        questions: 'よくある質問',
        faq: [
          ['Benthic Desktop と Benthic+ のどちらを選べばよいですか？', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Benthic Desktop はコンピューター向けの買い切りです。ログブックは自分で開いて保存します。Benthic+ はサブスクリプションで、スマートフォンを含むすべての端末でログブックが自動的に同期され、使える機能も増えます。${compare('プランを比較する')}`],
          ['ログブックはどこに保存できますか？', '好きな場所に保存できます。コンピューター上の .benthic ファイル（たとえば Dropbox や OneDrive のフォルダー）、git リポジトリ、WebDAV サーバーのいずれかです。保存は ファイル › 保存（Ctrl+S、Mac では ⌘S）で行います。'],
          ['複数のコンピューターにインストールできますか？', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `はい。台数の制限なく、すべてのコンピューターにインストールできます。購入時のメールアドレスでサインインしてください。<strong>自動同期はありません。</strong>1台で保存して、もう1台で開きます。その間にログブックが変更されていた場合は、Benthic が知らせます。すべての端末で1つのログブックを使うなら、${compare('Benthic+')} を選んでください。`],
          ['手持ちのダイブコンピューターは使えますか？', (/** @type {string} */ link) => `Benthic Desktop は libdivecomputer ライブラリにより、Bluetooth で多くのダイブコンピューターを読み取れます。お使いの機種は${link}で確認してください。`],
        ],
        compatibleLink: '対応ダイブコンピューターの一覧',
      },
      buy: {
        title: 'Benthic Desktop を購入',
        description: 'Benthic Desktop を購入：買い切り、サブスクリプションなし。Windows、macOS、Linux 対応。',
        eyebrow: 'Benthic Desktop',
        heading: 'Benthic Desktop を購入',
        lead: '買い切り、サブスクリプションなし。Windows、macOS、Linux 対応。',
        step1: ['ステップ 1/2', 'お客様情報'],
        step2: ['ステップ 2/2', 'お支払い'],
        loading: 'お支払いフォームを読み込み中…',
        summary: 'ご注文内容',
        productSub: '買い切り · サブスクリプションなし',
        items: ['Windows、macOS、Linux', 'すべてのコンピューターで利用可', 'ログブックは好きな場所に保存'],
        price: '価格',
        taxes: '税金',
        total: '合計',
        taxesPending: '次のステップで計算されます',
        plusTaxes: (/** @type {string} */ p) => `${p} + 税`,
        converted: '価格はお住まいの国の通貨に換算されます。',
        show: '詳細',
        hide: '閉じる',
        trustPaddle: 'お支払いは販売代理店の Paddle が安全に処理します。カード情報が Benthic に送られることはありません。',
        trustAccount: 'アカウントは購入時に作成されます。このメールアドレスでアプリにサインインしてください。',
        trustTerms: '販売条件と返金',
        errorTitle: 'お支払いフォームが表示されません',
        errorText: 'コンテンツブロッカーまたはインターネット接続が原因の可能性があります。このサイトでブロッカーをオフにし、接続を確認してから、もう一度お試しください。',
        retry: 'もう一度試す',
      },
      thanks: {
        title: 'ありがとうございます：Benthic Desktop をご購入いただきました',
        description: 'Benthic Desktop をダウンロードして、購入時のメールアドレスでサインインしてください。',
        heading: 'ありがとうございます！ Benthic Desktop をご購入いただきました。',
        receipt: (email) => `領収書とこれらのリンクは、${email} 宛てのメールにも記載されています。`,
        step1: 'アプリをダウンロード',
        step2: 'インストールして Benthic を開く',
        install: { mac: 'macOS では、Benthic を「アプリケーション」フォルダーにドラッグします。', windows: 'Windows では、ダウンロードしたファイルを開き、インストーラーの案内に従います。', linux: 'Linux では、ダウンロードしたファイルに実行権限を付けてから開きます。' },
        step3: 'このメールアドレスで「サインイン」をタップ',
        step3NoEmail: '購入時のメールアドレスで「サインイン」をタップ',
        code: 'コードがメールで届きます。パスワードを覚える必要はありません。',
        problem: (write) => `問題がありましたか？ ${write}。`,
        others: (a, b) => `${a} 版または ${b} 版をダウンロード`,
        order: (n) => `注文番号 ${n}`,
      },
      compare: {
        title: 'Benthic、Benthic Desktop、Benthic+ を比較',
        description: '無料の Benthic アプリ、コンピューター向けの Benthic Desktop、サブスクリプションの Benthic+ を、機能ごとに比較します。',
        heading: 'Benthic ダイブログ アプリを比較',
        sub: 'モバイルアプリは無料で、ずっと無料です。Benthic Desktop はサブスクリプションなしでコンピューターに対応します。Benthic+ は、サーバーが必要な機能をすべて追加します。同期、バックアップ、器材、共有です。',
        free: '無料',
        freeText: 'ログブック、プランナー、ツールのすべてを、スマートフォンとタブレットで。',
        bureauText: 'サブスクリプションなしのデスクトップアプリ。Windows、macOS、Linux 対応で、ログブックは好きな場所に保存できます。',
        buy: 'Benthic Desktop を購入',
        buyNote: 'お支払いは Paddle で安全に処理 · サブスクリプションなし',
        mostComplete: '最も充実',
        plusText: 'Benthic のすべてに加えて、全端末での同期、バックアップ、器材、デスクトップアプリ。',
        plusNote: 'アプリをインストールして、アカウントから登録します。',
        all: 'すべての機能',
        included: '含まれる',
        notIncluded: '含まれない',
        groups: { logbook: 'ログブック', plan: 'プランと分析', sites: 'ダイブサイトと地図', devices: 'お使いの端末', gear: '器材とダイバー', buddies: 'バディ' },
        rows: {
          logbook: 'ログブック、トリップ、検索とフィルター',
          tripSheet: '充実したトリップページ：カバー写真、ダイブセンター、書類、思い出',
          species: `生き物：${SPECIES_COUNT.toLocaleString('ja-JP')}種以上の水生生物、写真と解説つき`,
          download: 'ダイブコンピューターからのダウンロード（Bluetooth）',
          import: `ログブックのインポート：Subsurface、UDDF、FIT、CSV を含む${IMPORT_FORMAT_COUNT}種類の形式`,
          health: 'Apple ヘルスケアと Garmin Connect からのインポート',
          merge: '手で記録したダイブとダウンロードしたダイブの統合',
          export: 'エクスポート、PDF シート、QR コード',
          gauge: '写真による残圧計の読み取り',
          planner: '本格的なダイブプランナー：減圧、複数のガス、リブリーザー',
          gasTools: 'ガスツール：EAD、MOD、最適な混合ガス、ブレンダー、脱飽和、飛行機搭乗までの待機',
          statistics: '統計とヒートマップ',
          siteMap: 'ダイブサイトを地図で表示',
          worldMap: 'ダイブサイトの世界地図',
          onDevice: 'ログブックは端末に保存',
          sync: '端末間の同期と自動バックアップ',
          anywhere: 'ログブックは好きな場所に保存（ファイル、git リポジトリ、WebDAV）',
          history: 'バージョン履歴と復元',
          encrypted: 'エンドツーエンドで暗号化された情報',
          desktopApp: 'デスクトップアプリ：Windows、macOS、Linux',
          media: '写真と動画をオンラインに保存',
          inventory: '器材の管理とメンテナンス',
          kits: '器材キット',
          otherGear: 'インナーウェアなどの器材',
          reminders: 'メンテナンスの通知',
          diverProfile: 'ダイバープロフィール',
          certifications: 'ライセンスと書類',
          profile: '緊急カード',
          trips: 'トリップ',
          gasAnalyses: 'ガス分析',
          validation: 'バディのサイン',
        },
        cells: { onComputer: 'コンピューター上', withBureau: 'Benthic Desktop で', withGit: 'git リポジトリで', tenGB: '10 GB', qrOrHand: 'QR コードまたは手書きサイン' },
        tryTitle: '携帯で無料の Subsurface 代替',
        tryText: 'Benthic は Subsurface のログブック（.ssrf、.xml）をインポートし、その形式でエクスポートします。ダイブのコア部分は Subsurface のオープンソースコードに由来します。Benthic は Subsurface プロジェクトとは提携していません。',
      },
      // « Quoi de neuf ? » and the three release-notes pages (task 2026-12-14-600); the notes are in app/src/release-notes.js.
      news: {
        title: 'Benthic の新着情報',
        description: 'Benthic、Benthic+、Benthic Desktop の最新バージョンでの変更点。',
        sub: '各プランの最新バージョンでの変更点です。お使いのものを選んでください。',
        version: (v) => `バージョン ${v}`,
        offers: { newsBenthic: '無料、スマートフォンとタブレット向け', newsPlus: 'サブスクリプション：すべての端末でログブックを利用', newsBureau: 'Windows、macOS、Linux 向けのアプリ' },
        all: 'すべての新着情報を見る',
        older: (link) => `過去のバージョンは GitHub の${link}にあります。`,
        olderLink: '変更履歴',
        heading: (name) => `${name} の新着情報`,
        subs: { newsBenthic: (v) => `スマートフォンとタブレット向けアプリのバージョン ${v} での変更点です。`, newsPlus: (v) => `すべての端末でのバージョン ${v} での変更点です。`, newsBureau: (v) => `バージョン ${v} での変更点です。` },
        buttons: { newsBenthic: 'Benthic を見る', newsPlus: 'Benthic+ を見る', newsBureau: 'Benthic Desktop をダウンロード' },
        previous: '以前のバージョンの新着情報',
      },
      download: {
        title: 'Benthic Desktop をダウンロード',
        description: 'macOS、Windows、Linux 向けの Benthic Desktop インストーラー。',
        heading: 'Benthic Desktop をダウンロード',
        version: (v) => `Benthic Desktop · バージョン ${v}`,
        anySystem: 'Windows、macOS、Linux 対応。',
        onComputer: 'アプリをインストールするには、コンピューターでこのページを開いてください。',
        appImage: 'AppImage ファイル',
        sub: (installer) => `${installer}。アプリをダウンロードして、購入または Benthic+ のサブスクリプションでサインインするか、サンプルのログブックで試してください。`,
        buttonFor: (s) => `${s} 版をダウンロード`,
        otherSystems: (links) => `ほかの OS：${links}`,
        news: (v) => `バージョン ${v} の新着情報`,
        forYou: 'お使いのコンピューター向け',
        for: (s) => `${s} 向けの Benthic Desktop`,
        button: 'ダウンロード',
        mb: 'MB',
        requirement: { mac: 'macOS 12 以降', windows: 'Windows 10 以降', linux: 'AppImage' },
        afterTitle: 'インストールのあと',
        steps: [
          ['Benthic をインストール', 'ダウンロードしたファイルを開き、インストールの手順に従います。'],
          ['サインイン', 'Benthic を開き、購入時または Benthic+ のサブスクリプションのメールアドレスで「サインイン」をタップします。'],
          ['コードを入力', 'Benthic がメールでコードを送ります。入力すると、ログブックの準備が整います。'],
        ],
        noPlan: (desktop, mail) => `まだプランがありませんか？ ${desktop}。または、アプリを開いてサンプルのログブックで試してください。ご質問は ${mail}`,
        discover: 'Benthic Desktop を見る',
      },
      help: {
        title: 'ヘルプ：Benthic',
        description: 'Benthic、Benthic Desktop、Benthic+ についてのよくある質問と回答。',
        heading: 'ヘルプ',
        sub: 'Benthic、Benthic Desktop、Benthic+ についてのよくある質問と回答です。',
        topics: [
          { id: 'getting-started', title: 'はじめに', text: 'アプリのインストール、サインイン、サンプルのログブックを試す。', faq: [
            ['どうやって始めますか？', 'Google Play または App Store から Benthic をインストールし、ログブックを作成するか、お持ちのログブックをインポートします。コンピューターでは、デスクトップアプリをダウンロードしてください。'],
            ['アカウントなしで試せますか？', 'はい。アプリを開いて「サンプルのログブックを試す」を選びます。何も保存されません。'],
            ['どうやってサインインしますか？', '「サインイン」をタップして、メールアドレスを入力します。コードが届きます。パスワードを覚える必要はありません。'],
          ] },
          { id: 'logbook', title: 'ログブック', text: 'インポート、エクスポート、ダイブのダウンロード。', faq: [
            ['どのダイブコンピューターに対応していますか？', (/** @type {(text: string, id: string) => string} */ link) => `Bluetooth で接続する、ほとんどの機種に対応しています。Benthic は libdivecomputer ライブラリを使っています。${link('対応ダイブコンピューターの一覧を見る', 'dive-computers')}。`],
            ['以前のログブックをインポートするには？', (/** @type {(text: string, id: string) => string} */ link) => `「ログブックをインポート」を開きます。Benthic は Subsurface、UDDF、FIT、CSV を含む${IMPORT_FORMAT_COUNT}種類の形式と、divelogs.de のアカウントを読み取れます。${link('対応形式の一覧を見る', 'formats')}。`],
            ['ログブックのコピーを残すには？', `Benthic ファイル（.benthic）にエクスポートします。器材、プロファイル、設定を含む、ログブックのすべてが入ります。Benthic+ のサブスクリプションでは、バックアップは自動です。形式はオープンです：<a href="${FORMAT_SPEC}">仕様を読む</a>。`],
          ] },
          { id: 'desktop', title: 'Benthic Desktop', text: 'デスクトップアプリの有効化、コンピューターの変更。', faq: [
            ['Benthic Desktop を有効にするには？', 'デスクトップアプリを開き、購入時のメールアドレスで「サインイン」をタップします。'],
            ['ログブックを別のコンピューターに移すには？', '両方のコンピューターから見えるフォルダー（たとえば Dropbox や OneDrive）、git リポジトリ、または WebDAV サーバーに保存します。そのあと、もう一方のコンピューターで ファイル › 開く… から開きます。'],
            ['インターネット接続は必要ですか？', 'アプリの有効化のときと、その後は30日に1回以上必要です。'],
          ] },
          { id: 'benthic-plus', title: 'Benthic+', text: '登録、サブスクリプションの管理、解約。', faq: [
            ['どのプランを選べばよいですか？', (/** @type {(text: string, id: string, page?: string) => string} */ link) => `Benthic は無料です。デスクトップアプリの Benthic Desktop は買い切りです。Benthic+ はサブスクリプションで、デスクトップアプリも含まれます。1回の支払いでずっと使える永久版もあります。${link('プランを比較する', '', 'compare')}。`],
            ['どうやって登録しますか？', 'アプリで「アカウント」を開き、「Benthic+ を見る」を選びます。お支払いは Google Play または App Store で行います。'],
            ['サブスクリプションを解約するには？', 'Google Play または App Store のサブスクリプション画面から、支払いに使ったアカウントで解約します。'],
            ['「Benthic+ 永久版」とは？', 'Google Play または App Store で $49.99 US を1回支払うと、Benthic のサービスが続くかぎり、期限なしで Benthic+ を使えます。機能は年額プランと同じです。更新も解約も不要です。万一サービスを終了する場合は、ログブックとデータをエクスポートできるよう、少なくとも90日前にお知らせします。'],
            ['やめた場合、データはどうなりますか？', 'ログブックはお使いの端末に残ります。Benthic+ のデータは30日間、読み取り専用で利用できます。それまでにエクスポートしてください。'],
          ] },
        ],
        webdav: {
          title: 'WebDAV のアドレスの調べ方',
          items: [
            ['Nextcloud', '「ファイル」で設定を開き、WebDAV の欄のアドレスをコピーします。ご自分のパスワードではなく、アプリパスワードを使ってください。'],
            ['ownCloud', 'お使いの ownCloud のアドレスのあとに <code>/remote.php/webdav</code> を付けます。'],
            ['kDrive（Infomaniak）', '<code>https://123456.connect.kdrive.infomaniak.com</code>：123456 の部分は、ブラウザーで開いた kDrive のアドレスで「/drive/」の後ろにある番号に置き換えます。WebDAV はすべてのプランに含まれているわけではありません。'],
            ['Koofr', '<code>https://app.koofr.net/dav/Koofr</code>。メールアドレスと、アカウントの設定で作成したアプリ専用パスワードを使います。'],
            ['pCloud', 'アメリカのアカウントは <code>https://webdav.pcloud.com</code>、ヨーロッパのアカウントは <code>https://ewebdav.pcloud.com</code> です。'],
            ['Synology NAS', 'NAS のアドレスの前に <code>https://</code>、後ろに <code>:5006</code> を付けます。先に、WebDAV Server パッケージで HTTPS をオンにしてください。'],
            ['その他のプロバイダー', 'そのヘルプで「WebDAV」を検索してください。'],
          ],
        },
        notFound: '答えが見つかりませんか？',
        notFoundText: 'お問い合わせください。ロボットではなく、人がお答えします。',
      },
      compatible: {
        title: '対応状況：ダイブコンピューターとファイル形式',
        description: 'Benthic と Benthic Desktop が読み書きできるダイブコンピューターとファイル。',
        heading: '対応ダイブコンピューター',
        sub: 'ダイブコンピューターから、スマートフォン、タブレット、コンピューターへダウンロードできます。Shearwater、Suunto、Mares、Scubapro、Cressi などに、Bluetooth で対応。ほかのダイブログのファイルもインポートできます。',
        computers: 'ダイブコンピューター',
        computersId: 'dive-computers',
        intro: (n, m) => `Benthic ダイブログ アプリは、${m}ブランドの${n}機種から、Bluetooth でダイブをダウンロードします。`,
        formats: 'ファイル形式',
        formatsId: 'formats',
        formatsLead: '何も失わずにダイブログ アプリを乗り換えられます。Benthic は Subsurface（.ssrf、.xml）、UDDF、Garmin FIT、Shearwater Cloud、Suunto、CSV のファイルをインポートし、オープンな形式で書き出します。',
        import: 'インポート',
        formatCount: (n) => `${n}種類の形式`,
        importWhere: 'アプリでは「ログブックをインポート」。',
        export: 'エクスポート',
        exportWhere: 'アプリでは「エクスポート」。ログブック、または選んだダイブから行います。',
        exportWhole: 'ログブック全体',
        formatSpec: 'オープンな形式：仕様を読む',
        exportDives: 'ダイブ',
        exportElsewhere: 'アプリのほかの場所',
        exportOthers: [
          ['ダイブサイト', '地図や GPS 用の位置情報', ['.gpx']],
          ['器材', '印刷用、または表計算用の一覧', ['.pdf', '.csv']],
        ],
        online: 'オンライン',
        search: '機種を検索（例：Perdix）',
        searchShort: '機種を検索',
        brands: 'ブランド',
        models: (n) => `${n}機種`,
        more: (n) => (n === 1 ? 'あと1機種を表示' : `あと${n}機種を表示`),
        others: 'その他のブランド',
        othersId: 'other-brands',
        none: '該当する機種はありません。',
      },
      onThisPage: 'このページの内容',
      stopLabel: '5 m 停止',
      privacy: {
        title: 'Benthic プライバシーポリシー',
        heading: 'プライバシーポリシー',
        description: 'Benthic ダイブログが使うデータ、その送り先、消去の方法。',
      },
      terms: {
        title: 'Benthic+ 利用規約',
        heading: 'Benthic+ 利用規約',
        description: 'Benthic+ サブスクリプションの規約：ログブック、暗号化されたデータ、共有されるダイブサイトの地図。',
      },
      freeTerms: {
        title: '無料版の利用規約',
        heading: '無料版の利用規約',
        description: 'Benthic 無料版の規約：フリーソフトウェア、ログブックはお客様のもの、Benthic に送られる情報、無保証。',
      },
      saleTerms: {
        title: 'Benthic Desktop の販売条件',
        heading: '販売条件',
        description: 'Benthic Desktop の購入：購入内容、Paddle によるお支払い、30日間の返金。',
      },
      sourceLink: 'ソースコード',
      open: {
        title: 'Benthic で開く',
        heading: 'このリンクは Benthic アプリで開きます',
        text: 'Benthic のダイブログにあるダイブ、ダイブサイト、ツールにつながるリンクです。このスマートフォンまたはタブレットに Benthic が入っている場合は、そこからリンクを開いてください。',
        button: 'アプリで開く',
        install: 'Benthic をまだインストールしていませんか？ スマートフォンとタブレット向けの無料のダイブログで、ソースコードは公開されています。',
      },
    },
    false,
  ),
  it: typeset(
    {
      locale: 'it-IT',
      name: 'Italiano',
      languageLabel: 'Lingua',
      nav: { desktop: 'Benthic Desktop', plus: 'Benthic+', news: 'Novità', help: 'Aiuto' },
      consent: { title: 'Cookie', text: 'Con il tuo consenso, questo sito usa i cookie di Google Analytics per sapere quali pagine vengono visitate. L’app Benthic non misura nulla.', policy: 'Informativa sulla privacy', no: 'Rifiuta', yes: 'Accetta' },
      footer: { privacy: 'Informativa sulla privacy', terms: 'Condizioni d’uso di Benthic+', freeTerms: 'Condizioni della versione gratuita', saleTerms: 'Condizioni di vendita', source: 'Codice sorgente', write: 'Scrivici' },
      badges: { appStore: 'Scaricala dall’App Store', googlePlay: 'Disponibile su Google Play' },
      price: { plus: '$12.99 US', plusPer: 'all’anno (circa $1 al mese)', plusLife: 'oppure $49.99 US una volta, a vita', bureau: '$29.99 US', once: 'pagamento unico' },
      home: {
        title: 'Benthic: il logbook per immersioni su tutti i tuoi dispositivi',
        description: 'Un logbook per immersioni su telefono, tablet e computer: download dal computer subacqueo, profili, statistiche e una mappa dei tuoi siti.',
        heading: 'L’app logbook per immersioni, su tutti i tuoi dispositivi.',
        sub: 'Un logbook subacqueo digitale e gratuito per iPhone e Android. Le tue immersioni passano dal computer subacqueo al logbook in un solo gesto: profili, statistiche e una mappa dei tuoi siti.',
        desktopButton: 'Benthic Desktop per computer',
        shotAlt: 'L’app logbook per immersioni Benthic su un tablet Android: il logbook e i dettagli di un’immersione',
        choose: 'Scegli il tuo logbook per immersioni',
        chooseSub: 'L’app è gratuita su telefono e tablet. Paghi solo per ciò che vuoi in più.',
        compareLink: 'Confronta Benthic e Benthic+',
        free: 'Gratis',
        freeItems: ['Telefono e tablet, Android e iPhone', 'Download dal tuo computer subacqueo', 'Pianificatore, strumenti per i gas e statistiche', 'Il tuo logbook, salvato sul dispositivo'],
        mostComplete: 'Il più completo',
        plusItems: ['Tutto Benthic, più l’app per computer', 'Sincronizzazione tra dispositivi e backup automatico', 'Attrezzatura, manutenzione e brevetti', 'Promemoria di manutenzione'],
        bureauItems: ['L’app per computer: Windows, macOS e Linux', 'Il tuo logbook, salvato dove vuoi', 'Esportazione e importazione di logbook', 'Nessun abbonamento'],
        discover: 'Scopri Benthic Desktop',
      },
      desktop: {
        title: 'Benthic Desktop: il tuo logbook per immersioni sul computer',
        description: 'Benthic Desktop, il logbook per immersioni per Windows, macOS e Linux: $29.99 US con pagamento unico, senza abbonamento.',
        badge: 'Benthic Desktop',
        heading: 'Il tuo logbook, in grande, sul tuo computer.',
        sub: 'Scarica le tue immersioni, confronta i profili e pianifica su uno schermo grande. Salva il logbook dove vuoi, per esempio nella tua cartella Dropbox o OneDrive, senza abbonamento.',
        priceLine: 'pagamento unico, senza abbonamento',
        items: ['L’app Benthic sui tuoi computer: Windows, macOS e Linux', 'Il tuo logbook, salvato dove vuoi', 'Download dal computer subacqueo, pianificatore, statistiche', `Importazione da ${IMPORT_FORMAT_COUNT} formati di logbook, esportazione in UDDF, Subsurface, CSV e PDF`],
        buy: 'Acquista Benthic Desktop',
        secure: ['Pagamento sicuro con Paddle.', 'Il tuo account viene creato con l’acquisto.'],
        havePlus: 'Hai già Benthic+?',
        havePlusText: 'L’app per computer è inclusa. Scaricala e accedi con l’e-mail del tuo abbonamento.',
        tryFirst: 'Vuoi provarla prima?',
        tryFirstText: 'Scarica l’app ed esplorala con un logbook di esempio, senza account.',
        downloadLink: 'Scarica l’app per computer',
        systems: 'Sistemi',
        systemItems: ['Windows 10 o successivo', 'macOS 12 o successivo', 'Linux (AppImage)'],
        heroPriceLine: 'pagamento unico, senza abbonamento',
        heroPlus: 'Hai Benthic+? Scarica l’app per computer',
        shotAlt: 'Benthic Desktop su Windows: il logbook e i dettagli di un’immersione',
        questions: 'Domande',
        faq: [
          ['Benthic Desktop o Benthic+?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Benthic Desktop è un acquisto unico per il computer: sei tu ad aprire e salvare il logbook. Benthic+ è un abbonamento che lo sincronizza da solo su tutti i tuoi dispositivi, telefono compreso, e offre più funzioni. ${compare('Confronta i piani')}`],
          ['Dove posso salvare il mio logbook?', 'Dove vuoi: in un file .benthic sul tuo computer, per esempio nella tua cartella Dropbox o OneDrive, in un repository git o su un server WebDAV. Salva con File › Salva (Ctrl+S, oppure ⌘S su Mac).'],
          ['Posso installarlo su più computer?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Sì, su tutti i tuoi computer, senza limiti: accedi con l’e-mail del tuo acquisto. <strong>Nessuna sincronizzazione automatica:</strong> salvi su un computer e apri sull’altro. Se nel frattempo il logbook è cambiato, Benthic ti avvisa. Per un solo logbook su tutti i tuoi dispositivi, scegli ${compare('Benthic+')}.`],
          ['Il mio computer subacqueo è compatibile?', (/** @type {string} */ link) => `Benthic Desktop legge la maggior parte dei computer subacquei, via Bluetooth, grazie alla libreria libdivecomputer. Cerca il tuo nell’${link}.`],
        ],
        compatibleLink: 'elenco dei computer subacquei compatibili',
      },
      buy: {
        title: 'Acquista Benthic Desktop',
        description: 'Acquista Benthic Desktop: pagamento unico, senza abbonamento, per Windows, macOS e Linux.',
        eyebrow: 'Benthic Desktop',
        heading: 'Acquista Benthic Desktop',
        lead: 'Pagamento unico, senza abbonamento. Windows, macOS e Linux.',
        step1: ['Passo 1 di 2', 'I tuoi dati'],
        step2: ['Passo 2 di 2', 'Pagamento'],
        loading: 'Caricamento del modulo di pagamento…',
        summary: 'Il tuo ordine',
        productSub: 'Pagamento unico · senza abbonamento',
        items: ['Windows, macOS e Linux', 'Su tutti i tuoi computer', 'Il tuo logbook, salvato dove vuoi'],
        price: 'Prezzo',
        taxes: 'Imposte',
        total: 'Totale',
        taxesPending: 'Calcolate al passo successivo',
        plusTaxes: (/** @type {string} */ p) => `${p} + imposte`,
        converted: 'Prezzo convertito nella valuta del tuo paese.',
        show: 'Dettagli',
        hide: 'Nascondi',
        trustPaddle: 'Pagamento sicuro con Paddle, il nostro rivenditore. La tua carta non viene mai inviata a Benthic.',
        trustAccount: 'Il tuo account viene creato con l’acquisto: accedi all’app con questa e-mail.',
        trustTerms: 'Condizioni di vendita e rimborso',
        errorTitle: 'Il modulo di pagamento non compare',
        errorText: 'Può essere un blocco dei contenuti o la connessione a internet. Disattiva il blocco per questo sito, controlla la connessione e riprova.',
        retry: 'Riprova',
      },
      thanks: {
        title: 'Grazie: Benthic Desktop è tuo',
        description: 'Scarica Benthic Desktop e accedi con l’e-mail del tuo acquisto.',
        heading: 'Grazie! Benthic Desktop è tuo.',
        receipt: (email) => `La ricevuta e questi link sono anche nella tua e-mail, a ${email}.`,
        step1: 'Scarica l’app',
        step2: 'Installala e apri Benthic',
        install: { mac: 'Su macOS, trascina Benthic in Applicazioni.', windows: 'Su Windows, apri il file scaricato e segui il programma di installazione.', linux: 'Su Linux, rendi eseguibile il file scaricato e aprilo.' },
        step3: 'Tocca “Accedi” con questo indirizzo',
        step3NoEmail: 'Tocca “Accedi” con l’e-mail del tuo acquisto',
        code: 'Riceverai un codice per e-mail. Nessuna password da ricordare.',
        problem: (write) => `Un problema? ${write}.`,
        others: (a, b) => `Scarica per ${a} o ${b}`,
        order: (n) => `Ordine n. ${n}`,
      },
      compare: {
        title: 'Benthic, Benthic Desktop o Benthic+: il confronto',
        description: 'L’app gratuita Benthic, Benthic Desktop per computer e l’abbonamento Benthic+, funzione per funzione.',
        heading: 'Confronta le app logbook per immersioni Benthic',
        sub: 'L’app per telefono è gratuita, e lo resterà. Benthic Desktop la porta sul tuo computer, senza abbonamento. Benthic+ aggiunge tutto ciò che richiede i nostri server: sincronizzazione, backup, la tua attrezzatura e la condivisione.',
        free: 'Gratis',
        freeText: 'Il logbook completo, il pianificatore e gli strumenti, su telefono e tablet.',
        bureauText: 'L’app per computer, senza abbonamento. Windows, macOS e Linux; salvi il logbook dove vuoi.',
        buy: 'Acquista Benthic Desktop',
        buyNote: 'Pagamento sicuro con Paddle · Senza abbonamento',
        mostComplete: 'Il più completo',
        plusText: 'Tutto Benthic, più la sincronizzazione su tutti i tuoi dispositivi, il backup, la tua attrezzatura e l’app per computer.',
        plusNote: 'Installa l’app e abbonati da Account.',
        all: 'Tutte le funzioni',
        included: 'Incluso',
        notIncluded: 'Non incluso',
        groups: { logbook: 'Il logbook', plan: 'Pianificare e analizzare', sites: 'Siti e mappe', devices: 'I tuoi dispositivi', gear: 'Attrezzatura e subacqueo', buddies: 'Compagni' },
        rows: {
          logbook: 'Logbook, viaggi, ricerca e filtri',
          tripSheet: 'Scheda del viaggio completa: copertina, diving center, documenti, ricordi',
          species: `Fauna e flora: più di ${SPECIES_COUNT.toLocaleString('it-IT')} specie acquatiche, con foto e descrizione`,
          download: 'Download dal computer subacqueo (Bluetooth)',
          import: `Importazione di logbook: ${IMPORT_FORMAT_COUNT} formati, tra cui Subsurface, UDDF, FIT e CSV`,
          health: 'Importazione da Apple Salute e Garmin Connect',
          merge: 'Unione delle immersioni annotate a mano con quelle scaricate',
          export: 'Esportazione, scheda PDF e codice QR',
          gauge: 'Lettura del manometro con una foto',
          planner: 'Pianificatore completo delle immersioni: decompressione, più gas, rebreather',
          gasTools: 'Strumenti per i gas: EAD, MOD, miscela migliore, miscelatore, desaturazione e attesa prima del volo',
          statistics: 'Statistiche e mappa di calore',
          siteMap: 'I tuoi siti su una mappa',
          worldMap: 'Mappa mondiale dei siti di immersione',
          onDevice: 'Logbook salvato sul dispositivo',
          sync: 'Sincronizzazione tra dispositivi e backup automatico',
          anywhere: 'Logbook salvato dove vuoi (file, repository git, WebDAV)',
          history: 'Cronologia delle versioni e ripristino',
          encrypted: 'Dati cifrati end-to-end',
          desktopApp: 'App per computer: Windows, macOS e Linux',
          media: 'Foto e video salvati online',
          inventory: 'Inventario dell’attrezzatura e manutenzione',
          kits: 'Kit di attrezzatura',
          otherGear: 'Sottomuta termico e altra attrezzatura',
          reminders: 'Promemoria di manutenzione',
          diverProfile: 'Profilo del subacqueo',
          certifications: 'Brevetti e documenti',
          profile: 'Scheda di emergenza',
          trips: 'Viaggi',
          gasAnalyses: 'Analisi dei gas',
          validation: 'Firmato da un compagno di immersione',
        },
        cells: { onComputer: 'Sul computer', withBureau: 'Con Benthic Desktop', withGit: 'Con un repository git', tenGB: '10 GB', qrOrHand: 'Codice QR o firma autografa' },
        tryTitle: 'Un’alternativa a Subsurface, gratis sul telefono',
        tryText: 'Benthic importa il tuo logbook di Subsurface (.ssrf, .xml) ed esporta nel suo formato. Il suo motore di immersione viene dal codice aperto di Subsurface. Benthic non è affiliato al progetto Subsurface.',
      },
      news: {
        title: 'Novità di Benthic',
        description: 'Cosa è cambiato nell’ultima versione di Benthic, Benthic+ e Benthic Desktop.',
        sub: 'Cosa è cambiato nell’ultima versione di ogni offerta. Scegli la tua.',
        version: (v) => `Versione ${v}`,
        offers: { newsBenthic: 'Gratis, per telefono e tablet', newsPlus: 'L’abbonamento: il tuo logbook su tutti i tuoi dispositivi', newsBureau: 'L’app per Windows, macOS e Linux' },
        all: 'Tutte le novità',
        older: (link) => `Le versioni precedenti sono nel ${link}, su GitHub.`,
        olderLink: 'registro delle modifiche',
        heading: (name) => `Novità di ${name}`,
        subs: { newsBenthic: (v) => `Cosa è cambiato nella versione ${v} dell’app per telefono e tablet.`, newsPlus: (v) => `Cosa è cambiato nella versione ${v}, su tutti i tuoi dispositivi.`, newsBureau: (v) => `Cosa è cambiato nella versione ${v}.` },
        buttons: { newsBenthic: 'Scopri Benthic', newsPlus: 'Scopri Benthic+', newsBureau: 'Scarica Benthic Desktop' },
        previous: 'Novità delle versioni precedenti',
      },
      download: {
        title: 'Scarica Benthic Desktop',
        description: 'I programmi di installazione di Benthic Desktop per macOS, Windows e Linux.',
        heading: 'Scarica Benthic Desktop',
        version: (v) => `Benthic Desktop · Versione ${v}`,
        anySystem: 'Per Windows, macOS e Linux.',
        onComputer: 'Apri questa pagina sul tuo computer per installare l’app.',
        appImage: 'Un file AppImage',
        sub: (installer) => `${installer}. Scarica l’app e accedi con il tuo acquisto o il tuo abbonamento a Benthic+, oppure provala con un logbook di esempio.`,
        buttonFor: (s) => `Scarica per ${s}`,
        otherSystems: (links) => `Altri sistemi: ${links}`,
        news: (v) => `Novità della versione ${v}`,
        forYou: 'Per il tuo computer',
        for: (s) => `Benthic Desktop per ${s}`,
        button: 'Scarica',
        mb: 'MB',
        requirement: { mac: 'macOS 12 o successivo', windows: 'Windows 10 o successivo', linux: 'AppImage' },
        afterTitle: 'Dopo l’installazione',
        steps: [
          ['Installa Benthic', 'Apri il file scaricato e segui i passaggi dell’installazione.'],
          ['Accedi', 'Apri Benthic e tocca “Accedi” con l’e-mail del tuo acquisto o del tuo abbonamento a Benthic+.'],
          ['Inserisci il codice', 'Benthic ti invia un codice per e-mail. Inseriscilo: il tuo logbook è pronto.'],
        ],
        noPlan: (desktop, mail) => `Ancora nessun piano? ${desktop}, oppure apri l’app e provala con un logbook di esempio. Una domanda? ${mail}`,
        discover: 'Scopri Benthic Desktop',
      },
      help: {
        title: 'Aiuto: Benthic',
        description: 'Risposte alle domande più frequenti su Benthic, Benthic Desktop e Benthic+.',
        heading: 'Aiuto',
        sub: 'Risposte alle domande più frequenti su Benthic, Benthic Desktop e Benthic+.',
        topics: [
          { id: 'primi-passi', title: 'Primi passi', text: 'Installare l’app, accedere, provare il logbook di esempio.', faq: [
            ['Come comincio?', 'Installa Benthic da Google Play o dall’App Store, poi crea un logbook o importa il tuo. Sul computer, scarica l’app per computer.'],
            ['Posso provarla senza account?', 'Sì. Apri l’app e scegli “Prova con un logbook di esempio”. Non viene salvato nulla.'],
            ['Come accedo?', 'Tocca “Accedi” e scrivi la tua e-mail. Ricevi un codice; nessuna password da ricordare.'],
          ] },
          { id: 'logbook', title: 'Il tuo logbook', text: 'Importare, esportare, scaricare le tue immersioni.', faq: [
            ['Quali computer subacquei sono compatibili?', (/** @type {(text: string, id: string) => string} */ link) => `La maggior parte dei modelli che si collegano via Bluetooth. Benthic usa la libreria libdivecomputer. ${link('Vedi l’elenco dei computer compatibili', 'computer-subacquei')}.`],
            ['Come importo il mio vecchio logbook?', (/** @type {(text: string, id: string) => string} */ link) => `Apri “Importa un logbook”: Benthic legge ${IMPORT_FORMAT_COUNT} formati, tra cui Subsurface, UDDF, FIT e CSV, oltre al tuo account divelogs.de. ${link('Vedi l’elenco dei formati', 'formati')}.`],
            ['Come salvo una copia del mio logbook?', `Esportalo in un file Benthic (.benthic): tutto il logbook, con la tua attrezzatura, il tuo profilo e le tue impostazioni. Con l’abbonamento Benthic+, il backup è automatico. Il formato è aperto: <a href="${FORMAT_SPEC}">leggi la specifica</a>.`],
          ] },
          { id: 'bureau', title: 'Benthic Desktop', text: 'Attivare l’app per computer, cambiare computer.', faq: [
            ['Come attivo Benthic Desktop?', 'Apri l’app per computer e tocca “Accedi” con l’e-mail del tuo acquisto.'],
            ['Come passo il mio logbook da un computer all’altro?', 'Salvalo in una cartella visibile da entrambi i computer (per esempio Dropbox o OneDrive), in un repository git o su un server WebDAV, e aprilo sull’altro computer con File › Apri.'],
            ['Mi serve internet?', 'Per attivare l’app, e poi almeno una volta ogni 30 giorni.'],
          ] },
          { id: 'benthic-plus', title: 'Benthic+', text: 'Abbonarsi, gestire o annullare l’abbonamento.', faq: [
            ['Quale piano scelgo?', (/** @type {(text: string, id: string, page?: string) => string} */ link) => `Benthic è gratuito. Benthic Desktop, l’app per computer, si acquista una volta sola. Benthic+ è un abbonamento che include anche l’app per computer; esiste anche a vita, con un solo pagamento. ${link('Confronta i piani', '', 'compare')}.`],
            ['Come mi abbono?', 'Nell’app, apri Account e poi “Scopri Benthic+”. Il pagamento avviene con Google Play o con l’App Store.'],
            ['Come annullo l’abbonamento?', 'Negli abbonamenti di Google Play o dell’App Store, con l’account che ha pagato.'],
            ['Cosa vuol dire “Benthic+ a vita”?', 'Un solo pagamento di $49.99 US, su Google Play o sull’App Store, per Benthic+ senza data di fine, finché esiste il servizio Benthic. Le stesse funzioni dell’abbonamento annuale. Niente da rinnovare, niente da annullare. Se un giorno il servizio dovesse chiudere, ti avviseremo almeno 90 giorni prima, così potrai esportare il tuo logbook e i tuoi dati.'],
            ['Cosa succede ai miei dati se smetto?', 'Il tuo logbook resta sui tuoi dispositivi. I tuoi dati di Benthic+ restano disponibili in sola lettura per 30 giorni; esportali prima.'],
          ] },
        ],
        webdav: {
          title: 'Dove trovare l’indirizzo WebDAV',
          items: [
            ['Nextcloud', 'In File, apri le impostazioni e copia l’indirizzo della sezione WebDAV. Usa una password per le app al posto della tua.'],
            ['ownCloud', 'L’indirizzo del tuo ownCloud, seguito da <code>/remote.php/webdav</code>.'],
            ['kDrive (Infomaniak)', '<code>https://123456.connect.kdrive.infomaniak.com</code>: sostituisci 123456 con il numero che segue “/drive/” nell’indirizzo del tuo kDrive, nel browser. WebDAV non è incluso in tutti i piani.'],
            ['Koofr', '<code>https://app.koofr.net/dav/Koofr</code>, con la tua e-mail e una password per le app, creata nelle preferenze del tuo account.'],
            ['pCloud', '<code>https://webdav.pcloud.com</code> per un account negli Stati Uniti, <code>https://ewebdav.pcloud.com</code> per un account in Europa.'],
            ['NAS Synology', 'L’indirizzo del tuo NAS, con <code>https://</code> davanti e <code>:5006</code> dietro. Attiva prima HTTPS nel pacchetto WebDAV Server.'],
            ['Altro fornitore', 'Cerca “WebDAV” nella sua guida.'],
          ],
        },
        notFound: 'Non trovi la tua risposta?',
        notFoundText: 'Scrivici: ti risponde una persona, non un robot.',
      },
      compatible: {
        title: 'Compatibilità: computer subacquei e formati di file',
        description: 'I computer subacquei e i file che Benthic e Benthic Desktop possono leggere e scrivere.',
        heading: 'Computer subacquei compatibili',
        sub: 'Scarica le immersioni dal tuo computer subacqueo sul telefono, sul tablet o sul computer: Shearwater, Suunto, Mares, Scubapro, Cressi e molti altri, via Bluetooth. Benthic importa anche i file di altri logbook.',
        computers: 'Computer subacquei',
        computersId: 'computer-subacquei',
        intro: (n, m) => `Il logbook per immersioni Benthic scarica le tue immersioni da ${n} modelli di ${m} marche, via Bluetooth.`,
        formats: 'Formati di file',
        formatsId: 'formati',
        formatsLead: 'Cambia logbook senza perdere nulla: Benthic importa file di Subsurface (.ssrf, .xml), UDDF, Garmin FIT, Shearwater Cloud, Suunto e CSV, e scrive formati aperti.',
        import: 'Importa',
        formatCount: (n) => `${n} formati`,
        importWhere: 'Nell’app: “Importa un logbook”.',
        export: 'Esporta',
        exportWhere: 'Nell’app: “Esporta”, dal logbook o da una selezione di immersioni.',
        exportWhole: 'Tutto il logbook',
        formatSpec: 'Formato aperto: leggi la specifica',
        exportDives: 'Immersioni',
        exportElsewhere: 'In altre parti dell’app',
        exportOthers: [
          ['Un sito di immersione', 'La sua posizione, per una mappa o un GPS', ['.gpx']],
          ['L’attrezzatura', 'Inventario da stampare o per un foglio di calcolo', ['.pdf', '.csv']],
        ],
        online: 'online',
        search: 'Cerca il tuo modello, per es. Perdix',
        searchShort: 'Cerca il tuo modello',
        brands: 'Marche',
        models: (n) => `${n} modelli`,
        more: (n) => (n === 1 ? 'Vedi 1 modello in più' : `Vedi altri ${n} modelli`),
        others: 'Altre marche',
        othersId: 'altre-marche',
        none: 'Nessun modello corrisponde.',
      },
      onThisPage: 'In questa pagina',
      stopLabel: 'Sosta a 5 m',
      privacy: {
        title: 'Informativa sulla privacy di Benthic',
        heading: 'Informativa sulla privacy',
        description: 'Quali dati usa il logbook per immersioni Benthic, dove vanno e come cancellarli.',
      },
      terms: {
        title: 'Condizioni d’uso di Benthic+',
        heading: 'Condizioni d’uso di Benthic+',
        description: 'Le condizioni dell’abbonamento Benthic+: il tuo logbook, i tuoi dati cifrati e la mappa condivisa dei siti di immersione.',
      },
      freeTerms: {
        title: 'Condizioni d’uso della versione gratuita',
        heading: 'Condizioni d’uso della versione gratuita',
        description: 'Le condizioni della versione gratuita di Benthic: software libero, il tuo logbook resta tuo, cosa arriva a Benthic, nessuna garanzia.',
      },
      saleTerms: {
        title: 'Condizioni di vendita di Benthic Desktop',
        heading: 'Condizioni di vendita',
        description: 'L’acquisto di Benthic Desktop: cosa acquisti, il pagamento con Paddle e il rimborso entro 30 giorni.',
      },
      sourceLink: 'Codice sorgente',
      open: {
        title: 'Apri in Benthic',
        heading: 'Questo link si apre nell’app Benthic',
        text: 'Porta a un’immersione, a un sito o a uno strumento di un logbook Benthic. Se Benthic è installato su questo telefono o tablet, apri il link da lì.',
        button: 'Apri nell’app',
        install: 'Benthic non è ancora installato? È un logbook per immersioni libero per telefoni e tablet; il codice sorgente è aperto.',
      },
    },
    false,
  ),
  ko: typeset(
    {
      locale: 'ko-KR',
      name: '한국어',
      languageLabel: '언어',
      nav: { desktop: 'Benthic Desktop', plus: 'Benthic+', news: '새로운 기능', help: '도움말' },
      consent: { title: '쿠키', text: '동의하시면 이 사이트는 어떤 페이지를 방문하는지 알기 위해 Google Analytics 쿠키를 사용해요. Benthic 앱 자체는 아무것도 측정하지 않아요.', policy: '개인정보 처리방침', no: '거부', yes: '동의' },
      footer: { privacy: '개인정보 처리방침', terms: 'Benthic+ 이용 약관', freeTerms: '무료 버전 이용 약관', saleTerms: '판매 약관', source: '소스 코드', write: '문의하기' },
      badges: { appStore: 'App Store에서 다운로드', googlePlay: 'Google Play에서 다운로드' },
      price: { plus: '$12.99 US', plusPer: '연 (월 약 $1)', plusLife: '또는 한 번 결제 $49.99 US (평생)', bureau: '$29.99 US', once: '한 번만 결제' },
      home: {
        title: 'Benthic: 모든 기기에서 쓰는 다이빙 로그',
        description: '휴대폰, 태블릿, 컴퓨터용 다이빙 로그예요. 다이브 컴퓨터에서 내려받고, 프로파일, 통계, 다이브 사이트 지도를 볼 수 있어요.',
        heading: '모든 기기에서 쓰는 다이빙 로그 앱.',
        sub: 'iPhone과 Android용 무료 스쿠버 다이빙 로그 앱이에요. 다이브 컴퓨터의 다이빙이 한 번에 디지털 로그북으로 들어와요. 프로파일, 통계, 다이브 사이트 지도까지 볼 수 있어요.',
        desktopButton: '컴퓨터용 Benthic Desktop',
        shotAlt: 'Android 태블릿의 다이빙 로그 앱 Benthic: 로그북과 다이빙 상세',
        choose: '나에게 맞는 다이빙 로그 고르기',
        chooseSub: '휴대폰과 태블릿에서는 앱이 무료예요. 더 필요한 기능에만 비용을 내세요.',
        compareLink: 'Benthic과 Benthic+ 비교',
        free: '무료',
        freeItems: ['휴대폰과 태블릿, Android와 iPhone', '다이브 컴퓨터에서 내려받기', '플래너, 가스 도구, 통계', '기기에 저장되는 내 로그북'],
        mostComplete: '가장 완전한 선택',
        plusItems: ['Benthic의 모든 기능과 데스크톱 앱', '기기 간 동기화와 자동 백업', '장비, 정비, 자격증', '정비 알림'],
        bureauItems: ['데스크톱 앱: Windows, macOS, Linux', '원하는 곳에 저장하는 로그북', '로그북 내보내기와 가져오기', '구독 없음'],
        discover: 'Benthic Desktop 알아보기',
      },
      desktop: {
        title: 'Benthic Desktop: 컴퓨터에서 쓰는 다이빙 로그',
        description: 'Windows, macOS, Linux용 다이빙 로그 Benthic Desktop: $29.99 US, 한 번만 결제하고 구독은 없어요.',
        badge: 'Benthic Desktop',
        heading: '내 다이빙 로그를 컴퓨터에서 크게.',
        sub: '다이빙을 내려받고, 프로파일을 비교하고, 큰 화면에서 계획하세요. 로그북은 원하는 곳에 저장해요. 예를 들어 Dropbox나 OneDrive 폴더에 저장할 수 있고, 구독은 필요 없어요.',
        priceLine: '한 번만 결제, 구독 없음',
        items: ['내 컴퓨터에서 쓰는 Benthic 앱: Windows, macOS, Linux', '원하는 곳에 저장하는 로그북', '다이브 컴퓨터에서 내려받기, 플래너, 통계', `로그북 형식 ${IMPORT_FORMAT_COUNT}가지 가져오기, UDDF, Subsurface, CSV, PDF로 내보내기`],
        buy: 'Benthic Desktop 구매',
        secure: ['Paddle의 안전한 결제.', '구매하면 계정이 만들어져요.'],
        havePlus: '이미 Benthic+를 쓰고 있나요?',
        havePlusText: '데스크톱 앱이 포함되어 있어요. 앱을 내려받아 구독에 쓴 이메일로 로그인하세요.',
        tryFirst: '먼저 써 보고 싶나요?',
        tryFirstText: '앱을 내려받아 샘플 로그북으로 둘러보세요. 계정은 필요 없어요.',
        downloadLink: '데스크톱 앱 내려받기',
        systems: '지원 시스템',
        systemItems: ['Windows 10 이상', 'macOS 12 이상', 'Linux (AppImage)'],
        heroPriceLine: '한 번만 결제, 구독 없음',
        heroPlus: 'Benthic+를 쓰고 있나요? 데스크톱 앱 내려받기',
        shotAlt: 'Windows의 Benthic Desktop: 로그북과 다이빙 상세',
        questions: '자주 묻는 질문',
        faq: [
          ['Benthic Desktop와 Benthic+ 중 무엇이 좋을까요?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Benthic Desktop는 컴퓨터용으로 한 번만 구매해요. 로그북은 직접 열고 저장해요. Benthic+는 휴대폰을 포함한 모든 기기에서 로그북을 자동으로 동기화하는 구독이고, 더 많은 기능을 제공해요. ${compare('요금제 비교')}`],
          ['로그북을 어디에 저장할 수 있나요?', '원하는 곳 어디든 가능해요. 컴퓨터의 .benthic 파일(예를 들어 Dropbox나 OneDrive 폴더), git 저장소, WebDAV 서버에 저장할 수 있어요. 파일 › 저장으로 저장하세요(Ctrl+S, Mac에서는 ⌘S).'],
          ['여러 컴퓨터에 설치할 수 있나요?', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `네, 모든 컴퓨터에 제한 없이 설치할 수 있어요. 구매에 쓴 이메일로 로그인하세요. <strong>자동 동기화는 없어요.</strong> 한 컴퓨터에서 저장하고 다른 컴퓨터에서 여세요. 그사이 로그북이 바뀌었다면 Benthic이 알려 줘요. 모든 기기에서 로그북 하나를 쓰려면 ${compare('Benthic+')}를 고르세요.`],
          ['내 다이브 컴퓨터와 호환되나요?', (/** @type {string} */ link) => `Benthic Desktop는 libdivecomputer 라이브러리 덕분에 대부분의 다이브 컴퓨터를 Bluetooth로 읽어요. 내 모델은 ${link}에서 찾아보세요.`],
        ],
        compatibleLink: '호환되는 다이브 컴퓨터 목록',
      },
      buy: {
        title: 'Benthic Desktop 구매',
        description: 'Benthic Desktop 구매: Windows, macOS, Linux용, 한 번만 결제하고 구독은 없어요.',
        eyebrow: 'Benthic Desktop',
        heading: 'Benthic Desktop 구매',
        lead: '한 번만 결제하고 구독은 없어요. Windows, macOS, Linux.',
        step1: ['2단계 중 1단계', '내 정보'],
        step2: ['2단계 중 2단계', '결제'],
        loading: '결제 양식을 불러오는 중…',
        summary: '주문 내용',
        productSub: '한 번만 결제 · 구독 없음',
        items: ['Windows, macOS, Linux', '내 모든 컴퓨터에서', '원하는 곳에 저장하는 로그북'],
        price: '가격',
        taxes: '세금',
        total: '합계',
        taxesPending: '다음 단계에서 계산돼요',
        plusTaxes: (/** @type {string} */ p) => `${p} + 세금`,
        converted: '가격은 내 국가의 통화로 환산돼요.',
        show: '상세',
        hide: '숨기기',
        trustPaddle: '판매 대행사 Paddle의 안전한 결제예요. 카드 정보는 Benthic에 전달되지 않아요.',
        trustAccount: '구매하면 계정이 만들어져요. 이 이메일로 앱에 로그인하세요.',
        trustTerms: '판매 및 환불 약관',
        errorTitle: '결제 양식이 나타나지 않아요',
        errorText: '콘텐츠 차단기나 인터넷 연결 때문일 수 있어요. 이 사이트의 차단기를 끄고 연결을 확인한 다음 다시 시도하세요.',
        retry: '다시 시도',
      },
      thanks: {
        title: '감사합니다: Benthic Desktop가 내 것이 되었어요',
        description: 'Benthic Desktop를 내려받아 구매에 쓴 이메일로 로그인하세요.',
        heading: '감사합니다! Benthic Desktop가 내 것이 되었어요.',
        receipt: (email) => `영수증과 이 링크는 ${email}로도 보냈어요.`,
        step1: '앱 내려받기',
        step2: '설치한 뒤 Benthic 열기',
        install: { mac: 'macOS에서는 Benthic을 응용 프로그램 폴더로 끌어다 놓으세요.', windows: 'Windows에서는 내려받은 파일을 열고 설치 안내를 따르세요.', linux: 'Linux에서는 내려받은 파일을 실행 가능하게 만든 다음 여세요.' },
        step3: '이 주소로 “로그인”을 누르세요',
        step3NoEmail: '구매에 쓴 이메일로 “로그인”을 누르세요',
        code: '이메일로 코드가 와요. 기억할 비밀번호는 없어요.',
        problem: (write) => `문제가 있나요? ${write}.`,
        others: (a, b) => `${a} 또는 ${b}용 내려받기`,
        order: (n) => `주문 번호 ${n}`,
      },
      compare: {
        title: 'Benthic, Benthic Desktop, Benthic+ 비교',
        description: '무료 Benthic 앱, 컴퓨터용 Benthic Desktop, 구독형 Benthic+를 기능별로 비교해요.',
        heading: 'Benthic 다이빙 로그 앱 비교',
        sub: '모바일 앱은 무료이고, 앞으로도 계속 무료예요. Benthic Desktop는 앱을 구독 없이 컴퓨터에서 쓰게 해요. Benthic+는 서버가 필요한 기능을 더해요. 동기화, 백업, 내 장비, 공유예요.',
        free: '무료',
        freeText: '휴대폰과 태블릿에서 쓰는 전체 로그북, 플래너, 도구.',
        bureauText: '구독 없는 데스크톱 앱. Windows, macOS, Linux 지원, 로그북은 원하는 곳에 저장해요.',
        buy: 'Benthic Desktop 구매',
        buyNote: 'Paddle의 안전한 결제 · 구독 없음',
        mostComplete: '가장 완전한 선택',
        plusText: 'Benthic의 모든 기능에 모든 기기 동기화, 백업, 내 장비, 데스크톱 앱까지.',
        plusNote: '앱을 설치한 다음 계정에서 구독하세요.',
        all: '모든 기능',
        included: '포함',
        notIncluded: '미포함',
        groups: { logbook: '로그북', plan: '계획과 분석', sites: '다이브 사이트와 지도', devices: '내 기기', gear: '장비와 다이버', buddies: '버디' },
        rows: {
          logbook: '로그북, 여행, 검색과 필터',
          tripSheet: '완전한 여행 페이지: 커버 사진, 다이브 센터, 문서, 추억',
          species: `동식물: ${SPECIES_COUNT.toLocaleString('ko-KR')}종이 넘는 수중 생물, 사진과 설명 포함`,
          download: '다이브 컴퓨터에서 내려받기 (Bluetooth)',
          import: `로그북 가져오기: Subsurface, UDDF, FIT, CSV를 포함한 ${IMPORT_FORMAT_COUNT}가지 형식`,
          health: 'Apple 건강과 Garmin Connect에서 가져오기',
          merge: '직접 기록한 다이빙과 다운로드한 다이빙 병합',
          export: '내보내기, PDF 시트, QR 코드',
          gauge: '사진으로 압력계 읽기',
          planner: '전체 다이빙 플래너: 감압, 여러 가스, 리브리더',
          gasTools: '가스 도구: EAD, MOD, 최적 혼합, 가스 블렌더, 탈포화, 비행 전 대기',
          statistics: '통계와 히트맵',
          siteMap: '지도에서 보는 내 다이브 사이트',
          worldMap: '세계 다이브 사이트 지도',
          onDevice: '기기에 저장되는 로그북',
          sync: '기기 간 동기화와 자동 백업',
          anywhere: '원하는 곳에 저장하는 로그북 (파일, git 저장소, WebDAV)',
          history: '버전 기록과 복원',
          encrypted: '종단 간 암호화된 정보',
          desktopApp: '데스크톱 앱: Windows, macOS, Linux',
          media: '온라인에 보관되는 사진과 동영상',
          inventory: '장비 목록과 정비',
          kits: '장비 세트',
          otherGear: '언더가먼트 등 다른 장비',
          reminders: '정비 알림',
          diverProfile: '다이버 프로필',
          certifications: '자격증과 문서',
          profile: '응급 카드',
          trips: '여행',
          gasAnalyses: '가스 분석',
          validation: '다이빙 버디의 서명',
        },
        cells: { onComputer: '컴퓨터에서', withBureau: 'Benthic Desktop에서', withGit: 'git 저장소에서', tenGB: '10 GB', qrOrHand: 'QR 코드 또는 자필 서명' },
        tryTitle: 'Subsurface 대안, 모바일에서는 무료',
        tryText: 'Benthic은 Subsurface 로그북(.ssrf, .xml)을 가져오고 그 형식으로 내보내요. 다이빙 계산 엔진은 Subsurface의 오픈 소스 코드에서 왔어요. Benthic은 Subsurface 프로젝트와 관련이 없어요.',
      },
      news: {
        title: 'Benthic의 새로운 기능',
        description: 'Benthic, Benthic+, Benthic Desktop의 최신 버전에서 바뀐 내용이에요.',
        sub: '각 상품의 최신 버전에서 바뀐 내용이에요. 원하는 상품을 고르세요.',
        version: (v) => `버전 ${v}`,
        offers: { newsBenthic: '무료, 휴대폰과 태블릿용', newsPlus: '구독: 모든 기기에서 내 로그북', newsBureau: 'Windows, macOS, Linux용 앱' },
        all: '새로운 기능 모두 보기',
        older: (link) => `이전 버전은 GitHub의 ${link}에서 볼 수 있어요.`,
        olderLink: '변경 기록',
        heading: (name) => `${name}의 새로운 기능`,
        subs: { newsBenthic: (v) => `휴대폰과 태블릿용 앱 버전 ${v}에서 바뀐 내용이에요.`, newsPlus: (v) => `모든 기기의 버전 ${v}에서 바뀐 내용이에요.`, newsBureau: (v) => `버전 ${v}에서 바뀐 내용이에요.` },
        buttons: { newsBenthic: 'Benthic 알아보기', newsPlus: 'Benthic+ 알아보기', newsBureau: 'Benthic Desktop 내려받기' },
        previous: '이전 버전의 새로운 기능',
      },
      download: {
        title: 'Benthic Desktop 내려받기',
        description: 'macOS, Windows, Linux용 Benthic Desktop 설치 파일이에요.',
        heading: 'Benthic Desktop 내려받기',
        version: (v) => `Benthic Desktop · 버전 ${v}`,
        anySystem: 'Windows, macOS, Linux용.',
        onComputer: '앱을 설치하려면 컴퓨터에서 이 페이지를 여세요.',
        appImage: 'AppImage 파일',
        sub: (installer) => `${installer}. 앱을 내려받아 구매 또는 Benthic+ 구독으로 로그인하거나, 샘플 로그북으로 체험해 보세요.`,
        buttonFor: (s) => `${s}용 내려받기`,
        otherSystems: (links) => `다른 시스템: ${links}`,
        news: (v) => `버전 ${v}의 새로운 기능`,
        forYou: '내 컴퓨터용',
        for: (s) => `${s}용 Benthic Desktop`,
        button: '내려받기',
        mb: 'MB',
        requirement: { mac: 'macOS 12 이상', windows: 'Windows 10 이상', linux: 'AppImage' },
        afterTitle: '설치한 후',
        steps: [
          ['Benthic 설치', '내려받은 파일을 열고 설치 안내를 따르세요.'],
          ['로그인', 'Benthic을 열고 구매 또는 Benthic+ 구독에 쓴 이메일로 “로그인”을 누르세요.'],
          ['코드 입력', 'Benthic이 이메일로 코드를 보내요. 코드를 입력하면 로그북이 준비돼요.'],
        ],
        noPlan: (desktop, mail) => `아직 이용권이 없나요? ${desktop} 또는 앱을 열어 샘플 로그북으로 체험해 보세요. 궁금한 점이 있나요? ${mail}`,
        discover: 'Benthic Desktop 알아보기',
      },
      help: {
        title: '도움말: Benthic',
        description: 'Benthic, Benthic Desktop, Benthic+에 대해 자주 묻는 질문의 답이에요.',
        heading: '도움말',
        sub: 'Benthic, Benthic Desktop, Benthic+에 대해 자주 묻는 질문의 답이에요.',
        topics: [
          { id: 'getting-started', title: '시작하기', text: '앱 설치, 로그인, 샘플 로그북 체험.', faq: [
            ['어떻게 시작하나요?', 'Google Play나 App Store에서 Benthic을 설치한 다음 로그북을 만들거나 내 로그북을 가져오세요. 컴퓨터에서는 데스크톱 앱을 내려받으세요.'],
            ['계정 없이 써 볼 수 있나요?', '네. 앱을 열고 “샘플 로그북으로 체험”을 고르세요. 아무것도 저장되지 않아요.'],
            ['어떻게 로그인하나요?', '“로그인”을 누르고 이메일을 입력하세요. 코드가 오니 기억할 비밀번호는 없어요.'],
          ] },
          { id: 'logbook', title: '내 로그북', text: '가져오기, 내보내기, 다이빙 내려받기.', faq: [
            ['어떤 다이브 컴퓨터를 지원하나요?', (/** @type {(text: string, id: string) => string} */ link) => `Bluetooth로 연결하는 대부분의 모델을 지원해요. Benthic은 libdivecomputer 라이브러리를 사용해요. ${link('호환되는 다이브 컴퓨터 목록 보기', 'dive-computers')}.`],
            ['예전 로그북은 어떻게 가져오나요?', (/** @type {(text: string, id: string) => string} */ link) => `“로그북 가져오기”를 여세요. Benthic은 Subsurface, UDDF, FIT, CSV를 포함한 ${IMPORT_FORMAT_COUNT}가지 형식과 divelogs.de 계정을 읽어요. ${link('형식 목록 보기', 'formats')}.`],
            ['로그북 사본은 어떻게 보관하나요?', `Benthic 파일(.benthic)로 내보내세요. 장비, 프로파일, 설정을 포함한 로그북 전체가 담겨요. Benthic+ 구독에서는 백업이 자동이에요. 형식은 공개되어 있어요. <a href="${FORMAT_SPEC}">명세 읽기</a>.`],
          ] },
          { id: 'desktop', title: 'Benthic Desktop', text: '데스크톱 앱 활성화, 컴퓨터 바꾸기.', faq: [
            ['Benthic Desktop는 어떻게 활성화하나요?', '데스크톱 앱을 열고 구매에 쓴 이메일로 “로그인”을 누르세요.'],
            ['로그북을 다른 컴퓨터로 옮기려면 어떻게 하나요?', '두 컴퓨터가 모두 볼 수 있는 폴더(예를 들어 Dropbox나 OneDrive), git 저장소 또는 WebDAV 서버에 저장한 다음, 다른 컴퓨터에서 파일 › 열기로 여세요.'],
            ['인터넷이 필요한가요?', '앱을 활성화할 때, 그 뒤에는 30일에 한 번 이상 필요해요.'],
          ] },
          { id: 'benthic-plus', title: 'Benthic+', text: '구독, 구독 관리와 해지.', faq: [
            ['어떤 요금제를 고를까요?', (/** @type {(text: string, id: string, page?: string) => string} */ link) => `Benthic은 무료예요. 데스크톱 앱인 Benthic Desktop는 한 번만 구매해요. Benthic+는 데스크톱 앱도 포함하는 구독이에요. 한 번 결제로 계속 쓰는 평생 이용권도 있어요. ${link('요금제 비교', '', 'compare')}.`],
            ['어떻게 구독하나요?', '앱에서 계정을 연 다음 “Benthic+ 알아보기”를 누르세요. 결제는 Google Play나 App Store로 해요.'],
            ['구독은 어떻게 해지하나요?', '결제한 계정의 Google Play 또는 App Store 구독 설정에서 해지하세요.'],
            ['“Benthic+ 평생 이용권”은 무엇인가요?', 'Google Play나 App Store에서 $49.99 US를 한 번만 결제하면, Benthic 서비스가 운영되는 동안 종료일 없이 Benthic+를 쓸 수 있어요. 기능은 연간 구독과 같아요. 갱신하거나 해지할 필요가 없어요. 서비스를 종료해야 하는 경우, 로그북과 데이터를 내보낼 수 있도록 최소 90일 전에 알려 드려요.'],
            ['구독을 멈추면 내 데이터는 어떻게 되나요?', '로그북은 내 기기에 남아요. Benthic+ 데이터는 30일 동안 읽기 전용으로 쓸 수 있으니 그 전에 내보내세요.'],
          ] },
        ],
        webdav: {
          title: 'WebDAV 주소는 어디서 찾나요',
          items: [
            ['Nextcloud', '파일에서 설정을 열고 WebDAV 섹션의 주소를 복사하세요. 내 비밀번호 대신 앱 비밀번호를 쓰세요.'],
            ['ownCloud', 'ownCloud 주소 뒤에 <code>/remote.php/webdav</code>를 붙이세요.'],
            ['kDrive (Infomaniak)', '<code>https://123456.connect.kdrive.infomaniak.com</code>: 123456은 브라우저에서 본 kDrive 주소의 “/drive/” 뒤에 있는 숫자로 바꾸세요. WebDAV는 모든 요금제에 포함되지는 않아요.'],
            ['Koofr', '<code>https://app.koofr.net/dav/Koofr</code>, 내 이메일과 계정 환경설정에서 만든 앱 전용 비밀번호를 쓰세요.'],
            ['pCloud', '미국 계정은 <code>https://webdav.pcloud.com</code>, 유럽 계정은 <code>https://ewebdav.pcloud.com</code>.'],
            ['Synology NAS', 'NAS 주소 앞에 <code>https://</code>, 뒤에 <code>:5006</code>을 붙이세요. 먼저 WebDAV Server 패키지에서 HTTPS를 켜세요.'],
            ['다른 서비스', '서비스의 도움말에서 “WebDAV”를 검색하세요.'],
          ],
        },
        notFound: '찾는 답이 없나요?',
        notFoundText: '문의해 주세요. 로봇이 아닌 사람이 답해요.',
      },
      compatible: {
        title: '호환성: 다이브 컴퓨터와 파일 형식',
        description: 'Benthic과 Benthic Desktop가 읽고 쓸 수 있는 다이브 컴퓨터와 파일이에요.',
        heading: '호환되는 다이브 컴퓨터',
        sub: '다이브 컴퓨터의 다이빙을 휴대폰, 태블릿, 컴퓨터로 내려받으세요. Shearwater, Suunto, Mares, Scubapro, Cressi 등을 Bluetooth로 지원해요. Benthic은 다른 다이빙 로그의 파일도 가져와요.',
        computers: '다이브 컴퓨터',
        computersId: 'dive-computers',
        intro: (n, m) => `다이빙 로그 앱 Benthic은 ${m}개 브랜드, ${n}개 모델에서 Bluetooth로 다이빙을 내려받아요.`,
        formats: '파일 형식',
        formatsId: 'formats',
        formatsLead: '아무것도 잃지 않고 다이빙 로그 앱을 바꾸세요. Benthic은 Subsurface(.ssrf, .xml), UDDF, Garmin FIT, Shearwater Cloud, Suunto, CSV 파일을 가져오고 공개 형식으로 내보내요.',
        import: '가져오기',
        formatCount: (n) => `형식 ${n}가지`,
        importWhere: '앱에서: “로그북 가져오기”.',
        export: '내보내기',
        exportWhere: '앱에서: 로그북이나 선택한 다이빙의 “내보내기”.',
        exportWhole: '로그북 전체',
        formatSpec: '공개 형식: 명세 읽기',
        exportDives: '다이빙',
        exportElsewhere: '앱의 다른 곳',
        exportOthers: [
          ['다이브 사이트', '지도나 GPS용 위치', ['.gpx']],
          ['장비', '인쇄하거나 스프레드시트에 쓰는 목록', ['.pdf', '.csv']],
        ],
        online: '온라인',
        search: '모델 검색, 예: Perdix',
        searchShort: '모델 검색',
        brands: '브랜드',
        models: (n) => `${n}개 모델`,
        more: (n) => (n === 1 ? '모델 1개 더 보기' : `모델 ${n}개 더 보기`),
        others: '다른 브랜드',
        othersId: 'other-brands',
        none: '일치하는 모델이 없어요.',
      },
      onThisPage: '이 페이지',
      stopLabel: '5 m 정지',
      privacy: {
        title: 'Benthic 개인정보 처리방침',
        heading: '개인정보 처리방침',
        description: 'Benthic 다이빙 로그가 어떤 데이터를 쓰는지, 데이터가 어디로 가는지, 어떻게 지우는지 알려 줘요.',
      },
      terms: {
        title: 'Benthic+ 이용 약관',
        heading: 'Benthic+ 이용 약관',
        description: 'Benthic+ 구독의 약관이에요. 내 로그북, 암호화된 데이터, 공유 다이브 사이트 지도를 다뤄요.',
      },
      freeTerms: {
        title: '무료 버전 이용 약관',
        heading: '무료 버전 이용 약관',
        description: 'Benthic 무료 버전의 약관이에요. 자유 소프트웨어, 로그북은 내 것, Benthic으로 전송되는 정보, 보증 없음을 다뤄요.',
      },
      saleTerms: {
        title: 'Benthic Desktop 판매 약관',
        heading: '판매 약관',
        description: 'Benthic Desktop 구매 약관이에요. 구매하는 내용, Paddle 결제, 30일 환불을 다뤄요.',
      },
      sourceLink: '소스 코드',
      open: {
        title: 'Benthic에서 열기',
        heading: '이 링크는 Benthic 앱에서 열려요',
        text: 'Benthic 다이빙 로그의 다이빙, 다이브 사이트, 도구로 연결돼요. 이 휴대폰이나 태블릿에 Benthic이 설치되어 있다면 거기서 링크를 여세요.',
        button: '앱에서 열기',
        install: 'Benthic이 아직 없나요? 휴대폰과 태블릿용 무료 다이빙 로그이고, 소스 코드는 공개되어 있어요.',
      },
    },
    false,
  ),
  zh: typeset(
    {
      locale: 'zh-CN',
      name: '简体中文',
      languageLabel: '语言',
      nav: { desktop: 'Benthic Desktop', plus: 'Benthic+', news: '更新内容', help: '帮助' },
      consent: { title: 'Cookie', text: '经你同意，本网站使用Google Analytics的Cookie，统计哪些页面被访问。Benthic应用本身不做任何统计。', policy: '隐私政策', no: '拒绝', yes: '接受' },
      footer: { privacy: '隐私政策', terms: 'Benthic+使用条款', freeTerms: '免费版使用条款', saleTerms: '销售条款', source: '源代码', write: '联系我们' },
      badges: { appStore: '在App Store下载', googlePlay: '在Google Play获取' },
      price: { plus: '$12.99 US', plusPer: '每年（每月约$1）', plusLife: '或一次性$49.99 US，终身使用', bureau: '$29.99 US', once: '一次性付费' },
      home: {
        title: 'Benthic：你的潜水日志，所有设备通用',
        description: '适用于手机、平板和电脑的潜水日志：从潜水电脑表下载潜水，查看剖面、统计，并在地图上浏览你的潜点。',
        heading: '适用于所有设备的潜水日志App。',
        sub: '适用于iPhone和Android的免费潜水日志App。你的潜水一步从潜水电脑表进入电子潜水日志：剖面、统计和潜点地图一应俱全。',
        desktopButton: '适用于电脑的Benthic Desktop',
        shotAlt: 'Android平板上的Benthic潜水日志App：日志和一次潜水的详情',
        choose: '选择你的潜水日志',
        chooseSub: '手机和平板上的App免费。只为你想要的额外功能付费。',
        compareLink: '比较Benthic和Benthic+',
        free: '免费',
        freeItems: ['手机和平板，Android和iPhone', '从潜水电脑表下载', '计划器、气体工具和统计', '日志保存在设备上'],
        mostComplete: '功能最全',
        plusItems: ['包含Benthic的全部功能，另有桌面应用', '设备间同步和自动备份', '装备、保养和证书', '保养提醒'],
        bureauItems: ['桌面应用：Windows、macOS和Linux', '日志保存在你想要的位置', '日志导出和导入', '无需订阅'],
        discover: '了解Benthic Desktop',
      },
      desktop: {
        title: 'Benthic Desktop：电脑上的潜水日志',
        description: 'Benthic Desktop，适用于Windows、macOS和Linux的潜水日志：$29.99 US，一次性付费，无需订阅。',
        badge: 'Benthic Desktop',
        heading: '你的潜水日志，在电脑上完整呈现。',
        sub: '在大屏幕上下载潜水、比较剖面、制定计划。把日志保存在你想要的位置，例如Dropbox或OneDrive文件夹，无需订阅。',
        priceLine: '一次性付费，无需订阅',
        items: ['电脑上的Benthic应用：Windows、macOS和Linux', '日志保存在你想要的位置', '从潜水电脑表下载、计划器、统计', `可从${IMPORT_FORMAT_COUNT}种日志格式导入，可导出为UDDF、Subsurface、CSV和PDF`],
        buy: '购买Benthic Desktop',
        secure: ['由Paddle提供安全支付。', '购买时会同时创建你的账户。'],
        havePlus: '已有Benthic+？',
        havePlusText: '桌面应用已包含在内。下载后，用你订阅时的邮箱登录。',
        tryFirst: '想先试试？',
        tryFirstText: '下载应用，用示例日志体验，无需账户。',
        downloadLink: '下载桌面应用',
        systems: '系统',
        systemItems: ['Windows 10或更高版本', 'macOS 12或更高版本', 'Linux（AppImage）'],
        heroPriceLine: '一次性付费，无需订阅',
        heroPlus: '已有Benthic+？下载桌面应用',
        shotAlt: 'Windows上的Benthic Desktop：日志和一次潜水的详情',
        questions: '常见问题',
        faq: [
          ['选Benthic Desktop还是Benthic+？', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `Benthic Desktop是电脑端的一次性购买：日志由你自己打开和保存。Benthic+是订阅服务，会自动在你所有设备间同步日志，包括手机，还提供更多功能。${compare('比较各方案')}`],
          ['日志可以保存在哪里？', '你想要的位置：电脑上的.benthic文件（例如在Dropbox或OneDrive文件夹中）、git仓库或WebDAV服务器。用“文件 › 保存”保存（Ctrl+S，Mac上为⌘S）。'],
          ['可以安装在多台电脑上吗？', (/** @type {string} */ link, /** @type {(text: string) => string} */ compare) => `可以，所有电脑都行，数量不限：用购买时的邮箱登录。<strong>没有自动同步：</strong>在一台电脑上保存，在另一台电脑上打开。如果日志在此期间已更改，Benthic会提醒你。想在所有设备上使用同一份日志，请选择${compare('Benthic+')}。`],
          ['我的潜水电脑表兼容吗？', (/** @type {string} */ link) => `Benthic Desktop借助libdivecomputer库，通过蓝牙读取大多数潜水电脑表。请在${link}中查找你的型号。`],
        ],
        compatibleLink: '兼容的潜水电脑表列表',
      },
      buy: {
        title: '购买Benthic Desktop',
        description: '购买Benthic Desktop：一次性付费，无需订阅，适用于Windows、macOS和Linux。',
        eyebrow: 'Benthic Desktop',
        heading: '购买Benthic Desktop',
        lead: '一次性付费，无需订阅。Windows、macOS和Linux。',
        step1: ['第1步，共2步', '你的信息'],
        step2: ['第2步，共2步', '付款'],
        loading: '正在加载付款表单……',
        summary: '你的订单',
        productSub: '一次性付费 · 无需订阅',
        items: ['Windows、macOS和Linux', '可用于你所有的电脑', '日志保存在你想要的位置'],
        price: '价格',
        taxes: '税费',
        total: '合计',
        taxesPending: '下一步计算',
        plusTaxes: (/** @type {string} */ p) => `${p} + 税费`,
        converted: '价格已按你所在国家换算为当地货币。',
        show: '详情',
        hide: '隐藏',
        trustPaddle: '由我们的经销商Paddle提供安全支付。你的银行卡信息不会发送给Benthic。',
        trustAccount: '购买时会同时创建你的账户：请用此邮箱登录应用。',
        trustTerms: '销售和退款条款',
        errorTitle: '付款表单未显示',
        errorText: '可能是内容拦截器或网络连接造成的。请对本网站关闭拦截器，检查网络连接，然后重试。',
        retry: '重试',
      },
      thanks: {
        title: '谢谢：Benthic Desktop已归你所有',
        description: '下载Benthic Desktop，并用购买时的邮箱登录。',
        heading: '谢谢！Benthic Desktop已归你所有。',
        receipt: (email) => `收据和这些链接也已发送到你的邮箱：${email}。`,
        step1: '下载应用',
        step2: '安装并打开Benthic',
        install: { mac: '在macOS上，将Benthic拖到“应用程序”。', windows: '在Windows上，打开下载的文件，按安装程序提示操作。', linux: '在Linux上，先让下载的文件可执行，然后打开。' },
        step3: '点按“登录”，使用此邮箱',
        step3NoEmail: '点按“登录”，使用购买时的邮箱',
        code: '你会通过邮件收到一个验证码。无需记密码。',
        problem: (write) => `有问题？${write}。`,
        others: (a, b) => `下载${a}版或${b}版`,
        order: (n) => `订单号 ${n}`,
      },
      compare: {
        title: 'Benthic、Benthic Desktop和Benthic+：比较',
        description: '免费的Benthic应用、适用于电脑的Benthic Desktop和Benthic+订阅，逐项功能比较。',
        heading: '比较Benthic潜水日志App',
        sub: '手机应用免费，并将一直免费。Benthic Desktop把它带到你的电脑上，无需订阅。Benthic+增加所有需要我们服务器的功能：同步、备份、你的装备和分享。',
        free: '免费',
        freeText: '完整的日志、计划器和工具，适用于手机和平板。',
        bureauText: '桌面应用，无需订阅。Windows、macOS和Linux；日志保存在你想要的位置。',
        buy: '购买Benthic Desktop',
        buyNote: '由Paddle提供安全支付 · 无需订阅',
        mostComplete: '功能最全',
        plusText: '包含Benthic的全部功能，另有所有设备间同步、备份、你的装备和桌面应用。',
        plusNote: '安装应用，然后在“账户”中订阅。',
        all: '全部功能',
        included: '包含',
        notIncluded: '不包含',
        groups: { logbook: '日志', plan: '计划与分析', sites: '潜点与地图', devices: '你的设备', gear: '装备与潜水员', buddies: '潜伴' },
        rows: {
          logbook: '日志、旅行、搜索和筛选',
          tripSheet: '完整的旅行页：封面、潜水中心、文件、回忆',
          species: `动植物：超过${SPECIES_COUNT.toLocaleString('zh-CN')}种水生生物，附照片和介绍`,
          download: '从潜水电脑表下载（蓝牙）',
          import: `日志导入：${IMPORT_FORMAT_COUNT}种格式，包括Subsurface、UDDF、FIT和CSV`,
          health: '从Apple健康和Garmin Connect导入',
          merge: '将手动记录的潜水与下载的潜水合并',
          export: '导出、PDF页和二维码',
          gauge: '拍照读取压力表',
          planner: '完整的潜水计划器：减压、多种气体、循环呼吸器',
          gasTools: '气体工具：EAD、MOD、最佳混合气、配气器、脱饱和、乘机前等待',
          statistics: '统计和热力图',
          siteMap: '在地图上查看你的潜点',
          worldMap: '世界潜点地图',
          onDevice: '日志保存在设备上',
          sync: '设备间同步和自动备份',
          anywhere: '日志保存在你想要的位置（文件、git仓库、WebDAV）',
          history: '版本历史和恢复',
          encrypted: '端到端加密的信息',
          desktopApp: '桌面应用：Windows、macOS和Linux',
          media: '照片和视频保存在线上',
          inventory: '装备清单和保养',
          kits: '装备套装',
          otherGear: '内衣和其他装备',
          reminders: '保养提醒',
          diverProfile: '潜水员资料',
          certifications: '证书和文件',
          profile: '紧急信息卡',
          trips: '旅行',
          gasAnalyses: '气体分析',
          validation: '由潜伴签名',
        },
        cells: { onComputer: '在电脑上', withBureau: '使用Benthic Desktop', withGit: '使用git仓库', tenGB: '10 GB', qrOrHand: '二维码或手写签名' },
        tryTitle: 'Subsurface的替代选择，手机上免费',
        tryText: 'Benthic可导入你的Subsurface日志（.ssrf、.xml），也可导出为该格式。它的潜水核心来自Subsurface的开源代码。Benthic与Subsurface项目没有关联。',
      },
      news: {
        title: 'Benthic更新内容',
        description: 'Benthic、Benthic+和Benthic Desktop最新版本的变化。',
        sub: '每种方案最新版本的变化。请选择你的方案。',
        version: (v) => `版本 ${v}`,
        offers: { newsBenthic: '免费，适用于手机和平板', newsPlus: '订阅：你的日志出现在所有设备上', newsBureau: '适用于Windows、macOS和Linux的应用' },
        all: '查看全部更新',
        older: (link) => `更早的版本见GitHub上的${link}。`,
        olderLink: '更新日志',
        heading: (name) => `${name}更新内容`,
        subs: { newsBenthic: (v) => `手机和平板应用${v}版的变化。`, newsPlus: (v) => `${v}版在所有设备上的变化。`, newsBureau: (v) => `${v}版的变化。` },
        buttons: { newsBenthic: '了解Benthic', newsPlus: '了解Benthic+', newsBureau: '下载Benthic Desktop' },
        previous: '早期版本的更新内容',
      },
      download: {
        title: '下载Benthic Desktop',
        description: '适用于macOS、Windows和Linux的Benthic Desktop安装程序。',
        heading: '下载Benthic Desktop',
        version: (v) => `Benthic Desktop · 版本 ${v}`,
        anySystem: '适用于Windows、macOS和Linux。',
        onComputer: '请在电脑上打开此页面来安装应用。',
        appImage: 'AppImage文件',
        sub: (installer) => `${installer}。下载应用后，用你的购买账户或Benthic+订阅登录，或用示例日志试用。`,
        buttonFor: (s) => `下载${s}版`,
        otherSystems: (links) => `其他系统：${links}`,
        news: (v) => `${v}版的更新内容`,
        forYou: '适合你的电脑',
        for: (s) => `${s}版Benthic Desktop`,
        button: '下载',
        mb: 'MB',
        requirement: { mac: 'macOS 12或更高版本', windows: 'Windows 10或更高版本', linux: 'AppImage' },
        afterTitle: '安装之后',
        steps: [
          ['安装Benthic', '打开下载的文件，按安装步骤操作。'],
          ['登录', '打开Benthic，点按“登录”，使用购买时的邮箱或Benthic+订阅的邮箱。'],
          ['输入验证码', 'Benthic会通过邮件向你发送验证码。输入后，你的日志就准备好了。'],
        ],
        noPlan: (desktop, mail) => `还没有方案？${desktop}，或打开应用，用示例日志试用。有问题？${mail}`,
        discover: '了解Benthic Desktop',
      },
      help: {
        title: '帮助：Benthic',
        description: 'Benthic、Benthic Desktop和Benthic+常见问题的解答。',
        heading: '帮助',
        sub: 'Benthic、Benthic Desktop和Benthic+常见问题的解答。',
        topics: [
          { id: 'getting-started', title: '开始使用', text: '安装应用、登录、试用示例日志。', faq: [
            ['如何开始？', '从Google Play或App Store安装Benthic，然后新建日志或导入你的日志。在电脑上，请下载桌面应用。'],
            ['不用账户可以试用吗？', '可以。打开应用，选择“试用示例日志”。不会保存任何内容。'],
            ['如何登录？', '点按“登录”，输入你的邮箱。你会收到一个验证码；无需记密码。'],
          ] },
          { id: 'logbook', title: '你的日志', text: '导入、导出、下载你的潜水。', faq: [
            ['支持哪些潜水电脑表？', (/** @type {(text: string, id: string) => string} */ link) => `大多数通过蓝牙连接的型号。Benthic使用libdivecomputer库。${link('查看兼容的潜水电脑表列表', 'dive-computers')}。`],
            ['如何导入旧日志？', (/** @type {(text: string, id: string) => string} */ link) => `打开“导入日志”：Benthic可读取${IMPORT_FORMAT_COUNT}种格式，包括Subsurface、UDDF、FIT和CSV，也可读取你的divelogs.de账户。${link('查看格式列表', 'formats')}。`],
            ['如何保存日志的副本？', `导出为Benthic文件（.benthic）：包含整份日志，以及你的装备、资料和设置。订阅Benthic+后，备份是自动的。格式是开放的：<a href="${FORMAT_SPEC}">阅读规范</a>。`],
          ] },
          { id: 'desktop', title: 'Benthic Desktop', text: '激活桌面应用，更换电脑。', faq: [
            ['如何激活Benthic Desktop？', '打开桌面应用，点按“登录”，使用购买时的邮箱。'],
            ['如何把日志从一台电脑转到另一台？', '把它保存在两台电脑都能访问的文件夹中（例如Dropbox或OneDrive）、git仓库或WebDAV服务器，然后在另一台电脑上用“文件 › 打开”打开。'],
            ['需要联网吗？', '激活应用时需要，之后至少每30天联网一次。'],
          ] },
          { id: 'benthic-plus', title: 'Benthic+', text: '订阅、管理或取消订阅。', faq: [
            ['该选哪个方案？', (/** @type {(text: string, id: string, page?: string) => string} */ link) => `Benthic免费。桌面应用Benthic Desktop是一次性购买。Benthic+是订阅服务，同样包含桌面应用；也可以一次付费，终身使用。${link('比较各方案', '', 'compare')}。`],
            ['如何订阅？', '在应用中打开“账户”，然后点按“了解Benthic+”。付款通过Google Play或App Store完成。'],
            ['如何取消订阅？', '在Google Play或App Store的订阅管理中，使用付款的账户取消。'],
            ['“Benthic+ 终身版”是什么意思？', '在Google Play或App Store一次性支付$49.99 US，只要Benthic服务还在运行，就能一直使用Benthic+，没有到期日。功能与年度订阅相同。无需续订，也无需取消。如果服务有一天必须停止，我们会至少提前90天通知你，方便你导出日志和数据。'],
            ['停止订阅后，我的数据会怎样？', '日志仍保留在你的设备上。你的Benthic+数据在30天内保持只读可用；请在此之前导出。'],
          ] },
        ],
        webdav: {
          title: '在哪里找到WebDAV地址',
          items: [
            ['Nextcloud', '在“文件”中打开设置，复制WebDAV部分的地址。请使用应用专用密码，而不是你自己的密码。'],
            ['ownCloud', '你的ownCloud地址，后面加上<code>/remote.php/webdav</code>。'],
            ['kDrive (Infomaniak)', '<code>https://123456.connect.kdrive.infomaniak.com</code>：把123456换成你在浏览器中打开kDrive时，地址里“/drive/”后面的数字。并非所有套餐都包含WebDAV。'],
            ['Koofr', '<code>https://app.koofr.net/dav/Koofr</code>，使用你的邮箱和应用专用密码，在账户的偏好设置中创建。'],
            ['pCloud', '美国账户使用<code>https://webdav.pcloud.com</code>，欧洲账户使用<code>https://ewebdav.pcloud.com</code>。'],
            ['Synology NAS', '你的NAS地址，前面加<code>https://</code>，后面加<code>:5006</code>。请先在WebDAV Server套件中开启HTTPS。'],
            ['其他服务商', '在其帮助中搜索“WebDAV”。'],
          ],
        },
        notFound: '没找到答案？',
        notFoundText: '请联系我们：回复你的是真人，不是机器人。',
      },
      compatible: {
        title: '兼容性：潜水电脑表和文件格式',
        description: 'Benthic和Benthic Desktop可读取和写入的潜水电脑表与文件。',
        heading: '兼容的潜水电脑表',
        sub: '把潜水电脑表中的潜水下载到手机、平板或电脑：Shearwater、Suunto、Mares、Scubapro、Cressi等，通过蓝牙。Benthic还可导入其他潜水日志的文件。',
        computers: '潜水电脑表',
        computersId: 'dive-computers',
        intro: (n, m) => `Benthic潜水日志可通过蓝牙，从${m}个品牌的${n}款机型下载你的潜水。`,
        formats: '文件格式',
        formatsId: 'formats',
        formatsLead: '更换潜水日志App，不丢任何数据：Benthic可导入Subsurface（.ssrf、.xml）、UDDF、Garmin FIT、Shearwater Cloud、Suunto和CSV文件，并写出开放格式。',
        import: '导入',
        formatCount: (n) => `${n}种格式`,
        importWhere: '在应用中：“导入日志”。',
        export: '导出',
        exportWhere: '在应用中：“导出”，可从日志或所选的潜水中导出。',
        exportWhole: '整份日志',
        formatSpec: '开放格式：阅读规范',
        exportDives: '潜水',
        exportElsewhere: '应用中的其他位置',
        exportOthers: [
          ['潜点', '它的位置，用于地图或GPS', ['.gpx']],
          ['装备', '可打印或用于电子表格的清单', ['.pdf', '.csv']],
        ],
        online: '在线',
        search: '搜索你的型号，例如Perdix',
        searchShort: '搜索你的型号',
        brands: '品牌',
        models: (n) => `${n}款机型`,
        more: (n) => (n === 1 ? '再显示1款机型' : `再显示${n}款机型`),
        others: '其他品牌',
        othersId: 'other-brands',
        none: '没有匹配的型号。',
      },
      onThisPage: '本页内容',
      stopLabel: '5 m停留',
      privacy: {
        title: 'Benthic隐私政策',
        heading: '隐私政策',
        description: 'Benthic潜水日志使用哪些数据、数据去向以及如何删除。',
      },
      terms: {
        title: 'Benthic+使用条款',
        heading: 'Benthic+使用条款',
        description: 'Benthic+订阅的条款：你的日志、你的加密数据和共享的潜点地图。',
      },
      freeTerms: {
        title: '免费版使用条款',
        heading: '免费版使用条款',
        description: 'Benthic免费版的条款：自由软件、日志留在你手中、哪些内容会发送给Benthic、不提供担保。',
      },
      saleTerms: {
        title: 'Benthic Desktop销售条款',
        heading: '销售条款',
        description: '购买Benthic Desktop：你购买的内容、通过Paddle付款和30天退款。',
      },
      sourceLink: '源代码',
      open: {
        title: '在Benthic中打开',
        heading: '此链接将在Benthic应用中打开',
        text: '它指向Benthic潜水日志中的一次潜水、一个潜点或一个工具。如果此手机或平板上已安装Benthic，请从那里打开链接。',
        button: '在应用中打开',
        install: '还没安装Benthic？它是手机和平板上的免费潜水日志；源代码是公开的。',
      },
    },
    false,
  ),
};
// --- Search engines and sharing (SEO) -----------------------------------------------------
/** The site's address: canonical links, hreflang, Open Graph, structured data and the sitemap are absolute. */
const SITE = 'https://benthicdivelog.app';
/**
 * The pages search engines index, by language, as [short name, title, description]: the title (50 to 60 characters)
 * and the meta description (140 to 160) of the page's <head>, with the brand and the language's main words (en « dive
 * log app », fr « carnet de plongée », de « Tauchlogbuch », es « diario de buceo »), unique per page and language; the
 * short name is the page's step in the breadcrumb (BreadcrumbList). The page's own title and description in
 * `languages` stay what the page shows (the legal pages show their description under their title). A page left out
 * here is not indexed and stays out of the sitemap (purchase, thank-you); the privacy policy is only in the languages
 * that have their own (PRIVACY_LANGS). Plain, true texts (docs/ui-writing.md).
 * @type {Record<string, Record<string, { name: string, title: string, description: string }>>}
 */
const SEO = Object.fromEntries(
  Object.entries({
    en: {
      home: ['Benthic', 'Benthic: the dive log app for phone, tablet and computer', 'Free dive log app for iPhone and Android: downloads from your dive computer, profiles, statistics and a map of your sites. Imports Subsurface logbooks.'],
      desktop: ['Benthic Desktop', 'Benthic Desktop: the dive log app for Windows, macOS, Linux', 'Benthic Desktop puts your dive log on your computer: download your dives, compare profiles and plan on a big screen. $29.99 US once, no subscription.'],
      compare: ['Compare', 'Compare Benthic, Benthic Desktop and Benthic+: dive log app', 'The free Benthic dive log app, Benthic Desktop for computers and Benthic+ with sync and backup, compared feature by feature. Imports Subsurface logbooks.'],
      download: ['Download', 'Download Benthic Desktop, the dive log app for your computer', 'The installers of Benthic Desktop for Windows, macOS and Linux. Sign in with the email of your purchase or of your Benthic+ subscription to activate it.'],
      news: ['What’s new', 'What’s new in Benthic, the dive log app for divers', 'The latest version of the Benthic dive log app: what is new, improved and fixed on phone and tablet, with Benthic+ and in Benthic Desktop for computers.'],
      newsBenthic: ['Benthic', 'Benthic release notes: the dive log app for mobile', 'What changed in the latest version of the free Benthic dive log app for iPhone, iPad and Android: new features, improvements and fixes, subject by subject.'],
      newsPlus: ['Benthic+', 'Benthic+ release notes: the dive log app on every device', 'What changed in the latest version of Benthic+, the subscription of the Benthic dive log app: phone, tablet and computer, sync, account, exports and fixes.'],
      newsBureau: ['Benthic Desktop', 'Benthic Desktop release notes: the desktop dive log app', 'What changed in the latest version of Benthic Desktop, the dive log app for Windows, macOS and Linux: new features, improvements and fixes, subject by subject.'],
      help: ['Help', 'Benthic help: questions about the dive log app and Benthic+', 'Answers about the Benthic dive log app: getting started, importing and exporting your logbook, dive computers, Benthic Desktop and the Benthic+ subscription.'],
      compatible: ['Compatibility', 'Benthic dive log app: compatible dive computers and files', 'Download Shearwater, Suunto, Mares, Scubapro or Cressi dive computers by Bluetooth to the Benthic dive log. Imports Subsurface (.ssrf, .xml), UDDF, FIT, CSV.'],
      privacy: ['Privacy policy', 'Benthic privacy policy: the data of your dive log app', 'Which data the Benthic dive log app uses on your device, with your account and with Benthic+, where it goes, which permissions it asks and how to erase it.'],
      terms: ['Benthic+ terms of use', 'Benthic+ terms of use: the subscription of the dive log app', 'The terms of the Benthic+ subscription of the Benthic dive log app: your logbook stays yours, your data is encrypted, and the shared map of dive sites.'],
      freeTerms: ['Free version terms of use', 'Terms of use of Benthic, the free dive log app for mobile', 'The terms of the free Benthic dive log app for phone and tablet: free software, your logbook stays with you, what the app sends to Benthic, and no warranty.'],
      saleTerms: ['Terms of sale', 'Benthic Desktop terms of sale: buying the desktop dive log', 'Buying Benthic Desktop, the desktop dive log app: what you buy, the payment through Paddle, the 30-day refund and how to contact us about your order.'],
    },
    fr: {
      home: ['Benthic', 'Benthic : carnet de plongée pour téléphone, tablette et PC', 'Carnet de plongée gratuit pour iPhone et Android : téléchargement de l’ordinateur de plongée, profils, statistiques, carte. Importe vos carnets Subsurface.'],
      desktop: ['Benthic Desktop', 'Benthic Desktop : carnet de plongée Windows, macOS et Linux', 'Benthic Desktop met votre carnet de plongée sur votre ordinateur : téléchargez vos plongées, comparez vos profils. 29,99 $ US une fois, sans abonnement.'],
      compare: ['Comparer', 'Carnet de plongée : comparer Benthic, Bureau et Benthic+', 'Le carnet de plongée Benthic gratuit, Benthic Desktop pour PC et Benthic+ avec synchro et sauvegarde, fonction par fonction. Importe les carnets Subsurface.'],
      download: ['Télécharger', 'Télécharger Benthic Desktop, le carnet de plongée pour PC', 'Les installateurs de Benthic Desktop pour Windows, macOS et Linux. Connectez-vous avec le courriel de votre achat ou de votre abonnement Benthic+ pour l’activer.'],
      news: ['Quoi de neuf ?', 'Quoi de neuf dans Benthic, le carnet de plongée mobile', 'La dernière version du carnet de plongée Benthic : les nouveautés et les corrections sur téléphone et tablette, avec Benthic+ et dans Benthic Desktop.'],
      newsBenthic: ['Benthic', 'Nouveautés de Benthic, le carnet de plongée gratuit', 'Ce qui a changé dans la dernière version du carnet de plongée Benthic pour iPhone, iPad et Android : nouveautés, améliorations et corrections, par sujet.'],
      newsPlus: ['Benthic+', 'Nouveautés de Benthic+, l’abonnement du carnet de plongée', 'Ce qui a changé dans la dernière version de Benthic+, l’abonnement du carnet de plongée Benthic : téléphone, tablette, ordinateur, synchro et compte.'],
      newsBureau: ['Benthic Desktop', 'Nouveautés de Benthic Desktop, le carnet de plongée pour PC', 'Ce qui a changé dans la dernière version de Benthic Desktop, le carnet de plongée pour Windows, macOS et Linux : nouveautés, améliorations et corrections.'],
      help: ['Aide', 'Aide Benthic : le carnet de plongée, Bureau et Benthic+', 'Réponses sur le carnet de plongée Benthic : premiers pas, import et export du carnet, ordinateurs de plongée, Benthic Desktop et l’abonnement Benthic+.'],
      compatible: ['Compatibilité', 'Carnet de plongée Benthic : ordinateurs compatibles', 'Téléchargez votre Shearwater, Suunto, Mares, Scubapro ou Cressi en Bluetooth dans le carnet de plongée Benthic. Importe Subsurface (.ssrf, .xml), UDDF, FIT.'],
      privacy: ['Politique de confidentialité', 'Confidentialité : les données du carnet de plongée Benthic', 'Les données qu’utilise le carnet de plongée Benthic sur votre appareil, avec votre compte et Benthic+, où elles vont et comment les effacer.'],
      terms: ['Conditions d’utilisation de Benthic+', 'Conditions de Benthic+, l’abonnement du carnet de plongée', 'Les conditions de l’abonnement Benthic+ du carnet de plongée Benthic : votre carnet reste à vous, vos données sont chiffrées, et la carte commune des sites.'],
      freeTerms: ['Conditions de la version gratuite', 'Conditions du carnet de plongée Benthic, version gratuite', 'Les conditions du carnet de plongée Benthic gratuit : un logiciel libre, votre carnet reste à vous, ce que l’app envoie à Benthic, et l’absence de garantie.'],
      saleTerms: ['Conditions de vente', 'Conditions de vente de Benthic Desktop, carnet de plongée PC', 'L’achat de Benthic Desktop, le carnet de plongée pour ordinateur : ce que vous achetez, le paiement par Paddle, le remboursement sous 30 jours et le contact.'],
    },
    de: {
      home: ['Benthic', 'Benthic: Tauchlogbuch für Smartphone, Tablet und Computer', 'Kostenloses Tauchlogbuch für iPhone und Android: Download vom Tauchcomputer, Profile, Statistik und Karte deiner Tauchplätze. Importiert Subsurface-Logbücher.'],
      desktop: ['Benthic Desktop', 'Benthic Desktop: Tauchlogbuch für Windows, macOS und Linux', 'Benthic Desktop bringt dein Tauchlogbuch auf den Computer: Tauchgänge laden, Profile vergleichen, planen. $29.99 US einmalig, ohne Abo, für Windows, macOS.'],
      compare: ['Vergleichen', 'Tauchlogbuch: Benthic, Bureau und Benthic+ im Vergleich', 'Das kostenlose Tauchlogbuch Benthic, Benthic Desktop für den Computer und Benthic+ mit Sync und Backup im Vergleich. Importiert Subsurface-Logbücher.'],
      download: ['Download', 'Benthic Desktop herunterladen: Tauchlogbuch für den Computer', 'Die Installationsprogramme von Benthic Desktop für Windows, macOS und Linux. Melde dich mit der E-Mail-Adresse deines Kaufs oder deines Abos Benthic+ an.'],
      news: ['Neuheiten', 'Neuheiten in Benthic, dem Tauchlogbuch für alle Geräte', 'Die neueste Version des Tauchlogbuchs Benthic: was auf Smartphone und Tablet, mit Benthic+ und in Benthic Desktop neu, verbessert und behoben ist.'],
      newsBenthic: ['Benthic', 'Neuheiten in Benthic, dem kostenlosen Tauchlogbuch', 'Was sich in der neuesten Version des Tauchlogbuchs Benthic für iPhone, iPad und Android geändert hat: Neues, Verbesserungen und Korrekturen nach Themen.'],
      newsPlus: ['Benthic+', 'Neuheiten in Benthic+, dem Abo des Tauchlogbuchs Benthic', 'Was sich in der neuesten Version von Benthic+ geändert hat, dem Abo des Tauchlogbuchs Benthic: Smartphone, Tablet, Computer, Synchronisierung und Konto.'],
      newsBureau: ['Benthic Desktop', 'Neuheiten in Benthic Desktop, dem Tauchlogbuch für den PC', 'Was sich in der neuesten Version von Benthic Desktop geändert hat, dem Tauchlogbuch für Windows, macOS und Linux: Neues, Verbesserungen und Korrekturen.'],
      help: ['Hilfe', 'Hilfe zu Benthic: Fragen zum Tauchlogbuch und zu Benthic+', 'Antworten zum Tauchlogbuch Benthic: erste Schritte, Import und Export des Logbuchs, Tauchcomputer, Benthic Desktop und das Abo Benthic+, kurz erklärt.'],
      compatible: ['Kompatibilität', 'Tauchlogbuch Benthic: kompatible Tauchcomputer und Dateien', 'Lade Shearwater, Suunto, Mares, Scubapro oder Cressi per Bluetooth ins Tauchlogbuch Benthic. Importiert Subsurface (.ssrf, .xml), UDDF, FIT.'],
      privacy: ['Datenschutzerklärung','Datenschutz: die Daten des Tauchlogbuchs von Benthic','Welche Daten das Tauchlogbuch Benthic auf dem Gerät, mit Konto und mit Benthic+ nutzt, wohin sie gehen, welche Berechtigungen es braucht und wie du sie löschst.'],
      terms: ['Nutzungsbedingungen von Benthic+', 'Nutzungsbedingungen von Benthic+, dem Abo des Tauchlogbuchs', 'Die Bedingungen des Abos Benthic+ für das Tauchlogbuch Benthic: dein Logbuch gehört dir, deine Daten sind verschlüsselt, und die gemeinsame Karte der Plätze.'],
      freeTerms: ['Bedingungen der kostenlosen Version', 'Nutzungsbedingungen des kostenlosen Tauchlogbuchs Benthic', 'Die Bedingungen des kostenlosen Tauchlogbuchs Benthic: freie Software, dein Logbuch bleibt bei dir, was die App an Benthic sendet, und keine Gewährleistung.'],
      saleTerms: ['Verkaufsbedingungen', 'Verkaufsbedingungen von Benthic Desktop, Tauchlogbuch für PC', 'Der Kauf von Benthic Desktop, dem Tauchlogbuch für den Computer: was du kaufst, die Zahlung über Paddle, die Erstattung innerhalb von 30 Tagen und der Kontakt.'],
    },
    es: {
      home: ['Benthic', 'Benthic: diario de buceo para móvil, tableta y ordenador', 'Diario de buceo gratuito para iPhone y Android: descarga del ordenador de buceo, perfiles, estadísticas y mapa de tus sitios. Importa diarios de Subsurface.'],
      desktop: ['Benthic Desktop', 'Benthic Desktop: diario de buceo para Windows, macOS y Linux', 'Benthic Desktop lleva tu diario de buceo al ordenador: descarga inmersiones, compara perfiles y planifica. $29.99 US en un pago, sin suscripción.'],
      compare: ['Comparar', 'Diario de buceo: compara Benthic, Benthic Desktop y Benthic+', 'El diario de buceo Benthic gratuito, Benthic Desktop para ordenador y Benthic+ con sincronización y copia, función por función. Importa diarios de Subsurface.'],
      download: ['Descargar', 'Descargar Benthic Desktop, el diario de buceo para ordenador', 'Los instaladores de Benthic Desktop para Windows, macOS y Linux. Inicia sesión con el correo de tu compra o de tu suscripción Benthic+ para activarlo.'],
      news: ['Novedades', 'Novedades de Benthic, el diario de buceo para buceadores', 'La última versión del diario de buceo Benthic: lo nuevo, lo mejorado y lo corregido en móvil y tableta, con Benthic+ y en Benthic Desktop para ordenador.'],
      newsBenthic: ['Benthic', 'Novedades de Benthic, el diario de buceo para móvil', 'Lo que ha cambiado en la última versión del diario de buceo Benthic para iPhone, iPad y Android: novedades, mejoras y correcciones, tema por tema.'],
      newsPlus: ['Benthic+', 'Novedades de Benthic+, la suscripción del diario de buceo', 'Lo que ha cambiado en la última versión de Benthic+, la suscripción del diario de buceo Benthic: móvil, tableta, ordenador, sincronización y cuenta.'],
      newsBureau: ['Benthic Desktop', 'Novedades de Benthic Desktop, diario de buceo para ordenador', 'Lo que ha cambiado en la última versión de Benthic Desktop, el diario de buceo para Windows, macOS y Linux: novedades, mejoras y correcciones por tema.'],
      help: ['Ayuda', 'Ayuda de Benthic: el diario de buceo, Bureau y Benthic+', 'Respuestas sobre el diario de buceo Benthic: primeros pasos, importar y exportar tu diario, ordenadores de buceo, Benthic Desktop y la suscripción Benthic+.'],
      compatible: ['Compatibilidad', 'Diario de buceo Benthic: ordenadores y archivos compatibles', 'Descarga tu Shearwater, Suunto, Mares, Scubapro o Cressi por Bluetooth en el diario de buceo Benthic. Importa Subsurface (.ssrf, .xml), UDDF, FIT y CSV.'],
      privacy: ['Política de privacidad','Privacidad: los datos del diario de buceo de Benthic','Qué datos usa el diario de buceo Benthic en tu dispositivo, con tu cuenta y con Benthic+, adónde van, qué permisos pide, cómo borrarlos y cómo contactarnos.'],
      terms: ['Condiciones de uso de Benthic+', 'Condiciones de Benthic+, la suscripción del diario de buceo', 'Las condiciones de la suscripción Benthic+ del diario de buceo Benthic: tu diario es tuyo, tus datos están cifrados, y el mapa compartido de sitios de buceo.'],
      freeTerms: ['Condiciones de la versión gratuita', 'Condiciones de uso del diario de buceo Benthic gratuito', 'Las condiciones del diario de buceo Benthic gratuito: software libre, tu diario sigue siendo tuyo, lo que la app envía a Benthic, y sin garantía de ningún tipo.'],
      saleTerms: ['Condiciones de venta', 'Condiciones de venta de Benthic Desktop, diario de buceo', 'La compra de Benthic Desktop, el diario de buceo para ordenador: lo que compras, el pago con Paddle, el reembolso en 30 días y cómo contactarnos sobre tu pedido.'],
    },
    ja: {
      home: ['Benthic', 'Benthic：スマホ・PC対応のダイブログ アプリ', '無料のダイブログ アプリ。ダイブコンピューターからダウンロードして、プロファイル、統計、ダイブサイトの地図を確認できます。iPhone と Android 対応。Subsurface のログブックも取り込めます。'],
      desktop: ['Benthic Desktop', 'Benthic Desktop：PC 用ダイブログ アプリ', 'Benthic Desktop は、ダイブログ アプリをコンピューターの大画面で使えるデスクトップ版です。ダイブをダウンロードし、プロファイルを比較し、プランを立てられます。$29.99 US の買い切りで、サブスクリプションはありません。'],
      compare: ['比較', 'ダイブログ比較：Benthic・Bureau・Benthic+', '無料の Benthic、コンピューター向けの Benthic Desktop、同期とバックアップを備えた Benthic+ を機能ごとに比較します。Subsurface のログブックのインポートに対応しています。'],
      download: ['ダウンロード', 'Benthic Desktop をダウンロード：PC 用ダイブログ', 'Windows、macOS、Linux 向けの Benthic Desktop インストーラーです。購入時または Benthic+ のサブスクリプションのメールアドレスでサインインすると、有効になります。'],
      news: ['新着情報', 'Benthic の新着情報：ダイブログ アプリの最新版', 'ダイブログ アプリ Benthic の最新バージョンで、新しくなったこと、改善されたこと、修正されたことをお知らせします。スマートフォン、タブレット、Benthic+、Benthic Desktop の各プランに対応しています。'],
      newsBenthic: ['Benthic', 'Benthic の更新履歴：無料のダイブログ アプリ', '無料のダイブログ アプリ Benthic の最新バージョンでの変更点です。iPhone、iPad、Android 向けの新機能、改善、修正を、テーマごとにまとめています。'],
      newsPlus: ['Benthic+', 'Benthic+ の更新履歴：全端末対応のダイブログ', 'ダイブログ アプリ Benthic のサブスクリプション、Benthic+ の最新バージョンでの変更点です。スマートフォン、タブレット、コンピューターでの同期、アカウント、エクスポート、修正を掲載しています。'],
      newsBureau: ['Benthic Desktop', 'Benthic Desktop の更新履歴：PC 用ダイブログ', 'Windows、macOS、Linux 向けのダイブログ アプリ Benthic Desktop の最新バージョンでの変更点です。新機能、改善、修正を、テーマごとにまとめています。'],
      help: ['ヘルプ', 'Benthic ヘルプ：ダイブログ アプリのよくある質問', 'ダイブログ アプリ Benthic についての回答集です。はじめに、ログブックのインポートとエクスポート、ダイブコンピューター、Benthic Desktop、Benthic+ のサブスクリプションを説明します。'],
      compatible: ['対応状況', 'Benthic ダイブログ：対応ダイブコンピューターとファイル', 'Shearwater、Suunto、Mares、Scubapro、Cressi などから Bluetooth で Benthic にダウンロードできます。Subsurface、UDDF、FIT、CSV のインポートにも対応。'],
      privacy: ['プライバシーポリシー','Benthic プライバシーポリシー：ダイブログのデータの扱い','ダイブログ アプリ Benthic が端末、アカウント、Benthic+ で使うデータ、その送り先、必要な権限、データの消去方法、問い合わせ先を分かりやすく説明します。'],
      terms: ['Benthic+ 利用規約', 'Benthic+ 利用規約：ダイブログのサブスクリプション', 'ダイブログ アプリ Benthic のサブスクリプション、Benthic+ の利用規約です。ログブックはお客様のもの、データは暗号化され、ダイブサイトの地図は共有されます。'],
      freeTerms: ['無料版の利用規約', 'Benthic 無料版の利用規約：モバイル向けダイブログ', 'スマートフォンとタブレット向けの無料ダイブログ アプリ Benthic の利用規約です。フリーソフトウェア、ログブックはお客様のもの、Benthic に送られる情報、無保証について説明します。'],
      saleTerms: ['販売条件', 'Benthic Desktop 販売条件：PC 用ダイブログ', 'デスクトップ版ダイブログ アプリ Benthic Desktop の購入について。購入内容、Paddle によるお支払い、30日間の返金、ご注文についてのお問い合わせ方法を説明します。'],
    },
    it: {
      home: ['Benthic', 'Benthic: logbook immersioni per telefono, tablet e PC', 'Logbook per immersioni gratuito per iPhone e Android: download dal computer subacqueo, profili, statistiche e mappa dei siti. Importa i logbook di Subsurface.'],
      desktop: ['Benthic Desktop', 'Benthic Desktop: logbook immersioni per Windows, macOS, Linux', 'Benthic Desktop porta il tuo logbook subacqueo sul computer: scarica le immersioni, confronta i profili e pianifica. $29.99 US una volta sola, senza abbonamento.'],
      compare: ['Confronta', 'Logbook immersioni: confronta Benthic, Bureau e Benthic+', 'Il logbook per immersioni Benthic gratuito, Benthic Desktop per computer e Benthic+ con sincronizzazione e backup, funzione per funzione. Importa Subsurface.'],
      download: ['Scarica', 'Scarica Benthic Desktop, il logbook immersioni per computer', 'I programmi di installazione di Benthic Desktop per Windows, macOS e Linux. Accedi con l’e-mail del tuo acquisto o dell’abbonamento Benthic+ per attivarlo.'],
      news: ['Novità', 'Novità di Benthic, l’app logbook immersioni per subacquei', 'L’ultima versione del logbook per immersioni Benthic: novità, miglioramenti e correzioni su telefono e tablet, con Benthic+ e in Benthic Desktop per computer.'],
      newsBenthic: ['Benthic', 'Novità di Benthic, il logbook immersioni per telefono', 'Cosa è cambiato nell’ultima versione del logbook per immersioni Benthic per iPhone, iPad e Android: novità, miglioramenti e correzioni, argomento per argomento.'],
      newsPlus: ['Benthic+', 'Novità di Benthic+, l’abbonamento del logbook immersioni', 'Cosa è cambiato nell’ultima versione di Benthic+, l’abbonamento del logbook per immersioni Benthic: telefono, tablet, computer, sincronizzazione e account.'],
      newsBureau: ['Benthic Desktop', 'Novità di Benthic Desktop, il logbook immersioni per PC', 'Cosa è cambiato nell’ultima versione di Benthic Desktop, il logbook per immersioni per Windows, macOS e Linux: novità, miglioramenti e correzioni per argomento.'],
      help: ['Aiuto', 'Aiuto Benthic: domande sul logbook immersioni e Benthic+', 'Risposte sul logbook per immersioni Benthic: primi passi, importare ed esportare il logbook, computer subacquei, Benthic Desktop e l’abbonamento Benthic+.'],
      compatible: ['Compatibilità', 'Logbook immersioni Benthic: computer subacquei e file', 'Scarica via Bluetooth il tuo Shearwater, Suunto, Mares, Scubapro o Cressi nel logbook Benthic. Importa Subsurface (.ssrf, .xml), UDDF, FIT e CSV.'],
      privacy: ['Informativa sulla privacy','Privacy: i dati del logbook per immersioni Benthic','Quali dati usa il logbook per immersioni Benthic sul tuo dispositivo, con l’account e con Benthic+, dove vanno, quali autorizzazioni chiede e come cancellarli.'],
      terms: ['Condizioni d’uso di Benthic+', 'Condizioni di Benthic+, l’abbonamento del logbook immersioni', 'Le condizioni dell’abbonamento Benthic+ del logbook per immersioni Benthic: il logbook resta tuo, i tuoi dati sono cifrati e la mappa condivisa dei siti.'],
      freeTerms: ['Condizioni della versione gratuita', 'Condizioni d’uso del logbook immersioni Benthic gratuito', 'Le condizioni del logbook per immersioni Benthic gratuito: software libero, il logbook resta tuo, cosa l’app invia a Benthic e nessuna garanzia di alcun tipo.'],
      saleTerms: ['Condizioni di vendita', 'Condizioni di vendita di Benthic Desktop, logbook immersioni', 'L’acquisto di Benthic Desktop, il logbook per immersioni per computer: cosa acquisti, il pagamento con Paddle, il rimborso entro 30 giorni e come contattarci.'],
    },
    ko: {
      home: ['Benthic', 'Benthic: 휴대폰·태블릿·PC용 다이빙 로그 앱', '아이폰과 안드로이드에서 쓰는 무료 다이빙 로그 앱이에요. 다이브 컴퓨터에서 내려받고 프로파일, 통계, 다이브 사이트 지도를 봐요. Subsurface 로그북도 가져와요.'],
      desktop: ['Benthic Desktop', 'Benthic Desktop: Windows·Mac 다이빙 로그', 'Benthic Desktop는 다이빙 로그북을 컴퓨터로 가져와요. 다이빙을 내려받고 프로파일을 비교하고 계획해요. $29.99 US 한 번 결제, 구독 없음.'],
      compare: ['비교', '다이빙 로그 앱 비교: Benthic, Bureau, Benthic+', '무료 다이빙 로그 앱 Benthic, 컴퓨터용 Benthic Desktop, 동기화와 백업이 있는 Benthic+를 기능별로 비교해요. Subsurface 로그북도 가져와요.'],
      download: ['내려받기', 'Benthic Desktop 내려받기: 컴퓨터용 다이빙 로그', 'Windows, macOS, Linux용 Benthic Desktop 설치 파일이에요. 구매 또는 Benthic+ 구독에 쓴 이메일로 로그인하면 바로 쓸 수 있어요.'],
      news: ['새로운 기능', 'Benthic 새로운 기능: 다이빙 로그 업데이트', '다이빙 로그 앱 Benthic의 최신 버전에서 새로워진 점, 개선된 점, 고쳐진 점이에요. 휴대폰, 태블릿, Benthic+, 컴퓨터용 Benthic Desktop별로 정리했어요.'],
      newsBenthic: ['Benthic', 'Benthic 새로운 기능: 모바일 다이빙 로그 업데이트', '아이폰, 아이패드, 안드로이드용 다이빙 로그 앱 Benthic의 최신 버전에서 바뀐 점이에요. 새로운 기능, 개선, 수정을 주제별로 정리했어요.'],
      newsPlus: ['Benthic+', 'Benthic+ 새로운 기능: 다이빙 로그 구독 업데이트', '다이빙 로그 앱 Benthic의 구독 Benthic+의 최신 버전에서 바뀐 점이에요. 휴대폰, 태블릿, 컴퓨터, 동기화, 계정의 변화를 정리했어요.'],
      newsBureau: ['Benthic Desktop', 'Benthic Desktop 새로운 기능: PC 다이빙 로그 업데이트', 'Windows, macOS, Linux용 다이빙 로그 Benthic Desktop의 최신 버전에서 바뀐 점이에요. 새로운 기능, 개선, 수정을 주제별로 정리했어요.'],
      help: ['도움말', 'Benthic 도움말: 다이빙 로그, Bureau, Benthic+', '다이빙 로그 앱 Benthic에 대한 답이에요. 시작하기, 로그북 가져오기와 내보내기, 다이브 컴퓨터, Benthic Desktop, Benthic+ 구독을 다뤄요.'],
      compatible: ['호환성', 'Benthic 다이빙 로그: 호환 다이브 컴퓨터와 파일', 'Shearwater, Suunto, Mares, Scubapro, Cressi 다이브 컴퓨터를 Bluetooth로 내려받아요. Subsurface, UDDF, FIT, CSV 파일도 가져와요.'],
      privacy: ['개인정보 처리방침','Benthic 개인정보 처리방침: 다이빙 로그 앱의 데이터','다이빙 로그 앱 Benthic이 기기, 계정, Benthic+에서 어떤 데이터를 쓰는지, 어디로 가는지, 어떻게 지우는지 알려 줘요.'],
      terms: ['Benthic+ 이용 약관', 'Benthic+ 이용 약관: 다이빙 로그 구독 약관', '다이빙 로그 앱 Benthic의 구독 Benthic+의 약관이에요. 내 로그북은 내 것이고, 데이터는 암호화되며, 다이브 사이트 지도를 함께 써요.'],
      freeTerms: ['무료 버전 약관', '무료 다이빙 로그 앱 Benthic 이용 약관', '무료 다이빙 로그 Benthic의 약관이에요. 자유 소프트웨어이고, 로그북은 내 것이며, Benthic으로 전송되는 정보와 보증 없음을 안내해요.'],
      saleTerms: ['판매 약관', 'Benthic Desktop 판매 약관: 컴퓨터용 다이빙 로그', '컴퓨터용 다이빙 로그 Benthic Desktop의 구매 약관이에요. 구매 내용, Paddle 결제, 30일 환불, 주문 관련 문의 방법을 안내해요.'],
    },
    zh: {
      home: ['Benthic', 'Benthic：潜水日志App，手机、平板、电脑通用', '适用于iPhone和Android的免费潜水日志App：从潜水电脑表下载潜水，查看剖面、统计和潜点地图，可导入Subsurface日志。'],
      desktop: ['Benthic Desktop', 'Benthic Desktop：电脑版潜水日志App', 'Benthic Desktop把潜水日志带到Windows、macOS和Linux电脑上：下载潜水、比较剖面、制定计划。一次性付费$29.99 US，无需订阅。'],
      compare: ['比较', '潜水日志App：对比Benthic与Benthic+', '免费的Benthic潜水日志、电脑版Benthic Desktop和带同步备份的Benthic+，逐项功能比较，可导入Subsurface日志。'],
      download: ['下载', '下载Benthic Desktop：电脑版潜水日志App', '适用于Windows、macOS和Linux的Benthic Desktop安装程序。用购买或Benthic+订阅时的邮箱登录即可激活。'],
      news: ['更新内容', 'Benthic更新内容：潜水日志App最新版本', 'Benthic潜水日志最新版本的新功能、改进和修复：手机、平板、Benthic+以及电脑版Benthic Desktop。'],
      newsBenthic: ['Benthic', 'Benthic更新内容：手机潜水日志App', 'Benthic潜水日志在iPhone、iPad和Android上最新版本的变化：新功能、改进和修复，按主题分类整理，一目了然。'],
      newsPlus: ['Benthic+', 'Benthic+更新内容：潜水日志订阅服务', 'Benthic+是Benthic潜水日志的订阅服务，这里是它最新版本的变化：手机、平板、电脑、设备间同步、账户、导出和修复。'],
      newsBureau: ['Benthic Desktop', 'Benthic Desktop更新内容：电脑版潜水日志', 'Benthic Desktop是适用于Windows、macOS和Linux的潜水日志，这里是最新版本的新功能、改进和修复。'],
      help: ['帮助', 'Benthic帮助：潜水日志、Bureau和Benthic+', '解答Benthic潜水日志的常见问题：开始使用、导入导出日志、潜水电脑表、Benthic Desktop和Benthic+订阅。'],
      compatible: ['兼容性', 'Benthic潜水日志：兼容的潜水电脑表', '通过蓝牙把Shearwater、Suunto、Mares、Scubapro、Cressi的潜水下载到Benthic，可导入Subsurface。'],
      privacy: ['隐私政策','Benthic隐私政策：潜水日志应用的数据','Benthic潜水日志应用在你的设备、账户和Benthic+中使用哪些数据、数据去向、需要哪些权限、如何删除，以及如何联系我们。'],
      terms: ['Benthic+使用条款', 'Benthic+使用条款：潜水日志订阅服务', 'Benthic+订阅的使用条款：你的潜水日志归你所有，你的数据都经过加密，以及所有潜水员共享的潜点地图，订阅前请先阅读。'],
      freeTerms: ['免费版条款', 'Benthic免费潜水日志使用条款与担保', 'Benthic免费潜水日志的使用条款：自由软件、日志留在你手中、哪些内容会发送给Benthic，以及不提供任何担保的说明。'],
      saleTerms: ['销售条款', 'Benthic Desktop销售条款：潜水日志购买', '购买Benthic Desktop电脑版潜水日志：购买的内容、通过Paddle付款、30天内退款，以及订单问题的联系方式。'],
    },
  }).map(([lang, pages]) => [lang, typeset(Object.fromEntries(Object.entries(pages).map(([k, [name, title, description]]) => [k, { name, title, description }])), lang === 'fr')]),
);
/**
 * The language tag of a site language, for lang, hreflang and inLanguage: the folder's code, except Simplified Chinese
 * (/zh/), written zh-CN so that browsers pick a mainland Chinese font and search engines show it in mainland China.
 * @param {string} c
 */
const langTag = (c) => (c === 'zh' ? 'zh-CN' : c);
const codes = /** @type {('en'|'fr'|'de'|'es'|'ja'|'it'|'ko'|'zh')[]} */ (Object.keys(languages));
/** The languages that have their own privacy policy (app/public/privacy/<language>.html); the others link to the English one. */
const PRIVACY_LANGS = new Set(codes.filter((c) => existsSync(join(root, 'app', 'public', 'privacy', `${c}.html`))));

/** Removes the source's leading comment: it is for the people who edit the file. */
const content = (/** @type {string} */ html) => html.replace(/^\s*<!--[\s\S]*?-->\s*/, '').trim();
/** Escapes a text for HTML. @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The pages of the site, by language: the address after /<language>/.
 * @type {Record<string, Record<string, string>>}
 */
const PATHS = {
  home: { en: '', fr: '', de: '', es: '', ja: '', it: '', ko: '', zh: '' },
  desktop: { en: 'desktop', fr: 'bureau', de: 'desktop', es: 'escritorio', ja: 'desktop', it: 'desktop', ko: 'desktop', zh: 'desktop' },
  buy: { en: 'desktop/buy', fr: 'bureau/achat', de: 'desktop/kaufen', es: 'escritorio/comprar', ja: 'desktop/buy', it: 'desktop/acquista', ko: 'desktop/buy', zh: 'desktop/buy' },
  thanks: { en: 'desktop/thanks', fr: 'bureau/merci', de: 'desktop/danke', es: 'escritorio/gracias', ja: 'desktop/thanks', it: 'desktop/grazie', ko: 'desktop/thanks', zh: 'desktop/thanks' },
  compare: { en: 'compare', fr: 'comparer', de: 'vergleich', es: 'comparar', ja: 'compare', it: 'confronta', ko: 'compare', zh: 'compare' },
  news: { en: 'whats-new', fr: 'quoi-de-neuf', de: 'neuheiten', es: 'novedades', ja: 'whats-new', it: 'novita', ko: 'whats-new', zh: 'whats-new' },
  newsBenthic: { en: 'whats-new/benthic', fr: 'quoi-de-neuf/benthic', de: 'neuheiten/benthic', es: 'novedades/benthic', ja: 'whats-new/benthic', it: 'novita/benthic', ko: 'whats-new/benthic', zh: 'whats-new/benthic' },
  newsPlus: { en: 'whats-new/benthic-plus', fr: 'quoi-de-neuf/benthic-plus', de: 'neuheiten/benthic-plus', es: 'novedades/benthic-plus', ja: 'whats-new/benthic-plus', it: 'novita/benthic-plus', ko: 'whats-new/benthic-plus', zh: 'whats-new/benthic-plus' },
  newsBureau: { en: 'whats-new/benthic-bureau', fr: 'quoi-de-neuf/benthic-bureau', de: 'neuheiten/benthic-bureau', es: 'novedades/benthic-bureau', ja: 'whats-new/benthic-bureau', it: 'novita/benthic-bureau', ko: 'whats-new/benthic-bureau', zh: 'whats-new/benthic-bureau' },
  help: { en: 'help', fr: 'aide', de: 'hilfe', es: 'ayuda', ja: 'help', it: 'aiuto', ko: 'help', zh: 'help' },
  download: { en: 'download', fr: 'telecharger', de: 'download', es: 'descargar', ja: 'download', it: 'scarica', ko: 'download', zh: 'download' },
  privacy: { en: 'privacy', fr: 'privacy', de: 'datenschutz', es: 'privacidad', ja: 'privacy', it: 'informativa-privacy', ko: 'privacy', zh: 'privacy' },
  terms: { en: 'terms', fr: 'terms', de: 'terms', es: 'terms', ja: 'terms', it: 'terms', ko: 'terms', zh: 'terms' },
  freeTerms: { en: 'free-terms', fr: 'conditions-gratuites', de: 'kostenlos-bedingungen', es: 'condiciones-gratuitas', ja: 'free-terms', it: 'condizioni-gratuite', ko: 'free-terms', zh: 'free-terms' },
  saleTerms: { en: 'sale-terms', fr: 'conditions-de-vente', de: 'verkaufsbedingungen', es: 'condiciones-de-venta', ja: 'sale-terms', it: 'condizioni-di-vendita', ko: 'sale-terms', zh: 'sale-terms' },
  compatible: { en: 'compatible-dive-computers', fr: 'ordinateurs-compatibles', de: 'kompatible-tauchcomputer', es: 'ordenadores-compatibles', ja: 'compatible-dive-computers', it: 'computer-subacquei-compatibili', ko: 'compatible-dive-computers', zh: 'compatible-dive-computers' },
};
/**
 * The address of a page in a language. A language without its own privacy policy links to the English one.
 * @param {string} lang @param {keyof typeof PATHS} key @returns {string}
 */
const href = (lang, key) => (key === 'privacy' && !PRIVACY_LANGS.has(lang) ? href('en', key) : `${langRoot(lang)}${PATHS[key][lang]}`);
/** The languages a page exists in (the privacy policy: only those with their own file). @param {keyof typeof PATHS} key */
const pageLangs = (key) => (key === 'privacy' ? codes.filter((c) => PRIVACY_LANGS.has(c)) : codes);
/** The folder of a language: / for English (the default), /fr/ for French. @param {string} lang */
function langRoot(lang) {
  return lang === 'en' ? '/' : `/${lang}/`;
}

// --- Search engines and sharing: the <head> of a page, the sitemap -----------------------
/** True when a page of a language is indexed (it has its title and description in SEO). @param {string} lang @param {string} key */
const indexed = (lang, key) => Boolean(SEO[lang]?.[key]) && pageLangs(/** @type {any} */ (key)).includes(/** @type {any} */ (lang));
/** The absolute address of a page. @param {string} lang @param {keyof typeof PATHS} key */
const absolute = (lang, key) => `${SITE}${href(lang, key)}`;
/**
 * The hreflang alternates of a page: every language it exists in (never a page the language does not have, as the
 * privacy policy in German), and x-default on English, absolute. The sitemap repeats them.
 * @param {keyof typeof PATHS} key @param {(lang: string, url: string) => string} [line]
 */
function alternates(key, line = (l, u) => `<link rel="alternate" hreflang="${l}" href="${u}">`) {
  return [...pageLangs(key).map((c) => line(langTag(c), absolute(c, key))), line('x-default', absolute('en', key))].join('\n');
}

/** The price of Benthic Desktop as the pages show it (`price.bureau`, « $29.99 US »), for the structured data. */
const BUREAU_PRICE = (() => {
  const m = languages.en.price.bureau.match(/^\$(\d+\.\d{2})\s+US$/);
  if (!m) throw new Error(`price.bureau is not « $<amount> US »: ${languages.en.price.bureau}`);
  return m[1];
})();
/** An HTML text as plain text, for the structured data. @param {string} html */
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, NB).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** The parents of a page in the breadcrumb, under the home page. @type {Record<string, string[]>} */
const CRUMB_PARENTS = { download: ['desktop'], newsBenthic: ['news'], newsPlus: ['news'], newsBureau: ['news'] };

/**
 * The structured data (JSON-LD, schema.org) of an indexed page: the organization on every page; on the home page the
 * mobile app (free); on Benthic Desktop's page the desktop app with its price; on Help the questions and answers as
 * the page shows them (FAQPage); on every other page its breadcrumb.
 * @param {string} lang @param {keyof typeof PATHS} key
 */
function structuredData(lang, key) {
  const l = languages[lang];
  const s = SEO[lang];
  const organization = { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'Benthic', url: `${SITE}/`, logo: `${SITE}/assets/logo-light.svg`, email: SUPPORT, sameAs: [SOURCE] };
  /** @type {object[]} */
  const graph = [organization];
  const app = (/** @type {object} */ fields) => ({ ...fields, url: absolute(lang, key), description: s[key].description, inLanguage: langTag(lang), image: `${SITE}/assets/images/og-${lang}.png`, applicationCategory: 'SportsApplication', publisher: { '@id': organization['@id'] } });
  if (key === 'home') graph.push(app({ '@type': 'MobileApplication', name: 'Benthic', operatingSystem: 'iOS, Android', sameAs: [STORES.appStore, STORES.googlePlay], offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }));
  if (key === 'desktop') graph.push(app({ '@type': 'SoftwareApplication', name: 'Benthic Desktop', operatingSystem: 'Windows, macOS, Linux', offers: { '@type': 'Offer', price: BUREAU_PRICE, priceCurrency: 'USD', url: absolute(lang, 'desktop') } }));
  if (key === 'help') {
    const link = (/** @type {string} */ text) => text;
    graph.push({
      '@type': 'FAQPage',
      url: absolute(lang, key),
      inLanguage: langTag(lang),
      mainEntity: l.help.topics.flatMap((/** @type {any} */ t) =>
        t.faq.map(([q, a]) => ({ '@type': 'Question', name: plain(q), acceptedAnswer: { '@type': 'Answer', text: plain(typeof a === 'function' ? a(link) : a) } })),
      ),
    });
  }
  if (key !== 'home') {
    const steps = ['home', ...(CRUMB_PARENTS[key] ?? []), key];
    graph.push({ '@type': 'BreadcrumbList', itemListElement: steps.map((k, i) => ({ '@type': 'ListItem', position: i + 1, name: s[k].name, item: absolute(lang, /** @type {any} */ (k)) })) });
  }
  // « < » escaped: the JSON can never close its <script>.
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>\n`;
}

/**
 * The header of every page: the logo and « Benthic » (home), Benthic Desktop, Benthic+ (the
 * comparison), « What's new », Help, and the other language. The current section is underlined.
 * @param {string} lang @param {keyof typeof PATHS} key the page @param {string} [current] the nav entry to mark
 */
function siteHeader(lang, key, current) {
  const l = languages[lang];
  const nav = (/** @type {string} */ k, /** @type {string} */ text) =>
    `<a class="bc-site-header--link"${current === k ? ' aria-current="page"' : ''} href="${href(lang, /** @type {any} */ (k))}">${text}</a>`;
  return `<header class="bc-site-section bc-site-header">
  <a class="bc-site-header--home" href="${href(lang, 'home')}"><img src="/assets/logo-light.svg" alt="" width="32" height="32"><span>Benthic</span></a>
  <nav class="bc-site-header--nav">
    ${nav('compare', l.nav.plus)}
    ${nav('desktop', l.nav.desktop)}
    ${nav('news', l.nav.news)}
    ${nav('help', l.nav.help)}
    ${languageMenu(lang, key)}
  </nav>
</header>`;
}

/**
 * The language menu of the header (no mock-up draws it: added with German and Spanish, 8 December 2026): a button with
 * the current language opens the list of the site's languages, each in its own language, to the same page. A
 * <details> element, so it works without JavaScript; a small script in page() closes it on Escape or a click outside.
 * @param {string} lang @param {keyof typeof PATHS} key
 */
function languageMenu(lang, key) {
  const l = languages[lang];
  const items = pageLangs(key)
    .map((c) => `<li><a class="bc-site-language--option" href="${href(c, key)}" hreflang="${langTag(c)}" lang="${langTag(c)}"${c === lang ? ' aria-current="true"' : ''}>${languages[c].name}</a></li>`)
    .join('');
  return `<details class="bc-site-language">
      <summary class="bc-site-language--button"><span class="bc-site-language--label">${l.languageLabel}: </span>${l.name}<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
      <ul class="bc-site-language--list">${items}</ul>
    </details>`;
}

/** Closes the language menu on Escape (focus back on its button) or on a click outside it. */
const LANGUAGE_MENU_SCRIPT = `<script>
(function () {
  var menu = document.querySelector('.bc-site-language');
  if (!menu) return;
  document.addEventListener('click', function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
})();
</script>`;

/**
 * The footer of every page; « Write to us » opens a message to the support address. The link of the current page is
 * marked (task 507). After it, the banner of Google Analytics (task 2026-12-14-602), shown by its script until a choice, and
 * again from « Témoins ».
 * @param {string} lang @param {string} [key] the page; none (open.html, 404.html): the page is never measured
 */
function siteFooter(lang, key) {
  const f = languages[lang].footer;
  const current = (/** @type {string} */ k) => (key === k ? ' aria-current="page"' : '');
  return `<footer class="bc-site-section bc-site-footer">
  <span class="bc-site-footer--copyright">© 2026 Christian Rémillard</span>
  <a${current('privacy')} href="${href(lang, 'privacy')}">${f.privacy}</a>
  <button type="button" class="bc-site-footer--consent">${languages[lang].consent.title}</button>
  <a${current('freeTerms')} href="${href(lang, 'freeTerms')}">${f.freeTerms}</a>
  <a${current('terms')} href="${href(lang, 'terms')}">${f.terms}</a>
  <a${current('saleTerms')} href="${href(lang, 'saleTerms')}">${f.saleTerms}</a>
  <a href="${SOURCE}">${f.source}</a>
  <a href="mailto:${SUPPORT}">${f.write}</a>
</footer>
${consentBanner(lang, !!key, key === 'desktop' ? Number(BUREAU_PRICE) : 0)}`;
}

/**
 * The banner that asks for Google Analytics (docs/mockups/site-temoins.dc.html): hidden until site/analytics.js shows it.
 * @param {string} lang @param {boolean} measured whether the page can be measured
 * @param {number} price on Benthic Desktop's page, its price: the page counts as the product's view
 */
function consentBanner(lang, measured, price) {
  const c = languages[lang].consent;
  return `<div class="bc-site-section bc-consent" role="region" aria-label="${c.title}" data-measured="${measured ? 'yes' : 'no'}"${price ? ` data-item-price="${price}"` : ''} hidden>
  <p class="bc-consent--text">${c.text} <a href="${href(lang, 'privacy')}">${c.policy}</a></p>
  <div class="bc-consent--actions">
    <button type="button" class="bc-consent--button" data-choice="no">${c.no}</button>
    <button type="button" class="bc-consent--button" data-choice="yes">${c.yes}</button>
  </div>
</div>
<script>
${ANALYTICS_SCRIPT}</script>`;
}

/**
 * @param {string} lang
 * @param {keyof typeof PATHS} key the page
 * @param {{ title: string, description: string, heading?: string }} p
 * @param {string} body
 * @param {{ current?: string, simple?: boolean, head?: string, noindex?: boolean }} [o] the nav entry to mark;
 *   simple: the body is one block, put in the page's section here. Any other body brings its own blocks, each a
 *   .bc-site-section (site.css): the sides of every page come from that class alone
 */
function page(lang, key, p, body, o = {}) {
  const content = `${p.heading ? `<h1>${p.heading}</h1>\n` : ''}${body}`;
  const seo = !o.noindex && indexed(lang, key) ? SEO[lang][key] : null;
  const title = seo?.title ?? p.title;
  const description = seo?.description ?? p.description;
  const ogLocale = (/** @type {string} */ c) => languages[c].locale.replace('-', '_');
  const image = `${SITE}/assets/images/og-${lang}.png`;
  return `<!doctype html>
<html lang="${langTag(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
${o.noindex ? '<meta name="robots" content="noindex">\n' : ''}${seo ? `<link rel="canonical" href="${absolute(lang, key)}">\n` : ''}${alternates(key)}
<meta property="og:site_name" content="Benthic">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${absolute(lang, key)}">
<meta property="og:locale" content="${ogLocale(lang)}">
${pageLangs(key).filter((c) => c !== lang).map((c) => `<meta property="og:locale:alternate" content="${ogLocale(c)}">\n`).join('')}<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(languages[lang].home.heading)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
${APP_BANNER_PAGES.has(key) ? `<meta name="apple-itunes-app" content="app-id=${APPLE_APP_ID}">\n` : ''}<link rel="icon" href="/assets/logo-light.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/site.css">
${seo ? structuredData(lang, key) : ''}${o.head ?? ''}</head>
<body>
${siteHeader(lang, key, o.current)}
<main>
${o.simple ? `<div class="bc-site-section bc-site-simple">\n${content}\n</div>` : content}
</main>
${siteFooter(lang, key)}
${LANGUAGE_MENU_SCRIPT}
${body.includes('data-carousel') ? `${CAROUSEL_SCRIPT}\n` : ''}</body>
</html>
`;
}

// --- Shared pieces --------------------------------------------------------------------

const DOWNLOAD_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11 M7 10l5 5 5-5 M5 20h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** The computer of the badge on the blue hero of Benthic Desktop's page and of the download page. */
const COMPUTER_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 20h8 M12 16v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
/** The arrow after « Découvrir Benthic Desktop » on the home page (task 560). */
const ARROW_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14 M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK_ICON = '<svg class="bc-site-check" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** The Benthic mark drawn on the comparison's plan cards. @param {boolean} [outlined] white ring (on blue) */
const MARK_ICON = (outlined) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1F5C99"${outlined ? ' stroke="#FFFFFF" stroke-width="1.5"' : ''}/><path d="M5 14.1q3.5-3 7 0t7 0" fill="none" stroke="#072A4D" stroke-opacity="0.35" stroke-width="2.2" stroke-linecap="round"/><path d="M5 13q3.5-3 7 0t7 0" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/></svg>`;
const SYSTEM_NAMES = { mac: 'macOS', windows: 'Windows', linux: 'Linux' };
const SYSTEMS = /** @type {('mac'|'windows'|'linux')[]} */ (['mac', 'windows', 'linux']);

/**
 * The visitor's computer, as an inline script expression: 'mac', 'windows', 'linux', or ''
 * for a phone, a tablet (iPadOS says Macintosh but has touch points) or an unknown system.
 */
const DETECT_SYSTEM = `(function () {
  var uad = navigator.userAgentData, ua = navigator.userAgent || '', p = uad && uad.platform ? uad.platform : (navigator.platform || '') + ' ' + ua;
  if ((uad && uad.mobile) || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Mac/i.test(p) && navigator.maxTouchPoints > 1)) return '';
  return /Mac/i.test(p) ? 'mac' : /Win/i.test(p) ? 'windows' : /Linux|X11/i.test(p) && !/CrOS/i.test(p) ? 'linux' : '';
})()`;

/**
 * The official store badges (task 491, site/badges/): App Store first, then Google Play, the
 * language's own artwork, both 46 px high.
 * @param {string} lang @param {string} [cls] an extra class for the row
 */
function storeBadges(lang, cls = '') {
  const b = languages[lang].badges;
  return `<div class="bc-store-badges${cls ? ` ${cls}` : ''}">
  <a class="bc-store-badges--link" href="${STORES.appStore}"><img src="/assets/badges/app-store-${lang}.svg" alt="${b.appStore}" height="46"></a>
  <a class="bc-store-badges--link" href="${STORES.googlePlay}"><img src="/assets/badges/google-play-${lang}.svg" alt="${b.googlePlay}" height="46"></a>
</div>`;
}

/**
 * The language of a store badge's artwork: the official badge of the language when site/badges has it, else English
 * (a new language waits for its official files, see site/badges/README.md).
 * @param {string} lang
 */
function badgeLang(lang) {
  return existsSync(join(root, 'site', 'badges', `app-store-${lang}.svg`)) && existsSync(join(root, 'site', 'badges', `google-play-${lang}.svg`)) ? lang : 'en';
}
if (codes.some((c) => badgeLang(c) !== c)) console.log(`Warning: no official store badges for ${codes.filter((c) => badgeLang(c) !== c).join(', ')} in site/badges: the English ones are shown.`);

/** A list with check marks. @param {string[]} items @param {string} [cls] */
const checkList = (items, cls = '') => `<ul class="bc-site-checklist${cls ? ` ${cls}` : ''}">
${items.map((i) => `  <li>${CHECK_ICON}<span>${i}</span></li>`).join('\n')}
</ul>`;

/**
 * The home page's picture (task 492): the app on an Android tablet, in a dark tablet frame. The
 * pictures are made from the app by site/screenshots/capture.mjs, one per language
 * (site/images/tablet-<language>-<width>.webp).
 * @param {string} lang
 */
function tabletShot(lang) {
  const h = heroPicture('tablet', lang);
  return `<div class="bc-home-shot">
    <img class="bc-home-shot--picture" src="${h.src}" srcset="${h.srcset}" sizes="${h.sizes}" width="1400" height="678" fetchpriority="high" alt="${languages[lang].home.shotAlt}">
  </div>`;
}

/**
 * The hero picture of the home page (tablet) or of Benthic Desktop's page (desktop): its addresses, for the <img> and
 * for the preload of the page's <head>, so the browser fetches the same file early (it is the largest paint).
 * @param {'tablet'|'desktop'} kind @param {string} lang
 */
function heroPicture(kind, lang) {
  const [small, large] = kind === 'tablet' ? [700, 1400] : [600, 1200];
  const src = (/** @type {number} */ w) => `/assets/images/${kind}-${lang}-${w}.webp`;
  return { src: src(large), srcset: `${src(small)} ${small}w, ${src(large)} ${large}w`, sizes: '(max-width: 720px) calc(100vw - 40px), 600px' };
}
/** The preload of a hero picture. @param {'tablet'|'desktop'} kind @param {string} lang */
function heroPreload(kind, lang) {
  const h = heroPicture(kind, lang);
  return `<link rel="preload" as="image" type="image/webp" href="${h.src}" imagesrcset="${h.srcset}" imagesizes="${h.sizes}" fetchpriority="high">\n`;
}

/**
 * Benthic Desktop's picture (task 505): the desktop app with the sample logbook, the list and a dive's profile on the
 * right. Made from the app by site/screenshots/capture.mjs, one per language (site/images/desktop-<language>-<width>.webp).
 * @param {string} lang
 */
function desktopShot(lang) {
  const h = heroPicture('desktop', lang);
  return `<div class="bc-bureau-shot">
    <img class="bc-bureau-shot--picture" src="${h.src}" srcset="${h.srcset}" sizes="${h.sizes}" width="1200" height="750" fetchpriority="high" alt="${languages[lang].desktop.shotAlt}">
  </div>`;
}

/** The address of a « Buy Benthic Desktop » link: the purchase page, or the download page when the build has no Paddle settings. @param {string} lang */
const buyLink = (lang) => `href="${href(lang, paddleReady ? 'buy' : 'download')}"`;

const BUY_CHECK = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BUY_LOGO = MARK_ICON().replace('width="24" height="24"', 'width="40" height="40"');
const BUY_TRUST_ICONS = {
  lock: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  person: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  document: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7z M14 3v4h4 M10 12h5 M10 16h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
};
const BUY_ALERT = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"><path d="M12 7v6 M12 17h.01" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const BUY_CHEVRON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * The purchase page of Benthic Desktop (task 541, docs/mockups/site-bureau-achat*.dc.html and site-m-bureau-achat*):
 * our order summary and trust lines around Paddle's inline checkout (PADDLE_CHECKOUT_SETTINGS). Its states follow
 * Paddle's events: loading (until checkout.loaded, or the error after about 15 s), contact details (step 1), payment
 * (step 2, after checkout.customer.created), the payment in progress and a declined card (Paddle's own, in its frame),
 * and the error card when Paddle's script or frame does not load. checkout.completed opens the thank-you page of the
 * same language with ?email= and ?order=, as the overlay did (task 486).
 * @param {string} lang
 */
function buyBody(lang) {
  const l = languages[lang];
  const b = l.buy;
  const base = l.price.bureau;
  const cfg = {
    token: PADDLE.token,
    priceId: PADDLE.priceId,
    sandbox: PADDLE.environment === 'sandbox',
    settings: { ...PADDLE_CHECKOUT_SETTINGS, locale: lang === 'zh' ? 'zh-Hans' : lang }, // Paddle names Simplified Chinese zh-Hans
    thanks: href(lang, 'thanks'),
    lang,
    nb: NB,
    timeout: 15000,
    texts: { step1: b.step1, step2: b.step2, show: b.show, hide: b.hide, price: base, total: b.plusTaxes(base), pending: b.taxesPending },
  };
  const loadingField = '<div class="bc-buy-loading--group"><div class="bc-buy-loading--skel bc-buy-loading--label"></div><div class="bc-buy-loading--skel"></div></div>';
  return `<div class="bc-buy--intro"><span class="bc-buy--eyebrow">${b.eyebrow}</span><h1>${b.heading}</h1><p class="bc-buy--lead">${b.lead}</p></div>
<div class="bc-buy--layout">
  <div class="bc-buy--checkout">
    <p class="bc-buy--step" hidden><strong></strong>${NB}· <span></span></p>
    <div class="bc-buy-frame" aria-busy="true">
      <div class="bc-buy-loading">
        ${loadingField}
        ${loadingField}
        ${loadingField}
        <div class="bc-buy-loading--center"><span class="bc-buy-loading--spinner" aria-hidden="true"></span><span role="status">${b.loading}</span></div>
      </div>
      <div class="${PADDLE_CHECKOUT_SETTINGS.frameTarget} ${PADDLE_CHECKOUT_SETTINGS.frameTarget}--waiting"></div>
    </div>
    <div class="bc-buy-error" role="alert" hidden>
      <span class="bc-buy-error--icon">${BUY_ALERT}</span>
      <h2>${b.errorTitle}</h2>
      <p>${b.errorText}</p>
      <div class="bc-buy-error--actions"><button type="button" class="bc-site-button bc-buy-error--retry">${b.retry}</button><a class="bc-site-button bc-site-button--outlined" href="mailto:${SUPPORT}">${l.footer.write}</a></div>
      <p class="bc-buy-error--address">${SUPPORT}</p>
    </div>
  </div>
  <div class="bc-buy--aside">
    <section class="bc-buy-summary bc-buy-summary--closed" aria-labelledby="bc-buy-summary-title">
      <h2 class="bc-buy-summary--title" id="bc-buy-summary-title">${b.summary}</h2>
      <div class="bc-buy-summary--head">${BUY_LOGO}<span class="bc-buy-summary--name">Benthic Desktop<span class="bc-buy-summary--sub" data-buy="head-total">${cfg.texts.total}</span></span><button type="button" class="bc-buy-summary--toggle" aria-expanded="false" aria-controls="bc-buy-summary-details"><span>${b.show}</span>${BUY_CHEVRON}</button></div>
      <div class="bc-buy-summary--product">${BUY_LOGO}<div><div class="bc-buy-summary--name">Benthic Desktop</div><div class="bc-buy-summary--sub">${b.productSub}</div></div></div>
      <div class="bc-buy-summary--details" id="bc-buy-summary-details">
        <span class="bc-buy-summary--sub bc-buy-summary--phone-sub">${b.productSub}</span>
        <ul class="bc-buy-summary--list">${b.items.map((i) => `<li>${BUY_CHECK}${i}</li>`).join('')}</ul>
        <dl class="bc-buy-summary--rows"><dt>${b.price}</dt><dd data-buy="price">${base}</dd><dt>${b.taxes}</dt><dd class="bc-buy-summary--pending" data-buy="tax">${b.taxesPending}</dd><dt class="bc-buy-summary--total">${b.total}</dt><dd class="bc-buy-summary--total" data-buy="total">${cfg.texts.total}</dd></dl>
        <p class="bc-buy-summary--note" hidden>${b.converted}</p>
      </div>
    </section>
    <div class="bc-buy-trust">
      <p>${BUY_TRUST_ICONS.lock}<span>${b.trustPaddle}</span></p>
      <p>${BUY_TRUST_ICONS.person}<span>${b.trustAccount}</span></p>
      <p>${BUY_TRUST_ICONS.document}<a href="${href(lang, 'saleTerms')}">${b.trustTerms}</a></p>
    </div>
  </div>
</div>
<script>
(function () {
  var cfg = ${JSON.stringify(cfg)}, t = cfg.texts;
  var $ = function (sel) { return document.querySelector(sel); };
  var step = $('.bc-buy--step'), frame = $('.bc-buy-frame'), loading = $('.bc-buy-loading'), target = $('.' + cfg.settings.frameTarget);
  var error = $('.bc-buy-error'), summary = $('.bc-buy-summary'), toggle = $('.bc-buy-summary--toggle'), note = $('.bc-buy-summary--note');
  var field = function (name) { return $('[data-buy="' + name + '"]'); };
  var timer = 0, initialized = false, measured = {};

  // Google Analytics, if the visitor accepted (site/analytics.js): each step once, never with Paddle's sandbox. The value is
  // without taxes, in the buyer's currency; nothing about the buyer.
  function measure(name, d, more, done) {
    var send = window.bcMeasure && !cfg.sandbox && !measured[name];
    if (!send) { if (done) done(); return; }
    measured[name] = true;
    var totals = (d && d.totals) || {}, value = (totals.subtotal || 0) - (totals.discount || 0), params = Object.assign({}, more);
    if (value && d.currency_code) Object.assign(params, { currency: d.currency_code, value: value, items: window.bcMeasureItem(value) });
    window.bcMeasure(name, params, done);
  }

  // An amount in the buyer's currency, written for the page's language: dollars as the site writes them
  // (« 39,99 $ CA » in French, « $39.99 CA » otherwise), other currencies as the browser writes them.
  function money(amount, code) {
    var digits = new Intl.NumberFormat(cfg.lang, { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
    if (/^(USD|CAD|AUD|NZD|SGD|HKD|MXN)$/.test(code)) {
      var n = new Intl.NumberFormat(cfg.lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
      if (cfg.lang === 'fr') return n + cfg.nb + '$' + cfg.nb + code.slice(0, 2);
      // English, German and Spanish: « $39.99 CA », as the app writes « $12.99 US » (decided on 9 December 2026).
      return '$' + new Intl.NumberFormat('en', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount) + cfg.nb + code.slice(0, 2);
    }
    return new Intl.NumberFormat(cfg.lang, { style: 'currency', currency: code }).format(amount);
  }
  function setStep(n) {
    step.hidden = !n;
    if (!n) return;
    var s = n === 1 ? t.step1 : t.step2;
    step.querySelector('strong').textContent = s[0];
    step.querySelector('span').textContent = s[1];
  }
  // The summary folds on a phone (site.css); on a computer it is always open.
  function setOpen(open) {
    summary.classList.toggle('bc-buy-summary--closed', !open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('span').textContent = open ? t.hide : t.show;
  }
  toggle.addEventListener('click', function () { setOpen(toggle.getAttribute('aria-expanded') !== 'true'); });
  // Before the buyer's country is known: the price in US dollars, taxes to come.
  function resetTotals() {
    field('price').textContent = t.price;
    field('tax').textContent = t.pending;
    field('tax').classList.add('bc-buy-summary--pending');
    field('total').textContent = field('head-total').textContent = t.total;
    note.hidden = true;
  }
  // Paddle's totals for the buyer's country (numbers in the currency's main unit).
  function showTotals(d) {
    var country = d && d.customer && d.customer.address && d.customer.address.country_code;
    if (!country || !d.totals || !d.currency_code) return;
    field('price').textContent = money(d.totals.subtotal, d.currency_code);
    field('tax').textContent = money(d.totals.tax, d.currency_code);
    field('tax').classList.remove('bc-buy-summary--pending');
    field('total').textContent = field('head-total').textContent = money(d.totals.total, d.currency_code);
    note.hidden = d.currency_code === 'USD';
  }
  function showLoading() {
    clearTimeout(timer);
    error.hidden = true;
    frame.hidden = false;
    frame.setAttribute('aria-busy', 'true');
    frame.classList.remove('bc-buy-frame--ready');
    loading.hidden = false;
    target.classList.add(cfg.settings.frameTarget + '--waiting');
    setStep(0);
    setOpen(false);
    resetTotals();
    timer = setTimeout(fail, cfg.timeout);
  }
  // Paddle's script or frame did not load: our card in place of the frame; the summary stays, without taxes.
  function fail() {
    clearTimeout(timer);
    measure('checkout_error', null, { reason: 'not_loaded' });
    try { if (window.Paddle) Paddle.Checkout.close(); } catch (e) {}
    target.innerHTML = '';
    frame.hidden = true;
    error.hidden = false;
    setStep(0);
    setOpen(false);
    resetTotals();
  }
  function ready() {
    clearTimeout(timer);
    loading.hidden = true;
    target.classList.remove(cfg.settings.frameTarget + '--waiting');
    frame.classList.add('bc-buy-frame--ready');
    frame.setAttribute('aria-busy', 'false');
    setStep(1);
    setOpen(true);
  }
  function onEvent(e) {
    var d = (e && e.data) || {};
    switch (e && e.name) {
      case 'checkout.loaded': ready(); showTotals(d); measure('begin_checkout', d); break;
      case 'checkout.customer.created': case 'checkout.customer.updated': setStep(2); setOpen(true); showTotals(d); measure('add_payment_info', d); break;
      case 'checkout.customer.removed': setStep(1); setOpen(true); resetTotals(); break;
      case 'checkout.items.updated': case 'checkout.updated': showTotals(d); break;
      // The payment in progress and a declined card are drawn by Paddle in its frame: the page only folds its summary.
      case 'checkout.payment.initiated': frame.setAttribute('aria-busy', 'true'); setOpen(false); break;
      case 'checkout.payment.failed': case 'checkout.payment.error': frame.setAttribute('aria-busy', 'false'); measure('checkout_error', null, { reason: 'payment_failed' }); break;
      case 'checkout.error': if (loading.hidden === false) fail(); break;
      case 'checkout.completed':
        var q = new URLSearchParams();
        if (d.customer && d.customer.email) q.set('email', d.customer.email);
        if (d.transaction_id) q.set('order', d.transaction_id);
        measure('purchase', d, { transaction_id: d.transaction_id, tax: (d.totals && d.totals.tax) || 0 }, function () { location.href = cfg.thanks + (q.toString() ? '?' + q : ''); });
        break;
    }
  }
  function open() {
    try {
      if (!initialized) {
        if (cfg.sandbox) Paddle.Environment.set('sandbox');
        Paddle.Initialize({ token: cfg.token, eventCallback: onEvent });
        initialized = true;
      }
      target.innerHTML = '';
      Paddle.Checkout.open({ items: [{ priceId: cfg.priceId, quantity: 1 }], settings: cfg.settings });
    } catch (e) {
      fail();
    }
  }
  function load() {
    showLoading();
    if (!cfg.token || !cfg.priceId) { cfg.sandbox = true; return fail(); }
    if (window.Paddle) return open();
    var s = document.createElement('script');
    s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    s.onload = function () { if (window.Paddle) open(); else fail(); };
    s.onerror = function () { s.remove(); fail(); };
    document.head.appendChild(s);
  }
  $('.bc-buy-error--retry').addEventListener('click', load);
  load();
})();
</script>`;
}

// --- The pages --------------------------------------------------------------------------

/**
 * The dive computers the app downloads, as the home page's « Dive computers » slide gives them: the compatibility
 * page's list (task 2026-12-17-617), « over » its count rounded down to ten.
 */
const DC_COUNTS = { models: Math.floor(DIVE_COMPUTERS.length / 10) * 10, brands: new Set(DIVE_COMPUTERS.map((m) => m.vendor)).size };

/** The feature carousel of a page (task 2026-12-17-616, site/features.mjs). @param {string} lang @param {'home'|'compare'|'desktop'} key */
const features = (lang, key) => carousel(typeset(FEATURE_TEXTS[/** @type {keyof typeof FEATURE_TEXTS} */ (lang)], lang === 'fr'), key, { ...DC_COUNTS, formats: IMPORT_FORMAT_COUNT, species: SPECIES_COUNT, lang });

/** The home page (task 486, docs/mockups/site-accueil.dc.html; its carousel: task 2026-12-17-616). @param {string} lang */
function homeBody(lang) {
  const l = languages[lang];
  const h = l.home;
  return `<section class="bc-site-section bc-home-hero">
  <div class="bc-home-hero--text">
    <h1>${h.heading}</h1>
    <p class="bc-home-hero--sub">${h.sub}</p>
    <div class="bc-home-hero--actions" id="apps">
      ${storeBadges(lang, 'bc-store-badges--inline')}
      <a class="bc-site-button bc-site-button--dark" href="${href(lang, 'desktop')}">${h.desktopButton}</a>
    </div>
  </div>
  ${tabletShot(lang)}
</section>
${features(lang, 'home')}
<section class="bc-site-section bc-home-plans">
  <h2>${h.choose}</h2>
  <p class="bc-home-plans--sub">${h.chooseSub} <a href="${href(lang, 'compare')}">${h.compareLink}</a></p>
  <div class="bc-home-plans--cards">
    <div class="bc-plan-card">
      <h3>Benthic</h3>
      <p class="bc-plan-card--price"><strong>${h.free}</strong></p>
      ${checkList(h.freeItems)}
      <div class="bc-plan-card--action">${storeBadges(lang)}</div>
    </div>
    <div class="bc-plan-card bc-plan-card--featured">
      <span class="bc-plan-card--mark">${h.mostComplete}</span>
      <h3>Benthic+</h3>
      <p class="bc-plan-card--price"><strong>${l.price.plus}</strong> <span>${l.price.plusPer}</span></p>
      <p class="bc-plan-card--life">${l.price.plusLife}</p>
      ${checkList(h.plusItems)}
      <div class="bc-plan-card--action">${storeBadges(lang)}</div>
    </div>
    <div class="bc-plan-card">
      <h3>Benthic Desktop</h3>
      <p class="bc-plan-card--price"><strong>${l.price.bureau}</strong> <span>${l.price.once}</span></p>
      ${checkList(h.bureauItems)}
      <div class="bc-plan-card--action"><a class="bc-site-button" href="${href(lang, 'desktop')}">${h.discover}${ARROW_ICON}</a></div>
    </div>
  </div>
</section>`;
}

/** Benthic Desktop's page (task 486, docs/mockups/site-bureau.dc.html). @param {string} lang */
function desktopBody(lang) {
  const l = languages[lang];
  const d = l.desktop;
  const download = href(lang, 'download');
  return `<section class="bc-site-section bc-bureau-hero">
  <div class="bc-bureau-hero--text">
    <span class="bc-bureau-hero--badge">${COMPUTER_ICON}${d.badge}</span>
    <h1>${d.heading}</h1>
    <p class="bc-bureau-hero--sub">${d.sub}</p>
    <div class="bc-bureau-hero--actions">
      <a class="bc-site-button" ${buyLink(lang)}>${d.buy}</a>
      <span class="bc-bureau-hero--price"><strong>${l.price.bureau}</strong> ${d.heroPriceLine}</span>
    </div>
    <a class="bc-bureau-hero--link" href="${download}">${d.heroPlus}</a>
  </div>
  ${desktopShot(lang)}
</section>
${features(lang, 'desktop')}
<section class="bc-site-section bc-bureau-offer">
  <div class="bc-bureau-price">
    <p class="bc-bureau-price--price"><strong>${l.price.bureau}</strong> <span>${d.priceLine}</span></p>
    ${checkList(d.items, 'bc-site-checklist--large')}
    <div class="bc-bureau-price--buy">
      <a class="bc-site-button" ${buyLink(lang)}>${d.buy}</a>
      <span class="bc-bureau-price--secure">${d.secure[0]}<br>${d.secure[1]}</span>
    </div>
  </div>
  <div class="bc-bureau-side">
    <div class="bc-bureau-side--card">
      <h3>${d.havePlus}</h3>
      <p>${d.havePlusText}</p>
      <a class="bc-bureau-side--link" href="${download}">${DOWNLOAD_ICON}<span>${d.downloadLink}</span></a>
    </div>
    <div class="bc-bureau-side--card">
      <h3>${d.tryFirst}</h3>
      <p>${d.tryFirstText}</p>
      <a class="bc-bureau-side--link" href="${download}">${DOWNLOAD_ICON}<span>${d.downloadLink}</span></a>
    </div>
    <div class="bc-bureau-side--card bc-bureau-side--systems">
      <h3>${d.systems}</h3>
      ${checkList(d.systemItems, 'bc-site-checklist--small')}
    </div>
  </div>
</section>
<section class="bc-site-section bc-bureau-faq">
  <h2>${d.questions}</h2>
  <div class="bc-bureau-faq--list">
${d.faq.map(([q, a]) => `    <div class="bc-bureau-faq--item"><h3>${q}</h3><p>${typeof a === 'function' ? a(`<a href="${href(lang, 'compatible')}">${d.compatibleLink}</a>`, (/** @type {string} */ text) => `<a href="${href(lang, 'compare')}">${text}</a>`) : a}</p></div>`).join('\n')}
  </div>
</section>`;
}

/** The Material icons of the four Help topics, in order: flag, book, desktop, the Benthic+ diamond (task 509). */
const HELP_ICONS = [
  'M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z',
  'M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z',
  'M21 2H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h7v2H8v2h8v-2h-2v-2h7c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H3V4h18v12z',
  'M12 3l9 9-9 9-9-9z',
];

/**
 * The light rays on the « Can’t find your answer? » box (task 517), drawn like the app's FirstLaunchRays.svelte: the
 * 390 px drawing scaled by the box's width / 390 and anchored at the top left (`xMinYMin slice`), the sun far beyond
 * the top right corner. The rays are straight lines from the sun, so they are drawn down to y = 1000 and the box cuts
 * them; the fade (white to nothing at 65 % of the height) and the 2 px blur are in site.css, so they follow the box's
 * real size. A little stronger than in the app because the box is low.
 */
const HELP_RAYS = '<svg class="bc-help-contact--rays" aria-hidden="true" viewBox="0 0 390 1000" preserveAspectRatio="xMinYMin slice"><g fill="#fff"><polygon points="760,-900 -414,1000 -591.6,1000" fill-opacity="0.05"/><polygon points="760,-900 -190,1000 -290.4,1000" fill-opacity="0.045"/><polygon points="760,-900 72.6,1000 -112.8,1000" fill-opacity="0.06"/><polygon points="760,-900 188.5,1000 10.8,1000" fill-opacity="0.05"/></g></svg>';

/**
 * The section of the Help page that says where each provider shows its WebDAV address (task 599). The desktop app's
 * « Où trouver cette adresse ? » opens it: the id is the same in every language and never changes.
 */
const HELP_WEBDAV = 'webdav';

/** The Help page (docs/mockups/site-aide.dc.html): four topics, their questions, the WebDAV addresses, and a way to write to us. @param {string} lang */
function helpBody(lang) {
  const h = languages[lang].help;
  return `${surfaceHead(lang, 'help', `<section class="bc-site-section bc-help-intro">
  <h1>${h.heading}</h1>
  <p class="bc-help-intro--sub">${h.sub}</p>
  <div class="bc-help-topics">
${h.topics.map((t, i) => `    <a class="bc-help-topic" href="#${t.id}"><span class="bc-help-topic--icon"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"><path d="${HELP_ICONS[i]}" fill="currentColor"/></svg></span><span class="bc-help-topic--title">${t.title}</span><span class="bc-help-topic--text">${t.text}</span></a>`).join('\n')}
  </div>
</section>`)}
<div class="bc-site-section bc-help-answers">
${h.topics
  .map(
    (t) => `<section class="bc-bureau-faq" id="${t.id}">
  <h2>${t.title}</h2>
  <div class="bc-bureau-faq--list">
${t.faq.map(([q, a]) => `    <div class="bc-bureau-faq--item"><h3>${q}</h3><p>${typeof a === 'function' ? a((/** @type {string} */ text, /** @type {string} */ id, /** @type {string} */ page = 'compatible') => `<a href="${href(lang, page)}${id ? `#${id}` : ''}">${text}</a>`) : a}</p></div>`).join('\n')}
  </div>
</section>`,
  )
  .join('\n')}
<section class="bc-bureau-faq bc-help-webdav" id="${HELP_WEBDAV}">
  <h2>${h.webdav.title}</h2>
  <div class="bc-bureau-faq--list">
${h.webdav.items.map(([name, text]) => `    <div class="bc-bureau-faq--item"><h3>${name}</h3><p>${text}</p></div>`).join('\n')}
  </div>
</section>
</div>
<section class="bc-site-section bc-help-contact">
  <div class="bc-help-contact--card">
    ${HELP_RAYS}
    <div class="bc-help-contact--text">
      <h2>${h.notFound}</h2>
      <p>${h.notFoundText}</p>
    </div>
    <a class="bc-help-contact--button" href="mailto:${SUPPORT}">${SUPPORT}</a>
  </div>
</section>`;
}

// --- Compatible dive computers (task 506) -----------------------------------------------
/**
 * The dive computers of the catalog (data/dive-computer-images/catalog.json), in its order; their pictures are served
 * by the Benthic server (the page is on benthicdivelog.app, the pictures on the API's domain).
 * @type {{ vendor: string, product: string, slug: string, image128: string }[]}
 */
/** The brands' logos (tools/dc-images/logos.tsv), for a tile whose model has no picture or whose picture fails. */
const LOGOS = new Map(JSON.parse(await readFile(join(root, 'data', 'dive-computer-images', 'logos.json'), 'utf8')).map((/** @type {any} */ l) => [l.vendor, l]));
const DC_IMAGES = 'https://api.benthicdivelog.app';
/** Models shown before « Voir les … autres modèles »: every one on a computer; 6 per section on a phone (task 2026-12-17-617). */
const COMPAT_SHOWN = { desktop: Infinity, phone: 6, othersDesktop: Infinity, othersPhone: 6 };
/** A brand with this many models or more has its own section; the others are in « Autres marques » (task 2026-12-17-617). */
const COMPAT_OWN_SECTION = 5;
/** @param {string} s @returns {string} an id made from a name */
const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** A dive computer without a picture nor a logo: the generic silhouette (tools/dc-images/silhouette.svg, task 2026-12-17-619), served by the site itself. */
const COMPAT_SILHOUETTE = '/assets/dc-silhouette.svg';

/**
 * The page of the compatible dive computers (task 506, docs/mockups/site-compatibles.dc.html): every model of
 * libdivecomputer that Benthic downloads (task 2026-12-17-617, DIVE_COMPUTERS), a section per brand of 5 models or more,
 * the others in « Autres marques ». A tile shows the model's picture, else its brand's logo, else the generic silhouette
 * (task 2026-12-17-619); the same order when a picture or a logo does not load. Its name is always the model's.
 * @param {string} lang
 */
function compatibleBody(lang) {
  const c = languages[lang].compatible;
  const all = [...DIVE_COMPUTERS].sort((a, b) => a.vendor.localeCompare(b.vendor) || a.product.localeCompare(b.product, 'en', { numeric: true }));
  /** @typedef {(typeof DIVE_COMPUTERS)[number]} Model */
  /** @type {Map<string, Model[]>} */
  const byBrand = new Map();
  for (const m of all) byBrand.set(m.vendor, [...(byBrand.get(m.vendor) ?? []), m]);
  const brands = [...byBrand.keys()];
  const big = brands.filter((b) => byBrand.get(b).length >= COMPAT_OWN_SECTION);
  const others = all.filter((m) => byBrand.get(m.vendor).length < COMPAT_OWN_SECTION);
  const tile = (/** @type {Model} */ m, /** @type {number} */ i, /** @type {number} */ capDesktop, /** @type {number} */ capPhone, /** @type {boolean} */ withVendor) => {
    const rest = `${i >= capDesktop ? ' bc-compat-tile--rest-desktop' : ''}${i >= capPhone ? ' bc-compat-tile--rest-phone' : ''}`;
    const search = esc(`${m.vendor} ${m.product}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
    const name = esc(`${m.vendor} ${m.product}`);
    const logo = LOGOS.get(m.vendor);
    const src = m.picture ?? logo?.image128;
    const picture = `<img class="bc-compat-tile--picture" src="${src ? DC_IMAGES + src : COMPAT_SILHOUETTE}" alt="${name}" width="128" height="128" loading="lazy" decoding="async"${m.picture && logo ? ` data-logo="${DC_IMAGES}${logo.image128}"` : ''}>`;
    return `<div class="bc-compat-tile${rest}" data-search="${search}">${picture}<span class="bc-compat-tile--name">${withVendor ? `<span class="bc-compat-tile--vendor">${esc(m.vendor)}</span>` : ''}${esc(m.product)}</span></div>`;
  };
  const section = (/** @type {string} */ id, /** @type {string} */ name, /** @type {Model[]} */ models, /** @type {number} */ capDesktop, /** @type {number} */ capPhone, /** @type {boolean} */ withVendor) => {
    const more = (/** @type {number} */ cap, /** @type {string} */ device) =>
      models.length > cap ? `<span class="bc-compat-brand--more-${device}">${c.more(models.length - cap)}</span>` : '';
    const button = models.length > Math.min(capDesktop, capPhone)
      ? `\n  <button type="button" class="bc-compat-brand--more${models.length > capDesktop ? '' : ' bc-compat-brand--more-phone-only'}">${more(capDesktop, 'desktop')}${more(capPhone, 'phone')}</button>`
      : '';
    return `<section class="bc-compat-brand" id="${id}">
  <h2>${esc(name)}<span class="bc-compat-brand--count">${c.models(models.length)}</span></h2>
  <div class="bc-compat-brand--grid">${models.map((m, i) => tile(m, i, capDesktop, capPhone, withVendor)).join('')}</div>${button}
</section>`;
  };
  return `${surfaceHead(lang, 'compatible', `<section class="bc-site-section bc-compat-head">
  <h1>${c.heading}</h1>
  <p>${c.sub}</p>
  <nav class="bc-compat-jump" aria-label="${languages[lang].onThisPage}"><a href="#${c.computersId}" aria-current="true">${c.computers} <span>${all.length}</span></a><a href="#${c.formatsId}">${c.formats} <span>${IMPORT_FORMAT_COUNT}</span></a></nav>
</section>`)}
<div class="bc-site-section bc-compat-list" id="${c.computersId}">
<p class="bc-compat-intro">${c.intro(DC_COUNTS.models, DC_COUNTS.brands)}</p>
<div class="bc-compat-find">
  <label class="bc-compat-search">${'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" fill="currentColor"/></svg>'}<input class="bc-compat-search--input" type="search" placeholder="${c.search}" data-short="${c.searchShort}" aria-label="${c.searchShort}" autocomplete="off"></label>
  <nav class="bc-compat-brands" aria-label="${c.brands}">${brands.map((b) => `<a href="#${big.includes(b) ? slugify(b) : c.othersId}">${esc(b)}</a>`).join(' ')}</nav>
</div>
${big.map((b) => section(slugify(b), b, byBrand.get(b), COMPAT_SHOWN.desktop, COMPAT_SHOWN.phone, false)).join('\n')}
${section(c.othersId, c.others, others, COMPAT_SHOWN.othersDesktop, COMPAT_SHOWN.othersPhone, true)}
<p class="bc-compat-list--none" hidden>${c.none}</p>
</div>
${formatsSection(lang)}
<script>
(function () {
  var input = document.querySelector('.bc-compat-search--input');
  var list = document.querySelector('.bc-compat-list');
  var phone = window.matchMedia('(max-width: 720px)');
  var place = function () { input.placeholder = phone.matches ? input.getAttribute('data-short') : ${JSON.stringify(c.search)}; };
  // A model's picture that does not load: its brand's logo, then the generic silhouette (task 2026-12-17-619).
  list.addEventListener('error', function (e) {
    var img = e.target;
    if (img.tagName !== 'IMG' || !img.classList.contains('bc-compat-tile--picture')) return;
    var logo = img.getAttribute('data-logo');
    img.removeAttribute('data-logo');
    if (logo) img.src = logo;
    else if (img.getAttribute('src') !== ${JSON.stringify(COMPAT_SILHOUETTE)}) img.src = ${JSON.stringify(COMPAT_SILHOUETTE)};
  }, true);
  place();
  phone.addEventListener('change', place);
  list.querySelectorAll('.bc-compat-brand--more').forEach(function (b) {
    b.addEventListener('click', function () { b.closest('.bc-compat-brand').classList.add('bc-compat-brand--open'); });
  });
  var fold = function (s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); };
  input.addEventListener('input', function () {
    var q = fold(input.value), any = false;
    list.classList.toggle('bc-compat-list--searching', q !== '');
    list.querySelectorAll('.bc-compat-brand').forEach(function (sec) {
      var shown = 0;
      sec.querySelectorAll('.bc-compat-tile').forEach(function (t) {
        var hit = !q || t.getAttribute('data-search').indexOf(q) >= 0;
        t.hidden = !hit;
        if (hit) shown++;
      });
      sec.hidden = shown === 0;
      if (shown) any = true;
    });
    list.querySelector('.bc-compat-list--none').hidden = any;
  });
  // The two links of the head: the one of the section on screen is filled.
  var jumps = [].slice.call(document.querySelectorAll('.bc-compat-jump a'));
  var formats = document.getElementById(${JSON.stringify(c.formatsId)});
  var mark = function () {
    var at = formats.getBoundingClientRect().top <= window.innerHeight / 2 ? 1 : 0;
    jumps.forEach(function (a, i) { if (i === at) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  };
  window.addEventListener('scroll', mark, { passive: true });
  window.addEventListener('hashchange', mark);
  mark();
})();
</script>`;
}

/**
 * « Formats de fichiers » of the compatibility page (task 510, docs/mockups/site-compatibles.dc.html): what « Importer
 * un carnet » reads, from the app's own list (app/src/lib/import-formats.js), in the columns of its « Formats acceptés »
 * dialog; what the app exports, from desktop-export.js with the app's names and texts.
 * @param {string} lang
 */
function formatsSection(lang) {
  const c = languages[lang].compatible;
  const app = APP_TEXTS[lang];
  const ext = (/** @type {string[]} */ list) => `<span class="bc-fmt-ext">${list.join(', ')}</span>`;
  const two = (/** @type {string} */ name, /** @type {string} */ text, /** @type {string} */ pill, /** @type {string} */ more = '') =>
    `<li class="bc-fmt-two"><span><strong>${esc(name)}</strong><small>${esc(text)}</small>${more}</span>${pill}</li>`;
  const column = (/** @type {string} */ title, /** @type {string[]} */ rows) => `<div class="bc-fmt-col"><h4>${esc(title)}</h4><ul>${rows.join('')}</ul></div>`;
  const imports = FORMAT_COLUMNS.map((col) =>
    column(app.importFormats.column[col], formatsOf(col).map((f) => `<li><span>${esc(f.name)}</span>${ext(f.extensions)}</li>`)),
  );
  // The Benthic file's row links to its specification, under its description (docs/mockups/site-compatibles.dc.html).
  const exportRow = (/** @type {string} */ f) =>
    two(app.export.formats[f], app.export.formatTexts[f], isUpload(f) ? `<span class="bc-fmt-ext">${c.online}</span>` : ext([`.${exportExtension(f)}`]), f === 'benthic' ? `<a class="bc-fmt-spec" href="${FORMAT_SPEC}">${c.formatSpec}</a>` : '');
  const exports = [
    column(c.exportWhole, [exportRow('benthic')]),
    column(c.exportDives, DIVE_FORMATS.map(exportRow)),
    column(c.exportElsewhere, c.exportOthers.map((/** @type {[string, string, string[]]} */ [name, text, list]) => two(name, text, ext(list)))),
  ];
  return `<section class="bc-site-section bc-fmt" id="${c.formatsId}">
  <h2>${c.formats}</h2>
  <p class="bc-fmt-lead">${c.formatsLead}</p>
  <div class="bc-fmt-card bc-fmt-card--import"><h3>${c.import} <span>${c.formatCount(IMPORT_FORMAT_COUNT)}</span></h3><p>${c.importWhere}</p><div class="bc-fmt-cols">${imports.join('')}</div></div>
  <div class="bc-fmt-card bc-fmt-card--export"><h3>${c.export}</h3><p>${c.exportWhere}</p><div class="bc-fmt-cols">${exports.join('')}</div></div>
</section>`;
}

// --- The privacy policy and the terms (task 507) -----------------------------------------
/**
 * The page of a legal text in the site's look (docs/mockups/site-confidentialite.dc.html, site-conditions.dc.html): the
 * title, the description and the update date as a pill; on a computer, « Sur cette page » with a link to each h2 (the
 * current section marked while scrolling) beside the text in a white card. The text is the app's own file, unchanged
 * but for the ids of its headings, its update date moved to the head, and « En bref » (the privacy policy's first h2
 * and its list) in a box.
 * @param {string} lang @param {'privacy'|'terms'|'freeTerms'|'saleTerms'} key @param {string} html the source, without its leading comment
 */
function legalBody(lang, key, html) {
  const l = languages[lang];
  const p = l[key];
  let updated = '';
  let text = html.replace(/<p class="bc-about-text--updated">([\s\S]*?)<\/p>\s*/, (_, u) => ((updated = u.trim()), ''));
  /** @type {{ id: string, title: string }[]} */
  const toc = [];
  // A heading may carry its own id, the same in every language (« Benthic+ à vie »: #benthic-plus-a-vie, task 2026-12-22-648).
  text = text.replace(/<h2(?: id="([^"]+)")?>([\s\S]*?)<\/h2>/g, (_, own, t) => {
    let id = own || slugify(t.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ')) || `section-${toc.length + 1}`;
    while (toc.some((e) => e.id === id)) id += '-2';
    toc.push({ id, title: t });
    return `<h2 id="${id}">${t}</h2>`;
  });
  if (key === 'privacy') text = text.replace(/(<h2 id="[^"]+">[\s\S]*?<\/h2>\s*<ul>[\s\S]*?<\/ul>)/, '<div class="bc-legal-brief">$1</div>');
  return `${surfaceHead(lang, key, `<section class="bc-site-section bc-legal-head">
  <h1>${p.heading}</h1>
  <p>${p.description}</p>
${updated ? `  <span class="bc-legal-updated">${updated}</span>
` : ''}</section>`)}
<div class="bc-site-section bc-legal-body">
  <nav class="bc-legal-toc" aria-label="${l.onThisPage}"><strong>${l.onThisPage}</strong>${toc.map((e, i) => `<a href="#${e.id}"${i ? '' : ' aria-current="true"'}>${e.title}</a>`).join('')}</nav>
  <article class="bc-legal-article">
${text}
  </article>
</div>
<script>
(function () {
  var links = [].slice.call(document.querySelectorAll('.bc-legal-toc a'));
  var heads = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var mark = function () {
    var at = 0;
    heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top <= 120) at = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) at = heads.length - 1;
    links.forEach(function (a, i) { if (i === at) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  };
  window.addEventListener('scroll', mark, { passive: true });
  window.addEventListener('hashchange', mark);
  mark();
})();
</script>`;
}

// --- The « surface and profile » head (task 509) -----------------------------------------
/**
 * The dive profile drawn behind the title of each page without the blue band (docs/mockups/site-aide.dc.html,
 * site-compatibles, site-confidentialite, site-conditions): its path in a 620 × 200 box, the depth label and
 * the « Palier 5 m » label at their places.
 */
const HEAD_PROFILES = {
  saleTerms: { d: 'M0 18 L60 18 L110 150 L160 160 L220 140 L270 120 L330 112 L380 96 L430 86 L470 70 L520 66 L565 30 L620 18', depth: [160, 160, '24 m'], stop: [430, 60] },
  help: { d: 'M0 18 L40 18 L110 168 L150 176 L185 162 L215 180 L250 170 L290 186 L330 172 L370 150 L400 118 L430 96 L470 92 L490 70 L540 66 L560 30 L620 18', depth: [248, 160, '24 m'], stop: [474, 58] },
  compatible: { d: 'M0 18 L40 18 L80 140 L130 146 L160 120 L210 126 L240 96 L300 100 L340 130 L380 126 L430 84 L480 78 L520 62 L560 58 L585 26 L620 18', depth: [86, 170, '18 m'], stop: [462, 54] },
  privacy: { d: 'M0 18 L40 18 L90 110 L140 120 L200 104 L260 116 L320 100 L380 92 L430 80 L470 76 L500 60 L550 58 L575 26 L620 18', depth: [196, 140, '12 m'], stop: [440, 52] },
  terms: { d: 'M0 18 L50 18 L120 186 L170 190 L210 150 L260 128 L320 120 L370 98 L420 92 L460 74 L520 70 L560 34 L620 18', depth: [132, 180, '32 m'], stop: [420, 64] },
  freeTerms: { d: 'M0 18 L50 18 L100 130 L150 138 L200 120 L260 112 L320 100 L370 90 L420 84 L460 70 L520 66 L560 30 L620 18', depth: [140, 150, '15 m'], stop: [430, 60] },
};

/**
 * A page head on a band that goes from white to pale blue, a dive profile behind the title on the right and a wave
 * into the page at its bottom (task 509). The profile is decoration only.
 * @param {string} lang @param {keyof typeof HEAD_PROFILES} key @param {string} section the title block, a <section>
 */
function surfaceHead(lang, key, section) {
  const p = HEAD_PROFILES[key];
  const gradient = `bc-site-head-fill-${key}`;
  return `<div class="bc-site-head bc-site-head--${key}">
  <svg class="bc-site-head--profile" aria-hidden="true" width="560" height="150" viewBox="0 0 620 200" preserveAspectRatio="none"><defs><linearGradient id="${gradient}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F5C99" stop-opacity="0.10"/><stop offset="1" stop-color="#1F5C99" stop-opacity="0"/></linearGradient></defs><path d="${p.d}" fill="none" stroke="#1F5C99" stroke-opacity="0.35" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><path d="${p.d} L620 200 L0 200 Z" fill="url(#${gradient})"/><g class="bc-site-head--labels" fill="#1F5C99" fill-opacity="0.35"><text x="${p.depth[0]}" y="${p.depth[1]}">${p.depth[2].replace(' ', NB)}</text><text x="${p.stop[0]}" y="${p.stop[1]}">${languages[lang].stopLabel}</text></g></svg>
  ${section}
  <svg class="bc-site-head--wave" aria-hidden="true" viewBox="0 0 1440 40" preserveAspectRatio="none" width="100%" height="40"><path d="M0 20 C 240 44, 480 0, 720 18 S 1200 40, 1440 14 L1440 40 L0 40 Z" fill="#F4F4F2"/></svg>
</div>`;
}

/** @param {'mac'|'windows'|'linux'} s @param {string} lang the line under a system: requirement and size */
function systemLine(s, lang) {
  const d = languages[lang].download;
  const size = DESKTOP_RELEASE.sizeMB[s];
  return d.requirement[s] + (size ? `${NB}· ${size}${NB}${d.mb}` : '');
}

/**
 * The thank-you page (task 486, docs/mockups/site-bureau-merci.dc.html): Paddle's
 * checkout.completed sends the buyer here with ?email= and ?order=. Opened directly (no
 * e-mail), the address lines are left out. The visitor's system comes first and filled.
 * @param {string} lang
 */
function thanksBody(lang) {
  const l = languages[lang];
  const t = l.thanks;
  const write = `<a href="mailto:${SUPPORT}">${l.footer.write}</a>`;
  const d = l.download;
  const featured = SYSTEMS.map(
    (s) => `<div class="bc-download-featured" data-system="${s}" hidden>
          <div class="bc-download-featured--text">
            <span class="bc-download-featured--label">${d.forYou}</span>
            <span class="bc-download-featured--name">${d.for(SYSTEM_NAMES[s])}</span>
            <span class="bc-download-featured--line">${systemLine(s, lang)}</span>
          </div>
          <a class="bc-download-featured--button" href="${installerUrl(s)}">${DOWNLOAD_ICON}${d.button}</a>
        </div>
        <p class="bc-thanks--others" data-system="${s}" hidden>${t.others(
          ...SYSTEMS.filter((o) => o !== s).map((o) => `<a data-other="${o}" href="${installerUrl(o)}">${SYSTEM_NAMES[o]}</a>`),
        )}</p>`,
  ).join('\n        ');
  const buttons = SYSTEMS.map(
    (s) => `<a class="bc-thanks-system" data-system="${s}" href="${installerUrl(s)}">
          <span class="bc-thanks-system--name">${DOWNLOAD_ICON}${SYSTEM_NAMES[s]}</span>
          <span class="bc-thanks-system--line">${systemLine(s, lang)}</span>
        </a>`,
  ).join('\n        ');
  const step = (/** @type {number} */ n, /** @type {string} */ inner) => `<div class="bc-thanks-step">
      <span class="bc-thanks-step--number">${n}</span>
      <div class="bc-thanks-step--body">
        ${inner}
      </div>
    </div>`;
  return `<div class="bc-thanks">
  <div class="bc-thanks--intro">
    <span class="bc-thanks--done"><svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    <h1>${t.heading}</h1>
    <p class="bc-thanks--receipt" data-with-email hidden>${t.receipt('<strong data-email></strong>')}</p>
  </div>
  <div class="bc-thanks--steps">
    ${step(1, `<h3>${t.step1}</h3>
        <div class="bc-thanks--featured">
        ${featured}
        </div>
        <div class="bc-thanks--systems">
        ${buttons}
        </div>`)}
    ${step(2, `<h3>${t.step2}</h3>
        ${SYSTEMS.map((s) => `<p class="bc-thanks--install" data-system="${s}">${t.install[s]}</p>`).join('\n        ')}`)}
    ${step(3, `<h3 data-with-email hidden>${t.step3}</h3>
        <h3 data-without-email>${t.step3NoEmail}</h3>
        <div class="bc-thanks--address" data-with-email hidden><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 7l9 6 9-6" fill="none" stroke="currentColor" stroke-width="2"/></svg><strong data-email></strong></div>
        <p class="bc-thanks--code">${t.code}</p>`)}
  </div>
  <p class="bc-thanks--problem"><span>${t.problem(write)}</span><span data-order hidden></span></p>
</div>
<script>
(function () {
  var q = new URLSearchParams(location.search), email = (q.get('email') || '').trim(), order = (q.get('order') || '').trim();
  var all = function (sel, fn) { document.querySelectorAll(sel).forEach(fn); };
  if (email) {
    all('[data-email]', function (el) { el.textContent = email; });
    all('[data-with-email]', function (el) { el.hidden = false; });
    all('[data-without-email]', function (el) { el.hidden = true; });
  }
  if (order) {
    var o = document.querySelector('[data-order]');
    o.textContent = ${JSON.stringify(t.order('ORDER'))}.replace('ORDER', order);
    o.hidden = false;
  }
  var s = ${DETECT_SYSTEM};
  if (!s) return;
  var show = function (sys) { all('.bc-thanks--install', function (el) { el.hidden = el.getAttribute('data-system') !== sys; }); };
  all('.bc-thanks--systems', function (el) { el.hidden = true; });
  all('.bc-download-featured[data-system="' + s + '"], .bc-thanks--others[data-system="' + s + '"]', function (el) { el.hidden = false; });
  all('.bc-thanks--others a', function (a) { a.addEventListener('click', function () { show(a.getAttribute('data-other')); }); });
  show(s);
})();
</script>`;
}

/** The comparison page (task 491 point 5, docs/mockups/site-comparer.dc.html). @param {string} lang */
function compareBody(lang) {
  const l = languages[lang];
  const c = l.compare;
  const icon = (/** @type {string} */ d, /** @type {number} */ size) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const check = '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const cell = (/** @type {boolean|string} */ v, /** @type {number} */ col) => {
    const plus = col === 2 ? ' bc-compare-table--plus' : '';
    if (v === true) return `<td class="bc-compare-table--cell${plus}"><span class="bc-compare-table--yes" role="img" aria-label="${c.included}">${check}</span></td>`;
    if (v === false) return `<td class="bc-compare-table--cell${plus}"><span class="bc-compare-table--no" role="img" aria-label="${c.notIncluded}"></span></td>`;
    return `<td class="bc-compare-table--cell${plus}"><span class="bc-compare-table--text">${c.cells[/** @type {keyof typeof c.cells} */ (v)]}</span></td>`;
  };
  const columns = ['Benthic', 'Benthic Desktop'];
  const groups = COMPARE_GROUPS.map(
    (g) => `<tr class="bc-compare-table--group"><th colspan="4" scope="colgroup"><span class="bc-compare-table--group-name"><span class="bc-compare-table--group-icon">${icon(g.icon, 19)}</span>${c.groups[/** @type {keyof typeof c.groups} */ (g.key)]}</span></th></tr>
${g.rows
  .map(
    ([key, ...cells], i) =>
      `<tr class="bc-compare-table--row${i % 2 ? ' bc-compare-table--alt' : ''}"><th scope="row">${c.rows[/** @type {keyof typeof c.rows} */ (key)]}</th>${cells
        .map((v, i) => cell(/** @type {boolean|string} */ (v), i))
        .join('')}</tr>`,
  )
  .join('\n')}`,
  ).join('\n');
  return `<section class="bc-site-section bc-compare-hero">
  <h1>${c.heading}</h1>
  <p>${c.sub}</p>
</section>
<section class="bc-compare-plans">
  <div class="bc-compare-plan">
    <span class="bc-compare-plan--name">${MARK_ICON()}Benthic</span>
    <span class="bc-compare-plan--price"><strong>${c.free}</strong></span>
    <span class="bc-compare-plan--text">${c.freeText}</span>
    <div class="bc-compare-plan--action">${storeBadges(lang)}</div>
  </div>
  <div class="bc-compare-plan bc-compare-plan--featured">
    <span class="bc-compare-plan--mark">${c.mostComplete}</span>
    <span class="bc-compare-plan--name">${MARK_ICON(true)}Benthic+</span>
    <span class="bc-compare-plan--price"><strong>${l.price.plus}</strong> <span>${l.price.plusPer}</span></span>
    <span class="bc-compare-plan--life">${l.price.plusLife}</span>
    <span class="bc-compare-plan--text">${c.plusText}</span>
    <div class="bc-compare-plan--action">${storeBadges(lang)}<span class="bc-compare-plan--note">${c.plusNote}</span></div>
  </div>
  <div class="bc-compare-plan bc-compare-plan--bureau">
    <span class="bc-compare-plan--name">${MARK_ICON()}Benthic Desktop</span>
    <span class="bc-compare-plan--price"><strong>${l.price.bureau}</strong> <span>${l.price.once}</span></span>
    <span class="bc-compare-plan--text">${c.bureauText}</span>
    <div class="bc-compare-plan--action bc-compare-plan--buy">
      <a class="bc-compare-plan--button" ${buyLink(lang)}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.5" cy="19.5" r="1.4" fill="currentColor"/><circle cx="17" cy="19.5" r="1.4" fill="currentColor"/></svg>${c.buy}</a>
      <span class="bc-compare-plan--note">${c.buyNote}</span>
    </div>
  </div>
</section>
${features(lang, 'compare')}
<section class="bc-compare-all">
  <h2>${c.all}</h2>
  <div class="bc-compare-all--sheet">
    <table class="bc-compare-table">
      <thead><tr><td></td>${columns.map((n) => `<th scope="col">${n}</th>`).join('')}<th scope="col" class="bc-compare-table--plus-head"><span><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" fill="currentColor"/></svg>Benthic+</span></th></tr></thead>
      <tbody>
${groups}
      </tbody>
    </table>
  </div>
</section>
<section class="bc-compare-try">
  <div class="bc-compare-try--text">
    <h2>${c.tryTitle}</h2>
    <p>${c.tryText}</p>
  </div>
  ${storeBadges(lang)}
</section>`;
}

/** The systems of the download page, in its order (docs/mockups/site-m-telecharger.dc.html). */
const DOWNLOAD_SYSTEMS = /** @type {const} */ (['windows', 'mac', 'linux']);

/**
 * The download page (task 2026-12-14-600, docs/mockups/site-telecharger.dc.html and site-m-telecharger.dc.html): the blue
 * hero of Benthic Desktop's page, then the three steps after the installation. The hero has one text for each system and
 * one for any; the inline script finds the visitor's computer and shows its text, with one button. A phone, a tablet, an
 * unknown system or a browser without JavaScript keeps the text for any system and the list of the three installers.
 * @param {string} lang
 */
function downloadBody(lang) {
  const l = languages[lang];
  const d = l.download;
  const v = shortVersion(DESKTOP_RELEASE.version);
  const badge = `<span class="bc-bureau-hero--badge">${COMPUTER_ICON}${d.version(v)}</span>`;
  const news = `<a class="bc-bureau-hero--link bc-download--news" href="${href(lang, 'newsBureau')}">${d.news(v)}</a>`;
  const others = (/** @type {string} */ s) =>
    DOWNLOAD_SYSTEMS.filter((o) => o !== s)
      .map((o) => `<a href="${installerUrl(o)}">${SYSTEM_NAMES[o]}${o === 'linux' ? ' (AppImage)' : ''}</a>`)
      .join(' · ');
  const detected = DOWNLOAD_SYSTEMS.map(
    (s) => `<div class="bc-bureau-hero--text" data-system="${s}" hidden>
    ${badge}
    <h1>${d.for(SYSTEM_NAMES[s])}</h1>
    <p class="bc-bureau-hero--sub">${d.sub(s === 'linux' ? d.appImage : d.requirement[s])}</p>
    <div class="bc-bureau-hero--actions"><a class="bc-site-button" href="${installerUrl(s)}">${DOWNLOAD_ICON}${d.buttonFor(SYSTEM_NAMES[s])}</a></div>
    <p class="bc-download--others">${d.otherSystems(others(s))}</p>
    ${news}
  </div>`,
  ).join('\n  ');
  const cards = DOWNLOAD_SYSTEMS.map(
    (s) => `<a class="bc-download-card" href="${installerUrl(s)}" aria-label="${d.button} ${d.for(SYSTEM_NAMES[s])}">
    <span class="bc-download-card--text"><span class="bc-download-card--name">${SYSTEM_NAMES[s]}</span><span class="bc-download-card--line">${systemLine(s, lang)}</span></span>
    <span class="bc-download-card--icon">${DOWNLOAD_ICON}</span>
  </a>`,
  ).join('\n  ');
  const discover = `<a href="${href(lang, 'desktop')}">${d.discover}</a>`;
  const mail = `<a href="mailto:${SUPPORT}">${SUPPORT}</a>`;
  return `<section class="bc-site-section bc-bureau-hero">
  <div class="bc-bureau-hero--text" data-any-system>
    ${badge}
    <h1>${d.heading}</h1>
    <p class="bc-bureau-hero--sub">${d.anySystem} <span class="bc-download--on-computer">${d.onComputer}</span></p>
    ${news}
  </div>
  ${detected}
  ${desktopShot(lang)}
</section>
<section class="bc-site-section bc-download-systems" data-any-system>
  ${cards}
</section>
<section class="bc-site-section bc-download-after">
  <h2>${d.afterTitle}</h2>
  <ol class="bc-download-after--steps">
${d.steps.map((/** @type {[string, string]} */ [title, text], /** @type {number} */ i) => `    <li class="bc-download-step"><span class="bc-download-step--number" aria-hidden="true">${i + 1}</span><strong>${title}</strong><span>${text}</span></li>`).join('\n')}
  </ol>
  <p class="bc-site-small">${d.noPlan(discover, mail)}</p>
</section>
<script>
(function () {
  var s = ${DETECT_SYSTEM};
  if (!s) return;
  document.querySelectorAll('[data-any-system]').forEach(function (el) { el.hidden = true; });
  document.querySelector('.bc-bureau-hero--text[data-system="' + s + '"]').hidden = false;
})();
</script>`;
}

// --- « Quoi de neuf ? » (task 2026-12-14-600) ---------------------------------------------
/** The release-notes pages, in the order of the cards: the offer's name, the lines it shows, where its button leads. */
const NEWS_PAGES = /** @type {const} */ ({
  newsBenthic: { name: 'Benthic', audience: 'mobile', button: 'home' },
  newsPlus: { name: 'Benthic+', audience: 'plus', button: 'compare' },
  newsBureau: { name: 'Benthic Desktop', audience: 'desktop', button: 'download' },
});
/** The notes of the published version on a release-notes page, escaped. @param {string} lang @param {keyof typeof NEWS_PAGES} key */
const notesOf = (lang, key) => {
  const groups = releaseNotes(appVersion, NEWS_PAGES[key].audience, lang);
  if (!groups.length) throw new Error(`app/src/release-notes.js has no line for ${appVersion} on ${key}`);
  return groups.map((g) => ({ title: esc(g.title), lines: g.lines.map((l) => ({ ...l, text: esc(l.text) })) }));
};

/** « Quoi de neuf ? »: a card for each offer, its three highlights (docs/mockups/site-quoi-de-neuf.dc.html). @param {string} lang */
function newsBody(lang) {
  const l = languages[lang];
  const n = l.news;
  const card = (/** @type {keyof typeof NEWS_PAGES} */ key) => `<a class="bc-news-card" href="${href(lang, key)}">
      <span class="bc-news-card--version${key === 'newsPlus' ? ' bc-news-card--version-plus' : ''}">${n.version(shortVersion(appVersion))}</span>
      <h2>${NEWS_PAGES[key].name}</h2>
      <p>${n.offers[key]}</p>
      <ul>
${highlights(notesOf(lang, key)).map((text) => `        <li>${text}</li>`).join('\n')}
      </ul>
      <span class="bc-news-card--all">${n.all} ›</span>
    </a>`;
  return `<section class="bc-site-section bc-news">
  <h1>${l.nav.news}</h1>
  <p class="bc-news--sub">${n.sub}</p>
  <div class="bc-news--cards">
    ${Object.keys(NEWS_PAGES).map((k) => card(/** @type {any} */ (k))).join('\n    ')}
  </div>
  <p class="bc-site-small">${n.older(`<a href="${CHANGELOG}">${n.olderLink}</a>`)}</p>
</section>`;
}

/**
 * The release notes of an offer (docs/mockups/site-nouveautes*.dc.html): the same groups, labels and words as the app's
 * « Nouveautés » on that platform, from the same source.
 * @param {string} lang @param {keyof typeof NEWS_PAGES} key
 */
function notesBody(lang, key) {
  const l = languages[lang];
  const n = l.news;
  const labels = APP_TEXTS[/** @type {keyof typeof APP_TEXTS} */ (lang)].about.releaseLabels;
  const { name, button } = NEWS_PAGES[key];
  return `<section class="bc-site-section bc-news bc-news--notes">
  <a class="bc-news--back" href="${href(lang, 'news')}">‹ ${l.nav.news}</a>
  <h1>${n.heading(name)}</h1>
  <p class="bc-news--sub">${n.subs[key](shortVersion(appVersion))}</p>
  <div class="bc-notes">
${notesOf(lang, key)
  .map(
    (g) => `    <section class="bc-notes--group">
      <h2>${g.title}</h2>
      <ul>
${g.lines.map((line) => `        <li><span class="bc-notes--label" data-label="${line.label}">${labels[line.label]}</span> ${line.text}</li>`).join('\n')}
      </ul>
    </section>`,
  )
  .join('\n')}
  </div>
  <div class="bc-news--actions">
    <a class="bc-site-button" href="${href(lang, button)}">${n.buttons[key]}</a>
    <a class="bc-news--previous" href="${CHANGELOG}">${n.previous}</a>
  </div>
</section>`;
}

/** The page not found: every language. */
const chooser = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Benthic</title>
<meta name="robots" content="noindex">
<link rel="icon" href="/assets/logo-light.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
<header class="bc-site-section bc-site-plain-header"><img src="/assets/logo-light.svg" alt="" width="56" height="56"><p class="name">Benthic</p></header>
<main class="bc-site-section bc-site-simple"><p>${codes.map((c) => `<a href="${langRoot(c)}" lang="${langTag(c)}">${languages[c].name}</a>`).join(' · ')}</p></main>
FOOTER
</body>
</html>
`;

/** @param {string} path relative to the output @param {string} text */
async function write(path, text) {
  const file = join(out, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
}

// Empty the folder, not remove it: a local server may be serving it.
await mkdir(out, { recursive: true });
for (const entry of await readdir(out)) await rm(join(out, entry), { recursive: true, force: true });
await mkdir(join(out, 'assets', 'badges'), { recursive: true });

let pages = 0;
/** @param {string} lang @param {keyof typeof PATHS} key @param {string} html */
async function writePage(lang, key, html) {
  await write(`${lang === 'en' ? '' : `${lang}/`}${PATHS[key][lang] || 'index'}.html`, html);
  pages++;
}
for (const lang of codes) {
  const l = languages[lang];
  // German and Spanish have no policy of their own yet (it is being rewritten): their links lead to the English one.
  if (PRIVACY_LANGS.has(lang)) {
    const policy = await readFile(join(root, 'app', 'public', 'privacy', `${lang}.html`), 'utf8');
    await writePage(lang, 'privacy', page(lang, 'privacy', { title: l.privacy.title, description: l.privacy.description }, legalBody(lang, 'privacy', content(policy))));
  }
  const terms = await readFile(join(root, 'app', 'public', 'terms', `${lang}.html`), 'utf8');
  await writePage(lang, 'terms', page(lang, 'terms', { title: l.terms.title, description: l.terms.description }, legalBody(lang, 'terms', content(terms))));
  // The terms of the free version (task 2026-12-09-565): app/public/terms/free/<language>.html.
  const freeTerms = await readFile(join(root, 'app', 'public', 'terms', 'free', `${lang}.html`), 'utf8');
  await writePage(lang, 'freeTerms', page(lang, 'freeTerms', { title: l.freeTerms.title, description: l.freeTerms.description }, legalBody(lang, 'freeTerms', content(freeTerms))));
  const saleTerms = await readFile(join(root, 'site', 'sale-terms', `${lang}.html`), 'utf8');
  await writePage(lang, 'saleTerms', page(lang, 'saleTerms', { title: l.saleTerms.title, description: l.saleTerms.description }, legalBody(lang, 'saleTerms', content(saleTerms))));
  await writePage(lang, 'home', page(lang, 'home', { title: l.home.title, description: l.home.description }, homeBody(lang), { head: heroPreload('tablet', lang) }));
  await writePage(lang, 'desktop', page(lang, 'desktop', { title: l.desktop.title, description: l.desktop.description }, desktopBody(lang), { current: 'desktop', head: heroPreload('desktop', lang) }));
  await writePage(lang, 'buy', page(lang, 'buy', { title: l.buy.title, description: l.buy.description }, buyBody(lang), { current: 'desktop', simple: true, noindex: true }));
  await writePage(lang, 'thanks', page(lang, 'thanks', { title: l.thanks.title, description: l.thanks.description }, thanksBody(lang), { current: 'desktop', simple: true, noindex: true }));
  await writePage(lang, 'compare', page(lang, 'compare', { title: l.compare.title, description: l.compare.description }, compareBody(lang), { current: 'compare' }));
  await writePage(lang, 'download', page(lang, 'download', { title: l.download.title, description: l.download.description }, downloadBody(lang), { current: 'desktop', head: heroPreload('desktop', lang) }));
  await writePage(lang, 'news', page(lang, 'news', { title: l.news.title, description: l.news.description }, newsBody(lang), { current: 'news' }));
  for (const key of /** @type {(keyof typeof NEWS_PAGES)[]} */ (Object.keys(NEWS_PAGES)))
    await writePage(lang, key, page(lang, key, { title: l.news.heading(NEWS_PAGES[key].name), description: l.news.description }, notesBody(lang, key), { current: 'news' }));
  await writePage(lang, 'compatible', page(lang, 'compatible', { title: l.compatible.title, description: l.compatible.description }, compatibleBody(lang)));
  await writePage(lang, 'help', page(lang, 'help', { title: l.help.title, description: l.help.description }, helpBody(lang), { current: 'help' }));
}

// An app link opened in a browser (the app is not installed, or does not handle it): one page,
// every language (the visitor's is first), and a button that tries the benthic:// form.
const openSection = (/** @type {string} */ lang) => {
  const o = languages[lang].open;
  return `<section lang="${langTag(lang)}" class="open-${lang}">
<h1>${o.heading}</h1>
<p>${o.text}</p>
<p><a class="button" id="open-app-${lang}" href="benthic://">${o.button}</a></p>
<p>${o.install}</p>
<p><a href="${SOURCE}">${languages[lang].sourceLink}</a> · <a href="${langRoot(lang)}">Benthic</a></p>
</section>`;
};
await write(
  'open.html',
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${codes.map((c) => languages[c].open.title).join(' / ')}</title>
<meta name="robots" content="noindex">
<link rel="icon" href="/assets/logo-light.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
<header class="bc-site-section bc-site-plain-header"><img src="/assets/logo-light.svg" alt="" width="56" height="56"><p class="name">Benthic</p></header>
<main class="bc-site-section bc-site-simple">
${codes.map(openSection).join('\n')}
</main>
${siteFooter('en')}
<script>
  // The address stays the one the visitor followed: the button gives it to the custom scheme.
  var path = location.pathname.replace(/^\\//, '') + location.search;
  document.querySelectorAll('a.button').forEach(function (a) { a.href = 'benthic://' + path; });
  // The visitor's language first, the others below.
  var mine = document.querySelector('.open-' + (navigator.language || 'en').slice(0, 2).toLowerCase());
  if (mine) document.querySelector('main').prepend(mine);
</script>
</body>
</html>
`,
);
// To /open, not /open.html: Cloudflare Pages redirects an address in .html, and the link would lose its path.
// The addresses of the policy before the language folders, and the app's links: a 200 rewrite
// serves the page without changing the address, so the browser keeps the link as it was.
await write(
  '_redirects',
  '/privacy/ /privacy 301\n/privacy/fr /fr/privacy 301\n/privacy/fr/ /fr/privacy 301\n' +
    APP_PATHS.map((p) => `${p} /open 200`).join('\n') +
    '\n',
);
// Search engines stay out until the launch (decided on 4 December 2026): the site is published to be
// tried, not found. SITE_INDEX=1 at build time lets them in.
const siteIndexed = process.env.SITE_INDEX === '1';
await write('robots.txt', (siteIndexed ? 'User-agent: *\nAllow: /\n' : 'User-agent: *\nDisallow: /\n') + `\nSitemap: ${SITE}/sitemap.xml\n`);
// The sitemap: every indexed page (SEO) in every language it exists in, with its hreflang alternates (x-default on
// English). The purchase and thank-you pages, open.html and 404.html are not in it.
await write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.keys(PATHS)
  .flatMap((key) => codes.filter((lang) => indexed(lang, key)).map((lang) => `<url>
  <loc>${absolute(lang, /** @type {any} */ (key))}</loc>
${alternates(/** @type {any} */ (key), (l, u) => `  <xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>`)}
</url>`))
  .join('\n')}
</urlset>
`,
);
if (!siteIndexed) console.warn('Warning: robots.txt forbids indexing (set SITE_INDEX=1 for the launch).');
// The files that prove the app belongs to the site must be served as JSON, with no redirect.
// The testers' sample logbook (9 December 2026): site/private/carnet-exemple.benthic, git-ignored (made from a real
// logbook, people renamed), served at /carnet-exemple.benthic as a download, never indexed and linked from no page.
const testerSample = join(root, 'site', 'private', 'carnet-exemple.benthic');
const hasTesterSample = existsSync(testerSample);
if (hasTesterSample) await copyFile(testerSample, join(out, 'carnet-exemple.benthic'));
else console.warn('Warning: no site/private/carnet-exemple.benthic: the testers\' sample logbook is not in this build.');
// The sample UDDF logbook (10 December 2026): site/carnet-exemple.uddf, in git (people renamed, pictures and device ids
// removed), served at /carnet-exemple.uddf as a download, never indexed and linked from no page.
await copyFile(join(root, 'site', 'carnet-exemple.uddf'), join(out, 'carnet-exemple.uddf'));
await write(
  '_headers',
  // Every address of an asset carries a fingerprint of its content (?v=, below), so a browser keeps it a year; the
  // pages keep Cloudflare's default (revalidated on each visit): a Cache-Control here would be joined to that rule's.
  '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n\n' +
    '/.well-known/assetlinks.json\n  Content-Type: application/json\n\n/.well-known/apple-app-site-association\n  Content-Type: application/json\n' +
    '\n/.well-known/apple-developer-merchantid-domain-association\n  Content-Type: text/plain\n' +
    (hasTesterSample
      ? '\n/carnet-exemple.benthic\n  Content-Type: application/vnd.benthic+zip\n  Content-Disposition: attachment; filename="carnet-exemple.benthic"\n  X-Robots-Tag: noindex\n'
      : '') +
    '\n/carnet-exemple.uddf\n  Content-Type: application/octet-stream\n  Content-Disposition: attachment; filename="carnet-exemple.uddf"\n  X-Robots-Tag: noindex\n',
);
await write(
  '.well-known/assetlinks.json',
  JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: [DEBUG_FINGERPRINT, ...RELEASE_FINGERPRINTS] },
      },
    ],
    null,
    2,
  ) + '\n',
);
await write(
  '.well-known/apple-app-site-association',
  JSON.stringify({ applinks: { details: [{ appIDs: [`${APPLE_TEAM_ID}.${IOS_BUNDLE_ID}`], components: APP_PATHS.map((p) => ({ '/': p })) }] } }, null, 2) + '\n',
);
// Apple Pay on the purchase page: Paddle's domain association file, as downloaded from developer.paddle.com (14 December 2026).
await copyFile(join(root, 'site', 'apple-developer-merchantid-domain-association'), join(out, '.well-known', 'apple-developer-merchantid-domain-association'));
// Without a 404 page, Cloudflare Pages answers any unknown address with the home page.
await write('404.html', chooser.replace('FOOTER', siteFooter('en')).replace('<title>Benthic</title>', '<title>Benthic: page not found / page introuvable</title>').replace('bc-site-simple"><p>', 'bc-site-simple"><p>Page not found. Page introuvable.</p><p>'));

await copyFile(join(root, 'app', 'src', 'fonts', 'SourceSans3VF-Upright.ttf.woff2'), join(out, 'assets', 'SourceSans3VF-Upright.ttf.woff2'));
await copyFile(join(root, 'app', 'src', 'fonts', 'OFL.txt'), join(out, 'assets', 'OFL.txt'));
await copyFile(join(root, 'app', 'public', 'logo-light.svg'), join(out, 'assets', 'logo-light.svg'));
await copyFile(join(root, 'tools', 'dc-images', 'silhouette.svg'), join(out, 'assets', 'dc-silhouette.svg'));
await copyFile(join(root, 'site', 'site.css'), join(out, 'assets', 'site.css'));
await mkdir(join(out, 'assets', 'images'), { recursive: true });
for (const lang of codes) for (const w of [700, 1400]) await copyFile(join(root, 'site', 'images', `tablet-${lang}-${w}.webp`), join(out, 'assets', 'images', `tablet-${lang}-${w}.webp`));
for (const lang of codes) for (const w of [600, 1200]) await copyFile(join(root, 'site', 'images', `desktop-${lang}-${w}.webp`), join(out, 'assets', 'images', `desktop-${lang}-${w}.webp`));
// The carousels' pictures (task 2026-12-28-688, site/features.mjs): per language, then shared.
for (const file of [...codes.flatMap(carouselImages), ...SHARED_IMAGES]) await copyFile(join(root, 'site', 'images', file), join(out, 'assets', 'images', file));
// The pictures of a shared page (og:image), made by site/screenshots/og-images.mjs.
for (const lang of codes) await copyFile(join(root, 'site', 'images', `og-${lang}.png`), join(out, 'assets', 'images', `og-${lang}.png`));
for (const lang of codes) for (const store of ['app-store', 'google-play']) await copyFile(join(root, 'site', 'badges', `${store}-${badgeLang(lang)}.svg`), join(out, 'assets', 'badges', `${store}-${lang}.svg`));
// Every address of an asset carries a fingerprint of the file's content (?v=<10 hex>), in the pages and in the style
// sheet: a browser that kept an older copy (assets are cached for hours) fetches the new one with the new pages
// (5 December 2026). An address whose file is not in build/site is left as it is.
const fingerprints = new Map();
/** @param {string} path a path under assets/ @returns {Promise<string|null>} */
async function fingerprint(path) {
  if (!fingerprints.has(path)) {
    const bytes = await readFile(join(out, 'assets', path)).catch(() => null);
    fingerprints.set(path, bytes && createHash('sha256').update(bytes).digest('hex').slice(0, 10));
  }
  return fingerprints.get(path);
}
/** @param {string} text @param {RegExp} re @param {(m: RegExpMatchArray) => Promise<string>} fn */
async function replaceAsync(text, re, fn) {
  const parts = await Promise.all([...text.matchAll(re)].map(fn));
  let i = 0;
  return text.replace(re, () => parts[i++]);
}
/** @param {string} dir @returns {Promise<string[]>} */
async function htmlFiles(dir) {
  const found = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) found.push(...(await htmlFiles(p)));
    else if (e.name.endsWith('.html')) found.push(p);
  }
  return found;
}
for (const file of await htmlFiles(out)) {
  const text = await readFile(file, 'utf8');
  const next = await replaceAsync(text, /\/assets\/([A-Za-z0-9._\/-]+)/g, async (m) => {
    const v = await fingerprint(m[1]);
    return v ? `/assets/${m[1]}?v=${v}` : m[0];
  });
  if (next !== text) await writeFile(file, next);
}
{
  const css = join(out, 'assets', 'site.css');
  const text = await readFile(css, 'utf8');
  await writeFile(css, await replaceAsync(text, /url\('([A-Za-z0-9._\/-]+)'\)/g, async (m) => {
    const v = await fingerprint(m[1]);
    return v ? `url('${m[1]}?v=${v}')` : m[0];
  }));
}
console.log(`Built ${pages + 2} pages in ${out}`);
if (DESKTOP_RELEASE.placeholder) console.log('Warning: DESKTOP_RELEASE holds placeholders: the download page shows the version of app/package.json, without sizes (the links themselves are the fixed addresses).');
if (STORES.placeholder) console.log('Warning: STORES holds placeholders: the store badges do not lead to the published apps yet.');
if (!paddleReady) console.log('Warning: PADDLE_CLIENT_TOKEN or PADDLE_PRICE_ID is not set: « Acheter Benthic Desktop » leads to the download page (the purchase page shows its error card).');
else console.log(`Paddle: ${PADDLE.environment}.`);
if (APPLE_TEAM_ID === 'TEAMID') console.log('Warning: APPLE_TEAM_ID is still the placeholder TEAMID: iOS Universal Links will not work.');
if (!RELEASE_FINGERPRINTS.length) console.log('Warning: no release fingerprint in RELEASE_FINGERPRINTS: only debug builds verify the Android App Links.');
