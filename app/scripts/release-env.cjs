// @ts-check
// The build settings of a release: the production server's address and no development switch. Values in the
// environment win over app/.env.local in Vite, so a release built on a development machine never carries the local
// server or the route badge (AGENTS.md, Conventions). Used by app/scripts/android-release.cjs and
// desktop/scripts/prepare.cjs; the iOS workflow (.github/workflows/ios.yml) writes the same address.
const PRODUCTION_SERVER_URL = 'https://api.benthicdivelog.app';

/** @returns {NodeJS.ProcessEnv} the environment for `vite build` of a release */
function releaseEnv() {
  return { ...process.env, VITE_SERVER_URL: PRODUCTION_SERVER_URL, VITE_SHOW_ROUTE: '0', VITE_SHOW_PERF: '0', VITE_DEV_ACCOUNTS: '' };
}

module.exports = { PRODUCTION_SERVER_URL, releaseEnv };
