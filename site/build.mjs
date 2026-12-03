// Builds the public web pages of Benthic from the app's own files, into
// build/site/ (not in git), ready to be published on Cloudflare Pages. One
// folder per language, the same pages in each:
//   build/site/index.html          /           sends the visitor to their language
//   build/site/en/index.html       /en/        home page
//   build/site/en/privacy.html     /en/privacy privacy policy
//   build/site/en/terms.html       /en/terms   Benthic+ terms of use
//   build/site/en/download.html    /en/download  the installers of Benthic Bureau (fr: /fr/telecharger)
//   build/site/fr/...              /fr/, /fr/privacy, /fr/terms, /fr/telecharger
//   build/site/_redirects          the former addresses of the policy; the app's links to open.html
//   build/site/_headers            application/json for the two .well-known files
//   build/site/open.html           the page of an app link opened without the app (fr and en)
//   build/site/.well-known/        assetlinks.json (Android App Links), apple-app-site-association (iOS)
//   build/site/assets/             the app's body font and logo
// Cloudflare Pages serves page.html at /page and folder/index.html at
// /folder/: a page (a resource) has no trailing slash, a collection has one.
// The policy is app/public/privacy/<language>.html, the terms app/public/terms/<language>.html, and the tagline comes from
// the app's translations: one source for the app and the site.
// Run from anywhere: node site/build.mjs
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'build', 'site');
const SOURCE = 'https://github.com/remillc/benthic';
/** The address of « Nous écrire » / « Write to us » in the footer of every page (task 489). */
const SUPPORT = 'support@benthicdivelog.app';
const appVersion = JSON.parse(await readFile(join(root, 'app', 'package.json'), 'utf8')).version;

// --- The installers of Benthic Bureau (task 489): the one place for them ---------------
/**
 * The desktop installers offered by the download page. Where they are hosted is not decided
 * yet, and no release carries them so far (v0.4.0 has only the APK): until then each URL is
 * the PLACEHOLDER of the releases page and each size is null (not shown). When the installers
 * are published, put here the version of the release (« x.y » is shown), the three URLs and
 * the three sizes in megabytes as the release gives them.
 * @type {{ version: string, placeholder: boolean, systems: Record<'mac'|'windows'|'linux', { url: string, sizeMB: number|null }> }}
 */
