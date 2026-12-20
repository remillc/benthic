<script>
  // @ts-check
  // The sheet of a certification card (task 2026-11-18-272, docs/mockups-release/profil-brevet-android.dc.html): the
  // photo of the card with a Recto / Verso toggle, then Agence, Niveau, Numéro, Date and Moniteur. The top bar has the
  // card full screen, Modifier and ⋮ (Supprimer). The photos are sealed on the device and opened here, nothing else.
  // Wide (a tablet in landscape, the desktop: android-tablette-profil-brevet-paysage, bureau-profil-brevet): beside the
  // profile, the pane's bar has the Back arrow to the list and the level over the agency; the card and its Recto / Verso
  // on the left, the details on the right.
  // Recto / Verso turns the card over (lib/card-flip.js); a tap on the photo opens it full screen.
  // On a phone (one column), a swipe left or right shows the next or previous card of « Brevets et documents », in the
  // list's order, as the dive page does (lib/page-swipe.js); a swipe that starts on the photo does it too (a tap still
  // opens it). Beside the profile (wide), no swipe: the page sits in the profile's frame.
  import { onDestroy, onMount, tick } from 'svelte';
  import { flipCard } from '../lib/card-flip.js';
  import { Page, Navbar, Link } from 'framework7-svelte';
  import Icon from '../components/Icon.svelte';
  import ButtonGroup from '../components/ButtonGroup.svelte';
  import ReadOnlyNotice from '../components/ReadOnlyNotice.svelte';
  import DocumentFullScreen from '../components/DocumentFullScreen.svelte';
  import { services, loadProfile, diver } from '../lib/profile.svelte.js';
  import { groupDocuments } from '../lib/documents.js';
  import { todayIso } from '../lib/maintenance.js';
  import { swipeBetweenPages } from '../lib/page-swipe.js';
  import { changeProfile } from '../lib/profile.svelte.js';
  import { gear, loadInventory } from '../lib/inventory.svelte.js';
  import { photoUrl } from '../lib/card-canvas.js';
  import { formatDate } from '../lib/profile-format.js';
  import { openPopupMenu } from '../lib/popup-menu.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { t } from '../lib/i18n.js';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import { profileWide } from '../lib/profile-frame.js';

  /** @type {{ f7route: { params: Record<string, string> }, f7router: any }} */
  let { f7route, f7router } = $props();
  const id = f7route.params.id ?? '';

  /** @type {import('../lib/profile.js').Certification|null} */
  let card = $state(null);
  let missing = $state(false);
  let side = $state('front');
  /** @type {Record<string, string>} */
  let urls = $state({});
  let full = $state(false);

  onMount(async () => {
    await Promise.all([loadInventory(), loadProfile()]);
    const c = await services().profile.getCertification(id);
    if (!c) {
      missing = true;
      return;
    }
    card = c;
    /** @type {Record<string, string>} */
    const made = {};
    for (const d of c.documents) {
      const bytes = await services().profile.readPhoto(c.id, d.hash);
      if (bytes) made[d.side] = photoUrl(bytes);
    }
    urls = made;
    if (!made.front && made.back) side = 'back';
  });
  onDestroy(() => Object.values(urls).forEach((u) => URL.revokeObjectURL(u)));

  const agency = $derived(card ? (card.agency === 'other' ? card.agencyName || t('diverProfile.cert.agencyOther') : card.agency) : '');
  const photo = $derived(urls[side] ?? '');
  /** « Julie Gagnon · n° 245187 » (the Moniteur row of the mock-ups): the name, the number, or both. */
  const instructor = $derived(
    card ? [card.instructor, card.instructorNumber ? t('docs.card.numberAria', { number: card.instructorNumber }) : ''].filter(Boolean).join(' · ') : '',
  );
  const wide = $derived(profileWide());

  /** The card on the page, turned over when Recto / Verso changes. @type {HTMLElement|undefined} */
  let cardEl = $state();
  let flipping = false;
  /** @param {string} value */
  async function chooseSide(value) {
    if (value === side || flipping) return;
    flipping = true;
    try {
      await flipCard(cardEl, value === 'back' ? -1 : 1, async () => {
        side = value;
        await tick();
        await cardEl?.querySelector('img')?.decode?.().catch(() => {});
      });
    } finally {
      flipping = false;
    }
  }
  const sides = $derived([
    { value: 'front', label: t('diverProfile.cert.recto') },
    { value: 'back', label: t('diverProfile.cert.verso') },
  ]);

  /**
   * The certification on the side of a swipe of `dx` (negative: the next one), in the order of the list's « Brevets ».
   * @param {number} dx
   */
  function neighbour(dx) {
    const ids = groupDocuments(diver.certs, todayIso()).certs.map((c) => c.id);
    const at = ids.indexOf(id);
    const other = at < 0 ? undefined : ids[at + (dx < 0 ? 1 : -1)];
    return other === undefined ? undefined : `/profile/certs/${other}`;
  }

  /** @param {any} page Framework7's page */
  function watchSwipes(page) {
    swipeBetweenPages(page.el, f7router, {
      neighbour,
      why: 'cert-swipe',
      accept: () => !wide && !full && !flipping && !document.querySelector('.modal-in:not(.toast)'),
    });
  }

  /** @param {MouseEvent} e */
  function more(e) {
    openPopupMenu(/** @type {HTMLElement} */ (e.currentTarget), [{ label: t('diverProfile.cert.delete'), danger: true, disabled: gear.readOnly, onclick: remove }], t('diverProfile.cert.menu'));
  }

  function remove() {
    confirmAction({
      title: t('diverProfile.cert.deleteTitle'),
      text: t('diverProfile.cert.deleteText'),
      action: t('diverProfile.cert.deleteAction'),
      cancel: t('diverProfile.cert.cancel'),
      onConfirm: async () => {
        try {
          await changeProfile((p) => p.deleteCertification(id));
          showSnackbar(t('diverProfile.cert.deleted'));
          f7router.back();
        } catch {
          showSnackbar(t('diverProfile.cert.saveFailed'));
        }
      },
    });
  }
