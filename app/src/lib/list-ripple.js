// @ts-check
// The press ripple of the rows of the dive and site lists (task 2026-11-29-436): a circle of the row's state layer
// colour that starts at the point touched and spreads over the row, then fades out in 300 ms (Material 3). The state
// layers themselves (hover, focus, pressed, selected) are CSS: the bc-list-row rules of theme.css. A row is any element
// that carries the class `bc-list-row`; one listener on the document serves them all, mouse, touch and pen. A keyboard
// press (Enter, Space) has no point to start from and shows the pressed layer only.

/**
 * The ripple's circle: it starts at the point touched and must cover the whole row, so its radius is the distance
 * from that point to the farthest corner.
 * @param {{ width: number, height: number }} size the row's size
 * @param {{ x: number, y: number }} point the touch, relative to the row's top left corner
 * @returns {{ left: number, top: number, diameter: number }} the circle's box, relative to the row
 */
export function rippleCircle(size, point) {
  const dx = Math.max(point.x, size.width - point.x);
  const dy = Math.max(point.y, size.height - point.y);
  const radius = Math.ceil(Math.hypot(dx, dy));
  return { left: point.x - radius, top: point.y - radius, diameter: radius * 2 };
}

/** The time the circle takes to fade out once the touch ends, as --bc-list-ripple-time says (300 ms). */
const FADE_MS = 300;

/** @type {boolean} */
let installed = false;

/**
 * Starts the ripple of the `bc-list-row` rows (once per document).
 * @param {Document} [doc]
 */
export function installListRipple(doc = document) {
  if (installed) return;
  installed = true;
  doc.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button > 0 || !(event.target instanceof Element)) return;
      const row = /** @type {HTMLElement|null} */ (event.target.closest('.bc-list-row, .bc-list-trow'));
      if (!row || row.matches('[aria-disabled="true"]')) return;
      const box = row.getBoundingClientRect();
      // A table row cannot hold the circle: a clipping box the size of the row goes in the table's scroll area instead.
      /** @type {HTMLElement|null} */
      let clip = null;
      if (row.matches('.bc-list-trow')) {
        const host = /** @type {HTMLElement|null} */ (row.closest('.bc-list-ripple-host'));
        if (!host) return;
        const hostBox = host.getBoundingClientRect();
        clip = doc.createElement('div');
        clip.className = 'bc-list-ripple-clip';
        clip.setAttribute('aria-hidden', 'true');
        clip.style.left = `${box.left - hostBox.left + host.scrollLeft}px`;
        clip.style.top = `${box.top - hostBox.top + host.scrollTop}px`;
        clip.style.width = `${box.width}px`;
        clip.style.height = `${box.height}px`;
        host.append(clip);
      }
      const circle = rippleCircle(box, { x: event.clientX - box.left, y: event.clientY - box.top });
      const ripple = doc.createElement('span');
      ripple.className = 'bc-list-ripple';
      ripple.setAttribute('aria-hidden', 'true');
      ripple.style.left = `${circle.left}px`;
      ripple.style.top = `${circle.top}px`;
      ripple.style.width = ripple.style.height = `${circle.diameter}px`;
      (clip ?? row).append(ripple);
      // The pressed layer follows the touch itself (a long-press or drag handler can keep the browser from setting :active).
      const pressedClass = row.matches('.bc-list-trow') ? 'bc-list-trow--pressed' : 'bc-list-row--pressed';
      row.classList.add(pressedClass);
      let ended = false;
      const end = () => {
        if (ended) return;
        ended = true;
        row.classList.remove(pressedClass);
        doc.removeEventListener('pointerup', end, true);
        doc.removeEventListener('pointercancel', end, true);
        ripple.classList.add('bc-list-ripple--fade');
        setTimeout(() => (clip ?? ripple).remove(), FADE_MS + 50);
      };
      doc.addEventListener('pointerup', end, true);
      doc.addEventListener('pointercancel', end, true);
      // A scroll takes the touch away without a pointercancel on some WebViews: the press never outlives a few seconds.
      setTimeout(end, 3000);
    },
    { passive: true, capture: true },
  );
}