const DESKTOP_RELEASE = {
  version: appVersion, // PLACEHOLDER: the app's version (app/package.json) until a desktop release exists
  placeholder: true,
  systems: {
    mac: { url: `${SOURCE}/releases/latest`, sizeMB: null }, // PLACEHOLDER: the .dmg
    windows: { url: `${SOURCE}/releases/latest`, sizeMB: null }, // PLACEHOLDER: the .exe installer
    linux: { url: `${SOURCE}/releases/latest`, sizeMB: null }, // PLACEHOLDER: the .AppImage
  },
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
const RELEASE_FINGERPRINTS = [];
/**
 * The Apple Team ID, ten characters (developer.apple.com > Membership). TEAMID is a
 * placeholder: iOS Universal Links do not work until it is replaced.
 */
const APPLE_TEAM_ID = 'TEAMID';
/** The paths of the app's https links: the app's intent filters and Associated Domains cover them. */
const APP_PATHS = ['/dives/at/*', '/sites/*', '/plan/*', '/plans/*', '/tools/*', '/statistics/*'];

/** The languages of the site. To add one: its texts here, and its files in the app. */
const languages = {
  en: {
    other: 'Version française',
    otherShort: 'Français',
    nav: { desktop: 'Benthic Bureau', plus: 'Benthic+', help: 'Help' },
    footer: { privacy: 'Privacy policy', terms: 'Benthic+ terms of use', source: 'Source code', write: 'Write to us' },
    download: {
      title: 'Download Benthic Bureau',
      description: 'The installers of Benthic Bureau for macOS, Windows and Linux.',
      heading: 'Download Benthic Bureau',
      sub: (v) => `Version ${v} · The app is the same for Benthic Bureau and for Benthic+.`,
      forYou: 'For your computer',
      for: (s) => `Benthic Bureau for ${s}`,
      button: 'Download',
      others: 'Other systems',
      mb: 'MB',
      requirement: { mac: 'macOS 12 or later', windows: 'Windows 10 or later', linux: 'AppImage' },
      afterTitle: 'After installing',
      after: 'Open Benthic and tap « Sign in » with the address of your purchase or of your Benthic+ subscription. You will get a code by e-mail.',
      noPlan: (desktop, mail) => `No plan yet? ${desktop}, or open the app and try it with a sample logbook. A question? ${mail}`,
      discover: 'Discover Benthic Bureau',
    },
    privacy: {
      title: 'Benthic privacy policy',
      heading: 'Privacy policy',
      description: 'Which data the Benthic dive log uses, where it goes and how to erase it.',
    },
    terms: {
      title: 'Benthic+ terms of use',
      heading: 'Benthic+ terms of use',
      description: 'The terms of the Benthic+ subscription: your logbook, your encrypted data and the world map of dive sites.',
    },
    home: { title: 'Benthic, a free dive log', privacyLink: 'Privacy policy', termsLink: 'Benthic+ terms of use', sourceLink: 'Source code' },
    open: {
      title: 'Open in Benthic',
      heading: 'This link opens in the Benthic app',
      text: 'It leads to a dive, a site or a tool of a Benthic dive log. If Benthic is installed on this phone or tablet, open the link from there.',
      button: 'Open in the app',
      install: 'Benthic is not installed yet? It is a free dive log for phones and tablets; the source code is open.',
    },
  },
  fr: {
    other: 'English version',
    otherShort: 'English',
    nav: { desktop: 'Benthic Bureau', plus: 'Benthic+', help: 'Aide' },
    footer: { privacy: 'Politique de confidentialité', terms: 'Conditions d’utilisation de Benthic+', source: 'Code source', write: 'Nous écrire' },
    download: {
      title: 'Télécharger Benthic Bureau',
      description: 'Les installateurs de Benthic Bureau pour macOS, Windows et Linux.',
      heading: 'Télécharger Benthic Bureau',
      sub: (v) => `Version ${v} · L’app est la même pour Benthic Bureau et pour Benthic+.`,
      forYou: 'Pour votre ordinateur',
      for: (s) => `Benthic Bureau pour ${s}`,
      button: 'Télécharger',
      others: 'Autres systèmes',
      mb: 'Mo',
      requirement: { mac: 'macOS 12 ou plus récent', windows: 'Windows 10 ou plus récent', linux: 'AppImage' },
      afterTitle: 'Après l’installation',
      after: 'Ouvrez Benthic et touchez « Se connecter » avec l’adresse de votre achat ou de votre abonnement Benthic+. Vous recevrez un code par courriel.',
      noPlan: (desktop, mail) => `Pas encore de forfait ? ${desktop}, ou ouvrez l’app et essayez-la avec un carnet d’exemple. Une question ? ${mail}`,
      discover: 'Découvrez Benthic Bureau',
    },
    privacy: {
      title: 'Politique de confidentialité de Benthic',
      heading: 'Politique de confidentialité',
      description: 'Les données qu’utilise le carnet de plongée Benthic, où elles vont et comment les effacer.',
    },
    terms: {
      title: 'Conditions d’utilisation de Benthic+',
      heading: 'Conditions d’utilisation de Benthic+',
      description: 'Les conditions de l’abonnement Benthic+ : votre carnet, vos données chiffrées et la carte mondiale des sites de plongée.',
    },
    home: { title: 'Benthic, un carnet de plongée libre', privacyLink: 'Politique de confidentialité', termsLink: 'Conditions d’utilisation de Benthic+', sourceLink: 'Code source' },
    open: {
      title: 'Ouvrir dans Benthic',
      heading: 'Ce lien s’ouvre dans l’application Benthic',
      text: 'Il mène à une plongée, à un site ou à un outil d’un carnet Benthic. Si Benthic est installé sur ce téléphone ou cette tablette, ouvrez le lien depuis l’appareil.',
      button: 'Ouvrir dans l’application',
      install: 'Benthic n’est pas encore installé ? C’est un carnet de plongée libre pour téléphones et tablettes ; le code source est ouvert.',
    },
  },
};
const codes = Object.keys(languages);

/** Removes the source's leading comment: it is for the people who edit the file. */
const content = (html) => html.replace(/^\s*<!--[\s\S]*?-->\s*/, '').trim();

/**
 * The pages of the site, by language: the address after /<language>/. The home page, the
 * comparison and Benthic Bureau's page are task 486's (not built yet); the header already
 * points to their addresses.
 * @type {Record<string, Record<string, string>>}
 */
const PATHS = {
  home: { en: '', fr: '' },
  desktop: { en: 'desktop', fr: 'bureau' },
  compare: { en: 'compare', fr: 'comparer' },
  help: { en: 'help', fr: 'aide' },
  download: { en: 'download', fr: 'telecharger' },
  privacy: { en: 'privacy', fr: 'privacy' },
  terms: { en: 'terms', fr: 'terms' },
};
/** @param {string} lang @param {keyof typeof PATHS} key */
const href = (lang, key) => `/${lang}/${PATHS[key][lang]}`;

/**
 * The header of every page: the logo and « Benthic » (home), Benthic Bureau, Benthic+ (the
 * comparison), Help, and the other language. The current section is underlined.
 * @param {string} lang @param {keyof typeof PATHS} key the page @param {string} [current] the nav entry to mark
 */
function siteHeader(lang, key, current) {
  const l = languages[lang];
  const other = codes.find((c) => c !== lang);
  const nav = (/** @type {string} */ k, /** @type {string} */ text) =>
    `<a class="bc-site-header--link"${current === k ? ' aria-current="page"' : ''} href="${href(lang, /** @type {any} */ (k))}">${text}</a>`;
  return `<header class="bc-site-header">
  <a class="bc-site-header--home" href="${href(lang, 'home')}"><img src="/assets/logo-light.svg" alt="" width="32" height="32"><span>Benthic</span></a>
  <nav class="bc-site-header--nav">
    ${nav('desktop', l.nav.desktop)}
    ${nav('compare', l.nav.plus)}
    ${nav('help', l.nav.help)}
    <a class="bc-site-header--language" href="/${other}/${PATHS[key][other]}" hreflang="${other}" lang="${other}">${languages[other].otherShort}</a>
  </nav>
</header>`;
}

/** The footer of every page; « Write to us » opens a message to the support address. @param {string} lang */
function siteFooter(lang) {
  const f = languages[lang].footer;
  return `<footer class="bc-site-footer">
  <span class="bc-site-footer--copyright">© ${new Date().getFullYear()} Benthic</span>
  <a href="${href(lang, 'privacy')}">${f.privacy}</a>
  <a href="${href(lang, 'terms')}">${f.terms}</a>
  <a href="${SOURCE}">${f.source}</a>
  <a href="mailto:${SUPPORT}">${f.write}</a>
</footer>`;
}

/**
 * @param {string} lang
 * @param {keyof typeof PATHS} key the page
 * @param {{ title: string, description: string, heading?: string }} p
 * @param {string} body
 * @param {{ current?: string, wide?: boolean }} [o] the nav entry to mark; wide: the body brings its own layout
 */
function page(lang, key, p, body, o = {}) {
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.title}</title>
<meta name="description" content="${p.description}">
${codes.map((c) => `<link rel="alternate" hreflang="${c}" href="/${c}/${PATHS[key][c]}">`).join('\n')}
<link rel="icon" href="/assets/logo-light.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
${siteHeader(lang, key, o.current)}
<main${o.wide ? ' class="bc-site-wide"' : ''}>
${p.heading ? `<h1>${p.heading}</h1>\n` : ''}${body}
</main>
${siteFooter(lang)}
</body>
</html>
`;
}

const DOWNLOAD_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11 M7 10l5 5 5-5 M5 20h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SYSTEM_NAMES = { mac: 'macOS', windows: 'Windows', linux: 'Linux' };

/**
 * The download page (task 489). Without JavaScript the three systems are equal cards; the
 * inline script finds the visitor's computer and shows its big card first, the two others
 * under « Other systems ». A phone, a tablet or an unknown system keeps the three equal cards.
 * @param {string} lang
 */
function downloadBody(lang) {
  const d = languages[lang].download;
  const v = DESKTOP_RELEASE.version.split('.').slice(0, 2).join('.');
  const line = (/** @type {'mac'|'windows'|'linux'} */ s) => {
    const size = DESKTOP_RELEASE.systems[s].sizeMB;
    return d.requirement[s] + (size ? ` · ${size} ${d.mb}` : '');
  };
  const systems = /** @type {('mac'|'windows'|'linux')[]} */ (['mac', 'windows', 'linux']);
  const featured = systems
    .map(
      (s) => `<div class="bc-download-featured" data-system="${s}" hidden>
  <div class="bc-download-featured--text">
    <span class="bc-download-featured--label">${d.forYou}</span>
    <span class="bc-download-featured--name">${d.for(SYSTEM_NAMES[s])}</span>
    <span class="bc-download-featured--line">${line(s)}</span>
  </div>
  <a class="bc-download-featured--button" href="${DESKTOP_RELEASE.systems[s].url}">${DOWNLOAD_ICON}${d.button}</a>
</div>`,
    )
    .join('\n');
  const cards = systems
    .map(
      (s) => `<a class="bc-download-card" data-system="${s}" href="${DESKTOP_RELEASE.systems[s].url}" aria-label="${d.button} ${d.for(SYSTEM_NAMES[s])}">
    <span class="bc-download-card--text"><span class="bc-download-card--name">${SYSTEM_NAMES[s]}</span><span class="bc-download-card--line">${line(s)}</span></span>
    <span class="bc-download-card--icon">${DOWNLOAD_ICON}</span>
  </a>`,
    )
    .join('\n  ');
  const discover = `<a href="${href(lang, 'desktop')}">${d.discover}</a>`;
  const mail = `<a href="mailto:${SUPPORT}">${SUPPORT}</a>`;
  return `<div class="bc-download">
<div class="bc-download--intro"><p class="bc-download--sub">${d.sub(v)}</p></div>
${featured}
<div class="bc-download--systems">
  <span class="bc-download--others" hidden>${d.others}</span>
  <div class="bc-download--cards">
  ${cards}
  </div>
</div>
<section class="bc-download--after">
  <h2>${d.afterTitle}</h2>
  <p>${d.after}</p>
</section>
<p class="bc-download--more">${d.noPlan(discover, mail)}</p>
</div>
<script>
(function () {
  // The visitor's computer: macOS, Windows or Linux; a phone or a tablet (iPadOS says Macintosh
  // but has touch points) keeps the three equal cards.
  var uad = navigator.userAgentData, ua = navigator.userAgent || '', p = uad && uad.platform ? uad.platform : (navigator.platform || '') + ' ' + ua;
  if ((uad && uad.mobile) || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Mac/i.test(p) && navigator.maxTouchPoints > 1)) return;
  var s = /Mac/i.test(p) ? 'mac' : /Win/i.test(p) ? 'windows' : /Linux|X11/i.test(p) && !/CrOS/i.test(p) ? 'linux' : '';
  if (!s) return;
  var root = document.querySelector('.bc-download');
  root.querySelector('.bc-download-featured[data-system="' + s + '"]').hidden = false;
  root.querySelector('.bc-download-card[data-system="' + s + '"]').hidden = true;
  root.querySelector('.bc-download--others').hidden = false;
  root.classList.add('bc-download--detected');
})();
</script>`;
}

/** The address /: the visitor's language, or the choice without JavaScript. */
const chooser = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Benthic</title>
${codes.map((c) => `<link rel="alternate" hreflang="${c}" href="/${c}/">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="/en/">
<link rel="icon" href="/assets/logo-light.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/site.css">
<script>location.replace(/^fr\\b/i.test(navigator.language) ? '/fr/' : '/en/');</script>
</head>
<body>
<header class="bc-site-plain-header"><img src="/assets/logo-light.svg" alt="" width="56" height="56"><p class="name">Benthic</p></header>
<main><p><a href="/en/" lang="en">English</a> · <a href="/fr/" lang="fr">Français</a></p></main>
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
await mkdir(join(out, 'assets'), { recursive: true });

