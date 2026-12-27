// Replaces the App Store product page's screenshots and header image of the iOS version being prepared, with the graphics of
// site/screenshots/store.mjs (--store apple) in build/store/appstore/<lang>/. It never submits anything for review.
//
//   ASC_ISSUER_ID=<id> node tools/dev/appstore-media.mjs --dry-run    (reads App Store Connect, changes nothing)
//   ASC_ISSUER_ID=<id> node tools/dev/appstore-media.mjs
//   options: --lang en,fr,de,es,it,ja,ko,zh   --only screenshots|header   --src <folder of the <lang> folders>
//            --key <AuthKey_XXXX.p8>   --key-id <XXXX> (default: from the key's file name, or ASC_KEY_ID)
//
// The key is an App Store Connect API key (Admin or App Manager), the one of the iOS CI, never printed. The issuer id is shown in
// App Store Connect > Users and Access > Integrations > App Store Connect API; it may also be given as
// { "issuerId": "…", "keyId": "…" } in F:/projets/benthic-keys/ios/asc-api.json. Without it, --dry-run only checks the files.
// A set or header already identical on App Store Connect is left as it is, so the script can be run again after a failure.
// Screenshots go through appScreenshotSets; the header through the App Asset Library (API 4.5).
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP_ID = '6838812331';
const API = 'https://api.appstoreconnect.apple.com';
const LOCALES = { en: ['en-US'], fr: ['fr-FR', 'fr-CA'], de: ['de-DE'], es: ['es-ES'], it: ['it'], ja: ['ja'], ko: ['ko'], zh: ['zh-Hans'] };
const DEVICES = [
  { folder: 'iphone', type: 'APP_IPHONE_67', width: 1320, height: 2868 },
  { folder: 'ipad', type: 'APP_IPAD_PRO_3GEN_129', width: 2752, height: 2064 },
];
const HEADER = { width: 5244, height: 2950, type: 'PRODUCT_PAGE_HEADER_ASSET' };
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'];

const { values: opt } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false }, lang: { type: 'string', default: Object.keys(LOCALES).join(',') },
    only: { type: 'string' }, src: { type: 'string', default: path.join(ROOT, 'build/store/appstore') },
    key: { type: 'string', default: 'F:/projets/benthic-keys/ios/AuthKey_8WCBU9Z98Q.p8' }, 'key-id': { type: 'string' },
  },
});
const dry = opt['dry-run'];
const want = (part) => !opt.only || opt.only === part;
const langs = opt.lang.split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A PNG of the expected size, without alpha, with what the upload needs. */
function png(file, size) {
  const data = readFileSync(file);
  const [width, height, colorType] = [data.readUInt32BE(16), data.readUInt32BE(20), data[25]];
  if (width !== size.width || height !== size.height) throw new Error(`${file}: ${width}x${height}, expected ${size.width}x${size.height}`);
  if (colorType === 4 || colorType === 6 || data.includes('tRNS')) throw new Error(`${file}: has an alpha channel`);
  return { file, name: path.basename(file), data, md5: createHash('md5').update(data).digest('hex') };
}

// Every file is read and checked before anything is changed.
const media = {};
for (const lang of langs) {
  if (!LOCALES[lang]) throw new Error(`unknown language ${lang}`);
  const dir = path.join(opt.src, lang);
  media[lang] = { sets: [], header: null };
  if (want('screenshots')) for (const d of DEVICES) {
    const folder = path.join(dir, d.folder);
    const files = existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.png')).sort() : [];
    if (!files.length || files.length > 10) throw new Error(`${folder}: ${files.length} screenshots`);
    media[lang].sets.push({ ...d, shots: files.map((f) => png(path.join(folder, f), d)) });
  }
  if (want('header')) {
    const h = png(path.join(dir, 'header.png'), HEADER);
    media[lang].header = { ...h, name: `benthic-header-${lang}-${h.md5.slice(0, 8)}.png` };
  }
  console.log(`${lang}: ${media[lang].sets.map((s) => `${s.shots.length} ${s.folder}`).join(', ')}${media[lang].header ? ' + header' : ''}`);
}

const conf = path.join(path.dirname(opt.key), 'asc-api.json');
const saved = existsSync(conf) ? JSON.parse(readFileSync(conf, 'utf8')) : {};
const issuer = process.env.ASC_ISSUER_ID ?? saved.issuerId;
const keyId = opt['key-id'] ?? process.env.ASC_KEY_ID ?? saved.keyId ?? path.basename(opt.key).match(/AuthKey_(\w+)\.p8/)?.[1];
if (!issuer) {
  console.log('no issuer id (ASC_ISSUER_ID): the files are checked, App Store Connect was not contacted');
  process.exit(dry ? 0 : 1);
}
const key = createPrivateKey(readFileSync(opt.key));

function token() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${b64({ iss: issuer, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' })}`;
  return `${body}.${sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

async function call(method, url, body) {
  const r = await fetch(url.startsWith('http') ? url : API + url, {
    method, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  const json = text ? JSON.parse(text) : {};
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${json.errors?.map((x) => x.detail ?? x.title).join('; ') ?? text}`);
  return json;
}

/** Sends the parts of a reserved asset to the addresses App Store Connect gave (signed: no token). */
async function sendParts(operations, data) {
  for (const op of operations) {
    const r = await fetch(op.url, {
      method: op.method, headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])),
      body: data.subarray(op.offset, op.offset + op.length),
    });
    if (!r.ok) throw new Error(`upload of a part: ${r.status}`);
  }
}

