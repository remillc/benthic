// @ts-check
// `npm run android:release`: the web layer of a release (production server, no development switch) copied into the
// Android project; then build the signed bundle with Gradle. `npm run android:sync` stays the development build.
const { execSync } = require('node:child_process');
const path = require('node:path');
const { releaseEnv } = require('./release-env.cjs');

const app = path.join(__dirname, '..');
execSync('npx vite build --mode production', { cwd: app, stdio: 'inherit', env: releaseEnv() });
execSync('npx cap sync android', { cwd: app, stdio: 'inherit' });
