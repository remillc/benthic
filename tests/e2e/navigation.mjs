// SPDX-License-Identifier: GPL-2.0
// Navigation e2e in a real browser (Chromium headless, driven through the DevTools protocol, no dependency).
//
//   node tests/e2e/navigation.mjs [--delete-only|--tablet-only|--phone-only|--gestures-only|--regressions-only|--monkey-only|--export-only|--divelogs-only|--desktop-only|--computer-photo-only|--units-only|--profile-section-only|--profile-insets-only|--gear-add-only|--gear-type-dialog-only|--gear-dates-only|--gear-delete-only|--gear-selection-only|--gear-pane-edit-only|--maintenance-entry-only|--profile-info-widths-only|--profile-layers-only|--sync-line-only|--dive-renumber-only|--dive-media-only|--download-only|--certs-fab-only|--cert-agencies-only|--cert-full-only|--cert-swipe-only|--settings-computers-only|--long-press-only|--equipment-only|--computer-duplicates-only|--benthic-import-only|--list-header-only|--multi-dive-only|--dive-tabs-only|--access-only|--new-site-only|--detail-only|--no-monkey|--cylinder-types-only|--profile-times-only|--rating-stars-only|--first-tap-only] [--keep]
//   node tests/e2e/navigation.mjs [--delete-only|--tablet-only|--phone-only|--gestures-only|--regressions-only|--monkey-only|--export-only|--divelogs-only|--desktop-only|--computer-photo-only|--units-only|--profile-section-only|--profile-insets-only|--gear-add-only|--gear-type-dialog-only|--gear-dates-only|--gear-delete-only|--gear-selection-only|--gear-pane-edit-only|--maintenance-entry-only|--profile-info-widths-only|--profile-layers-only|--sync-line-only|--dive-renumber-only|--dive-media-only|--download-only|--certs-fab-only|--cert-agencies-only|--settings-computers-only|--long-press-only|--equipment-only|--computer-duplicates-only|--benthic-import-only|--list-header-only|--multi-dive-only|--dive-tabs-only|--access-only|--new-site-only|--detail-only|--no-monkey|--cylinder-types-only|--desktop-settings-only|--settings-leave-only|--profile-mouse-pan-only] [--keep]
//
// It starts the app's development server (app/vite.e2e.config.js, port BC_E2E_PORT, default 5541) and opens the
// app at 390x844 (phone, Material look) and at 1280x800 (tablet), with the sample logbook of the core. After each
// step, once the transitions are over, it checks the invariants of the page stack of the view on screen:
//   - exactly one page is current (the tablet's list and detail: the list plus the detail);
//   - the current page's own route is the router's current route and the last entry of its history;
//   - no page waits as page-next, no page keeps a transform, the view keeps no router-transition class and none of
//     the dive page's swipe classes (bc-pushing).
// The flows try to break the stack: Back tapped twice, Back during the opening animation, Back in the middle of the
// dive page's side-by-side swipe, Back after the account sheet, the Android Back key, Back right after a save.
//
// The core: the real one (benthic-host) holding Subsurface's sample log, reached through a stand-in of the
// desktop bridge (the browser has no plugin). Set BENTHIC_HOST to the host binary, or build it for the desktop
// (desktop/README.md); without it the suite stops with exit code 2 and says why. Chrome: set CHROME to its path
// when it is not in a usual place. Never uses the ports 5180, 9333, 8080 and 3443.
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { appendFileSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import http from 'node:http';
import { monkeyFlows } from './navigation-monkey.mjs';
import { gestureFlows } from './navigation-gestures.mjs';
import { startFakeDivelogs } from './fake-divelogs.mjs';
import { regressionFlows } from './navigation-regressions.mjs';
import { syncLineFlows } from './sync-line.mjs';
import { syncStateFlows } from './sync-state.mjs';
import { oneNameFlows } from './one-name.mjs';
import { iosBarFlows } from './ios-bar.mjs';
import { headerFoldFlows } from './header-fold.mjs';
import { toolsOfferFlows } from './tools-offer.mjs';
import { encryptedDataFlows } from './encrypted-data.mjs';
import { externalLinksFlows } from './external-links.mjs';
import { diveRenumberFlows } from './dive-renumber.mjs';
import { downloadFlows } from './download-flow.mjs';
import { diveMediaFlows } from './dive-media.mjs';
import { desktopEquipmentFlows } from './desktop-equipment.mjs';
import { benthicImportFlows } from './benthic-import-flow.mjs';
import { desktopListHeaderFlows } from './desktop-list-header.mjs';
import { desktopHeaderFlows } from './desktop-header.mjs';
import { desktopSiteCardFlows } from './desktop-site-card.mjs';
import { ratingStarsFlows } from './rating-stars.mjs';
import { bottomDialogFlows } from './bottom-dialogs.mjs';
import { cylinderTypeFlows } from './cylinder-types.mjs';
import { cylinderTypeDeleteFlows } from './cylinder-type-delete.mjs';
import { accountMenuWidthFlows } from './account-menu-width.mjs';
import { statsPaneFlows } from './stats-pane.mjs';
import { profileTimesFlows } from './profile-times.mjs';
import { desktopSettingsFlows } from './desktop-settings.mjs';
import { segmentedFlows } from './segmented.mjs';
import { firstTapFlows } from './first-tap.mjs';
import { menuResetFlows, settingsBackFlows } from './menu-reset.mjs';
import { newSiteWorldMapFlows } from './new-site-world-map.mjs';
import { siteEditRegionFlows } from './site-edit-region.mjs';
import { choiceMenuFlows } from './choice-menu.mjs';
import { dateFieldsFlows } from './date-fields.mjs';
import { tripsWideFlows } from './trips-wide.mjs';
import { profileMousePanFlows } from './profile-mouse-pan.mjs';
import { tripArrivalFlows, tripFreeFlows } from './trip-arrivals.mjs';
import { notedMergeFlows } from './noted-merge.mjs';
import { liveLanguageFlows } from './live-language.mjs';
import { pieceMockupsFlows } from './piece-mockups.mjs';
import { listsPaperFlows } from './lists-paper.mjs';
import { toolsHomeFlows } from './tools-home.mjs';
import { toolsPaneFlows } from './tools-pane.mjs';
import { desktopBestMixButtonFlows } from './tools-buttons.mjs';
import { desktopDetailFlows } from './desktop-detail.mjs';
import { desktopAccessFlows } from './desktop-access.mjs';
import { multiDiveFlows, desktopSkeletonFlows } from './multi-dive.mjs';
import { diveDetailTabsFlows } from './dive-detail-tabs.mjs';
import { tabletPanesFlows } from './tablet-panes.mjs';
import { ipadReadingFlows } from './ipad-reading.mjs';
import { diveSuitFlows } from './dive-suit.mjs';
import { weightSuggestionFlows } from './weight-suggestion.mjs';
import { equipmentColumnsFlows } from './equipment-columns.mjs';
import { plannerIpadFlows } from './planner-ipad.mjs';
import { computerDuplicateFlows } from './computer-duplicates.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.BC_E2E_PORT || 5541);
const args = new Set(process.argv.slice(2));
/** Run as a script (the flows), or imported for its harness (tests/visual/compare.mjs). */
const isMain = !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- What it needs -----------------------------------------------------------------------------------------------

function findFirst(candidates) {
  return candidates.find((p) => p && existsSync(p)) ?? '';
}
function findChrome() {
  const local = process.env.LOCALAPPDATA || '';
  const playwright = [path.join(local, 'ms-playwright'), path.join(process.env.HOME || '', '.cache', 'ms-playwright')]
    .filter(existsSync)
    .flatMap((d) => readdirSync(d).filter((n) => /^chromium-\d+$/.test(n)).map((n) => path.join(d, n, 'chrome-win', 'chrome.exe')));
  return findFirst([
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    ...playwright,
  ]);
}
function findHost() {
  const exe = process.platform === 'win32' ? '.exe' : '';
  return findFirst([
    process.env.BENTHIC_HOST,
    path.join(root, 'build/desktop/stage/bin', `benthic-host${exe}`),
    path.join(root, 'build/desktop/win-x64/bin', `benthic-host${exe}`),
    path.join(root, 'build/desktop/benthic-host'),
    'F:/projets/benthic/build/desktop/stage/bin/benthic-host.exe',
  ]);
}
const chromePath = findChrome();
const hostPath = findHost();
const stage = findFirst([process.env.BENTHIC_STAGE, path.join(root, 'build/desktop/stage'), 'F:/projets/benthic/build/desktop/stage']);
// BENTHIC_SAMPLE: another logbook to load (site/screenshots/store.mjs adds a dive to the sample one).
const sample = findFirst([process.env.BENTHIC_SAMPLE, path.join(root, 'core/sample/SampleLogbook.ssrf'), path.join(stage || '', 'SampleDivesV2.ssrf')]);
if (!chromePath || !hostPath || !sample) {
  console.log(`navigation e2e skipped: ${!chromePath ? 'no Chrome (set CHROME)' : !hostPath ? 'no core host (set BENTHIC_HOST)' : 'no sample log'}`);
  process.exit(2);
}

// --- Processes ---------------------------------------------------------------------------------------------------

const work = mkdtempSync(path.join(tmpdir(), 'bc-nav-'));
const home = path.join(work, 'home');
const temp = path.join(work, 'temp');
mkdirSync(home, { recursive: true });
mkdirSync(temp, { recursive: true });
/** @type {import('node:child_process').ChildProcess[]} */
const children = [];
function cleanup() {
  for (const c of children) {
    try {
      if (process.platform === 'win32' && c.pid) spawn('taskkill', ['/pid', String(c.pid), '/t', '/f'], { stdio: 'ignore' });
      else c.kill();
    } catch {}
  }
  if (!args.has('--keep')) setTimeout(() => { try { rmSync(work, { recursive: true, force: true }); } catch {} }, 1500);
}
process.on('exit', cleanup);
process.on('SIGINT', () => process.exit(130));

// The core's helper, one JSON object per line over stdio (desktop/bridge.cjs).
const host = spawn(hostPath, [], { stdio: ['pipe', 'pipe', 'ignore'] });
children.push(host);
const pending = new Map();
let nextId = 1;
createInterface({ input: host.stdout }).on('line', (line) => {
  try {
    const m = JSON.parse(line);
    const p = m.id && pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    if (m.error !== undefined) p.reject(new Error(m.error));
    else p.resolve(m.result);
  } catch {}
});
const core = (method, a) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  host.stdin.write(`${JSON.stringify({ id, method, args: a })}\n`);
});
await core('init', { home });
if (stage) await core('setXsltDir', { dir: path.join(stage, 'xslt') }).catch(() => {});
// A few dives with other buddies and guides: the people fields then list several values (the tallest suggestion list).
const seeded = path.join(work, 'sample-people.ssrf');
if (args.has('--delete-only')) {
  const generated = spawnSync(process.execPath, [path.join(root, 'tools/perf/gen-logbook.mjs'), '1200', seeded, '1', '60', '30'], { encoding: 'utf8' });
  if (generated.status !== 0) throw new Error(`Generating the test logbook: ${generated.stderr}`);
} else {
  let n = 0;
  const names = ['Bea', 'Cal', 'Dan', 'Eli', 'Fay', 'Gus'];
  writeFileSync(
    seeded,
    readFileSync(sample, 'utf8').replace(/<buddy>Alex<\/buddy>/g, (m) => (n < names.length ? `<buddy>${names[n]}</buddy>
  <divemaster>${names[n++]} Guide</divemaster>` : m)),
  );
}
await core('importFile', { source: seeded, repo: `${path.join(home, 'carnet')}[main]` });

// The desktop's media folder (desktop/media.cjs) for the dive photos and videos, and a small file server standing for
// the app://media/ address of the desktop app (the page asks the stand-in bridge's `mediaUrl`).
const mediaFolder = createRequire(import.meta.url)('../../desktop/media.cjs').createMedia({ userData: home, tempDir: temp });
const mediaServer = http.createServer((req, res) => {
  const file = mediaFolder.fileFor((req.url ?? '').slice(1).split('?')[0]);
  if (!file) {
    res.statusCode = 404;
    res.end();
    return;
  }
  res.setHeader('Content-Type', new URL(req.url, 'http://x').searchParams.get('type') || 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((resolve) => mediaServer.listen(PORT + 2000, '127.0.0.1', resolve));
children.push({ kill: () => mediaServer.close() });

// A fake divelogs.de on this machine (tests/e2e/fake-divelogs.mjs): the build under test is pointed at it, never at the real service.
mkdirSync(path.join(temp, 'share'), { recursive: true });
const divelogs = await startFakeDivelogs(PORT + 1000);
children.push({ kill: () => divelogs.close() });

// The app's development server. Its dependency cache is its own, one per port (BC_E2E_CACHE, if set, is the start of its
// name): the shards of navigation-parallel.mjs, other checkouts and the everyday development server share app/node_modules
// (a worktree's is a junction), and a server re-optimising into a shared cache broke the pages of the others in the middle
// of a run (« Failed to fetch dynamically imported module », 6 December 2026). The plugin is this checkout's (BC_PLUGIN_DIR).
const viteCache = process.env.BC_E2E_CACHE ? `${process.env.BC_E2E_CACHE}-${PORT}` : path.join(tmpdir(), `bc-e2e-vite-${PORT}`);
const vite = spawn(process.execPath, [path.join(root, 'app/node_modules/vite/bin/vite.js'), '--config', 'vite.e2e.config.js'], {
  cwd: path.join(root, 'app'),
  env: {
    ...process.env,
    BC_E2E_PORT: String(PORT),
    BC_E2E_CACHE: viteCache,
    BC_PLUGIN_DIR: process.env.BC_PLUGIN_DIR || path.join(root, 'plugins/benthic-core'),
    VITE_DIVELOGS_URL: divelogs.url,
    VITE_SERVER_URL: 'http://127.0.0.1:9',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
children.push(vite);
let viteOut = '';
vite.stdout.on('data', (d) => (viteOut += d));
vite.stderr.on('data', (d) => (viteOut += d));
const viteUp = () => /127\.0\.0\.1:\S*\d+/.test(viteOut.replace(/\[[0-9;]*m/g, ''));
for (let i = 0; i < 150 && !viteUp(); i++) await sleep(200);
if (!viteUp()) {
  console.log('the development server did not start:\n' + viteOut);
  process.exit(1);
}

// Chrome, headless, with a remote debugging port it picks itself.
const profile = path.join(work, 'chrome');
// Every tab runs as a foreground one: a tab left behind by a newer one was throttled as a background page, did not read the
// responses it had asked for (the web font), and kept its connections to the development server busy; past six such tabs
// (Chrome's limit per host) a new tab never got its first file (6 December 2026).
// BC_CHROME_GL=1 (site/screenshots/appstore.mjs): WebGL through SwiftShader, so that the pictures show the maps.
const gl = process.env.BC_CHROME_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--disable-gpu'];
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', ...gl, '--hide-scrollbars', '--mute-audio', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=IntensiveWakeUpThrottling', 'about:blank'], { stdio: 'ignore' });
children.push(chrome);
let wsBase = '';
for (let i = 0; i < 100 && !wsBase; i++) {
  await sleep(200);
  try {
    const [port] = readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n');
    wsBase = `http://127.0.0.1:${port}`;
  } catch {}
}
if (!wsBase) {
  console.log('Chrome did not start');
  process.exit(1);
}

// --- A page driven through the DevTools protocol ---------------------------------------------------------------

class Tab {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.waiting = new Map();
    this.logs = [];
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.waiting.has(m.id)) {
        const w = this.waiting.get(m.id);
        this.waiting.delete(m.id);
        if (m.error) w.reject(new Error(m.error.message));
        else w.resolve(m.result);
      } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.logs.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      } else if (m.method === 'Runtime.exceptionThrown') {
        this.logs.push(`exception: ${m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text}`);
      } else if (m.method === 'Runtime.bindingCalled') {
        this.onBinding?.(m.params.name, m.params.payload);
      } else {
        if (this.pending && m.method === 'Network.requestWillBeSent') this.pending.set(m.params.requestId, m.params.request.url);
        if (this.pending && (m.method === 'Network.loadingFinished' || m.method === 'Network.loadingFailed')) this.pending.delete(m.params.requestId);
        this.onEvent?.(m);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  /** Runs `fn(...args)` in the page; resolves with its (JSON) value. */
  async run(fn, ...fnArgs) {
    const expression = `(${fn.toString()})(...${JSON.stringify(fnArgs)})`;
    // « Promise was collected » is a protocol error, not an exception of the page: the page was reloaded or navigated while the
    // evaluation awaited, and its promise went with the old page (the test's own Page.reload, the app's reload after a language
    // change, or the development server reloading after it optimised a dependency it had not met; the summary at the end lists those).
    const reloaded = (/** @type {unknown} */ text) => /Promise was collected|Execution context was destroyed|Cannot find context/.test(String(text));
    /** @type {any} */
    let r;
    try {
      r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    } catch (e) {
      if (reloaded(/** @type {Error} */ (e).message)) throw new Error(`the page was reloaded during an awaited evaluation (${/** @type {Error} */ (e).message})`);
      throw e;
    }
    if (r.exceptionDetails) {
      const text = r.exceptionDetails.exception?.description ?? r.exceptionDetails.text;
      throw new Error(reloaded(text) ? `the page was reloaded during an awaited evaluation (${text})` : text);
    }
    return r.result.value;
  }
  async touch(type, x, y) {
    await this.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  }
  /** A tap at the centre of the first visible element that `find` returns the box of. */
  async tapAt(x, y) {
    await this.touch('touchStart', x, y);
    await sleep(30);
    await this.touch('touchEnd', x, y);
  }
  async swipe(x0, x1, y, steps = 8) {
    await this.touch('touchStart', x0, y);
    for (let i = 1; i <= steps; i++) {
      await this.touch('touchMove', x0 + ((x1 - x0) * i) / steps, y);
      await sleep(16);
    }
    await this.touch('touchEnd', x1, y);
  }
}

/**
 * The tabs this process opened. A flow lets go of a tab by closing its socket (tab.ws.close()), which leaves the page running in
 * Chrome; those pages are closed when the next tab opens. Kept open, each held its connections to the development server, and
 * past six pages (Chrome's limit per host) a new tab never loaded: it stayed on about:blank (6 December 2026).
 * @type {Tab[]}
 */
const opened = [];
/** A blank page of the same Chrome, driven through the DevTools protocol: no app, no stand-in bridge. */
async function blankTab() {
  for (const old of opened.splice(0)) {
    if (old.ws.readyState === WebSocket.OPEN || old.ws.readyState === WebSocket.CONNECTING) opened.push(old);
    else await fetch(`${wsBase}/json/close/${old.targetId}`).catch(() => {});
  }
  const target = await (await fetch(`${wsBase}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const tab = new Tab(ws);
  tab.targetId = target.id;
  opened.push(tab);
  await tab.send('Runtime.enable');
  if (process.env.BC_NET_DEBUG) {
    tab.pending = new Map();
    await tab.send('Network.enable');
  }
  await tab.send('Page.enable');
  return tab;
}

/**
 * Navigates a new tab and waits for the page to be committed. Now and then Chrome kept a fresh tab on about:blank: the
 * Page.navigate was taken (or never answered) and nothing loaded, the renderer idle, for as long as the flow waited (seen
 * on 6 December 2026; a second Page.navigate loaded the page at once). The navigation is asked again when the history
 * still holds only about:blank after 10 s.
 * @param {Tab} tab @param {string} url
 */
async function navigateTab(tab, url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    // « Not attached to an active page »: the page is changing process for the navigation; the history is read again below.
    await Promise.race([tab.send('Page.navigate', { url }).catch(() => null), sleep(10000)]);
    for (let i = 0; i < 50; i++) {
      const history = await Promise.race([tab.send('Page.getNavigationHistory').catch(() => null), sleep(1000).then(() => null)]);
      if (history && history.entries[history.currentIndex]?.url !== 'about:blank') return;
      await sleep(200);
    }
    console.log(`  (the tab stayed on about:blank: navigating again, attempt ${attempt + 2})`);
  }
}

/** `opts`: `scale` (device pixel ratio, 2 by default), `platform` (the desktop bridge's, win32 by default), `query` (more of the address, « profile-window »), `plus` (a Benthic+ account from the first screen), `theme` (md or ios; else BC_THEME), `mouse` (a desktop computer: no touch, a desktop browser's user agent, as in Electron), `reducedMotion` (« Remove animations »), `throttle` (a slower processor; else BC_THROTTLE). */
async function openTab(width, height, mobile, welcome = false, desktop = false, opts = {}) {
  const tab = await blankTab();
  await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: opts.scale ?? 2, mobile });
  // Every tab acts as the focused one: a tab opened beside others had no focus, so the desktop site card (which opens on
  // focus) measured 0 px and a focused field read unfocused, at random (--site-card-only, 30 November 2026).
  await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // A tab behind the others is hidden: its animation frames stop, and what the app measures after a frame (the band summary's
  // wrapped lines) is never measured.
  await tab.send('Page.bringToFront');
  const throttle = Number(opts.throttle || process.env.BC_THROTTLE || 0);
  if (throttle) await tab.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  if (opts.reducedMotion) await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  if (opts.mouse) await tab.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Benthic/0.15.0 Chrome/138.0 Electron/37.0 Safari/537.36', platform: 'MacIntel' });
  else {
    await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await tab.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' });
  }
  // The stand-in of the desktop bridge: the core through this process, files in the work folder, nothing else.
  await tab.send('Runtime.addBinding', { name: '__bcCall' });
  tab.onBinding = async (name, payload) => {
    if (name !== '__bcCall') return;
    const { token, kind, method, a } = JSON.parse(payload);
    let reply;
    try {
      // The sample logbook has no cloud account: the host answers « Cloud account not configured » to the cached cloud read
      // the app makes at start, and the error report sheet (task #102) opens over the page and takes the taps. The stand-in
      // answers « nothing cached » instead, as the app's own start does without an account.
      if (kind === 'core' && method === 'cloudListCachedDives') reply = { ok: true, v: '' };
      else if (kind === 'media') reply = { ok: true, v: await mediaFolder.call(method, a) };
      // A host older than the app (BENTHIC_HOST pointing at an earlier build) answers « unknown action added » to the cylinder
      // types the app gives it at start, and the error report that follows takes the first Back of every flow. That one call is
      // answered with an empty list then; a host that knows the action is used as it is.
      else if (kind === 'core' && method === 'cylinderTypes' && a?.action === 'added') {
        reply = await core(method, a).then((v) => ({ ok: true, v }), (e) => (/unknown action/.test(String(e?.message ?? e)) ? { ok: true, v: JSON.stringify({ types: [] }) } : Promise.reject(e)));
        // The same for the stable dive ids of a Benthic+ account (« Unknown method benthicIds »): an audit with nothing to assign.
      } else if (kind === 'core' && method === 'benthicIds') {
        reply = await core(method, a).then((v) => ({ ok: true, v }), (e) => (/unknown (action|method)/i.test(String(e?.message ?? e)) ? { ok: true, v: '[]' } : Promise.reject(e)));
      } else if (kind === 'core') reply = { ok: true, v: await core(method, a) };
      else if (method === 'writeFile') {
        const p = path.join(temp, a.area, path.basename(a.name));
        mkdirSync(path.dirname(p), { recursive: true });
        writeFileSync(p, Buffer.from(a.base64, 'base64'));
        reply = { ok: true, v: { path: p } };
      } else if (method === 'appendFile') {
        // The next piece of a big file staged for an import (desktop/bridge.cjs appends it the same way).
        appendFileSync(a.path, Buffer.from(a.base64, 'base64'));
        reply = { ok: true, v: true };
      } else if (method === 'exists') reply = { ok: true, v: existsSync(a.path) };
      // The export read back as text (the divelogs.de upload): what desktop/bridge.cjs answers.
      else if (method === 'readChunk') {
        const buffer = readFileSync(a.path);
        reply = { ok: true, v: { data: buffer.subarray(a.offset || 0, (a.offset || 0) + (a.length || 0)).toString('base64'), size: buffer.length } };
      } else if (method === 'readFile') reply = { ok: true, v: readFileSync(a.path).toString('base64') };
      else if (method === 'remove') reply = { ok: true, v: (rmSync(a.path, { force: true }), true) };
      else if (method === 'readDevEnv') reply = { ok: true, v: '' };
      else reply = { ok: true, v: null };
    } catch (e) {
      reply = { ok: false, e: String(e.message) };
    }
    tab.run((t, r) => window.__bcAnswer(t, r), token, reply).catch(() => {});
  };
  await tab.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(${function (home, temp, stage, welcome, mediaPort, plus, access, platform) {
      // The flows find the plugin's module among the page's resource timings (performance.getEntriesByType('resource')). The
      // development server serves each module as its own file and the buffer keeps 250 entries by default: on a page that had
      // loaded more, the plugin's entry was dropped and the import read « undefined » (weight suggestion on the iPad, 6 December 2026).
      performance.setResourceTimingBufferSize(100000);
      // The very first start (no value) shows the first launch; otherwise the logbook.
      if (welcome) {
        localStorage.removeItem('CapacitorStorage.bc.welcomeBeta');
        localStorage.removeItem('CapacitorStorage.bc.welcome');
        // A new install: the free version's terms not accepted yet (task 2026-12-09-565).
        localStorage.removeItem('CapacitorStorage.bc.freeTerms.accepted');
      } else {
        localStorage.setItem('CapacitorStorage.bc.welcomeBeta', 'done');
        localStorage.setItem('CapacitorStorage.bc.welcome', 'done');
      }
      // The hardware Back flow ends on App.minimizeApp, which a browser does not implement: that error is queued as a report
      // (task #102) and would be offered over the next tab. Each tab starts with no report waiting.
      localStorage.removeItem('CapacitorStorage.bc.errorReports');
      // A cold start of a Benthic+ account (opts.plus): the session of the server and the remembered answer exist before the
      // page loads, so the Profil section is there from the first screen (what hot-switching with __benthicPlusAccount never does).
      if (plus) {
        localStorage.setItem('__bcTestCredential.server', JSON.stringify({ email: 'diver@benthic.test', repositoryUrl: '', branch: '' }));
        localStorage.setItem('CapacitorStorage.bc.benthicPlusSubscribed', '1');
      }
      // The right to the desktop app (opts.access, task 2026-11-27-414): what the device remembers of its last check, and its session.
      if (access) {
        const keep = (name, value) => (value === undefined ? undefined : localStorage.setItem(`CapacitorStorage.bc.${name}`, String(value)));
        for (const k of ['desktopAccessCheckedAt', 'desktopAccessGranted', 'desktopAccessEndedOn', 'desktopAccessSeenAt', 'desktopPlan', 'desktopPlanEndsOn', 'desktopPlanStore', 'desktopDataDeletedOn']) localStorage.removeItem(`CapacitorStorage.bc.${k}`);
        if (access.signedIn) localStorage.setItem('__bcTestCredential.server', JSON.stringify({ email: 'diver@benthic.test', repositoryUrl: '', branch: '' }));
        else localStorage.removeItem('__bcTestCredential.server');
        if (access.granted !== undefined) keep('desktopAccessGranted', access.granted ? '1' : '0');
        if (access.daysAgo !== undefined) keep('desktopAccessCheckedAt', Date.now() - access.daysAgo * 86400000);
        keep('desktopAccessEndedOn', access.endedOn);
        // The plan the last check named (task 2026-12-03-483): Benthic Desktop or Benthic+, its end day, its store, when ended data goes.
        keep('desktopPlan', access.plan);
        keep('desktopPlanEndsOn', access.planEndsOn);
        keep('desktopPlanStore', access.store);
        keep('desktopDataDeletedOn', access.dataDeletedOn);
      }
      const answers = new Map();
      let n = 0;
      window.__bcAnswer = (token, reply) => answers.get(token)?.(reply);
      const call = (kind, method, a) => new Promise((resolve, reject) => {
        const token = ++n;
        answers.set(token, (r) => (answers.delete(token), r.ok ? resolve(r.v) : reject(new Error(r.e))));
        window.__bcCall(JSON.stringify({ token, kind, method, a }));
      });
      window.benthicDesktop = {
        platform,
        logbook: access && access.noLogbook ? null : { id: 'main', kind: 'main', name: '', location: '' },
        paths: { userData: home, temp, resourcesDir: stage, xsltDir: `${stage}/xslt`, caFile: `${temp}/ca.pem` },
        core: (m, a) => call('core', m, a),
        onCoreEvent: () => () => {},
        // The secure storage of the bridge (safeStorage in the real app): kept for the page, so that the data key written
        // when a sensitive item is first sealed is found again (the app never makes a second key over sealed data).
        // Kept in the page storage (not in memory): the flows reload the page, and IndexedDB, which holds the sealed items, stays.
        credentials: (() => {
          const key = (kind) => `__bcTestCredential.${kind}`;
          return {
            get: async (kind) => JSON.parse(localStorage.getItem(key(kind)) ?? "null"),
            set: async (kind, value) => localStorage.setItem(key(kind), JSON.stringify(value)),
            clear: async (kind) => localStorage.removeItem(key(kind)),
          };
        })(),
        // The recent logbooks (the desktop layout reads them at start): none, as on a first run. `rename` is called at start once a logbook has a name (after a .benthic import); without it the boot threw.
        logbooks: { recent: async () => [], exists: async () => ({}), forget: async () => [], clearRecent: async () => [], rename: async () => null },
        fs: new Proxy({}, { get: (_, op) => (o) => call('fs', op, o) }),
        media: { call: (op, o) => call('media', op, o) },
        mediaUrl: (hash, mime) => `http://127.0.0.1:${mediaPort}/${hash}?type=${encodeURIComponent(mime || '')}`,
      };
    }})(${JSON.stringify(home)}, ${JSON.stringify(temp)}, ${JSON.stringify(stage || path.dirname(sample))}, ${JSON.stringify(welcome)}, ${PORT + 2000}, ${JSON.stringify(!!opts.plus)}, ${JSON.stringify(opts.access ?? null)}, ${JSON.stringify(opts.platform ?? 'win32')})`,
  });
  // A flow's own script, run before the app's (tests/e2e/first-tap.mjs holds back the browser's clicks with it).
  if (opts.initScript) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: opts.initScript });
  await navigateTab(tab, `http://127.0.0.1:${PORT}/?theme=${opts.theme || process.env.BC_THEME || 'md'}${desktop ? '&desktop=1' : ''}${opts.access ? '&access=1' : ''}${opts.query ? `&${opts.query}` : ''}`);
  // The app is up when its first screen shows: the first launch, the logbook's rows (a phone or a tablet) or the desktop's
  // table. Up to a minute: a page is slow to start when the shards of navigation-parallel.mjs share the processor, and a flow
  // that went on with a page not started read « undefined » for the plugin's module or for Framework7. The desktop's sign-in
  // screens (`access`) and its other windows (`query`) have neither: they keep the earlier 20 s.
  const up = () => tab.run((w) => !!document.querySelector(w ? '.bc-welcome.modal-in .bc-first-launch, .bc-welcome.modal-in' : 'a[href^="/dives/"], .bc-desktop-logbook--row'), welcome).catch(() => false);
  const startBy = Date.now() + (desktop && (opts.access || opts.query) ? 20000 : 60000);
  while (Date.now() < startBy) {
    await sleep(200);
    if (await up()) break;
  }
  // An empty #app at the end: the boot's dynamic import failed (« Failed to fetch dynamically imported module », seen under the
  // load of several runs on one machine) and nothing retries it; the flows then read « undefined » for Framework7. One reload.
  if (!desktop && !opts.access && !opts.query && !(await up()) && (await tab.run(() => document.getElementById('app')?.childElementCount === 0).catch(() => false))) {
    console.log('  (the app did not start in the tab: reloading it once)');
    await tab.send('Page.reload', {}).catch(() => null);
    for (const end = Date.now() + 60000; Date.now() < end && !(await up()); ) await sleep(200);
  }
  if (process.env.BC_NET_DEBUG) for (const t of opened) if (t.pending?.size) console.log('NETDEBUG', t.targetId, t.ws.readyState, [...t.pending.values()].join(' '));
  await sleep(500);
  return tab;
}

/** A tab whose account has Benthic+: the Profil section exists (task 2026-11-23-347), the profile flows open its pages. */
async function openPlusTab(...a) {
  const tab = await openTab(...a);
  await makePlus(tab);
  return tab;
}
/** The account of a tab has Benthic+ (again after a reload). */
async function makePlus(tab) {
  // The development hook comes with the app's modules: on a slow start they were not all loaded when openTab gave up waiting.
  await waitIn(tab, () => typeof window.__benthicPlusAccount === 'function', null, 30000);
  await tab.run(() => window.__benthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' }));
  await sleep(1200);
}
/**
 * Polls the page until `check(arg)` is true (or `ms` have passed), then lets the frame settle. A fixed sleep after opening a
 * page is too short when the development server compiles that page for the first time, and more so when the shards of
 * navigation-parallel.mjs share the processor: the check read the page under it.
 * @returns {Promise<boolean>} whether the check passed
 */
async function waitIn(tab, check, arg, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await tab.run(check, arg).catch(() => false)) {
      await sleep(150);
      return true;
    }
    await sleep(100);
  }
  return false;
}
/**
 * Waits for every view to be at rest: no page change running, every router open. The router guard drops a navigation asked
 * while a Back still runs, once the page it was asked from has gone (lib/router-guard.js): a flow that opened the next page
 * a fixed time after a Back lost that page when the Back took longer (the iPhone's /about read the page under it).
 */
function atRest(tab, ms = 6000) {
  return waitIn(tab, () => {
    const routers = [...document.querySelectorAll('.view')].map((v) => /** @type {any} */ (v).f7View?.router).filter(Boolean);
    return routers.every((r) => r.allowPageChange !== false && !r.bcLocks) && !document.querySelector('.view[class*="router-transition"], .bc-pushing, .bc-push-settle');
  }, null, ms);
}

// --- The invariants ----------------------------------------------------------------------------------------------

/** Read in the page: the state of the view on screen. */
function readStack() {
  const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main');
  const router = view?.f7View?.router;
  const pages = [...view.querySelectorAll(':scope > .page')].map((p) => ({
    cls: p.className,
    route: p.f7Page?.route?.url ?? '',
    transform: getComputedStyle(p).transform,
  }));
  return {
    view: view.className,
    current: router?.currentRoute?.url ?? '',
    history: router?.history ?? [],
    allow: router?.allowPageChange,
    locks: router?.bcLocks ?? 0,
    pages,
  };
}

const failures = [];
let checks = 0;

/**
 * Waits for the transitions to be over, then checks the stack. With `setup`, the step only prepares the next one (a page
 * opened, a Back on the way): it waits and checks as well, and reports a fault, but counts for nothing when it passes.
 * @param {Tab} tab @param {string} label @param {{ split?: boolean, route?: string|RegExp, setup?: boolean }} [o]
 */
async function settled(tab, label, o = {}) {
  let stack;
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    stack = await tab.run(readStack);
    // A swipe that follows the finger holds the router until its release animation has ended (lib/router-guard.js).
    if (!/router-transition|bc-pushing|bc-push-settle/.test(stack.view) && stack.allow !== false && !stack.locks) break;
  }
  const problems = [];
  if (stack.locks) problems.push(`the router is still held (${stack.locks})`);
  const cur = stack.pages.filter((p) => /\bpage-current\b/.test(p.cls));
  if (/router-transition|bc-pushing|bc-push-settle/.test(stack.view)) problems.push(`the view keeps ${stack.view.replace(/view\s+|tab\S*\s*/g, '').trim()}`);
  if (!o.split && cur.length !== 1) problems.push(`${cur.length} current pages`);
  if (o.split && (cur.length < 1 || cur.length > 2)) problems.push(`${cur.length} current pages (list and detail)`);
  const top = cur[cur.length - 1];
  const route = (u) => u.replace(/\?.*$/, '');
  if (top && route(top.route) !== route(stack.current)) problems.push(`the current page is ${top.route}, the router says ${stack.current}`);
  const last = stack.history[stack.history.length - 1] ?? '';
  if (route(last) !== route(stack.current)) problems.push(`the history ends on ${last}, the router says ${stack.current}`);
  for (const p of stack.pages) {
    if (/\bpage-next\b/.test(p.cls)) problems.push(`${p.route} waits as page-next`);
    if (/\bpage-current\b/.test(p.cls) && p.transform !== 'none') problems.push(`the current page ${p.route} keeps a transform`);
    if (/bc-push-from/.test(p.cls)) problems.push(`${p.route} keeps bc-push-from`);
  }
  if (o.route && !(o.route instanceof RegExp ? o.route.test(stack.current) : route(stack.current) === o.route)) problems.push(`expected ${o.route}, on ${stack.current}`);
  if (!o.setup || problems.length) checks++;
  if (problems.length) {
    failures.push({ label, problems, stack });
    console.log(`  FAIL ${label}: ${problems.join('; ')}`);
  } else if (!o.setup) console.log(`  ok   ${label}`);
}

