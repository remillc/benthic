// @ts-check
// The Content-Security-Policy of the app's page (security assessment of 6 December 2026, finding M1), written into
// index.html by vite.config.js. The same page runs in the Android and iOS web views (https://localhost,
// capacitor://localhost) and in the desktop app (app://benthic): 'self' is each of them. What the page really needs:
//   - its own scripts only: no inline script, no eval (Svelte, Framework7 and MapLibre need neither);
//   - inline styles: Svelte's style: directives and Framework7 set style attributes;
//   - the map: OpenFreeMap's style, tiles, sprites and glyphs (fetched by the page and by MapLibre's workers, which
//     MapLibre starts from a blob: URL);
//   - pictures and videos: the app's files, data: and blob: URLs, the device's files (Capacitor serves them under
//     'self', /_capacitor_file_/), and on the desktop the media folder at app://media/;
//   - the species photos of the catalogue (SPECIES_PHOTO_HOST), shown and fetched into the cache;
//   - the server: reached natively on the phones and through the main process on the desktop (it sends no CORS
//     headers); listed for the plain browser of the development checks.
// Nothing else: no frame, no plug-in, no <base>, no form sent anywhere.

export const MAP_HOST = 'https://tiles.openfreemap.org';
/** The species catalogue's photos (Benthic+, task 653): a public bucket, shown and kept in the Cache Storage for offline use. */
export const SPECIES_PHOTO_HOST = 'https://species.benthicdivelog.app';

/**
 * @param {{ serverUrl?: string, dev?: boolean }} [options] `serverUrl`: this build's server; `dev`: Vite's development
 *   server: its hot reload (a WebSocket) and the test servers on this machine that the plain browser of the checks
 *   calls (the e2e's fake divelogs.de and media folder), never in a build
 * @returns {string}
 */
export function contentSecurityPolicy({ serverUrl = '', dev = false } = {}) {
  /** @type {string[]} */
  const server = [];
  try {
    if (serverUrl) server.push(new URL(serverUrl).origin);
  } catch {
    // an invalid address: the app shows its own error (lib/dev-errors.js)
  }
  const loopback = dev ? ['http://127.0.0.1:*', 'http://localhost:*'] : [];
  const directives = {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'app://media', MAP_HOST, SPECIES_PHOTO_HOST, ...loopback],
    'media-src': ["'self'", 'data:', 'blob:', 'app://media', ...loopback],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", 'data:', 'blob:', 'app://media', MAP_HOST, SPECIES_PHOTO_HOST, ...server, ...loopback, ...(dev ? ['ws:', 'wss:'] : [])],
    'worker-src': ["'self'", 'blob:'],
    'child-src': ["'self'", 'blob:'],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${[...new Set(sources)].join(' ')}`)
    .join('; ');
}