async function screenshots(localization, set) {
  const sets = (await call('GET', `/v1/appStoreVersionLocalizations/${localization.id}/appScreenshotSets?limit=50`)).data;
  const others = sets.map((s) => s.attributes.screenshotDisplayType).filter((t) => !DEVICES.some((d) => d.type === t));
  if (others.length) console.log(`  other screenshot sets, left as they are: ${others.join(', ')}`);
  let remote = sets.find((s) => s.attributes.screenshotDisplayType === set.type);
  const old = remote ? (await call('GET', `/v1/appScreenshotSets/${remote.id}/appScreenshots?limit=50`)).data : [];
  const same = old.length === set.shots.length && old.every((o, i) => o.attributes.sourceFileChecksum === set.shots[i].md5
    && o.attributes.assetDeliveryState?.state === 'COMPLETE');
  if (same) return console.log(`  ${set.type}: already up to date`);
  if (dry) return console.log(`  ${set.type}: would delete ${old.length}, upload ${set.shots.length}`);
  for (const o of old) await call('DELETE', `/v1/appScreenshots/${o.id}`);
  remote ??= (await call('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: set.type },
    relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: localization.id } } } } })).data;
  const ids = [];
  for (const shot of set.shots) {
    const res = (await call('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName: shot.name, fileSize: shot.data.length },
      relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: remote.id } } } } })).data;
    await sendParts(res.attributes.uploadOperations, shot.data);
    await call('PATCH', `/v1/appScreenshots/${res.id}`, { data: { type: 'appScreenshots', id: res.id, attributes: { uploaded: true, sourceFileChecksum: shot.md5 } } });
    ids.push(res.id);
  }
  await call('PATCH', `/v1/appScreenshotSets/${remote.id}/relationships/appScreenshots`, { data: ids.map((id) => ({ type: 'appScreenshots', id })) });
  for (const id of ids) {
    for (let i = 0; ; i++) {
      const state = (await call('GET', `/v1/appScreenshots/${id}`)).data.attributes.assetDeliveryState;
      if (state?.state === 'COMPLETE') break;
      if (state?.state === 'FAILED' || i > 60) throw new Error(`screenshot ${id}: ${JSON.stringify(state)}`);
      await sleep(5000);
    }
  }
  console.log(`  ${set.type}: deleted ${old.length}, uploaded ${ids.length}`);
}

let library;
/** One library image per language: fr-FR and fr-CA place the same one. */
const uploaded = {};
async function libraryImage(header) {
  library ??= (await call('GET', `/v1/apps/${APP_ID}/assetLibrary`)).data.id;
  const res = (await call('POST', '/v1/appAssetLibraryImages', { data: { type: 'appAssetLibraryImages',
    attributes: { fileName: header.name, fileSize: header.data.length, category: 'CREATIVE_ASSETS' },
    relationships: { assetLibrary: { data: { type: 'appAssetLibraries', id: library } } } } })).data;
  await sendParts(res.attributes.uploadOperations, header.data);
  await call('PATCH', `/v1/appAssetLibraryImages/${res.id}`, { data: { type: 'appAssetLibraryImages', id: res.id, attributes: { uploaded: true } } });
  for (let i = 0; ; i++) {
    const a = (await call('GET', `/v1/appAssetLibraryImages/${res.id}`)).data.attributes;
    if (!['AWAITING_UPLOAD', 'UPLOAD_COMPLETE', 'PROCESSING'].includes(a.state)) {
      if (a.state === 'FAILED') throw new Error(`header ${header.name}: ${JSON.stringify(a.stateDetails)}`);
      return res.id;
    }
    if (i > 60) throw new Error(`header ${header.name}: still ${a.state}`);
    await sleep(5000);
  }
}

async function headerImage(localization, lang, header) {
  const got = await call('GET', `/v1/appStoreVersionLocalizations/${localization.id}/placements?filter[placementType]=${HEADER.type}&include=image`);
  const names = (got.included ?? []).map((i) => i.attributes?.fileName);
  if (got.data.length && names.includes(header.name)) return console.log('  header: already up to date');
  if (dry) return console.log(`  header: would remove ${got.data.length}, upload and place 1`);
  const image = (uploaded[lang] ??= await libraryImage(header));
  for (const p of got.data) await call('DELETE', `/v1/appAssetLibraryPlacements/${p.id}`);
  await call('POST', '/v1/appAssetLibraryPlacements', { data: { type: 'appAssetLibraryPlacements', attributes: { placementType: HEADER.type },
    relationships: { image: { data: { type: 'appAssetLibraryImages', id: image } },
      appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: localization.id } } } } });
  console.log('  header: placed');
}

const version = (await call('GET', `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&limit=10`)).data
  .find((v) => EDITABLE.includes(v.attributes.appStoreState));
if (!version) throw new Error('no editable iOS version');
console.log(`iOS ${version.attributes.versionString} (${version.attributes.appStoreState})${dry ? ', dry run' : ''}`);
const localizations = (await call('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data;
const failures = [];
for (const lang of langs) for (const locale of LOCALES[lang]) {
  const localization = localizations.find((l) => l.attributes.locale === locale);
  if (!localization) { console.log(`${locale}: not a language of this version, skipped`); continue; }
  console.log(locale);
  const steps = media[lang].sets.map((set) => () => screenshots(localization, set));
  if (media[lang].header) steps.push(() => headerImage(localization, lang, media[lang].header));
  for (const step of steps) {
    try { await step(); } catch (e) { failures.push(`${locale}: ${e.message}`); console.log(`  failed: ${e.message}`); }
  }
}
const extra = localizations.map((l) => l.attributes.locale).filter((l) => !Object.values(LOCALES).flat().includes(l));
if (extra.length) console.log(`languages of the version with no graphics: ${extra.join(', ')}`);
if (failures.length) { console.error(`\n${failures.length} failure(s):\n${failures.join('\n')}`); process.exit(1); }
