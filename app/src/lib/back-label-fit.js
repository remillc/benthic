// @ts-check
// The iPhone back capsule's label gives way to the title (Christian's decision of 3 December 2026, task 479): when the
// bar is too narrow for « ‹ Types de bouteilles » and the whole title, the capsule shows the chevron alone, as iOS does;
// the label comes back once there is room again. The label stays the button's accessible name.

/** Room, in px, kept between the label's return and a title that would just fit. */
const SLACK = 4;

/**
 * Whether the capsule shows the chevron alone.
 * @param {{ compact: boolean, titleCut: boolean, free: number, labelWidth: number }} s
 *   `compact`: the chevron alone now; `titleCut`: the title is cut short (ellipsis); `free`: the bar's width left over by the
 *   capsule, the whole title and the right buttons; `labelWidth`: the width the label takes when shown.
 * @returns {boolean}
 */
export function backLabelCompact({ compact, titleCut, free, labelWidth }) {
  if (!compact) return titleCut;
  return free < labelWidth + SLACK;
}

/**
 * Svelte action on the label's span inside the back link: toggles `bc-back-link--compact` on the link.
 * @param {HTMLElement} label
 */
export function fitBackLabel(label) {
  const link = /** @type {HTMLElement|null} */ (label.closest('a'));
  const inner = /** @type {HTMLElement|null} */ (label.closest('.navbar-inner'));
  if (!link || !inner) return {};
  let compact = false;
  let labelWidth = 0;
  let frame = 0;
  const check = () => {
    frame = 0;
    const title = /** @type {HTMLElement|null} */ (inner.querySelector(':scope > .title'));
    if (!title || !title.textContent?.trim() || !inner.clientWidth) return;
    if (!compact) labelWidth = label.getBoundingClientRect().width;
    const left = /** @type {HTMLElement|null} */ (inner.querySelector(':scope > .left'));
    const right = /** @type {HTMLElement|null} */ (inner.querySelector(':scope > .right'));
    const css = getComputedStyle(inner);
    const titleCss = getComputedStyle(title);
    const box = (e) => (e ? e.getBoundingClientRect().width + parseFloat(getComputedStyle(e).marginLeft) + parseFloat(getComputedStyle(e).marginRight) : 0);
    const free =
      inner.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - box(left) - box(right) - title.scrollWidth - parseFloat(titleCss.marginLeft) - parseFloat(titleCss.marginRight);
    const next = backLabelCompact({ compact, titleCut: title.scrollWidth > title.clientWidth + 0.5, free, labelWidth });
    if (next !== compact) {
      compact = next;
      link.classList.toggle('bc-back-link--compact', compact);
    }
  };
  const later = () => {
    if (!frame) frame = requestAnimationFrame(check);
  };
  const resize = new ResizeObserver(later);
  resize.observe(inner);
  const changes = new MutationObserver(later);
  changes.observe(inner, { subtree: true, childList: true, characterData: true });
  later();
  return {
    destroy() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      changes.disconnect();
    },
  };
}
