// @ts-check
// « Continuer avec Google » and « Continuer avec Apple »: which sign-in each platform can offer, and the client ids it needs.
//
// The ids are build-time values, read from Vite's environment in one place (like lib/server-url.js); none is a secret:
//   VITE_GOOGLE_WEB_CLIENT_ID   Google "Web application" client: Android asks Credential Manager for a token made for it
//                               (optional: Benthic's own client, GOOGLE_WEB_CLIENT_ID below, is the default)
//   VITE_GOOGLE_IOS_CLIENT_ID   Google "iOS" client: iPhone and iPad (the system web sign-in session, no SDK)
//                               (optional: GOOGLE_IOS_CLIENT_ID below is the default)
//   VITE_APPLE_SERVICES_ID      Apple Services ID: Apple's web page, for Android and the desktop apps
// The desktop app's Google client (with the "secret" Google gives a desktop client, which is not confidential) is in
// desktop/oauth-clients.local.json, as the personal clouds' (desktop/README.md). Without its id a platform has no bridge: the
// button answers « not available », as before. The setup is written in app/README.md, "Sign in with Google and Apple".

/** Benthic's Google "Web application" client (a public id, not a secret): Android's Credential Manager makes the ID token for it, and the server accepts it. VITE_GOOGLE_WEB_CLIENT_ID replaces it (another Google Cloud project, a test). */
export const GOOGLE_WEB_CLIENT_ID = '1098683733019-dktr5lgli5dp4eftugvbir3podvppmg6.apps.googleusercontent.com';

/** Benthic's Google "iOS" client (a public id, not a secret): iPhone and iPad. VITE_GOOGLE_IOS_CLIENT_ID replaces it. */
export const GOOGLE_IOS_CLIENT_ID = '1098683733019-5b4ra2l9raga8hblhj1lffmj29g5sdun.apps.googleusercontent.com';

/** Benthic's Apple Services ID (public): Apple's web page on Android and the desktop apps. VITE_APPLE_SERVICES_ID replaces it. */
export const APPLE_SERVICES_ID = 'app.benthicdivelog.web';

/** The path of the server route Apple's web page returns to (benthic-server docs/sign-in-with-apple.md). */
export const APPLE_CALLBACK_PATH = '/v1/auth/apple/callback';

/**
 * The ids of this build. Written in full: Vite replaces each `import.meta.env.VITE_…` as it reads the file.
 * @returns {{ googleWebClientId: string, googleIosClientId: string, appleServicesId: string }}
 */
export function providerConfig() {
  // @ts-ignore import.meta.env is added by Vite; absent under node:test.
  const present = !!import.meta.env;
  return {
    // @ts-ignore
    googleWebClientId: String((present ? import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID : '') ?? '').trim() || GOOGLE_WEB_CLIENT_ID,
    // @ts-ignore
    googleIosClientId: String((present ? import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID : '') ?? '').trim() || GOOGLE_IOS_CLIENT_ID,
    // @ts-ignore
    appleServicesId: String((present ? import.meta.env.VITE_APPLE_SERVICES_ID : '') ?? '').trim() || APPLE_SERVICES_ID,
  };
}

/**
 * @typedef {'android'|'ios'|'desktop'|'web'} SignInPlatform
 * @typedef {{ googleWebClientId: string, googleIosClientId: string, appleServicesId: string }} ProviderConfig
 */

/** @param {string} capacitorPlatform Capacitor.getPlatform() @param {boolean} desktop the Electron app @returns {SignInPlatform} */
export function signInPlatform(capacitorPlatform, desktop) {
  if (desktop) return 'desktop';
  return capacitorPlatform === 'android' || capacitorPlatform === 'ios' ? capacitorPlatform : 'web';
}

/**
 * The plugin's Google sign-in for this platform, or undefined where there is none (a browser, or no client id configured).
 * The desktop app's client is in the main process's own file: it answers « unavailable » when it has none.
 * @param {{ googleSignIn: (options: { nonce: string, clientId?: string }) => Promise<import('benthic-core').GoogleSignInResult> }} core
 * @param {SignInPlatform} platform @param {ProviderConfig} config
 * @returns {((options: { nonce: string }) => Promise<import('benthic-core').GoogleSignInResult>) | undefined}
 */
export function googleBridge(core, platform, config) {
  if (platform === 'desktop') return (o) => core.googleSignIn({ nonce: o.nonce });
  const clientId = platform === 'android' ? config.googleWebClientId : platform === 'ios' ? config.googleIosClientId : '';
  return clientId ? (o) => core.googleSignIn({ nonce: o.nonce, clientId }) : undefined;
}

/**
 * The plugin's Apple sign-in for this platform. iPhone and iPad use Apple's own sheet. Android and the desktop use Apple's web
 * page, which needs the Services ID and the server's return address; without them there is no bridge.
 * @param {{ appleSignIn: (options: { nonceHash: string, servicesId?: string, callbackUrl?: string }) => Promise<import('benthic-core').AppleSignInResult> }} core
 * @param {SignInPlatform} platform @param {ProviderConfig} config @param {string} serverBaseUrl the Benthic server's address ('' when none)
 * @returns {((options: { nonceHash: string }) => Promise<import('benthic-core').AppleSignInResult>) | undefined}
 */
export function appleBridge(core, platform, config, serverBaseUrl) {
  if (platform === 'ios') return (o) => core.appleSignIn({ nonceHash: o.nonceHash });
  if (platform !== 'android' && platform !== 'desktop') return undefined;
  if (!config.appleServicesId || !serverBaseUrl) return undefined;
  const callbackUrl = `${serverBaseUrl.replace(/\/+$/, '')}${APPLE_CALLBACK_PATH}`;
  return (o) => core.appleSignIn({ nonceHash: o.nonceHash, servicesId: config.appleServicesId, callbackUrl });
}