// --- Actions -----------------------------------------------------------------------------------------------------

/** The page-current's elements as boxes, found by a test run in the page. */
const boxOf = (tab, finder, ...a) => tab.run(finder, ...a);

/**
 * Taps the first element whose text or label matches. It waits for the element up to `ms`: a page or a card that the
 * development server compiles on first use, or that loads its data, came a moment after a fixed sleep, and more so under the
 * load of navigation-parallel.mjs. @param {Tab} tab @param {string} pattern @param {string} [scope] @param {number} [ms]
 */
async function tapText(tab, pattern, scope = '.page-current', ms = 4000) {
  const end = Date.now() + ms;
  let box = await findText(tab, pattern, scope);
  while (!box && Date.now() < end) {
    await sleep(150);
    box = await findText(tab, pattern, scope);
  }
  if (!box) throw new Error(`nothing to tap for /${pattern}/ in ${scope}`);
  await tab.tapAt(box.x, box.y);
}
/** The centre of the first visible element whose text or label matches, or null. @param {Tab} tab @param {string} pattern @param {string} scope */
function findText(tab, pattern, scope) {
  return boxOf(
    tab,
    (pattern, scope) => {
      const re = new RegExp(pattern);
      const roots = [...document.querySelectorAll(scope)].filter((r) => r.getClientRects().length);
      for (const rootEl of roots) {
        for (const el of rootEl.querySelectorAll('a, button, [role=button], li, .tab-link')) {
          if (!re.test((el.getAttribute('aria-label') || '').trim()) && !re.test(el.textContent.trim())) continue;
          const r = el.getBoundingClientRect();
          if (r.width && r.height && r.bottom > 0 && r.top < innerHeight) return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }
      }
      return null;
    },
    pattern,
    scope,
  );
}
/** Taps Back until the logbook shows (at most four times); each state met is checked. */
async function toLogbook(tab, label) {
  for (let i = 0; i < 4 && (await tab.run(readStack)).current.replace(/\?.*$/, '') !== '/'; i++) {
    await tapBack(tab).catch(() => {});
    await settled(tab, `${label}: Back ${i + 1}`, { setup: true });
  }
  await settled(tab, `${label}: logbook`, { route: '/' });
}
const tapBack = (tab) => tapText(tab, '^\\s*(Retour|Back)|Retour au carnet|detail.back|icon-back', '.page-current .navbar, .page-current');
const tapDive = async (tab) => {
  const box = await tab.run(() => {
    const a = document.querySelector('.page-current a[href^="/dives/"], .page-master a[href^="/dives/"]');
    const r = a?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 30) } : null;
  });
  if (!box) throw new Error('no dive row');
  await tab.tapAt(box.x, box.y);
};
/**
 * Opens « Modifier la plongée » (route `/dives/:id/edit`) from the dive shown. The detail has no « Modifier » button any more (tasks
 * 2026-11-24-382, 386 and 387: every field is edited in place); the page stays, as the router's second page that the flows below walk through.
 */
const openEditPage = async (tab) => {
  await tab.run(() => {
    const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main');
    const router = view.f7View.router;
    router.navigate(`${router.currentRoute.url.split('?')[0]}/edit`);
    return 1;
  });
  await sleep(150);
};
/** The Android Back key: the app's listener of the Capacitor App plugin, as the native side calls it. */
const hardwareBack = async (tab) => {
  await tab.run(() => window.dispatchEvent(new Event('bc:back')));
  await sleep(60);
};

