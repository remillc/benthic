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

/** @type {Record<string, { feed: string, ext: string }>} */
export const SYSTEMS = {
  windows: { feed: 'desktop/latest.yml', ext: '.exe' },
  mac: { feed: 'desktop/latest-mac.yml', ext: '.dmg' },
  linux: { feed: 'desktop/latest-linux.yml', ext: '.AppImage' },
};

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

export default {
  /** @param {Request} request @param {{ DOWNLOADS: R2Bucket }} env */
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/desktop\/latest\/(windows|mac|linux)\/?$/);
    if (!m) return new Response('Not found', { status: 404 });
    const system = SYSTEMS[m[1]];
    const feed = await env.DOWNLOADS.get(system.feed);
    if (!feed) return new Response('No release yet', { status: 404, headers: { 'cache-control': 'no-store' } });
    const name = installerFromFeed(await feed.text(), system.ext);
    if (!name) return new Response('No installer in the release', { status: 404, headers: { 'cache-control': 'no-store' } });
    // The target is versioned and cached; the redirect itself must follow each release at once.
    return new Response(null, {
      status: 302,
      headers: { location: `${url.origin}/desktop/${encodeURI(name)}`, 'cache-control': 'public, max-age=60' },
    });
  },
};
