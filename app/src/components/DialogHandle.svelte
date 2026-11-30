<script>
  // @ts-check
  // The drag handle of a bottom dialog on a tablet or a desktop (task 2026-11-29-431): a 32 x 4 px bar in a 48 px
  // target. A tap closes the dialog, and so does a drag down. The phone's forms have no handle (it is hidden under
  // 768 px by the dialog's own class).
  import { t } from '../lib/i18n.js';

  /** The ✕ is on the title line (DialogTitle), not here. @type {{ onclose: () => void }} */
  let { onclose } = $props();

  /** @type {number|null} where the pointer went down */
  let startY = null;
  let dragged = false;

  /** @param {PointerEvent} e */
  function down(e) {
    startY = e.clientY;
    dragged = false;
    try {
      /** @type {HTMLElement} */ (e.currentTarget).setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser no longer knows: the drag still works without the capture.
    }
  }

  /** @param {PointerEvent} e */
  function up(e) {
    if (startY == null) return;
    const dy = e.clientY - startY;
    startY = null;
    if (dy > 40) {
      dragged = true;
      onclose();
    }
  }

  function click() {
    if (dragged) {
      dragged = false;
      return;
    }
    onclose();
  }
</script>

<div class="bc-dialog-head">
  <button type="button" class="bc-dialog-handle" aria-label={t('maintenance.note.close')} onpointerdown={down} onpointerup={up} onpointercancel={() => (startY = null)} onclick={click}>
    <span class="bc-dialog-handle--bar"></span>
  </button>
</div>

<style>
  @layer bc.components {
    /* The handle's row. */
    .bc-dialog-head {
      position: relative;
      flex: none;
      width: 100%;
    }

    .bc-dialog-handle {
      flex: none;
      width: 100%;
      height: 48px;
      padding: 0;
      border: none;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      touch-action: none;
      cursor: grab;
    }

    .bc-dialog-handle--bar {
      width: 32px;
      height: 4px;
      border-radius: 2px;
      background: var(--bc-text-2);
      opacity: 0.4;
    }

    @media (max-width: 767px) {
      .bc-dialog-head {
        display: none;
      }
    }
  }
</style>