/** With BC_SHOTS=<folder>: a screenshot of the page, for a visual check against the mock-ups. */
async function shot(tab, name) {
  const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
  mkdirSync(process.env.BC_SHOTS, { recursive: true });
  writeFileSync(path.join(process.env.BC_SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
}

// --- Flows -------------------------------------------------------------------------------------------------------

async function phoneFlows() {
  console.log('Phone, 390x844, Material look');
  let tab = await openTab(390, 844, true);
  await settled(tab, 'logbook at start', { route: '/' });

  // Task 2026-12-18-622: no floating toolbar; the selection's ⋮ follows the count in the selection header, above the bottom bar.
  console.log(' selection ⋮ in the header, no floating toolbar');
  for (const demo of [false, true]) {
    await tab.run((on) => document.documentElement.classList.toggle('bc-demo-bottom-on', on), demo);
    const row = await tab.run(() => {
      const r = document.querySelector('.page-current a.bc-dive-row--link')?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 30) } : null;
    });
    if (!row) throw new Error('no dive row');
    await tab.touch('touchStart', row.x, row.y);
    await sleep(900);
    await tab.touch('touchEnd', row.x, row.y);
    await sleep(900);
    if (process.env.BC_SHOTS) await shot(tab, `selection-menu${demo ? '-demo' : ''}`);
    const g = await tab.run(() => {
      const m = document.querySelector('.bc-logbook--selection-bar .bc-logbook--selection-more')?.getBoundingClientRect();
      const c = document.querySelector('.bc-logbook--selection-bar .bc-logbook--selection-count')?.getBoundingClientRect();
      const b = document.querySelector('.bc-navigation-bar')?.getBoundingClientRect();
      return { more: m && m.width ? m.bottom : null, after: !!(m && c && m.left >= c.right), bar: b ? b.top : null, floating: !!document.querySelector('.bc-floating-toolbar') };
    });
    checks++;
    if (g.more === null || g.bar === null || g.more > g.bar || !g.after || g.floating) failures.push({ label: `selection ⋮ (banner ${demo})`, problems: [`⋮ bottom ${g.more}, after the count ${g.after}, bottom bar top ${g.bar}, floating toolbar ${g.floating}`] });
    else console.log(`  ok   ⋮ after the count, bottom ${Math.round(g.more)} <= bar top ${Math.round(g.bar)} (banner ${demo})`);
    await hardwareBack(tab);
    await sleep(500);
  }
  await tab.run(() => document.documentElement.classList.remove('bc-demo-bottom-on'));
  await settled(tab, 'after the selection', { route: '/' });

  console.log(' logbook > dive > back');
  await tapDive(tab);
  await settled(tab, 'dive opened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await tapBack(tab);
  await settled(tab, 'back to the logbook', { route: '/' });

  console.log(' rapid double Back taps');
  await tapDive(tab);
  await settled(tab, 'dive opened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await tapBack(tab);
  await sleep(40);
  await tapBack(tab).catch(() => {});
  await settled(tab, 'after two Back taps', { route: '/' });

  console.log(' Back during the opening animation');
  await tapDive(tab);
  await sleep(80);
  await tapBack(tab).catch(() => {});
  await settled(tab, 'after Back during the opening');
  await toLogbook(tab, 'after Back during the opening');

  // Dive validation by signature (task 2026-11-19-309, point 2; Benthic+): « Faire signer » of the dive's Validations
  // section, the choice, the signature drawn with the finger, « Signer »; the dive shows the validation, the logbook marks
  // the dive, and the validation can be removed. The stack stays sound at every step. The dive's own edit and save are
  // in the flow below (« change a field »).
  console.log(' dive > validate by signature > Back');
  await tapDive(tab);
  await settled(tab, 'validation: dive opened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  const validated = (await tab.run(readStack)).current;
  await tab.run(() => window.__benthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' }));
  await sleep(800);
  // The Signatures card is in the Informations group of the dive's page: scrolled into view, as a finger would.
  await tab.run(() => (document.querySelector('.bc-dive-detail [data-card="signatures"]')?.scrollIntoView({ block: 'center' }), 1));
  await sleep(500);
  await tapText(tab, '^\\s*(Faire signer|Get it signed)\\s*$');
  await settled(tab, 'validation: choice opened', { route: /^\/validate(\?.*)?$/, setup: true });
  await tapText(tab, 'Signature sur cet écran|Signature on this screen');
  await sleep(300);
  await tab.run(() => {
    const field = document.querySelector('.page-current .bc-validate--fields input');
    field.value = 'Marc Gagnon';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const pad = await tab.run(() => {
    const r = document.querySelector('.page-current canvas.bc-signature-pad').getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  await tab.touch('touchStart', pad.x + pad.w * 0.2, pad.y + pad.h * 0.6);
  for (let i = 1; i <= 8; i++) {
    await tab.touch('touchMove', pad.x + pad.w * (0.2 + 0.075 * i), pad.y + pad.h * (0.6 - 0.3 * Math.sin(i / 2)));
    await sleep(16);
  }
  // The finger rests before it is lifted. Lifted while moving, the stroke ends as a fling, and the browser takes the tap
  // that follows within a moment for « stop the fling »: it sends the touch to « Signer » but no click (seen on
  // 19 November 2026: the page stayed on /validate because the button was never clicked, not because Back failed).
  await sleep(300);
  await tab.touch('touchEnd', pad.x + pad.w * 0.8, pad.y + pad.h * 0.5);
  await sleep(200);
  const enabled = await tab.run(() => ![...document.querySelectorAll('.page-current .navbar a')].some((a) => /Signer|Sign/.test(a.textContent) && a.classList.contains('disabled')));
  checks++;
  if (!enabled) failures.push({ label: 'validation: Signer enabled', problems: ['« Signer » stays disabled after a name and a signature'] });
  if (process.env.BC_SHOTS) await shot(tab, 'validation-signature');
  await tapText(tab, '^\\s*(Signer|Sign)\\s*$', '.page-current .navbar');
  for (let i = 0; i < 60 && (await tab.run(readStack)).current !== validated; i++) await sleep(100);
  await settled(tab, 'validation: back on the dive', { route: validated });
  const shown = await tab.run(() => ({
    text: document.querySelector('.bc-dive-detail [data-card="signatures"]')?.textContent ?? '',
    signature: !!document.querySelector('.bc-dive-detail .bc-dive-signatures--signature'),
  }));
  checks++;
  if (!/Marc Gagnon/.test(shown.text) || !shown.signature) failures.push({ label: 'validation: section', problems: ['the Signatures card shows "' + shown.text.slice(0, 80) + '", signature ' + shown.signature] });
  if (process.env.BC_SHOTS) await shot(tab, 'validation-detail');
  await tapBack(tab);
  await settled(tab, 'validation: back to the logbook', { route: '/' });
  const marked = await tab.run(() => !!document.querySelector('.page-current .bc-dive-row--validated'));
  checks++;
  if (!marked) failures.push({ label: 'validation: mark', problems: ['no mark on the validated dive in the logbook list'] });
  await tapDive(tab);
  await settled(tab, 'validation: dive reopened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await tab.run(() => (document.querySelector('.bc-dive-detail [data-card="signatures"]')?.scrollIntoView({ block: 'center' }), 1));
  await sleep(500);
  // The card's ✕ (71fb554b): an icon button named « Retirer la signature de … », no longer a « Retirer la validation » text button.
  await waitIn(tab, () => !!document.querySelector('.page-current .bc-dive-signatures--remove'));
  await tab.run(() => (/** @type {HTMLElement|null} */ (document.querySelector('.page-current .bc-dive-signatures--remove'))?.click(), 1));
  await sleep(500);
  await tapText(tab, '^\\s*(Retirer|Remove)\\s*$', '.dialog');
  await sleep(500);
  const gone = await tab.run(() => !document.querySelector('.bc-dive-detail .bc-dive-signatures--item'));
  checks++;
  if (!gone) failures.push({ label: 'validation: removed', problems: ['the validation is still listed after « Retirer »'] });
  await tapBack(tab);
  await settled(tab, 'validation: back after removing', { route: '/' });
  // The « Validation retirée » message covers the dive's toolbar: wait for it to go before the next flow.
  for (let i = 0; i < 100 && (await tab.run(() => !!document.querySelector('.toast'))); i++) await sleep(100);
  await sleep(300);
  // Back to a free, signed-out account: the flows below test the account sheet and the offer of that case.
  await tab.run(() => window.__benthicPlusAccount({ signedIn: false, subscribed: false }));
  await sleep(300);

  // The reported regression: a dive, Edit, a field changed, Save, then Back (arrow, Android Back key, edge swipe), with the
  // « Dive saved / Undo » message on screen. The stack must be sound, and Back again must reach the logbook.
  for (const how of ['arrow', 'hardware']) {
    console.log(` dive > edit > change a field > save > Back (${how})`);
    await tapDive(tab);
    await settled(tab, `${how}: dive opened`, { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
    const route = (await tab.run(readStack)).current;
    await openEditPage(tab);
    await settled(tab, `${how}: edit opened`, { route: /\/edit$/, setup: true });
    await tab.run(() => {
      const field = document.querySelector('.page-current textarea');
      field.value = `navigation test ${Date.now()}`;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await sleep(150);
    await tapText(tab, '^\s*(Enregistrer|Save)\s*$');
    for (let i = 0; i < 100 && (await tab.run(readStack)).current.endsWith('/edit'); i++) await sleep(100);
    await settled(tab, `${how}: after Save`, { route, setup: true });
    const toast = await tab.run(() => !!document.querySelector('.toast.bc-undo-toast'));
    checks++;
    if (!toast) failures.push({ label: `${how}: Undo message`, problems: ['no Undo message after the save'] });
    if (how === 'arrow') await tapBack(tab);
    else await hardwareBack(tab);
    await settled(tab, `${how}: back after Save`, { route: '/' });
    // Back must not have stacked anything: the logbook is the only page and its history holds one entry.
    const after = await tab.run(readStack);
    checks++;
    if (after.history.length !== 1) failures.push({ label: `${how}: history`, problems: [`history after Back is ${JSON.stringify(after.history)}`] });
    for (let i = 0; i < 100 && (await tab.run(() => !!document.querySelector('.toast'))); i++) await sleep(100);
    await sleep(300);
  }

  // Second reported regression: the account avatar's sheet, Réglages, then Back (arrow, Android Back key, edge swipe), then Back again.
  for (const how of ['arrow', 'hardware', 'edge swipe']) {
    console.log(` avatar sheet > Settings > Back (${how})`);
    await settled(tab, `${how}: logbook before the sheet`, { route: '/', setup: true });
    await tab.run(() => document.querySelector('.page-current .bc-account-avatar, .bc-account-avatar')?.click());
    await sleep(700);
    await tab.run(() => [...document.querySelectorAll('.bc-account-sheet a, .bc-account-sheet button')].find((el) => el.getAttribute('href') === '#settings' || el.getAttribute('data-row') === 'settings' || /^\s*(Réglages|Settings)\s*$/.test(el.textContent))?.click());
    await settled(tab, `${how}: Settings opened`, { route: '/settings/', setup: true });
    if (how === 'arrow') await tapBack(tab);
    else if (how === 'hardware') await hardwareBack(tab);
    else await tab.swipe(2, 330, 400);
    await settled(tab, `${how}: back from Settings`, { route: '/' });
    const after = await tab.run(readStack);
    checks++;
    if (after.history.length !== 1) failures.push({ label: `${how}: history`, problems: [`history after Back is ${JSON.stringify(after.history)}`] });
    const sheet = await tab.run(() => ({ hash: location.hash, open: !!document.querySelector('.sheet-modal.modal-in') }));
    checks++;
    if (sheet.hash || sheet.open) failures.push({ label: `${how}: sheet`, problems: [`after Back: hash "${sheet.hash}", sheet open ${sheet.open}`] });
    // The app still answers: a dive opens and Back returns to the logbook.
    await tapDive(tab);
    await settled(tab, `${how}: dive opens after Settings`, { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
    await tapBack(tab);
    await settled(tab, `${how}: Back again on the logbook`, { route: '/' });
    await sleep(300);
  }

  console.log(' edit > suggestion lists float above the following cards');
  await tapDive(tab);
  await settled(tab, 'dive opened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await openEditPage(tab);
  await settled(tab, 'edit opened', { route: /\/edit$/, setup: true });
  // Each field is brought to the bottom of the screen (little room below) and to the middle (the list passes over the
  // cards that follow).
  for (const [label, block] of [['^(Guide|Dive guide|Guides)', 'end'], ['^(Compagnons|Buddies|Buddy)', 'end'], ['^(Guide|Dive guide|Guides)', 'center'], ['^(Compagnons|Buddies|Buddy)', 'center']]) {
    const placed = await tab.run((label, block) => {
      const re = new RegExp(label, 'i');
      const l = [...document.querySelectorAll('.page-current .bc-chips-field--label')].find((x) => re.test(x.textContent.trim()));
      const input = l && document.getElementById(l.getAttribute('for'));
      if (!input) return false;
      input.scrollIntoView({ block });
      input.focus();
      return true;
    }, label, block);
    if (!placed) {
      checks++;
      failures.push({ label: `suggestions ${label} (${block})`, problems: ['field not found'] });
      console.log(`  FAIL suggestions ${label} (${block}): field not found`);
      continue;
    }
    // Focused and empty, the field lists the logbook's values (up to six): the tallest list it can show.
    await sleep(300);
    if (!(await tab.run(() => document.querySelectorAll('.page-current .bc-chips-field--proposals button').length > 1))) await tab.send('Input.insertText', { text: 'a' });
    await sleep(300);
    if (process.env.BC_SHOTS) await shot(tab, `suggestions-${label.replace(/\W/g, '')}-${process.env.BC_THEME === 'ios' ? 'ios' : 'android'}`);
    const res = await tab.run(() => {
      const ul = [...document.querySelectorAll('.page-current .bc-chips-field--proposals')].find((u) => u.getClientRects().length);
      if (!ul) return { problem: 'no open list' };
      const items = [...ul.querySelectorAll('button')];
      const bad = [];
      for (const b of items) {
        const r = b.getBoundingClientRect();
        const x = r.x + r.width / 2;
        // Both edges of the row, not only its centre: a card's clipping cuts the lower part.
        for (const y of [r.top + 4, r.top + r.height / 2, r.bottom - 4]) {
          if (y < 0 || y > innerHeight) bad.push(`${b.textContent.trim()} is off screen (y=${Math.round(y)})`);
          else if (!b.contains(document.elementFromPoint(x, y))) bad.push(`${b.textContent.trim()} is covered at y=${Math.round(y)} by ${document.elementFromPoint(x, y)?.className || '?'}`);
        }
      }
      const ir = document.activeElement?.getBoundingClientRect();
      return { n: items.length, bad, at: `${document.activeElement?.id} input y=${Math.round(ir?.top ?? -1)} list y=${Math.round(ul.getBoundingClientRect().top)}-${Math.round(ul.getBoundingClientRect().bottom)}` };
    });
    if (res.problem || res.bad.length || !res.n) {
      failures.push({ label: `suggestions ${label} (${block})`, problems: [res.problem ?? (res.bad.join('; ') || 'empty list')] });
      console.log(`  FAIL suggestions ${label} (${block}): ${res.problem ?? res.bad.join('; ')}`);
    } else console.log(`  ok   suggestions ${label} (${block}): ${res.n} rows on top (${res.at})`);
    await tab.run(() => document.activeElement?.blur());
    await sleep(300);
  }
  // Leave without saving: the dive stays as it was for the next flows.
  await tapBack(tab);
  await sleep(500);
  // Typed text asks first; a field only focused does not.
  await tapText(tab, '^(Quitter|Leave)$', '.bc-leave-guard--dialog').catch(() => {});
  await settled(tab, 'after leaving the edit page', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await toLogbook(tab, 'after the suggestions check');

  console.log(' quick entry after a download (Complete the dive)');
  // The phone is at a known site: the nearest site is preselected and named.
  const here = JSON.parse(await core('siteQuery', { kind: 'list', uuid: 0, lat: 0, lon: 0, a: 0, b: 0, text: '' })).find((x) => x.hasLocation !== false && (x.latUdeg || x.lonUdeg) && x.dives);
  if (here) {
    await tab.send('Emulation.setGeolocationOverride', { latitude: here.latUdeg / 1e6, longitude: here.lonUdeg / 1e6, accuracy: 5 });
    await tab.send('Browser.grantPermissions', { permissions: ['geolocation'] }).catch(() => {});
  }
  const quickRoute = await tab.run(() => {
    const view = document.querySelector('.view-main');
    const id = view?.querySelector('a[href^="/dives/"]')?.getAttribute('href')?.split('/')[2];
    view.f7View.router.navigate(`/dives/${id}/complete`);
    return `/dives/${id}/complete`;
  });
  await settled(tab, 'quick entry opened', { route: quickRoute, setup: true });
  for (let i = 0; i < 40 && here && !(await tab.run(() => !!document.querySelector('.bc-quick-entry [role=option][aria-selected=true]'))); i++) await sleep(200);
  if (process.env.BC_SHOTS) await shot(tab, `quick-entry-${process.env.BC_THEME === 'ios' ? 'ios' : 'android'}`);
  if (here) {
    const preselected = await tab.run(() => document.querySelector('.bc-quick-entry [role=option][aria-selected=true] .bc-quick-entry--nearest')?.textContent ?? '');
    checks++;
    if (!/\S/.test(preselected)) {
      failures.push({ label: 'quick entry: nearest site', problems: [`no preselected nearest site for ${here.name}`] });
      console.log('  FAIL quick entry: the nearest site is not preselected');
    } else console.log('  ok   quick entry: the nearest site is preselected');
  }
  const sawSite = await tab.run(() => !!document.querySelector('.bc-quick-entry [role=listbox]') && document.querySelectorAll('.bc-quick-entry [role=option]').length > 0);
  checks++;
  if (!sawSite) {
    failures.push({ label: 'quick entry: site list', problems: ['no site rows'] });
    console.log('  FAIL quick entry: the site list is empty');
  } else console.log('  ok   quick entry: the site list shows');
  await tapText(tab, '^\s*(Chercher un autre site|Search for another site)\s*$', '.bc-quick-entry');
  await settled(tab, 'quick entry > Choose a site', { route: '/sites/choose' });
  await tapBack(tab);
  await settled(tab, 'back to the quick entry', { route: quickRoute, setup: true });
  await tapText(tab, '^\s*(Enregistrer|Save)\s*$', '.bc-quick-entry');
  // Saving a site writes the log: the screen is left when the write is done.
  for (let i = 0; i < 50 && (await tab.run(() => /\/complete$/.test(document.querySelector('.view-main')?.f7View?.router?.currentRoute?.url ?? ''))); i++) await sleep(200);
  await settled(tab, 'quick entry saved', { route: '/' });
  if (here) {
    // The dive was saved with the preselected site (its uuid may be above 2^31: JSON integers are 64-bit in the core).
    // The route holds the dive's Benthic id: the core's id is read from the list.
    const quickParam = quickRoute.split('/')[2];
    const quickCoreId = await tab.run(async (param) => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      return logbook.dives.find((d) => d.benthicId === param || String(d.id) === param)?.id ?? 0;
    }, quickParam);
    const savedSite = JSON.parse(await core('getDive', { id: quickCoreId })).site;
    checks++;
    if (savedSite !== here.name) {
      failures.push({ label: 'quick entry: saved site', problems: [`the dive's site is "${savedSite}", expected "${here.name}"`] });
      console.log('  FAIL quick entry: the dive was not saved with the preselected site');
    } else console.log('  ok   quick entry: the dive was saved with the preselected site');
  }
  await toLogbook(tab, 'after the quick entry');
  // The Undo message of the save stays 6 s over the screen: wait for it to go before the next flow.
  for (let i = 0; i < 60 && (await tab.run(() => !!document.querySelector('.toast.bc-undo-toast'))); i++) await sleep(200);

  console.log(' a forced error over the Download page and over the logbook: no screen, the page stays usable');
  for (const where of ['/download', '/']) {
    if (where !== '/') {
      await tab.run((r) => { document.querySelector('.view-main').f7View.router.navigate(r); }, where);
      await settled(tab, 'download opened', { route: where });
    }
    // Error reports have no dialog since task 2026-12-06-528: a forced error, with the consent on (the report is sent in the
    // background; no server answers in this test, so it waits), opens no sheet and leaves the page as it was.
    // Earlier flows may have left a report of the same key (10-minute dedupe) or a back-off: start from an empty queue.
    await tab.run(() => { for (const k of ['', '.recent', '.retryAt']) localStorage.removeItem('CapacitorStorage.bc.errorReports' + k); });
    await tab.run(async () => (await import('/src/lib/error-reports.svelte.js')).setReportConsent(true));
    await tab.run((n) => window.dispatchEvent(new ErrorEvent('error', { error: new Error(`forced report ${n}`), message: `forced report ${n}` })), `${where}-${Date.now()}`);
    for (let i = 0; i < 25 && !(await tab.run(() => (localStorage.getItem('CapacitorStorage.bc.errorReports') ?? '').includes('forced report'))); i++) await sleep(200);
    const after = await tab.run(() => ({
      sheet: !!document.querySelector('.sheet-modal.modal-in, .dialog.modal-in') || !!document.querySelector('.sheet-backdrop-in'),
      route: document.querySelector('.view-main')?.f7View?.router?.currentRoute?.path ?? '',
      // The browser cannot reach the server (no CORS): the report waits in the queue, with the fields of the contract.
      queued: JSON.parse(localStorage.getItem('CapacitorStorage.bc.errorReports') ?? '[]').find((r) => /forced report/.test(r.message)) ?? null,
    }));
    await tab.run(async () => (await import('/src/lib/error-reports.svelte.js')).setReportConsent(false));
    const forgotten = await tab.run(() => localStorage.getItem('CapacitorStorage.bc.errorReports') === null && localStorage.getItem('CapacitorStorage.bc.errorReports.install') === null);
    const missing = ['installId', 'buildCommit', 'coreVersion', 'locale', 'utcOffset', 'sessionSeconds', 'plan', 'diveCount', 'crashesLast30Days'].filter((k) => after.queued?.[k] === undefined);
    checks++;
    if (after.sheet || after.route !== where || !after.queued || missing.length || !forgotten) {
      const problems = [after.sheet ? 'a sheet or a dialog opened' : '', after.route !== where ? `the route became ${after.route}` : '', !after.queued ? 'no report kept' : '', missing.length ? `fields missing: ${missing.join(', ')}` : '', !forgotten ? 'consent off did not forget the reports' : ''].filter(Boolean);
      failures.push({ label: `forced error over ${where}`, problems });
      console.log(`  FAIL forced error over ${where}: ${problems.join('; ')}`);
    } else console.log(`  ok   forced error over ${where}: no screen, the page stays, the report waits with its fields, consent off forgets it`);
    if (where !== '/') {
      await hardwareBack(tab);
      await settled(tab, 'back from the download page', { route: '/' });
    }
  }

  await sleep(600);
  console.log(' edit > Back arrow, then Back at once after Save');
  await tapDive(tab);
  await settled(tab, 'dive opened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await openEditPage(tab);
  await settled(tab, 'edit opened', { route: /\/edit$/, setup: true });
  await tapBack(tab);
  await settled(tab, 'edit left with the arrow', { route: validated });
  await openEditPage(tab);
  await settled(tab, 'edit opened again', { route: /\/edit$/, setup: true });
  await tapText(tab, '^\\s*(Enregistrer|Save)\\s*$');
  await sleep(120);
  await tapBack(tab).catch(() => {});
  await sleep(40);
  await tapBack(tab).catch(() => {});
  await settled(tab, 'Back right after Save');
  // Wherever the second Back led, the stack is sound; Back reaches the logbook.
  await toLogbook(tab, 'after Save');

  // The extremes of the delay and one swipe that does not go through: the others fall between them.
  console.log(' dive page swipe, then Back (the half-transitioned stack)');
  for (const [name, x1, gap] of [['through', 60, 10], ['through', 60, 250], ['short', 250, 100]]) {
    await tapDive(tab);
    await settled(tab, 'dive opened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
    await tab.swipe(name === 'through' ? 330 : 300, x1, 700);
    await sleep(gap);
    await tapBack(tab).catch(() => {});
    await settled(tab, `Back ${gap} ms after a ${name} swipe`);
    await toLogbook(tab, `after a ${name} swipe`);
  }

  console.log(' the Android Back key');
  await tapDive(tab);
  await settled(tab, 'dive opened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await hardwareBack(tab);
  await settled(tab, 'hardware Back from the dive', { route: '/' });
  await tapDive(tab);
  await settled(tab, 'dive opened', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await hardwareBack(tab);
  await sleep(30);
  await hardwareBack(tab);
  await settled(tab, 'hardware Back twice', { route: '/' });
  await tapDive(tab);
  await sleep(80);
  await hardwareBack(tab);
  await settled(tab, 'hardware Back during the opening');
  await toLogbook(tab, 'after hardware Back during the opening');

  console.log(' the account sheet, then a dive');
  await tapText(tab, '^\\s*Compte', '.page-current .navbar, .page-current').catch(async () => {
    await tab.run(() => document.querySelector('[aria-label^="Compte"]')?.click());
  });
  await sleep(700);
  await hardwareBack(tab);
  await sleep(500);
  await settled(tab, 'account sheet closed with Back', { route: '/' });
  await tapDive(tab);
  await settled(tab, 'dive opened after the sheet', { route: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})$/, setup: true });
  await tapBack(tab);
  await settled(tab, 'back after the sheet', { route: '/' });

  console.log(' free account sheet > Benthic+ offer > Back reopens the sheet');
  const sheetState = () => tab.run(() => ({ hash: location.hash, sheet: !!document.querySelector('.bc-account-sheet.modal-in, .sheet-modal.modal-in .bc-account-sheet--row, .modal-in .bc-account-sheet--row'), welcome: !!document.querySelector('.bc-welcome.modal-in'), len: history.length }));
  const expectState = (label, want, got) => {
    checks++;
    const bad = Object.entries(want).filter(([k, v]) => got[k] !== v).map(([k, v]) => `${k} is ${got[k]}, expected ${v}`);
    if (bad.length) {
      failures.push({ label, problems: bad, got });
      console.log(`  FAIL ${label}: ${bad.join('; ')}`);
    } else console.log(`  ok   ${label}`);
  };
  for (const row of ['#offer-sync', '#offer-profile']) {
    await tapText(tab, '^\s*Compte', '.page-current .navbar, .page-current');
    await sleep(800);
    // The sheet writes nothing to the browser's history (no « #compte » since 19 November 2026: docs/architecture.md, section 13).
    if (row === '#offer-sync') expectState(`${row}: the sheet is open, the address has no fragment`, { hash: '', sheet: true }, await sheetState());
    await tab.run((r) => document.querySelector(`a[href="${r}"], [data-row="${r.slice(1)}"]`)?.click(), row);
    await sleep(1000);
    await hardwareBack(tab);
    await sleep(900);
    expectState(`${row}: Back from the offer reopens the sheet`, { welcome: false, sheet: true, hash: '' }, await sheetState());
    await hardwareBack(tab);
    await sleep(900);
    expectState(`${row}: a second Back closes the sheet`, { welcome: false, sheet: false, hash: '' }, await sheetState());
    await settled(tab, `${row}: logbook after the sheet`, { route: '/' });
  }

  console.log(' subscriber with the logbook still on the device: the backup page opens, never the offer; the profile is the Profil tab');
  // What the development menu's « Abonné » does (lib/dev-tools.js): the account state, with no restart and the logbook untouched.
  await tab.run(() => window.__benthicPlusAccount({ signedIn: true, email: 'essai@benthic.test', subscribed: true }));
  for (const [row, route, page] of [['#backup', '/account/backup', '.bc-backup-not-on-server']]) {
    await tapText(tab, '^\s*Compte', '.page-current .navbar, .page-current');
    await sleep(800);
    const rows = await tab.run((r) => ({ row: !!document.querySelector(`a[href="${r}"], [data-row="${r.slice(1)}"]`), offer: !!document.querySelector('a[href^="#offer-"], [data-row^="offer-"]') }), row);
    expectState(`subscriber ${row}: the row is there and the sheet shows no offer`, { row: true, offer: false }, rows);
    await tab.run((r) => document.querySelector(`a[href="${r}"], [data-row="${r.slice(1)}"]`)?.click(), row);
    await sleep(1000);
    await settled(tab, `subscriber ${row}: its page is open`, { route, setup: true });
    expectState(`subscriber ${row}: the page, not the offer`, { welcome: false, shown: true }, { ...(await sheetState()), shown: await tab.run((q) => !!document.querySelector(q), page) });
    await tapBack(tab);
    await settled(tab, `subscriber ${row}: back`, { route: '/' });
  }
  await tab.run(() => window.__benthicPlusAccount({ signedIn: false }));
  await tapText(tab, '^\s*Compte', '.page-current .navbar, .page-current');
  await sleep(800);
  expectState('free again: the sheet offers again', { sheet: true }, { ...(await sheetState()), sheet: await tab.run(() => !!document.querySelector('a[href="#offer-profile"], [data-row="offer-profile"]')) });
  await hardwareBack(tab);
  await sleep(900);

  console.log(' sections: sites, statistics, tools, settings');
  for (const [label, pattern] of [['Sites', '^\\s*Sites\\s*$'], ['Statistiques', '^\\s*Statistiques\\s*$'], ['Outils', '^\\s*Outils\\s*$']]) {
    await tapText(tab, pattern, '.toolbar, .bc-bottom-nav, .tabbar').catch(() => tab.run((l) => [...document.querySelectorAll('.toolbar a, .tabbar a')].find((a) => a.textContent.trim() === l)?.click(), label));
    await settled(tab, `${label} shown`);
  }
  tab.ws.close();

  console.log('Phone, a lazy page and a quick Back');
  tab = await openTab(390, 844, true);
  await tab.run(() => [...document.querySelectorAll('.toolbar a, .tabbar a')].find((a) => /Sites/.test(a.textContent))?.click());
  await settled(tab, 'Sites tab');
  const siteLink = await tab.run(() => {
    const a = document.querySelector('.tab-active a[href^="/sites/"]:not([href="/sites/"])');
    const r = a?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  if (siteLink) {
    await tab.tapAt(siteLink.x, siteLink.y);
    await sleep(60);
    await tapBack(tab).catch(() => {});
    await settled(tab, 'Back while a site page loads');
  }
  tab.ws.close();
}

/** The step of the first launch on screen (data-step of lib/first-launch-steps.js), once its transition is over. */
async function welcomeStep(tab) {
  await sleep(700);
  return tab.run(() => document.querySelector('.bc-welcome.modal-in .bc-first-launch--step:last-of-type')?.getAttribute('data-step') ?? null);
}
/** Checks the step reached; counts as one check. */
async function expectStep(tab, label, expected) {
  const got = await welcomeStep(tab);
  checks++;
  if (got !== expected) {
    failures.push({ label, problems: [`first launch on step ${got}, expected ${expected}`] });
    console.log(`  FAIL ${label}: ${got} instead of ${expected}`);
    console.log((await tab.run(() => document.body.innerText.slice(0, 300) + ' | ' + [...document.querySelectorAll('.modal-in')].map((m) => m.className).join(';'))));
  }
}

async function welcomeFlows() {
  console.log('First launch, 390x844: the system Back goes to the previous step');
  const tab = await openTab(390, 844, true, true);
  console.log(await tab.run(() => document.querySelector('.bc-welcome')?.outerHTML.slice(0, 1500)));
  await expectStep(tab, 'first launch opens on the first step', 'start');
  const welcomeTap = (pattern) => tapText(tab, pattern, '.bc-welcome.modal-in');
  const cases = [
    ['Import a logbook / Importer un carnet', '^\s*(Import a logbook|Importer un carnet)', 'import'],
    ['New logbook / Commencer un carnet', '^\s*(Start a logbook|Commencer un carnet)', 'new'],
    ['Sign in or create an account', '(Sign in|Se connecter)', 'benthicPlusConnect'],
  ];
  // The free version's terms (tasks 2026-12-09-565, 566): the first free choice opens them; the system Back is « Refuser »
  // (the first step stays, nothing kept); « J’accepte » goes on to the step, and they do not open again.
  const termsOpen = () => tab.run(() => !!document.querySelector('.bc-free-terms.modal-in'));
  const termsCheck = async (label, expected) => {
    checks++;
    if ((await termsOpen()) !== expected) failures.push({ label, problems: [`free version terms ${expected ? 'not open' : 'still open'}`] });
  };
  await welcomeTap(cases[0][1]);
  await sleep(400);
  await termsCheck('« Importer un carnet » opens the free version terms', true);
  await hardwareBack(tab);
  await sleep(400);
  await termsCheck('Back on the free version terms closes them (« Refuser »)', false);
  await expectStep(tab, 'free version terms refused: the first step stays', 'start');
  await welcomeTap(cases[0][1]);
  await sleep(400);
  await termsCheck('chosen again: the free version terms open again', true);
  await tapText(tab, '^\\s*(I accept the terms|J’accepte les conditions)', '.bc-free-terms.modal-in');
  await sleep(400);
  await termsCheck('« J’accepte » closes the free version terms', false);
  await expectStep(tab, 'terms accepted: « Importer un carnet » opens', 'import');
  await hardwareBack(tab);
  await expectStep(tab, 'terms accepted: Back returns to the first step', 'start');
  for (const [name, pattern, step] of cases) {
    await welcomeTap(pattern).catch(async (e) => { console.log(await tab.run(() => [...document.querySelectorAll('.bc-welcome.modal-in button, .bc-welcome.modal-in a')].map((b) => b.textContent.trim().slice(0, 30) + '@' + Math.round(b.getBoundingClientRect().y)).join(' | '))); throw e; });
    await expectStep(tab, `${name}: opens`, step);
    await hardwareBack(tab);
    await expectStep(tab, `${name}: Back returns to the first step`, 'start');
  }
  await hardwareBack(tab);
  await sleep(300);
  checks++;
  if (!(await tab.run(() => !!document.querySelector('.bc-welcome.modal-in')))) failures.push({ label: 'first step', problems: ['Back on the first step closed the first launch'] });
  await expectStep(tab, 'Back on the first step keeps the first launch', 'start');
  tab.ws.close();
}

async function tabletFlows() {
  console.log('Tablet, 1280x800');
  const tab = await openTab(1280, 800, false);
  await settled(tab, 'logbook at start', { split: true });
  await tapDive(tab);
  await settled(tab, 'dive shown beside the list', { split: true });
  await tapDive(tab);
  await settled(tab, 'dive tapped again', { split: true });
  await hardwareBack(tab);
  await settled(tab, 'hardware Back', { split: true });
  tab.ws.close();
}

/**
 * Task 2026-11-23-341: a long press on a dive starts the selection while the finger is still down; the lift opens
 * nothing and keeps the selection; a short tap opens the dive, a scroll selects nothing.
 */
async function longPressFlows(expect) {
  for (const [label, width, height, mobile, theme] of [
    ['phone Android look', 390, 844, true, 'md'],
    ['phone iOS look', 390, 844, true, 'ios'],
    ['tablet Android look', 1280, 800, false, 'md'],
    ['tablet iOS look', 1280, 800, false, 'ios'],
  ]) {
    console.log(`Long press, ${label}`);
    const tab = await openTab(width, height, mobile, false, false, { theme });
    const list = ['.page-current', '.page-master'];
    const state = () =>
      tab.run((scope) => ({
        checked: document.querySelectorAll(scope.map((x) => `${x} [role=checkbox][aria-checked=true]`).join(', ')).length,
        boxes: document.querySelectorAll(scope.map((x) => `${x} [role=checkbox]`).join(', ')).length,
        route: (document.querySelector('.view-main')?.f7View?.router?.currentRoute?.url ?? '').replace(/\?.*$/, ''),
      }), list);
    const rowBox = (n) =>
      tab.run((scope, n) => {
        const r = document.querySelectorAll(scope.map((x) => `${x} a.bc-dive-row--link`).join(', '))[n]?.getBoundingClientRect();
        return r ? { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 30) } : null;
      }, list, n);
    await settled(tab, `${label}: logbook`, width > 900 ? { split: true } : { route: '/' });
    const row = await rowBox(0);
    const before = await state();
    // Past the threshold, finger down: selection mode, the dive checked.
    await tab.touch('touchStart', row.x, row.y);
    await sleep(900);
    const during = await state();
    expect(`${label}: selection starts while the finger is down`, { selecting: true, checked: 1 }, { selecting: during.boxes > 0, checked: during.checked });
    // A small move after the threshold keeps it.
    await tab.touch('touchMove', row.x + 3, row.y + 3);
    await sleep(100);
    await tab.touch('touchEnd', row.x + 3, row.y + 3);
    await sleep(700);
    const after = await state();
    expect(`${label}: the lift keeps the selection and opens nothing`, { selecting: true, checked: 1, route: before.route }, { selecting: after.boxes > 0, checked: after.checked, route: after.route });
    await hardwareBack(tab);
    await sleep(500);
    const left = await state();
    expect(`${label}: Back leaves the selection`, { boxes: 0 }, left);
    // A scroll selects nothing.
    await tab.touch('touchStart', row.x, row.y + 200);
    for (let i = 1; i <= 6; i++) {
      await tab.touch('touchMove', row.x, row.y + 200 - i * 20);
      await sleep(30);
    }
    await sleep(800);
    const scrolling = await state();
    await tab.touch('touchEnd', row.x, row.y + 80);
    expect(`${label}: a scroll does not select`, { boxes: 0 }, scrolling);
    await sleep(500);
    // A short tap opens the dive.
    const row2 = await rowBox(0);
    await tab.tapAt(row2.x, row2.y);
    await sleep(900);
    const tapped = await state();
    expect(`${label}: a short tap opens the dive and selects nothing`, { boxes: 0, opened: true }, { boxes: tapped.boxes, opened: /^\/dives\/(\d+|[0-9a-hjkmnp-tv-z]{10})/.test(tapped.route) });
    tab.ws.close();
  }
}

async function deleteFlows(expect) {
  const tab = await openTab(1280, 800, false);
  await tab.run(async () => {
    const { logbook } = await import('/src/lib/logbook.svelte.js');
    const ordered = [...logbook.dives].filter((d) => d.number > 0).sort((a, b) => a.date.localeCompare(b.date));
    const last = ordered[ordered.length - 1];
    document.querySelector('#view-logbook').f7View.router.navigate(`/dives/${last.id}`);
  });
  await settled(tab, 'deletion: latest dive is open', { split: true, setup: true });
  const result = await tab.run(async () => {
    const { logbook, deleteDives, undoLastChange } = await import('/src/lib/logbook.svelte.js');
    const ordered = [...logbook.dives].filter((d) => d.number > 0).sort((a, b) => a.date.localeCompare(b.date));
    const first = ordered[0];
    const last = ordered[ordered.length - 1];
    if (ordered.length !== 1200) throw new Error(`Expected 1200 dives, got ${ordered.length}`);
    let active = true;
    let frames = 0;
    let maxGap = 0;
    let previous = performance.now();
    const frame = (time) => {
      maxGap = Math.max(maxGap, time - previous);
      previous = time;
      frames++;
      if (active) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await deleteDives([first.id]);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    active = false;
    const shifted = logbook.dives.find((d) => d.id === last.id)?.number;
    const shownShifted = document.querySelector('.bc-dive-detail--day strong')?.textContent;
    await undoLastChange();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const restored = logbook.dives.find((d) => d.id === last.id)?.number;
    const shownRestored = document.querySelector('.bc-dive-detail--day strong')?.textContent;
    return { frames, maxGap: Math.round(maxGap), shifted, original: last.number, restored, shownShifted, shownRestored };
  });
  console.log(`  deletion: ${result.frames} frames, longest gap ${result.maxGap} ms`);
  expect('deletion keeps the interface responsive', { responsive: true }, { responsive: result.frames > 1 && result.maxGap < 250 });
  expect('later dive number shifts and undo restores it', { shifted: result.original - 1, restored: result.original }, result);
  expect('the open dive shows both changes', { shifted: true, restored: true }, {
    shifted: result.shownShifted?.includes(String(result.shifted)) ?? false,
    restored: result.shownRestored?.includes(String(result.restored)) ?? false,
  });
  tab.ws.close();
}

async function settingsComputersFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of [
    ['Android phone', 390, 844, true, false, 'md'],
    ['Android tablet', 1280, 800, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ]) {
    const tab = await openTab(width, height, mobile, false, desktop, { theme });
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openOver('/settings/'));
    await sleep(1200);
    if (!desktop) {
      await tab.run(() => {
        const row = document.querySelector('.bc-settings--overview-row[href="/settings/download"]');
        if (!row) throw new Error('download settings row missing');
        row.click();
      });
      await sleep(1000);
      // Task 2026-12-01-473: « Mettre l’ordinateur à l’heure » is the first row of « Téléchargement », on, its text naming the device.
      const clockRow = await tab.run(() => {
        const rows = [...document.querySelectorAll('.page-current .bc-settings--row')].filter((el) => el.getClientRects().length);
        const labels = rows.map((el) => el.querySelector('.bc-settings--label')?.textContent?.trim());
        const at = labels.indexOf('Mettre l’ordinateur à l’heure');
        const row = rows[at];
        return {
          first: at >= 0 && labels[at + 1] === 'Montrer tous les appareils Bluetooth',
          on: !!row?.querySelector('input[type="checkbox"]')?.checked,
          text: row?.innerText?.replace(/[\s  ]+/g, ' ').includes(`règle son horloge sur celle ${window.innerWidth < 600 ? 'du téléphone' : 'de la tablette'}, s’il le permet`) ?? false,
        };
      });
      expect(`${label}: « Mettre l’ordinateur à l’heure », on, above « Montrer tous les appareils Bluetooth »`, { first: true, on: true, text: true }, clockRow);
      if (process.env.BC_SHOTS) await shot(tab, `settings-download-${label.replace(/\W+/g, '-')}`);
      await tab.run(async () => {
        const { t } = await import('/src/lib/i18n.js');
        const row = [...document.querySelectorAll('.bc-settings--row')].find((el) => el.querySelector('.bc-settings--label')?.textContent === t('settings.logbookComputers.title'));
        if (!row) throw new Error('logbook computers row missing');
        row.click();
      });
    } else {
      await tab.run(() => { document.querySelector('.view.tab-active').f7View.router.navigate('/settings/computers/'); });
    }
    await sleep(1200);
    const state = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const view = document.querySelector('.view.tab-active');
      const page = view.querySelector('.page-current.bc-logbook-computers');
      return {
        route: view.f7View.router.currentRoute.url,
        page: !!page,
        title: !!page && page.textContent.includes(t('settings.logbookComputers.title')),
        content: !!page?.querySelector('.bc-logbook-computers--intro'),
        matched: view.f7View.router.currentRoute.route.path,
        visibleText: view.querySelector('.page-current')?.textContent?.trim().slice(0, 100),
      };
    });
    expect(`${label}: logbook computers opens its page`, { route: '/settings/computers/', page: true, title: true, content: true }, state);
    await tab.run(() => {
      const row = document.querySelector('.page-current.bc-logbook-computers .bc-logbook-computers--row');
      if (!row) throw new Error('sample computer missing');
      row.click();
    });
    await sleep(900);
    const edit = await tab.run(() => {
      const view = document.querySelector('.view.tab-active');
      return { path: view.f7View.router.currentRoute.path, page: !!view.querySelector('.page-current.bc-logbook-computer') };
    });
    expect(`${label}: a computer opens its edit page`, { path: '/settings/computers/edit', page: true }, edit);
    await tab.run(() => { document.querySelector('.view.tab-active').f7View.router.back(); });
    await sleep(900);
    expect(`${label}: Back returns to the computers list`, { page: true }, { page: await tab.run(() => !!document.querySelector('.view.tab-active .page-current.bc-logbook-computers')) });
    await tab.run(() => { document.querySelector('.view.tab-active').f7View.router.back(); });
    await sleep(900);
    const back = await tab.run(() => {
      const view = document.querySelector('.view.tab-active');
      return { route: view.f7View.router.currentRoute.url, computers: !!view.querySelector('.page-current.bc-logbook-computers') };
    });
    expect(`${label}: Back leaves logbook computers`, desktop ? { computers: false } : { route: '/settings/download', computers: false }, back);

    if (!mobile && !desktop) {
      // Every section of the route is also one that Settings.svelte renders (tests/app/navigation-contract.test.mjs); three
      // of them show that a section stays a detail of the list.
      for (const section of ['display', 'download', 'advanced']) {
        await tab.run((section) => { document.querySelector('#view-account').f7View.router.navigate(`/settings/${section}`, { reloadDetail: true }); }, section);
        await sleep(500);
        const detail = await tab.run(() => {
          const view = document.querySelector('#view-account');
          const route = view.f7View.router.currentRoute;
          const page = view.querySelector('.page-current.bc-settings');
          return { section: route.params.section, detail: !!route.route.masterRoute, content: !!page?.querySelector('.bc-settings--surface, .bc-settings--segmented, .bc-settings--warning') };
        });
        expect(`${label}: ${section} remains a settings detail`, { section, detail: true, content: true }, detail);
      }
      for (const [path, selector] of [
        ['/settings/cylinders/', '.bc-cylinder-types'],
        ['/settings/bailout', '.bc-settings-bailout'],
        ['/settings/planner', '.bc-planner-settings'],
      ]) {
        await tab.run((path) => { document.querySelector('#view-account').f7View.router.navigate(path); }, path);
        await sleep(900);
        const page = await tab.run((selector) => {
          const view = document.querySelector('#view-account');
          return { route: view.f7View.router.currentRoute.url, shown: !!view.querySelector(`.page-current${selector}`) };
        }, selector);
        expect(`${label}: ${path} opens its own page`, { route: path, shown: true }, page);
        await tab.run(() => { document.querySelector('#view-account').f7View.router.back(); });
        await sleep(700);
      }
    }
    tab.ws.close();
  }
}

/** Pages opened over a section (À propos' pages) must have room in the desktop layout, with Settings opened before. */
async function desktopFlows() {
  console.log('Desktop, 1400x900: pages opened over Réglages');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await tab.run(() => !!document.querySelector('.bc-desktop-logbook--table'));
  const open = (path) => tab.run(async (p) => { (await import('/src/lib/navigation.svelte.js')).openOver(p); return 1; }, path);
  await open('/settings/');
  await sleep(1200);
  // The profile is no longer opened over Réglages (it has its own section, task 2026-11-23-347): « À propos » pages remain.
  for (const path of ['/about/libraries']) {
    await open(path);
    await sleep(1200);
    const room = await tab.run((path) => {
      const page = [...document.querySelectorAll('.view.tab-active > .page')].find((p) => p.f7Page?.route?.path === path) ?? document.body;
      const r = page.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { cls: page.className, width: Math.round(r.width), onTop: !!hit && page.contains(hit), back: [...page.querySelectorAll('.navbar .left a, .navbar .left button, .bc-piece-edit--close')].some((b) => b.getClientRects().length > 0) };
    }, path);
    checks++;
    const problems = [];
    if (room.width < 600) problems.push(`the page is ${room.width} px wide`);
    if (!room.onTop) problems.push('Réglages covers the page');
    if (!room.back) problems.push('no Back or close button');
    if (problems.length) {
      failures.push({ label: `${path} over Réglages (desktop)`, problems, room });
      console.log(`  FAIL ${path} over Réglages: ${problems.join('; ')}`);
    } else console.log(`  ok   ${path} over Réglages: ${room.width} px`);
    await tab.run(() => { document.querySelector('.view.tab-active').f7View.router.back({ animate: false }); return 1; });
    await sleep(600);
  }
  // « Faire signer… » of a selection (Benthic+): two dives selected with Ctrl+click, the right-click menu offers it with the
  // seal icon, and it opens the signing dialog for them. Without Benthic+ the menu does not offer it.
  console.log('Desktop, 1400x900: « Faire signer… » of a selection');
  await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/'); return 1; }).catch(() => {});
  await sleep(600);
  const menuKeys = async () => {
    await tab.run(() => {
      const rows = [...document.querySelectorAll('.bc-desktop-logbook--row')];
      rows[0].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      rows[1].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
      const r = rows[1].getBoundingClientRect();
      rows[1].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 40, clientY: r.y + 10 }));
      return 1;
    });
    await sleep(400);
    return tab.run(() => [...document.querySelectorAll('.bc-context-menu--item')].map((b) => ({ text: b.textContent.trim(), icon: !!b.querySelector('svg') })));
  };
  const signLabel = /^(Faire signer|Get signed)/;
  const without = await menuKeys();
  checks++;
  if (without.some((i) => signLabel.test(i.text))) {
    failures.push({ label: 'desktop selection: « Faire signer… » without Benthic+', problems: ['offered'], without });
    console.log('  FAIL « Faire signer… » offered without Benthic+');
  } else console.log('  ok   not offered without Benthic+');
  await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
  await tab.run(() => window.__benthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' }));
  await sleep(800);
  const withPlus = await menuKeys();
  checks++;
  const sign = withPlus.find((i) => signLabel.test(i.text));
  if (!sign || !sign.icon) {
    failures.push({ label: 'desktop selection: « Faire signer… » for Benthic+', problems: ['missing or without its icon'], withPlus });
    console.log('  FAIL « Faire signer… » missing for Benthic+');
  } else {
    await tab.run(() => [...document.querySelectorAll('.bc-context-menu--item')].find((b) => /^(Faire signer|Get signed)/.test(b.textContent.trim())).click());
    await sleep(1200);
    const dialog = await tab.run(() => ({ open: !!document.querySelector('.bc-validation-dialog'), title: document.querySelector('.bc-validation-dialog')?.textContent.slice(0, 80) ?? '' }));
    checks++;
    if (!dialog.open || !/2/.test(dialog.title)) {
      failures.push({ label: 'desktop selection: the signing dialog for the two dives', problems: [`dialog ${JSON.stringify(dialog)}`] });
      console.log(`  FAIL the dialog: ${JSON.stringify(dialog)}`);
    } else console.log(`  ok   dialog opened: ${dialog.title}`);
    if (process.env.BC_SHOTS) await shot(tab, 'desktop-multi-sign');
  }
  tab.ws.close();
}

async function exportFlows(expect) {
  for (const kind of ['phone', 'tablet', 'desktop']) {
    const desktop = kind === 'desktop';
    const tab = await openTab(desktop ? 1400 : kind === 'tablet' ? 1280 : 390, desktop ? 900 : kind === 'tablet' ? 800 : 844, kind === 'phone', false, desktop, { theme: 'md' });
    const ids = await tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      const { filter } = await import('/src/lib/filter.svelte.js');
      const ids = logbook.dives.map((d) => d.id);
      filter.ids = new Set(ids.slice(0, 1));
      window.__exportCalls = [];
      const core = window.benthicDesktop.core;
      window.benthicDesktop.core = (method, args) => {
        if (method === 'exportDives') {
          window.__exportCalls.push(args);
          return Promise.resolve({});
        }
        return core(method, args);
      };
      window.benthicDesktop.saveAs = async () => ({ saved: false });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} });
      return ids;
    });
    await sleep(500);
    await tab.run((desktop) => {
      // The desktop's whole-logbook export is in the Fichier menu of its menu bar (task 2026-12-14-597).
      const button = document.querySelector(desktop ? '.bc-menu-bar [data-menu="file"]' : '.page-current [data-popover=".bc-logbook-menu"], .page-master [data-popover=".bc-logbook-menu"]');
      if (!button) throw new Error('logbook menu button missing');
      button.click();
    }, desktop);
    await sleep(500);
    await tab.run((desktop) => {
      const menu = document.querySelector(desktop ? '.bc-menu-bar--panel' : '.bc-logbook-menu');
      const item = [...menu.querySelectorAll('a, button')].find((el) => /Exporter( le carnet|…)|Export( the logbook|…)/.test(el.textContent));
      if (!item) throw new Error('whole logbook export missing');
      item.click();
    }, desktop);
    await sleep(600);
    const dialog = desktop ? '.bc-desktop-export' : '.bc-export-sheet';
    const state = await tab.run((dialog, count) => {
      const el = document.querySelector(dialog);
      if (!el) return { shown: false, formatCount: 0, title: false, allSelected: false };
      const groups = el.querySelectorAll('[role="radiogroup"]');
      const scope = groups.length > 1 ? groups[0] : null;
      return {
        shown: true,
        formatCount: groups[groups.length - 1].querySelectorAll('[role="radio"], input[type="radio"]').length,
        title: el.textContent.includes(String(count)),
        allSelected: !scope || scope.querySelector('[role="radio"]:last-child')?.getAttribute('aria-checked') === 'true',
      };
    }, dialog, ids.length);
    // Task 2026-11-22-324: the formats in the order of the task, the .benthic switch on by default and only in its row.
    const order = await tab.run((dialog) => {
      const el = document.querySelector(dialog);
      const switches = [...el.querySelectorAll('[role="switch"]')].filter((i) => i.closest('[data-format]'));
      return {
        formats: [...el.querySelectorAll('[data-format]')].map((r) => r.dataset.format).join(','),
        switchRows: switches.map((i) => i.closest('[data-format]').dataset.format).join(','),
        mediaOn: !!switches[0]?.checked,
      };
    }, dialog);
    expect(`${kind} export formats in order, the media switch only in the .benthic row and on`, { formats: 'benthic,uddf,ssrf,csv,csvProfiles,pdf,divelogs', switchRows: 'benthic', mediaOn: true }, order);
    expect(`${kind} export choices`, { shown: true, formatCount: 7, title: true, allSelected: true }, state);
    await tab.run((dialog) => {
      const groups = document.querySelector(dialog).querySelectorAll('[role="radiogroup"]');
      groups[groups.length - 1].querySelectorAll('[role="radio"]')[1].click();
      const button = [...document.querySelector(dialog).querySelectorAll('button')].find((b) => /^Exporter|^Export/.test(b.textContent.trim()) && b.getAttribute('role') !== 'radio');
      if (!button) throw new Error('export confirmation missing');
      button.click();
    }, dialog);
    await sleep(800);
    const call = await tab.run(() => window.__exportCalls[0] ?? null);
    expect(`${kind} exports every dive as UDDF`, { ids: JSON.stringify(ids), format: 'uddf' }, { ids: JSON.stringify(call?.ids), format: call?.format });
    tab.ws.close();
  }
}

/** « Envoyer vers divelogs.de » (task 2026-11-23-337) against the fake divelogs.de: choice, connection, refused password, progress, done, lost connection. */
async function divelogsFlows(expect) {
  const waitFor = async (tab, fn, arg, tries = 60) => {
    for (let i = 0; i < tries; i++) {
      if (await tab.run(fn, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  const press = (tab, pattern) => tab.run((pattern) => {
    const button = [...document.querySelectorAll('.bc-divelogs-upload button, .bc-divelogs-upload a')].find((b) => new RegExp(pattern).test(b.textContent.trim()));
    if (!button) throw new Error(`button ${pattern} missing`);
    button.click();
  }, pattern);
  const type = (tab, index, value) => tab.run((index, value) => {
    const input = document.querySelectorAll('.bc-divelogs-upload .bc-release-field--input')[index];
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, index, value);
  /** The export dialog of the whole logbook, divelogs.de chosen, « Continuer » pressed. */
  const openConnection = async (tab, desktop, dialog) => {
    await tab.run((desktop) => {
      document.querySelector(desktop ? '.bc-menu-bar [data-menu="file"]' : '.page-current [data-popover=".bc-logbook-menu"], .page-master [data-popover=".bc-logbook-menu"]').click();
    }, desktop);
    await sleep(500);
    await tab.run((desktop) => {
      const menu = document.querySelector(desktop ? '.bc-menu-bar--panel' : '.bc-logbook-menu');
      [...menu.querySelectorAll('a, button')].find((el) => /Exporter( le carnet|…)|Export( the logbook|…)/.test(el.textContent)).click();
    }, desktop);
    await sleep(600);
  };
  const choose = async (tab, dialog) => {
    await tab.run((dialog) => document.querySelector(`${dialog} [data-format="divelogs"] [role="radio"]`).click(), dialog);
    await sleep(300);
  };
  const confirm = (tab, dialog) => tab.run((dialog) => [...document.querySelectorAll(`${dialog} button`)].filter((b) => b.getAttribute('role') !== 'radio' && !b.closest('[role="radiogroup"]')).at(-1).click(), dialog);
  for (const kind of ['phone', 'tablet', 'desktop']) {
    const desktop = kind === 'desktop';
    const tab = await openTab(desktop ? 1400 : kind === 'tablet' ? 1280 : 390, desktop ? 900 : kind === 'tablet' ? 800 : 844, kind === 'phone', false, desktop, { theme: 'md' });
    const total = await tab.run(async () => (await import('/src/lib/logbook.svelte.js')).logbook.dives.length);
    divelogs.requests.length = 0;
    divelogs.dives.length = 0;
    divelogs.control.delayMs = 0;
    divelogs.control.dropDives = false;
    await sleep(500);
    const dialog = desktop ? '.bc-desktop-export' : '.bc-export-sheet';
    await openConnection(tab, desktop, dialog);
    if (process.env.BC_SHOTS) await shot(tab, `divelogs-0-export-${kind}`);
    // 1. The choice.
    await choose(tab, dialog);
    const choice = await tab.run((dialog) => {
      const el = document.querySelector(dialog);
      const buttons = [...el.querySelectorAll('button')].filter((b) => b.getAttribute('role') !== 'radio' && !b.closest('[role="radiogroup"]'));
      const box = el.querySelector('.bc-md3-dialog--surface').getBoundingClientRect();
      return {
        footnote: /Vous vous connecterez ensuite à divelogs\.de\.|You will then sign in to divelogs\.de\./.test(el.innerText),
        confirm: buttons.at(-1)?.textContent.trim() ?? '',
        side: Math.round(box.left),
        anonymize: /Anonymiser|Anonymize/.test(el.innerText),
      };
    }, dialog);
    if (process.env.BC_SHOTS) await shot(tab, `divelogs-1-choice-${kind}`);
    expect(`${kind} divelogs.de chosen: the line about the connection, « Continuer », no anonymise switch`, { footnote: true, confirm: /^(Continuer|Continue)$/.test(choice.confirm) ? choice.confirm : 'Continuer', anonymize: false }, { footnote: choice.footnote, confirm: choice.confirm, anonymize: choice.anonymize });
    if (kind === 'phone') expect('phone export dialog is 16 dp from the screen sides', { side: 16 }, { side: choice.side });
    await confirm(tab, dialog);
    await sleep(500);
    // 2. The connection.
    const connection = await tab.run(() => {
      const el = document.querySelector('.bc-divelogs-upload');
      return { fields: el?.querySelectorAll('.bc-release-field--input').length ?? 0, focus: document.activeElement === el?.querySelector('.bc-release-field--input'), password: el?.querySelectorAll('.bc-release-field--input')[1]?.type };
    });
    expect(`${kind} connection dialog: user name focused, password field`, { fields: 2, focus: true, password: 'password' }, connection);
    if (process.env.BC_SHOTS) await shot(tab, `divelogs-2-connection-${kind}`);
    const sendDisabled = await tab.run(() => [...document.querySelectorAll('.bc-divelogs-upload button')].find((b) => /^(Envoyer|Send)$/.test(b.textContent.trim()))?.disabled);
    expect(`${kind} « Envoyer » waits for both fields`, { disabled: true }, { disabled: sendDisabled });
    // 3. A wrong password.
    await type(tab, 0, 'christian');
    await type(tab, 1, 'wrong');
    await press(tab, '^(Envoyer|Send)$');
    await waitFor(tab, () => /incorrect/i.test(document.querySelector('.bc-divelogs-upload .bc-release-field--note-error')?.textContent ?? ''));
    const refused = await tab.run(() => ({ error: /Nom d’utilisateur ou mot de passe incorrect\.|Incorrect user name or password\./.test(document.querySelector('.bc-divelogs-upload .bc-release-field--note-error')?.textContent ?? ''), title: /^(Envoyer vers divelogs\.de|Send to divelogs\.de)$/.test(document.querySelector('.bc-divelogs-upload h2')?.textContent ?? '') }));
    expect(`${kind} refused credentials: the connection dialog with the error under the password`, { error: true, title: true }, refused);
    if (process.env.BC_SHOTS) await shot(tab, `divelogs-3-refused-${kind}`);
    expect(`${kind} no dive was sent with a wrong password`, { sent: 0 }, { sent: divelogs.dives.length });
    // 4. The right password; the progress is slow enough to be seen.
    divelogs.control.delayMs = 1200;
    await type(tab, 1, 'secret');
    await press(tab, '^(Envoyer|Send)$');
    await waitFor(tab, () => /Compte|Account/.test(document.querySelector('.bc-divelogs-upload')?.innerText ?? ''));
    await sleep(300);
    const progress = await tab.run(() => {
      const el = document.querySelector('.bc-divelogs-upload');
      return { steps: [...el.querySelectorAll('[role="listitem"]')].map((s) => s.dataset.state).join(','), account: /christian/.test(el.innerText), count: /\d+\s+(sur|of)\s+\d+/.test(el.innerText), inputs: el.querySelectorAll('input').length };
    });
    expect(`${kind} progress dialog: connection done, sending current, the count, the account, no field left`, { steps: 'done,current', account: true, count: true, inputs: 0 }, progress);
    if (process.env.BC_SHOTS) await shot(tab, `divelogs-4-progress-${kind}`);
    divelogs.control.delayMs = 0;
    await waitFor(tab, () => /^(Plongées envoyées|Dives sent)/.test(document.querySelector('.bc-divelogs-upload h2')?.textContent ?? ''), undefined, 80);
    const done = await tab.run(() => {
      const el = document.querySelector('.bc-divelogs-upload');
      return {
        title: /^(Plongées envoyées|Dives sent)$/.test(el.querySelector('h2')?.textContent ?? ''),
        text: el.querySelector('.bc-md3-dialog--text')?.textContent ?? '',
        href: el.querySelector('a')?.getAttribute('href') ?? '',
        ok: /^OK$/.test([...el.querySelectorAll('button')].at(-1)?.textContent.trim() ?? ''),
      };
    });
    expect(`${kind} done dialog: title, the dives and the account, the link, OK`, { title: true, account: true, href: 'https://divelogs.de', ok: true }, { title: done.title, account: /christian/.test(done.text) && done.text.includes(String(total)), href: done.href, ok: done.ok });
    if (process.env.BC_SHOTS) await shot(tab, `divelogs-5-done-${kind}`);
    const login = divelogs.requests.find((r) => r.url === '/api/login' && /secret/.test(r.body));
    const posts = divelogs.requests.filter((r) => r.url === '/api/dives');
    expect(`${kind} the fake divelogs.de got every dive in batches with the token, the credentials only in the login`, { dives: total, batches: Math.ceil(total / 25), token: 'Bearer e2e-token', leaked: false, form: true }, {
      dives: divelogs.dives.length,
      batches: posts.length,
      token: posts[0]?.headers.authorization,
      leaked: posts.some((r) => /secret|christian/.test(r.body)),
      form: /^multipart\/form-data; boundary=/.test(login?.headers['content-type'] ?? ''),
    });
    expect(`${kind} a dive sent has the divelogs.de fields`, { fields: true }, { fields: ['date', 'time', 'duration', 'tanks', 'sampledata', 'divesite'].every((k) => k in (divelogs.dives[0] ?? {})) });
    await press(tab, '^OK$');
    await sleep(400);
    expect(`${kind} OK closes the dialog`, { open: false }, { open: await tab.run(() => !!document.querySelector('.bc-divelogs-upload')) });
    // 5. A lost connection in the middle of the sending, then « Réessayer ».
    divelogs.requests.length = 0;
    divelogs.dives.length = 0;
    await openConnection(tab, desktop, dialog);
    await choose(tab, dialog);
    await confirm(tab, dialog);
    await sleep(500);
    await type(tab, 0, 'christian');
    await type(tab, 1, 'secret');
    divelogs.control.dropDives = true;
    await press(tab, '^(Envoyer|Send)$');
    await waitFor(tab, () => document.querySelector('.bc-divelogs-upload [data-state="failed"]'), undefined, 80);
    const lost = await tab.run(() => {
      const el = document.querySelector('.bc-divelogs-upload');
      return {
        steps: [...el.querySelectorAll('[role="listitem"]')].map((s) => s.dataset.state).join(','),
        buttons: /^(Annuler\|Réessayer|Cancel\|Try again)$/.test([...el.querySelectorAll('.bc-md3-dialog--actions button')].map((b) => b.textContent.trim()).join('|')),
        inputs: el.querySelectorAll('input').length,
      };
    });
    expect(`${kind} lost connection: the sending step in error, « Annuler » and « Réessayer »`, { steps: 'done,failed', buttons: true, inputs: 0 }, lost);
    if (process.env.BC_SHOTS) await shot(tab, `divelogs-6-lost-${kind}`);
    divelogs.control.dropDives = false;
    await press(tab, '^(Réessayer|Try again)$');
    await waitFor(tab, () => /^(Plongées envoyées|Dives sent)/.test(document.querySelector('.bc-divelogs-upload h2')?.textContent ?? ''), undefined, 80);
    expect(`${kind} « Réessayer » sends the dives, without a new password`, { dives: total, logins: 1 }, { dives: divelogs.dives.length, logins: divelogs.requests.filter((r) => r.url === '/api/login').length });
    await press(tab, '^OK$');
    tab.ws.close();
  }
}

async function unitsMenuFlows(expect) {
  for (const [width, height, mobile] of [[390, 844, true], [1280, 800, false]]) {
    const tab = await openTab(width, height, mobile, false, false, { theme: 'md' });
    const before = await tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      const { deviceStore } = await import('/src/lib/device-store.js');
      const { unitSystem, length, temperature, pressure, volume, weight } = logbook.prefs;
      return {
        prefs: { unitSystem, length, temperature, pressure, volume, weight },
        core: deviceStore.getItem('bc.corePrefs'),
        app: deviceStore.getItem('bc.appSettings'),
      };
    });
    await tab.run(async (mobile) => {
      window.__unitsErrors = [];
      window.addEventListener('error', (event) => window.__unitsErrors.push(event.message));
      (await import('/src/lib/navigation.svelte.js')).openOver(mobile ? '/settings/units' : '/settings/');
    }, mobile);
    await sleep(1200);
    if (!mobile) {
      await tab.run(() => {
        document.querySelector('#view-account').f7View.router.navigate('/settings/units');
      });
      await sleep(900);
    }
    await tab.run(() => {
      const imperial = [...document.querySelectorAll('.bc-settings--segmented [role="radio"]')].find((el) => /impérial|imperial/i.test(el.textContent));
      if (!imperial) throw new Error('imperial unit system missing');
      imperial.click();
    });
    await sleep(700);
    await tab.run(() => {
      const row = [...document.querySelectorAll('.bc-settings--row')].find((el) => /température|temperature/i.test(el.textContent));
      if (!row) throw new Error('temperature row missing');
      row.click();
    });
    await sleep(300);
    await tab.run(() => {
      const option = [...document.querySelectorAll('.bc-row-menu [role="option"]')].find((el) => /°C/.test(el.textContent));
      if (!option) throw new Error('Celsius option missing');
      option.click();
    });
    await sleep(700);
    const result = await tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      const row = [...document.querySelectorAll('.bc-settings--row')].find((el) => /température|temperature/i.test(el.textContent));
      return {
        system: logbook.prefs.unitSystem,
        temperature: logbook.prefs.temperature,
        length: logbook.prefs.length,
        focused: document.activeElement === row,
        errors: window.__unitsErrors.join(' | '),
      };
    });
    expect(`${width}px: Celsius with imperial units closes cleanly`, { system: 'personalize', temperature: 'C', length: 'ft', focused: true, errors: '' }, result);
    await tab.run(() => {
      const row = [...document.querySelectorAll('.bc-settings--row')].find((el) => /température|temperature/i.test(el.textContent));
      row.click();
    });
    await sleep(300);
    await tab.run(() => document.querySelector('.bc-row-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await sleep(300);
    const cancelled = await tab.run(() => ({
      closed: !document.querySelector('.bc-row-menu'),
      errors: window.__unitsErrors.join(' | '),
    }));
    expect(`${width}px: Escape closes a choice menu cleanly`, { closed: true, errors: '' }, cancelled);
    if (!mobile) {
      await tab.run(() => {
        const router = document.querySelector('#view-account').f7View.router;
        router.back();
        router.back();
      });
      await sleep(1800);
      const state = await tab.run(async () => {
        const { readApp, checkApp } = await import('/src/lib/nav-invariants.js');
        const { traceEvents } = await import('/src/lib/nav-trace.js');
        return {
          problems: checkApp(readApp()).join(' | '),
          broken: traceEvents().filter((event) => event.type === 'broken').map((event) => event.detail).join(' | '),
        };
      });
      expect('tablet: two rapid Back calls from Settings leave navigation sound', { problems: '', broken: '' }, state);
    }
    await tab.run(async (before) => {
      // Through the app, which keeps this device's copy of the core's preferences (bc.corePrefs) in step: restoring the core
      // alone left « personalize, feet » in that copy, which the next block's tab applied.
      const { setCorePrefs } = await import('/src/lib/settings.svelte.js');
      await setCorePrefs(before.prefs.unitSystem === 'personalize' ? before.prefs : { unitSystem: before.prefs.unitSystem });
      const { deviceStore } = await import('/src/lib/device-store.js');
      for (const [key, value] of [['bc.appSettings', before.app]]) {
        if (value === null) deviceStore.removeItem(key);
        else deviceStore.setItem(key, value);
      }
    }, before);
    await sleep(200);
    tab.ws.close();
  }
}

async function computerPhotoFlows(expect) {
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await tab.run(async () => {
    const { useStorage, getCatalog } = await import('/src/lib/dc-images.js');
    useStorage({
      getText: async () => JSON.stringify([{ vendor: 'Test', product: 'Sample', slug: 'sample', hasImage: true }]),
      putText: async () => {},
      imageUrl: async () => 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/%3E',
      putImage: async () => {},
    });
    await getCatalog();
    const { logbook } = await import('/src/lib/logbook.svelte.js');
    document.querySelector('#view-logbook').f7View.router.navigate(`/dives/${logbook.dives[0].id}`);
  });
  await sleep(1200);
  await tab.run(() => {
    const button = document.querySelector('.bc-dive-detail--desk-tabs [data-tab="equipment"]');
    if (!button) throw new Error('desktop equipment tab missing');
    button.click();
  });
  await sleep(800);
  const state = await tab.run(() => {
    const row = document.querySelector('.bc-desktop-dive-fields--computer[data-field="computer"]');
    const image = row?.querySelector('.bc-dc-tile img');
    return { named: !!row?.textContent.includes('Sample'), photo: !!image && image.getAttribute('src')?.startsWith('data:image/svg+xml') };
  });
  expect('desktop equipment shows the computer photo beside its name', { named: true, photo: true }, state);
  tab.ws.close();
}

async function profileInsetsFlows(expect) {
  for (const [label, width, height] of [['landscape narrow', 1000, 700], ['landscape', 1280, 800], ['portrait', 800, 1280]]) {
    for (const [route, bar] of [['/profile', 'none'], ['/profile/maintenance/', 'none'], ['/profile/certs/', 'main'], ['/profile/gear/new', 'steps']]) {
      const tab = await openPlusTab(width, height, false, false, false, { theme: 'md' });
      await tab.run(async (path) => {
        window.__bcSetInsets({ top: 24, bottom: 48, left: 0, right: 0 });
        (await import('/src/lib/navigation.svelte.js')).openOver(path);
      }, route);
      await sleep(1600);
      const state = await tab.run(({ kind, portrait, path }) => {
        const page = [...document.querySelectorAll('.view.tab-active > .page-current')].find((item) => item.getBoundingClientRect().width > 0);
        const frame = page?.querySelector('.bc-pf')?.getBoundingClientRect();
        const nav = page?.querySelector('.bc-profile-nav')?.getBoundingClientRect();
        const back = portrait
          ? path === '/profile' && page?.querySelector(':scope > .navbar .left .back')
          : page?.querySelector('.bc-profile-nav--back');
        const add = page?.querySelector('.bc-gear-list--add, .fab:not([style*="display: none"])')?.getBoundingClientRect();
        const navbar = page?.querySelector(':scope > .navbar')?.getBoundingClientRect();
        const inner = page?.querySelector(':scope > .navbar .navbar-inner')?.getBoundingClientRect();
        const box = page?.querySelector('.bc-pf--box')?.getBoundingClientRect();
        const bottom = innerHeight - 48;
        const near = (a, b) => Math.abs(a - b) < 2;
        return {
          frame: portrait ? !frame : !!frame && near(frame.top, 24) && near(frame.bottom, bottom),
          back: !back,
          add: !add || add.bottom <= bottom,
          main: (!portrait && kind !== 'main') || (!!navbar && !!inner && inner.top + parseFloat(getComputedStyle(page.querySelector(':scope > .navbar .navbar-inner')).paddingTop) >= 24),
          // A new piece is a two-step dialog with its own header (task 2026-11-22-324): no page bar, the box inside the system bars.
          dialog: portrait || (kind !== 'dialog' && kind !== 'steps') || (kind === 'steps' ? !navbar && !!box && box.top >= 24 && box.bottom <= bottom : !!navbar && !!box && near(navbar.top, box.top) && box.top >= 24 && box.bottom <= bottom),
          navWidth: portrait || (!!nav && near(nav.width, innerWidth >= 1200 ? 350 : 320)),
          barAligned: portrait || kind !== 'main' || (!!nav && !!navbar && near(nav.right, navbar.left)),
        };
      }, { kind: bar, portrait: label === 'portrait', path: route });
      expect(`${label} ${route}: profile panes and controls avoid system bars`, { frame: true, back: true, add: true, main: true, dialog: true, navWidth: true, barAligned: true }, state);
      if (label === 'landscape' && bar === 'steps') {
        const changed = await tab.run(() => {
          window.__bcSetInsets({ top: 40, bottom: 20, left: 0, right: 0 });
          const page = document.querySelector('.view.tab-active > .page-current:has(.bc-pf)');
          const frame = page.querySelector('.bc-pf').getBoundingClientRect();
          const box = page.querySelector('.bc-pf--box').getBoundingClientRect();
          return {
            frame: Math.abs(frame.top - 40) < 2 && Math.abs(frame.bottom - (innerHeight - 20)) < 2,
            dialog: box.top >= 40 && box.bottom <= innerHeight - 20,
          };
        });
        expect('landscape: profile dialog follows changed system insets', { frame: true, dialog: true }, changed);
      }
      tab.ws.close();
    }
  }
}

async function gearAddFlows(expect) {
  for (const [label, width, height, desktop, theme] of [['Android tablet', 1280, 800, false, 'md'], ['desktop', 1400, 900, true, 'md']]) {
    const tab = await openPlusTab(width, height, false, false, desktop, { theme });
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/'));
    await sleep(1600);
    const geometry = await tab.run(() => {
      const button = document.querySelector('.page-current .bc-gear-list--add');
      if (!button) return { visible: false, contentWidth: false, right: false };
      const rect = button.getBoundingClientRect();
      const panel = button.closest('.bc-gear-list').getBoundingClientRect();
      const nav = document.querySelector('.page-current .bc-profile-nav').getBoundingClientRect();
      const icon = button.querySelector('svg').getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(button.lastChild);
      const text = range.getBoundingClientRect();
      const style = getComputedStyle(button);
      const expectedWidth = icon.width + text.width + parseFloat(style.columnGap) + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      return {
        visible: rect.width > 0 && rect.height > 0,
        contentWidth: Math.abs(rect.width - expectedWidth) < 2,
        right: Math.abs(panel.right - rect.right - 24) < 2,
        navWidth: nav.width,
      };
    });
    expect(`${label}: gear Add fits its content at the right of the list`, { visible: true, contentWidth: true, right: true }, geometry);
    expect(`${label}: profile navigation has the expected width`, { navWidth: desktop ? 330 : 350 }, geometry);
    const avatar = await tab.run(() => {
      const circle = document.querySelector('.bc-account-avatar--rail .bc-account-avatar--circle');
      const target = document.querySelector('.bc-account-avatar--rail')?.getBoundingClientRect();
      const rail = document.querySelector('.bc-nav-rail--rail')?.getBoundingClientRect();
      const rect = circle?.getBoundingClientRect();
      return { circle: rect ? Math.round(rect.width) : 0, target: target ? Math.round(target.width) : 0, inRail: !!rect && !!rail && rect.left >= rail.left && rect.right <= rail.right };
    });
    expect(`${label}: the account button of the rail is 72 dp (64 dp on the desktop) in an 80 dp target`, { circle: desktop ? 64 : 72, target: 80, inRail: true }, avatar);
    await tab.run(() => document.querySelector('.page-current .bc-gear-list--add').click());
    await sleep(1000);
    expect(`${label}: gear Add opens the new piece`, { opened: true }, { opened: await tab.run(() => !!document.querySelector('.page-current[data-name="profile-piece-edit"], .page-current.bc-piece-edit, .bc-piece-edit--tiles')) });
    tab.ws.close();
  }
}

async function certsFabFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of [['Android phone', 390, 844, true, false, 'md'], ['tablet landscape', 1280, 800, false, false, 'md']]) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    // Each device starts with no certification: the tabs share the browser storage, and the phone adds one further down.
    await tab.run(() => new Promise((resolve) => {
      const open = indexedDB.open('benthic-files');
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const db = open.result;
        const names = [...db.objectStoreNames];
        if (!names.length) return (db.close(), resolve(null));
        const tx = db.transaction(names, 'readwrite');
        for (const name of names) tx.objectStore(name).clear();
        tx.oncomplete = tx.onerror = () => (db.close(), resolve(null));
      };
    }));
    await tab.send('Page.reload');
    await sleep(2500);
    await makePlus(tab);
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openOver('/profile/certs/'));
    await sleep(1600);
    const position = await tab.run(() => {
      const page = document.querySelector('.page-current.bc-docs');
      const fab = page?.querySelector('.bc-fab-add');
      const rect = fab?.getBoundingClientRect();
      const bounds = page?.getBoundingClientRect();
      return {
        visible: !!rect && rect.width > 0 && rect.height > 0,
        bottomRight: !!rect && !!bounds && bounds.right - rect.right >= 0 && bounds.right - rect.right <= 64 && bounds.bottom - rect.bottom >= 0 && bounds.bottom - rect.bottom <= 64,
        oldButton: !!page?.querySelector('.bc-docs--wide-bar'),
      };
    });
    expect(`${label}: the Add FAB is at the bottom right`, { visible: true, bottomRight: true, oldButton: false }, position);
    const empty = await tab.run(() => {
      const page = document.querySelector('.page-current.bc-docs');
      const content = page.querySelector('.bc-docs--content').getBoundingClientRect();
      const panel = page.querySelector('.bc-pf--main') || page.querySelector('.page-content');
      const bounds = panel.getBoundingClientRect();
      const style = getComputedStyle(panel);
      const top = bounds.top + parseFloat(style.paddingTop);
      const bottom = bounds.bottom - parseFloat(style.paddingBottom);
      const state = page.querySelector('.bc-docs--empty');
      const first = state?.firstElementChild?.getBoundingClientRect();
      const last = state?.lastElementChild?.getBoundingClientRect();
      return { shown: !!state, fits: Math.abs(content.top - top) < 2 && Math.abs(content.bottom - bottom) < 2, centred: !!first && !!last && Math.abs((first.top + last.bottom) / 2 - (top + bottom) / 2) < 2 };
    });
    expect(`${label}: empty state is centred in its panel`, { shown: true, fits: true, centred: true }, empty);
    const appearance = await tab.run(async () => {
      const page = document.querySelector('.page-current.bc-docs');
      const button = page.querySelector('.bc-fab-add a');
      const sample = document.createElement('span');
      sample.style.backgroundColor = 'var(--bc-secondary-container)';
      sample.style.color = 'var(--bc-on-secondary-container)';
      page.append(sample);
      const root = document.documentElement;
      const wasDark = root.classList.contains('dark');
      const colours = async (dark) => {
        root.classList.toggle('dark', dark);
        await new Promise((resolve) => setTimeout(resolve, 500));
        const actual = getComputedStyle(button);
        const expected = getComputedStyle(sample);
        const values = { background: actual.backgroundColor, expectedBackground: expected.backgroundColor, text: actual.color, expectedText: expected.color };
        return { matches: values.background === values.expectedBackground && values.text === values.expectedText, values };
      };
      const light = await colours(false);
      const dark = await colours(true);
      const result = { light: light.matches, dark: dark.matches, note: !!page.querySelector('.bc-docs--note'), darkValues: dark.values };
      root.classList.toggle('dark', wasDark);
      sample.remove();
      return result;
    });
    expect(`${label}: Add uses the blue container in both themes and the note is absent`, { light: true, dark: true, note: false }, appearance);
    if (theme === 'md') {
      const spacing = await tab.run(() => {
        const button = document.querySelector('.page-current.bc-docs .bc-fab-add a');
        const rect = button.getBoundingClientRect();
        const icon = button.querySelector('i').getBoundingClientRect();
        const text = button.querySelector('.fab-text').getBoundingClientRect();
        const near = (a, b) => Math.abs(a - b) < 1;
        return { height: near(rect.height, 56), icon: near(icon.width, 24) && near(icon.height, 24), start: near(icon.left - rect.left, 16), gap: near(text.left - icon.right, 8), end: near(rect.right - text.right, 16) };
      });
      expect(`${label}: Add has Expressive small extended FAB spacing`, { height: true, icon: true, start: true, gap: true, end: true }, spacing);
    }
    await tab.run(() => document.querySelector('.page-current.bc-docs .bc-fab-add a').click());
    await sleep(500);
    const sheet = await tab.run(() => document.querySelectorAll('.bc-doc-choice.modal-in .bc-doc-choice--option').length);
    expect(`${label}: Add opens the document choices`, { count: 4 }, { count: sheet });
    // Decided on 29 November 2026: every bottom sheet of a tablet or a desktop is centred, 640 wide, 28 px top corners, with the 32 x 4 handle in a 48 px target.
    const bottom = await tab.run(() => {
      const el = document.querySelector('.bc-doc-choice.modal-in');
      const r = el.getBoundingClientRect();
      const h = el.querySelector('.bc-dialog-handle');
      const hr = h?.getBoundingClientRect();
      const bar = h?.querySelector('.bc-dialog-handle--bar')?.getBoundingClientRect();
      return { centred: Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2, width: Math.round(r.width), radius: getComputedStyle(el).borderTopLeftRadius, target: !!hr && Math.round(hr.height) === 48, bar: !!bar && Math.round(bar.width) === 32 && Math.round(bar.height) === 4, shown: !!hr && hr.width > 0 };
    });
    expect(`${label}: the document choices are a bottom dialog on a tablet, centred, 640 wide, 28 px corners, with the handle`, label.startsWith('tablet') ? { centred: true, width: 640, radius: '28px', target: true, bar: true, shown: true } : { centred: true, width: 390, radius: '28px', target: false, bar: false, shown: false }, bottom);
    if (label.startsWith('tablet')) {
      await tab.run(() => document.querySelector('.bc-doc-choice.modal-in .bc-dialog-handle').click());
      await sleep(600);
      expect(`${label}: tapping the handle closes the document choices`, { count: 0 }, { count: await tab.run(() => document.querySelectorAll('.bc-doc-choice.modal-in').length) });
      await tab.run(() => document.querySelector('.page-current.bc-docs .bc-fab-add a').click());
      await sleep(500);
    }
    // Through the inventory, not on the state alone: since 26 November 2026 the Équipement page stands behind on wide
    // screens, and its next load reads the read-only state back from the inventory.
    await tab.run(async () => {
      const { setReadOnly } = await import('/src/lib/inventory.svelte.js');
      await setReadOnly(true);
    });
    await sleep(100);
    const hidden = await tab.run(() => getComputedStyle(document.querySelector('.page-current.bc-docs .bc-fab-add')).display === 'none');
    expect(`${label}: read-only hides Add`, { hidden: true }, { hidden });
    await tab.run(async () => {
      const { setReadOnly } = await import('/src/lib/inventory.svelte.js');
      const { changeProfile } = await import('/src/lib/profile.svelte.js');
      await setReadOnly(false);
      await changeProfile((profile) => profile.saveCertification({ agency: 'PADI', level: 'Open Water', number: 'test-1' }));
    });
    await sleep(300);
    const populated = await tab.run(() => {
      const page = document.querySelector('.page-current.bc-docs');
      return { empty: !!page.querySelector('.bc-docs--empty'), card: !!page.querySelector('.bc-docs--card') };
    });
    expect(`${label}: a saved document replaces the empty state`, { empty: false, card: true }, populated);
    // The card's sheet has the Back arrow in its bar, also in the pane beside the profile (android-tablette-profil-brevet-paysage).
    await tab.run(() => document.querySelector('.page-current.bc-docs .bc-docs--card').click());
    await sleep(1200);
    const certSheet = await tab.run(() => {
      const page = document.querySelector('.page-current.bc-cert');
      const back = page?.querySelector(':scope > .navbar .left .bc-cert--back');
      const rect = back?.getBoundingClientRect();
      return { sheet: !!page, back: !!rect && rect.width > 0 && getComputedStyle(back.closest('.left')).display !== 'none' };
    });
    expect(`${label}: a card’s sheet shows the Back arrow`, { sheet: true, back: true }, certSheet);
    await tab.run(() => document.querySelector('.page-current.bc-cert > .navbar .left .bc-cert--back').click());
    await sleep(1200);
    expect(`${label}: the Back arrow returns to the list`, { list: true }, { list: await tab.run(() => !!document.querySelector('.page-current.bc-docs')) });
    tab.ws.close();
  }
}

async function certFullScreenFlows(expect) {
  // A card with both sides photographed: a tap on the photo opens it full screen, a swipe either way shows the other
  // side (as a tap does), and turning the phone keeps the viewer over everything (report of 19 December 2026).
  for (const [label, theme] of [['Android phone', 'md'], ['iPhone', 'ios']]) {
    const tab = await openPlusTab(390, 844, true, false, false, { theme });
    const id = await tab.run(async () => {
      const jpeg = async (color) => {
        const cv = document.createElement('canvas');
        cv.width = 856;
        cv.height = 540;
        const x = cv.getContext('2d');
        x.fillStyle = color;
        x.fillRect(0, 0, 856, 540);
        const b = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
        return new Uint8Array(await b.arrayBuffer());
      };
      const { changeProfile } = await import('/src/lib/profile.svelte.js');
      const card = await changeProfile((p) => p.saveCertification({ agency: 'PADI', level: 'Open Water', number: 'full-1' }));
      await changeProfile(async (p) => p.saveCertification({ id: card.id, agency: 'PADI', level: 'Open Water', number: 'full-1', photos: { front: await jpeg('#2D6FA8'), back: await jpeg('#8A2A1F') } }));
      (await import('/src/lib/navigation.svelte.js')).openOver('/profile/certs/' + card.id);
      return card.id;
    });
    await sleep(1800);
    const box = await tab.run(() => {
      const r = document.querySelector('.page-current.bc-cert .bc-cert--photo-open')?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    });
    expect(`${label}: the card's photo is a button`, { found: true }, { found: !!box });
    if (!box) { tab.ws.close(); continue; }
    const pageTurn = await tab.run(async () => {
      const verso = [...document.querySelectorAll('.page-current.bc-cert .bc-cert--toggle button')].find((b) => /Verso|Back/.test(b.textContent ?? ''));
      verso?.click();
      await new Promise((r) => setTimeout(r, 40));
      const turning = (document.querySelector('.page-current.bc-cert .bc-cert--flip')?.getAnimations() ?? []).length > 0;
      await new Promise((r) => setTimeout(r, 700));
      return { turning, back: verso?.getAttribute('aria-pressed') === 'true' || verso?.getAttribute('aria-checked') === 'true' || verso?.classList.contains('bc-button-group--chosen') === true };
    });
    expect(`${label}: Recto / Verso turns the card over on its page`, { turning: true }, pageTurn);
    await tab.tapAt(box.x, box.y);
    await sleep(700);
    const side = () => tab.run(() => document.querySelector('.bc-doc-full--image img')?.getAttribute('alt') ?? '');
    const opened = await tab.run(() => {
      const viewer = document.querySelector('.bc-doc-full');
      return { open: !!viewer, outsideViews: !!viewer && !viewer.closest('.view, .page') };
    });
    expect(`${label}: a tap on the photo opens it full screen, over the views`, { open: true, outsideViews: true }, opened);
    const first = await side();
    await tab.swipe(300, 80, 420);
    await sleep(800);
    const second = await side();
    await tab.swipe(80, 300, 420);
    await sleep(800);
    const third = await side();
    await tab.tapAt(195, 420);
    const turning = await tab.run(() => (document.querySelector('.bc-doc-full--space')?.getAnimations() ?? []).some((a) => String(a.effect?.getKeyframes?.()[0]?.transform ?? '').includes('rotateY')));
    await sleep(600);
    const fourth = await side();
    expect(`${label}: the card turns over about the vertical axis`, { turning: true }, { turning });
    expect(`${label}: a swipe left, a swipe right and a tap each show the other side`, { left: true, right: true, tap: true }, { left: !!first && second !== first, right: third === first, tap: fourth === second });
    expect(`${label}: the swipe in the viewer does not move the page under it`, { cert: true }, { cert: await tab.run(() => !!document.querySelector('.page-current.bc-cert')) });
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await sleep(800);
    const landscape = await tab.run(() => {
      const viewer = document.querySelector('.bc-doc-full');
      const points = [[10, 10], [422, 10], [834, 195], [10, 380], [422, 380], [834, 380]];
      const img = viewer?.querySelector('.bc-doc-full--image img')?.getBoundingClientRect();
      const space = viewer?.querySelector('.bc-doc-full--space')?.getBoundingClientRect();
      return {
        covered: !!viewer && points.every(([x, y]) => viewer.contains(document.elementFromPoint(x, y))),
        fills: !!img && !!space && (Math.abs(img.width - space.width) < 2 || Math.abs(img.height - space.height) < 2),
      };
    });
    expect(`${label}: turned to landscape, the viewer covers the whole screen and the card fills its space`, { covered: true, fills: true }, landscape);
    await tab.run((id) => import('/src/lib/profile.svelte.js').then(({ changeProfile }) => changeProfile((p) => p.deleteCertification(id))), id);
    tab.ws.close();
  }
}

async function certSwipeFlows(expect) {
  // On a phone, a swipe left or right on a certification's page shows the next or previous card of « Brevets et
  // documents », in the list's order, as the dive page does (lib/page-swipe.js, request of 20 December 2026); a swipe
  // that starts on the photo does it too, and the last card only gives a little. Back then goes to the list.
  for (const [label, theme] of [['Android phone', 'md'], ['iPhone', 'ios']]) {
    const tab = await openPlusTab(390, 844, true, false, false, { theme });
    await tab.run(() => new Promise((resolve) => {
      const open = indexedDB.open('benthic-files');
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const db = open.result;
        const names = [...db.objectStoreNames];
        if (!names.length) return (db.close(), resolve(null));
        const tx = db.transaction(names, 'readwrite');
        for (const name of names) tx.objectStore(name).clear();
        tx.oncomplete = tx.onerror = () => (db.close(), resolve(null));
      };
    }));
    await tab.send('Page.reload');
    await sleep(2500);
    await makePlus(tab);
    const ids = await tab.run(async () => {
      const cv = document.createElement('canvas');
      cv.width = 856;
      cv.height = 540;
      const x = cv.getContext('2d');
      x.fillStyle = '#2D6FA8';
      x.fillRect(0, 0, 856, 540);
      const b = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
      const front = new Uint8Array(await b.arrayBuffer());
      const { changeProfile } = await import('/src/lib/profile.svelte.js');
      const made = [];
      for (const [number, issuedOn] of [['swipe-1', '2001-05-01'], ['swipe-2', '2005-06-02'], ['swipe-3', '2010-07-03']]) {
        const card = await changeProfile((p) => p.saveCertification({ agency: 'PADI', level: 'Open Water', number, issuedOn }));
        made.push(card.id);
      }
      await changeProfile((p) => p.saveCertification({ id: made[1], agency: 'PADI', level: 'Open Water', number: 'swipe-2', issuedOn: '2005-06-02', photos: { front } }));
      (await import('/src/lib/navigation.svelte.js')).openOver('/profile/certs/');
      return made;
    });
    await sleep(1600);
    await settled(tab, `${label}: the certifications list`, { route: '/profile/certs/', setup: true });
    await tapText(tab, 'swipe-1', '.page-current.bc-docs');
    await settled(tab, `${label}: the first card is open`, { route: `/profile/certs/${ids[0]}` });
    await tab.swipe(330, 60, 640);
    await settled(tab, `${label}: a swipe left shows the next card`, { route: `/profile/certs/${ids[1]}` });
    await sleep(600);
    const photo = await tab.run(() => {
      const r = document.querySelector('.page-current.bc-cert .bc-cert--photo-open')?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    });
    expect(`${label}: the middle card has its photo`, { found: true }, { found: !!photo });
    if (photo) {
      await tab.swipe(330, 60, photo.y);
      await settled(tab, `${label}: a swipe that starts on the photo shows the next card`, { route: `/profile/certs/${ids[2]}` });
      expect(`${label}: the swipe on the photo does not open it full screen`, { open: false }, { open: await tab.run(() => !!document.querySelector('.bc-doc-full')) });
    }
    await tab.swipe(330, 60, 640);
    await settled(tab, `${label}: the last card only gives a little`, { route: `/profile/certs/${ids[2]}` });
    await tab.swipe(60, 330, 640);
    await settled(tab, `${label}: a swipe right shows the previous card`, { route: `/profile/certs/${ids[1]}` });
    await tab.run(() => document.querySelector('.page-current.bc-cert .bc-cert--back')?.click());
    await settled(tab, `${label}: Back goes to the list, not to the cards seen before`, { route: '/profile/certs/' });
    await tab.run((made) => import('/src/lib/profile.svelte.js').then(async ({ changeProfile }) => { for (const id of made) await changeProfile((p) => p.deleteCertification(id)); }), ids);
    tab.ws.close();
  }
}

async function certificationAgencyFlows(expect) {
  // The agencies and their levels are in tests/app/cert-agencies.test.mjs; one layout shows that the form uses them.
  for (const [label, width, height, mobile, desktop] of [['phone', 390, 844, true, false]]) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme: 'md' });
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/certs/new'); });
    await sleep(1600);
    await tab.run(() => {
      const input = document.querySelector('.bc-cert-edit .bc-combo-field input');
      if (!input) throw new Error('agency field missing');
      input.focus();
    });
    await sleep(300);
    const menu = await tab.run(() => {
      const options = [...document.querySelectorAll('.bc-combo-field--menu [role="option"]')];
      const { lang } = document.documentElement;
      return {
        sorted: options.every((o, i) => i === 0 || options[i - 1].textContent.trim().localeCompare(o.textContent.trim(), lang, { sensitivity: 'base' }) <= 0),
        fqas: options.some((o) => o.textContent.trim().startsWith('FQAS ·')),
        other: options.some((o) => /^(Other agency|Autre agence)$/.test(o.textContent.trim())),
      };
    });
    expect(`${label}: certification agencies`, { sorted: true, fqas: true, other: false }, menu);
    await tab.run(() => [...document.querySelectorAll('.bc-combo-field--menu [role="option"]')].find((o) => o.textContent.trim().startsWith('FQAS ·')).click());
    await sleep(200);
    await tab.run(() => document.querySelectorAll('.bc-cert-edit .bc-combo-field input')[1].focus());
    await sleep(200);
    const levels = await tab.run(() => [...document.querySelectorAll('.bc-combo-field--menu [role="option"]')].map((o) => o.textContent.trim()));
    expect(`${label}: levels match the agency`, { fqas: true, cdaa: false }, { fqas: levels.includes('Plongeur classe A'), cdaa: levels.includes('Advanced Cave Diver') });
    await tab.run(() => {
      const input = document.querySelectorAll('.bc-cert-edit .bc-combo-field input')[1];
      input.value = 'Custom level';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.blur();
    });
    await sleep(250);
    expect(`${label}: an unlisted level can be entered`, { value: 'Custom level' }, { value: await tab.run(() => document.querySelectorAll('.bc-cert-edit .bc-combo-field input')[1].value) });
    await tab.run((agencyName) => {
      const [agency] = document.querySelectorAll('.bc-cert-edit .bc-combo-field input');
      agency.focus();
      agency.value = agencyName;
      agency.dispatchEvent(new Event('input', { bubbles: true }));
      agency.blur();
      const instructorNumber = document.querySelectorAll('.bc-cert-edit .bc-text-field input')[2];
      instructorNumber.value = 'instructor-42';
      instructorNumber.dispatchEvent(new Event('input', { bubbles: true }));
    }, `Custom agency ${label}`);
    await sleep(250);
    await tab.run(() => {
      const save = document.querySelector('.bc-cert-edit--save');
      if (!save || save.disabled) throw new Error('certificate cannot be saved');
      save.click();
    });
    await sleep(1000);
    const saved = await tab.run(async (agencyName) => {
      const { services } = await import('/src/lib/profile.svelte.js');
      const card = (await services().profile.listCertifications()).find((c) => c.agencyName === agencyName && c.level === 'Custom level');
      return card && { id: card.id, agency: card.agency, agencyName: card.agencyName, level: card.level, number: card.number, instructorNumber: card.instructorNumber };
    }, `Custom agency ${label}`);
    expect(`${label}: the issuing instructor number is saved without a diver number`, { agency: 'other', agencyName: `Custom agency ${label}`, level: 'Custom level', number: '', instructorNumber: 'instructor-42' }, saved || {});
    if (!saved) throw new Error('saved certificate missing');
    await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/certs/${id}/edit`); }, saved.id);
    await sleep(1200);
    const reopened = await tab.run(() => [...document.querySelectorAll('.bc-cert-edit .bc-combo-field input')].map((input) => input.value));
    expect(`${label}: custom values reopen`, { agency: `Custom agency ${label}`, level: 'Custom level' }, { agency: reopened[0], level: reopened[1] });
    expect(`${label}: the instructor number reopens`, { number: 'instructor-42' }, { number: await tab.run(() => document.querySelectorAll('.bc-cert-edit .bc-text-field input')[2].value) });
    await tab.run((number) => {
      const input = document.querySelector('.bc-cert-edit .bc-combo-field input');
      input.focus();
      input.value = 'FQAS';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const field = document.querySelector('.bc-cert-edit .bc-text-field input');
      field.value = number;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }, `test-${label}`);
    await sleep(200);
    await tab.run(() => [...document.querySelectorAll('.bc-combo-field--menu [role="option"]')].find((o) => o.textContent.trim().startsWith('FQAS ·')).click());
    await sleep(200);
    await tab.run(() => document.querySelector('.bc-cert-edit--save').click());
    await sleep(1000);
    const updated = await tab.run(async (id) => {
      const { services } = await import('/src/lib/profile.svelte.js');
      const card = await services().profile.getCertification(id);
      return card && { agency: card.agency, agencyName: card.agencyName, level: card.level, number: card.number, instructorNumber: card.instructorNumber };
    }, saved.id);
    expect(`${label}: a selected agency keeps its identifier and a number can be added`, { agency: 'FQAS', agencyName: '', level: 'Custom level', number: `test-${label}`, instructorNumber: 'instructor-42' }, updated || {});
    tab.ws.close();
  }
}

async function gearTypeDialogFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of [
    ['Android phone', 390, 844, true, false, 'md'],
    ['Android tablet', 1280, 800, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ]) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/new'); });
    await waitIn(tab, () => document.querySelectorAll('.page-current.bc-piece-edit .bc-piece-edit--tile').length > 0);
    const initial = await tab.run(() => {
      const page = document.querySelector('.page-current.bc-piece-edit');
      window.__gearSurface = page.querySelector('.bc-piece-edit--stage');
      return { save: !!page.querySelector('.bc-piece-edit--save'), selected: !!page.querySelector('.bc-piece-edit--tile[aria-checked="true"]') };
    });
    expect(`${label}: a type must be chosen first`, { save: false, selected: false }, initial);
    const selectType = async (type) => {
      const animation = await tab.run(async (type) => {
        const page = document.querySelector('.page-current.bc-piece-edit');
        const { t } = await import('/src/lib/i18n.js');
        const label = t(`gear.pieceNew.tile.${type}`);
        const tiles = [...page.querySelectorAll('.bc-piece-edit--tile')];
        const tile = tiles.find((element) => element.textContent.trim() === label);
        if (!tile) throw new Error(`Missing tile ${type}`);
        tile.click();
        // The incoming step, read as soon as it is there (a fixed 50 ms missed it under load).
        let incoming = null;
        for (let i = 0; i < 40 && !incoming; i++) {
          await new Promise((resolve) => setTimeout(resolve, 25));
          incoming = page.querySelector('.bc-piece-edit--in-forward');
        }
        return incoming ? getComputedStyle(incoming).animationName : '';
      }, type);
      await sleep(600);
      return animation;
    };
    const animation = await selectType('suit');
    if (theme === 'md') expect(`${label}: the form uses the Expressive shared-axis motion`, { animated: true }, { animated: animation.includes('bc-piece-in-forward') && animation.includes('bc-piece-fade-in') });
    const fields = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const page = document.querySelector('.page-current.bc-piece-edit');
      const stage = page.querySelector('.bc-piece-edit--stage');
      // A date is a button field (DateField), not a <label> + input: its label is read from the button.
      const labels = [...stage.querySelectorAll('label, .bc-button-field--label')].map((element) => element.textContent.trim());
      return {
        sameSurface: stage === window.__gearSurface,
        step: stage.dataset.step,
        nestedDialog: !!document.querySelector('.bc-piece-type-dialog'),
        brand: labels.includes(t('gear.pieceEdit.brand')),
        serial: labels.includes(t('gear.pieceEdit.serialOptional')),
        suit: !!stage.querySelector('.bc-piece-edit--segments'),
        photo: !!stage.querySelector('[data-testid="piece-picture"]'),
        common: labels.includes(t('gear.pieceEdit.purchasedOn')),
      };
    });
    expect(`${label}: choosing a suit transitions to its form in the same surface`, { sameSurface: true, step: 'form', nestedDialog: false, brand: true, serial: true, suit: true, photo: false, common: true }, fields);
    await tab.run(async (name) => {
      const { t } = await import('/src/lib/i18n.js');
      const dialog = document.querySelector('.page-current .bc-piece-edit--stage');
      const input = (key) => {
        const label = [...dialog.querySelectorAll('label')].find((element) => element.textContent.trim() === t(key));
        if (!label) throw new Error(`Missing label ${key}`);
        return document.getElementById(label.htmlFor);
      };
      for (const [key, value] of [['gear.pieceEdit.brand', name], ['gear.pieceEdit.model', 'Dialog model'], ['gear.pieceEdit.serialOptional', 'S-123']]) {
        const field = input(key);
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }
      [...dialog.querySelectorAll('button')].find((button) => button.textContent.trim() === t('gear.fieldOption.suitType.dry')).click();
    }, `Dialog ${label}`);
    await tab.run(() => window.dispatchEvent(new Event('bc:back')));
    await sleep(600);
    expect(`${label}: Back returns to the type choices`, { step: 'choose' }, { step: await tab.run(() => document.querySelector('.page-current .bc-piece-edit--stage').dataset.step) });
    await selectType('suit');
    const reopened = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const dialog = document.querySelector('.page-current .bc-piece-edit--stage');
      const label = [...dialog.querySelectorAll('label')].find((element) => element.textContent.trim() === t('gear.pieceEdit.brand'));
      return { brand: document.getElementById(label.htmlFor).value };
    });
    expect(`${label}: returning to the same type keeps entered fields`, { brand: `Dialog ${label}` }, reopened);
    await tab.run(() => document.querySelector('.page-current .bc-piece-edit--save').click());
    await sleep(900);
    const saved = await tab.run(async (name) => {
      const { gear } = await import('/src/lib/inventory.svelte.js');
      const piece = gear.pieces.find((item) => item.brand === name && item.model === 'Dialog model');
      return { found: !!piece, type: piece?.type, serial: piece?.serial, suitType: piece?.details?.suitType };
    }, `Dialog ${label}`);
    expect(`${label}: the piece saves its type details`, { found: true, type: 'suit', serial: 'S-123', suitType: 'dry' }, saved);
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/new'); });
    await waitIn(tab, () => document.querySelectorAll('.page-current.bc-piece-edit .bc-piece-edit--tile').length > 0);
    await selectType('other');
    const otherFields = await tab.run(async (name) => {
      const { t } = await import('/src/lib/i18n.js');
      const page = document.querySelector('.page-current.bc-piece-edit');
      const labels = [...page.querySelectorAll('label')];
      const nameLabel = labels.find((element) => element.textContent.trim() === t('gear.pieceNew.otherName'));
      if (!nameLabel) throw new Error('Missing other piece name');
      const input = document.getElementById(nameLabel.htmlFor);
      input.value = name;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        typeName: labels.some((element) => element.textContent.trim() === t('gear.field.typeName')),
        photo: !!page.querySelector('[data-testid="piece-picture"]'),
        name: !!input,
      };
    }, `Other ${label}`);
    expect(`${label}: a new Other piece has a name and photo but no type name field`, { typeName: false, photo: true, name: true }, otherFields);
    await tab.run(() => document.querySelector('.page-current .bc-piece-edit--save').click());
    await sleep(900);
    const other = await tab.run(async (name) => {
      const { gear } = await import('/src/lib/inventory.svelte.js');
      const item = gear.pieces.find((piece) => piece.type === 'other' && piece.name === name);
      return item && { id: item.id, name: item.name, typeName: item.details?.typeName ?? '' };
    }, `Other ${label}`);
    expect(`${label}: the Other piece saves its name without a type name`, { name: `Other ${label}`, typeName: '' }, other ? { name: other.name, typeName: other.typeName } : {});
    if (label === 'Android tablet' && other) {
      await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}/edit`); }, other.id);
      await sleep(1000);
      const editType = await tab.run(async () => {
        const { t } = await import('/src/lib/i18n.js');
        const page = document.querySelector('.page-current.bc-piece-edit');
        const fieldLabel = [...page.querySelectorAll('label')].find((element) => element.textContent.trim() === t('gear.field.typeName'));
        if (!fieldLabel) return false;
        const input = document.getElementById(fieldLabel.htmlFor);
        input.value = 'Repair kit';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      });
      expect('tablet: an existing Other piece keeps its type name field', { present: true }, { present: editType });
      await tab.run(() => document.querySelector('.page-current .bc-piece-edit--save').click());
      await sleep(900);
      const savedType = await tab.run(async (id) => {
        const { gear } = await import('/src/lib/inventory.svelte.js');
        return gear.pieces.find((piece) => piece.id === id)?.details?.typeName;
      }, other.id);
      expect('tablet: an existing Other piece keeps its type name when saved', { typeName: 'Repair kit' }, { typeName: savedType });
    }
    {
      // Task 2026-11-22-324 and 397: a Recycleur is added with its last service and gets its service reminder; its O₂ cells are a piece of their own.
      await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/new'); });
      await waitIn(tab, () => document.querySelectorAll('.page-current.bc-piece-edit .bc-piece-edit--tile').length > 0);
      if (label === 'Android tablet') {
        const grid = await tab.run(async () => {
          const { t } = await import('/src/lib/i18n.js');
          const page = document.querySelector('.page-current.bc-piece-edit');
          const tiles = [...page.querySelectorAll('.bc-piece-edit--tile')];
          const columns = getComputedStyle(page.querySelector('.bc-piece-edit--tiles')).gridTemplateColumns.split(' ').length;
          return {
            tiles: tiles.length,
            columns,
            title: page.querySelector('.bc-piece-edit--steps-title').textContent.trim(),
            subtitle: page.querySelector('.bc-piece-edit--steps-subtitle')?.textContent.trim(),
            expectedSubtitle: t('gear.pieceNew.step1'),
            close: !!page.querySelector('.bc-piece-edit--close'),
            footer: [...page.querySelectorAll('.bc-piece-edit--steps-footer button')].map((b) => b.textContent.trim()).join('|'),
            expectedFooter: t('dialog.cancel'),
          };
        });
        expect('tablet: step 1 is a grid of 27 types in 4 columns, with its subtitle, a close button and only Annuler', { tiles: 27, columns: 4, title: 'Nouvelle pièce', subtitle: grid.expectedSubtitle, close: true, footer: grid.expectedFooter }, { tiles: grid.tiles, columns: grid.columns, title: grid.title, subtitle: grid.subtitle, close: grid.close, footer: grid.footer });
      }
      await selectType('rebreather');
      if (label === 'Android tablet') {
        const step2 = await tab.run(async () => {
          const { t } = await import('/src/lib/i18n.js');
          const page = document.querySelector('.page-current.bc-piece-edit');
          return {
            footer: [...page.querySelectorAll('.bc-piece-edit--steps-footer button')].map((b) => b.textContent.trim()).join('|'),
            expectedFooter: t('gear.pieceEdit.save'),
            subtitle: !!page.querySelector('.bc-piece-edit--steps-subtitle'),
            back: !!page.querySelector('.bc-piece-edit--back'),
          };
        });
        expect('tablet: step 2 has the back arrow, no subtitle and only Enregistrer', { footer: step2.expectedFooter, subtitle: false, back: true }, { footer: step2.footer, subtitle: step2.subtitle, back: step2.back });
        await tab.run(() => document.querySelector('.page-current .bc-piece-edit--back').click());
        await sleep(600);
        expect('tablet: the back arrow returns to the type grid', { step: 'choose' }, { step: await tab.run(() => document.querySelector('.page-current .bc-piece-edit--stage').dataset.step) });
        await selectType('rebreather');
      }
      await tab.run(async (label) => {
        const { t } = await import('/src/lib/i18n.js');
        const page = document.querySelector('.page-current.bc-piece-edit');
        const input = (key) => {
          const l = [...page.querySelectorAll('label')].find((element) => element.textContent.trim() === t(key));
          if (!l) throw new Error('Missing label ' + key);
          return document.getElementById(l.htmlFor);
        };
        for (const [key, value] of [['gear.pieceEdit.brand', 'rEvo ' + label], ['gear.pieceEdit.model', 'III']]) {
          const field = input(key);
          field.value = value;
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, label);
      // The date is a date field: it opens the date picker, typed in its keyboard mode.
      for (const [key, value] of [['gear.field.lastService', '08/11/2025']]) {
        await tab.run(async (key) => {
          const { t } = await import('/src/lib/i18n.js');
          const button = [...document.querySelectorAll('.page-current.bc-piece-edit button')].find((b) => b.textContent.includes(t(key)));
          if (!button) throw new Error('Missing date field ' + key);
          button.click();
        }, key);
        await sleep(500);
        await tab.run((value) => {
          if (!document.querySelector('.bc-date-picker--input')) document.querySelector('.bc-date-picker--mode').click();
        }, value);
        await sleep(300);
        await tab.run((value) => {
          const input = document.querySelector('.bc-date-picker--input');
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }, value);
        await sleep(200);
        await tab.run(async () => {
          const { t } = await import('/src/lib/i18n.js');
          [...document.querySelectorAll('.bc-date-picker button')].find((b) => b.textContent.trim() === t('dialog.ok')).click();
        });
        await sleep(500);
      }
      if (process.env.BC_SHOTS) await shot(tab, 'piece-form-rebreather-' + label.replace(/ /g, '-'));
      if (process.env.BC_SHOTS) {
        await tab.run(() => { for (const el of document.querySelectorAll('.page-current [data-bc-scroll], .page-current .page-content')) el.scrollTop = el.scrollHeight; });
        await sleep(300);
        await shot(tab, 'piece-form-rebreather-dates-' + label.replace(/ /g, '-'));
      }
      await tab.run(() => document.querySelector('.page-current .bc-piece-edit--save').click());
      await sleep(1200);
      const reb = await tab.run(async (brand) => {
        const { gear, loadInventory } = await import('/src/lib/inventory.svelte.js');
        await loadInventory();
        const piece = gear.pieces.find((item) => item.type === 'rebreather' && item.brand === brand);
        return { found: !!piece, o2CellsMadeOn: piece?.details?.o2CellsMadeOn, o2CellsOn: piece?.details?.o2CellsOn, lastService: piece?.details?.lastService, id: piece?.id };
      }, 'rEvo ' + label);
      expect(label + ': a Recycleur keeps its last service and has no O₂ cells dates', { found: true, o2CellsMadeOn: undefined, o2CellsOn: undefined, lastService: '2025-11-08' }, { found: reb.found, o2CellsMadeOn: reb.o2CellsMadeOn, o2CellsOn: reb.o2CellsOn, lastService: reb.lastService });
      const reminders = await tab.run(async (id) => {
        const { gear, loadInventory } = await import('/src/lib/inventory.svelte.js');
        await loadInventory();
        return gear.maintenance.filter((x) => x.gearId === id).map((x) => [x.task, x.intervalMonths, x.lastDoneOn, x.dueOn ?? null]).sort();
      }, reb.id);
      expect(label + ': a Recycleur gets its service reminder only', { reminders: JSON.stringify([['service', 12, '2025-11-08', null]]) }, { reminders: JSON.stringify(reminders) });
    }
    {
      // Task 397: « Cellules O₂ »: brand, number, the two dates; the card reads the date of the earlier rule; the reminder is saved with them.
      await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/new'); });
      await waitIn(tab, () => document.querySelectorAll('.page-current.bc-piece-edit .bc-piece-edit--tile').length > 0);
      await selectType('o2Cells');
      await tab.run(async (label) => {
        const { t } = await import('/src/lib/i18n.js');
        const page = document.querySelector('.page-current.bc-piece-edit');
        const input = (key) => {
          const l = [...page.querySelectorAll('label')].find((element) => element.textContent.trim() === t(key));
          if (!l) throw new Error('Missing label ' + key);
          return document.getElementById(l.htmlFor);
        };
        for (const [key, value] of [['gear.pieceEdit.brand', 'Cells ' + label], ['gear.field.cellsNumber', 'C-' + label]]) {
          const field = input(key);
          field.value = value;
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, label);
      for (const [key, value] of [['gear.field.cellsMadeOn', '15/12/2025'], ['gear.field.cellsInstalledOn', '14/03/2026']]) {
        await tab.run(async (key) => {
          const { t } = await import('/src/lib/i18n.js');
          const button = [...document.querySelectorAll('.page-current.bc-piece-edit button')].find((b) => b.textContent.includes(t(key)));
          if (!button) throw new Error('Missing date field ' + key);
          button.click();
        }, key);
        await sleep(500);
        await tab.run(() => {
          if (!document.querySelector('.bc-date-picker--input')) document.querySelector('.bc-date-picker--mode').click();
        });
        await sleep(300);
        await tab.run((value) => {
          const input = document.querySelector('.bc-date-picker--input');
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }, value);
        await sleep(200);
        await tab.run(async () => {
          const { t } = await import('/src/lib/i18n.js');
          [...document.querySelectorAll('.bc-date-picker button')].find((b) => b.textContent.trim() === t('dialog.ok')).click();
        });
        await sleep(500);
      }
      const cellsForm = await tab.run(async () => {
        const { t } = await import('/src/lib/i18n.js');
        const page = document.querySelector('.page-current.bc-piece-edit');
        const labels = [...page.querySelectorAll('label, .bc-button-field--label')].map((e) => e.textContent.trim());
        const row = page.querySelector('.bc-piece-edit--date-row');
        const cells = row ? [...row.querySelectorAll('.bc-piece-edit--date-cell')].map((c) => c.getBoundingClientRect()) : [];
        return {
          labels: labels.filter((l) => [t('gear.pieceEdit.brand'), t('gear.field.cellsNumber'), t('gear.field.cellsMadeOn'), t('gear.field.cellsInstalledOn'), t('gear.pieceEdit.note'), t('gear.pieceEdit.model'), t('gear.pieceEdit.serial'), t('gear.pieceEdit.purchasedOn')].includes(l)),
          sameRow: cells.length === 2 && Math.abs(cells[0].top - cells[1].top) < 2 && cells[1].left > cells[0].right - 1,
          photo: !!page.querySelector('[data-testid="piece-picture"]'),
          title: page.querySelector('.bc-piece-edit--reminder-title')?.textContent.trim(),
          line: page.querySelector('.bc-piece-edit--reminder-line')?.textContent.trim(),
          bell: !!page.querySelector('.bc-piece-edit--reminder-bell svg'),
          expected: { brand: t('gear.pieceEdit.brand'), number: t('gear.field.cellsNumber'), made: t('gear.field.cellsMadeOn'), installed: t('gear.field.cellsInstalledOn'), note: t('gear.pieceEdit.note'), title: t('maintenance.reminderCard.titleCells'), line: t('maintenance.reminderCard.cellsDueInstalled', { date: '14/03/2027' }) },
        };
      });
      expect(label + ': the O₂ cells form, its two dates on one row, no photo, model, serial or purchase date', { order: [cellsForm.expected.brand, cellsForm.expected.number, cellsForm.expected.made, cellsForm.expected.installed, cellsForm.expected.note].join('|'), sameRow: true, photo: false }, { order: cellsForm.labels.join('|'), sameRow: cellsForm.sameRow, photo: cellsForm.photo });
      expect(label + ': the card reads the replacement date, with the bell', { title: cellsForm.expected.title, line: cellsForm.expected.line, bell: true }, { title: cellsForm.title, line: cellsForm.line, bell: cellsForm.bell });
      await tab.run(() => document.querySelector('.page-current .bc-piece-edit--save').click());
      await sleep(1200);
      const cells = await tab.run(async (brand) => {
        const { gear, loadInventory } = await import('/src/lib/inventory.svelte.js');
        await loadInventory();
        const piece = gear.pieces.find((item) => item.type === 'o2Cells' && item.brand === brand);
        return { found: !!piece, details: JSON.parse(JSON.stringify(piece?.details ?? {})), reminders: gear.maintenance.filter((x) => x.gearId === piece?.id).map((x) => [x.task, x.intervalMonths, x.lastDoneOn, x.dueOn ?? null]) };
      }, 'Cells ' + label);
      expect(label + ': the O₂ cells keep their dates and their reminder falls on the earlier rule (installation + 12 months)', { found: true, details: JSON.stringify({ cellsMadeOn: '2025-12-15', cellsInstalledOn: '2026-03-14', cellsNumber: 'C-' + label }), reminders: JSON.stringify([['o2Cells', 12, '2026-03-14', '2027-03-14']]) }, { found: cells.found, details: JSON.stringify({ cellsMadeOn: cells.details?.cellsMadeOn, cellsInstalledOn: cells.details?.cellsInstalledOn, cellsNumber: cells.details?.cellsNumber }), reminders: JSON.stringify(cells.reminders) });
      // Editing the piece: its type is a menu with the type's icon, not the grid of tiles (every device).
      if (cells.found) {
        await tab.run(async (brand) => {
          const { gear } = await import('/src/lib/inventory.svelte.js');
          const id = gear.pieces.find((item) => item.type === 'o2Cells' && item.brand === brand).id;
          (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}/edit`);
        }, 'Cells ' + label);
        await sleep(1200);
        const edit = await tab.run(async () => {
          const { t } = await import('/src/lib/i18n.js');
          const page = document.querySelector('.page-current.bc-piece-edit');
          const field = page.querySelector('.bc-piece-edit--type-field');
          return {
            tiles: page.querySelectorAll('.bc-piece-edit--tile').length,
            first: !!field && !page.querySelector('.bc-piece-edit--type-field')?.previousElementSibling?.matches?.('.bc-piece-edit--fields'),
            menu: !!field?.querySelector('[role="combobox"], select'),
            value: field?.querySelector('.bc-select-field--value')?.textContent.trim() ?? field?.querySelector('select option:checked')?.textContent.trim() ?? '',
            icon: !!field?.querySelector('svg.bc-gear-icon'),
            expected: t('gear.pieceNew.tile.o2Cells'),
          };
        });
        expect(label + ': editing a piece shows its type as a menu with the icon, no tiles', { tiles: 0, menu: true, value: edit.expected, icon: true }, { tiles: edit.tiles, menu: edit.menu, value: edit.value, icon: edit.icon });
        await tab.run(() => (document.querySelector('.page-current .bc-piece-edit--close') ?? document.querySelector('.page-current .navbar .left a')).click());
        await sleep(700);
      }
    }
    {
      // Task 334: the cylinder has a brand and no model; the scooter, the camera and the surface buoy only have the common fields.
      for (const [type, expected] of [['cylinder', { brand: true, model: false }], ['scooter', { brand: true, model: true, extra: 0 }], ['camera', { brand: true, model: true, extra: 0 }], ['floatBuoy', { brand: true, model: true, extra: 0 }]]) {
        await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/new'); });
        await waitIn(tab, () => document.querySelectorAll('.page-current.bc-piece-edit .bc-piece-edit--tile').length > 0);
        await selectType(type);
        const labels = await tab.run(() => [...document.querySelectorAll('.page-current .bc-piece-edit--stage label')].map((element) => element.textContent.trim()));
        const texts = await tab.run(async () => { const { t } = await import('/src/lib/i18n.js'); return { brand: t('gear.pieceEdit.brand'), model: t('gear.pieceEdit.model'), name: t('gear.pieceEdit.name'), colour: 'Couleur', speed: 'Vitesse', battery: t('gear.field.battery'), housing: 'Profondeur du caisson' }; });
        const got = { brand: labels.includes(texts.brand), model: labels.includes(texts.model) };
        if (type === 'cylinder') expect(`${label}: the cylinder form has Nom then Marque, no Modèle`, { ...expected, order: true }, { ...got, order: labels.indexOf(texts.name) >= 0 && labels.indexOf(texts.brand) === labels.indexOf(texts.name) + 1 });
        else expect(`${label}: ${type} has no field besides brand, model, serial number, date and notes`, expected.brand && expected.model ? { ...got, removed: false } : got, { ...got, removed: labels.some((l) => [texts.colour, texts.speed, texts.battery, texts.housing].includes(l)) });
        if (process.env.BC_SHOTS) await shot(tab, `piece-form-${type}-${label.replace(/ /g, '-')}`);
        await tab.run(() => (document.querySelector('.page-current .bc-piece-edit--close') ?? document.querySelector('.page-current .navbar .left a')).click());
        await sleep(700);
      }
      if (label !== 'Android phone') {
      // The fields of every type are in tests/app/gear-fields.test.mjs; one without the usual fields shows the form's wiring.
      for (const type of ['compass']) {
        await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/new'); });
        await waitIn(tab, () => document.querySelectorAll('.page-current.bc-piece-edit .bc-piece-edit--tile').length > 0);
        await selectType(type);
        const dialog = await tab.run(async (type) => {
          const { t } = await import('/src/lib/i18n.js');
          const dialog = document.querySelector('.page-current .bc-piece-edit--stage');
          const labels = [...dialog.querySelectorAll('label')].map((element) => element.textContent.trim());
          return {
            // Task 2026-11-22-325: the type is in the dialog's title, « Nouvelle pièce · Boussole »; no type row, no « Changer » button.
            title: document.querySelector('.page-current .bc-piece-edit--steps-title').textContent.trim(),
            expected: t('gear.pieceNew.titleWithType', { type: t(`gear.pieceNew.tile.${type}`) }),
            typeRow: labels.includes(t('gear.pieceNew.typeTitle')),
            changeButton: !!dialog.querySelector('.bc-piece-edit--change-type'),
            backArrow: !!document.querySelector('.page-current .bc-piece-edit--back'),
            brand: labels.includes(t('gear.pieceEdit.brand')),
            model: labels.includes(t('gear.pieceEdit.model')),
            photo: !!dialog.querySelector('[data-testid="piece-picture"]'),
          };
        }, type);
        expect(`tablet: ${type} has its own title, brand and model`, { title: dialog.expected, typeRow: false, changeButton: false, backArrow: true, brand: true, model: true, photo: false }, dialog);
        await tab.run(() => document.querySelector('.page-current .bc-piece-edit--save').click());
        await sleep(600);
        const found = await tab.run(async (type) => {
          const { gear } = await import('/src/lib/inventory.svelte.js');
          return gear.pieces.some((piece) => piece.type === type);
        }, type);
        expect(`tablet: ${type} can be saved`, { found: true }, { found });
      }
    }
      }
    tab.ws.close();
  }
}

/**
 * Every date of a piece's form follows Réglages › Format de la date, on the phone, the tablet and the desktop, when a piece is
 * added and when it is edited (task 2026-11-24-397, point 5).
 */
/**
 * The segmented buttons of a piece's form (dry gloves: Anneaux / Manchettes) are as wide as their labels, not the whole
 * form (Christian, 30 November 2026), on a phone, a tablet and the desktop.
 * @param {(label: string, want: unknown, got: unknown) => void} expect
 */
async function pieceSegmentsFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of /** @type {const} */ ([
    ['Android phone', 390, 844, true, false, 'md'],
    ['Android tablet', 1280, 800, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ])) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    const id = await tab.run(async () => {
      const { change, loadInventory } = await import('/src/lib/inventory.svelte.js');
      await loadInventory();
      return (await change((inv) => inv.saveGear({ type: 'dryGloves', name: 'Segments probe' }))).id;
    });
    await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}/edit`); }, id);
    await sleep(1300);
    const read = await tab.run(() => {
      const form = document.querySelector('.bc-piece-edit--segments')?.parentElement;
      const group = document.querySelector('.bc-piece-edit--segments .bc-button-group');
      const buttons = [...(group?.querySelectorAll('.bc-button-group--button') ?? [])];
      const label = (b) => { const r = document.createRange(); r.selectNodeContents(b); return r.getBoundingClientRect().width; };
      return {
        group: !!group,
        narrow: !!group && !!form && group.getBoundingClientRect().width < form.getBoundingClientRect().width * 0.8,
        labelsFit: buttons.length === 2 && buttons.every((b) => label(b) <= b.getBoundingClientRect().width + 0.5),
      };
    });
    // A phone keeps the full width (task 2026-11-30-452, Christian's answer of 30 November 2026); tablet and desktop: the labels' width.
    if (mobile) expect(`${label}: Anneaux / Manchettes take the full width of the form`, { group: true, narrow: false, labelsFit: true }, read);
    else expect(`${label}: Anneaux / Manchettes are as wide as their labels, not the whole form`, { group: true, narrow: true, labelsFit: true }, read);
    await tab.run(() => window.dispatchEvent(new Event('bc:back')));
    await sleep(400);
    await tab.run(async (id) => { const { change } = await import('/src/lib/inventory.svelte.js'); await change((inv) => inv.deleteGear(id)); }, id).catch(() => {});
    tab.ws.close();
  }
}

/**
 * Every piece's sheet has a ⋮ menu whose first item is « Dupliquer », retired pieces too; duplicating opens the copy's
 * form (Christian, 30 November 2026), on a phone, a tablet and the desktop.
 * @param {(label: string, want: unknown, got: unknown) => void} expect
 */
async function pieceMenuFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of /** @type {const} */ ([
    ['Android phone', 390, 844, true, false, 'md'],
    ['Android tablet', 1280, 800, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ])) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    const ids = await tab.run(async () => {
      const { change, loadInventory } = await import('/src/lib/inventory.svelte.js');
      await loadInventory();
      const active = await change((inv) => inv.saveGear({ type: 'mask', name: 'Menu probe' }));
      const retired = await change((inv) => inv.saveGear({ type: 'fins', name: 'Menu probe retired' }));
      await change((inv) => inv.retireGear(retired.id, 'worn'));
      return { active: active.id, retired: retired.id };
    });
    const firstItem = async (id) => {
      await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}`); }, id);
      await sleep(1200);
      const opened = await tab.run(() => {
        const button = document.querySelector('.page-current.bc-piece-page [aria-haspopup="menu"]');
        button?.click();
        return !!button;
      });
      await sleep(500);
      return { menu: opened, first: await tab.run(() => document.querySelector('.bc-menu [data-index]')?.textContent.trim() ?? '') };
    };
    const want = await tab.run(async () => (await import('/src/lib/i18n.js')).t('gear.piece.duplicate'));
    expect(`${label}: a piece's ⋮ menu offers Dupliquer first`, { menu: true, first: want }, await firstItem(ids.active));
    const before = await tab.run(async () => (await import('/src/lib/inventory.svelte.js')).gear.pieces.length);
    await tab.run(() => document.querySelector('.bc-menu [data-index]')?.click());
    await sleep(1400);
    expect(`${label}: Dupliquer adds a copy and opens its form`, { added: 1, form: true }, await tab.run(async (before) => ({
      added: (await import('/src/lib/inventory.svelte.js')).gear.pieces.length - before,
      form: !!document.querySelector('.page-current.bc-piece-edit'),
    }), before));
    await tab.run(() => window.dispatchEvent(new Event('bc:back')));
    await sleep(500);
    await tab.run(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(`${label}: a retired piece has the ⋮ menu with Dupliquer too`, { menu: true, first: want }, await firstItem(ids.retired));
    await tab.run(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    tab.ws.close();
  }
}

/**
 * « Nouvelle pièce »: choosing a type goes to step 2; the back arrow returns to step 1 with no type checked (to-do #255),
 * on a phone, a tablet and the desktop.
 * @param {(label: string, want: unknown, got: unknown) => void} expect
 */
async function newPieceBackFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of /** @type {const} */ ([
    ['Android phone', 390, 844, true, false, 'md'],
    ['Android tablet', 1280, 800, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ])) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    await tab.run(async () => { await (await import('/src/lib/inventory.svelte.js')).loadInventory(); });
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/new'); });
    await waitIn(tab, () => document.querySelectorAll('.bc-piece-edit--tile').length > 0);
    await sleep(300);
    await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      [...document.querySelectorAll('.bc-piece-edit--tile')].find((e) => e.textContent.trim() === t('gear.pieceNew.tile.mask'))?.click();
    });
    await waitIn(tab, () => document.querySelector('.bc-piece-edit--stage')?.dataset.step === 'form');
    await sleep(500);
    const step2 = await tab.run(() => document.querySelector('.bc-piece-edit--stage')?.dataset.step ?? '');
    await tab.run(() => window.dispatchEvent(new Event('bc:back')));
    await waitIn(tab, () => document.querySelector('.bc-piece-edit--stage')?.dataset.step === 'choose', null, 3000);
    await sleep(400);
    expect(`${label}: back from step 2 shows the types with none checked`, { step2: 'form', step: 'choose', checked: 0 }, await tab.run((step2) => ({
      step2,
      step: document.querySelector('.bc-piece-edit--stage')?.dataset.step ?? '',
      checked: document.querySelectorAll('.bc-piece-edit--tile[aria-checked="true"]').length,
    }), step2));
    tab.ws.close();
  }
}

