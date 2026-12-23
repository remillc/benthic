<script>
  // @ts-check
  // The home page of the Profil section (task 2026-11-23-347, was « Mon profil de plongeur », task 2026-11-17-267, docs/mockups-release/profil-plongeur-android.dc.html): the
  // diver's initial, name, number of dives and the Benthic+ chip, then three entries: « Équipement », « Brevets » and
  // « Informations » (task 2026-11-18-272).
  // Android (task 2026-12-23-660, docs/mockups/profil-accueil-android.dc.html): the blue header of the other main pages, the
  // account avatar in its bar, the diver's name, the dives line and the Benthic+ chip in the band; no separate card.
  import { untrack } from 'svelte';
  import { Page, Navbar, NavRight, theme } from 'framework7-svelte';
  import Icon from '../components/Icon.svelte';
  import BenthicPlusChip from '../components/BenthicPlusChip.svelte';
  import AccountAvatar from '../components/AccountAvatar.svelte';
  import SectionBand from '../components/SectionBand.svelte';
  import BandBackdrop from '../components/BandBackdrop.svelte';
  import { diveTally } from '../lib/dive-tally.js';
  import { gear, loadInventory, visibleGear, overdueBadge, hasActiveMaintenance, maintenanceSections } from '../lib/inventory.svelte.js';
  import { upkeepLines } from '../lib/upkeep-lines.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { benthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { accountEmail } from '../lib/account-sheet.js';
  import { diver, loadProfile } from '../lib/profile.svelte.js';
  import { diverName } from '../lib/diver-name.svelte.js';
  import { t } from '../lib/i18n.js';
  import { documentsLine } from '../lib/documents-text.js';
  import ProfileFrame from '../components/ProfileFrame.svelte';
  import LockedProfile from '../components/LockedProfile.svelte';
  import { accountLock } from '../lib/locked-data.svelte.js';
  import { profileWide } from '../lib/profile-frame.js';
  import { tripsLine } from '../lib/trip-text.js';
  import { logTrips, loadTrips, tripsState } from '../lib/trips.svelte.js';
  import { isEmptyTrip } from '../lib/trips.js';
  import { ensureSpecies, speciesPlus, speciesProfileLine } from '../lib/species.svelte.js';
  
  /** @type {{ f7router?: any }} */
  let { f7router } = $props();

  const name = $derived(diverName() || accountEmail(benthicPlusAccount, logbook) || t('gear.profile.defaultName'));
  const initial = $derived(name.trim().charAt(0).toLocaleUpperCase());
  // The highest dive number, since the year of the lowest-numbered dive (task 2026-12-23-660).
  const tally = $derived(diveTally(logbook.dives));
  const total = $derived(tally.total);
  const since = $derived(tally.since);
  const divesLine = $derived(total ? t('gear.profile.divesSince', { n: total, year: String(since) }) : t('gear.profile.noDive'));
  /** Android, the one-column page: the blue header holds the diver (task 2026-12-23-660). */
  const banded = $derived(!theme.ios && !accountLock.locked && !profileWide());
  const certsLine = $derived(documentsLine(diver.certs));
  const tripLine = $derived(tripsLine(logTrips(), tripsState.files.filter(isEmptyTrip).length));
  const overdue = $derived(overdueBadge());
  /** The two lines under « Entretien »: the most overdue piece in red, then what comes up soon. */
  const upkeepText = $derived(upkeepLines(maintenanceSections(), (id) => gear.pieces.find((g) => g.id === id)?.name ?? ''));
  const equipmentLine = $derived(
    gear.ready && visibleGear().length ? `${t('gear.inventory.pieces', { n: visibleGear().length })} · ${t('gear.inventory.kitCount', { n: gear.kits.length })}` : t('gear.profile.noPiece'),
  );

  /**
   * Tablet in landscape and desktop: the home page is the list beside a page, « Équipement », its first row, by default (26 November
   * 2026). Not while the encrypted data's key is missing: the home page is then the locked « Mon profil » (task 2026-12-05-500).
   */
  function showDefaultPane() {
    // Only while the home page is still the one shown: a page opened over it at start (a notification) stays.
    if (profileWide() && !accountLock.locked && f7router?.currentRoute?.path === '/profile') f7router.navigate('/profile/gear/', { reloadCurrent: true, animate: false });
  }

  // The key arrived while the locked page showed on a wide screen: the panes come back.
  let wasLocked = accountLock.locked;
  $effect(() => {
    const locked = accountLock.locked;
    if (wasLocked && !locked) untrack(showDefaultPane);
    wasLocked = locked;
  });
</script>

