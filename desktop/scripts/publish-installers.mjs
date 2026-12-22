// Publishes the installers of Benthic Desktop to the downloads bucket (Cloudflare R2), for the fixed
// addresses https://downloads.benthicdivelog.app/desktop/latest/<windows|mac|linux> (the downloads
// Worker) and for electron-updater (decided on 7 December 2026; site/README.md, « Publishing the
// installers »).
//
//   node desktop/scripts/publish-installers.mjs [folder] [--dry-run]
//
// folder: where electron-builder wrote the packages (build/desktop/dist by default; or a folder holding
// the artifacts of the desktop workflow for the three systems). For the version of app/package.json,
// every file found of Benthic-<version>-<win|mac|linux>.<exe|dmg|zip|AppImage>, with its .blockmap, is
// uploaded to desktop/ in the bucket, then the update files (latest.yml, latest-mac.yml,
// latest-linux.yml) last: the fixed addresses only move to the new version once its installer is there.
// Uploads go through wrangler (`npx wrangler login` once, or CLOUDFLARE_API_TOKEN and
// CLOUDFLARE_ACCOUNT_ID). Former versions stay in the bucket.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BUCKET = 'benthic-downloads';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const folder = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(root, 'build/desktop/dist'));
const version = JSON.parse(readFileSync(path.join(root, 'app/package.json'), 'utf8')).version;

const TYPES = {
  '.exe': 'application/vnd.microsoft.portable-executable',
  '.dmg': 'application/x-apple-diskimage',
  '.zip': 'application/zip',
  '.AppImage': 'application/vnd.appimage',
  '.blockmap': 'application/octet-stream',
  '.yml': 'text/yaml;charset=utf-8',
};
const v = version.replace(/\./g, String.raw`\.`);
const installer = new RegExp(String.raw`^Benthic-${v}-(win|mac|linux)\.(exe|dmg|zip|AppImage)(\.blockmap)?$`);
const feeds = ['latest.yml', 'latest-mac.yml', 'latest-linux.yml'];

const names = readdirSync(folder);
const files = names.filter((n) => installer.test(n)).sort();
const feedFiles = feeds.filter((n) => names.includes(n));
if (!files.some((n) => !n.endsWith('.blockmap'))) {
  console.error(`No installer of version ${version} in ${folder} (Benthic-${version}-<win|mac|linux>.<ext>).`);
  process.exit(1);
}
// An update file must name this version, or the fixed address would point back to another release.
for (const f of feedFiles) {
  const text = readFileSync(path.join(folder, f), 'utf8');
  if (!new RegExp(String.raw`^version:\s*['"]?${v}['"]?\s*$`, 'm').test(text)) {
    console.error(`${f} is not for version ${version}: rebuild the packages.`);
    process.exit(1);
  }
}

/** @param {string} name @param {string} cacheControl */
function put(name, cacheControl) {
  const file = path.join(folder, name);
  const ext = name.endsWith('.blockmap') ? '.blockmap' : path.extname(name);
  const size = (statSync(file).size / 1048576).toFixed(1);
  console.log(`${dryRun ? '[dry run] ' : ''}${BUCKET}/desktop/${name} (${size} MB)`);
  if (dryRun) return;
  const r = spawnSync('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/desktop/${name}`, '--file', file, '--remote',
    '--content-type', TYPES[ext] ?? 'application/octet-stream', '--cache-control', cacheControl], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) { console.error(`Upload failed: ${name}`); process.exit(1); }
}

// Versioned files never change: cached for a year. Update files change with each release: never cached.
// No spaces in these values: on Windows the command goes through the shell, which would split them.
for (const n of files) put(n, 'public,max-age=31536000,immutable');
for (const n of feedFiles) put(n, 'no-cache');
console.log(`Version ${version}: ${files.length} file(s) and ${feedFiles.length} update file(s)${dryRun ? ' (dry run, nothing sent)' : ' published'}.`);
if (!feedFiles.length) console.log('Warning: no latest*.yml found: the fixed addresses still point to the former release.');