async function gearDatesFlows(expect) {
  const formats = { system: ['14/03/2026', '01/02/2026', 'jj/mm/aaaa'], iso: ['2026-03-14', '2026-02-01', 'aaaa-mm-jj'], dmy: ['14/03/2026', '01/02/2026', 'jj/mm/aaaa'], mdy: ['03/14/2026', '02/01/2026', 'mm/jj/aaaa'] };
  for (const [label, width, height, mobile, desktop, theme] of [
    ['Android phone', 390, 844, true, false, 'md'],
    ['Android tablet', 1280, 800, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ]) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    const id = await tab.run(async () => {
      const { change, loadInventory } = await import('/src/lib/inventory.svelte.js');
      await loadInventory();
      const piece = await change((inv) => inv.saveGear({ type: 'rebreather', name: 'Dates probe', brand: 'Probe', purchasedOn: '2026-02-01', details: { lastService: '2026-03-14' } }));
      return piece.id;
    });
    for (const [choice, [serviceDay, purchaseDay, hint]] of Object.entries(formats)) {
      await tab.run(async (choice) => { (await import('/src/lib/settings.svelte.js')).setAppSetting('dateFormat', choice); }, choice);
      for (const mode of ['edit', 'new']) {
        await tab.run(async ([mode, id]) => { (await import('/src/lib/navigation.svelte.js')).openOver(mode === 'edit' ? `/profile/gear/${id}/edit` : '/profile/gear/new'); }, [mode, id]);
        await sleep(1200);
        if (mode === 'new') {
          await tab.run(async () => {
            const { t } = await import('/src/lib/i18n.js');
            const tile = [...document.querySelectorAll('.page-current .bc-piece-edit--tile')].find((e) => e.textContent.trim() === t('gear.pieceNew.tile.rebreather'));
            tile?.click();
          });
          await sleep(900);
        }
        const read = await tab.run(async () => {
          const { t } = await import('/src/lib/i18n.js');
          const page = document.querySelector('.page-current.bc-piece-edit');
          const labelled = (key) => {
            const name = t(key);
            const l = [...page.querySelectorAll('label')].find((e) => e.textContent.trim() === name);
            if (l) return document.getElementById(l.htmlFor)?.value ?? '';
            const b = [...page.querySelectorAll('button.bc-button-field--box')].find((e) => e.querySelector('.bc-button-field--label')?.textContent.trim() === name);
            return b?.querySelector('.bc-button-field--value')?.textContent.trim() ?? null;
          };
          return { purchasedOn: labelled('gear.pieceEdit.purchasedOn'), lastService: labelled('gear.field.lastService') };
        });
        if (mode === 'edit') expect(`${label}, ${choice}: editing shows the dates in the chosen format`, { purchasedOn: purchaseDay, lastService: serviceDay }, read);
        else expect(`${label}, ${choice}: a new piece shows the hint of the chosen format`, { purchasedOn: hint, lastService: hint }, read);
        await tab.run(() => window.dispatchEvent(new Event('bc:back')));
        await sleep(500);
      }
    }
    // The choice is kept on the device: the blocks and tabs that follow start from the default.
    await tab.run(async () => { (await import('/src/lib/settings.svelte.js')).setAppSetting('dateFormat', 'system'); });
    tab.ws.close();
  }
}

