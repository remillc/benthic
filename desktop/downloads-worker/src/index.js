// The fixed download addresses of Benthic Desktop (decided on 7 December 2026).
//
//   https://downloads.benthicdivelog.app/desktop/latest/windows   -> /desktop/Benthic-<version>-win.exe
//   https://downloads.benthicdivelog.app/desktop/latest/mac       -> /desktop/Benthic-<version>-mac.dmg
//   https://downloads.benthicdivelog.app/desktop/latest/linux     -> /desktop/Benthic-<version>-linux.AppImage
//
// The Worker reads the update file electron-builder wrote for that system (latest.yml, latest-mac.yml,
// latest-linux.yml, uploaded last by desktop/scripts/publish-installers.mjs) from the R2 bucket and
// redirects to the installer it names. Everything else on the domain is the bucket itself (R2 custom
// domain); this Worker is routed on /desktop/latest/* only. The same files feed electron-updater.
//
// Each redirect of a visitor (a GET whose user agent does not look like a bot) is counted: one call to the server (COUNT_URL, with
// the secret COUNT_TOKEN) with the system and the version, nothing about the visitor. It runs after the answer (waitUntil): the
// download never waits for it, and a lost count is not sent again. electron-updater does not pass here, so updates are not counted.

/** @type {Record<string, { feed: string, ext: string }>} */
export const SYSTEMS = {
  windows: { feed: 'desktop/latest.yml', ext: '.exe' },
  mac: { feed: 'desktop/latest-mac.yml', ext: '.dmg' },
  linux: { feed: 'desktop/latest-linux.yml', ext: '.AppImage' },
};

/** A user agent that matches is not counted: robots, link previews and command-line tools. */
export const BOT_AGENTS = /bot|crawl|spider|preview|slurp|facebookexternalhit|curl|wget/i;

/**
 * The installer an electron-builder update file names for a system: the first `url:` of its `files:`
 * list (or the top-level `path:`) with the system's extension. Only the few lines electron-builder
 * writes are read, so no YAML library is needed.
 * @param {string} yml @param {string} ext @returns {string|null} the file name, relative to the feed
 */
export function installerFromFeed(yml, ext) {
  const names = [...yml.matchAll(/^\s*(?:-\s*)?(?:url|path):\s*['"]?([^'"\r\n]+?)['"]?\s*$/gm)].map((m) => m[1]);
  const name = names.find((n) => n.endsWith(ext));
  if (!name || name.includes('..') || name.startsWith('/') || /^[a-z]+:/i.test(name)) return null;
  return name;
}

/**
 * The version an electron-builder update file announces: its top-level `version:` line.
 * @param {string} yml @returns {string|null}
 */
export function versionFromFeed(yml) {
  return yml.match(/^version:[ \t]*['"]?([^'"\s]+)['"]?[ \t]*\r?$/m)?.[1] ?? null;
}

/**
 * Tells the server of one download; never throws.
 * @param {{ COUNT_URL: string, COUNT_TOKEN: string }} env @param {string} system @param {string} version
 */
async function sendCount(env, system, version) {
  try {
    const r = await fetch(env.COUNT_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.COUNT_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ system, version }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) console.log(`download not counted: HTTP ${r.status}`);
  } catch (e) {
    console.log(`download not counted: ${e.message}`);
  }
}

export default {
  /**
   * @param {Request} request @param {{ DOWNLOADS: R2Bucket, COUNT_URL?: string, COUNT_TOKEN?: string }} env
   * @param {{ waitUntil: (p: Promise<unknown>) => void }} [ctx]
   */
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/desktop\/latest\/(windows|mac|linux)\/?$/);
    if (!m) return new Response('Not found', { status: 404 });
    const system = SYSTEMS[m[1]];
    const feed = await env.DOWNLOADS.get(system.feed);
    if (!feed) return new Response('No release yet', { status: 404, headers: { 'cache-control': 'no-store' } });
    const yml = await feed.text();
    const name = installerFromFeed(yml, system.ext);
    if (!name) return new Response('No installer in the release', { status: 404, headers: { 'cache-control': 'no-store' } });
    const version = versionFromFeed(yml);
    if (env.COUNT_URL && env.COUNT_TOKEN && version && request.method === 'GET' && !BOT_AGENTS.test(request.headers.get('user-agent') ?? '')) {
      ctx?.waitUntil(sendCount({ COUNT_URL: env.COUNT_URL, COUNT_TOKEN: env.COUNT_TOKEN }, m[1], version));
    }
    // The target is versioned and cached; the redirect itself must follow each release at once.
    return new Response(null, {
      status: 302,
      headers: { location: `${url.origin}/desktop/${encodeURI(name)}`, 'cache-control': 'public, max-age=60' },
    });
  },
};
