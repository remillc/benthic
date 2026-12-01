<script>
  // @ts-check
  // The icons of the main sections in the Android navigation (task 2026-11-14-120, the phone's
  // bottom bar; task 2026-11-14-126, the tablet rail, docs/mockups/nav-barre-android.dc.html):
  // outlined when inactive; when active, filled parts (`fill`) and inner lines (`cut`) drawn in
  // the pill's colour.

  // `thin`: the iPad sidebar's line icons (to-do #282, tablette-carnet.dc.html and the other iPad mock-ups): 22 pt, a 1.8 pt line,
  // never filled; it also draws Réglages and À propos.
  /** @type {{ section: import('../lib/navigation.svelte.js').Section|'settings'|'about', active?: boolean, thin?: boolean }} */
  let { section, active = false, thin = false } = $props();

  /** @type {Record<string, { line: string, fill?: string, cut?: string, dots?: [number, number][] }>} */
  const ICONS = {
    logbook: { line: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z', fill: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z', cut: 'M5 17a3 3 0 0 1 3-3h11' },
    sites: { line: 'M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z', fill: 'M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z', dots: [[12, 11]] },
    profile: { line: 'M4.5 20.5v-1a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v1z M12 3.5a4 4 0 1 0 0 8 4 4 0 1 0 0-8z', fill: 'M4.5 20.5v-1a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v1z M12 3.5a4 4 0 1 0 0 8 4 4 0 1 0 0-8z' },
    statistics: { line: 'M3 20h18 M6 16v-4 M10.5 16V6 M15 16v-6 M19.5 16V9' },
    tools: { line: 'M4 7h10 M18 7h2 M4 17h4 M12 17h8', dots: [[16, 7], [10, 17]] },
    settings: { line: 'M12 3v2.5 M12 18.5V21 M3 12h2.5 M18.5 12H21 M5.6 5.6l1.8 1.8 M16.6 16.6l1.8 1.8 M5.6 18.4l1.8-1.8 M16.6 7.4l1.8-1.8 M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7z' },
    about: { line: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z M12 11v6 M12 7.5v.5' },
  };
  /** The sidebar's Profil: a head and shoulders drawn with lines (the mock-ups' icon). */
  const THIN_PROFILE = 'M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8z M4 21a8 8 0 0 1 16 0';
  const icon = $derived(thin && section === 'profile' ? { line: THIN_PROFILE } : ICONS[section]);
  const on = $derived(active && !thin);
</script>

<svg class="bc-nav-icon" class:bc-nav-icon--thin={thin} width={thin ? 22 : 24} height={thin ? 22 : 24} viewBox="0 0 24 24" aria-hidden="true">
  {#if on && icon.fill}<path d={icon.fill} class="bc-nav-icon--filled" />{/if}
  <path d={icon.line} />
  {#if icon.cut}<path d={icon.cut} class:bc-nav-icon--cut={on} />{/if}
  {#each icon.dots ?? [] as [cx, cy] (`${cx},${cy}`)}
    <circle {cx} {cy} r="2" class:bc-nav-icon--filled={on && section === 'tools'} class:bc-nav-icon--cut-fill={on && section === 'sites'} />
  {/each}
</svg>

<style>
  @layer bc.components {
    .bc-nav-icon {
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;

      &.bc-nav-icon--thin {
        stroke-width: 1.8;
      }

      .bc-nav-icon--filled {
        fill: currentColor;
      }

      .bc-nav-icon--cut {
        stroke: var(--bc-nav-active-container);
      }

      .bc-nav-icon--cut-fill {
        fill: var(--bc-nav-active-container);
        stroke: var(--bc-nav-active-container);
      }
    }
  }
</style>