async function profileInfoWidthsFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of [
    ['narrow phone', 320, 740, true, false, 'md'],
    ['tablet', 1280, 800, false, false, 'md'],
    ['tablet portrait', 800, 1280, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ]) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    const state = () => tab.run(() => {
      const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main');
      return { route: (view?.f7View?.router?.currentRoute?.url ?? '').replace(/\?.*$/, ''), editing: !!document.querySelector('.page-current .bc-profile-info--editing') };
    });
    /** The page opens in its read view; the pencil edits it in place. */
    const edit = async () => {
      await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/info'); });
      await sleep(1200);
      const found = await tab.run(() => !!document.querySelector('.page-current .bc-profile-info--edit-button'));
      if (!found) throw new Error(`The pencil of the information page is missing: ${await tab.run(() => document.querySelector('.page-current')?.className)} ${JSON.stringify(tab.logs.slice(-3))}`);
      await tab.run(() => document.querySelector('.page-current .bc-profile-info--edit-button').click());
      await sleep(500);
    };
    await edit();
    expect(`${label}: the pencil edits in place`, { route: '/profile/info', editing: true }, await state());
    if (label === 'tablet') {
      // The pane has no margin of its own: the page gives its sections one.
      const margin = await tab.run(() => {
        const page = document.querySelector('.page-current.bc-profile-info');
        const pane = page.querySelector('.bc-pf--main').getBoundingClientRect();
        const fields = page.querySelector('.bc-profile-info--fields').getBoundingClientRect();
        return { margin: Math.round(fields.left - pane.left) >= 32 };
      });
      expect('tablet: the information sections have a horizontal margin in the pane', { margin: true }, margin);
    }
    const result = await tab.run(() => {
      const page = document.querySelector('.page-current.bc-profile-info');
      if (!page) throw new Error('Information page is missing');
      const rect = (selector) => {
        const element = page.querySelector(selector);
        if (!element) throw new Error(`Missing ${selector}`);
        return element.getBoundingClientRect();
      };
      const full = rect('.bc-profile-info--fields .bc-text-field--box');
      const birth = rect('.bc-profile-info--birth .bc-button-field--box');
      const relation = rect('.bc-profile-info--relation .bc-combo-field--box');
      const phone = rect('.bc-profile-info--number .bc-text-field--box');
      const country = rect('.bc-profile-info--country .bc-select-field--box');
      return {
        birthNarrower: birth.width < full.width && birth.width <= 192.5,
        relationNarrower: relation.width < full.width && relation.width <= 240.5,
        phoneNarrower: phone.width < full.width && phone.width <= 168.5,
        withinViewport: [birth, relation, phone, country].every((r) => r.width > 0 && r.left >= 0 && r.right <= innerWidth),
      };
    });
    expect(`${label}: the three fields are narrower and fit`, { birthNarrower: true, relationNarrower: true, phoneNarrower: true, withinViewport: true }, result);
    const bloodWidth = await tab.run(() => {
      const page = document.querySelector('.page-current.bc-profile-info');
      const blood = page.querySelector('.bc-profile-info--blood .bc-select-field--box').getBoundingClientRect();
      const full = page.querySelector('.bc-profile-info--fields .bc-text-field--box').getBoundingClientRect();
      return { narrower: blood.width < full.width && blood.width <= 192.5, withinViewport: blood.width > 0 && blood.left >= 0 && blood.right <= innerWidth };
    });
    expect(`${label}: the blood group field is narrower and fits`, { narrower: true, withinViewport: true }, bloodWidth);
    const bloodField = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const page = document.querySelector('.page-current.bc-profile-info');
      const field = [...page.querySelectorAll('.bc-select-field')].find((item) => item.textContent.includes(t('diverProfile.info.blood')));
      const control = field?.querySelector('select, .bc-select-field--trigger');
      if (!control) throw new Error('Blood group field is missing');
      if (control.tagName === 'SELECT') {
        control.value = 'O+';
        control.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        control.click();
      }
      return { enabled: !control.disabled, native: control.tagName === 'SELECT' };
    });
    expect(`${label}: blood group is editable`, { enabled: true }, bloodField);
    if (!bloodField.native) {
      await sleep(100);
      await tab.run(() => {
        const option = document.querySelector('.bc-select-field--menu [data-value="O+"]');
        if (!option) throw new Error('Blood group option is missing');
        option.click();
      });
    }
    await sleep(100);
    await tab.run(() => document.querySelector('.page-current .bc-profile-info--save').click());
    await sleep(700);
    const saved = await tab.run(async () => (await (await import('/src/lib/profile.svelte.js')).services().profile.readInfo()).bloodGroup);
    expect(`${label}: blood group is saved`, { blood: 'O+' }, { blood: saved });
    expect(`${label}: Save returns to the read view of the same page`, { route: '/profile/info', editing: false }, await state());
    await tab.run(() => document.querySelector('.page-current .bc-profile-info--edit-button').click());
    await sleep(200);
    const cancelArrow = await tab.run(async () => {
      const { services } = await import('/src/lib/profile.svelte.js');
      const before = (await services().profile.readInfo()).fullName;
      const page = document.querySelector('.page-current.bc-profile-info');
      const input = page.querySelector('input[autocomplete="name"]');
      input.value = 'Unsaved name';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const button = page.querySelector('.bc-profile-info--cancel-edit');
      const visible = !!button?.querySelector('.icon-back') && button.getBoundingClientRect().width > 0;
      button.click();
      return { visible, before };
    });
    await sleep(400);
    const afterCancel = await tab.run(async () => (await (await import('/src/lib/profile.svelte.js')).services().profile.readInfo()).fullName);
    expect(`${label}: the arrow discards edits`, { visible: true, name: cancelArrow.before, route: '/profile/info', editing: false }, { visible: cancelArrow.visible, name: afterCancel, ...(await state()) });
    if (label === 'narrow phone') {
      const profile = await tab.run(() => {
        const page = document.querySelector('.page-current.bc-profile-info');
        return { blood: !!page?.textContent.includes('O+') };
      });
      expect('profile shows the blood group', { blood: true }, profile);
      await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/emergency'); });
      await waitIn(tab, () => !!document.querySelector('.page-current.bc-emergency-page .bc-emergency--blood-value'));
      const shown = await tab.run(() => document.querySelector('.page-current .bc-emergency--blood-value')?.textContent);
      expect('emergency sheet shows the blood group', { blood: 'O+' }, { blood: shown });
      await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/emergency/content'); });
      await waitIn(tab, () => document.querySelectorAll('.page-current.bc-emergency-content-page .bc-switch-field input').length > 0);
      const enabled = await tab.run(async () => {
        const { t } = await import('/src/lib/i18n.js');
        const row = [...document.querySelectorAll('.page-current .bc-switch-field')].find((item) => item.querySelector('.bc-switch-field--label')?.textContent === t('emergency.content.blood'));
        const input = row?.querySelector('input');
        if (!input) throw new Error('Blood group switch is missing');
        input.click();
        return !input.disabled;
      });
      expect('emergency blood group switch is enabled', { enabled: true }, { enabled });
      await sleep(100);
      await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/emergency'); });
      await waitIn(tab, () => !!document.querySelector('.page-current.bc-emergency-page'));
      await sleep(300);
      const hidden = await tab.run(() => !document.querySelector('.page-current .bc-emergency--blood-value'));
      expect('emergency sheet respects the blood group switch', { hidden: true }, { hidden });
      await tab.run(async () => {
        const { readInclude, writeInclude } = await import('/src/lib/emergency.js');
        const { deviceStore } = await import('/src/lib/device-store.js');
        writeInclude(deviceStore, { ...readInclude(deviceStore), blood: true });
      });
    }
    await edit();
    // The system Back leaves the editing without saving; the page stays.
    await tab.run(() => window.dispatchEvent(new Event('bc:back')));
    await sleep(400);
    expect(`${label}: Back stops editing and stays on the page`, { route: '/profile/info', editing: false }, await state());
    await tab.run(() => document.querySelector('.page-current .bc-profile-info--edit-button').click());
    await sleep(500);
    await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const button = document.querySelector(`.page-current .bc-select-field--clear[aria-label="${t('diverProfile.info.clearBlood')}"]`);
      if (!button) throw new Error('Clear blood group button is missing');
      button.click();
    });
    await sleep(100);
    await tab.run(() => document.querySelector('.page-current .bc-profile-info--save').click());
    await sleep(700);
    const cleared = await tab.run(async () => (await (await import('/src/lib/profile.svelte.js')).services().profile.readInfo()).bloodGroup);
    expect(`${label}: blood group can be cleared`, { blood: '' }, { blood: cleared });
    tab.ws.close();
  }
}

