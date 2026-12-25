// Publishes an Android version on Google Play through the Android Publisher API: the « internal » and « alpha » (closed testing)
// tracks, both at each release (Christian, 25 December 2026). The service account key is F:\projets\benthic-keys\play-api.json,
// never printed.
//
//   node tools/dev/play-publish.mjs --aab app/android/app/build/outputs/bundle/release/app-release.aab
//       uploads the bundle, then puts it on every track
//   node tools/dev/play-publish.mjs --version-code 21
//       puts a bundle already uploaded on every track (to promote one)
//   options: --tracks internal,alpha (default)   --key <path to play-api.json>   --dry-run (prints the notes, sends nothing)
//
// The version name comes from app/package.json; the notes from app/src/release-notes.js, as TestFlight's: every line a phone or
// tablet user may see (the desktop's own lines left out), « [Benthic+] » before a line for Benthic+ only, cut at a whole line under
// Google Play's 500 characters, then a link to the site's page.
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
  },
});
if (!opt.aab === !opt['version-code']) throw new Error('give --aab or --version-code, not both');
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

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(url, { method, headers: { authorization: `Bearer ${tok.access_token}`, ...(body ? { 'content-type': type } : {}) }, body: body && type === 'application/json' ? JSON.stringify(body) : body });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url.replace(/^https:\/\/[^/]+/, '')}: ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

const edit = await call('POST', `${API}/edits`, {});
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
