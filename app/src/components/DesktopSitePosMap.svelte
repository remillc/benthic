<script>
  // @ts-check
  // The small map of the desktop site sheet and of « Nouveau site » (task 2026-11-15-177,
  // mock-ups bureau-sites-fiche, -modifier, -nouveau): the site's position is a crosshair (28 dp,
  // 2.5 dp blue stroke, white halo) fixed on the middle of the map. To correct the position, drag
  // the crosshair or the map under it; the previous position stays as a dashed grey crosshair
  // until the change is kept. The nearby sites are 6 dp grey dots with their names. With
  // `placeOnClick` (a new site), a click on the map brings that point under the crosshair.
  // A new site from a dive (task 2026-11-27-412, mock-up bureau-site-nouveau-plongee) adds `search` (« Chercher un lieu »),
  // `legend`, the diver's sites as blue dots, the world map's sites (`shared`, green dots, a click reuses one) and a red crosshair.
  import { onMount, onDestroy } from 'svelte';
  import Icon from './Icon.svelte';
  import MapPlaceSearch from './MapPlaceSearch.svelte';
  import { t } from '../lib/i18n.js';
  import { createSiteMap, lngLatOf, positionOf } from '../lib/desktop-map.js';

  /**
   * @type {{
   *   position: { latUdeg: number, lonUdeg: number }|null,
   *   previous?: { latUdeg: number, lonUdeg: number }|null,
   *   others?: { uuid: number, name: string, latUdeg: number, lonUdeg: number }[],
   *   hint?: string,
   *   placeOnClick?: boolean,
   *   search?: boolean,
   *   legend?: boolean,
   *   shared?: { id: string, name: string, lat: number, lon: number }[],
   *   onshared?: (id: string) => void,
   *   onmove: (pos: { latUdeg: number, lonUdeg: number }) => void,
   *   oncentre?: (pos: { latUdeg: number, lonUdeg: number }) => void,
   * }}
   * position: where the crosshair is (null: not placed yet; the map frames the other sites).
   * previous: the position before an uncommitted change, drawn as a dashed crosshair.
   * onmove: the diver moved the crosshair or the map (not a move made by the code).
   * oncentre: where the map looks, each time it stops (any move).
   * search: the place search over the map; legend: what the dots are; shared: the world map's sites, onshared: one was clicked.
   */
  let { position, previous = null, others = [], hint = '', placeOnClick = false, search = false, legend = false, shared = [], onshared, onmove, oncentre } = $props();

  /** @type {HTMLElement|undefined} */
  let container = $state();
  let map = $state.raw(/** @type {import('maplibre-gl').Map|undefined} */ (undefined));
  /** @type {typeof import('maplibre-gl')|undefined} */
  let maplibregl;
  /** @type {import('maplibre-gl').Marker[]} */
  let dotMarkers = [];
  /** @type {import('maplibre-gl').Marker|undefined} */
  let previousMarker;
  /** @type {import('maplibre-gl').Marker[]} */
  let sharedMarkers = [];

  const CROSS = 'M14 2v24M2 14h24';

  function drawOthers() {
    if (!map || !maplibregl) return;
    for (const m of dotMarkers) m.remove();
    dotMarkers = others.map((s) => {
      const node = document.createElement('div');
      node.className = 'bc-desktop-pos-map--other';
      node.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = s.name || t('sites.noName');
      node.append(document.createElement('i'), label);
      return new /** @type {typeof import('maplibre-gl')} */ (maplibregl).Marker({ element: node, anchor: 'left' }).setLngLat(lngLatOf(s)).addTo(/** @type {import('maplibre-gl').Map} */ (map));
    });
  }

  /** The world map's sites: green dots with their names; a click reuses the site. */
  function drawShared() {
    if (!map || !maplibregl) return;
    for (const m of sharedMarkers) m.remove();
    sharedMarkers = shared.map((s) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'bc-desktop-pos-map--shared';
      node.setAttribute('aria-label', s.name);
      const label = document.createElement('span');
      label.textContent = s.name;
      node.append(document.createElement('i'), label);
      node.addEventListener('pointerdown', (e) => e.stopPropagation());
      node.addEventListener('click', (e) => {
        e.stopPropagation();
        onshared?.(s.id);
      });
      return new /** @type {typeof import('maplibre-gl')} */ (maplibregl).Marker({ element: node, anchor: 'left' }).setLngLat([s.lon, s.lat]).addTo(/** @type {import('maplibre-gl').Map} */ (map));
    });
  }

  function drawPrevious() {
    if (!map || !maplibregl) return;
    const shown = previous && position && (previous.latUdeg !== position.latUdeg || previous.lonUdeg !== position.lonUdeg) ? previous : null;
    if (!shown) {
      previousMarker?.remove();
      previousMarker = undefined;
      return;
    }
    if (!previousMarker) {
      const node = document.createElement('div');
      node.className = 'bc-desktop-pos-map--previous';
      node.setAttribute('aria-hidden', 'true');
      node.innerHTML = `<svg width="28" height="28" viewBox="0 0 28 28"><path d="${CROSS}" /></svg>`;
      previousMarker = new maplibregl.Marker({ element: node }).setLngLat(lngLatOf(shown)).addTo(map);
    } else previousMarker.setLngLat(lngLatOf(shown));
  }

  /** The crosshair is the middle of the map: a position set by the code is brought under it. */
  function followPosition() {
    if (!map) return;
    if (!position) return;
    const c = map.getCenter();
    if (Math.round(c.lat * 1e6) === position.latUdeg && Math.round(c.lng * 1e6) === position.lonUdeg) return;
    map.jumpTo({ center: lngLatOf(position), zoom: Math.max(map.getZoom(), 13) }, { programmatic: true });
  }

  function frameOthers() {
    if (!map || !maplibregl || position || !others.length) return;
    const points = others.map(lngLatOf);
    map.fitBounds(points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0])), { padding: 30, maxZoom: 11, animate: false }, { programmatic: true });
  }

  /** Dragging the crosshair moves the map under it the other way. @param {PointerEvent} e */
  function dragCross(e) {
    if (!map) return;
    const handle = /** @type {HTMLElement} */ (e.currentTarget);
    handle.setPointerCapture(e.pointerId);
    let x = e.clientX;
    let y = e.clientY;
    const m = map;
    /** @param {PointerEvent} ev */
    const move = (ev) => {
      m.panBy([x - ev.clientX, y - ev.clientY], { duration: 0 }, { programmatic: true });
      x = ev.clientX;
      y = ev.clientY;
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      onmove(positionOf(m.getCenter()));
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  }

  onMount(async () => {
    if (!container) return;
    const made = await createSiteMap(container);
    if (!made) return;
    maplibregl = made.maplibregl;
    const m = made.map;
    map = m;
    followPosition();
    frameOthers();
    drawOthers();
    drawShared();
    drawPrevious();
    // The map moved by the diver: the position under the crosshair, once it stops.
    m.on('moveend', (e) => {
      oncentre?.(positionOf(m.getCenter()));
      // Only a move the diver made (a drag, the wheel): it carries the pointer's event.
      if (/** @type {any} */ (e).programmatic || !/** @type {any} */ (e).originalEvent) return;
      onmove(positionOf(m.getCenter()));
    });
    oncentre?.(positionOf(m.getCenter()));
    if (placeOnClick) m.on('click', (e) => m.easeTo({ center: e.lngLat, duration: 200 }));
    const resize = new ResizeObserver(() => m.resize());
    resize.observe(container);
    m.once('remove', () => resize.disconnect());
  });

  onDestroy(() => map?.remove());

  $effect(() => {
    position;
    followPosition();
  });
  $effect(() => {
    others;
    if (map) {
      drawOthers();
      frameOthers();
    }
  });
  $effect(() => {
    shared;
    if (map) drawShared();
  });
  $effect(() => {
    previous;
    position;
    drawPrevious();
  });
</script>

<div class="bc-desktop-pos-map" class:bc-desktop-pos-map--with-legend={legend}>
  <div class="bc-desktop-pos-map--canvas" bind:this={container}></div>
  {#if search}<MapPlaceSearch onpick={(place) => onmove(place)} />{/if}
  {#if hint}<p class="bc-desktop-pos-map--hint" class:bc-desktop-pos-map--hint-below={search}>{hint}</p>{/if}
  {#if legend}
    <div class="bc-desktop-pos-map--legend" role="group" aria-label={t('diveSite.legend')}>
      <span><i class="bc-desktop-pos-map--legend-yours" aria-hidden="true"></i>{t('diveSite.legendYours')}</span>
      {#if shared.length}<span><i class="bc-desktop-pos-map--legend-shared" aria-hidden="true"></i>{t('sharedSites.commonMapButton')}<b class="bc-desktop-pos-map--legend-plus">B+</b></span>{/if}
      <span><svg width="14" height="14" viewBox="0 0 28 28" aria-hidden="true"><path d={CROSS} /></svg>{t('sites.newSite')}</span>
    </div>
  {/if}
  {#if position || placeOnClick}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="bc-desktop-pos-map--cross" onpointerdown={dragCross}>
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <path class="bc-desktop-pos-map--halo" d={CROSS} />
        <path class="bc-desktop-pos-map--stroke" d={CROSS} />
      </svg>
    </div>
  {/if}
  <div class="bc-desktop-pos-map--zoom">
    <button type="button" aria-label={t('desktopSites.zoomIn')} onclick={() => map?.zoomIn({ duration: 150 }, { programmatic: true })}><Icon name="plus" size={18} weight={2} /></button>
    <button type="button" aria-label={t('desktopSites.zoomOut')} onclick={() => map?.zoomOut({ duration: 150 }, { programmatic: true })}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
    </button>
  </div>
  <p class="bc-desktop-pos-map--credits">{t('sites.mapCredits')}</p>
</div>

<style>
  @layer bc.components {
    .bc-desktop-pos-map {
      position: relative;
      width: 100%;
      aspect-ratio: 2.1 / 1;
      overflow: hidden;
      border-radius: 16px;
      background: var(--bc-surface-2);
    }
    .bc-desktop-pos-map--canvas {
      position: absolute;
      inset: 0;
    }
    .bc-desktop-pos-map--hint {
      position: absolute;
      z-index: 2;
      top: 10px;
      left: 10px;
      max-width: calc(100% - 20px);
      margin: 0;
      padding: 6px 12px;
      border-radius: 16px;
      background: var(--bc-surface);
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
      pointer-events: none;
    }
    /* The crosshair on the middle of the map: 28 dp, 2.5 dp blue stroke, white halo. */
    .bc-desktop-pos-map--cross {
      position: absolute;
      z-index: 1;
      left: 50%;
      top: 50%;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      margin: -22px 0 0 -22px;
      cursor: grab;
      touch-action: none;
    }
    .bc-desktop-pos-map--halo,
    .bc-desktop-pos-map--stroke {
      fill: none;
      stroke-linecap: round;
    }
    .bc-desktop-pos-map--halo {
      stroke: var(--bc-surface);
      stroke-width: 5.5;
    }
    .bc-desktop-pos-map--stroke {
      stroke: var(--bc-secondary);
      stroke-width: 2.5;
    }
    /* A new site from a dive: the crosshair is red. */
    .bc-desktop-pos-map--with-legend .bc-desktop-pos-map--stroke {
      stroke: var(--bc-alarm);
      stroke-width: 3;
    }
    .bc-desktop-pos-map--hint-below {
      top: 64px;
    }
    .bc-desktop-pos-map--legend {
      position: absolute;
      z-index: 2;
      left: 12px;
      bottom: 26px;
      padding: 8px 12px;
      border-radius: 12px;
      background: color-mix(in srgb, var(--bc-surface) 94%, transparent);
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
      color: var(--bc-text);
      pointer-events: none;
      & span {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      & svg path {
        fill: none;
        stroke: var(--bc-alarm);
        stroke-width: 3;
        stroke-linecap: round;
      }
    }
    .bc-desktop-pos-map--legend-yours,
    .bc-desktop-pos-map--legend-shared {
      width: 12px;
      height: 12px;
      margin: 0 1px;
      border-radius: 6px;
    }
    .bc-desktop-pos-map--legend-yours {
      background: var(--bc-secondary);
    }
    .bc-desktop-pos-map--legend-shared {
      background: var(--bc-shared-site);
    }
    .bc-desktop-pos-map--legend-plus {
      font-family: Georgia, serif;
      font-size: 12px;
      font-weight: 700;
      color: var(--bc-alarm);
    }
    :global(.bc-desktop-pos-map--shared) {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 0;
      border: 0;
      background: none;
      white-space: nowrap;
      cursor: pointer;
    }
    :global(.bc-desktop-pos-map--shared i) {
      width: 14px;
      height: 14px;
      border: 2px solid var(--bc-on-shared-site);
      border-radius: 50%;
      background: var(--bc-shared-site);
      box-sizing: border-box;
    }
    :global(.bc-desktop-pos-map--shared span) {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-shared-site);
      -webkit-text-stroke: 3px var(--bc-surface-2);
      paint-order: stroke fill;
    }
    .bc-desktop-pos-map--with-legend :global(.bc-desktop-pos-map--other i) {
      width: 8px;
      height: 8px;
      background: var(--bc-secondary);
    }
    :global(.bc-desktop-pos-map--previous path) {
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 1.5;
      stroke-dasharray: 3 2.5;
      stroke-linecap: round;
    }
    /* Nearby sites: 6 dp dots with their names. */
    :global(.bc-desktop-pos-map--other) {
      display: flex;
      align-items: center;
      gap: 4px;
      pointer-events: none;
      white-space: nowrap;
    }
    :global(.bc-desktop-pos-map--other i) {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--bc-text-2);
    }
    :global(.bc-desktop-pos-map--other span) {
      font-size: 11px;
      line-height: 14px;
      font-weight: 500;
      color: var(--bc-text);
      -webkit-text-stroke: 3px var(--bc-surface-2);
      paint-order: stroke fill;
    }
    .bc-desktop-pos-map--zoom {
      position: absolute;
      z-index: 2;
      right: 8px;
      bottom: 26px;
      display: flex;
      flex-direction: column;
      border-radius: 8px;
      overflow: hidden;
      background: var(--bc-surface);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
      & button {
        display: grid;
        place-items: center;
        width: 32px;
        height: 32px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--bc-on-table-selected);
        cursor: pointer;

        + button {
          border-top: 1px solid var(--bc-separator);
        }
      }
    }
    .bc-desktop-pos-map--credits {
      position: absolute;
      left: 8px;
      bottom: 4px;
      margin: 0;
      font-size: 10px;
      line-height: 14px;
      color: var(--bc-text-2);
      pointer-events: none;
    }

    /* Mouse: the Material 3 hover layer, 8 % of the content colour over the background. */
    @media (hover: hover) and (pointer: fine) {
      .bc-desktop-pos-map--zoom button {
        transition: box-shadow 120ms linear;

        &:not(:disabled):hover {
          box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
        }
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bc-desktop-pos-map--zoom button {
        transition: none;
      }
    }
  }
</style>