// The rule itself (which reminders count) is in tests/app/maintenance.test.mjs; here only that each layout's screens use it.
async function maintenanceEntryFlows(expect) {
  for (const [label, width, height, mobile, desktop] of [
    ['phone', 390, 844, true, false],
    ['tablet', 1280, 800, false, false],
  ]) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme: 'md' });
    const id = await tab.run(async (name) => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      return (await change((inv) => inv.saveGear({ type: 'regulator', name }))).id;
    }, `Maintenance ${label}`);
    const profileEntry = async () => tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      // The home page on a phone; beside the list on a tablet (the Informations pane is the first page there).
      const page = document.querySelector('.tab-active .page-current.bc-profile') || document.querySelector('.tab-active .page-current:has(.bc-profile-nav)');
      return { profile: !!page, visible: !!page && [...page.querySelectorAll('.bc-profile--row, .bc-profile-nav--row')].some((row) => row.textContent.includes(t('maintenance.entry'))) };
    });
    const gearEntry = async () => tab.run(() => !!document.querySelector('.page-current .bc-gear-page--upkeep, .page-current .bc-gear-list--upkeep'));
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile'); });
    await sleep(900);
    expect(`${label}: profile hides Maintenance without a reminder`, { profile: true, visible: false }, await profileEntry());
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/'); });
    await sleep(900);
    expect(`${label}: equipment hides Maintenance without a reminder`, { visible: false }, { visible: await gearEntry() });
    await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}`); }, id);
    await waitIn(tab, () => !!document.querySelector('.page-current :is(.bc-piece-page--maintenance, .bc-piece-page--reminder-open)'));
    expect(`${label}: the piece still offers its maintenance page`, { visible: true }, { visible: await tab.run(() => !!document.querySelector('.page-current :is(.bc-piece-page--maintenance, .bc-piece-page--reminder-open)')) });
    await tab.run(() => {
      const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main');
      view.f7View.router.back();
    });
    await waitIn(tab, () => !!document.querySelector('.page-current .bc-gear-page, .page-current .bc-gear-list') && !document.querySelector('.page-current.bc-piece-page'));
    const reminder = await tab.run(async (id) => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      return (await change((inv) => inv.saveMaintenance({ gearId: id, task: 'service', intervalMonths: 12, intervalDives: null }))).id;
    }, id);
    await sleep(300);
    expect(`${label}: an active reminder shows the equipment entry`, { visible: true }, { visible: await gearEntry() });
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile'); });
    await sleep(900);
    expect(`${label}: an active reminder shows the profile entry`, { profile: true, visible: true }, await profileEntry());
    await tab.run(async (id) => { await (await import('/src/lib/inventory.svelte.js')).change((inv) => inv.deleteGear(id)); }, id);
    await sleep(300);
    expect(`${label}: deleting the last reminder hides the entry`, { visible: false }, { visible: await gearEntry() });
    tab.ws.close();
  }
  await maintenanceDialogFlows(expect);
}

/**
 * Tasks 2026-11-29-431 and 433: « Noter un entretien » and « Rappel d'entretien » are bottom dialogs on a tablet and a
 * desktop (centred, not full width, a handle that closes them by tap or drag), the phone keeps its full-width forms;
 * « Ajustement » is offered; the history section is named « Historique d'entretien »; the two criteria are white blocks;
 * the warning switch has its new label; the buttons are sized to their label, grouped on the right.
 */
async function maintenanceDialogFlows(expect) {
  for (const [label, width, height, mobile, desktop] of [
    ['phone', 390, 844, true, false],
    ['tablet', 1280, 800, false, false],
    ['desktop', 1400, 900, false, true],
  ]) {
    const wide = width >= 768;
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme: 'md' });
    const ids = await tab.run(async (name) => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      const piece = await change((inv) => inv.saveGear({ type: 'regulator', name }));
      const item = await change((inv) => inv.saveMaintenance({ gearId: piece.id, task: 'service', intervalMonths: 12, intervalDives: null }));
      return { piece: piece.id, item: item.id };
    }, `Dialogs ${label}`);
    const geometry = (selector) => tab.run((selector) => {
      const e = document.querySelector(selector);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { cx: Math.round(r.x + r.width / 2), width: Math.round(r.width), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight, radius: getComputedStyle(e).borderTopLeftRadius };
    }, selector);
    const centred = (g) => !!g && Math.abs(g.cx - g.vw / 2) <= 2 && g.width <= 700 && g.width < g.vw - 40 && Math.abs(g.bottom - g.vh) <= 2;
    const full = (g) => !!g && g.width >= g.vw - 2;
    const handle = (scope) => tab.run((scope) => {
      const h = document.querySelector(`${scope} .bc-dialog-handle`);
      if (!h) return null;
      const r = h.getBoundingClientRect();
      const bar = h.querySelector('.bc-dialog-handle--bar').getBoundingClientRect();
      return { shown: r.width > 0, targetHeight: Math.round(r.height), bar: [Math.round(bar.width), Math.round(bar.height)], label: h.getAttribute('aria-label') };
    }, scope);
    /** A drag down on the handle, as a pointer does it. */
    const dragHandle = (scope) => tab.run((scope) => {
      const h = document.querySelector(`${scope} .bc-dialog-handle`);
      const r = h.getBoundingClientRect();
      const at = (type, dy) => h.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: r.x + r.width / 2, clientY: r.y + 20 + dy }));
      at('pointerdown', 0);
      at('pointermove', 30);
      at('pointerup', 80);
    }, scope);
    const noteRoute = (ids) => tab.run(async (ids) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${ids.piece}/maintenance/note?item=${ids.item}`); }, ids);

    // « Noter un entretien » from the piece's own maintenance screen (2026-11-30): the dialog opens over that screen, not over the
    // « Entretien » list, and every way of closing it leaves the user there.
    const here = () => tab.run((id) => {
      const url = (document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main')).f7View.router.currentRoute.url;
      // The page that holds the dialog, not the page under it (the stack keeps the piece's own page in the DOM).
      const pane = document.querySelector('.bc-pf--box-bottom')?.closest('.page')?.querySelector('.bc-pf--main');
      const page = document.querySelector('.page-current');
      return { url, behind: !!pane?.querySelector(':is(.bc-piece-maintenance--head, .bc-piece-maintenance--hero)'), screen: !!document.querySelector('.page-current :is(.bc-piece-maintenance--head, .bc-piece-maintenance--hero)'), dialog: !!document.querySelector('.bc-pf--box-bottom'), list: !!document.querySelector('.bc-maintenance-list') };
    }, ids.piece);
    const pieceUrl = '/maintenance'; // the address carries the piece's short id: only its end is compared
    const tail = (u) => u.split('?')[0].replace(/^.*?(\/maintenance(\/note)?)$/, '$1');
    const openNote = async () => {
      await tab.run(async (ids) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${ids.piece}/maintenance`); }, ids);
      await sleep(1200);
      await tab.run(() => document.querySelector('.page-current .bc-piece-maintenance--filled').click());
      await sleep(1200);
    };
    const keyOf = (k) => tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k }).then(() => tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k }));
    if (wide) {
      for (const how of ['close button', 'Cancel handle', 'scrim', 'Escape', 'Back']) {
        await openNote();
        const open = await here();
        expect(`${label}: the note opens over the regulator's maintenance screen (${how})`, { route: true, behind: true, dialog: true, list: true }, { route: tail(open.url) === `${pieceUrl}/note`, behind: open.behind, dialog: open.dialog, list: open.list });
        if (how === 'close button') {
          const x = await tab.run(() => { const b = document.querySelector('.bc-pf--box-bottom .bc-dialog-title--close'); if (!b) return null; const r = b.getBoundingClientRect(); const box = document.querySelector('.bc-pf--box-bottom').getBoundingClientRect(); const h = document.querySelector('.bc-pf--box-bottom .bc-dialog-title--text').getBoundingClientRect(); const save = document.querySelector('.bc-pf--box-bottom .bc-maintenance-note--save').getBoundingClientRect(); const n = document.querySelectorAll('.bc-pf--box-bottom .bc-dialog-title--close').length; b.click(); return { w: Math.round(r.width), h: Math.round(r.height), right: Math.round(box.right - r.right) < 24, line: Math.abs((r.top + r.bottom) / 2 - (h.top + h.bottom) / 2) <= 6, saveBefore: save.right <= r.left, one: n === 1, name: b.getAttribute('aria-label'), icon: !!b.querySelector('svg, .bc-icon, i') }; });
          expect(`${label}: the note has one 48 px close button on the title's line at its right end, after Enregistrer, named Close`, { w: 48, h: 48, right: true, line: true, saveBefore: true, one: true, icon: true, named: true }, { w: x?.w, h: x?.h, right: x?.right, line: x?.line, saveBefore: x?.saveBefore, one: x?.one, icon: x?.icon, named: x?.name === 'Fermer' || x?.name === 'Close' });
        } else if (how === 'Cancel handle') await tab.run(() => document.querySelector('.bc-pf--box-bottom .bc-dialog-handle').click());
        else if (how === 'scrim') await tab.run(() => document.querySelector('.bc-pf--scrim').click());
        else if (how === 'Escape') await keyOf('Escape');
        else await tab.run(() => { window.dispatchEvent(new Event('bc:back')); });
        await sleep(1000);
        const after = await here();
        expect(`${label}: closing the note (${how}) leaves the regulator's maintenance screen`, { url: pieceUrl, dialog: false, screen: true, list: true }, { url: tail(after.url), dialog: after.dialog, screen: after.screen, list: after.list });
      }
    } else {
      await openNote();
      const open = await here();
      expect(`${label}: the phone opens the full-screen note from the regulator's maintenance screen`, { route: true, dialog: false }, { route: tail(open.url) === `${pieceUrl}/note`, dialog: open.dialog });
      await tab.run(() => { (document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main')).f7View.router.back(); });
      await sleep(900);
      expect(`${label}: closing the note returns to the regulator's maintenance screen`, { url: pieceUrl, screen: true }, { url: tail((await here()).url), screen: (await here()).screen });
    }

    // « Noter un entretien ».
    await noteRoute(ids);
    await sleep(1200);
    const noteBox = '.bc-pf--box-bottom';
    if (wide) {
      const g = await geometry(noteBox);
      expect(`${label}: the maintenance note is a centred bottom dialog, not full width`, { centred: true, radius: '28px 28px 0px 0px' }, { centred: centred(g), radius: g ? `${g.radius} ${g.radius} 0px 0px` : null, g });
      const h = await handle(noteBox);
      expect(`${label}: the note's handle is 32 x 4 in a 48 px target named Close`, { shown: true, targetHeight: 48, bar: '32x4', named: true }, { shown: h?.shown, targetHeight: h?.targetHeight, bar: h && `${h.bar[0]}x${h.bar[1]}`, named: h?.label === 'Fermer' || h?.label === 'Close' });
    } else {
      expect(`${label}: the phone keeps the full-screen note`, { dialog: false }, { dialog: !!(await geometry(noteBox)) });
    }
    const kinds = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const labels = [...document.querySelectorAll('.page-current .bc-button-group [role="radio"]')].map((b) => b.textContent.trim());
      const costs = [...document.querySelectorAll('.page-current label, .page-current [class*="label"]')].map((e) => e.textContent.trim()).filter((x) => /^(Coût|Cost)/.test(x));
      return { labels, expected: ['service', 'inspection', 'adjustment', 'other'].map((k) => t(`maintenance.kind.${k}`)), costs };
    });
    expect(`${label}: the note offers Entretien / Inspection / Ajustement / Autre`, kinds.expected, kinds.labels);
    expect(`${label}: the cost field has no « (facultatif) »`, true, kinds.costs.length > 0 && kinds.costs.every((x) => !/optional|facultatif/i.test(x)));
    if (wide) {
      await dragHandle(noteBox);
      await sleep(900);
      expect(`${label}: dragging the handle down closes the note`, false, await tab.run(() => !!document.querySelector('.bc-pf--box-bottom')));
      await noteRoute(ids);
      await sleep(1200);
      await tab.run(() => document.querySelector('.bc-pf--box-bottom .bc-dialog-handle').click());
      await sleep(900);
      expect(`${label}: tapping the handle closes the note`, false, await tab.run(() => !!document.querySelector('.bc-pf--box-bottom')));
    } else {
      await tab.run(() => { document.querySelector('.view-main').f7View.router.back(); });
      await sleep(900);
    }

    // The maintenance page: history title, then « Rappel d'entretien ».
    await tab.run(async (ids) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${ids.piece}/maintenance`); }, ids);
    await sleep(1200);
    const history = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      return { shown: [...document.querySelectorAll('.page-current .bc-piece-maintenance--title')].map((e) => e.textContent.trim()).includes(t('maintenance.piece.history')), text: t('maintenance.piece.history'), edit: t('maintenance.piece.editRule') };
    });
    expect(`${label}: the maintenance sheet shows « Historique d'entretien »`, { shown: true, named: true }, { shown: history.shown, named: /Historique d’entretien|Service history/.test(history.text) });
    await tab.run((want) => {
      [...document.querySelectorAll('.page-current .bc-piece-maintenance--outlined')].find((b) => b.textContent.trim() === want).click();
    }, history.edit);
    await sleep(1200);
    const sheet = '.sheet-modal.bc-rule-sheet.modal-in';
    const sg = await geometry(sheet);
    if (wide) {
      expect(`${label}: the reminder is a centred bottom dialog, not full width`, { centred: true, radius: '28px' }, { centred: centred(sg), radius: sg?.radius, sg });
      const h = await handle(sheet);
      expect(`${label}: the reminder's handle is 32 x 4 in a 48 px target`, { shown: true, targetHeight: 48, bar: '32x4' }, { shown: h?.shown, targetHeight: h?.targetHeight, bar: h && `${h.bar[0]}x${h.bar[1]}` });
    } else {
      expect(`${label}: the phone's reminder sheet stays full width`, { full: true, handle: false }, { full: full(sg), handle: !!(await handle(sheet))?.shown });
    }
    const rule = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const cards = [...document.querySelectorAll('.bc-rule-sheet--card')].map((c) => {
        const cs = getComputedStyle(c);
        return { bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, width: Math.round(c.getBoundingClientRect().width) };
      });
      const buttons = [...document.querySelectorAll('.bc-rule-sheet--actions button')].map((b) => ({ text: b.textContent.trim(), right: Math.round(b.getBoundingClientRect().right), left: Math.round(b.getBoundingClientRect().left), width: Math.round(b.getBoundingClientRect().width) }));
      const warn = document.querySelector('#bc-rule-warn')?.textContent.trim();
      return { cards, buttons, warn, wantWarn: t('maintenance.ruleSheet.warn') };
    });
    expect(`${label}: both criteria are white 16 px blocks, stacked at the same width`, { n: 2, white: true, radius: true, same: true }, { n: rule.cards.length, white: rule.cards.every((c) => c.bg === 'rgb(255, 255, 255)'), radius: rule.cards.every((c) => c.radius === '16px'), same: rule.cards[0].width === rule.cards[1].width, cards: rule.cards });
    expect(`${label}: the warning switch reads « M'avertir lorsque je l'ajoute à une plongée »`, true, rule.warn === rule.wantWarn && /M’avertir lorsque je l’ajoute à une plongée|Warn me when I add it to a dive/.test(rule.warn));
    const last = rule.buttons.slice(-1)[0];
    expect(`${label}: the reminder buttons are Retirer, Annuler, Enregistrer, grouped on the right`, { n: 3, right: true, compact: true, ordered: true }, {
      n: rule.buttons.length,
      right: !!last && last.right >= (sg?.cx ?? 0) + (sg?.width ?? 0) / 2 - 24,
      compact: rule.buttons.every((b) => b.width < 200),
      ordered: rule.buttons.every((b, i) => i === 0 || b.left >= rule.buttons[i - 1].right),
    });
    if (label === 'tablet') {
      // Task 2026-12-28-687: « Rappel d’entretien » as the overline, the piece's name as the title, a help line without the name,
      // « Retirer le rappel » alone on the left with its crossed-out bell.
      const head = await tab.run(async () => {
        const { t } = await import('/src/lib/i18n.js');
        const s = document.querySelector('.sheet-modal.bc-rule-sheet.modal-in');
        const over = s.querySelector('.bc-rule-sheet--overline');
        const title = s.querySelector('.bc-dialog-title--text');
        const remove = s.querySelector('.bc-rule-sheet--remove');
        const cancel = [...s.querySelectorAll('.bc-rule-sheet--actions button')].find((b) => b.textContent.trim() === t('maintenance.ruleSheet.cancel'));
        return {
          overline: over?.textContent.trim() === t('maintenance.ruleSheet.title') && getComputedStyle(over).fontSize === '12px',
          title: title?.textContent.trim(), titleSize: title && getComputedStyle(title).fontSize,
          lead: s.querySelector('.bc-rule-sheet--lead')?.textContent.trim() === t('maintenance.ruleSheet.leadAlone'),
          icon: !!remove?.querySelector('svg'),
          apart: !!remove && !!cancel && cancel.getBoundingClientRect().left - remove.getBoundingClientRect().right > 48,
        };
      });
      expect(`${label}: the reminder's overline, the piece's name as title, and « Retirer le rappel » apart on the left with its icon`,
        { overline: true, title: 'Dialogs tablet', titleSize: '24px', lead: true, icon: true, apart: true }, head);
    }
    if (wide) {
      await dragHandle(sheet);
      await sleep(900);
      expect(`${label}: dragging the reminder's handle down closes it`, false, await tab.run(() => !!document.querySelector('.sheet-modal.bc-rule-sheet.modal-in')));
      await tab.run((want) => { [...document.querySelectorAll('.page-current .bc-piece-maintenance--outlined')].find((b) => b.textContent.trim() === want).click(); }, history.edit);
      await sleep(1200);
      expect(`${label}: the reminder has a 48 px close button on the title's line that closes it`, { size: '48x48', line: true, closed: true }, await tab.run(async () => {
        const b = document.querySelector('.sheet-modal.bc-rule-sheet.modal-in .bc-dialog-title--close');
        const r = b?.getBoundingClientRect();
        const hr = document.querySelector('.sheet-modal.bc-rule-sheet.modal-in .bc-dialog-title--text')?.getBoundingClientRect();
        b?.click();
        await new Promise((ok) => setTimeout(ok, 1000));
        return { size: r && `${Math.round(r.width)}x${Math.round(r.height)}`, line: !!r && !!hr && Math.abs((r.top + r.bottom) / 2 - (hr.top + hr.bottom) / 2) <= 6, closed: !document.querySelector('.sheet-modal.bc-rule-sheet.modal-in') };
      }));
    }
    tab.ws.close();
  }
}

/** To-do 227: a long press on a piece of the equipment shows boxes; the ⋮ menu offers the merge, « Retirer de l'équipement » and « Supprimer ». */
async function gearSelectionFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of [
    ['Android phone', 390, 844, true, false, 'md'],
    ['Android tablet', 1280, 800, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ]) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    const made = await tab.run(async (label) => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      return change(async (inv) => {
        const a = await inv.saveGear({ type: 'regulator', name: `Sel A ${label}` });
        const b = await inv.saveGear({ type: 'regulator', name: `Sel B ${label}` });
        const m = await inv.saveGear({ type: 'mask', name: `Sel mask ${label}` });
        const k = await inv.saveKit({ name: `Sel kit ${label}`, gearIds: [a.id, b.id] });
        return { a: a.id, b: b.id, m: m.id, k: k.id };
      });
    }, label);
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/'); });
    await sleep(1200);
    const state = () => tab.run(() => {
      const rows = [...document.querySelectorAll('[data-gear]')].filter((e) => e.offsetParent !== null);
      return {
        boxes: rows.filter((e) => e.hasAttribute('aria-pressed')).length,
        checked: rows.filter((e) => e.getAttribute('aria-pressed') === 'true').length,
        bar: !!document.querySelector('.bc-gear-selection-bar'),
        route: (document.querySelector('.view-main')?.f7View?.router?.currentRoute?.url ?? '').replace(/\?.*$/, ''),
      };
    });
    const point = (id) => tab.run((id) => {
      const row = [...document.querySelectorAll(`[data-gear="${id}"]`)].find((e) => e.offsetParent !== null);
      if (!row) throw new Error(`No visible row [data-gear="${id}"] on ${location.pathname}`);
      // Earlier blocks leave pieces in the same logbook: the new row may lie below the fold, where a touch does nothing.
      row.scrollIntoView({ block: 'center' });
      const r = row.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, id);
    const longPress = async (id) => {
      const at = await point(id);
      await tab.touch('touchStart', at.x, at.y);
      await sleep(900);
      await tab.touch('touchEnd', at.x, at.y);
      await sleep(500);
    };
    const toggle = (id) => tapOn(`[data-gear="${id}"]`);
    /** A touch on the centre of an element, as a finger does (a click without it would not start from a pointer down). */
    const tapOn = async (selector) => {
      const at = await tab.run((selector) => {
        const el = [...document.querySelectorAll(selector)].find((e) => e.offsetParent !== null);
        if (!el) throw new Error(`No visible element ${selector} on ${location.pathname}`);
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, selector);
      await tab.tapAt(at.x, at.y);
    };
    const menuButton = '.bc-gear-selection-bar [aria-haspopup="menu"]';
    const menuItems = async () => {
      await tapOn(menuButton);
      await sleep(500);
      const items = await tab.run(() => [...document.querySelectorAll('.bc-menu.modal-in [data-index]')].map((e) => e.textContent.trim()));
      await hardwareBack(tab);
      await sleep(400);
      return items;
    };
    const choose = async (text) => {
      await tapOn(menuButton);
      await sleep(500);
      await tab.run((text) => {
        const item = [...document.querySelectorAll('.bc-menu.modal-in [data-index]')].find((e) => e.textContent.trim() === text);
        if (!item) throw new Error(`Missing menu action ${text}`);
        item.click();
      }, text);
      await sleep(500);
    };
    const texts = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      return { merge: t('gear.inventory.mergeMenu', { type: t('gear.inventory.typePlural.regulator').toLocaleLowerCase() }), retire: t('gear.retire.button'), restore: t('gear.retire.restore'), remove: t('gear.piece.delete') };
    });
    const idle = await state();
    expect(`${label}: no box before a long press`, { boxes: 0, bar: false }, { boxes: idle.boxes, bar: idle.bar });
    await longPress(made.a);
    const first = await state();
    expect(`${label}: a long press checks the piece, shows the boxes and opens nothing`, { selecting: true, checked: 1, bar: true, opened: false }, { selecting: first.boxes > 0, checked: first.checked, bar: first.bar, opened: first.route.includes(made.a) });
    // Right after the long press, then right after a touch outside closes it: ⋮ opens its menu every time. The closing
    // backdrop fades out for 400 ms and used to take the touch meant for ⋮ (the menu then did not open).
    const reopened = [];
    for (let i = 0; i < 3; i++) {
      await tapOn(menuButton);
      await sleep(500);
      reopened.push(await tab.run(() => !!document.querySelector('.bc-menu.modal-in')));
      await tab.tapAt(width / 2, height - 60);
      await sleep(100);
    }
    await tapOn(menuButton);
    await sleep(500);
    reopened.push(await tab.run(() => !!document.querySelector('.bc-menu.modal-in')));
    await hardwareBack(tab);
    await sleep(400);
    expect(`${label}: ⋮ opens its menu after a long press and right after a menu closes`, [true, true, true, true], reopened);
    expect(`${label}: one piece offers Retirer and Supprimer, no merge`, [texts.retire, texts.remove], await menuItems());
    await toggle(made.b);
    await sleep(300);
    expect(`${label}: two pieces of a type offer the merge first`, [texts.merge, texts.retire, texts.remove], await menuItems());
    await toggle(made.m);
    await sleep(300);
    const three = await state();
    expect(`${label}: a third piece of another type adds no merge`, { checked: 3, items: [texts.merge, texts.retire, texts.remove].join(' | ') }, { checked: three.checked, items: (await menuItems()).join(' | ') });
    await toggle(made.m);
    await sleep(300);
    await hardwareBack(tab);
    await sleep(300);
    const left = await state();
    expect(`${label}: Back leaves the selection`, { boxes: 0, bar: false }, { boxes: left.boxes, bar: left.bar });
    // Merge the two regulators: the dialog asks which one to keep, the first (the oldest) is offered.
    await longPress(made.a);
    await toggle(made.b);
    await sleep(300);
    await choose(texts.merge);
    expect(`${label}: the merge asks which piece to keep`, { keep: true }, { keep: await tab.run(() => !!document.querySelector('.bc-choice-dialog')) });
    // The first piece is chosen explicitly: both were made in the same second, so the offered one is not told apart by its date.
    await tab.run((name) => [...document.querySelectorAll('.bc-choice-dialog--choice')].find((e) => e.textContent.includes(name)).click(), `Sel A ${label}`);
    await sleep(200);
    await tab.run(() => [...document.querySelectorAll('.bc-choice-dialog .bc-md3-dialog--actions button')].at(-1).click());
    await sleep(1000);
    const merged = await tab.run(async (made) => {
      const { gear } = await import('/src/lib/inventory.svelte.js');
      return {
        a: gear.pieces.some((g) => g.id === made.a),
        b: gear.pieces.some((g) => g.id === made.b),
        kit: [...(gear.kits.find((k) => k.id === made.k)?.gearIds ?? [])],
        boxes: [...document.querySelectorAll('[data-gear][aria-pressed]')].length,
      };
    }, made);
    expect(`${label}: merging keeps one piece, moves the kit and leaves the selection`, { a: true, b: false, kit: made.a, boxes: 0 }, { ...merged, kit: merged.kit.join(',') });
    // Retire the mask, then delete the kept regulator: confirmations as for one piece.
    await longPress(made.m);
    await choose(texts.retire);
    expect(`${label}: Retirer asks for a confirmation`, { dialog: true }, { dialog: await tab.run(() => !!document.querySelector('.bc-retire-dialog')) });
    await tab.run(() => [...document.querySelectorAll('.bc-retire-dialog .bc-md3-dialog--actions button')].at(-1).click());
    await sleep(1000);
    const retired = await tab.run(async (made) => ({
      retired: (await import('/src/lib/inventory.svelte.js')).gear.pieces.find((g) => g.id === made.m)?.retired === true,
      boxes: [...document.querySelectorAll('[data-gear][aria-pressed]')].length,
    }), made);
    expect(`${label}: the piece is retired and the selection ends`, { retired: true, boxes: 0 }, retired);
    // The retired mask shows with its box while selecting: checked with an active piece, the menu offers both; alone, « Remettre
    // en service » puts it back.
    await longPress(made.a);
    await toggle(made.m);
    await sleep(300);
    expect(`${label}: an active and a retired piece offer Remettre en service, Retirer and Supprimer`, { checked: 2, items: [texts.restore, texts.retire, texts.remove].join(' | ') }, { checked: (await state()).checked, items: (await menuItems()).join(' | ') });
    await toggle(made.a);
    await sleep(300);
    expect(`${label}: a retired piece alone offers Remettre en service and Supprimer`, [texts.restore, texts.remove], await menuItems());
    await choose(texts.restore);
    await sleep(800);
    const restored = await tab.run(async (made) => ({
      retired: (await import('/src/lib/inventory.svelte.js')).gear.pieces.find((g) => g.id === made.m)?.retired === true,
      boxes: [...document.querySelectorAll('[data-gear][aria-pressed]')].length,
    }), made);
    expect(`${label}: the piece is back in service and the selection ends`, { retired: false, boxes: 0 }, restored);
    await longPress(made.a);
    await choose(texts.remove);
    expect(`${label}: Supprimer asks for a confirmation`, { dialog: true }, { dialog: await tab.run(() => !!document.querySelector('.bc-gear-selection--forever')) });
    await tab.run(() => document.querySelector('.bc-gear-selection--forever .bc-md3-dialog--actions button').click());
    await sleep(400);
    expect(`${label}: cancelling keeps the piece`, { exists: true }, { exists: await tab.run(async (made) => (await import('/src/lib/inventory.svelte.js')).gear.pieces.some((g) => g.id === made.a), made) });
    await choose(texts.remove);
    await tab.run(() => document.querySelector('.bc-gear-selection--forever-confirm').click());
    await sleep(1000);
    const removed = await tab.run(async (made) => {
      const { gear } = await import('/src/lib/inventory.svelte.js');
      return { exists: gear.pieces.some((g) => g.id === made.a), kitLink: !!gear.kits.find((k) => k.id === made.k)?.gearIds.includes(made.a) };
    }, made);
    expect(`${label}: confirming deletes the piece and its links`, { exists: false, kitLink: false }, removed);
    tab.ws.close();
  }
}

async function gearDeleteFlows(expect) {
  for (const [label, width, height, mobile, desktop, theme] of [
    ['Android phone', 390, 844, true, false, 'md'],
    ['Android tablet', 1280, 800, false, false, 'md'],
  ]) {
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
    const fixture = await tab.run(async (name) => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      return change(async (inv) => {
        const piece = await inv.saveGear({ type: 'regulator', name });
        const reminder = await inv.saveMaintenance({ gearId: piece.id, task: 'service', intervalMonths: 12, intervalDives: null });
        const kit = await inv.saveKit({ name: `Kit ${name}`, gearIds: [piece.id] });
        await inv.saveDiveEquipment('2026-06-01T10:00:00', { suitGearId: '', undersuitGearId: '', gearIds: [piece.id], adhoc: [], kitId: '' });
        return { id: piece.id, reminder: reminder.id, kit: kit.id };
      });
    }, `Delete ${label}`);
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/'); });
    await sleep(900);
    await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}`); }, fixture.id);
    await sleep(1000);
    const chooseDelete = async () => {
      await tab.run(() => document.querySelector('.page-current.bc-piece-page [aria-haspopup="menu"]').click());
      await sleep(500);
      return tab.run(async () => {
        const { t } = await import('/src/lib/i18n.js');
        const item = [...document.querySelectorAll('.bc-menu [data-index]')].find((element) => element.textContent.trim() === t('gear.piece.delete'));
        if (!item) throw new Error('Missing Delete menu action');
        item.click();
        return true;
      });
    };
    if (label === 'Android phone') {
      await tab.run(async () => { (await import('/src/lib/inventory.svelte.js')).gear.readOnly = true; });
      await chooseDelete();
      await sleep(300);
      expect(`${label}: read-only mode refuses deletion`, { dialog: false, exists: true }, await tab.run(async (id) => ({
        dialog: !!document.querySelector('.bc-piece-forever'),
        exists: (await import('/src/lib/inventory.svelte.js')).gear.pieces.some((piece) => piece.id === id),
      }), fixture.id));
      await tab.run(async () => { (await import('/src/lib/inventory.svelte.js')).gear.readOnly = false; });
      await sleep(400);
    }
    await chooseDelete();
    await sleep(300);
    const warning = await tab.run(() => document.querySelector('.bc-piece-forever .bc-md3-dialog--text')?.textContent ?? '');
    expect(`${label}: Delete opens the permanent deletion warning`, { present: true }, { present: warning.includes(`Delete ${label}`) && warning.length > 50 });
    await tab.run(() => document.querySelector('.bc-piece-forever .bc-md3-dialog--actions button').click());
    await sleep(300);
    expect(`${label}: cancelling keeps the piece`, { exists: true }, await tab.run(async (id) => ({
      exists: (await import('/src/lib/inventory.svelte.js')).gear.pieces.some((piece) => piece.id === id),
    }), fixture.id));
    await chooseDelete();
    await sleep(300);
    await tab.run(() => document.querySelector('.bc-piece-page--forever-confirm').click());
    await sleep(1200);
    const deleted = await tab.run(async (fixture) => {
      const { gear } = await import('/src/lib/inventory.svelte.js');
      const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main');
      return {
        // The path: since 26 November 2026 /profile/gear/ is the view's first page on wide screens, whose url keeps the test page's ?theme=.
        route: view?.f7View?.router?.currentRoute?.path,
        piece: gear.pieces.some((p) => p.id === fixture.id),
        reminder: gear.maintenance.some((m) => m.id === fixture.reminder),
        kitLink: gear.kits.find((k) => k.id === fixture.kit)?.gearIds.includes(fixture.id),
        diveLink: gear.records.some((r) => r.gearIds.includes(fixture.id)),
      };
    }, fixture);
    expect(`${label}: confirmation deletes the piece and its associations`, { route: '/profile/gear/', piece: false, reminder: false, kitLink: false, diveLink: false }, deleted);
    // Deleting a retired piece goes back one page, to where it was opened from (cf196bfe): the equipment list, or « Pièces retirées ».
    for (const [from, backTo] of [['equipment', '/profile/gear/'], ['retired list', '/profile/gear/retired/']]) {
      const retiredId = await tab.run(async (name) => {
        const { change } = await import('/src/lib/inventory.svelte.js');
        return change(async (inv) => {
          const piece = await inv.saveGear({ type: 'mask', name });
          await inv.retireGear(piece.id);
          return piece.id;
        });
      }, `Retired ${label} ${from}`);
      await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/'); });
      await sleep(900);
      if (from === 'retired list') {
        await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/retired/'); });
        await sleep(900);
      }
      await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}`); }, retiredId);
      await sleep(1000);
      await tab.run(() => document.querySelector('.page-current .bc-piece-page--forever').click());
      await sleep(300);
      await tab.run(() => document.querySelector('.bc-piece-page--forever-confirm').click());
      await sleep(1200);
      const retiredResult = await tab.run(async (id) => {
        const { gear } = await import('/src/lib/inventory.svelte.js');
        const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main');
        return { route: view?.f7View?.router?.currentRoute?.path, exists: gear.pieces.some((p) => p.id === id) };
      }, retiredId);
      expect(`${label}: deleting a retired piece opened from the ${from} returns there`, { route: backTo, exists: false }, retiredResult);
    }
    tab.ws.close();
  }
}