for (const [lang, l] of Object.entries(languages)) {
  const policy = await readFile(join(root, 'app', 'public', 'privacy', `${lang}.html`), 'utf8');
  await write(`${lang}/privacy.html`, page(lang, 'privacy', l.privacy, content(policy)));
  const terms = await readFile(join(root, 'app', 'public', 'terms', `${lang}.html`), 'utf8');
  await write(`${lang}/terms.html`, page(lang, 'terms', l.terms, content(terms)));
  const app = JSON.parse(await readFile(join(root, 'app', 'src', 'i18n', `${lang}.json`), 'utf8'));
  const tagline = app.about.tagline;
  const home = `<h1>Benthic</h1>
<p>${tagline}</p>
<ul>
  <li><a href="/${lang}/privacy">${l.home.privacyLink}</a></li>
  <li><a href="/${lang}/terms">${l.home.termsLink}</a></li>
  <li><a href="${SOURCE}">${l.home.sourceLink}</a></li>
</ul>`;
  await write(`${lang}/index.html`, page(lang, 'home', { title: l.home.title, description: tagline }, home));
  await write(`${lang}/${PATHS.download[lang]}.html`, page(lang, 'download', l.download, downloadBody(lang), { current: 'desktop', wide: true }));
}
await write('index.html', chooser.replace('FOOTER', siteFooter('en')));

