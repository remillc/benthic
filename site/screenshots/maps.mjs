// SPDX-License-Identifier: GPL-2.0
// The maps of the Benthic+ carousel (task 2026-12-28-688), one per site language: the app's base map (OpenFreeMap's
// « Liberty » style from OpenStreetMap data, app/src/lib/map-style.js, place names in the language as the app writes
// them) drawn by MapLibre in headless Chrome:
//   - roatan: western Roatán, behind the « Carte mondiale » slide's markers (drawn by the page over the picture, at the
//     places the mock-up gives them, docs/mockups/site-btplus-carrousel-1.dc.html);
//   - bonaire: the Bonaire trip's four sites (Salt Pier, 1000 Steps, Hilma Hooker, Karpata, as
//     site/screenshots/appstore-logbook.mjs places them), the « Voyages » slide, with the sites' markers.
//
//   node site/screenshots/maps.mjs [--lang fr,en,…]      (every site language by default)
//
// It needs the network (OpenFreeMap's style, tiles and fonts), Chrome (CHROME) with WebGL through SwiftShader, and
// ImageMagick 7 (`magick`). It writes site/images/<map>-<language>-<width>.webp at MAP_SHOTS' widths (site/features.mjs).
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAP_SHOTS } from '../features.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const li = argv.indexOf('--lang');
const langs = (li >= 0 ? argv[li + 1] : 'en,fr,de,es,ja,it,ko,zh').split(',');
const chromePath = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SCALE = 2;
const MAPLIBRE = path.join(root, 'app', 'node_modules', 'maplibre-gl', 'dist');
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

/** The maps: where they look (centre and zoom at 1 CSS pixel per pixel of the picture) and their markers. */
const MAPS = {
  roatan: { center: [-86.535, 16.335], zoom: 11.1, markers: [] },
  bonaire: {
    bounds: [[-68.3517, 12.0844], [-68.2755, 12.2207]],
    markers: [[-68.2755, 12.0844], [-68.3378, 12.2207], [-68.2885, 12.1023], [-68.3517, 12.2196]],
  },
};

const page = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/maplibre/maplibre-gl.css">
<style>html,body,#map{margin:0;width:100%;height:100%}</style><script src="/maplibre/maplibre-gl.js"></script></head>
<body><div id="map"></div><script>
window.draw = async (spec, lang) => {
  const style = await (await fetch(${JSON.stringify(STYLE)})).json();
  const map = new maplibregl.Map({ container: 'map', style, attributionControl: false, interactive: false, fadeDuration: 0, pixelRatio: ${SCALE},
    ...(spec.bounds ? { bounds: spec.bounds, fitBoundsOptions: { padding: { top: 26, bottom: 22, left: 30, right: 30 } } } : { center: spec.center, zoom: spec.zoom }) });
  await new Promise((r) => map.once('load', r));
  // Place names in the language, else in Latin script, else local (lib/map-style.js, showLabelsInLanguage).
  for (const layer of map.getStyle().layers)
    if (layer.type === 'symbol' && map.getLayoutProperty(layer.id, 'text-field'))
      map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:' + lang], ['get', 'name:latin'], ['get', 'name']]);
  if (spec.markers.length) {
    map.addSource('sites', { type: 'geojson', data: { type: 'FeatureCollection', features: spec.markers.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: {} })) } });
    map.addLayer({ id: 'sites', type: 'circle', source: 'sites', paint: { 'circle-radius': 6, 'circle-color': '#0E6E66', 'circle-stroke-width': 2, 'circle-stroke-color': '#FFFFFF' } });
  }
  await new Promise((r) => { const done = () => (map.loaded() && map.areTilesLoaded() ? r() : setTimeout(done, 200)); map.once('idle', done); });
  await new Promise((r) => setTimeout(r, 800));
  return true;
};
</script></body></html>`;

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname.startsWith('/maplibre/')) {
    const file = path.join(MAPLIBRE, path.basename(url.pathname));
    if (existsSync(file)) {
      res.writeHead(200, { 'content-type': file.endsWith('.css') ? 'text/css' : 'text/javascript' });
      return res.end(readFileSync(file));
    }
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(page);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = /** @type {any} */ (server.address()).port;

const profile = mkdtempSync(path.join(tmpdir(), 'bc-maps-chrome-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
let devtools = 0;
for (let n = 0; n < 100 && !devtools; n++) {
  await sleep(100);
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) devtools = Number(readFileSync(f, 'utf8').split('\n')[0]);
}

try {
  for (const [name, spec] of Object.entries(MAPS)) {
    const shot = MAP_SHOTS[/** @type {keyof typeof MAP_SHOTS} */ (name)];
    for (const lang of langs) {
      const t = await (await fetch(`http://127.0.0.1:${devtools}/json/new?about:blank`, { method: 'PUT' })).json();
      const ws = new WebSocket(t.webSocketDebuggerUrl);
      await new Promise((r) => ws.addEventListener('open', r, { once: true }));
      let id = 0;
      const pending = new Map();
      ws.addEventListener('message', (e) => {
        const msg = JSON.parse(String(e.data));
        if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg);
      });
      const send = (/** @type {string} */ method, params = {}) => new Promise((resolve, reject) => {
        const n = ++id;
        pending.set(n, (/** @type {any} */ m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
        ws.send(JSON.stringify({ id: n, method, params }));
      });
      await send('Emulation.setDeviceMetricsOverride', { width: shot.width, height: shot.height, deviceScaleFactor: SCALE, mobile: false });
      await send('Page.enable');
      await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
      await sleep(1500);
      const r = /** @type {any} */ (await send('Runtime.evaluate', { expression: `window.draw(${JSON.stringify(spec)}, ${JSON.stringify(lang)})`, awaitPromise: true, returnByValue: true }));
      if (r.exceptionDetails || r.result.value !== true) throw new Error(`${name} ${lang}: ${JSON.stringify(r.exceptionDetails ?? r.result)}`);
      const { data } = /** @type {any} */ (await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: shot.width, height: shot.height, scale: 1 } }));
      const png = path.join(root, 'site', 'images', `${name}-${lang}.png`);
      writeFileSync(png, Buffer.from(data, 'base64'));
      for (const w of shot.widths) {
        const file = path.join(root, 'site', 'images', `${name}-${lang}-${w}.webp`);
        const m = spawnSync('magick', [png, '-resize', `${w}x`, '-strip', '-quality', '80', '-define', 'webp:method=6', file], { encoding: 'utf8' });
        if (m.status !== 0) throw new Error(`magick: ${m.stderr}`);
        console.log(`${path.relative(root, file)}: ${Math.round(statSync(file).size / 1024)} KB`);
      }
      rmSync(png);
      ws.close();
    }
  }
} finally {
  chrome.kill();
  server.close();
}
process.exit(0);