/**
 * Task 2026-11-29-429: the lines under « Entretien » (the most overdue piece in red, then what comes up soon) in the profile
 * hub and the equipment list; « Modifier la pièce » opens in the piece's pane on a tablet in landscape and on the desktop (a back
 * arrow, the title, « Enregistrer », a ⋮ with « Dupliquer » and « Supprimer »), and stays a full-screen form on a phone.
 */
async function gearPaneEditFlows(expect) {
  for (const [label, width, height, mobile, desktop] of [
    ['phone', 390, 844, true, false],
    ['tablet', 1280, 800, false, false],
    ['desktop', 1400, 900, false, true],
  ]) {
    const wide = label !== 'phone';
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme: 'md' });
    const fixture = await tab.run(async (label) => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      const day = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); };
      return change(async (inv) => {
        const late = await inv.saveGear({ type: 'regulator', name: `Late ${label}`, note: 'Une note', details: { connection: 'din' } });
        await inv.saveMaintenance({ gearId: late.id, task: 'service', intervalMonths: 12, intervalDives: null, startOn: day(-425) });
        const near = await inv.saveGear({ type: 'regulator', name: `Near ${label}` });
        await inv.saveMaintenance({ gearId: near.id, task: 'service', intervalMonths: 12, intervalDives: null, startOn: day(-350) });
        const computer = await inv.saveGear({ type: 'computer', name: `Computer ${label}`, brand: 'Shearwater', model: 'Perdix 2' });
        return { late: late.id, near: near.id, computer: computer.id };
      });
    }, label);
    const plain = (text) => text.replace(/[  ]/g, ' ').trim();
    // The equipment list's card.
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile/gear/'); });
    await sleep(1000);
    const card = await tab.run(() => {
      const row = document.querySelector('.page-current .bc-gear-page--upkeep, .page-current .bc-gear-list--upkeep');
      return row ? [...row.querySelectorAll('.bc-gear-list--supporting, .bc-gear-page--supporting')].map((e) => ({ text: e.textContent, late: e.className.includes('late') })) : [];
    });
    expect(`${label}: the maintenance card of the equipment names the most overdue piece in red, then the others soon`, { first: true, late: true, second: true }, { first: /^Late (phone|tablet|desktop) · en retard de \d+ jours( · et \d+ autres?)?$/.test(plain(card[0]?.text ?? '')) || plain(card[0]?.text ?? ''), late: !!card[0]?.late, second: /^\d+ autres? dans les 60 prochains jours$/.test(plain(card[1]?.text ?? '')) || plain(card[1]?.text ?? '') });
    // The profile hub.
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/profile'); });
    await sleep(1000);
    const hub = await tab.run(() => {
      const row = [...document.querySelectorAll('.tab-active .bc-profile--row, .tab-active .bc-profile-nav--row')].find((r) => r.textContent.includes('Entretien'));
      return row ? [...row.querySelectorAll('.bc-profile--supporting, .bc-profile-nav--supporting')].map((e) => e.textContent) : [];
    });
    expect(`${label}: the profile hub's maintenance row has the same two lines`, { first: true, second: true }, { first: /^Late (phone|tablet|desktop) · en retard de \d+ jours( · et \d+ autres?)?$/.test(plain(hub[0] ?? '')) || hub.join(' / '), second: /^\d+ autres? bientôt$/.test(plain(hub[1] ?? '')) || hub.join(' / ') });
    // The edit of a piece.
    await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}`); }, fixture.late);
    await sleep(900);
    await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}/edit`); }, fixture.late);
    await sleep(1200);
    const edit = await tab.run(() => {
      const page = document.querySelector('.page-current.bc-piece-edit');
      const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
      const notes = page.querySelector('.bc-text-field--multiline textarea');
      const pane = page.querySelector('.bc-pf--main');
      const navbar = page.querySelector('.navbar');
      return {
        pane: !!page.querySelector('.bc-pf--bar-main') && !page.querySelector('.bc-pf--scrim') && !page.querySelector('.bc-pf--box'),
        list: !!page.querySelector('.bc-gear-list'),
        back: visible(page.querySelector('.bc-piece-edit--pane-back')),
        title: navbar?.querySelector('.title')?.textContent.trim(),
        save: visible(page.querySelector('.navbar .bc-piece-edit--save')),
        menu: visible(page.querySelector('.navbar .bc-piece-edit-menu')),
        close: [...page.querySelectorAll('.navbar .left a')].some((a) => visible(a) && !a.classList.contains('bc-piece-edit--pane-back')),
        notesHeight: notes ? Math.round(notes.closest('.bc-text-field--box').getBoundingClientRect().height) : 0,
        navInPane: !!pane && !!navbar && navbar.getBoundingClientRect().left >= pane.getBoundingClientRect().left - 1,
        note: notes?.value,
      };
    });
    expect(`${label}: editing a piece ${wide ? 'opens in its pane with a back arrow, the title, Enregistrer and ⋮' : 'is a full-screen form with a close button'}`, wide ? { pane: true, list: true, back: true, title: 'Modifier la pièce', save: true, menu: true, close: false } : { pane: false, list: false, back: false, title: 'Modifier la pièce', save: true, menu: false, close: true }, { pane: edit.pane, list: edit.list, back: edit.back, title: edit.title, save: edit.save, menu: edit.menu, close: edit.close });
    expect(`${label}: Notes is a three-line text area (about 104 px) holding the note`, { height: 104, note: 'Une note' }, { height: edit.notesHeight, note: edit.note });
    if (wide) {
      expect(`${label}: the header sits over the piece's pane`, true, edit.navInPane);
      await tab.run(() => document.querySelector('.page-current.bc-piece-edit .navbar .bc-piece-edit-menu').click());
      await sleep(500);
      const menu = await tab.run(() => [...document.querySelectorAll('.bc-menu [data-index]')].map((a) => ({ text: a.textContent.trim(), danger: !!a.querySelector('.item-title')?.getAttribute('style')?.includes('danger') })));
      expect(`${label}: the ⋮ menu offers Dupliquer, then Supprimer in red`, ['Dupliquer|false', 'Supprimer|true'], menu.map((m) => `${m.text.replace(/\s+/g, ' ')}|${m.danger}`));
      // Duplicate: a new piece opens in the same pane.
      const before = await tab.run(async () => (await import('/src/lib/inventory.svelte.js')).gear.pieces.length);
      await tab.run(() => [...document.querySelectorAll('.bc-menu [data-index="0"]')].pop().click());
      await sleep(1500);
      const dup = await tab.run(async (id) => {
        const { gear } = await import('/src/lib/inventory.svelte.js');
        const name = gear.pieces.find((p) => p.id === id).name;
        return { count: gear.pieces.length, copies: gear.pieces.filter((g) => g.name === name).length, editing: !!document.querySelector('.page-current.bc-piece-edit .bc-pf--bar-main') };
      }, fixture.late);
      expect(`${label}: Dupliquer adds a copy and opens it in the pane`, { count: before + 1, copies: 2, editing: true }, dup);
      // Delete: a confirmation, then the piece is gone.
      await tab.run(() => document.querySelector('.page-current.bc-piece-edit .navbar .bc-piece-edit-menu').click());
      await sleep(500);
      await tab.run(() => [...document.querySelectorAll('.bc-menu [data-index="1"]')].pop().click());
      await sleep(800);
      expect(`${label}: Supprimer asks first`, true, await tab.run(() => !!document.querySelector('.bc-piece-forever')));
      await tab.run(() => { const b = document.querySelector('.bc-piece-delete-dialog--confirm'); if (!b) throw new Error('NOBTN ' + (document.querySelector('.bc-piece-forever')?.outerHTML ?? 'nodialog').slice(0, 900)); b.click(); });
      await sleep(1500);
      expect(`${label}: confirming deletes the piece and shows the list`, { count: before, edit: false }, await tab.run(async () => ({ count: (await import('/src/lib/inventory.svelte.js')).gear.pieces.length, edit: !!document.querySelector('.page-current.bc-piece-edit') })));
      // The computer's edit has the same header.
      await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}`); }, fixture.computer);
      await sleep(900);
      await tab.run(async (id) => { (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}/edit-computer`); }, fixture.computer);
      await sleep(1200);
      const computer = await tab.run(() => {
        const page = document.querySelector('.page-current.bc-computer-edit');
        const visible = (el) => !!el && el.getClientRects().length > 0;
        const image = page.querySelector('.bc-computer-edit--image')?.getBoundingClientRect();
        const fields = page.querySelector('.bc-computer-edit--fields')?.getBoundingClientRect();
        return {
          pane: !!page.querySelector('.bc-pf--bar-main') && !page.querySelector('.bc-pf--box'),
          back: visible(page.querySelector('.bc-computer-edit--pane-back')),
          title: page.querySelector('.navbar .title')?.textContent.trim(),
          save: visible(page.querySelector('.navbar .bc-computer-edit--save')),
          menu: visible(page.querySelector('.navbar .bc-piece-edit-menu')),
          layout: image && fields ? (fields.top >= image.bottom - 1 ? 'photo above' : 'photo beside') : '?',
          notes: Math.round(page.querySelector('.bc-text-field--multiline .bc-text-field--box')?.getBoundingClientRect().height ?? 0),
        };
      });
      expect(`${label}: the computer's edit opens in the pane too, ${desktop ? 'the photo beside the fields' : 'the photo above the fields'}`, { pane: true, back: true, title: 'Modifier l’ordinateur de plongée', save: true, menu: true, layout: desktop ? 'photo beside' : 'photo above', notes: 104 }, computer);
      // Decided on 29 November 2026: « Type de pièce » is shown, as in the other pieces' forms; on a desktop Marque and Modèle sit side by side.
      const computerFields = await tab.run(() => {
        const page = document.querySelector('.page-current.bc-computer-edit');
        const box = (label) => [...page.querySelectorAll('.bc-computer-edit--fields .bc-select-field, .bc-computer-edit--fields .bc-combo-field, .bc-computer-edit--fields .bc-text-field')].find((e) => e.textContent.trim().startsWith(label))?.getBoundingClientRect();
        const type = [...page.querySelectorAll('.bc-computer-edit--fields .bc-select-field')].find((e) => e.textContent.includes('Type de pièce'));
        const brand = box('Marque');
        const model = box('Modèle');
        return { type: !!type && /Ordinateur/.test(type.textContent), disabled: !!type && !!type.querySelector('[disabled], [aria-disabled="true"]') || !!type?.className.match(/disabled/), brandModelSideBySide: !!brand && !!model && Math.abs(brand.y - model.y) < 4 && model.x > brand.x };
      });
      expect(`${label}: the computer's edit shows « Type de pièce » (Ordinateur, fixed)${desktop ? ', Marque and Modèle side by side' : ''}`, { type: true, disabled: true, brandModelSideBySide: desktop }, computerFields);
      await tab.run(() => document.querySelector('.page-current.bc-computer-edit .bc-computer-edit--pane-back').click());
      await sleep(1000);
      expect(`${label}: the back arrow cancels, back to the piece's sheet`, { sheet: true, edit: false }, await tab.run(() => ({ sheet: !!document.querySelector('.page-current.bc-piece-page'), edit: !!document.querySelector('.page-current.bc-computer-edit') })));
    }
    tab.ws.close();
  }
}

async function profileLayersFlows(expect) {
  for (const [label, width, height, mobile] of [['phone', 390, 844, true], ['tablet', 1280, 800, false]]) {
    const tab = await openTab(width, height, mobile);
    await tab.run(async () => {
      // The page's own copy of svelte (its address carries the cache's version, and the cache may be outside app/: BC_E2E_CACHE).
      const svelteUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/svelte\.js(\?|$)/.test(n)) ?? '/node_modules/.vite/deps/svelte.js';
      const { mount, unmount, tick } = await import(svelteUrl);
      const Component = (await import('/src/components/DiveProfile.svelte')).default;
      const { t } = await import('/src/lib/i18n.js');
      const full = {
        timeSeconds: [0, 60], depthMm: [0, 10000], temperatureMk: [293150, 291150],
        ppo2Mbar: [400, 800], cylinder: [0, 0], calcCeilingMm: [0, 1000], tissues: Array(32).fill(50),
      };
      const props = { samples: full, cylinders: [{ gas: 'Air', o2Permille: 210 }], divemode: 'OC', maxDepthMm: 10000, durationSeconds: 60, prefs: { length: 'm', temperature: 'C', pressure: 'bar' } };
      const instances = [];
      window.__layerTest = {
        async add(samples = full) {
          const target = document.createElement('div');
          target.style.width = '320px';
          document.body.append(target);
          const component = mount(Component, { target, props: { ...props, samples } });
          instances.push({ target, component });
          await tick();
          return instances.length - 1;
        },
        async remove(index) {
          await unmount(instances[index].component);
          instances[index].target.remove();
        },
        state(index) {
          const target = instances[index].target;
          const names = ['temperature', 'gas', 'ppo2', 'ceiling', 'tissues'];
          return Object.fromEntries(names.map((name) => {
            const labels = name === 'temperature' ? [t('profile.temperature')] : [t(`profile.${name === 'ceiling' ? 'ceilingCalc' : name}`)];
            const button = [...target.querySelectorAll('.bc-dive-profile--filter')].find((b) => labels.includes(b.querySelector('.chip-label')?.textContent));
            return [name, button ? button.getAttribute('aria-pressed') === 'true' : null];
          }));
        },
        async toggle(index, name) {
          const labels = name === 'temperature' ? [t('profile.temperature')] : [t(`profile.${name === 'ceiling' ? 'ceilingCalc' : name}`)];
          const button = [...instances[index].target.querySelectorAll('.bc-dive-profile--filter')].find((b) => labels.includes(b.querySelector('.chip-label')?.textContent));
          if (!button) throw new Error(`Missing ${name} chip`);
          button.click();
          await tick();
        },
        /** The Plafond calculé chip: shown, disabled, pressed; and how many other chips are disabled. */
        ceilingChip(index) {
          const buttons = [...instances[index].target.querySelectorAll('.bc-dive-profile--filter')];
          const button = buttons.find((b) => b.querySelector('.chip-label')?.textContent === t('profile.ceilingCalc'));
          return { shown: !!button, disabled: !!button?.disabled, pressed: button?.getAttribute('aria-pressed') ?? null, otherDisabled: buttons.filter((b) => b !== button && b.disabled).length };
        },
        /** The chips' widths, in their order: a chip keeps its size when a curve is chosen (no shift of the row). */
        widths(index) {
          return [...instances[index].target.querySelectorAll('.bc-dive-profile--chip')].map((c) => Math.round(c.getBoundingClientRect().width * 10) / 10).join(',');
        },
        sparse: { ...full, temperatureMk: [], ppo2Mbar: [], tissues: [], cylinder: [-1, -1], calcCeilingMm: [] },
        scale(index) {
          const target = instances[index].target;
          return target.querySelector('.bc-dive-profile--ppo2-label') ? 'ppo2' : target.querySelector('.bc-dive-profile--temperature-label') ? 'temperature' : 'none';
        },
      };
      await window.__layerTest.add();
      await window.__layerTest.add();
    });
    expect(`${label}: the second profile starts with no curve on (the default)`, { state: JSON.stringify({ temperature: false, gas: false, ppo2: false, ceiling: false, tissues: false }) }, { state: JSON.stringify(await tab.run(() => window.__layerTest.state(1))) });
    const widthsBefore = await tab.run(() => window.__layerTest.widths(0));
    await tab.run(async () => {
      for (const name of ['temperature', 'gas', 'ppo2', 'ceiling', 'tissues']) await window.__layerTest.toggle(0, name);
    });
    expect(`${label}: choosing curves does not change the chips' widths (no shift)`, { widths: widthsBefore }, { widths: await tab.run(() => window.__layerTest.widths(0)) });
    expect(`${label}: choices update another mounted profile`, { state: JSON.stringify({ temperature: true, gas: true, ppo2: true, ceiling: true, tissues: true }), scale: 'ppo2' }, await tab.run(() => ({ state: JSON.stringify(window.__layerTest.state(1)), scale: window.__layerTest.scale(1) })));
    await tab.run(async () => {
      await window.__layerTest.remove(0);
      await window.__layerTest.remove(1);
      await window.__layerTest.add(window.__layerTest.sparse);
      await window.__layerTest.add();
    });
        expect(`${label}: a dive without a ceiling still shows Plafond, greyed out and off`, { shown: true, disabled: true, pressed: 'false', otherDisabled: 0 }, await tab.run(() => window.__layerTest.ceilingChip(2)));
    expect(`${label}: unavailable curves return when the next dive has data`, { state: JSON.stringify({ temperature: true, gas: true, ppo2: true, ceiling: true, tissues: true }) }, { state: JSON.stringify(await tab.run(() => window.__layerTest.state(3))) });
    // The temperature is already on: turned off then on again, it is the last right-hand scale turned on.
    await tab.run(async () => {
      await window.__layerTest.toggle(3, 'temperature');
      await window.__layerTest.toggle(3, 'temperature');
    });
    expect(`${label}: the last enabled right-hand scale wins`, { scale: 'temperature' }, await tab.run(() => ({ scale: window.__layerTest.scale(3) })));
    await tab.run(async () => {
      for (const name of ['temperature', 'gas', 'ppo2', 'ceiling', 'tissues']) await window.__layerTest.toggle(3, name);
      await window.__layerTest.remove(3);
      await window.__layerTest.add();
    });
    expect(`${label}: turning every curve off is remembered`, { state: JSON.stringify({ temperature: false, gas: false, ppo2: false, ceiling: false, tissues: false }) }, { state: JSON.stringify(await tab.run(() => window.__layerTest.state(4))) });
    await tab.send('Page.reload');
    await sleep(1800);
    const restarted = await tab.run(async () => {
      const { sessionLayers } = await import('/src/lib/profile-layers.js');
      let value;
      const unsubscribe = sessionLayers.subscribe((layers) => (value = layers));
      unsubscribe();
      return JSON.stringify(value);
    });
    expect(`${label}: a new app session restores the default`, { state: '[]' }, { state: restarted });
    tab.ws.close();
  }
}


/**
 * Task 2026-11-23-347: « Profil » is a main navigation entry after Sites, for a Benthic+ account only; its home page has no
 * back arrow; the red badge counts the overdue maintenance reminders; the account sheet has no « Mon profil de plongeur ».
 * With BC_SHOTS set, a screenshot of each device is kept.
 */
async function profileSectionFlows(expect) {
  const subscribe = (tab, on) => tab.run((v) => window.__benthicPlusAccount(v ? { signedIn: true, subscribed: true, email: 'diver@benthic.test' } : { signedIn: false, subscribed: false }), on);
  const entries = (tab) => tab.run(() => [...document.querySelectorAll('.bc-navigation-bar--item, .bc-nav-rail--item[href^="#"]')].map((a) => a.getAttribute('href').slice(1)).filter((h) => ['logbook', 'sites', 'profile', 'statistics', 'tools'].includes(h)));
  const where = (tab) => tab.run(() => {
    const view = document.querySelector('.views .tab-active.view, .views > .view.tab-active');
    const profile = view?.querySelector(':scope > .page-current .navbar .left .back');
    return {
      view: view?.id ?? '',
      route: (view?.f7View?.router?.currentRoute?.url ?? '').replace(/\?.*$/, ''),
      back: !!profile && profile.getBoundingClientRect().width > 0,
      bar: !!document.querySelector('.bc-navigation-bar'),
      badge: document.querySelector('[href="#profile"] .bc-nav-badge')?.textContent ?? '',
    };
  });
  // The tabs share the browser's storage: reminders left by an earlier run would count in the badge.
  for (const [label, width, height, mobile, desktop, theme, phone] of [
    ['Android phone', 390, 844, true, false, 'md', true],
    ['iPhone', 390, 844, true, false, 'ios', true],
    ['Android tablet', 1280, 800, false, false, 'md', false],
    ['iPad', 1280, 800, false, false, 'ios', false],
    ['desktop', 1400, 900, false, true, 'md', false],
  ]) {
    const tab = await openTab(width, height, mobile, false, desktop, { theme });
    await sleep(500);
    expect(`${label}: a free account has no Profil entry`, { list: 'logbook,sites,statistics,tools', view: false }, { list: (await entries(tab)).join(','), view: await tab.run(() => !!document.querySelector('#view-profile')) });
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openOver('/profile'));
    await sleep(500);
    expect(`${label}: a free account reaches no profile page`, { view: 'view-logbook' }, await where(tab));
    await subscribe(tab, true);
    await sleep(1200);
    expect(`${label}: a Benthic+ account has Profil after Sites`, { list: 'logbook,sites,profile,statistics,tools' }, { list: (await entries(tab)).join(',') });
    expect(`${label}: no badge without an overdue reminder`, { badge: '' }, await where(tab));
    const gear = await tab.run(async () => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      return change(async (inv) => {
        const piece = await inv.saveGear({ type: 'regulator', name: 'Badge regulator' });
        await inv.saveMaintenance({ gearId: piece.id, task: 'service', intervalMonths: 12, intervalDives: null, startOn: '2020-01-01' });
        return piece.id;
      });
    });
    await sleep(800);
    expect(`${label}: the badge counts the overdue reminders`, { badge: '1' }, await where(tab));
    if (process.env.BC_SHOTS) await shot(tab, `347-${label.replace(/ /g, '-')}-logbook`);
    await tab.run(() => document.querySelector('[href="#profile"]').click());
    await sleep(1500);
    const home = await where(tab);
    const wide = !phone && (desktop || width > height);
    expect(`${label}: Profil opens its own view${wide ? ' on a pane (Équipement)' : ''}`, { view: 'view-profile', route: wide ? '/profile/gear/' : '/profile', back: false }, home);
    if (phone) expect(`${label}: the bottom bar stays on the profile home`, { bar: true, badge: '1' }, home);
    await settled(tab, `${label}: the profile home is a sound page stack`, { setup: false });
    if (process.env.BC_SHOTS) await shot(tab, `347-${label.replace(/ /g, '-')}-profile`);
    // A page opened over the home (the equipment) is reached from a notification-like call, and the system Back leaves it.
    await tab.run(async (id) => (await import('/src/lib/navigation.svelte.js')).openOver(`/profile/gear/${id}`), gear);
    await sleep(1300);
    const piece = await where(tab);
    expect(`${label}: an equipment page opens in the Profil view`, { view: 'view-profile', route: `/profile/gear/${gear}` }, piece);
    if (phone) expect(`${label}: the bottom bar steps aside on a pushed page`, { bar: false }, piece);
    await hardwareBack(tab);
    await sleep(1200);
    // From the first screen of Profil, Back leads to the logbook.
    if (phone) {
      expect(`${label}: Back returns to the profile home`, { view: 'view-profile', route: '/profile' }, await where(tab));
      await hardwareBack(tab);
      await sleep(1000);
      expect(`${label}: Back from the profile home shows the logbook`, { view: 'view-logbook' }, await where(tab));
    }
    // The account sheet has no profile row.
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).navigation.accountOpen = true; });
    await sleep(900);
    const sheet = await tab.run(() => ({ profile: !!document.querySelector('.bc-account-sheet [href="#profile"], .bc-account-sheet [data-row="profile"], .bc-desktop-account [data-row="profile"]'), text: /Mon profil de plongeur|My diver profile/.test(document.querySelector('.modal-in, .bc-desktop-account')?.textContent ?? ''), open: !!document.querySelector('.modal-in, .bc-desktop-account') }));
    // The iPad's is a popover from the sidebar's account row (task 2026-11-30-463).
    expect(`${label}: the account sheet has no « Mon profil de plongeur » row`, { open: true, profile: false, text: false }, sheet);
    if (process.env.BC_SHOTS && sheet.open) await shot(tab, `347-${label.replace(/ /g, '-')}-sheet`);
    await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).navigation.accountOpen = false; });
    await sleep(600);
    await subscribe(tab, false);
    await sleep(1200);
    expect(`${label}: ending the subscription removes the entry`, { list: 'logbook,sites,statistics,tools', view: false }, { list: (await entries(tab)).join(','), view: await tab.run(() => !!document.querySelector('#view-profile')) });
    await tab.run(async (id) => { await (await import('/src/lib/inventory.svelte.js')).change((inv) => inv.deleteGear(id)); }, gear);
    tab.ws.close();
  }
}


/**
 * Task: the broken states of the Android tablet (reports 33 and 35). A cold start with a Benthic+ account, so the Profil
 * view exists from the first screen: its home opens Équipement beside the list while it is still hidden, and no view may
 * end with two current pages. Read on every view, not on the one on screen only.
 */
async function coldProfileFlows(expect) {
  const views = (tab) =>
    tab.run(() =>
      [...document.querySelectorAll('.views > .view')].map((v) => ({
        id: v.id,
        current: [...v.querySelectorAll(':scope > .page')].filter((p) => /\bpage-current\b/.test(p.className)).length,
        route: (v.f7View?.router?.currentRoute?.url ?? '').replace(/\?.*$/, ''),
      })),
    );
  const broken = (tab) => tab.run(async () => (await import('/src/lib/nav-trace.js')).traceEvents().filter((e) => e.type === 'broken').map((e) => e.detail).join(' | '));
  for (const [label, width, height, theme] of [
    ['Android tablet 1280x800', 1280, 800, 'md'],
    ['Samsung SM-P613 1340x800', 1340, 800, 'md'],
    ['iPad 1280x800', 1280, 800, 'ios'],
  ]) {
    console.log(`Cold start with Benthic+, ${label}`);
    const tab = await openTab(width, height, false, false, false, { theme, plus: true, throttle: Number(process.env.BC_COLD_THROTTLE || 0) });
    await sleep(2500);
    const list = await views(tab);
    const profile = list.find((v) => v.id === 'view-profile');
    expect(`${label}: the Profil view exists at start`, { exists: true }, { exists: !!profile });
    expect(`${label}: no view has two current pages after the cold start`, { bad: '' }, { bad: list.filter((v) => v.id !== 'view-logbook' && v.id !== 'view-statistics' && v.current > 1).map((v) => `${v.id}:${v.current}`).join(',') });
    expect(`${label}: the app found nothing broken at start`, { broken: '' }, { broken: await broken(tab) });
    // The view starts on its default pane: nothing navigates in a view that is still hidden (a page replaced in place while
    // the app starts is the race of report 35, which a loaded or slow device loses).
    expect(`${label}: the Profil view opens on Équipement without a navigation`, { navigations: '', route: '/profile/gear/', history: 1 }, {
      navigations: await tab.run(async () => (await import('/src/lib/nav-trace.js')).traceEvents().filter((e) => e.type.startsWith('nav') && /^profile /.test(e.detail)).map((e) => e.detail).join(' | ')),
      route: list.find((v) => v.id === 'view-profile')?.route,
      history: await tab.run(() => document.querySelector('#view-profile').f7View.router.history.length),
    });
    await tab.run(() => document.querySelector('[href="#profile"]')?.click());
    await settled(tab, `${label}: Profil shown after a cold start`, { split: true });
    const shown = (await views(tab)).find((v) => v.id === 'view-profile');
    expect(`${label}: Profil opens on Équipement`, { route: '/profile/gear/' }, { route: shown?.route });
    expect(`${label}: the app found nothing broken once Profil is shown`, { broken: '' }, { broken: await broken(tab) });
    tab.ws.close();
  }
}

/**
 * Report 33: Réglages opened on a tablet (the Account view, its list beside its detail), two pages deeper, then the
 * Android Back key twice in a row while the first Back's page change still runs. The second press found the pane at
 * its first screen, switched to the Logbook and hid the Account view in the middle of the page change: the view was left
 * with no current page. The Back dispatcher ignores a press while the router changes page.
 */
async function accountBackFlows(expect) {
  const broken = (tab) => tab.run(async () => (await import('/src/lib/nav-trace.js')).traceEvents().filter((e) => e.type === 'broken').map((e) => e.detail).join(' | '));
  const stack = (tab) =>
    tab.run(() => {
      const view = document.querySelector('#view-account');
      return { current: [...view.querySelectorAll(':scope > .page')].filter((p) => /\bpage-current\b/.test(p.className)).length, route: (view.f7View.router.currentRoute?.url ?? '').replace(/\?.*$/, '') };
    });
  for (const [label, width, height, gap] of [
    ['Android tablet 1280x800', 1280, 800, 41],
    ['Samsung SM-P613 1340x800', 1340, 800, 41],
    ['Android tablet 1280x800, same instant', 1280, 800, 0],
    ['Android tablet 1280x800, 150 ms apart', 1280, 800, 150],
    // Report 33 itself: the Logbook chosen in the rail while Réglages is open in the Account view (the trace has a Back
    // of the page and the switch to the Logbook 41 ms apart: closeOverPages, then showSection).
    ['Android tablet 1280x800, Logbook chosen in the rail', 1280, 800, 'rail'],
    ['Samsung SM-P613 1340x800, Logbook chosen in the rail', 1340, 800, 'rail'],
  ]) {
    console.log(`Account Back sequence, ${label}`);
    const tab = await openTab(width, height, false, false, false, { theme: 'md' });
    await tab.run(() => document.querySelector('[href="#account"]')?.click());
    await sleep(700);
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openOver('/settings/'));
    await sleep(900);
    // A row of the Settings list replaces the page of the pane (data-reload-detail).
    await tab.run(() => { document.querySelector('#view-account').f7View.router.navigate('/settings/logbook', { reloadDetail: true }); });
    await sleep(900);
    // A report sheet left by the offline start would take the first press.
    for (let i = 0; i < 3 && (await tab.run(() => !!document.querySelector('.modal-in'))); i++) await hardwareBack(tab), await sleep(500);
    await settled(tab, `${label}: Réglages two pages deep`, { split: true, setup: true });
    // Either the Logbook chosen in the rail, or the Back key twice (the page change of the first press still runs when the second arrives).
    if (gap === 'rail') await tab.run(() => { document.querySelector('.bc-nav-rail--item[href="#logbook"]').click(); });
    else await tab.run((ms) => {
      window.dispatchEvent(new Event('bc:back'));
      setTimeout(() => window.dispatchEvent(new Event('bc:back')), ms);
    }, gap);
    await sleep(2500);
    const view = gap === 'rail' ? 'view-account' : await tab.run(() => document.querySelector('.views > .view.tab-active')?.id);
    expect(`${label}: the app found nothing broken`, { broken: '' }, { broken: await broken(tab) });
    const account = await stack(tab);
    if (gap === 'rail') {
      expect(`${label}: the Logbook is shown`, { view: 'view-logbook' }, { view: await tab.run(() => document.querySelector('.views > .view.tab-active')?.id) });
      expect(`${label}: Réglages is closed, the Account view shows its first screen`, { route: '/account', current: 1 }, account);
    } else if (view === 'view-account') expect(`${label}: the Account view has a current page`, { ok: true }, { ok: account.current >= 1 });
    await settled(tab, `${label}: the view on screen is sound after the Back presses`, { split: true });
    tab.ws.close();
  }
}

/**
 * Error report of 1 December 2026 (Samsung SM-P613): on a tablet, from a dive, the account sheet, then Réglages. The
 * overview opens in the Account view and shows its first subpage beside it; the app then found the view's current page
 * (/settings/) and its router (/settings/display) in disagreement and reloaded the view. Each variant ends with one
 * list and its detail, the router on the detail, and nothing broken or repaired.
 */
