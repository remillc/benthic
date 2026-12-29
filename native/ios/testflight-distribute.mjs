// Gives a build just uploaded to App Store Connect to the external testers (run by testflight.sh on the CI's macOS runner).
// Christian, 11 December 2026: external testers received only the builds added to their group by hand, so they stayed on 0.4.0.
// Steps, through the App Store Connect API with the upload's own key:
//   1. wait until App Store Connect has processed the build (processingState VALID);
//   2. write « What to Test » in English and French from the app's release notes (app/src/release-notes.js, every line:
//      Christian, 25 December 2026, « le quoi de neuf devrait contenir tous les changements »);
//   3. add the build to every external beta group of the app;
//   (an older build still waiting for Beta App Review is expired first: only one may wait)
//   4. submit it to Beta App Review (Apple then releases it to those groups; a later build of an approved version usually passes
//      at once). A refusal of the submission (one already pending, for example) is printed and does not fail the job.
// Also run alone by .github/workflows/testflight-distribute.yml for a build already uploaded.
// Environment: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH (the .p8 file), BUILD_NUMBER, VERSION (CFBundleShortVersionString).
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { releaseNotes } from '../../app/src/lib/release-notes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUNDLE_ID = 'app.benthicdivelog';
const API = 'https://api.appstoreconnect.apple.com/v1';
const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, BUILD_NUMBER, VERSION } = process.env;
for (const [k, v] of Object.entries({ ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, BUILD_NUMBER, VERSION })) if (!v) throw new Error(`${k} is missing`);
const key = createPrivateKey(readFileSync(ASC_KEY_PATH));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A token for App Store Connect (ES256, at most 20 minutes): made again for each call, the processing wait is longer than that. */
function token() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${b64({ iss: ASC_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' })}`;
  return `${body}.${sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

async function call(method, url, body) {
  const r = await fetch(url.startsWith('http') ? url : API + url, {
    method, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  const json = text ? JSON.parse(text) : {};
  if (!r.ok) { const e = new Error(`${method} ${url}: ${r.status} ${json.errors?.map((x) => x.detail ?? x.title).join('; ') ?? text}`); e.status = r.status; throw e; }
  return json;
}

/**
 * « What to Test »: every release note of the version, by group, one line each, none filtered out (decided on 25 December 2026).
 * TestFlight allows 4000 characters: past that, the last whole lines that fit, then the link to the full notes on the site.
 */
/** A line that is not for everyone says for whom, first (Christian, 25 December 2026): « • [Benthic+] Nouveau : … ». */
const ONLY = { plus: '[Benthic+] ', desktop: '[Benthic Desktop] ', mobile: '' };
function whatsNew(lang) {
  const labels = JSON.parse(readFileSync(path.join(ROOT, `app/src/i18n/${lang}.json`), 'utf8')).about.releaseLabels;
  const groups = releaseNotes(VERSION, 'plus', lang);
  // Whom a line is for, from the editions that show it: in neither the phone's nor the desktop's notes, Benthic+ only.
  const texts = (/** @type {string} */ a) => new Set(releaseNotes(VERSION, a, lang).flatMap((g) => g.lines.map((l) => l.text)));
  const mobile = texts('mobile'), desktop = texts('desktop');
  const onlyOf = (/** @type {string} */ t) => (mobile.has(t) ? (desktop.has(t) ? '' : 'mobile') : desktop.has(t) ? 'desktop' : 'plus');
  if (!groups.length) console.warn(`app/src/release-notes.js has no entry for ${VERSION}: « What to Test » holds the version only`);
  const blocks = groups.map((g) => [g.title, ...g.lines.map((l) => `• ${ONLY[onlyOf(l.text)] ?? ''}${labels[l.label]}${lang === 'fr' ? '\u00a0' : ''}: ${l.text}`)]);
  const full = testFlightSafe(`${VERSION}\n\n${blocks.map((b) => b.join('\n')).join('\n\n')}`);
  if (full.length <= 4000) return full;
  const more = lang === 'fr' ? '\n\nToutes les nouveautés : https://benthicdivelog.app/fr/quoi-de-neuf' : '\n\nAll the changes: https://benthicdivelog.app/en/whats-new';
  let out = '';
  for (const line of full.split('\n')) {
    if ((out + line + '\n' + more).length > 4000) break;
    out += line + '\n';
  }
  return out.trimEnd() + '\n…' + more;
}

/**
 * App Store Connect refuses some symbols in « What to Test » (409 « contains invalid characters », '✕' for 0.15.0 on
 * 19 December 2026). The arrows, mathematical operators, technical symbols and dingbats of the notes (✕, ⤢, ⋮…) are
 * dropped, with the space they leave; the ✕ of a close button becomes an X.
 * @param {string} text
 */
function testFlightSafe(text) {
  return text.replace(/✕/g, 'X').replace(/[\u2190-\u2BFF]/g, '').replace(/ {2,}/g, ' ').replace(/ ([,.:;)])/g, '$1');
}

const app = (await call('GET', `/apps?filter[bundleId]=${BUNDLE_ID}`)).data[0];
if (!app) throw new Error(`no app ${BUNDLE_ID} in App Store Connect`);

// 1. The build, once processed (usually 5 to 20 minutes after the upload).
let build;
for (let i = 0; ; i++) {
  build = (await call('GET', `/builds?filter[app]=${app.id}&filter[version]=${BUILD_NUMBER}&filter[preReleaseVersion.version]=${VERSION.replace(/-.*/, '')}&limit=1`)).data[0];
  const state = build?.attributes.processingState;
  if (state === 'VALID') break;
  if (state === 'FAILED' || state === 'INVALID') throw new Error(`build ${BUILD_NUMBER}: processing ${state}`);
  if (i >= 75) throw new Error(`build ${BUILD_NUMBER} still not processed after 50 minutes (${state ?? 'not listed yet'})`);
  if (i % 5 === 0) console.log(`waiting for App Store Connect to process build ${BUILD_NUMBER} (${state ?? 'not listed yet'})`);
  await sleep(40_000);
}
console.log(`build ${VERSION} (${BUILD_NUMBER}) processed: ${build.id}`);

// 2. « What to Test ».
const existing = (await call('GET', `/builds/${build.id}/betaBuildLocalizations`)).data;
for (const [locale, lang] of [['en-US', 'en'], ['fr-FR', 'fr']]) {
  const text = whatsNew(lang);
  const found = existing.find((l) => l.attributes.locale === locale);
  if (found) await call('PATCH', `/betaBuildLocalizations/${found.id}`, { data: { type: 'betaBuildLocalizations', id: found.id, attributes: { whatsNew: text } } });
  else await call('POST', '/betaBuildLocalizations', { data: { type: 'betaBuildLocalizations', attributes: { locale, whatsNew: text }, relationships: { build: { data: { type: 'builds', id: build.id } } } } });
}
console.log('What to Test written (en-US, fr-FR)');

// 2b. Only one build of an app may wait for Beta App Review: while an older one waits, App Store Connect refuses the new one for
// every external group, with a 404 that names the build (11 December 2026, 0.7.0 still waiting when 0.8.0 came). An older build
// still waiting is expired: the new one replaces it.
const waiting = (await call('GET', `/betaAppReviewSubmissions?filter[build]=${(await call('GET', `/builds?filter[app]=${app.id}&filter[expired]=false&limit=50`)).data.map((b) => b.id).join(',')}&limit=50`)).data
  .filter((r) => r.attributes.betaReviewState === 'WAITING_FOR_REVIEW');
for (const r of waiting) {
  const old = (await call('GET', `/betaAppReviewSubmissions/${r.id}/build`)).data;
  if (!old || old.id === build.id) continue;
  await call('PATCH', `/builds/${old.id}`, { data: { type: 'builds', id: old.id, attributes: { expired: true } } });
  console.log(`build ${old.attributes.version} was still waiting for Beta App Review: expired`);
}

// 3. Every external group. Right after processing, App Store Connect may still answer 404 for the build (it did for build 154,
// 11 December 2026): the call is tried again for up to ten minutes.
const groups = (await call('GET', `/apps/${app.id}/betaGroups?limit=200`)).data.filter((g) => !g.attributes.isInternalGroup);
if (!groups.length) console.log('no external group: nothing to add');
for (const g of groups) {
  for (let i = 0; ; i++) {
    try {
      // The build's side of the link first; the group's side if that one is refused.
      try {
        await call('POST', `/builds/${build.id}/relationships/betaGroups`, { data: [{ type: 'betaGroups', id: g.id }] });
      } catch (e) {
        if (e.status !== 404) throw e;
        await call('POST', `/betaGroups/${g.id}/relationships/builds`, { data: [{ type: 'builds', id: build.id }] });
      }
      break;
    } catch (e) {
      if (i === 0) console.log(`build state: ${JSON.stringify(build.attributes)}`);
      if (e.status !== 404 || i >= 6) throw e;
      console.log(`the group « ${g.attributes.name} » does not see the build yet: trying again in 30 s`);
      await sleep(30_000);
    }
  }
  console.log(`added to the external group « ${g.attributes.name} »`);
}

// 4. Beta App Review.
if (groups.length) {
  try {
    await call('POST', '/betaAppReviewSubmissions', { data: { type: 'betaAppReviewSubmissions', relationships: { build: { data: { type: 'builds', id: build.id } } } } });
    console.log('submitted to Beta App Review');
  } catch (e) {
    console.log(`Beta App Review submission not made: ${e.message}`);
  }
}
