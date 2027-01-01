// Publishes an Android version on Google Play through the Android Publisher API: the « internal » and « alpha » (closed testing)
// tracks, both at each release (Christian, 25 December 2026). The service account key is F:\projets\benthic-keys\play-api.json,
// never printed.
//
//   node tools/dev/play-publish.mjs --aab app/android/app/build/outputs/bundle/release/app-release.aab
//       uploads the bundle, then puts it on every track
//   node tools/dev/play-publish.mjs --version-code 21
//       puts a bundle already uploaded on every track (to promote one)
//   node tools/dev/play-publish.mjs --images [--lang en,fr,de,es,ja,it,ko,zh] [--only icon|feature|phone|tablet]
//       replaces the store listing's graphics in every listing language with those of site/screenshots/store.mjs in
//       build/store/ (task 2027-01-01-699): icon-512.png, feature-<lang>.png, phone-<lang>-1…9.png, tablet10-<lang>-1…9.png
//       (French serves fr-CA and fr-FR); each file is checked (size, no alpha, under 8 MB) before anything is sent
//   options: --tracks internal,alpha (default)   --key <path to play-api.json>   --dry-run (prints the notes or checks the
//            graphics, sends nothing)
//
// The version name comes from app/package.json; the notes from app/src/release-notes.js, as TestFlight's: every line a phone or
// tablet user may see (the desktop's own lines left out), « [Benthic+] » before a line for Benthic+ only, cut at a whole line under
// Google Play's 500 characters, then a link to the site's page.
import { createSign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { releaseNotes } from '../../app/src/lib/release-notes.js';

const PACKAGE = 'app.benthicdivelog';
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}`;
const UPLOAD = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE}`;
const MAX = 500;

const { values: opt } = parseArgs({
  options: {
    aab: { type: 'string' }, 'version-code': { type: 'string' }, tracks: { type: 'string', default: 'internal,alpha' },
    key: { type: 'string', default: 'F:/projets/benthic-keys/play-api.json' }, 'dry-run': { type: 'boolean', default: false },
    images: { type: 'boolean', default: false }, lang: { type: 'string', default: 'en,fr,de,es,ja,it,ko,zh' }, only: { type: 'string' },
  },
});
if (!opt.images && !opt.aab === !opt['version-code']) throw new Error('give --aab or --version-code, not both');
const VERSION = JSON.parse(readFileSync(new URL('../../app/package.json', import.meta.url), 'utf8')).version;
const TRACKS = opt.tracks.split(',').map((t) => t.trim()).filter(Boolean);

/** The notes of one language, at most 500 characters. */
function notes(lang) {
  const labels = lang === 'fr' ? { new: 'Nouveau', improved: 'Amélioré', fixed: 'Corrigé' } : { new: 'New', improved: 'Improved', fixed: 'Fixed' };
  const mobile = new Set(releaseNotes(VERSION, 'mobile', lang).flatMap((g) => g.lines.map((l) => l.text)));
  const lines = releaseNotes(VERSION, 'plus', lang).flatMap((g) => g.lines)
    .filter((l) => mobile.has(l.text) || !releaseNotes(VERSION, 'desktop', lang).some((g) => g.lines.some((d) => d.text === l.text)))
    .map((l) => `• ${mobile.has(l.text) ? '' : '[Benthic+] '}${labels[l.label]}${lang === 'fr' ? '\u00a0' : ''}: ${l.text}`);
  const all = lines.join('\n');
  if (all.length <= MAX) return all;
  const more = lang === 'fr' ? '\n…\nTout : https://benthicdivelog.app/fr/quoi-de-neuf' : '\n…\nAll: https://benthicdivelog.app/en/whats-new';
  let text = '';
  for (const line of lines) {
    if ((text ? text.length + 1 : 0) + line.length + more.length > MAX) break;
    text += (text ? '\n' : '') + line;
  }
  return text + more;
}
const releaseNotesOf = [['fr-CA', 'fr'], ['en-US', 'en']].map(([language, lang]) => ({ language, text: notes(lang) }));

