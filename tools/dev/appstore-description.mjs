// SPDX-License-Identifier: GPL-2.0
// Sends the App Store descriptions of docs/store-listing.md (the « ### App Store (…) » sections, « #### Description ») to the
// editable iOS version of Benthic Dive Log in App Store Connect, one localization per locale named in the section's title.
// Apple requires a link to the terms of use in each description when the app sells an auto-renewable subscription
// (review of 1.0.1, 2 January 2027): each description ends with it.
//
//   node tools/dev/appstore-description.mjs [--dry-run]
//
// The API key is the one of tools/dev/appstore-media.mjs (F:/projets/benthic-keys/ios, with asc-api.json); never printed.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createPrivateKey, sign } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const APP_ID = '6838812331';
const API = 'https://api.appstoreconnect.apple.com';
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'];
const KEY = 'F:/projets/benthic-keys/ios/AuthKey_8WCBU9Z98Q.p8';
const dry = process.argv.includes('--dry-run');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const lines = readFileSync(path.join(root, 'docs', 'store-listing.md'), 'utf8').split('\n');
/** @type {Map<string, string>} locale → description */
const descriptions = new Map();
let locales = null;
for (let i = 0; i < lines.length; i++) {
  const section = lines[i].match(/^### (.+?)(?: \((.+)\))?$/);
  if (section) locales = section[1] === 'App Store' && section[2] ? section[2].split(/,\s*/) : null;
  if (locales && /^#### Description \(\d+\)$/.test(lines[i])) {
    let j = i + 1;
    while (lines[j] !== '```text') j++;
    let k = j + 1;
    while (lines[k] !== '```') k++;
    const text = lines.slice(j + 1, k).join('\n');
    if ([...text].length > 4000) throw new Error(`${locales}: description over 4000 characters`);
    for (const l of locales) descriptions.set(l, text);
    i = k;
  }
}
console.log(`docs/store-listing.md: ${descriptions.size} App Store descriptions (${[...descriptions.keys()].join(', ')})`);

const conf = path.join(path.dirname(KEY), 'asc-api.json');
const saved = existsSync(conf) ? JSON.parse(readFileSync(conf, 'utf8')) : {};
const issuer = process.env.ASC_ISSUER_ID ?? saved.issuerId;
const keyId = process.env.ASC_KEY_ID ?? saved.keyId ?? path.basename(KEY).match(/AuthKey_(\w+)\.p8/)?.[1];
if (!issuer) throw new Error('no issuer id (ASC_ISSUER_ID or asc-api.json)');
const key = createPrivateKey(readFileSync(KEY));

function token() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${b64({ iss: issuer, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' })}`;
  return `${body}.${sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

async function call(method, url, body) {
  const r = await fetch(API + url, {
    method, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  const json = text ? JSON.parse(text) : {};
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${json.errors?.map((x) => x.detail ?? x.title).join('; ') ?? text}`);
  return json;
}

const version = (await call('GET', `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&limit=10`)).data
  .find((v) => EDITABLE.includes(v.attributes.appStoreState));
if (!version) throw new Error('no editable iOS version');
console.log(`iOS ${version.attributes.versionString} (${version.attributes.appStoreState})${dry ? ', dry run' : ''}`);
const localizations = (await call('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data;
for (const loc of localizations) {
  const locale = loc.attributes.locale;
  const want = descriptions.get(locale);
  if (!want) { console.log(`${locale}: no description in docs/store-listing.md, left as is`); continue; }
  if (loc.attributes.description === want) { console.log(`${locale}: unchanged`); continue; }
  console.log(`${locale}: ${dry ? 'would change' : 'changed'} (${[...(loc.attributes.description ?? '')].length} → ${[...want].length} characters)`);
  if (!dry) await call('PATCH', `/v1/appStoreVersionLocalizations/${loc.id}`, { data: { type: 'appStoreVersionLocalizations', id: loc.id, attributes: { description: want } } });
}