{#snippet body()}
  {#if !banded}
    <div class="bc-profile--hero">
      <span class="bc-profile--initial" aria-hidden="true">{initial}</span>
      <span class="bc-profile--who">
        <span class="bc-profile--name">{name}</span>
        <span class="bc-profile--line">{divesLine}</span>
        <BenthicPlusChip onLight />
      </span>
    </div>
  {/if}

  <a href="/profile/emergency" class="bc-profile--emergency">
    <span class="bc-profile--emergency-icon"><Icon name="asterisk" size={22} weight={1.8} /></span>
    <span class="bc-profile--texts">
      <span class="bc-profile--emergency-label">{t('emergency.entry')}</span>
      <span class="bc-profile--emergency-text">{t('emergency.entryText')}</span>
    </span>
    <span class="bc-profile--chevron"><Icon name="chevron" size={20} /></span>
  </a>

  <h2 class="bc-profile--section">{t('gear.profile.keep')}</h2>
  <div class="bc-profile--list">
    <a href="/profile/gear/" class="bc-profile--row">
      <span class="bc-profile--tile bc-profile--tile-blue"><Icon name="briefcase" size={22} weight={1.8} /></span>
      <span class="bc-profile--texts">
        <span class="bc-profile--label">{t('gear.profile.equipment')}</span>
        <span class="bc-profile--supporting">{equipmentLine}</span>
      </span>
      <span class="bc-profile--chevron"><Icon name="chevron" size={20} /></span>
    </a>
    {#if hasActiveMaintenance()}
      <a href="/profile/maintenance/" class="bc-profile--row">
        <span class="bc-profile--tile bc-profile--tile-amber"><Icon name="wrench" size={22} weight={1.8} /></span>
        <span class="bc-profile--texts">
          <span class="bc-profile--label">{t('maintenance.entry')}</span>
          {#if upkeepText.late}<span class="bc-profile--supporting bc-profile--late">{upkeepText.late}</span>{/if}
          {#if upkeepText.soon}<span class="bc-profile--supporting">{upkeepText.soon}</span>{/if}
        </span>
        {#if overdue > 0}<span class="bc-profile--badge" role="status" aria-label={t('maintenance.badge', { n: overdue })}>{overdue}</span>{/if}
        <span class="bc-profile--chevron"><Icon name="chevron" size={20} /></span>
      </a>
    {/if}
    <a href="/profile/trips/" class="bc-profile--row bc-profile--trips">
      <span class="bc-profile--tile bc-profile--tile-teal"><Icon name="suitcase" size={22} weight={1.8} /></span>
      <span class="bc-profile--texts">
        <span class="bc-profile--label">{t('trips.entry')}</span>
        <span class="bc-profile--supporting">{tripLine}</span>
      </span>
      <span class="bc-profile--chevron"><Icon name="chevron" size={20} /></span>
    </a>
    <!-- « Espèces observées » (task 2026-12-22-653): Benthic+ only. -->
    {#if speciesPlus()}
      <a href="/profile/species/" class="bc-profile--row bc-profile--species">
        <span class="bc-profile--tile bc-profile--tile-green"><Icon name="leaf" size={22} weight={1.8} /></span>
        <span class="bc-profile--texts">
          <span class="bc-profile--label">{t('species.entry')}</span>
          <span class="bc-profile--supporting">{speciesProfileLine()}</span>
        </span>
        <span class="bc-profile--chevron"><Icon name="chevron" size={20} /></span>
      </a>
    {/if}
    <a href="/profile/certs/" class="bc-profile--row">
      <span class="bc-profile--tile bc-profile--tile-violet"><Icon name="idCard" size={22} weight={1.8} /></span>
      <span class="bc-profile--texts">
        <span class="bc-profile--label">{t('gear.profile.certifications')}</span>
        <span class="bc-profile--supporting">{certsLine}</span>
      </span>
      <span class="bc-profile--chevron"><Icon name="chevron" size={20} /></span>
    </a>
    <a href="/profile/info" class="bc-profile--row">
      <span class="bc-profile--tile bc-profile--tile-red"><Icon name={theme.ios ? "heart" : "heartCross"} size={22} weight={1.8} /></span>
      <span class="bc-profile--texts">
        <span class="bc-profile--label">{t('gear.profile.information')}</span>
        <span class="bc-profile--supporting">{t('gear.profile.informationLine')}</span>
        <span class="bc-profile--encrypted"><Icon name="lock" size={14} />{t('gear.profile.encrypted')}</span>
      </span>
      <span class="bc-profile--chevron"><Icon name="chevron" size={20} /></span>
    </a>
  </div>
{/snippet}

<Page class="bc-profile {banded ? 'bc-profile--banded' : ''}" onPageBeforeIn={() => (loadInventory(), loadProfile(), loadTrips().catch((e) => console.error('Reading the trips', e)), speciesPlus() && ensureSpecies())} onPageAfterIn={showDefaultPane}>
  <!-- A top-level destination: no back arrow. -->
  <Navbar class={banded ? 'bc-band-bar bc-band-titled bc-band-hero' : ''} title={t('gear.profile.home')}>
    {#if banded}<NavRight><AccountAvatar /></NavRight>{/if}
  </Navbar>
  <!-- While this device has no data key, the locked « Mon profil » on every layout (tasks 2026-12-01-467 and 2026-12-05-500). -->
  {#if accountLock.locked}
    <LockedProfile />
  {:else if profileWide()}
    <ProfileFrame section="gear" list="gear" bar="none" />
  {:else if banded}
    <BandBackdrop short hero />
    <SectionBand bare class="bc-profile--band">
      <p class="bc-profile--band-name">{name}</p>
      <p class="bc-profile--band-line bc-value">{divesLine}<BenthicPlusChip onBand star /></p>
    </SectionBand>
    <div class="bc-profile--content">{@render body()}</div>
  {:else}
    {@render body()}
  {/if}
</Page>

<style>
  @layer bc.components {
    /* « Fiche d’urgence » (task 2026-12-23-660, profil-accueil-android): a pale pink card, the title red, a white asterisk in a
       red disc, the line in the secondary ink. */
    .bc-profile--emergency {
      margin: 12px 16px 0;
      min-height: 72px;
      padding: 12px 16px;
      box-sizing: border-box;
      border-radius: 20px;
      background: var(--bc-emergency-container);
      color: var(--bc-text);
      display: flex;
      align-items: center;
      gap: 16px;
      text-decoration: none;
    }

    .bc-profile--emergency-icon {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 20px;
      background: var(--bc-emergency);
      color: var(--bc-on-emergency);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-profile--emergency-label {
      display: block;
      font-size: 17px;
      line-height: normal;
      font-weight: 600;
      color: var(--bc-emergency-title);
    }

    .bc-profile--emergency-text {
      display: block;
      font-size: 13px;
      line-height: normal;
      color: var(--bc-text-2);
    }

    /* Fluid layout: the content keeps a readable width on a tablet. With the blue header (Android), only the content under
       it: the band spans the page. */
    :global(.bc-profile:not(.bc-profile--banded) .page-content),
    .bc-profile--content {
      padding-inline: max(0px, calc((100% - 720px) / 2));
    }

    /* Android's header (profil-accueil-android): 4 dp under the bar, 20 dp from the edge, the name 20/26, 6 dp, the dives
       line 14/20 beside the chip, then 52 dp of blue down to the wave's bottom. The emergency card 8 dp under the wave. */
    :global(.bc-profile .bc-section-band--band.bc-profile--band) {
      padding: 4px max(20px, calc((100% - 720px) / 2 + 20px)) 52px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
    }

    .bc-profile--content .bc-profile--emergency {
      margin-top: 8px;
    }

    .bc-profile--band-name {
      position: relative;
      max-width: 100%;
      margin: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 20px;
      line-height: 26px;
      font-weight: 500;
      color: var(--bc-on-band);
    }

    .bc-profile--band-line {
      position: relative;
      margin: 0;
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-on-band-2);
    }

    .bc-profile--hero {
      margin: 8px 16px 0;
      padding: 16px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      background: var(--bc-surface);
    }

    .bc-profile--initial {
      flex: none;
      width: 56px;
      height: 56px;
      border-radius: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-nav-avatar-ink);
      color: #FFFFFF;
      font-size: 24px;
      font-weight: 600;
    }

    .bc-profile--who {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    .bc-profile--name {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 20px;
      line-height: 26px;
      font-weight: 500;
    }

    .bc-profile--line {
      font-size: 14px;
      color: var(--bc-text-2);
    }

    .bc-profile--section {
      margin: 20px 32px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-profile--list {
      margin: 0 16px;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
    }

    .bc-profile--row {
      box-sizing: border-box;
      min-height: 72px;
      padding: 10px 16px;
      display: flex;
      align-items: center;
      gap: 16px;
      color: var(--bc-text);
      text-decoration: none;
      & + .bc-profile--row {
        border-top: 1px solid var(--bc-separator);
      }
    }

    .bc-profile--tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--bc-text);
    }

    .bc-profile--tile-blue {
      background: var(--bc-release-tile);
    }

    .bc-profile--tile-amber {
      background: var(--bc-maintenance);
      color: var(--bc-maintenance-icon);
    }

    .bc-profile--badge {
      flex: none;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      box-sizing: border-box;
      border-radius: 11px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-alarm);
      color: #FFFFFF;
      font-size: 13px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-profile--tile-violet {
      background: var(--bc-tile-violet);
    }

    .bc-profile--tile-teal {
      background: var(--bc-tile-teal);
      color: var(--bc-tile-teal-icon);
    }

    .bc-profile--tile-green {
      background: var(--bc-species-tile);
      color: var(--bc-species-tile-icon);
    }

    .bc-profile--tile-red {
      background: var(--bc-error-container);
    }

    .bc-profile--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bc-profile--label {
      font-size: 16px;
      line-height: 21px;
    }

    .bc-profile--supporting {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-profile--late {
      color: var(--bc-alarm);
    }

    .bc-profile--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-profile--encrypted {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }
  }
</style>