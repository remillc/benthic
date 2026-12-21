<script>
  // @ts-check
  // The dive profile in full screen, with zoom (task 2026-12-18-626; detail-zoom-plein-ecran-android, ios-profil-plein-ecran,
  // android-tablette-profil-plein-ecran-paysage, ipad-profil-plein-ecran, bureau-profil-plein-ecran). A layer over the whole
  // app, moved to <body> as the Sites map's full screen is: the header (« Nº x · site · profil », the curve chips, − / + /
  // « Tout voir », « Partager » with its menu « PDF » / « Image » (task 2026-12-21-638); the desktop's ✕ at the far right, the
  // phone's and the tablet's back button left of the title (task 2026-12-21-639: Android's arrow, iOS's chevron)), the profile
  // of the time window (DiveProfile.svelte with `big`, the computer's events on it), and an overview strip of the whole dive
  // with the window and its two handles (two sliders). A phone held upright (detail-plein-ecran-portrait-android,
  // ios-profil-plein-ecran-portrait) stacks it: back, title and Partager; the chips on a row that scrolls sideways; the values
  // (two lines when needed); the chart; the strip; − / + / « Tout voir » at the bottom, within the thumb's reach.
  // ✕, the back button, Back and Escape (lib/back-button.js sends « bc-cancel ») close it; so does turning a phone back to
  // portrait when it was opened by turning it to landscape. The zoom is not kept.
  import { onMount, tick } from 'svelte';
  import { theme } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import DiveProfile from './DiveProfile.svelte';
  import { t } from '../lib/i18n.js';
  import { desktopApp, phoneDevice } from '../lib/layout.svelte.js';
  import { deviceStore } from '../lib/device-store.js';
  import { decimate } from '../lib/profile-decimate.js';
  import { formatDuration } from '../lib/format.js';
  import { ios } from '../lib/layout.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import Icon from './Icon.svelte';
  import { STEP_FACTOR, clampWindow, fullWindow, isWhole, minSpan, panBy, recentre, setEdge, sliderKey, zoomBy } from '../lib/profile-zoom.js';

  /**
   * @type {{
   *   samples: import('benthic-core').DiveSamples,
   *   cylinders: import('benthic-core').Cylinder[],
   *   divemode: string,
   *   maxDepthMm: number,
   *   durationSeconds: number,
   *   startIso?: string,
   *   meanDepthMm?: number,
   *   cursorMean?: boolean,
   *   prefs: import('benthic-core').Prefs,
   *   name: string,
   *   number?: number|null,
   *   hover?: boolean,
   *   events?: import('benthic-core').ComputerEvent[],
   *   onclose: () => void,
   *   computers?: import('../lib/profile-computers.js').ProfileComputer[],
   *   computer?: number,
   *   onpickcomputer?: (index: number) => void,
   *   oncomputers?: () => void,
   *   others?: import('../lib/profile-computers.js').OtherCurve[],
   * }}
   * `computers` … `others` (task 2026-12-21-641): the computer selector, after the title (on its own row under it on a phone held
   * upright), and the « Autres ordinateurs » layer, as DiveProfile.svelte takes them.
   */
  let { samples, cylinders, divemode, maxDepthMm, durationSeconds, startIso, meanDepthMm = 0, cursorMean = true, prefs, name, number = null, hover = false, events = undefined, onclose, computers = [], computer = 0, onpickcomputer = undefined, oncomputers = undefined, others = [] } = $props();

  const times = $derived(samples.timeSeconds);
  const depths = $derived(samples.depthMm);
  const total = $derived(Math.max(1, times.length ? times[times.length - 1] : durationSeconds));
  let win = $state(fullWindow(Math.max(1, samples.timeSeconds.length ? samples.timeSeconds[samples.timeSeconds.length - 1] : durationSeconds)));
  /** @param {import('../lib/profile-zoom.js').TimeWindow} next */
  const show = (next) => (win = clampWindow(next, total));
  const whole = $derived(isWhole(win, total));
  const closest = $derived(win.end - win.start <= minSpan(total) + 0.5);

  // The one-time hint, gone at the first touch, wheel or key (and never shown again on this device).
  const HINT_KEY = 'bc.profileZoomHintSeen';
  let hint = $state(deviceStore.getItem(HINT_KEY) !== '1');
  function dismissHint() {
    if (!hint) return;
    hint = false;
    deviceStore.setItem(HINT_KEY, '1');
  }
  /** A mouse and a wheel: the desktop's words; fingers: the touch words. */
  const pointerFine = desktopApp || (typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches);

  /** @type {HTMLElement|undefined} */
  let root = $state();
  /** The button that opened the view gets the focus back. */
  const opener = typeof document !== 'undefined' ? /** @type {HTMLElement|null} */ (document.activeElement) : null;

  /** Moves the view to <body>, over the whole app, which is out of reach meanwhile. @param {HTMLElement} node */
  function lift(node) {
    document.body.append(node);
    const app = document.getElementById('app');
    if (app) app.inert = true;
    return {
      destroy() {
        node.remove();
        if (app) app.inert = false;
        opener?.focus?.(/** @type {any} */ ({ preventScroll: true }));
      },
    };
  }

  /** A narrow window, a phone held upright: the stacked layout (not the desktop, which keeps its header). */
  const narrowQuery = !desktopApp && typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 599px)') : null;
  let upright = $state(!!narrowQuery?.matches);

  onMount(() => {
    // The view itself takes the focus (a screen reader reads its name; Tab reaches the back button or ✕ first), without a
    // ring on a button.
    tick().then(() => root?.focus({ preventScroll: true }));
    const narrow = () => (upright = !!narrowQuery?.matches);
    narrowQuery?.addEventListener('change', narrow);
    // A phone turned to landscape opened the view (DiveProfile.svelte): turned back to portrait, it returns to the detail.
    // Opened upright (⤢), it stays, in the portrait layout.
    /** @type {MediaQueryList|null} */
    let portrait = null;
    const turned = () => portrait?.matches && onclose();
    if (phoneDevice && typeof matchMedia !== 'undefined' && matchMedia('(orientation: landscape)').matches) {
      portrait = matchMedia('(orientation: portrait)');
      portrait.addEventListener('change', turned);
    }
    return () => {
      narrowQuery?.removeEventListener('change', narrow);
      portrait?.removeEventListener('change', turned);
    };
  });
  /** The back button closes the view as Back and Escape do: through « bc-cancel » (lib/back-button.js). */
  function back() {
    root?.dispatchEvent(new CustomEvent('bc-cancel'));
  }

  /** + − 0 and the arrows, from anywhere in the view but the strip's sliders (they take their own keys). @param {KeyboardEvent} e */
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = /** @type {HTMLElement} */ (e.target);
    if (target.getAttribute?.('role') === 'slider') return;
    const span = win.end - win.start;
    /** @type {import('../lib/profile-zoom.js').TimeWindow|null} */
    let next = null;
    if (e.key === '+' || e.key === '=') next = zoomBy(win, STEP_FACTOR, total);
    else if (e.key === '-') next = zoomBy(win, 1 / STEP_FACTOR, total);
    else if (e.key === '0') next = fullWindow(total);
    else if (e.key === 'ArrowLeft' && target.tagName !== 'BUTTON') next = panBy(win, -span / 10, total);
    else if (e.key === 'ArrowRight' && target.tagName !== 'BUTTON') next = panBy(win, span / 10, total);
    if (!next) return;
    e.preventDefault();
    dismissHint();
    show(next);
  }

  // --- The overview strip: the whole dive, the window and its two handles (two sliders, WAI-ARIA).
  let stripWidth = $state(800);
  const STRIP_H = 40;
  const INSET = 16;
  /** @param {HTMLElement} node */
  function measure(node) {
    const observer = new ResizeObserver((entries) => {
      const w = Math.round(entries[entries.length - 1].contentRect.width);
      if (w) stripWidth = w;
    });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
  /**
   * The strip's handles sit by the screen's edges, where Android's Back gesture starts: a grab there left the view. The system
   * gives way over the strip while the view is open (gestureExclusion; nothing on iOS and the desktop).
   * @param {HTMLElement} node
   */
  function keepEdges(node) {
    /** @param {{ x: number, y: number, width: number, height: number }[]} rects */
    const send = (rects) => {
      try {
        void BenthicCore.gestureExclusion?.({ rects })?.catch(() => {});
      } catch {
        // A plain browser: no plugin.
      }
    };
    const place = () => {
      const r = node.getBoundingClientRect();
      if (r.width && r.height) send([{ x: r.left, y: r.top, width: r.width, height: r.height }]);
    };
    const observer = new ResizeObserver(place);
    observer.observe(node);
    addEventListener('resize', place);
    // Once the view has slid into place.
    const settled = setTimeout(place, 500);
    return {
      destroy() {
        observer.disconnect();
        removeEventListener('resize', place);
        clearTimeout(settled);
        send([]);
      },
    };
  }
  const stripInner = $derived(Math.max(10, stripWidth - 2 * INSET));
  /** @param {number} s */
  const sx = (s) => INSET + (s / total) * stripInner;
  const deepest = $derived.by(() => {
    let d = Math.max(1, maxDepthMm);
    for (let i = 0; i < depths.length; i++) if (depths[i] > d) d = depths[i];
    return d;
  });
  /** @param {number} mm */
  const sy = (mm) => 4 + (mm / deepest) * 32;
  const overview = $derived.by(() => {
    if (!times.length) return { line: '', water: '' };
    const picked = decimate(times, depths, { width: stripInner, tMax: total }) ?? times.map((_, i) => i);
    let line = '';
    for (const i of picked) line += `${line ? 'L' : 'M'}${sx(times[i]).toFixed(1)},${sy(depths[i]).toFixed(1)}`;
    const last = times.length - 1;
    return { line, water: `${line}L${sx(times[last]).toFixed(1)},${sy(0)}L${sx(times[0]).toFixed(1)},${sy(0)}Z` };
  });

  /** @type {HTMLElement|undefined} */
  let stripEl = $state();
  /** The time under a screen x on the strip. @param {number} clientX */
  function stripTime(clientX) {
    const r = stripEl?.getBoundingClientRect();
    if (!r) return 0;
    return ((clientX - r.left - INSET) / stripInner) * total;
  }
  /** @type {{ part: 'start'|'end'|'window'|null, x: number, win: import('../lib/profile-zoom.js').TimeWindow }} */
  let drag = { part: null, x: 0, win: fullWindow(0) };
  /** @param {PointerEvent} e @param {'start'|'end'|'window'|'outside'} part */
  function stripDown(e, part) {
    dismissHint();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    if (part === 'outside') {
      show(recentre(win, stripTime(e.clientX), total));
      part = 'window';
    }
    try {
      /** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser no longer knows (a synthetic one): no capture.
    }
    drag = { part, x: e.clientX, win };
  }
  /** @param {PointerEvent} e */
  function stripMove(e) {
    if (!drag.part) return;
    if (drag.part === 'window') show(panBy(drag.win, ((e.clientX - drag.x) / stripInner) * total, total));
    else win = setEdge(win, drag.part, stripTime(e.clientX), total);
  }
  function stripUp() {
    drag = { ...drag, part: null };
  }
  /** @param {KeyboardEvent} e @param {'start'|'end'} edge */
  function sliderKeys(e, edge) {
    const next = sliderKey(win, edge, e.key, total);
    if (!next) return;
    e.preventDefault();
    dismissHint();
    win = next;
  }
  /** @param {number} s */
  const spoken = (s) => formatDuration(s, 'minutes');

  // --- « Partager » (task 2026-12-21-638, bureau-profil-plein-ecran): a menu of two, « PDF » (the chart and the values at the
  // cursor) and « Image » (the chart, WebP). A tap outside, Escape or Back closes it.
  let shareOpen = $state(false);
  /** Opened from the keyboard: its first item takes the focus (a click leaves it on the button, no focus ring). */
  let shareByKey = false;
  /** @type {HTMLButtonElement|undefined} */
  let shareButton = $state();
  /** @type {HTMLElement|undefined} */
  let shareMenu = $state();
  $effect(() => {
    if (!shareOpen) return;
    if (shareByKey) tick().then(() => /** @type {HTMLElement|null|undefined} */ (shareMenu?.querySelector('[role=menuitem]'))?.focus());
    /** @param {PointerEvent} e */
    const outside = (e) => {
      const target = /** @type {Node} */ (e.target);
      if (!shareMenu?.contains(target) && !shareButton?.contains(target)) shareOpen = false;
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  });
  function closeShare() {
    shareOpen = false;
    shareButton?.focus();
  }
  /** @param {KeyboardEvent} e */
  function shareKeys(e) {
    const items = /** @type {HTMLElement[]} */ ([...(shareMenu?.querySelectorAll('[role=menuitem]') ?? [])]);
    const at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeShare();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
    } else if (e.key === 'Tab') shareOpen = false;
  }
  /** Back while the menu is open closes the menu only. */
  function cancel() {
    if (shareOpen) closeShare();
    else onclose();
  }
  /** @param {'pdf'|'image'} kind */
  async function share(kind) {
    shareOpen = false;
    const svg = /** @type {SVGSVGElement|null|undefined} */ (root?.querySelector('.bc-dive-profile--frame svg'));
    if (!svg) return;
    // The values bar above the chart, item by item (« 30 min 00 s », « Profondeur 101 ft »…).
    const values = [...(root?.querySelector('.bc-dive-profile--readout')?.children ?? [])].map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const o = { svg, title: t('profile.fullscreenTitle', { dive: name }), values, number, date: startIso ?? '' };
    try {
      const { shareProfileImage, shareProfilePdf } = await import('../lib/profile-share.js');
      if (kind === 'pdf') await shareProfilePdf(o);
      else await shareProfileImage(o);
    } catch (e) {
      // Closing the system's share sheet without choosing is not an error.
      if (/cancel/i.test(String(/** @type {any} */ (e)?.message ?? ''))) return;
      console.error('Share the profile', e);
      showSnackbar(t('profile.shareFailed'));
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="bc-profile-fullscreen"
  class:bc-profile-fullscreen--desk={desktopApp}
  role="dialog"
  aria-modal="true"
  aria-label={t('profile.fullscreenTitle', { dive: name })}
  tabindex="-1"
  bind:this={root}
  use:lift
  onbc-cancel={cancel}
  onkeydown={key}
>
  {#snippet zoomButtons(/** @type {number} */ size)}
    <button type="button" class="bc-profile-fullscreen--zoom" aria-label={t('profile.zoomOut')} disabled={whole} onclick={() => (dismissHint(), show(zoomBy(win, 1 / STEP_FACTOR, total)))}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
    </button>
    <button type="button" class="bc-profile-fullscreen--zoom" aria-label={t('profile.zoomIn')} disabled={closest} onclick={() => (dismissHint(), show(zoomBy(win, STEP_FACTOR, total)))}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14 M5 12h14" /></svg>
    </button>
    <button type="button" class="bc-profile-fullscreen--zoom" aria-label={t('profile.zoomReset')} disabled={whole} onclick={() => (dismissHint(), show(fullWindow(total)))}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6 M4 4v4h4" /></svg>
    </button>
  {/snippet}
  {#snippet head(/** @type {import('svelte').Snippet} */ chips, /** @type {import('svelte').Snippet<[boolean, boolean]>} */ picker)}
    <div class="bc-profile-fullscreen--bar" class:bc-profile-fullscreen--bar-upright={upright}>
      {#if !desktopApp}
        <!-- Phones and tablets (task 2026-12-21-639): the back button left of the title; iOS's chevron, in a glass circle when
             the phone is upright (ios-profil-plein-ecran-portrait). -->
        <button type="button" class="bc-profile-fullscreen--back" class:bc-profile-fullscreen--glass={ios && upright} aria-label={t('common.back')} onclick={back}>
          <Icon name={ios ? 'chevronBack' : 'arrowBackLine'} size={ios && upright ? 22 : 24} weight={ios ? 2.6 : 2.2} />
        </button>
      {/if}
      <h1 class="bc-profile-fullscreen--title" class:bc-profile-fullscreen--title-fit={!upright && computers.length > 1 && !!onpickcomputer}>{upright ? name : t('profile.fullscreenTitle', { dive: name })}</h1>
      {#if !upright}
        {@render picker(false, false)}
        <div class="bc-profile-fullscreen--chips">{@render chips()}</div>
        <span class="bc-profile-fullscreen--gap"></span>
        {@render zoomButtons(20)}
      {/if}
      <!-- « Partager » (task 2026-12-21-638): the platform's share icon, at the far right on phones and tablets, left of the
           desktop's ✕. -->
      <button
        type="button"
        class="bc-profile-fullscreen--share"
        class:bc-profile-fullscreen--glass={ios && upright}
        class:bc-profile-fullscreen--share-open={shareOpen}
        aria-label={t('share.title')}
        title={pointerFine ? t('share.title') : undefined}
        aria-haspopup="menu"
        aria-expanded={shareOpen}
        bind:this={shareButton}
        onclick={(e) => {
          shareByKey = e.detail === 0;
          shareOpen = !shareOpen;
        }}
      >
        <Icon name={ios ? 'shareIos' : 'share'} size={22} />
      </button>
      {#if shareOpen}
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="bc-profile-fullscreen--menu" class:bc-profile-fullscreen--menu-ios={ios} role="menu" aria-label={t('share.title')} bind:this={shareMenu} onkeydown={shareKeys}>
          <button type="button" role="menuitem" class="bc-profile-fullscreen--menu-item" onclick={() => share('pdf')}>
            <Icon name="document" size={20} />
            <span class="bc-profile-fullscreen--menu-label">{t('profile.sharePdf')}</span>
            <span class="bc-profile-fullscreen--menu-hint">{t('profile.sharePdfText')}</span>
          </button>
          <button type="button" role="menuitem" class="bc-profile-fullscreen--menu-item" onclick={() => share('image')}>
            <Icon name="image" size={20} />
            <span class="bc-profile-fullscreen--menu-label">{t('profile.shareImage')}</span>
            <span class="bc-profile-fullscreen--menu-hint">{t('profile.shareImageText')}</span>
          </button>
        </div>
      {/if}
      {#if desktopApp}
        <!-- ✕ last, at the far right on the desktop (task 2026-12-21-638). -->
        <button type="button" class="bc-profile-fullscreen--close" aria-label={t('dialog.close')} onclick={onclose}>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12 M18 6L6 18" /></svg>
        </button>
      {/if}
    </div>
    {#if upright && computers.length > 1 && onpickcomputer}
      <!-- « Ordinateur [Perdix AI ▾] » on its own row (detail-plein-ecran-portrait-ordinateurs-android). -->
      <div class="bc-profile-fullscreen--computer-row">{@render picker(true, true)}</div>
    {/if}
    {#if upright}
      <div class="bc-profile-fullscreen--chips bc-profile-fullscreen--chips-upright" class:bc-profile-fullscreen--chips-ios={ios}>{@render chips()}</div>
    {/if}
  {/snippet}
  {#snippet hintOverlay()}
    {#if hint}
      <div class="bc-profile-fullscreen--hint" aria-hidden="true">
        {#if theme.md && phoneDevice}
          <svg width="18" height="18" viewBox="0 0 24 24"><path d="M4 4l6 6 M20 20l-6-6 M4 4h4 M4 4v4 M20 20h-4 M20 20v-4" /></svg>
        {/if}
        {t(pointerFine ? 'profile.zoomHintDesktop' : 'profile.zoomHint')}
      </div>
    {/if}
  {/snippet}

  <DiveProfile
    big
    {hover}
    view={win}
    onview={show}
    oninteract={dismissHint}
    header={head}
    overlay={hintOverlay}
    {samples}
    {cylinders}
    {divemode}
    {maxDepthMm}
    {durationSeconds}
    {startIso}
    {meanDepthMm}
    {cursorMean}
    {prefs}
    {events}
    portrait={upright}
    {computers}
    {computer}
    {onpickcomputer}
    {oncomputers}
    {others}
  />

  <div class="bc-profile-fullscreen--strip" bind:this={stripEl} use:measure use:keepEdges>
    <svg width={stripWidth} height={STRIP_H} aria-hidden="true">
      <rect class="bc-profile-fullscreen--strip-ground" x={INSET} y="0" width={stripInner} height={STRIP_H} rx="6" />
      <path class="bc-profile-fullscreen--strip-water" d={overview.water} />
      <path class="bc-profile-fullscreen--strip-line" d={overview.line} />
      <rect class="bc-profile-fullscreen--strip-dim" x={INSET} y="0" width={Math.max(0, sx(win.start) - INSET)} height={STRIP_H} />
      <rect class="bc-profile-fullscreen--strip-dim" x={sx(win.end)} y="0" width={Math.max(0, INSET + stripInner - sx(win.end))} height={STRIP_H} />
      <rect class="bc-profile-fullscreen--strip-window" x={sx(win.start)} y="1" width={Math.max(1, sx(win.end) - sx(win.start))} height={STRIP_H - 2} rx="4" />
      {#each [win.start, win.end] as at, i (i)}
        <rect class="bc-profile-fullscreen--strip-handle" x={sx(at) - 6} y="6" width="12" height="28" rx="6" />
        <line class="bc-profile-fullscreen--strip-grip" x1={sx(at)} x2={sx(at)} y1="14" y2="26" />
      {/each}
    </svg>
    <!-- The hit areas: outside the window (recentres it), the window (moves it), the two handles (sliders). -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="bc-profile-fullscreen--strip-outside" onpointerdown={(e) => stripDown(e, 'outside')} onpointermove={stripMove} onpointerup={stripUp} onpointercancel={stripUp}></div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="bc-profile-fullscreen--strip-move"
      style:left="{sx(win.start)}px"
      style:width="{Math.max(0, sx(win.end) - sx(win.start))}px"
      onpointerdown={(e) => stripDown(e, 'window')}
      onpointermove={stripMove}
      onpointerup={stripUp}
      onpointercancel={stripUp}
    ></div>
    {#each /** @type {const} */ (['start', 'end']) as edge (edge)}
      {@const value = edge === 'start' ? win.start : win.end}
      <div
        class="bc-profile-fullscreen--strip-thumb"
        style:left="{sx(value)}px"
        role="slider"
        tabindex="0"
        aria-label={t(edge === 'start' ? 'profile.windowStart' : 'profile.windowEnd')}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(value)}
        aria-valuetext={spoken(value)}
        onkeydown={(e) => sliderKeys(e, edge)}
        onpointerdown={(e) => stripDown(e, edge)}
        onpointermove={stripMove}
        onpointerup={stripUp}
        onpointercancel={stripUp}
      ></div>
    {/each}
  </div>
  {#if upright}
    <!-- Upright, − / + / « Tout voir » at the bottom, within the thumb's reach. -->
    <div class="bc-profile-fullscreen--zoom-row">{@render zoomButtons(22)}</div>
  {/if}
</div>

<style>
  @layer bc.components {
    /* Over every bar of the app, under the desktop's menu bar, as the Sites map's full screen. */
    .bc-profile-fullscreen {
      --bc-profile-fullscreen-bar: 52px;
      position: fixed;
      inset: var(--bc-menu-bar-h, 0px) 0 0;
      z-index: 12000;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      padding: 0 var(--f7-safe-area-right, 0px) max(6px, var(--f7-safe-area-bottom, 0px)) var(--f7-safe-area-left, 0px);
      background: var(--bc-background);
      color: var(--bc-text);
      outline: none;
    }
    .bc-profile-fullscreen--desk {
      --bc-profile-fullscreen-bar: 56px;
    }

    .bc-profile-fullscreen--bar {
      flex: none;
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: var(--bc-profile-fullscreen-bar);
      box-sizing: border-box;
      /* The status bar, or the Mac's window buttons. */
      padding: max(var(--f7-safe-area-top, 0px), var(--bc-window-buttons-height, 0px)) 8px 0 16px;
    }
    .bc-profile-fullscreen--close {
      flex: none;
      width: 44px;
      height: 44px;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border: none;
      border-radius: 22px;
      background: none;
      color: var(--bc-text);
      cursor: pointer;

      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
      }
    }

    /* The back button of phones and tablets (task 2026-12-21-639, detail-zoom-plein-ecran-evenements-android,
       ios-profil-plein-ecran): the icon alone, 44 px, at the bar's left edge. */
    .bc-profile-fullscreen--back {
      flex: none;
      width: 44px;
      height: 44px;
      margin-left: -8px;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border: none;
      border-radius: 22px;
      background: none;
      color: var(--bc-text);
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }

    /* « Partager »: the icon alone, as ✕; a circle while its menu is open (bureau-profil-plein-ecran). */
    .bc-profile-fullscreen--share {
      flex: none;
      width: 44px;
      height: 44px;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border: none;
      border-radius: 22px;
      background: none;
      color: var(--bc-text);
      cursor: pointer;

      &.bc-profile-fullscreen--share-open {
        background: var(--bc-surface-container-highest);
      }
    }

    /* The menu under « Partager », at the view's right edge: Material 3's menu (16 px corners, 48 px rows); iOS: a UIMenu. */
    .bc-profile-fullscreen--menu {
      position: absolute;
      top: calc(var(--bc-profile-fullscreen-bar) + max(var(--f7-safe-area-top, 0px), var(--bc-window-buttons-height, 0px)) - 4px);
      right: calc(30px + var(--f7-safe-area-right, 0px));
      z-index: 5;
      min-width: 240px;
      padding: 8px 0;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      border-radius: 16px;
      background: var(--bc-background);
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.24);

      :global(html.dark) & {
        background: var(--bc-surface-container-highest);
      }
    }
    .bc-profile-fullscreen--menu-ios {
      padding: 0;
      border-radius: 13px;
      background: var(--bc-surface);

      .bc-profile-fullscreen--menu-item + .bc-profile-fullscreen--menu-item {
        border-top: 0.5px solid var(--bc-separator);
      }
    }
    .bc-profile-fullscreen--menu-item {
      min-height: 48px;
      padding: 0 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      border: none;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-text);
        outline-offset: -2px;
        border-radius: 8px;
      }
    }
    @media (hover: hover) and (pointer: fine) {
      .bc-profile-fullscreen--menu-item:hover {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
    }
    .bc-profile-fullscreen--menu-label {
      flex: 1;
      font-size: 15px;
    }
    .bc-profile-fullscreen--menu-hint {
      font-size: 12px;
      color: var(--bc-text-2);
    }

    /* The title keeps room for « Nº 5 · Lake Col… » beside the chips, which scroll sideways (detail-zoom-plein-ecran-o2-android). */
    .bc-profile-fullscreen--title {
      flex: 1 0 auto;
      min-width: 0;
      width: 150px;
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      line-height: 20px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* With the computer selector after it (task 2026-12-21-641, bureau-profil-autre-ordinateur): the title as wide as its text. */
    .bc-profile-fullscreen--title-fit {
      flex: 0 1 auto;
      width: auto;
    }
    /* A phone held upright: « Ordinateur [Perdix AI ▾] » on its own row under the title. */
    .bc-profile-fullscreen--computer-row {
      flex: none;
      padding: 0 16px 8px;
    }

    .bc-profile-fullscreen--chips {
      display: flex;
      min-width: 0;
    }

    /* Several computers (tablet and desktop, android-tablette-profil-plein-ecran-ordinateurs-paysage): the chips follow the
       computer selector, scrolling sideways when they do not fit; the zoom buttons stay at the right. */
    .bc-profile-fullscreen--title-fit ~ .bc-profile-fullscreen--chips {
      margin-inline-end: auto;
    }

    .bc-profile-fullscreen--gap {
      flex: none;
      width: 0;
    }

    .bc-profile-fullscreen--zoom {
      flex: none;
      position: relative;
      width: 40px;
      height: 40px;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 20px;
      border: 1px solid var(--bc-separator);
      background: var(--bc-surface);
      color: var(--bc-text);
      cursor: pointer;

      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      /* Material 3's disabled button: 38 %. */
      &:disabled {
        cursor: default;
        svg {
          opacity: 0.38;
        }
      }
    }

    :is(.bc-profile-fullscreen--back, .bc-profile-fullscreen--close, .bc-profile-fullscreen--share, .bc-profile-fullscreen--zoom, .bc-profile-fullscreen--strip-thumb):focus-visible {
      outline: 2px solid var(--bc-text);
      outline-offset: 2px;
    }

    .bc-profile-fullscreen--hint {
      position: absolute;
      left: 50%;
      top: 14px;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: 16px;
      background: color-mix(in srgb, var(--bc-inverse-surface) 85%, transparent);
      color: var(--bc-inverse-on-surface);
      font-size: 13px;
      line-height: 18px;
      max-width: calc(100% - 32px);
      box-sizing: border-box;
      text-align: center;
      pointer-events: none;

      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }

    .bc-profile-fullscreen--strip {
      flex: none;
      position: relative;
      height: 40px;
      margin-top: 6px;
      touch-action: none;
      user-select: none;

      svg {
        display: block;
      }
    }
    .bc-profile-fullscreen--strip-ground {
      fill: var(--bc-background);
    }
    .bc-profile-fullscreen--strip-water {
      fill: var(--bc-profile-zoom-strip-water);
    }
    .bc-profile-fullscreen--strip-line {
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 1;
    }
    .bc-profile-fullscreen--strip-dim {
      fill: color-mix(in srgb, var(--bc-background) 70%, transparent);
    }
    .bc-profile-fullscreen--strip-window {
      fill: none;
      stroke: var(--bc-profile-zoom-accent);
      stroke-width: 2;
    }
    .bc-profile-fullscreen--strip-handle {
      fill: var(--bc-profile-zoom-accent);
    }
    .bc-profile-fullscreen--strip-grip {
      stroke: var(--bc-surface);
      stroke-width: 1.5;
    }

    .bc-profile-fullscreen--strip-outside {
      position: absolute;
      inset: 0;
    }
    .bc-profile-fullscreen--strip-move {
      position: absolute;
      top: 0;
      bottom: 0;
      cursor: grab;
    }
    /* A 32 px target around each 12 px handle. */
    .bc-profile-fullscreen--strip-thumb {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 32px;
      margin-left: -16px;
      border-radius: 8px;
      cursor: ew-resize;
    }

    /* A phone held upright (detail-plein-ecran-portrait-android, ios-profil-plein-ecran-portrait): a 56 px bar with the back
       button, the title (20 px; iOS 17 px bold) and Partager in 48 px targets (iOS: 44 px glass circles); the chips under it on
       a row that scrolls sideways; − / + / « Tout voir » in 48 px circles under the strip. */
    .bc-profile-fullscreen--bar-upright {
      gap: 0;
      min-height: calc(56px + var(--f7-safe-area-top, 0px));
      padding: var(--f7-safe-area-top, 0px) 4px 0;

      .bc-profile-fullscreen--back,
      .bc-profile-fullscreen--share {
        width: 48px;
        height: 48px;
        margin: 0;
        border-radius: 24px;
      }
      .bc-profile-fullscreen--title {
        flex: 1;
        width: auto;
        font-size: 20px;
        line-height: 26px;
      }
      :global(html.ios) & .bc-profile-fullscreen--title {
        font-size: 17px;
        font-weight: 700;
        line-height: 22px;
      }
      .bc-profile-fullscreen--glass {
        width: 44px;
        height: 44px;
        margin: 0 8px;
        border-radius: 22px;
        background: color-mix(in srgb, var(--bc-surface) 92%, transparent);
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
      }
    }
    .bc-profile-fullscreen--chips-upright {
      flex: none;
      padding: 4px 0 10px;

      :global(.bc-dive-profile--layers) {
        padding: 0 16px;
        flex: 1 1 auto;
        overflow-x: auto;
        scrollbar-width: none;
      }
      /* The phone's chips: 32 px, 14 px text (iOS: rounder). */
      :global(.bc-dive-profile--chip) {
        height: 32px;
        padding: 0 12px;
        font-size: 14px;
        font-weight: 500;
      }
      :global(.bc-dive-profile--chip.bc-dive-profile--chip-outline) {
        box-shadow: inset 0 0 0 1px var(--bc-chip-outline);
      }
      :global(.bc-dive-profile--chip:not(.bc-dive-profile--chip-outline)) {
        padding-left: 8px;
        font-weight: 600;
      }
      :global(.bc-dive-profile--face > span) {
        gap: 6px;
      }
      :global(.bc-dive-profile--face .bc-icon) {
        width: 18px;
        height: 18px;
      }
      :global(.bc-dive-profile--filter) {
        min-height: 32px;
      }
    }
    /* iOS (ios-profil-plein-ecran-portrait): rounder, an unchosen chip white with the system's light grey outline. */
    .bc-profile-fullscreen--chips-ios :global(.bc-dive-profile--chip) {
      border-radius: 16px;
    }
    .bc-profile-fullscreen--chips-ios :global(.bc-dive-profile--chip.bc-dive-profile--chip-outline) {
      background: var(--bc-surface);
      box-shadow: inset 0 0 0 1px var(--bc-ios-alert-line);
    }
    .bc-profile-fullscreen--zoom-row {
      flex: none;
      display: flex;
      justify-content: center;
      gap: 16px;
      padding: 12px 0 0;

      .bc-profile-fullscreen--zoom {
        width: 48px;
        height: 48px;
        border-radius: 24px;
      }
    }

    /* A narrow desktop window: the chips and the zoom buttons go to a second row. */
    @media (max-width: 599px) {
      .bc-profile-fullscreen--desk .bc-profile-fullscreen--bar {
        flex-wrap: wrap;
        padding-bottom: 4px;
      }
      .bc-profile-fullscreen--desk .bc-profile-fullscreen--title {
        flex-basis: calc(100% - 112px);
        order: -2;
      }
      /* « Partager » and ✕ stay on the first row, right of the title (the desktop; a phone has its own layout, above). */
      .bc-profile-fullscreen--desk :is(.bc-profile-fullscreen--share, .bc-profile-fullscreen--close) {
        order: -1;
      }
      .bc-profile-fullscreen--desk .bc-profile-fullscreen--chips {
        flex: 1;
      }
      .bc-profile-fullscreen--desk .bc-profile-fullscreen--gap {
        display: none;
      }
    }

  }
</style>