// An app link opened in a browser (the app is not installed, or does not handle it): one page,
// both languages (the visitor's is first), and a button that tries the benthic:// form.
const openSection = (/** @type {string} */ lang) => {
  const o = languages[lang].open;
  return `<section lang="${lang}" class="open-${lang}">
<h1>${o.heading}</h1>
<p>${o.text}</p>
<p><a class="button" id="open-app-${lang}" href="benthic://">${o.button}</a></p>
<p>${o.install}</p>
<p><a href="${SOURCE}">${languages[lang].home.sourceLink}</a> · <a href="/${lang}/">Benthic</a></p>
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
<header class="bc-site-plain-header"><img src="/assets/logo-light.svg" alt="" width="56" height="56"><p class="name">Benthic</p></header>
<main>
${codes.map(openSection).join('\n')}
</main>
${siteFooter('en')}
<script>
  // The address stays the one the visitor followed: the button gives it to the custom scheme.
  var path = location.pathname.replace(/^\\//, '') + location.search;
  document.querySelectorAll('a.button').forEach(function (a) { a.href = 'benthic://' + path; });
  // The visitor's language first, the other one below.
  if (!/^fr\\b/i.test(navigator.language)) document.querySelector('main').appendChild(document.querySelector('.open-fr'));
</script>
</body>
</html>
`,
);
// The addresses of the policy before the language folders, and the app's links: a 200 rewrite
// serves the page without changing the address, so the browser keeps the link as it was.
await write(
  '_redirects',
  '/privacy /en/privacy 301\n/privacy/ /en/privacy 301\n/privacy/fr /fr/privacy 301\n/privacy/fr/ /fr/privacy 301\n' +
    APP_PATHS.map((p) => `${p} /open.html 200`).join('\n') +
    '\n',
);
// The files that prove the app belongs to the site must be served as JSON, with no redirect.
await write('_headers', '/.well-known/assetlinks.json\n  Content-Type: application/json\n\n/.well-known/apple-app-site-association\n  Content-Type: application/json\n');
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
// Without a 404 page, Cloudflare Pages answers any unknown address with the home page.
await write('404.html', chooser.replace('FOOTER', siteFooter('en')).replace(/<script>.*<\/script>\n/, '').replace('<title>Benthic</title>', '<title>Benthic: page not found / page introuvable</title>').replace('<main><p>', '<main><p>Page not found. Page introuvable.</p><p>'));

await copyFile(join(root, 'app', 'src', 'fonts', 'SourceSans3VF-Upright.ttf.woff2'), join(out, 'assets', 'SourceSans3VF-Upright.ttf.woff2'));
await copyFile(join(root, 'app', 'src', 'fonts', 'OFL.txt'), join(out, 'assets', 'OFL.txt'));
await copyFile(join(root, 'app', 'public', 'logo-light.svg'), join(out, 'assets', 'logo-light.svg'));
await copyFile(join(root, 'site', 'site.css'), join(out, 'assets', 'site.css'));
console.log(`Built ${codes.length * 4 + 2} pages in ${out}`);
if (DESKTOP_RELEASE.placeholder) console.log('Warning: DESKTOP_RELEASE holds placeholders: the download page points to the releases page, without sizes.');
if (APPLE_TEAM_ID === 'TEAMID') console.log('Warning: APPLE_TEAM_ID is still the placeholder TEAMID: iOS Universal Links will not work.');
if (!RELEASE_FINGERPRINTS.length) console.log('Warning: no release fingerprint in RELEASE_FINGERPRINTS: only debug builds verify the Android App Links.');