/** --images: the listing languages of each language's graphics, and the graphics (Google Play's image types). */
const LISTINGS = { en: ['en-US'], fr: ['fr-CA', 'fr-FR'], de: ['de-DE'], es: ['es-ES'], ja: ['ja-JP'], it: ['it-IT'], ko: ['ko-KR'], zh: ['zh-CN'] };
const STORE = new URL('../../build/store/', import.meta.url);
// Google Play takes at most 8 screenshots per device type: the statistics scene (6) is left out (Christian, 1 January 2027).
const PLAY_SCENES = [1, 2, 3, 4, 5, 7, 8, 9];
const GRAPHICS = [
  { part: 'icon', type: 'icon', width: 512, height: 512, files: () => ['icon-512.png'] },
  { part: 'feature', type: 'featureGraphic', width: 1024, height: 500, files: (l) => [`feature-${l}.png`] },
  { part: 'phone', type: 'phoneScreenshots', width: 1236, height: 2472, files: (l) => PLAY_SCENES.map((n) => `phone-${l}-${n}.png`) },
  { part: 'tablet', type: 'tenInchScreenshots', width: 2560, height: 1600, files: (l) => PLAY_SCENES.map((n) => `tablet10-${l}-${n}.png`) },
].filter((g) => !opt.only || opt.only === g.part);
/** A PNG of the expected size, without alpha, under 8 MB. */
function graphic(name, g) {
  const url = new URL(name, STORE);
  if (!existsSync(url)) throw new Error(`build/store/${name}: missing (node site/screenshots/store.mjs)`);
  const data = readFileSync(url);
  const [width, height, colorType] = [data.readUInt32BE(16), data.readUInt32BE(20), data[25]];
  if (width !== g.width || height !== g.height) throw new Error(`${name}: ${width}x${height}, expected ${g.width}x${g.height}`);
  if (colorType === 4 || colorType === 6 || data.includes('tRNS')) throw new Error(`${name}: has an alpha channel`);
  if (data.length >= 8 * 1024 * 1024) throw new Error(`${name}: 8 MB or more`);
  return { name, data };
}
const uploads = opt.images
  ? opt.lang.split(',').flatMap((l) => {
      if (!LISTINGS[l]) throw new Error(`unknown language ${l}`);
      return LISTINGS[l].map((language) => ({ language, sets: GRAPHICS.map((g) => ({ type: g.type, images: g.files(l).map((f) => graphic(f, g)) })) }));
    })
  : [];

if (opt.images && opt['dry-run']) {
  for (const u of uploads) console.log(`--- ${u.language}: ${u.sets.map((s) => `${s.type} ${s.images.map((i) => i.name).join(' ')}`).join('; ')}`);
  console.log('--- would replace these graphics of the store listing, then commit the edit');
  process.exit(0);
}
if (opt['dry-run']) {
  for (const n of releaseNotesOf) console.log(`--- ${n.language} (${n.text.length} characters)\n${n.text}`);
  console.log(`--- would put ${opt.aab ?? `version code ${opt['version-code']}`} as ${VERSION} on ${TRACKS.join(', ')}`);
  process.exit(0);
}

// A token for the service account (JWT bearer grant).
const sa = JSON.parse(readFileSync(opt.key, 'utf8'));
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: sa.token_uri, iat: now, exp: now + 3600 })}`;
const jwt = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url')}`;
const tok = await (await fetch(sa.token_uri, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) })).json();
if (!tok.access_token) throw new Error(`no token: ${tok.error ?? 'unknown error'}`);

// Google Play answers a 500 now and then to an upload that succeeds when sent again: up to 4 tries on a 5xx.
async function call(method, url, body, type = 'application/json') {
  let res, text;
  for (let attempt = 1; ; attempt++) {
    res = await fetch(url, { method, headers: { authorization: `Bearer ${tok.access_token}`, ...(body ? { 'content-type': type } : {}) }, body: body && type === 'application/json' ? JSON.stringify(body) : body });
    text = await res.text();
    if (res.status < 500 || attempt === 4) break;
    console.log(`${method} ${url.replace(/^https:\/\/[^/]+/, '').split('?')[0]}: ${res.status}, try ${attempt + 1}`);
    await new Promise((r) => setTimeout(r, 3000 * attempt));
  }
  if (!res.ok) throw new Error(`${method} ${url.replace(/^https:\/\/[^/]+/, '')}: ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

const edit = await call('POST', `${API}/edits`, {});
if (opt.images) {
  // Each type's images replaced: the old ones deleted, the new ones sent in their order.
  for (const u of uploads) {
    for (const set of u.sets) {
      await call('DELETE', `${API}/edits/${edit.id}/listings/${u.language}/${set.type}`);
      for (const img of set.images) await call('POST', `${UPLOAD}/edits/${edit.id}/listings/${u.language}/${set.type}?uploadType=media`, img.data, 'image/png');
      console.log(`${u.language} ${set.type}: ${set.images.length}`);
    }
  }
  await call('POST', `${API}/edits/${edit.id}:commit`);
  console.log('committed');
  process.exit(0);
}
let code = opt['version-code'];
if (opt.aab) {
  const bundle = await call('POST', `${UPLOAD}/edits/${edit.id}/bundles?uploadType=media`, readFileSync(opt.aab), 'application/octet-stream');
  code = String(bundle.versionCode);
  console.log(`bundle uploaded: version code ${code}`);
}
for (const track of TRACKS) {
  await call('PUT', `${API}/edits/${edit.id}/tracks/${track}`, { track, releases: [{ name: VERSION, versionCodes: [code], status: 'completed', releaseNotes: releaseNotesOf }] });
  console.log(`track ${track}: ${VERSION} (${code})`);
}
await call('POST', `${API}/edits/${edit.id}:commit`);
console.log('committed');
