// SPDX-License-Identifier: GPL-2.0
// The OAuth clients of the desktop app (« Continuer avec Google », Google Drive, OneDrive, Dropbox) in the stage, so that
// electron-builder puts them next to the app's resources (package.json, extraResources) where main.cjs reads them. Without
// this file a packaged app answers « not available » for each of them: the file is git-ignored and was never packaged.
//
// The source, in this order:
//   BC_OAUTH_CLIENTS_JSON   the file's content (the desktop workflow, from the repository secret DESKTOP_OAUTH_CLIENTS);
//   desktop/oauth-clients.local.json   the developer's file (desktop/README.md, "Personal clouds").
// The values are never logged: only the names of the clients found.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const FILE = 'oauth-clients.local.json';

/**
 * Writes <stage>/oauth-clients.local.json from the first source found; removes a stale one when there is none.
 * @param {{ root: string, stage: string, env?: Record<string, string | undefined>, log?: (text: string) => void }} options
 * @returns {{ source: 'environment' | 'file' | null, clients: string[] }}
 */
function stageOAuthClients({ root, stage, env = process.env, log = console.log }) {
  const target = path.join(stage, FILE);
  const local = path.join(root, 'desktop', FILE);
  /** @type {'environment' | 'file' | null} */
  let source = null;
  let text = '';
  if (typeof env.BC_OAUTH_CLIENTS_JSON === 'string' && env.BC_OAUTH_CLIENTS_JSON.trim()) {
    source = 'environment';
    text = env.BC_OAUTH_CLIENTS_JSON;
  } else if (fs.existsSync(local)) {
    source = 'file';
    text = fs.readFileSync(local, 'utf8');
  }
  fs.rmSync(target, { force: true });
  if (!source) {
    log(`WARNING: no ${FILE} (desktop/${FILE} or BC_OAUTH_CLIENTS_JSON): in this build « Continuer avec Google », Google Drive, OneDrive and Dropbox answer « not available »`);
    return { source: null, clients: [] };
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${source === 'file' ? `desktop/${FILE}` : 'BC_OAUTH_CLIENTS_JSON'} is not valid JSON`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`the OAuth clients (${source}) must be a JSON object`);
  const clients = Object.keys(data).filter((key) => {
    const entry = data[key];
    const id = entry?.clientId ?? entry?.appKey;
    return typeof id === 'string' && id.trim() !== '';
  });
  fs.mkdirSync(stage, { recursive: true });
  fs.writeFileSync(target, JSON.stringify(data, null, 2));
  log(`staged ${FILE} (${source}): ${clients.join(', ') || 'no client'}`);
  if (!clients.includes('googleSignIn')) log(`WARNING: ${FILE} has no googleSignIn client: « Continuer avec Google » answers « not available » in this build`);
  return { source, clients };
}

module.exports = { stageOAuthClients, FILE };
