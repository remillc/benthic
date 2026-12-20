<script>
  // @ts-check
  // DEVELOPMENT ONLY: mounts the « Outils de développement » menu and the long-press (0.6 s) on the route badge that
  // opens it. Loaded through `import()` behind the development switch (App.svelte).
  import { onMount } from 'svelte';
  import { devUi } from '../lib/dev-tools-ui.svelte.js';
  import DevToolsMenu from './DevToolsMenu.svelte';

  onMount(() => {
    /** @type {ReturnType<typeof setTimeout>|undefined} */
    let timer;
    /** Where the press began; null when none is under way. */
    let start = /** @type {{ x: number, y: number }|null} */ (null);
    /** The fingers on the screen: a press with another finger down is a gesture of the app (a pinch), never this one. */
    const fingers = new Set();
    const cancel = () => {
      clearTimeout(timer);
      start = null;
    };
    /** @param {PointerEvent} e */
    const down = (e) => {
      fingers.add(e.pointerId);
      // The badge does not take touches (pointer-events: none): whatever is drawn under it gets them first. Over a
      // dialog, a sheet or the full-screen profile (its zoom handles sit there in landscape), the press is theirs.
      if (fingers.size > 1) return cancel();
      const target = /** @type {Element|null} */ (e.target instanceof Element ? e.target : null);
      if (target?.closest('.bc-profile-fullscreen, .dialog, .sheet-modal, .popup, [role="dialog"], [aria-modal="true"]')) return;
      const badge = document.querySelector('.bc-route-badge');
      if (!badge) return;
      const r = badge.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) return;
      start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => (devUi.open = true), 600);
    };
    /** @param {PointerEvent} e  A finger that moves is a drag, not a long press. */
    const move = (e) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel();
    };
    /** @param {PointerEvent} e */
    const up = (e) => {
      fingers.delete(e.pointerId);
      cancel();
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return () => {
      cancel();
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
    };
  });
</script>

<DevToolsMenu />
