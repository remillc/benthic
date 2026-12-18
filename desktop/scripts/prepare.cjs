// SPDX-License-Identifier: GPL-2.0
// Gathers what the desktop app ships, in build/desktop/stage/: the interface (app/dist,
// built without the development switches of app/.env.local), the core's helper for this
// system (native/desktop/build.sh), Subsurface's XSLT stylesheets, its sample logbook and the translations
// read by the macOS menu bar, and the OAuth clients (stage-oauth-clients.cjs).
//   node scripts/prepare.cjs [target]   target: win-x64, linux-x64, mac-arm64, mac-x64
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const root = path.resolve(__dirname, '..', '..');
// BC_STAGE: another folder, e.g. while a development window runs from the usual one.
const stage = process.env.BC_STAGE ? path.resolve(process.env.BC_STAGE) : path.join(root, 'build', 'desktop', 'stage');
const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
const system = { win32: 'win', darwin: 'mac', linux: 'linux' }[process.platform];
const target = process.argv[2] || `${system}-${arch}`;
const exe = target.startsWith('win') ? '.exe' : '';

fs.rmSync(stage, { recursive: true, force: true });
for (const dir of ['web', 'bin', 'xslt', 'i18n']) fs.mkdirSync(path.join(stage, dir), { recursive: true });

// A release is built without the development switches of app/.env.local (AGENTS.md).
// Vite reads app/.env.local in every mode; values already in the environment win over it.
// BC_DEV_SWITCHES=1 keeps them, for a development build of the desktop (the route badge, the timings).
const devSwitches = process.env.BC_DEV_SWITCHES === '1';
// A release also gets the production server (app/scripts/release-env.cjs).
const { releaseEnv } = require(path.join(root, 'app', 'scripts', 'release-env.cjs'));
execSync('npx vite build --mode production', {
  cwd: path.join(root, 'app'),
  stdio: 'inherit',
  env: devSwitches ? process.env : releaseEnv(),
});
if (devSwitches) console.log('development switches of app/.env.local kept (BC_DEV_SWITCHES=1): not a release build');
fs.cpSync(path.join(root, 'app', 'dist'), path.join(stage, 'web'), { recursive: true });

// The server's address, for the uninstaller's sign-out (uninstall-sign-out.cjs): the release's one, or with the development
// switches the one in the environment or in app/.env.local (empty: the uninstaller then only removes the local session).
let serverUrl = '';
if (!devSwitches) serverUrl = require(path.join(root, 'app', 'scripts', 'release-env.cjs')).PRODUCTION_SERVER_URL;
else {
  serverUrl = process.env.VITE_SERVER_URL || '';
  try {
    const env = fs.readFileSync(path.join(root, 'app', '.env.local'), 'utf8');
    serverUrl = serverUrl || (/^VITE_SERVER_URL=(\S+)/m.exec(env)?.[1] ?? '');
  } catch {}
}
fs.writeFileSync(path.join(stage, 'server-url.json'), JSON.stringify({ url: serverUrl }));

const host = path.join(root, 'build', 'desktop', target, 'bin', `benthic-host${exe}`);
if (!fs.existsSync(host)) throw new Error(`missing ${host}: run native/desktop/build.sh ${target}`);
fs.copyFileSync(host, path.join(stage, 'bin', `benthic-host${exe}`));

const xslt = path.join(root, 'third_party', 'subsurface', 'xslt');
for (const name of fs.readdirSync(xslt).filter((n) => /\.xslt?$/.test(n))) fs.copyFileSync(path.join(xslt, name), path.join(stage, 'xslt', name));
// Benthic's own copies (core/compat/xslt/) replace Subsurface's of the same name.
const ownXslt = path.join(root, 'core', 'compat', 'xslt');
for (const name of fs.readdirSync(ownXslt).filter((n) => /\.xslt?$/.test(n))) fs.copyFileSync(path.join(ownXslt, name), path.join(stage, 'xslt', name));

// The sample logbook (« Essayer avec des plongées d'exemple »), as on Android.
fs.copyFileSync(path.join(root, 'core', 'sample', 'SampleLogbook.ssrf'), path.join(stage, 'SampleDivesV2.ssrf'));

for (const lang of ['fr', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh']) fs.copyFileSync(path.join(root, 'app', 'src', 'i18n', `${lang}.json`), path.join(stage, 'i18n', `${lang}.json`));

// The OAuth clients (Google sign-in, the personal clouds), git-ignored: packaged next to the resources (stage-oauth-clients.cjs).
require('./stage-oauth-clients.cjs').stageOAuthClients({ root, stage });
console.log(`staged ${target} in ${stage}`);