async function accountSettingsFlows(expect) {
  const events = (tab) => tab.run(async () => (await import('/src/lib/nav-trace.js')).traceEvents().filter((e) => e.type === 'broken' || e.type === 'repair').map((e) => `${e.type} ${e.detail}`).join(' | '));
  const stack = (tab) =>
    tab.run(() => {
      const view = document.querySelector('#view-account');
      const router = view.f7View.router;
      const pages = [...view.querySelectorAll(':scope > .page')];
      const current = pages.filter((p) => p.classList.contains('page-current'));
      const path = (u) => String(u ?? '').replace(/\?.*$/, '');
      return {
        shown: document.querySelector('.views > .view.tab-active')?.id,
        masters: pages.filter((p) => p.classList.contains('page-master')).length,
        route: path(router.currentRoute?.url),
        top: path(current[current.length - 1]?.f7Page?.route?.url),
        history: router.history.map(path).join(' '),
      };
    });
  for (const [label, width, height, leave] of [
    ['Android tablet 1280x800', 1280, 800, ''],
    ['Samsung SM-P613 1340x800', 1340, 800, ''],
    // Réglages left for the Logbook from the rail: Réglages closes, the Account view is back on its first screen.
    ['Android tablet 1280x800, Réglages left from the rail', 1280, 800, 'rail'],
    // The report: Réglages left with the Android Back key, which shows the Logbook and keeps Réglages open in the Account
    // view; Réglages chosen again in the sheet pushed a second Réglages list over the first.
    ['Android tablet 1280x800, Réglages left with the Back key', 1280, 800, 'back'],
    ['Samsung SM-P613 1340x800, Réglages left with the Back key', 1340, 800, 'back'],
  ]) {
    console.log(`Account sheet > Réglages from a dive, ${label}`);
    const tab = await openTab(width, height, false, false, false, { theme: 'md' });
    await sleep(1500);
    for (let i = 0; i < 3 && (await tab.run(() => !!document.querySelector('.modal-in'))); i++) await hardwareBack(tab), await sleep(500);
    for (let round = 1; round <= (leave ? 2 : 1); round++) {
      if (round === 1 || leave === 'rail') await tab.run(() => document.querySelector('.bc-nav-rail--item[href="#logbook"]')?.click());
      else await hardwareBack(tab);
      await sleep(900);
      if (round === 2) expect(`${label}: the Logbook is shown again`, { shown: 'view-logbook', history: leave === 'back' ? '/account /settings/ /settings/display' : '/account' }, { ...(await stack(tab)), shown: await tab.run(() => document.querySelector('.views > .view.tab-active')?.id) });
      await tapDive(tab);
      await sleep(1200);
      expect(`${label}, round ${round}: a dive is shown`, { dive: true }, { dive: await tab.run(() => /^\/dives\//.test(document.querySelector('#view-logbook').f7View.router.currentRoute?.url ?? '')) });
      // The account sheet from the rail's account row, then Réglages in it.
      await tab.run(() => document.querySelector('.bc-nav-rail-account, .bc-account-avatar')?.click());
      await sleep(700);
      await tab.run(() => [...document.querySelectorAll('.bc-account-sheet a, .bc-account-sheet button')].find((el) => el.getAttribute('href') === '#settings' || el.getAttribute('data-row') === 'settings')?.click());
      await sleep(2500);
      expect(`${label}, round ${round}: one Réglages list and its first subpage in the Account view`, { shown: 'view-account', masters: 1, route: '/settings/display', top: '/settings/display', history: '/account /settings/ /settings/display' }, await stack(tab));
      expect(`${label}, round ${round}: the app found nothing broken and repaired nothing`, { events: '' }, { events: await events(tab) });
    }
    await settled(tab, `${label}: the Account view is sound`, { split: true, route: '/settings/display' });
    tab.ws.close();
  }
}

/**
 * Christian's report of 9 December 2026 (Android tablet): Réglages › Unités, a unit changed, then Réglages' back arrow. The
 * right column went empty and the app froze: the router's Back from the Account view, with Réglages as its list and Unités
 * beside it, removed both pages and left the view with no current page. Back from Réglages now returns to where the diver
 * was before opening it (lib/navigation.svelte.js, leaveSettings). Each case changes a unit and puts it back, then leaves
 * Réglages with its arrow or the Back key, and checks the screen shown, the Account view and the trace.
 */
async function settingsLeaveFlows(expect) {
  const events = (tab) => tab.run(async () => (await import('/src/lib/nav-trace.js')).traceEvents().filter((e) => e.type === 'broken' || e.type === 'repair').map((e) => `${e.type} ${e.detail}`).join(' | '));
  const path = (u) => String(u ?? '').replace(/\?.*$/, '');
  const shown = (tab) =>
    tab.run(() => {
      const view = document.querySelector('.views > .view.tab-active');
      return { view: view?.id, route: String(view?.f7View?.router?.currentRoute?.url ?? '').replace(/\?.*$/, '') };
    });
  const account = (tab) =>
    tab.run(() => {
      const view = document.querySelector('#view-account');
      const router = view.f7View.router;
      const pages = [...view.querySelectorAll(':scope > .page')];
      return { history: router.history.map((u) => u.replace(/\?.*$/, '')).join(' '), current: pages.filter((p) => p.classList.contains('page-current')).length, masters: pages.filter((p) => p.classList.contains('page-master')).length };
    });
  /** Taps the back arrow of a page of the view on screen: the Réglages list (`page-master`) or the page on top. */
  const tapArrow = async (tab, which) => {
    const box = await tab.run((which) => {
      const view = document.querySelector('.views > .view.tab-active');
      const page = which === 'master' ? view.querySelector(':scope > .page-master') : [...view.querySelectorAll(':scope > .page-current')].pop();
      const a = [...(page?.querySelectorAll('.navbar .left a') ?? [])].find((e) => e.getClientRects().length && e.querySelector('.icon-back'));
      const r = a?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, which);
    if (!box) throw new Error(`no back arrow on the ${which} page`);
    await tab.tapAt(box.x, box.y);
  };
  /** Opens Unités, changes the unit system, then puts it back (the next flows read the usual units). */
  const changeUnits = async (tab, label) => {
    await tab.run(() => {
      const view = document.querySelector('.views > .view.tab-active');
      const a = [...view.querySelectorAll('a')].find((e) => e.getAttribute('href') === '/settings/units' && e.getClientRects().length);
      if (a) a.click();
      else view.f7View.router.navigate('/settings/units');
      return 1;
    });
    await atRest(tab);
    await waitIn(tab, () => !!document.querySelector('.views > .view.tab-active > .page-current [role="radio"][aria-checked="false"]'));
    const changed = await tab.run(async () => {
      const page = [...document.querySelectorAll('.views > .view.tab-active > .page-current')].pop();
      const radios = [...page.querySelectorAll('[role="radiogroup"]')][0]?.querySelectorAll('[role="radio"]') ?? [];
      const before = [...radios].find((r) => r.getAttribute('aria-checked') === 'true');
      const other = [...radios].find((r) => r.getAttribute('aria-checked') === 'false');
      if (!before || !other) return false;
      other.click();
      await new Promise((r) => setTimeout(r, 600));
      const after = [...radios].find((r) => r.getAttribute('aria-checked') === 'true');
      before.click();
      await new Promise((r) => setTimeout(r, 600));
      return after === other;
    });
    expect(`${label}: a unit changed in Unités`, { changed: true }, { changed });
  };
  const opened = (tab) => tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openSettings(); return 1; });
  const dismiss = async (tab) => {
    for (let i = 0; i < 3 && (await tab.run(() => !!document.querySelector('.modal-in'))); i++) await hardwareBack(tab), await sleep(500);
  };

  // --- Android tablet: Réglages is the list of the Account view, Unités beside it -----------------------------------
  for (const [label, width, from, how] of [
    ['Android tablet 1280x800, from a dive, arrow', 1280, 'dive', 'arrow'],
    ['Samsung SM-P613 1340x800, from a dive, arrow', 1340, 'dive', 'arrow'],
    ['Android tablet 1280x800, from Sites, arrow', 1280, 'sites', 'arrow'],
    ['Android tablet 1280x800, from Sites, Back key', 1280, 'sites', 'key'],
  ]) {
    console.log(`Réglages › Unités, then Back: ${label}`);
    const tab = await openTab(width, 800, false, false, false, { theme: 'md' });
    await sleep(1500);
    await dismiss(tab);
    if (from === 'dive') {
      await tapDive(tab);
      await atRest(tab);
    } else await tab.run((s) => document.querySelector(`.bc-nav-rail--item[href="#${s}"], [href="#${s}"]`)?.click(), from);
    await sleep(900);
    const before = await shown(tab);
    await opened(tab);
    await atRest(tab);
    await sleep(600);
    await changeUnits(tab, label);
    await settled(tab, `${label}: Unités beside Réglages`, { split: true, route: '/settings/units', setup: true });
    if (how === 'arrow') await tapArrow(tab, 'master');
    else await hardwareBack(tab);
    await sleep(1500);
    await atRest(tab);
    expect(`${label}: back where the diver was`, before, await shown(tab));
    expect(`${label}: the app found nothing broken and repaired nothing`, { events: '' }, { events: await events(tab) });
    await settled(tab, `${label}: the screen shown is sound`, { split: true, route: before.route });
    if (how === 'arrow') expect(`${label}: Réglages is closed, the Account view on its first screen`, { history: '/account', current: 1 }, await account(tab));
    // Réglages opens again, once: closed by the arrow, on its first subpage; left with the Back key, which keeps the Account
    // view as it was (accountSettingsFlows), on Unités.
    const subpage = how === 'arrow' ? '/settings/display' : '/settings/units';
    await opened(tab);
    await atRest(tab);
    await sleep(900);
    expect(`${label}: Réglages opens again`, { history: `/account /settings/ ${subpage}`, current: 1, masters: 1 }, await account(tab));
    await settled(tab, `${label}: Réglages opened again is sound`, { split: true, route: subpage });
    tab.ws.close();
  }

  // --- Phones: Réglages is a page over the section ------------------------------------------------------------------
  for (const [label, theme] of [
    ['Android phone 390x844', 'md'],
    ['iPhone 390x844', 'ios'],
  ]) {
    console.log(`Réglages over a dive, Unités, then Back: ${label}`);
    const tab = await openTab(390, 844, true, false, false, { theme });
    await sleep(1500);
    await dismiss(tab);
    // A page that is not the section's first one: a dive.
    await tapDive(tab);
    await atRest(tab);
    await sleep(600);
    const before = await shown(tab);
    expect(`${label}: a dive is shown`, { dive: true }, { dive: /^\/dives\//.test(before.route) });
    await opened(tab);
    await atRest(tab);
    await changeUnits(tab, label);
    await settled(tab, `${label}: Unités`, { route: '/settings/units', setup: true });
    await tapArrow(tab, 'top');
    await atRest(tab);
    await settled(tab, `${label}: Unités' arrow leads to Réglages`, { route: '/settings/' });
    if (theme === 'md') {
      // iPhone: Réglages' overview has the ☰ button (it is in the side menu), no arrow.
      await tapArrow(tab, 'top');
      await atRest(tab);
      await sleep(400);
      expect(`${label}: Réglages' arrow leads back to the dive`, before, await shown(tab));
      await settled(tab, `${label}: the dive is sound`, { route: before.route });
    } else {
      await hardwareBack(tab);
      await atRest(tab);
      await sleep(400);
      expect(`${label}: Back leads back to the dive`, before, await shown(tab));
    }
    expect(`${label}: the app found nothing broken and repaired nothing`, { events: '' }, { events: await events(tab) });
    tab.ws.close();
  }
}

/**
 * The harness for another script (tests/visual/compare.mjs): the same development server, core host, sample logbook and
 * Chrome as the flows. `cleanup` stops them.
 */
export { blankTab, openTab, openPlusTab, makePlus, core, sleep, cleanup, PORT, root, seeded, home };

/** What each block of flows made and how long it took, for the summary at the end. @type {{ name: string, checks: number, seconds: number }[]} */
const blocks = [];

// Imported by another script (tests/visual/compare.mjs): the harness above is set up, no flow runs.
if (isMain) {
  try {
    const ONLY = ['--trip-arrivals-only', '--noted-merge-only', '--trip-free-only', '--delete-only', '--monkey-only', '--gestures-only', '--regressions-only', '--export-only', '--divelogs-only', '--desktop-only', '--computer-photo-only', '--units-only', '--profile-section-only', '--cold-profile-only', '--account-back-only', '--profile-insets-only', '--gear-add-only', '--gear-type-dialog-only', '--gear-dates-only', '--piece-segments-only', '--piece-menu-only', '--new-piece-back-only', '--gear-delete-only', '--gear-selection-only', '--maintenance-entry-only', '--profile-info-widths-only', '--profile-layers-only', '--sync-line-only', '--sync-state-only', '--encrypted-only', '--external-links-only', '--dive-renumber-only', '--dive-media-only', '--download-only', '--certs-fab-only', '--cert-agencies-only', '--cert-full-only', '--cert-swipe-only', '--settings-computers-only', '--long-press-only', '--equipment-only', '--benthic-import-only', '--list-header-only', '--desktop-header-only', '--site-card-only', '--bottom-dialogs-only', '--cylinder-types-only', '--detail-only', '--multi-dive-only', '--dive-tabs-only', '--access-only', '--stats-pane-only', '--profile-times-only', '--segmented-only', '--first-tap-only', '--lists-paper-only', '--account-menu-only', '--tools-home-only', '--tools-buttons-only', '--tools-pane-only', '--gear-pane-edit-only', '--date-fields-only', '--trips-wide-only', '--live-language-only', '--piece-mockups-only', '--choice-menu-only', '--new-site-only', '--site-edit-only', '--cylinder-type-delete-only', '--menu-reset-only', '--desktop-settings-only', '--settings-back-only', '--account-settings-only', '--settings-leave-only', '--one-name-only', '--rating-stars-only', '--tablet-panes-only', '--ipad-reading-only', '--dive-suit-only', '--weight-suggestion-only', '--equipment-columns-only', '--planner-ipad-only', '--ios-bar-only', '--header-fold-only', '--tools-offer-only', '--computer-duplicates-only', '--profile-mouse-pan-only'];
    const fixed = !ONLY.some((flag) => args.has(flag));
    const [phoneOnly, tabletOnly, welcomeOnly] = ['--phone-only', '--tablet-only', '--welcome-only'].map((flag) => args.has(flag));
    /** One check: every key of `want` has that value in `got`. */
    const expect = (label, want, got) => {
      checks++;
      const bad = Object.entries(want).filter(([k, v]) => got[k] !== v).map(([k, v]) => `${k} is ${JSON.stringify(got[k])}, expected ${JSON.stringify(v)}`);
      if (bad.length) {
        failures.push({ label, problems: bad, got });
        console.log(`  FAIL ${label}: ${bad.join('; ')}`);
      } else console.log(`  ok   ${label}`);
    };
    /** Closes every other tab of Chrome (the earlier blocks leave theirs open, and a hidden tab does not lay out or animate). */
    const closeOtherTabs = async (/** @type {string} */ keepId) => {
      const list = await (await fetch(`${wsBase}/json/list`)).json();
      for (const target of list) if (target.type === 'page' && target.id !== keepId) await fetch(`${wsBase}/json/close/${target.id}`).catch(() => {});
    };
    const harness = { waitIn, atRest, openEditPage, openTab, closeOtherTabs, sleep, settled, tapDive, tapText, tapBack, hardwareBack, readStack, expect, failureCount: () => failures.length };
    const monkey = (/** @type {string} */ only) => () =>
      monkeyFlows({
        ...harness,
        only,
        blankTab: async () => (await (await fetch(`${wsBase}/json/new?about:blank`, { method: 'PUT' })).json()).id,
        activate: (id) => fetch(`${wsBase}/json/activate/${id}`),
        count: () => void checks++,
        fail: (label, problems, extra = {}) => {
          failures.push({ label, problems, ...extra });
          console.log(`  FAIL ${label}: ${problems.join('; ')}`);
        },
      });
    /**
     * Every block of flows: its name, the flag that runs it alone, its usual duration in seconds (to share the blocks among
     * shards), whether the whole run includes it, and what it runs.
     * @type {[string, string, number, boolean, () => Promise<unknown>][]}
     */
    const all = [
      ['delete responsiveness', '--delete-only', 60, false, () => deleteFlows(expect)],
      ['export', '--export-only', 17, true, () => exportFlows(expect)],
      ['divelogs upload', '--divelogs-only', 30, true, () => divelogsFlows(expect)],
      ['computer photo', '--computer-photo-only', 10, !phoneOnly && !tabletOnly && !welcomeOnly, () => computerPhotoFlows(expect)],
      ['units', '--units-only', 2, true, () => unitsMenuFlows(expect)],
      ['profile section', '--profile-section-only', 40, true, () => profileSectionFlows(expect)],
      ['cold profile', '--cold-profile-only', 15, !phoneOnly && !welcomeOnly, () => coldProfileFlows(expect)],
      ['account back', '--account-back-only', 25, !phoneOnly && !welcomeOnly, () => accountBackFlows(expect)],
      // Réglages from the account sheet over a dive, on a tablet (error report of 1 December 2026).
      ['account settings', '--account-settings-only', 30, !phoneOnly && !welcomeOnly, () => accountSettingsFlows(expect)],
      ['settings leave', '--settings-leave-only', 40, !welcomeOnly, () => settingsLeaveFlows(expect)],
      ['profile insets', '--profile-insets-only', 19, !phoneOnly && !welcomeOnly, () => profileInsetsFlows(expect)],
      ['profile info', '--profile-info-widths-only', 20, true, () => profileInfoWidthsFlows(expect)],
      ['maintenance entry', '--maintenance-entry-only', 15, true, () => maintenanceEntryFlows(expect)],
      ['gear add', '--gear-add-only', 15, !phoneOnly && !welcomeOnly, () => gearAddFlows(expect)],
      ['gear type', '--gear-type-dialog-only', 35, true, () => gearTypeDialogFlows(expect)],
      ['gear dates', '--gear-dates-only', 25, true, () => gearDatesFlows(expect)],
      ['piece segments', '--piece-segments-only', 15, true, () => pieceSegmentsFlows(expect)],
      ['piece menu', '--piece-menu-only', 20, true, () => pieceMenuFlows(expect)],
      ['new piece back', '--new-piece-back-only', 15, true, () => newPieceBackFlows(expect)],
      // Every date field follows the date format of Settings, on a phone, a tablet and the desktop (tests/e2e/date-fields.mjs).
      ['date fields', '--date-fields-only', 60, !welcomeOnly, () => dateFieldsFlows({ ...harness, openPlusTab })],
      ['trips, wide desktop', '--trips-wide-only', 60, !welcomeOnly, () => tripsWideFlows({ ...harness, openPlusTab })],
      // A drag with the mouse pans the zoomed full-screen profile (tests/e2e/profile-mouse-pan.mjs).
      ['profile mouse pan', '--profile-mouse-pan-only', 15, !phoneOnly && !tabletOnly && !welcomeOnly, () => profileMousePanFlows(harness)],
      ['trip arrivals', '--trip-arrivals-only', 40, !phoneOnly && !tabletOnly && !welcomeOnly, () => tripArrivalFlows({ ...harness, openPlusTab })],
      // Dives noted by hand merged with the downloaded or imported ones (task 2026-12-17-614, tests/e2e/noted-merge.mjs).
      ['noted merge', '--noted-merge-only', 60, !tabletOnly && !welcomeOnly, () => notedMergeFlows(harness)],
      // Without Benthic+ a trip's own data is never written and the trip opens on the free sheet (task 2026-12-17-615).
      ['trips free', '--trip-free-only', 40, !phoneOnly && !tabletOnly && !welcomeOnly, () => tripFreeFlows(harness)],
      // The language picked in Réglages or on another device applies at once, without a restart (tests/e2e/live-language.mjs).
      ['live language', '--live-language-only', 40, !welcomeOnly, () => liveLanguageFlows({ ...harness, openPlusTab, readStack })],
      // The equipment pieces against the per-type mock-ups: the maintenance history, the form's left edge, the segments, the cylinder (tests/e2e/piece-mockups.mjs).
      ['piece mockups', '--piece-mockups-only', 45, !welcomeOnly, () => pieceMockupsFlows({ ...harness, openPlusTab, shot })],
      // The single-choice widget of Settings on every device (tests/e2e/choice-menu.mjs).
      ['choice menu', '--choice-menu-only', 20, !welcomeOnly, () => choiceMenuFlows({ ...harness, shot })],
      ['gear delete', '--gear-delete-only', 30, true, () => gearDeleteFlows(expect)],
      ['gear selection', '--gear-selection-only', 30, true, () => gearSelectionFlows(expect)],
      // Duplicate dive computers settled in Profil › Équipement for Benthic+ (tests/e2e/computer-duplicates.mjs, task 481).
      ['computer duplicates', '--computer-duplicates-only', 60, !welcomeOnly, () => computerDuplicateFlows({ ...harness, openPlusTab, core, work, home, sample, seeded, shot })],
      ['gear pane edit', '--gear-pane-edit-only', 25, !welcomeOnly, () => gearPaneEditFlows(expect)],
      ['certifications add', '--certs-fab-only', 20, !phoneOnly && !welcomeOnly, () => certsFabFlows(expect)],
      ['certification agencies', '--cert-agencies-only', 12, true, () => certificationAgencyFlows(expect)],
      ['certification full screen', '--cert-full-only', 12, !tabletOnly && !welcomeOnly, () => certFullScreenFlows(expect)],
      ['certification swipe', '--cert-swipe-only', 20, !tabletOnly && !welcomeOnly, () => certSwipeFlows(expect)],
      ['settings', '--settings-computers-only', 45, true, () => settingsComputersFlows(expect)],
      ['profile layers', '--profile-layers-only', 5, true, () => profileLayersFlows(expect)],
      ['sync line', '--sync-line-only', 45, !phoneOnly && !tabletOnly && !welcomeOnly, () => syncLineFlows({ ...harness, shot })],
      ['dive media', '--dive-media-only', 40, !phoneOnly && !tabletOnly && !welcomeOnly, () => diveMediaFlows({ ...harness, openPlusTab, makePlus, shot, mediaFolder })],
      ['sync state', '--sync-state-only', 30, !phoneOnly && !tabletOnly && !welcomeOnly, () => syncStateFlows({ ...harness, shot })],
      ['one name', '--one-name-only', 120, !phoneOnly && !tabletOnly && !welcomeOnly, () => oneNameFlows({ ...harness, shot })],
      // The encrypted data of a device without the key: the locked Profil, the recovery key page, the approving prompt (task 467).
      ['encrypted data', '--encrypted-only', 30, !phoneOnly && !tabletOnly && !welcomeOnly, () => encryptedDataFlows({ ...harness, shot })],
      // Links that leave the app: the « open in new » mark and « Ouvre une autre app » on every look (task 471).
      ['external links', '--external-links-only', 30, !phoneOnly && !tabletOnly && !welcomeOnly, () => externalLinksFlows({ ...harness, shot })],
      ['dive renumbering', '--dive-renumber-only', 25, !phoneOnly && !tabletOnly && !welcomeOnly, () => diveRenumberFlows({ ...harness, shot })],
      // The download from a dive computer, step by step (tests/e2e/download-flow.mjs).
      ['download', '--download-only', 60, !phoneOnly && !tabletOnly && !welcomeOnly, () => downloadFlows({ ...harness, shot })],
      // The desktop dive detail's Équipement tab, one card per section (tests/e2e/desktop-equipment.mjs).
      ['desktop equipment', '--equipment-only', 25, !phoneOnly && !tabletOnly && !welcomeOnly, () => desktopEquipmentFlows({ ...harness, shot })],
      // The import of a .benthic file, on every device (tests/e2e/benthic-import-flow.mjs).
      ['benthic import', '--benthic-import-only', 90, !phoneOnly && !tabletOnly && !welcomeOnly, async () => {
        try { await benthicImportFlows({ ...harness, shot, work, core, seeded, home }); } finally {
          // The « Remplacer » flows leave the harness core with the file's dives (no cylinders); the blocks that follow in this process
          // (cylinder types, ...) expect the sample logbook, which is loaded again into the same repository (the app reopens it at start).
          await core('importFile', { source: seeded, repo: `${path.join(home, 'carnet')}[main]` });
        }
      }],
      // The desktop logbook's list header at several column widths (tests/e2e/desktop-list-header.mjs).
      ['desktop band header', '--desktop-header-only', 25, !phoneOnly && !tabletOnly && !welcomeOnly, () => desktopHeaderFlows({ ...harness, shot })],
      ['desktop site card', '--site-card-only', 30, !phoneOnly && !tabletOnly && !welcomeOnly, () => desktopSiteCardFlows({ ...harness, shot })],
      ['bottom dialogs', '--bottom-dialogs-only', 30, !welcomeOnly, () => bottomDialogFlows({ ...harness, shot })],
      ['desktop list header', '--list-header-only', 25, !phoneOnly && !tabletOnly && !welcomeOnly, () => desktopListHeaderFlows({ ...harness, shot })],
      // Settings › Équipement › Types de bouteilles: one list, the chips, a new type, its deletion (tests/e2e/cylinder-types.mjs).
      ['cylinder types', '--cylinder-types-only', 30, !phoneOnly && !tabletOnly && !welcomeOnly, () => cylinderTypeFlows({ ...harness })],
      ['cylinder type deletion', '--cylinder-type-delete-only', 30, !phoneOnly && !tabletOnly && !welcomeOnly, () => cylinderTypeDeleteFlows({ ...harness, core })],
      // The desktop logbook's trip rows and the dive detail's right pane (tests/e2e/desktop-detail.mjs).
      ['desktop detail', '--detail-only', 30, !phoneOnly && !tabletOnly && !welcomeOnly, () => desktopDetailFlows({ ...harness, shot })],
      // « Décaler la date et l’heure » and « Modifier ensemble » on the selected dives (tests/e2e/multi-dive.mjs).
      ['multi-dive actions', '--multi-dive-only', 40, !phoneOnly && !tabletOnly && !welcomeOnly, async () => {
        await multiDiveFlows({ ...harness, shot });
        await desktopSkeletonFlows({ ...harness, shot });
      }],
      // The dive detail's tabs and in-place editing on the desktop, a tablet and a phone (tests/e2e/dive-detail-tabs.mjs).
      ['dive detail tabs', '--dive-tabs-only', 60, !phoneOnly && !tabletOnly && !welcomeOnly, () => diveDetailTabsFlows({ ...harness, shot })],
      ['tablet panes', '--tablet-panes-only', 60, !welcomeOnly, () => tabletPanesFlows({ ...harness, shot })],
      // iPad: the dive page in reading style, the folded sidebar, the blue list headers (tests/e2e/ipad-reading.mjs).
      ['ipad reading', '--ipad-reading-only', 60, !phoneOnly && !welcomeOnly, () => ipadReadingFlows({ ...harness, shot })],
      // One suit and several undergarments in the dive's Équipement on the five looks (tests/e2e/dive-suit.mjs, task 2026-12-02-476).
      ['dive suit', '--dive-suit-only', 40, !welcomeOnly, () => diveSuitFlows({ ...harness, shot })],
      // The suggested weight on every device (tests/e2e/weight-suggestion.mjs, task 2026-12-02-477).
      ['weight suggestion', '--weight-suggestion-only', 25, !welcomeOnly, () => weightSuggestionFlows({ ...harness, shot })],
      // The dive's Équipement tab in two columns on a wide desktop pane and a 13-inch iPad in landscape (tests/e2e/equipment-columns.mjs).
      ['equipment columns', '--equipment-columns-only', 40, !phoneOnly && !welcomeOnly, () => equipmentColumnsFlows({ ...harness, shot })],
      // The planner on the iPad in reading style, the date and the time of a new dive everywhere, the note (tests/e2e/planner-ipad.mjs).
      // The iPhone bar, the Benthic+ star and the iOS alert dim (tests/e2e/ios-bar.mjs).
      ['ios bar', '--ios-bar-only', 40, !tabletOnly && !welcomeOnly, () => iosBarFlows({ ...harness, openPlusTab, shot })],
      // The phone's folding header, driven by a threshold of the scroll (tests/e2e/header-fold.mjs).
      ['header fold', '--header-fold-only', 30, !tabletOnly && !welcomeOnly, () => headerFoldFlows(harness)],
      ['tools offer', '--tools-offer-only', 30, !tabletOnly && !welcomeOnly, () => toolsOfferFlows({ ...harness, shot })],
      ['planner ipad', '--planner-ipad-only', 40, !phoneOnly && !tabletOnly && !welcomeOnly, () => plannerIpadFlows({ ...harness, shot })],
      // The five stars of the Informations tab inside their card at every tablet and desktop width (tests/e2e/rating-stars.mjs).
      ['rating stars', '--rating-stars-only', 60, !phoneOnly && !welcomeOnly, () => ratingStarsFlows({ ...harness, shot })],
      // The right to the desktop app: the sign-in screen, the band from day 25, the read-only logbook (tests/e2e/desktop-access.mjs).
      ['desktop access', '--access-only', 40, !phoneOnly && !tabletOnly && !welcomeOnly, () => desktopAccessFlows({ ...harness, shot })],
      // Statistics on a tablet: a chart or the heat map in the right pane (tests/e2e/stats-pane.mjs).
      ['statistics pane', '--stats-pane-only', 20, !phoneOnly && !welcomeOnly, () => statsPaneFlows({ ...harness, shot })],
      // « Entrée » and « Sortie » under the profile, lined up with the time axis's first and last labels (tests/e2e/profile-times.mjs).
      ['profile times', '--profile-times-only', 40, !welcomeOnly, () => profileTimesFlows({ ...harness, shot })],
      // Réglages as the mock-ups draw it: the desktop menu in three groups, its summaries, the pages behind it (tests/e2e/desktop-settings.mjs).
      ['desktop settings', '--desktop-settings-only', 40, !phoneOnly && !tabletOnly && !welcomeOnly, () => desktopSettingsFlows({ ...harness, openPlusTab })],
      // Every way a tap on a button was lost: a sliding finger, Framework7's click filter, a closing dialog's backdrop (tests/e2e/first-tap.mjs).
      ['first tap', '--first-tap-only', 15, !welcomeOnly, () => firstTapFlows({ ...harness })],
      // The segmented buttons against their mock-ups, per look and device (tests/e2e/segmented.mjs).
      ['segmented buttons', '--segmented-only', 40, !welcomeOnly, () => segmentedFlows({ ...harness, openPlusTab, shot })],
      // The main menu opens each section in its default state, on every device (Christian's report of 30 November 2026).
      ['menu reset', '--menu-reset-only', 90, !welcomeOnly, () => menuResetFlows({ ...harness, openPlusTab })],
      // Back from a screen opened over Réglages on the desktop leads to Réglages in one step (Christian's error report of 30 November 2026).
      ['settings back', '--settings-back-only', 40, !phoneOnly && !tabletOnly && !welcomeOnly, () => settingsBackFlows({ ...harness })],
      // Dive and site lists on white paper, with separators and the Material row states (tests/e2e/lists-paper.mjs).
      ['lists paper', '--lists-paper-only', 40, !welcomeOnly, () => listsPaperFlows({ ...harness, shot })],
      // The account menu as wide as its texts, on a tablet and the desktop (tests/e2e/account-menu-width.mjs).
      // Choosing Outils shows the Tools home (tests/e2e/tools-home.mjs).
      ['tools home', '--tools-home-only', 15, !phoneOnly && !welcomeOnly, () => toolsHomeFlows({ ...harness })],
      // Outils on a tablet: the tools list and the tool in the right pane (tests/e2e/tools-pane.mjs).
      ['tools pane', '--tools-pane-only', 25, !phoneOnly && !welcomeOnly, () => toolsPaneFlows({ ...harness, shot })],
      ['desktop tools buttons', '--tools-buttons-only', 10, !phoneOnly && !tabletOnly && !welcomeOnly, () => desktopBestMixButtonFlows({ ...harness })],
      ['account menu width', '--account-menu-only', 15, !phoneOnly && !welcomeOnly, () => accountMenuWidthFlows({ ...harness, shot })],
      ['phone', '', 160, !tabletOnly && !welcomeOnly, () => phoneFlows()],
      ['first launch', '', 10, !tabletOnly, () => welcomeFlows()],
      ['tablet', '', 8, !phoneOnly, () => tabletFlows()],
      ['long press', '--long-press-only', 20, !welcomeOnly, () => longPressFlows(expect)],
      ['desktop', '--desktop-only', 10, !phoneOnly && !tabletOnly, () => desktopFlows()],
      // The touches the system takes away (tests/e2e/navigation-gestures.mjs).
      ['gestures', '--gestures-only', 18, !tabletOnly && !welcomeOnly, () => gestureFlows(harness)],
      // The faults the random sequences found (tests/e2e/navigation-regressions.mjs).
      ['regressions', '--regressions-only', 25, !tabletOnly && !welcomeOnly, () => regressionFlows(harness)],
    ['site edit region', '--site-edit-only', 40, !welcomeOnly, async () => {
      try { await siteEditRegionFlows({ ...harness, shot }); } finally {
        // Its « Supprimer » flows delete sites of the harness core (the first named one, Les Escoumins at times); the blocks that
        // follow in this process (new site world map, ...) expect the sample logbook, loaded again as after the benthic import.
        await core('importFile', { source: seeded, repo: `${path.join(home, 'carnet')}[main]` });
      }
    }],
    ['new site world map', '--new-site-only', 60, !phoneOnly && !tabletOnly && !welcomeOnly, () => newSiteWorldMapFlows({ ...harness, openPlusTab, shot })],
      // Seeded random sequences (tests/e2e/navigation-monkey.mjs), one block for each configuration.
      ...['phone-md', 'phone-ios', 'tablet-md'].map((config) => /** @type {[string, string, number, boolean, () => Promise<unknown>]} */ ([`monkey ${config}`, '--monkey-only', 40, !args.has('--no-monkey') && !tabletOnly && !phoneOnly && !welcomeOnly, monkey(config)])),
    ];
    // --shard=2/3: this process runs its share of the blocks (the heaviest first, each to the lightest shard); see
    // tests/e2e/navigation-parallel.mjs, which starts the shards together.
    const shardArg = [...args].find((a) => a.startsWith('--shard='))?.slice(8).split('/').map(Number);
    /** @type {Map<string, number>} */
    const shardOf = new Map();
    if (shardArg) {
      const loads = Array(shardArg[1]).fill(0);
      for (const [name, , seconds] of [...all].sort((a, b) => b[2] - a[2])) {
        const lightest = loads.indexOf(Math.min(...loads));
        loads[lightest] += seconds;
        shardOf.set(name, lightest + 1);
      }
    }
    const wipeStorage = async (again = true) => {
      const tab = await openTab(390, 844, true);
      // The pages the earlier block left open are closed first: they could write their settings again after the wipe.
      await closeOtherTabs(tab.targetId);
      const wiped = await tab.run(async () => {
        localStorage.clear();
        sessionStorage.clear();
        // The stores are emptied, the databases are not deleted: a deletion waits for every open page to let go of its database
        // and holds back the next opening until then.
        for (const db of (await indexedDB.databases?.()) ?? []) {
          await new Promise((resolve) => {
            const open = indexedDB.open(db.name);
            open.onerror = open.onblocked = () => resolve(null);
            open.onsuccess = () => {
              const conn = open.result;
              const names = [...conn.objectStoreNames];
              if (!names.length) return (conn.close(), resolve(null));
              const tx = conn.transaction(names, 'readwrite');
              for (const name of names) tx.objectStore(name).clear();
              tx.oncomplete = tx.onerror = tx.onabort = () => (conn.close(), resolve(null));
            };
          });
        }
        return 1;
      }).catch((e) => {
        // The wiping tab reloaded under it once (« Promise was collected », the parallel run of 6 December 2026, cause not found):
        // said, and done again in a new tab, rather than the whole shard stopping there.
        if (!again || !/reloaded during an awaited evaluation/.test(String(e))) throw e;
        console.log('  (the storage wipe was cut by a reload of its tab: wiping again)');
        return 0;
      });
      tab.ws.close();
      await fetch(`${wsBase}/json/close/${tab.targetId}`).catch(() => {});
      await sleep(300);
      if (!wiped) await wipeStorage(false);
    };
    for (const [name, flag, , inWholeRun, run] of all) {
      if (!(inWholeRun && fixed) && !(flag && args.has(flag))) continue;
      if (shardArg && shardOf.get(name) !== shardArg[0]) continue;
      // The tabs of this browser share the page's storage (device settings, the pictures, the signed-in state): a block starts
      // from an empty one, so what an earlier block left behind (a named logbook, imperial units, a Benthic+ account) is not read
      // by the next as the app's own state.
      await wipeStorage();
      // The units are saved with the logbook (its « units » line), not in the storage: a block that left feet (noted merge) would be
      // read by the next as the starting state. Metric again, and the sample logbook written again with them.
      await core('setPrefs', { changes: JSON.stringify({ unitSystem: 'metric' }) });
      await core('importFile', { source: seeded, repo: `${path.join(home, 'carnet')}[main]` });
      const checksBefore = checks;
      const started = Date.now();
      // A block that throws (an element it needs is missing) fails with its own message; the next blocks still run.
      try {
        await run();
      } catch (e) {
        failures.push({ label: `block « ${name} »`, problems: [String(e.stack ?? e)] });
        console.log(`  FAIL block « ${name} »: ${String(e.message ?? e).split('\n')[0]}`);
      }
      blocks.push({ name, checks: checks - checksBefore, seconds: Math.round((Date.now() - started) / 1000) });
    }
  } catch (e) {
    failures.push({ label: 'the run', problems: [String(e.stack ?? e)] });
    console.log(`  ERROR ${e.stack ?? e}`);
  }
  // A dependency that Vite meets for the first time while the run goes (a lazily loaded page) makes it optimise again and reload
  // every open page: a pending Runtime.evaluate then fails with « Promise was collected ». Said at the end, so a failure of that kind is not read as the app's.
  const reloads = viteOut.replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter((line) => /new dependencies optimized|optimized dependencies changed|page reload|reloading/i.test(line));
  if (reloads.length) console.log(`\nthe development server reloaded the pages during the run (${reloads.length}):\n  ${reloads.slice(0, 6).join('\n  ')}`);
  if (blocks.length) console.log(`\n${blocks.map((b) => `  ${b.name.padEnd(24)} ${String(b.checks).padStart(4)} checks  ${String(b.seconds).padStart(4)} s`).join('\n')}`);
  console.log(`\n${checks} checks, ${failures.length} failure(s)`);
  if (failures.length) console.log(JSON.stringify(failures.slice(0, 3), null, 1));
  process.exitCode = failures.length ? 1 : 0;
  cleanup();
  setTimeout(() => process.exit(process.exitCode), 300);
}