</script>

{#snippet body()}

  <ReadOnlyNotice />

  {#if missing}
    <p class="bc-cert--missing">{t('diverProfile.cert.notFound')}</p>
  {:else if card}
    <div class="bc-cert--layout" class:bc-cert--wide={wide}>
    <div class="bc-cert--side">
    <div class="bc-cert--flip" bind:this={cardEl}>
    {#if photo}
      <!-- A tap on the photo opens it full screen, as the bar's button does. -->
      <button type="button" class="bc-cert--photo bc-cert--photo-open" onclick={() => (full = true)} aria-label={t('diverProfile.cert.fullscreen')}>
        <img src={photo} alt={t('diverProfile.cert.photoOf')} />
      </button>
    {:else}
      <div class="bc-cert--photo bc-cert--photo-empty">
        <Icon name="idCard" size={40} weight={1.4} />
        <span>{t('diverProfile.cert.noPhoto')}</span>
      </div>
    {/if}
    </div>
    <div class="bc-cert--toggle">
      <ButtonGroup secondary options={sides} value={side} onchange={chooseSide} ariaLabel={t('diverProfile.cert.photoOf')} />
    </div>
    </div>

    <div class="bc-cert--details">
    <h2 class="bc-cert--section">{t('diverProfile.cert.details')}</h2>
    <div class="bc-cert--card">
      <div class="bc-cert--row"><span class="bc-cert--label">{t('diverProfile.cert.agency')}</span><span class="bc-cert--value">{agency}</span></div>
      <div class="bc-cert--row"><span class="bc-cert--label">{t('diverProfile.cert.level')}</span><span class="bc-cert--value">{card.level}</span></div>
      {#if card.number.trim()}<div class="bc-cert--row"><span class="bc-cert--label">{t('diverProfile.cert.number')}</span><span class="bc-cert--value">{card.number}</span></div>{/if}
      {#if card.issuedOn}<div class="bc-cert--row"><span class="bc-cert--label">{t('diverProfile.cert.date')}</span><span class="bc-cert--value">{formatDate(card.issuedOn)}</span></div>{/if}
      {#if instructor}<div class="bc-cert--row"><span class="bc-cert--label">{t('diverProfile.cert.instructorRow')}</span><span class="bc-cert--value">{instructor}</span></div>{/if}
      {#if card.instructorCert}<div class="bc-cert--row"><span class="bc-cert--label">{t('diverProfile.cert.instructorCert')}</span><span class="bc-cert--value bc-cert--value-small">{t('diverProfile.cert.instructorCertText')}</span></div>{/if}
    </div>
    </div>
    </div>
  {/if}
{/snippet}

<Page class="bc-cert {wide ? '' : 'no-swipeback'}" onPageInit={watchSwipes}>
  <Navbar>
    {#snippet left()}
      <Link back iconOnly class="bc-cert--back">
        <i class="icon icon-back"></i>
        <span class="bc-sr-only">{t('diverProfile.certs.back')}</span>
      </Link>
    {/snippet}
    {#snippet title()}
      {#if wide && card}<span class="bc-cert--title">{card.level}</span><span class="bc-cert--title-agency">{agency}</span>{:else}{agency}{/if}
    {/snippet}
    {#snippet right()}
      <button type="button" class="link icon-only bc-cert--bar" disabled={!photo} onclick={() => (full = true)} aria-label={t('diverProfile.cert.fullscreen')}><Icon name="qrCard" /></button>
      <a href={`/profile/certs/${id}/edit`} class="link icon-only" aria-label={t('diverProfile.cert.edit')}><Icon name="edit" /></a>
      <button type="button" class="link icon-only bc-cert--bar" onclick={more} aria-label={t('diverProfile.cert.menu')}><Icon name="more" /></button>
    {/snippet}
  </Navbar>
  {#if wide}
    <ProfileFrame section="certs">{@render body()}</ProfileFrame>
  {:else}
    {@render body()}
  {/if}
</Page>

{#if full && photo}
  <DocumentFullScreen
    images={[
      ...(urls.front ? [{ url: urls.front, label: t('diverProfile.cert.recto') }] : []),
      ...(urls.back ? [{ url: urls.back, label: t('diverProfile.cert.verso') }] : []),
    ]}
    start={side === 'back' && urls.front ? 1 : 0}
    title={[agency, card?.level].filter(Boolean).join(' ')}
    line={card ? (card.issuedOn ? t('diverProfile.certs.line', { number: card.number, date: formatDate(card.issuedOn) }) : t('diverProfile.certs.lineNoDate', { number: card.number })) : ''}
    onclose={() => (full = false)}
  />
{/if}

<style>
  @layer bc.components {
    :global(.bc-cert .page-content) {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }

    .bc-cert--bar {
      border: none;
      background: none;
      color: inherit;
      &:disabled {
        opacity: 0.38;
      }
    }

    .bc-cert--photo {
      margin: 8px 16px 0;
      aspect-ratio: 85.6 / 54;
      border-radius: 20px;
      overflow: hidden;
      background: var(--bc-surface);
      display: flex;
      align-items: center;
      justify-content: center;
      & img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    }

    .bc-cert--photo-open {
      box-sizing: border-box;
      width: calc(100% - 32px);
      padding: 0;
      border: none;
      cursor: zoom-in;
    }
    .bc-cert--wide .bc-cert--photo-open {
      width: 100%;
    }

    .bc-cert--photo-empty {
      flex-direction: column;
      gap: 8px;
      color: var(--bc-text-2);
      font-size: 14px;
    }

    /* Recto / Verso: the width of the column, its two segments equal (profil-brevet-android, bureau-profil-brevet). */
    .bc-cert--toggle {
      margin: 12px 16px 0;

      > :global(.bc-button-group) {
        width: 100%;
      }
    }

    .bc-cert--section {
      margin: 20px 32px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-cert--card {
      margin: 0 16px 24px;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-cert--row {
      padding: 10px 16px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      & + .bc-cert--row {
        border-top: 1px solid var(--bc-separator);
      }
    }

    .bc-cert--label {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-cert--value {
      font-size: 17px;
      line-height: 24px;
    }

    .bc-cert--value-small {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    /* Wide: the pane's bar (android-tablette-profil-brevet-paysage): the Back arrow, the title right after it (the
       frame's 16 px start is for a bar without the arrow), the level, 22 px, over the agency, 13 px. */
    :global(.page.bc-cert:has(.bc-pf--bar-main) > .navbar .title) {
      margin-inline-start: 0;
    }
    .bc-cert--title,
    .bc-cert--title-agency {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bc-cert--title {
      font-size: 22px;
      line-height: 28px;
      font-weight: 500;
    }
    .bc-cert--title-agency {
      font-size: 13px;
      line-height: 18px;
      font-weight: 400;
      color: var(--bc-text-2);
    }

    /* Wide: the card (304 px on a tablet, 440 px on the desktop) and its Recto / Verso on the left, the details beside. */
    .bc-cert--wide {
      --bc-cert-photo: 304px;
      margin: 6px 24px 24px;
      display: flex;
      align-items: flex-start;
      gap: 24px;

      & .bc-cert--side {
        flex: none;
        width: var(--bc-cert-photo);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      & .bc-cert--photo {
        margin: 0;
        border-radius: 18px;
      }
      & .bc-cert--toggle {
        margin: 0;
      }
      & .bc-cert--details {
        flex: 1;
        min-width: 0;
      }
      & .bc-cert--section {
        margin: 0 4px 8px;
      }
      & .bc-cert--card {
        margin: 0;
        padding: 4px;
      }
      & .bc-cert--row {
        min-height: 56px;
        padding: 8px 16px;
        box-sizing: border-box;
        justify-content: center;
        /* The separator between two rows, 72 px in, outside their 56 px. */
        & + .bc-cert--row {
          position: relative;
          margin-top: 1px;
          border-top: none;
          &::before {
            content: '';
            position: absolute;
            top: -1px;
            left: 72px;
            right: 0;
            height: 1px;
            background: var(--bc-separator);
          }
        }
      }
      & .bc-cert--label {
        line-height: normal;
      }
      & .bc-cert--value {
        font-size: 16px;
        line-height: normal;
      }
    }
    :global(.bc-desktop-app) .bc-cert--wide {
      --bc-cert-photo: 440px;
    }

    .bc-cert--missing {
      margin: 32px;
      text-align: center;
      color: var(--bc-text-2);
    }

  }
</style>
