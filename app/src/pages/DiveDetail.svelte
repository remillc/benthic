<script>
  // @ts-check
  // Dive detail screen, after the detail3 mock-ups (spec, section 4, "Full dive
  // detail" and "Conditions"): number and date, site, location, trip and
  // rating; key figures; profile; facts in a three-column grid; a collapsed
  // Conditions block; people and tags; "Gas" (drawn cylinders, gas
  // changes, SAC) and "Equipment" (collapsed: suit, total weight, main computer); photos; notes
  // in full. Edit and an overflow menu in the navbar. A row without a value is
  // never shown.
  import { onMount } from 'svelte';
  import Self from './DiveDetail.svelte';
  import { Page, Navbar, Link, List, Button, Popover, f7, theme } from 'framework7-svelte';
  import { dropPreviousPage, heldBack, heldNavigate, lockRouter } from '../lib/router-guard.js';
  import { trace } from '../lib/nav-trace.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import DiveProfile from '../components/DiveProfile.svelte';
  import ProfileFullscreen from '../components/ProfileFullscreen.svelte';
  import { profileView } from '../lib/profile-computers.js';
  import { requestComputersSheet } from '../lib/computers-sheet.svelte.js';
  import { DC_BRANDS } from '../lib/dc-images.js';
  import DiveFigures from '../components/DiveFigures.svelte';
  import Icon from '../components/Icon.svelte';
  import { isRelease } from '../lib/edition.js';
  import { benthicPlusSubscriber } from '../lib/benthic-plus-state.svelte.js';
  import { loadValidations, refreshPending, validations } from '../lib/validation.svelte.js';
  import { loadInventory, gear } from '../lib/inventory.svelte.js';
  import { diveKeyOf } from '../lib/inventory.js';
  import { coreIdOfParam, diveParamOf, diveUrl } from '../lib/dive-id.js';
  import { isShortId } from '../lib/short-id.js';
  import { reducedMotion } from '../lib/reduced-motion.js';
  import MenuItem from '../components/MenuItem.svelte';
  import DesktopContextMenu from '../components/DesktopContextMenu.svelte';
  import RenumberDiveDialog from '../components/RenumberDiveDialog.svelte';
  import RenumberFromDialog from '../components/RenumberFromDialog.svelte';
  import ShareSheet from '../components/ShareSheet.svelte';
  import QrShare from '../components/QrShare.svelte';
  import { qrSummary } from '../lib/qr-send.js';
  import SiteHeaderImage from '../components/SiteHeaderImage.svelte';
  import { shareDiveFile, sharePdf, shareSummary, shareTitle } from '../lib/share.js';
  import { filter } from '../lib/filter.svelte.js';
  import { horizontalSwipe, swipeGoesThrough, settle } from '../lib/swipe.js';
  import Stars from '../components/Stars.svelte';
  import { logbook, deleteDive, deleteDives } from '../lib/logbook.svelte.js';
  import { openDiveVersions } from '../lib/backup-nav.js';
  import { layout, desktopMac, androidPanes, ipad } from '../lib/layout.svelte.js';
  import { shownTrip } from '../lib/trip-shown.js';
  import { settings } from '../lib/settings.svelte.js';
  import DiveMediaSection from '../components/DiveMediaSection.svelte';
  import DiveSpeciesSection from '../components/DiveSpeciesSection.svelte';
  import FabMenu from '../components/FabMenu.svelte';
  import { logbookAdd } from '../lib/logbook-add.svelte.js';
  import { speciesPlus } from '../lib/species.svelte.js';
  import { diveMediaEnabled } from '../lib/dive-media.svelte.js';
  import { offerUndo } from '../lib/undo.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { readySiteMap } from '../lib/site-image.js';
  import { currentDiveId, onDiveIdsRenumbered } from '../lib/dive-ids.js';
  import { afterStart, forgetDive, keepDive, loadDive as readDive, preloadDives, readyDive } from '../lib/dive-preload.js';
  import {
    formatDepth,
    formatDate,
    formatDiveDay,
    formatNumber,
    formatSac,
    formatTemperature,
  } from '../lib/format.js';
  import DesktopDiveFields from '../components/DesktopDiveFields.svelte';
  import { diveComputerDeco } from '../lib/dc-data.js';
  import ValidationDialog from '../components/ValidationDialog.svelte';
  import DiveDetailSkeleton from '../components/DiveDetailSkeleton.svelte';
  import { deviceStore } from '../lib/device-store.js';
  import { stepTab, DETAIL_TABS } from '../lib/detail-tab.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { startup } from '../lib/startup.svelte.js';
  import { t, tIfExists } from '../lib/i18n.js';

  /**
   * `slide`: the dive was reached by a swipe from the next or previous one. `preview`: the detail kept at the last start
   * (lib/detail-snapshot.js), drawn in the pane while the core reads the logbook: nothing here reads or acts on data then.
   * @type {{ f7route: { params: { id: string, trip?: string }, url: string }, f7router: any, slide?: 'next'|'previous', preview?: import('benthic-core').DiveDetail }}
   */
  let { f7route, f7router, slide = undefined, preview = undefined } = $props();

  // --- Swipe left or right: the next (older) or previous (more recent) dive,
  // in the order of the logbook list, its filter applied. Not from the
  // profile, which reads time and depth under the finger.

  /** The dive ids of the list, from the most recent to the oldest. */
  function listOrder() {
    return [...logbook.dives]
      .filter((d) => !filter.ids || filter.ids.has(d.id))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((d) => d.id);
  }

  /** @param {1|-1} step 1: the next (older) dive; -1: the previous one */
  function goTo(step) {
    const ids = listOrder();
    const at = ids.indexOf(Number(diveId));
    const id = at < 0 ? undefined : ids[at + step];
    if (id === undefined) return;
    // The same kind of route as this one: /dives/<id> (beside the list in the
    // Logbook) or /trips/<trip>/dives/<id>; only the dive changes.
    const base = f7route.url.replace(/[^/?]+(\?.*)?$/, '');
    f7router.navigate(`${base}${diveParamOf(id)}`, { reloadCurrent: true, props: { slide: step > 0 ? 'next' : 'previous' } });
  }

  /** The neighbour dive's id on the side of a swipe of `dx`, or undefined. @param {number} dx */
  function neighbourId(dx) {
    const ids = listOrder();
    const at = ids.indexOf(Number(diveId));
    return at < 0 ? undefined : ids[at + (dx < 0 ? 1 : -1)];
  }

  /**
   * The list under the dive pages is left « stacked » by Framework7 (`display: none` on a phone) while a second page
   * sits over the first dive. When the swipe leaves one dive page over the list, the list is unstacked, as Framework7
   * does when it goes back itself: a Back to a list that stays hidden never ends its transition (the view stayed in
   * « router-transition-backward » with the dive page on screen).
   * @param {HTMLElement} view
   */
  function unstackMaster(view) {
    if (f7router.history.length > 2) return;
    for (const el of view.querySelectorAll(':scope > .page-master-stacked')) {
      el.classList.remove('page-master-stacked');
      f7.$(el).trigger('page:masterunstack');
    }
  }

  /**
   * Phone (Christian's request of 14 November 2026): the two dives side by side. As soon as the
   * finger moves, the neighbour dive's page opens without animation beside this one (its detail is
   * preloaded), and both follow the finger (the --bc-push-dx of theme.css, as Réglages → À propos).
   * Through: this page leaves the history, so that back still goes to the list. Not through: back
   * to this one, without animation. The router is held from the first move to the end (lib/router-guard.js); when the
   * system takes the touch (its own Back gesture from the edge), everything is put back at once (`cancel`), so that
   * the Back that follows finds the view at rest.
   * @param {HTMLElement} pageEl
   */
  function sideBySide(pageEl) {
    /** @type {null|{ view: HTMLElement, dir: -1|1, width: number }} */
    let push = null;
    let busy = false;
    /** Releases the router hold taken when the swipe started. */
    let unlock = () => {};
    const clamp = (/** @type {number} */ dx) => (push ? (push.dir < 0 ? Math.min(dx, 0) : Math.max(dx, 0)) : dx);
    return {
      /** @param {number} dx */
      move(dx) {
        if (busy) return;
        if (!push) {
          const id = neighbourId(dx);
          const view = /** @type {HTMLElement|null} */ (pageEl.parentElement);
          if (id === undefined || !view) return false;
          push = { view, dir: dx < 0 ? -1 : 1, width: view.clientWidth };
          // Until this swipe has settled, a Back or a link waits (or is ignored): the history is rewritten at the end.
          unlock = lockRouter(f7router, 'dive-swipe');
          trace('swipe', 'dive');
          pageEl.classList.add('bc-push-from');
          view.style.setProperty('--bc-push-dx', '0px');
          view.classList.add('bc-pushing');
          if (push.dir > 0) view.classList.add('bc-pushing-back');
          const base = f7route.url.replace(/[^/?]+(\?.*)?$/, '');
          heldNavigate(f7router, `${base}${id}`, { animate: false });
        }
        push.view.style.setProperty('--bc-push-dx', `${clamp(dx)}px`);
        return true;
      },
      /** The system took the touch: back to this dive at once, no animation. */
      cancel() {
        if (!push || busy) return false;
        settled(push.view, false);
        return true;
      },
      /** @param {number} dx @param {number} velocity */
      end(dx, velocity) {
        if (!push) return false;
        const { view, dir, width } = push;
        const x = clamp(dx);
        const through = x !== 0 && swipeGoesThrough(x, velocity, width);
        const target = through ? dir * width : 0;
        const { easing, ms } = settle(x, target, x !== 0 ? velocity : 0);
        busy = true;
        view.style.setProperty('--bc-push-ease', easing);
        view.style.setProperty('--bc-push-ms', `${ms}ms`);
        view.classList.add('bc-push-settle');
        view.style.setProperty('--bc-push-dx', `${target}px`);
        setTimeout(() => settled(view, through), ms);
        return true;
      },
    };

    /**
     * The end of the swipe: the history takes its final shape and the view is given back to the router.
     * @param {HTMLElement} view
     * @param {boolean} through the neighbour dive stays
     */
    function settled(view, through) {
      try {
        // The history is rewritten only when it still is what the swipe made: the neighbour on top, this dive's page
        // just under it, and this page still in the document.
        const intact = pageEl.isConnected && f7router.history.length >= 2;
        // Through: this dive's page leaves the history, the new one takes its place. Else back to this dive.
        if (through && intact) dropPreviousPage(f7router, pageEl);
        else if (!through && intact) heldBack(f7router, { animate: false });
      } finally {
        unstackMaster(view);
        view.classList.remove('bc-pushing', 'bc-pushing-back', 'bc-push-settle');
        for (const p of ['--bc-push-dx', '--bc-push-ease', '--bc-push-ms']) view.style.removeProperty(p);
        pageEl.classList.remove('bc-push-from');
        unlock();
        trace('swipe-end', through ? 'dive through' : 'dive reset');
      }
      push = null;
      busy = false;
    }
  }

  /**
   * Beside the list (tablet, 27 November 2026): the two neighbour dives are drawn ahead, as previews just outside the pane
   * (`ghosts`), once this dive is shown and the device is quiet. A swipe then moves this page and the neighbour's preview,
   * already laid out, with the finger: nothing is built while it moves (building the neighbour's page took about 200 ms on
   * a Galaxy Tab S6 Lite, the delay Christian felt before the page moved). Through, the real page replaces the preview,
   * which already sits where it will be.
   * @type {{ next: import('benthic-core').DiveDetail|null, previous: import('benthic-core').DiveDetail|null }}
   */
  let ghosts = $state({ next: null, previous: null });
  const GHOST_SIDES = /** @type {('next'|'previous')[]} */ (['next', 'previous']);
  /** The neighbour ids the previews are for (`next` is the older dive, reached by a swipe to the left). */
  let ghostIds = { next: /** @type {number|undefined} */ (undefined), previous: /** @type {number|undefined} */ (undefined) };
  let ghostTimer = /** @type {any} */ (0);
  function prepareGhosts() {
    clearTimeout(ghostTimer);
    if (preview || !layout.split || layout.desktop) return;
    ghostTimer = setTimeout(async () => {
      await afterStart();
      const ids = listOrder();
      const at = ids.indexOf(Number(diveId));
      if (at < 0) return;
      ghostIds = { next: ids[at + 1], previous: ids[at - 1] };
      for (const side of /** @type {const} */ (['next', 'previous'])) {
        const id = ghostIds[side];
        if (id === undefined) {
          ghosts[side] = null;
          continue;
        }
        try {
          ghosts[side] = readyDive(id) ?? (await readDive(id));
        } catch {
          ghosts[side] = null;
        }
      }
    }, 350);
  }
  /** The url of a neighbour's page, the same kind of route as this one. @param {number} id */
  const neighbourUrl = (id) => `${f7route.url.replace(/[^/?]+(\?.*)?$/, '')}${diveParamOf(id)}`;

  /**
   * A preview moves into the view beside this page: the page's place and size, shown one width to the side while swiped.
   * @param {HTMLElement} node @param {'next'|'previous'} side
   */
  function ghostPlace(node, side) {
    const pageEl = /** @type {HTMLElement|null} */ (node.closest('.page'));
    const view = pageEl?.parentElement;
    if (!pageEl || !view) return;
    const fit = () => {
      node.style.left = `${pageEl.offsetLeft}px`;
      node.style.top = `${pageEl.offsetTop}px`;
      node.style.width = `${pageEl.offsetWidth}px`;
      node.style.height = `${pageEl.offsetHeight}px`;
    };
    fit();
    node.dataset.side = side;
    view.appendChild(node);
    /** @type {any} */ (node).bcFit = fit;
    return { destroy: () => node.remove() };
  }

  /**
   * Beside the list: this page and the neighbour's preview follow the finger (`ghosts`). Without a preview on that side
   * (the first or last dive, or not drawn yet), false: the page only gives a little.
   * @param {HTMLElement} pageEl
   */
  function ghostSwipe(pageEl) {
    /** @type {null|{ ghost: HTMLElement, dir: -1|1, width: number, id: number }} */
    let push = null;
    let busy = false;
    let unlock = () => {};
    const place = (/** @type {number} */ x) => {
      if (!push) return;
      pageEl.style.transform = `translate3d(${x}px, 0, 0)`;
      push.ghost.style.transform = `translate3d(${-push.dir * push.width + x}px, 0, 0)`;
    };
    const clear = () => {
      for (const el of [pageEl, push?.ghost]) {
        if (!el) continue;
        el.style.transition = '';
        el.style.transform = '';
        el.style.willChange = '';
      }
    };
    return {
      /** @param {number} dx */
      move(dx) {
        if (busy) return true;
        if (!push) {
          const side = dx < 0 ? 'next' : 'previous';
          const id = ghostIds[side];
          const view = pageEl.parentElement;
          const ghost = /** @type {HTMLElement|null} */ (view?.querySelector(`:scope > .bc-dive-ghost[data-side="${side}"]`) ?? null);
          if (id === undefined || !ghost || !ghosts[side]) return false;
          /** @type {any} */ (ghost).bcFit?.();
          push = { ghost, dir: dx < 0 ? -1 : 1, width: pageEl.offsetWidth, id };
          unlock = lockRouter(f7router, 'dive-swipe');
          trace('swipe', 'dive preview');
          pageEl.style.willChange = 'transform';
          ghost.style.willChange = 'transform';
          ghost.classList.add('bc-dive-ghost--shown');
        }
        place(push.dir < 0 ? Math.min(dx, 0) : Math.max(dx, 0));
        return true;
      },
      cancel() {
        if (!push || busy) return false;
        push.ghost.classList.remove('bc-dive-ghost--shown');
        clear();
        push = null;
        unlock();
        return true;
      },
      /** @param {number} dx @param {number} velocity */
      end(dx, velocity) {
        if (!push) return false;
        const p = push;
        const x = p.dir < 0 ? Math.min(dx, 0) : Math.max(dx, 0);
        const through = x !== 0 && swipeGoesThrough(x, velocity, p.width);
        const target = through ? p.dir * p.width : 0;
        const { easing, ms } = settle(x, target, x !== 0 ? velocity : 0);
        busy = true;
        for (const el of [pageEl, p.ghost]) el.style.transition = `transform ${ms}ms ${easing}`;
        place(target);
        setTimeout(() => {
          trace('swipe-end', through ? 'dive preview through' : 'dive preview reset');
          unlock();
          if (through) {
            // The real page takes the preview's place, without animation: the preview stays on screen until it is there.
            f7router.navigate(neighbourUrl(p.id), { reloadCurrent: true, animate: false });
          } else {
            p.ghost.classList.remove('bc-dive-ghost--shown');
            clear();
          }
          push = null;
          busy = false;
        }, ms);
        return true;
      },
    };
  }

  /**
   * The page follows the finger; lifted past a quarter of the width (or
   * flicked), it goes out on that side and the next dive comes in from the
   * other; otherwise it comes back. At the first or last dive it only gives
   * a little. On a phone the next dive is beside it all the way (sideBySide).
   * @param {any} page Framework7's page
   */
  function watchSwipes(page) {
    const content = /** @type {HTMLElement|null} */ (page.el.querySelector('.page-content'));
    if (!content) return;
    const pair = sideBySide(page.el);
    const beside = ghostSwipe(page.el);
    /** @param {number} dx */
    const hasNeighbour = (dx) => {
      const ids = listOrder();
      const at = ids.indexOf(Number(diveId));
      return at >= 0 && ids[at + (dx < 0 ? 1 : -1)] !== undefined;
    };
    horizontalSwipe(content, {
      accept: (e) => !(/** @type {HTMLElement} */ (e.target).closest('.bc-dive-profile--profile')) && !document.querySelector('.modal-in:not(.toast)'),
      move(dx) {
        if (layout.split ? beside.move(dx) : pair.move(dx)) return;
        const shown = hasNeighbour(dx) ? dx : dx / 3;
        content.style.transition = '';
        content.style.transform = `translateX(${shown}px)`;
        content.style.opacity = String(1 - Math.min(Math.abs(shown) / content.clientWidth, 1) / 2);
      },
      cancel() {
        if (layout.split ? beside.cancel() : pair.cancel()) return;
        content.style.transition = '';
        content.style.transform = '';
        content.style.opacity = '';
      },
      end(dx, velocity) {
        if (layout.split ? beside.end(dx, velocity) : pair.end(dx, velocity)) return;
        const width = content.clientWidth;
        const neighbour = hasNeighbour(dx);
        const through = neighbour && swipeGoesThrough(dx, velocity, width);
        // On from where the finger left it, at its speed (a third of both without a neighbour).
        const shown = neighbour ? dx : dx / 3;
        const { easing, ms } = settle(shown, through ? (dx < 0 ? -width : width) : 0, neighbour ? velocity : velocity / 3);
        content.style.transition = `transform ${ms}ms ${easing}, opacity ${ms}ms ease-out`;
        if (through) {
          content.style.transform = `translateX(${dx < 0 ? -width : width}px)`;
          content.style.opacity = '0';
          setTimeout(() => goTo(dx < 0 ? 1 : -1), ms);
        } else {
          content.style.transform = '';
          content.style.opacity = '';
        }
      },
    });
  }


  const uid = $props.id();
  const menuId = `dive-menu-${uid}`;
  // The address holds the dive's Benthic id (lib/dive-id.js); `diveId` is the core's id of the dive in this session, for the
  // core's calls. Every address built here uses `diveParam`. The core numbers its dives again whenever it reads the log again
  // (a change from another device arrives): a Benthic id in the address still names the dive, so the page only reads it again;
  // an old numeric address (a dive with no id yet, a link in flight) follows the renumbering: `renumbered` holds the new
  // address from that moment, until the route says the same.
  let renumbered = $state(/** @type {string|null} */ (null));
  const diveParam = $derived(renumbered ?? f7route.params.id);
  const diveId = $derived(String(coreIdOfParam(diveParam)));

  /** The dive shown has a new id (the log was read again), or is gone: the route follows in place, with no page change. */
  function followRenumbering() {
    if (preview) return;
    // This page is the one the router shows (another page may lie over it).
    const shown = f7router.currentRoute?.url === f7route.url;
    const base = f7route.url.replace(/[^/?]+(\?.*)?$/, '');
    const gone = () => {
      showSnackbar(t('detail.deletedElsewhere'));
      if (!shown) return;
      if (layout.split) f7router.navigate('/pane/empty', { reloadDetail: true, animate: false });
      else f7router.back();
    };
    if (isShortId(diveParam)) {
      if (!coreIdOfParam(diveParam)) return gone();
      forgetDive(Number(diveId));
      loadDive();
      return;
    }
    const was = Number(diveParam);
    const now = currentDiveId(was);
    if (now === was) return;
    forgetDive(was);
    if (now === null) return gone();
    renumbered = diveParamOf(now);
    if (!shown) {
      loadDive();
      return;
    }
    f7router.navigate(`${base}${renumbered}`, layout.split ? { reloadDetail: true, animate: false } : { reloadCurrent: true, animate: false });
  }

  // "Delete the dive" (⋮ menu, task 2026-11-07-28, to-do #15): the same
  // confirmation as a Logbook selection of one dive, then the core's undoable
  // delete as in Subsurface and back to the logbook with "Annuler" for 10
  // seconds; undone, the dive is back at its place. Beside the list (tablet),
  // the next dive of the list takes its place, or the empty pane when none is
  // left.
  function confirmDelete() {
    confirmAction({
      title: t('logbook.deleteTitle', { n: 1 }),
      text: t(logbook.mode === 'git' ? 'logbook.deleteTextGit' : 'logbook.deleteText', { n: 1 }),
      action: t('logbook.deleteAction'),
      onConfirm: deleteNow,
    });
  }

  async function deleteNow() {
    const id = Number(diveId);
    const order = [...logbook.dives].sort((a, b) => b.date.localeCompare(a.date));
    const at = order.findIndex((d) => d.id === id);
    const next = order[at + 1] ?? order[at - 1];
    try {
      await deleteDive(id);
      forgetDive(id);
      if (layout.split && next) f7router.navigate(diveUrl(next), { reloadDetail: true });
      else f7router.back();
      offerUndo(t('detail.deleted'), undefined, 10000);
    } catch (e) {
      const code = String(/** @type {any} */ (e)?.message ?? '');
      console.error('Delete a dive', code);
      f7.dialog
        .create({
          title: t('detail.deleteTitle'),
          text: code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('detail.deleteFailed'),
          buttons: [{ text: t('dialog.ok') }],
        })
        .open();
    }
  }

  function confirmDeleteSelected() {
    f7.popover.close(`#${menuId}`);
    const ids = logbook.checkedDiveIds.filter((id) => logbook.dives.some((d) => d.id === id));
    if (!ids.length) return;

    const selected = new Set(ids);
    const currentId = Number(diveId);
    const order = listOrder();
    const at = order.indexOf(currentId);
    const nextId = selected.has(currentId) && at >= 0
      ? order.slice(at + 1).find((id) => !selected.has(id)) ?? order.slice(0, at).reverse().find((id) => !selected.has(id))
      : undefined;

    confirmAction({
      title: t('logbook.deleteTitle', { n: ids.length }),
      text: t(logbook.mode === 'git' ? 'logbook.deleteTextGit' : 'logbook.deleteText', { n: ids.length }),
      action: t('logbook.deleteAction'),
      onConfirm: async () => {
        try {
          await deleteDives(ids);
          for (const id of ids) forgetDive(id);
          logbook.checkedDiveIds = [];
          if (selected.has(currentId)) {
            if (layout.split && nextId !== undefined) {
              const base = f7route.url.replace(/[^/?]+(\?.*)?$/, '');
              f7router.navigate(`${base}${nextId}`, { reloadDetail: true });
            } else {
              f7router.back();
            }
          }
          offerUndo(t('logbook.deleted', { n: ids.length }), undefined, 10000);
        } catch (e) {
          const code = String(/** @type {any} */ (e)?.message ?? '');
          console.error('Delete selected dives', code);
          f7.dialog
            .create({
              title: t('logbook.deleteTitle', { n: ids.length }),
              text: code.startsWith('WRITE_LOCKED') ? t('edit.writeLocked') : t('logbook.selectionFailed'),
              buttons: [{ text: t('dialog.ok') }],
            })
            .open();
        }
      },
    });
  }

  // The list beside it highlights the dive shown, unless it was opened from inside the
  // detail pane (from a trip): the list and its selected row do not change then.
  $effect(() => {
    const id = diveId;
    if (preview || f7route.params.trip) return;
    navigation.dive = id;
    return () => {
      if (navigation.dive === id) navigation.dive = null;
    };
  });

  // Prepared before the swipe that led here (dive-preload.js): shown from the
  // first frame, then read again from the core in case it changed.
  // svelte-ignore state_referenced_locally
  let dive = $state(/** @type {import('benthic-core').DiveDetail|null} */ (preview ?? readyDive(coreIdOfParam(f7route.params.id))));
  let failed = $state(false);
  const prefs = $derived(logbook.prefs);
  const diveNumber = $derived(logbook.dives.find((d) => d.id === dive?.id)?.number ?? dive?.number ?? 0);

  // After an edit or an undo of this dive, show the result at once.
  $effect(() => {
    const edited = logbook.edited;
    if (!preview && edited && dive && edited.id === dive.id) {
      dive = edited.dive;
      keepDive(edited.id, edited.dive);
    }
  });

  async function loadDive() {
    const id = Number(diveId);
    try {
      dive = await readDive(id);
      // The first screen is up: what waited for it starts (lib/startup.svelte.js).
      if (!preview && !f7route.params.trip) startup.detail = true;
    } catch (e) {
      // A dive that is gone (deleted on another device) is handled by `followRenumbering`, not reported.
      if (!/dive not found/i.test(String(/** @type {any} */ (e)?.message ?? e))) console.error('Dive detail', e);
      failed = true;
      return;
    }
    // The dives a swipe can lead to, the next (older) one first. Beside the list (desktop) there is no swipe.
    if (layout.desktop) return;
    const ids = listOrder();
    const at = ids.indexOf(id);
    if (at >= 0) preloadDives([ids[at + 1], ids[at - 1]].filter((n) => n !== undefined));
    prepareGhosts();
  }

  /** « Réessayer » on the error state: reads the dive again. */
  function retry() {
    failed = false;
    loadDive();
  }
  // Validations (task 2026-11-19-309, point 2): Benthic+ only. The pending ones are asked about when the page opens.
  onMount(() => {
    if (preview) return;
    const stopFollowing = onDiveIdsRenumbered(followRenumbering);
    if (benthicPlusSubscriber()) (validations.ready ? Promise.resolve() : loadValidations()).then(refreshPending).catch((e) => console.error('Validations', e));
    if (isRelease) loadInventory();
    loadDive();
    return stopFollowing;
  });

  /**
   * « Faire signer la plongée » (task 2026-11-22-330): a dialog on a tablet and on the desktop, the full screen of the
   * phone elsewhere. The steps are the same (components/ValidationSteps.svelte).
   */
  let validating = $state(false);
  function startValidation() {
    if (layout.split || layout.desktop) validating = true;
    else f7router.navigate(`/validate?ids=${diveId}`);
  }

  /** "Renuméroter la plongée" open. */
  let renumbering = $state(false);
  let renumberingFrom = $state(false);

  /** "Partager" open: the sheet, then the system's share sheet. */
  // The map behind the header: the top bar is see-through over it,
  // and gets its colour back as soon as the text scrolls under it.
  // True from the first frame when the picture was prepared ahead (no flash of the plain header).
  let imageShown = $state(
    (() => {
      const c = dive?.siteCoordinates;
      return !!c && readySiteMap(c.latUdeg, c.lonUdeg) !== null;
    })(),
  );
  let scrolled = $state(false);
  // The site's name moves into the top bar once the page's title has gone under it.
  let titleInBar = $state(false);
  /** @param {HTMLElement} node */
  function watchScroll(node) {
    const scroller = node.closest('.page-content');
    if (!scroller) return;
    const update = () => {
      scrolled = scroller.scrollTop > 12;
      const title = node.querySelector('.bc-dive-detail--site');
      const bar = scroller.closest('.page')?.querySelector('.navbar');
      titleInBar = !!title && !!bar && title.getBoundingClientRect().bottom <= bar.getBoundingClientRect().bottom;
    };
    scroller.addEventListener('scroll', update, { passive: true });
    return { destroy: () => scroller.removeEventListener('scroll', update) };
  }

  let sharing = $state(false);
  let qrSharing = $state(false);
  /** @param {'pdf'|'summary'|`file:${import('../lib/dive-file.js').DiveFileFormat}`} kind */
  async function share(kind) {
    sharing = false;
    if (!dive) return;
    // The profile chart of this page (the current one in its view).
    // The desktop's detail pane may not be the view's current page: then the one profile on screen.
    const frame = '.bc-dive-profile--profile .bc-dive-profile--frame svg';
    const svg = /** @type {SVGSVGElement|null} */ (document.querySelector(`.page-current ${frame}`) ?? (desk ? document.querySelector(frame) : null));
    try {
      if (kind === 'pdf') await sharePdf(dive, prefs, svg);
      else if (kind === 'summary') {
        // The desktop copies the summary and the image to the clipboard (bureau-partage.dc.html).
        if (await shareSummary(dive, prefs, svg)) showSnackbar(t('share.summaryCopied'));
      }
      else await shareDiveFile(dive, /** @type {import('../lib/dive-file.js').DiveFileFormat} */ (kind.slice(5)), prefs);
    } catch (e) {
      // Closing the system's share sheet without choosing is not an error.
      const message = String(/** @type {any} */ (e)?.message ?? '');
      if (/cancel/i.test(message)) return;
      console.error('Share a dive', e);
      showSnackbar(t('share.failed'));
    }
  }

  /** Secondary facts in a three-column grid (detail3 mock-ups); a fact without a value is hidden. */
  const facts = $derived.by(() => {
    if (!dive) return [];
    /** @type {[string, string|null|undefined|false][]} */
    const list = [
      [t('detail.airTemperature'), formatTemperature(dive.airTempMk, prefs)],
      [t('detail.water'), dive.waterType && tIfExists(`detail.waterTypes.${dive.waterType}`)],
      // Always in mbar, as Subsurface shows it.
      [t('detail.surfacePressure'), dive.surfacePressureMbar > 0 && `${formatNumber(dive.surfacePressureMbar, 0)} mbar`],
      [t('detail.mode'), tIfExists(`detail.modes.${dive.divemode}`) ?? dive.divemode],
      [t('detail.cns'), dive.cns > 0 && `${formatNumber(dive.cns, 0)}\u00A0%`],
      [t('detail.otu'), dive.otu > 0 && formatNumber(dive.otu, 0)],
      // The whole dive's mean depth, the core's (task 2026-12-21-640). Not for a dive logged by hand: the core works one out
      // from the profile it draws for it, and Benthic has no field to enter one.
      [t('detail.meanDepthFact'), !dive.manual && dive.meanDepthMm > 0 && formatDepth(dive.meanDepthMm, prefs)],
    ];
    const shown = list.filter(([, value]) => value).map(([label, value]) => ({ label, value: String(value), wide: false }));
    // The computer's own deco model and GF, as it wrote them, across the whole width (task 2026-12-20-634, detail3-android):
    // not Benthic's GF of Réglages. No row when no computer of the dive recorded one.
    const deco = diveComputerDeco(dive);
    if (deco) shown.push({ label: t('detail.computerDeco'), value: deco, wide: true });
    return shown;
  });

  const rebreather = $derived(dive ? dive.divemode === 'CCR' || dive.divemode === 'PSCR' : false);

  /**
   * The ⋮ button's accessible name (task 2026-12-18-622): « Plus d’options » and what the menu holds, in its order. « Versions »
   * only with Benthic+, like the item. « Faire signer » and « Retirer du voyage » are in Informations.
   */
  /** The ⋮ menu is open: the button shows its pressed state (validation-menu-android). */
  let moreOpen = $state(false);
  const moreLabel = $derived(
    t('detail.moreOptionsList', {
      items: [
        t('detail.moreItemPlan'),
        t('detail.moreItemShare'),
        t('detail.moreItemRenumber'),
        t('detail.moreItemRenumberFrom'),
        ...(logbook.benthicPlus ? [t('detail.moreItemVersions')] : []),
        t('detail.moreItemDelete'),
      ].join(', '),
    }),
  );

  /** The dive's trip as the logbook shows it (lib/trip-shown.js): a trip of one dive is no trip. */
  const trip = $derived(shownTrip(dive, logbook.dives));

  /** Location line under the title, from the site's taxonomy; empty when unknown. */
  const location = $derived(
    dive?.siteLocation
      ? [dive.siteLocation.city, dive.siteLocation.region, dive.siteLocation.country].filter(Boolean).join(', ')
      : '',
  );

  /** SAC: only when the core computes one, never on a rebreather dive. */
  const sac = $derived(dive && !rebreather && dive.sacMlMin > 0 ? formatSac(dive.sacMlMin, prefs) : '');

  // --- Desktop (tasks 2026-11-15-169 and 2026-12-10-571, mock-up bureau-carnet-profil-droite): the Android tablet's header,
  // figures, profile card (read by hovering) and conditions grid, the actions as round buttons over the map, then tabs.
  const desk = $derived(layout.desktop);
  /**
   * Android tablets (task 2026-12-01-472): one column in the phone's order, as wide as the pane, in one pane or
   * beside the list; the header's map still fills the pane. iPad and the desktop app keep their layout.
   */
  const oneColumn = $derived(androidPanes && !layout.phone && !desk);
  /**
   * iPad (task 2026-12-01-470): the reading style. The header keeps the pane's width; the tabs and the sections under them are
   * one centred column of 640 pt at most, iOS grouped rows (components/dive-reading.css).
   */
  const reading = $derived(ipad() && !desk);
  const selectionMenuActive = $derived(layout.split && !desk && !f7route.params.trip && logbook.checkedDiveIds.length > 0);
  /** Every dive opens on Informations, on the desktop and the tablets (Christian, 9 December 2026). */
  let tab = $state(/** @type {import('../lib/detail-tab.js').DetailTab} */ ('info'));
  const deskTabs = DETAIL_TABS;
  /** iPhone (task 2026-11-24-387): a segmented control « Infos, Équipement, Gaz, Notes, Carte » instead of the Material tabs. */
  const iosPhone = $derived(theme.ios && layout.phone);
  /* Android tablet, the dive as a full page over the logbook (portrait; mock-ups android-tablette-detail-onglets-portrait,
     android-petite-tablette-plongee-portrait): the logbook's « + » stays at its place, its choices lead to the logbook
     (lib/logbook-add.svelte.js). Phones and the iPad have none here. */
  const ownFab = $derived(!preview && !theme.ios && !layout.phone && !layout.split && !layout.desktop && logbookAdd.shown && f7router?.view?.el?.id === 'view-logbook');
  /** iPad: the Équipement tab is in two columns, the tab row widens with it (task 2026-12-02-478). */
  let tabsWide = $state(false);
  /** @param {import('../lib/detail-tab.js').DetailTab} key */
  function chooseTab(key) {
    tab = key;
  }
  /**
   * The profile in full screen, with zoom (task 2026-12-18-626): its ⤢ button, a phone turned to landscape, and on the desktop
   * a double click on the profile or Ctrl+P (« Agrandir le profil » until then). It closes itself (✕, Back, Échap, portrait).
   */
  let profileFull = $state(false);
  /** The computer whose profile is drawn (task 2026-12-21-641): not kept, the main one when the dive opens. */
  let profileComputer = $state({ diveId: 0, index: 0 });
  const profile = $derived(dive ? profileView(dive, profileComputer.diveId === dive.id ? profileComputer.index : 0, DC_BRANDS.vendors) : null);
  /** @param {number} index */
  const pickComputer = (index) => dive && (profileComputer = { diveId: dive.id, index });
  /** « Ordinateurs de cette plongée… »: the dive's computers sheet, over the detail (the full screen closes first). */
  const openComputers = () => {
    profileFull = false;
    if (dive) requestComputersSheet(dive.id);
  };
  /**
   * The icons right of the title (task 2026-11-15-194). Export, share and delete act through the
   * Carnet's selection, which is this dive: the table handles them (DesktopLogbook.svelte).
   * @param {'export'|'share'|'delete'} command
   */
  function deskCommand(command) {
    window.dispatchEvent(new CustomEvent('bc-desktop-command', { detail: command }));
  }
  // « Partager » of the Carnet (its menu, the list's context menu, the Mac's menu bar) opens this pane's share sheet when
  // it shows the one selected dive (bureau-partage.dc.html); the Carnet falls back to the export dialog otherwise.
  $effect(() => {
    if (!desk || preview) return;
    /** @param {Event} e */
    const open = (e) => {
      if (!dive || /** @type {CustomEvent<number>} */ (e).detail !== dive.id) return;
      e.preventDefault();
      sharing = true;
    };
    window.addEventListener('bc-desktop-share', open);
    return () => window.removeEventListener('bc-desktop-share', open);
  });
  $effect(() => {
    if (!desk || preview) return;
    /** @param {KeyboardEvent} e */
    const key = (e) => {
      if ((desktopMac ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === 'p' && navigation.section === 'logbook') {
        e.preventDefault();
        profileFull = !profileFull;
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  /** ← → between the tabs (WAI-ARIA tabs). @param {KeyboardEvent} e */
  function tabKey(e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = stepTab(layout.phone ? phoneTab : tab, e.key);
    if (layout.phone) scrollToGroup(next);
    else chooseTab(next);
    /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.currentTarget).querySelector(`[data-tab="${next}"]`))?.focus();
  }


  // --- Tablet and phone (tasks 2026-11-24-382, 386 and 387): the desktop's tabs and cards, edited in place. A tablet shows the
  // tab chosen (each dive opens on Informations); a phone is one page of five groups, the tab row sticks under the top bar, a tap on a
  // tab scrolls to its group and the tab of the group in view is the selected one.
  /** The dive's trip, as the Informations tab's Conditions card names it. */
  const tripText = $derived(trip ? trip.location || t('trip.startingOn', { date: formatDate(logbook.dives.filter((d) => d.trip?.id === trip.id).map((d) => d.date).sort()[0]) }) : '');
  /** The phone's selected tab: the group nearest the top of the page. */
  let phoneTab = $state(/** @type {import('../lib/detail-tab.js').DetailTab} */ ('info'));
  /** @param {import('../lib/detail-tab.js').DetailTab} key */
  function scrollToGroup(key) {
    phoneTab = key;
    document.querySelector(`.page-current [data-group="${key}"]`)?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  /**
   * Keeps the selected tab and the tab row's own scroll in step with the groups on a phone.
   * @param {HTMLElement} node the sticky tab row's box
   */
  function watchTabs(node) {
    const scroller = node.closest('.page-content');
    if (!scroller) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!layout.phone) return;
      const line = node.getBoundingClientRect().bottom + 8;
      /** @type {import('../lib/detail-tab.js').DetailTab} */
      let current = 'info';
      for (const group of scroller.querySelectorAll('[data-group]')) if (group.getBoundingClientRect().top <= line) current = /** @type {import('../lib/detail-tab.js').DetailTab} */ (group.getAttribute('data-group'));
      if (current !== phoneTab) {
        phoneTab = current;
        const button = /** @type {HTMLElement|null} */ (node.querySelector(`[data-tab="${current}"]`));
        const row = /** @type {HTMLElement|null} */ (node.firstElementChild);
        if (button && row) row.scrollTo({ left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scroller.addEventListener('scroll', schedule, { passive: true });
    update();
    return { destroy: () => scroller.removeEventListener('scroll', schedule) };
  }


  // --- Desktop: the ⋮ menu of the dive's actions, each with its name (Christian, 16 December 2026). ---------------------------
  /** @type {{x: number, y: number}|null} */
  let deskMoreAt = $state(null);
  /** @type {HTMLElement|undefined} */
  let deskMoreButton = $state();
  /** The menu hangs under ⋮, aligned to its right edge (bureau-carnet-profil-droite-menu). */
  function openDeskMore() {
    if (!deskMoreButton) return;
    const r = deskMoreButton.getBoundingClientRect();
    deskMoreAt = { x: r.right, y: r.bottom + 4 };
  }
  /** Closed by Escape, a click elsewhere or a choice: the focus goes back to ⋮ (a choice that opens a dialog takes it after). */
  function closeDeskMore() {
    deskMoreAt = null;
    deskMoreButton?.focus();
  }
  const deskMoreEntries = $derived(
    /** @type {import('../lib/desktop-table.js').MenuEntry[]} */ ([
      { key: 'plan', label: 'desktopDetail.plan', icon: 'plan' },
      ...(benthicPlusSubscriber() ? [{ key: 'validate', label: 'validation.menuOne', icon: 'seal', badge: 'benthicPlus.chip' }] : []),
      { key: 'share', label: 'desktopDetail.share', icon: 'share' },
      { key: 'export', label: 'desktopDetail.export', icon: 'export', shortcut: desktopMac ? '⇧⌘E' : 'Ctrl+Maj+E' },
      { key: 'separator' },
      { key: 'delete', label: 'desktopDetail.delete', icon: 'delete', danger: true, shortcut: desktopMac ? '⌫' : 'Suppr' },
    ]),
  );
  /** @param {string} key */
  function deskMoreChoose(key) {
    if (key === 'plan') f7router.navigate(`/plan/${diveParam}`);
    else if (key === 'validate') startValidation();
    else if (key === 'share') sharing = true;
    else if (key === 'export' || key === 'delete') deskCommand(key);
  }
</script>

<!--
  Benthic+ only (tasks 2026-11-23-359 and 370): the thumbnails of the dive's photos and videos, synced. Never in the free
  version, the demo logbook or a preview; the pictures referenced in the logbook stay untouched. Only with the notes
  (task 2026-11-27-413).
-->
{#snippet media()}
  {#if dive && diveMediaEnabled() && !preview}
    <DiveMediaSection diveId={diveKeyOf(dive)} readOnly={gear.readOnly} dive={{ number: diveNumber, site: dive.site, date: dive.date, samples: dive.samples, siteCoordinates: dive.siteCoordinates }} {prefs} />
  {/if}
  <!-- « Faune et flore » (task 2026-12-22-653, Benthic+): after the photos and videos. -->
  {#if dive && speciesPlus() && !preview}
    <DiveSpeciesSection diveId={diveKeyOf(dive)} readOnly={gear.readOnly} siteCoordinates={dive.siteCoordinates ?? null} />
  {/if}
{/snippet}

<!-- no-swipeback: here a swipe to the right shows the previous dive. -->
<Page data-bc-scroll onPageInit={watchSwipes} class="bc-dive-detail no-swipeback {desk ? 'bc-dive-detail--desk' : ''} {oneColumn ? 'bc-dive-detail--one-column' : ''} {reading ? 'bc-dive-detail--reading' : ''} {reading && titleInBar ? 'bc-dive-detail--bar-solid' : ''} {ownFab ? 'bc-dive-detail--fab' : ''} {imageShown && !scrolled ? 'bc-dive-detail--on-image' : ''} {slide ? `bc-slide-${slide}` : ''}">
  <Navbar>
    <!-- The site's name, shown once the page's own title has scrolled under the bar. -->
    {#snippet title()}
      {#if dive}
        <span class="bc-dive-detail--bar-title" class:bc-dive-detail--bar-title-shown={titleInBar} aria-hidden={!titleInBar}>{dive.site || t('dive.siteNotSet')}</span>
      {/if}
    {/snippet}
    <!-- Named back link: in MD3, Framework7 hides its text and TalkBack would read "#". -->
    {#snippet left()}
      {#if iosPhone}
        <!-- iPhone: « ‹ Carnet » (the title of the screen it goes back to). -->
        <Link back>
          <i class="icon icon-back"></i>
          <span>{t('tabs.logbook')}</span>
        </Link>
      {:else}
        <Link back iconOnly>
          <i class="icon icon-back"></i>
          <span class="bc-sr-only">{t('detail.back')}</span>
        </Link>
      {/if}
    {/snippet}
    <!-- The actions of a dive are in the ⋮ menu (tasks 2026-11-24-382, 386, 387): no « Modifier » on a phone or a tablet, every field is edited in place. -->
    {#snippet right()}
      {#if !desk}
        <Link iconOnly popoverOpen="#{menuId}" class="bc-dive-detail--more {moreOpen ? 'bc-more-open' : ''}" aria-haspopup="menu" aria-expanded={moreOpen}>
          <Icon name={theme.ios ? 'ellipsis' : 'more'} size={theme.ios ? 28 : 24} /><span class="bc-sr-only">{selectionMenuActive ? t('logbook.selectionActions') : moreLabel}</span>
        </Link>
      {/if}
    {/snippet}
  </Navbar>

  <!-- Overflow menu (detail2 mock-ups): an MD3 menu on Android, icon before the
       label; an iOS pull-down menu, label then icon at the end, no arrow. This page's router, not a link: the menu
       opens at the app's root, where a link would use the Carnet's view even when the dive is shown in another section. -->
  <Popover id={menuId} class="bc-menu bc-dive-detail--menu" backdrop={false} aria-label={t('detail.moreOptions')} onPopoverOpen={() => (moreOpen = true)} onPopoverClose={() => (moreOpen = false)}>
    <List noChevron>
      <MenuItem icon={theme.ios ? 'planIos' : 'plan'} text={t('detail.plan')} onclick={() => { f7.popover.close(`#${menuId}`); f7router.navigate(`/plan/${diveParam}`); }} />
      <MenuItem icon={theme.ios ? 'shareIos' : 'share'} text={t('share.title')} onclick={() => { f7.popover.close(`#${menuId}`); sharing = true; }} />
      <!-- iOS (detail2-ios-menu): a group gap after « Partager ». -->
      {#if theme.ios}<li class="bc-menu-divider" role="separator"></li>{/if}
      <MenuItem
        icon="renumber"
        text={t('renumberDive.title')}
        onclick={() => {
          f7.popover.close(`#${menuId}`);
          renumbering = true;
        }}
      />
      <MenuItem
        icon="renumberFrom"
        text={t('renumberFrom.title')}
        onclick={() => {
          f7.popover.close(`#${menuId}`);
          renumberingFrom = true;
        }}
      />
      <!-- Benthic+ (task 2026-11-19-290): the syncs that touched this dive, to restore one of them. -->
      {#if logbook.benthicPlus && dive}
        <MenuItem
          icon="history"
          text={t('backup.dive.fromMenu')}
          onclick={() => {
            f7.popover.close(`#${menuId}`);
            if (dive) openDiveVersions(dive.date);
          }}
        />
      {/if}
      <li class="bc-menu-divider" role="separator"></li>
      <!-- In the alarm colour, on Android and iOS (task 2026-12-18-622: detail2-ios-menu). -->
      {#if selectionMenuActive}
        <MenuItem icon="delete" text={t('detail.deleteSelected')} destructive onclick={confirmDeleteSelected} />
      {:else}
        <MenuItem icon="delete" text={t('detail.delete')} destructive onclick={confirmDelete} />
      {/if}
    </List>
  </Popover>

  {#if failed}
    <!-- Error state (docs/system-design.md, section 9): what happened, what did not change, then a way on. -->
    <div class="bc-dive-detail--error" role="alert">
      <h2 class="bc-state-title bc-dive-detail--error-title">{t('detail.errorTitle')}</h2>
      <p class="bc-dive-detail--error-text">{t('detail.errorText')}</p>
      <Button fill class="bc-primary-action bc-dive-detail--error-retry" onClick={retry}>{t('detail.retry')}</Button>
    </div>
  {:else if !dive}
    <DiveDetailSkeleton {desk} />
  {:else}
    {#if desk}
    <!-- Desktop (task 2026-12-10-571, bureau-carnet-profil-droite): the Android tablet's header. Its actions are in a ⋮ menu,
         with their names, top right over the map (Christian, 16 December 2026, in place of the mock-up's row of round buttons). -->
    <div class="bc-dive-detail--desk-actions">
      <button type="button" class="bc-dive-detail--desk-action" aria-label={t('detail.moreOptions')} title={t('detail.moreOptions')} aria-haspopup="menu" aria-expanded={deskMoreAt !== null} bind:this={deskMoreButton} onclick={openDeskMore}><Icon name="more" size={22} /></button>
    </div>
    {#if deskMoreAt}
      <DesktopContextMenu x={deskMoreAt.x} y={deskMoreAt.y} heading="" entries={deskMoreEntries} align="end" onchoose={deskMoreChoose} onclose={closeDeskMore} />
    {/if}
    {/if}
    <div class="bc-dive-detail--hero" use:watchScroll>
      {#if dive.siteCoordinates}
        <SiteHeaderImage {desk} latUdeg={dive.siteCoordinates.latUdeg} lonUdeg={dive.siteCoordinates.lonUdeg} onshown={(shown) => (imageShown = shown)} />
      {/if}
    <header class="bc-dive-detail--head">
      <p class="bc-dive-detail--day bc-value">
        {#if diveNumber}<strong>{t('detail.number', { number: String(diveNumber) })}</strong>&emsp;{/if}{formatDiveDay(dive.date)}
      </p>
      <h1 class="bc-dive-detail--site" class:bc-dive-detail--not-set={!dive.site}>{dive.site || t('dive.siteNotSet')}</h1>
      {#if location || trip}
        <p class="bc-dive-detail--location">
          {location}{#if location && trip}{' · '}{/if}{#if trip}<a href="/trips/{trip.id}">{t('detail.tripLine', { name: trip.location || t('trip.startingOn', { date: formatDate(logbook.dives.filter((d) => d.trip?.id === trip.id).map((d) => d.date).sort()[0]) }) })}</a>{/if}
        </p>
      {/if}
      {#if dive.rating > 0}
        <p class="bc-dive-detail--rating">
          <Stars value={dive.rating} size={18} label={t('detail.ratingLabel', { n: dive.rating })} />
        </p>
      {/if}
    </header>
    </div>

    <!-- The blocks under the header: laid out as if this element were not there, except on an Android tablet's one column. -->
    <div class="bc-dive-detail--body">
    <DiveFigures {dive} {prefs} />

    <!-- ⤢, landscape on a phone, and on the desktop Ctrl+P or a double click: the profile in full screen. -->
    <div class:bc-dive-detail--desk-card={desk}>
    <DiveProfile
      hover={desk}
      onenlarge={desk ? () => (profileFull = true) : undefined}
      onfullscreen={() => (profileFull = true)}
      samples={profile?.samples ?? dive.samples}
      events={profile ? profile.computerEvents : dive.computerEvents}
      cylinders={dive.cylinders}
      divemode={profile?.divemode ?? dive.divemode}
      maxDepthMm={profile?.maxDepthMm ?? dive.maxDepthMm}
      durationSeconds={profile?.durationSeconds ?? dive.durationSeconds}
      startIso={dive.date}
      meanDepthMm={profile?.meanDepthMm ?? dive.meanDepthMm}
      computers={profile?.computers}
      computer={profile?.computer}
      onpickcomputer={pickComputer}
      oncomputers={openComputers}
      others={profile?.others}
      cursorMean={!dive.manual}
      {prefs}
    />
    </div>
    {#if profileFull}
      <ProfileFullscreen
        hover={desk}
        name={[diveNumber ? t('detail.number', { number: String(diveNumber) }) : '', dive.site || t('dive.siteNotSet')].filter(Boolean).join(' · ')}
        number={diveNumber}
        samples={profile?.samples ?? dive.samples}
        events={profile ? profile.computerEvents : dive.computerEvents}
        cylinders={dive.cylinders}
        divemode={profile?.divemode ?? dive.divemode}
        maxDepthMm={profile?.maxDepthMm ?? dive.maxDepthMm}
        durationSeconds={profile?.durationSeconds ?? dive.durationSeconds}
        startIso={dive.date}
        meanDepthMm={profile?.meanDepthMm ?? dive.meanDepthMm}
        computers={profile?.computers}
        computer={profile?.computer}
        onpickcomputer={pickComputer}
        oncomputers={openComputers}
        others={profile?.others}
        cursorMean={!dive.manual}
        {prefs}
        onclose={() => (profileFull = false)}
      />
    {/if}

    {#if facts.length}
      <dl class="bc-dive-detail--facts">
        {#each facts as fact (fact.label)}
          <div class="bc-dive-detail--fact" class:bc-dive-detail--fact-wide={fact.wide}><dt>{fact.label}</dt><dd class="bc-value">{fact.value}</dd></div>
        {/each}
      </dl>
    {/if}

    {#if desk}
      <!-- svelte-ignore a11y_interactive_supports_focus -->
      <div class="bc-dive-detail--desk-tabs" role="tablist" tabindex="-1" onkeydown={tabKey}>
        {#each deskTabs as key (key)}
          <button type="button" role="tab" data-tab={key} aria-selected={tab === key} tabindex={tab === key ? 0 : -1} onclick={() => chooseTab(key)}>{t(`desktop.tab.${key}`)}</button>
        {/each}
      </div>
    {/if}

    <!-- Tablet and phone (tasks 2026-11-24-382, 386 and 387): the tabs of the desktop detail, every field edited in place.
         A tablet shows the chosen tab; a phone is one page with the five groups one after the other, the tab row sticky. -->
    {#if !desk}
      {@const fieldProps = { dive, prefs, preview: !!preview, trip: tripText, sac, onsign: startValidation }}
      <div class="bc-dive-detail--tabs-gap"></div>
      <div class="bc-dive-detail--tabs-wrap" use:watchTabs>
        <div class="bc-dive-detail--desk-tabs bc-dive-detail--tabs" class:bc-dive-detail--segmented={iosPhone} class:bc-dive-detail--tabs-wide={tabsWide} role="tablist" aria-label={t('detail.tabs')} tabindex="-1" onkeydown={tabKey}>
          {#each deskTabs as key (key)}
            <button type="button" role="tab" data-tab={key} aria-selected={(layout.phone ? phoneTab : tab) === key} tabindex={(layout.phone ? phoneTab : tab) === key ? 0 : -1} aria-label={iosPhone && key === 'info' ? t('desktop.tab.info') : undefined} onclick={() => (layout.phone ? scrollToGroup(key) : chooseTab(key))}>{iosPhone && key === 'info' ? t('desktop.tab.infoShort') : t(`desktop.tab.${key}`)}</button>
          {/each}
        </div>
      </div>
      {#if layout.phone}
        {#each deskTabs as key (key)}
          <section class="bc-dive-detail--group-tab" data-group={key} aria-labelledby="bc-group-{uid}-{key}">
            <h2 class="bc-dive-detail--group-title" id="bc-group-{uid}-{key}">{t(`desktop.tab.${key}`)}</h2>
            <DesktopDiveFields {...fieldProps} tab={key} hint={false} />
            {#if key === 'notes'}{@render media()}{/if}
          </section>
        {/each}
      {:else}
        <DesktopDiveFields {...fieldProps} {tab} bind:readingWide={tabsWide} />
      {/if}
    {/if}

    <!-- The Photos et vidéos section is for Benthic+ subscribers (task 2026-11-23-370); the pictures stay in the logbook. -->
    {#if desk}
      <DesktopDiveFields {dive} {prefs} {tab} preview={!!preview} trip={tripText} {sac} onsign={startValidation} />
    {/if}

    <!-- Tablet and desktop: under the Notes tab only, after the notes (task 2026-11-27-413); the phone has it in its Notes group. -->
    {#if !layout.phone && tab === 'notes'}{@render media()}{/if}

    <div class="bc-dive-detail--end" aria-hidden="true"></div>
    </div>
  {/if}

  {#if !preview && layout.split && !layout.desktop}
    {#each GHOST_SIDES as side (side)}
      {@const g = ghosts[side]}
      {#if g}
        <div class="bc-dive-ghost" aria-hidden="true" inert use:ghostPlace={side}>
          <Self f7route={{ params: { id: diveParamOf(g.id) }, url: neighbourUrl(g.id) }} f7router={null} preview={g} />
        </div>
      {/if}
    {/each}
  {/if}

  {#snippet fixedContent()}
    {#if ownFab}
      <FabMenu choices={logbookAdd.choices} onchoose={(key) => logbookAdd.choose?.(key)} />
    {/if}
  {/snippet}
</Page>

{#if sharing}
  <!-- The phone's sheet is titled « Partager » (partage-android); the tablet's and the desktop's name the dive, with its
       line under the title, and the desktop says where each option goes (bureau-partage). -->
  <ShareSheet onfile={(format) => share(`file:${format}`)} fileSubtitle={dive ? qrSummary(dive, prefs) : ''} heading={layout.phone ? t('share.title') : dive?.number ? t('share.diveTitle', { number: String(dive.number) }) : t('share.diveTitlePlain')} subtitle={!layout.phone && dive ? qrSummary(dive, prefs) : ''} pdfText={desk ? t('share.pdfTextDesktop') : undefined} summaryText={desk ? t('share.summaryTextDesktop') : undefined} qrText={desk ? t('share.qrTextDesktop') : undefined} onpdf={() => share('pdf')} onsummary={() => share('summary')} onqr={() => ((sharing = false), (qrSharing = true))} onclose={() => (sharing = false)} />
{/if}

{#if qrSharing && dive}
  <QrShare id={dive.id} kind="d" summary={qrSummary(dive, prefs)} onclose={() => (qrSharing = false)} />
{/if}

{#if validating && dive}
  <ValidationDialog ids={[dive.id]} onclose={() => (validating = false)} />
{/if}

{#if renumbering && dive}
  <RenumberDiveDialog
    id={dive.id}
    number={diveNumber}
    oncancel={() => (renumbering = false)}
    ondone={() => {
      renumbering = false;
      loadDive();
    }}
  />
{/if}
{#if renumberingFrom && dive}
  <RenumberFromDialog id={dive.id} oncancel={() => (renumberingFrom = false)} ondone={() => { renumberingFrom = false; loadDive(); }} />
{/if}

<style>
  @layer bc.components {
    /* Error state: a centred column under the bar, the title in the title font. */
    .bc-dive-detail--error {
      max-width: 440px;
      margin: 32px auto 0;
      padding: 0 24px 24px;
      box-sizing: border-box;
      color: var(--bc-text);
    }

    .bc-dive-detail--error-title {
      color: var(--bc-text);
    }

    .bc-dive-detail--error-text {
      margin: 0 0 24px;
      color: var(--bc-text-2);
      font-size: 16px;
      line-height: 24px;
    }

    /* Desktop detail pane (task 2026-11-15-169). */
    /* No top bar on desktop: the pane's own header carries the actions. */
    :global(.bc-dive-detail--desk.page) {
      --f7-page-bg-color: var(--bc-background);
      background: var(--bc-background);
    }
    /* The master-detail pane paints --bc-surface (App.svelte); the desktop detail keeps the page colour, so the only white
       surface around the profile is its own card (task 2026-11-23-375). */
    /* The tablet's too (Christian, 27 November 2026): white is for the cards only, the page around them keeps its colour. */
    :global(.view-master-detail .page-master-detail.bc-dive-detail--desk),
    :global(.view-master-detail .page-master-detail.bc-dive-detail) {
      background: var(--bc-background);
    }
    :global(.bc-dive-detail--desk > .navbar) {
      display: none;
    }
    :global(.bc-dive-detail--desk > .page-content) {
      padding-top: 0;
    }
    /* The actions, round buttons on a translucent background over the map, top right (task 2026-12-10-571,
       bureau-carnet-profil-droite): they take the place of the tablet's top bar, 60 dp, above the tablet's header. */
    .bc-dive-detail--desk-actions {
      position: relative;
      z-index: 1;
      display: flex;
      justify-content: flex-end;
      gap: 4px;
      height: 52px;
      padding: 8px 16px 0 20px;
    }
    .bc-dive-detail--desk-action {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: var(--bc-map-action);
      color: var(--bc-text);
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 8%, var(--bc-map-action));
      }
      /* Its menu open (bureau-carnet-profil-droite-menu): the selection's pale blue. */
      &[aria-expanded='true'] {
        background: color-mix(in srgb, var(--bc-table-selected) 95%, transparent);
      }
    }
    /* The profile card is DiveProfile's own (the tablet's). */
    .bc-dive-detail--desk-card {
      position: relative;
    }
    .bc-dive-detail--desk-tabs {
      display: flex;
      gap: 4px;
      margin: 20px 24px 8px;
      border-bottom: 1px solid var(--bc-separator);
    }
    .bc-dive-detail--desk-tabs button {
      position: relative;
      height: 48px;
      padding: 0 16px;
      border: 0;
      background: none;
      font: inherit;
      font-size: 14px;
      font-weight: 400;
      color: var(--bc-text-2);
      cursor: pointer;

      &:hover {
        color: var(--bc-text);
        background: color-mix(in srgb, var(--bc-text) 4%, transparent);
      }

      &[aria-selected='true'] {
        font-weight: 600;
        color: var(--bc-on-table-selected);

        &::after {
          content: '';
          position: absolute;
          left: 8px;
          right: 8px;
          bottom: -1px;
          height: 3px;
          border-radius: 3px 3px 0 0;
          background: var(--bc-on-table-selected);
        }
      }
    }
    .bc-dive-detail--hero {
      position: relative;
    }

    .bc-dive-detail--body {
      display: contents;
    }

    /* Android tablets (task 2026-12-01-472; android-tablette-plongee-paysage-une-colonne, android-petite-tablette-*): one
       column in the phone's order, as wide as the pane (Christian's decision of 1 December 2026: no 680 dp cap, the blocks keep
       only their own side margins); the map behind the header fills the pane. */
    :global(.bc-dive-detail--one-column) {
      .bc-dive-detail--body {
        display: block;
      }
    }

    /* iPad, reading style (task 2026-12-01-470; tablette-plongee-*): the tabs from the start of the centred column (640 pt of
       content, 24 pt on each side), 15 pt labels 14 pt apart, the line under them as wide as the column; the bar's title, once
       the header has scrolled away, 17 pt semibold in the middle of the bar. */
    :global(.bc-dive-detail--reading) {
      .bc-dive-detail--tabs {
        max-width: 640px;
        margin: 0 auto;
        padding: 0;
        box-sizing: border-box;
        justify-content: flex-start;
        border-bottom: 0.5px solid var(--bc-separator);

        & button {
          height: 44px;
          padding: 0 14px;
          font-size: 15px;

          &[aria-selected='true']::after {
            left: 10px;
            right: 10px;
          }
        }
      }

      /* The first section title 28 pt under the tabs, as in every tablette-plongee-* mock-up. */
      .bc-dive-detail--tabs-wrap {
        margin-bottom: 27px;
        padding-inline: 24px;
      }

      /* Équipement in two columns (task 2026-12-02-478, Christian's choice on 2 December 2026; tablette-plongee-equipement-
         large): the tabs widen with the content to 1040 pt and start at its left edge (DesktopDiveFields tells, readingWide). */
      .bc-dive-detail--tabs.bc-dive-detail--tabs-wide {
        width: 100%;
        max-width: 1040px;
        justify-content: flex-start;
      }

      .bc-dive-detail--bar-title {
        font-size: 17px;
        font-weight: 600;
      }

      /* The iPad's « PHOTOS ET VIDÉOS » and « FAUNE ET FLORE » (tablette-plongee-notes-faune) in the same column as the notes. */
      :global(.bc-dive-media),
      :global(.bc-dive-species--ios-pad) {
        max-width: 688px;
        margin-inline: auto;
        padding-inline: 24px;
        box-sizing: border-box;
      }
    }

    /* 16 px under the top bar, as in the detail3 mock-ups. */
    .bc-dive-detail--head {
      position: relative;
      padding: 16px 20px 0;
    }

    .bc-dive-detail--day {
      margin: 0;
      font-size: 15px;
      color: var(--bc-text-2);

      strong {
        font-weight: 800;
        color: var(--bc-text);
      }
    }

    .bc-dive-detail--site {
      margin: 2px 0 0;
      font-size: 34px;
      line-height: 40px;
      font-weight: 800;
      letter-spacing: -0.4px;
      color: var(--bc-text);

      &.bc-dive-detail--not-set {
        color: var(--bc-text-2);
      }
    }

    .bc-dive-detail--facts {
      margin: 8px 20px 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      column-gap: 12px;
    }

    .bc-dive-detail--fact {
      padding: 9px 0;
      border-bottom: 1px solid var(--bc-separator);
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;

      &.bc-dive-detail--fact-wide {
        grid-column: 1 / -1;
      }

      dt {
        font-size: 13px;
        color: var(--bc-text-2);
      }

      dd {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        color: var(--bc-text);
        /* Between words only; a word longer than the column still breaks. */
        overflow-wrap: break-word;
      }
    }

    .bc-dive-detail--location {
      --f7-theme-color: var(--bc-text);
      margin: 2px 0 0;
      font-size: 15px;
      color: var(--bc-text-2);

      a {
        font-weight: 600;
      }
    }

    /* The tab row of the tablet and phone detail (tasks 2026-11-24-382 and 386): it sticks under the top bar. */
    .bc-dive-detail--tabs-gap {
      height: 12px;
    }

    /* Sticky offsets count from the scroll area content edge, which is already under the top bar: `top: 0` is right under it. */
    .bc-dive-detail--tabs-wrap {
      position: sticky;
      top: 0;
      z-index: 5;
      background: var(--bc-background);
      &:has(.bc-dive-detail--segmented) {
        padding: 8px 12px;
        border-bottom: 0.5px solid var(--bc-separator);
      }
    }

    /* iPhone: a segmented control, 27 pt segments in a 2 pt track (31 pt, the one iOS size: Christian, 30 November 2026), 7 pt corners, the selected segment raised (mock-up ios-detail-onglets). */
    .bc-dive-detail--tabs.bc-dive-detail--segmented {
      margin: 0;
      padding: 2px;
      overflow: hidden;
      gap: 0;
      border-bottom: 0;
      border-radius: 9px;
      background: var(--bc-field-rest);
      & button {
        flex: auto;
        height: 27px;
        padding: 0 4px;
        border-radius: 7px;
        font-size: 13px;
        font-weight: 500;
        color: var(--bc-text);
        &:hover {
          background: none;
        }
        &[aria-selected='true'] {
          background: var(--bc-surface);
          color: var(--bc-text);
          font-weight: 600;
          box-shadow: 0 1px 3px rgb(0 0 0 / 0.18);
          &::after {
            display: none;
          }
        }
      }
    }

    /* Scrollable MD3 primary tabs: the row scrolls sideways when the five labels do not fit. */
    .bc-dive-detail--tabs {
      margin: 0;
      padding: 0 4px;
      overflow-x: auto;
      scrollbar-width: none;
      &::-webkit-scrollbar {
        display: none;
      }
      & button {
        flex: none;
        width: auto;
        padding: 0 12px;
        &[aria-selected='true']::after {
          left: 6px;
          right: 6px;
          bottom: 0;
        }
      }
    }

    /* A group of the phone's page: its 14 sp title, then its cards. A tap on a tab scrolls here, under the sticky row. */
    .bc-dive-detail--group-tab {
      scroll-margin-top: calc(var(--f7-navbar-height) + var(--f7-safe-area-top, 0px) + 56px);
    }

    .bc-dive-detail--group-title {
      margin: 20px 16px 8px;
      font-family: var(--bc-title-font);
      font-size: 14px;
      font-weight: 600;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* Space after the last block, so that it never touches the bottom bar. */
    .bc-dive-detail--end {
      height: 32px;
    }

    /* Under the logbook's « + » (FabMenu, 56 dp at 24 dp from the bottom): in the split view (Android tablet, desktop) it
       floats over the pane's bottom right, on the tablet's full dive page (portrait) it is the page's own. The last block of
       every tab scrolls clear of it: 120 dp after it, as in the mock-ups (android-tablette-detail-*). */
    :global(.view-master-detail:has(> .page-master .bc-fab-menu)) .bc-dive-detail--end,
    :global(.bc-dive-detail--fab) .bc-dive-detail--end {
      height: calc(120px + var(--bc-bottom-nav-room, 0px) + var(--f7-safe-area-bottom, 0px));
    }

  }

  :global(.bc-dive-detail.bc-dive-detail--on-image > .navbar) {
    --f7-navbar-bg-color: transparent;
  }

  @layer bc.components {
    .bc-dive-detail--bar-title {
      display: block;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      opacity: 0;
      transition: opacity 150ms ease-out;

      &.bc-dive-detail--bar-title-shown {
        opacity: 1;
      }

      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }

  }
</style>
