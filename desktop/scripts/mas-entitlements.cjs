// SPDX-License-Identifier: GPL-2.0
// Writes the Mac App Store build's main entitlements with the application and team identifiers a provisioning profile
// requires (task 2026-12-12-584). Without them (an ad-hoc package) the file is copied as it is.
//   node scripts/mas-entitlements.cjs <out.plist> [<team id> <bundle id>]
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const [out, team, bundle = 'app.benthicdivelog'] = process.argv.slice(2);
if (!out) throw new Error('usage: mas-entitlements.cjs <out.plist> [<team id> <bundle id>]');
let text = fs.readFileSync(path.join(__dirname, '..', 'mas', 'entitlements.mas.plist'), 'utf8');
if (team) {
  if (!/^[A-Z0-9]{10}$/.test(team)) throw new Error('the team id is ten letters or digits');
  // The application group is what lets Chromium's processes find each other (the Mach port rendezvous name) in the sandbox.
  const keys = `  <key>com.apple.application-identifier</key>\n  <string>${team}.${bundle}</string>\n  <key>com.apple.developer.team-identifier</key>\n  <string>${team}</string>\n  <key>com.apple.security.application-groups</key>\n  <array>\n    <string>${team}.${bundle}</string>\n  </array>\n`;
  text = text.replace('</dict>', `${keys}</dict>`);
}
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, text);
