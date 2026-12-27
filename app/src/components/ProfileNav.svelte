<script>
  // @ts-check
  // The left pane of The Profil section on a wide screen (tasks 2026-11-18-275 and 277): the diver
  // (avatar, name, Benthic+ chip) and the four entries; the chosen one is lit. iPad (task 2026-12-07-530, tablette-profil-*):
  // the iOS list, a large « Profil », the diver's card without the chip, no section heading, plain icons and the chosen row
  // filled.
  import Icon from './Icon.svelte';
  import BenthicPlusChip from './BenthicPlusChip.svelte';
  import { gear, loadInventory, visibleGear, overdueBadge, hasActiveMaintenance, maintenanceSections } from '../lib/inventory.svelte.js';
  import { upkeepLines } from '../lib/upkeep-lines.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { benthicPlusAccount } from '../lib/benthic-plus-state.svelte.js';
  import { onMount } from 'svelte';
  import { diver, loadProfile } from '../lib/profile.svelte.js';
  import { diverName } from '../lib/diver-name.svelte.js';
  import { PROFILE_SECTIONS, showProfilePath, heroOf, readHero } from '../lib/profile-frame.js';
  import { profileWindow, ipad } from '../lib/layout.svelte.js';
  import { t } from '../lib/i18n.js';
  import { documentsLine } from '../lib/documents-text.js';
  import { accountLock } from '../lib/locked-data.svelte.js';
  import LockedLine from './LockedLine.svelte';
  import MenuButton from './MenuButton.svelte';
  import { tripsLine } from '../lib/trip-text.js';
  import { logTrips, loadTrips, tripsState } from '../lib/trips.svelte.js';
  import { isEmptyTrip } from '../lib/trips.js';
  import { ensureSpecies, speciesPlus, speciesProfileLine } from '../lib/species.svelte.js';

  /** @type {{ section: keyof typeof PROFILE_SECTIONS }} */
  let { section } = $props();
  const onIpad = $derived(ipad());

  onMount(() => {
    if (!diver.ready) loadProfile().catch((e) => console.error('Reading the profile', e));
    if (!gear.ready) loadInventory().catch((e) => console.error('Reading the inventory', e));
    if (!tripsState.ready && !profileWindow) loadTrips().catch((e) => console.error('Reading the trips', e));
    if (!profileWindow && speciesPlus()) ensureSpecies();
  });

  // The Mac's profile window does not load the logbook: the main window left the diver's line.
  const hero = $derived(profileWindow ? readHero() : heroOf(logbook, benthicPlusAccount));
  const name = $derived(diverName() || hero.name || t('gear.profile.defaultName'));
  const initial = $derived(name.trim().charAt(0).toLocaleUpperCase());
  const total = $derived(hero.total);
  const since = $derived(hero.since);
  const divesLine = $derived(total ? t('gear.profile.divesSince', { n: total, year: String(since) }) : t('gear.profile.noDive'));
  const overdue = $derived(overdueBadge());
  /** iPad (task 2026-12-27-685, tablette-profil-entretien): one line under « Entretien », the counts of its list (« 1 en retard · 1 bientôt »). */
  const upkeepCounts = $derived.by(() => {
    const { counts } = maintenanceSections();
    return [counts.overdue ? t('maintenance.cardLine.overdue', { n: counts.overdue }) : '', counts.soon ? t('maintenance.cardLine.soon', { n: counts.soon }) : ''].filter(Boolean).join(' · ') || t('maintenance.cardLine.allGood');
  });
  /** The two lines under « Entretien »: the most overdue piece in red, then what comes up soon. */
  const upkeepText = $derived(upkeepLines(maintenanceSections(), (id) => gear.pieces.find((g) => g.id === id)?.name ?? ''));
  /** @type {Record<string, string>} */
  const lines = $derived({
    gear: gear.ready && visibleGear().length ? `${t('gear.inventory.pieces', { n: visibleGear().length })} · ${t('gear.inventory.kitCount', { n: gear.kits.length })}` : t('gear.profile.noPiece'),
    maintenance: onIpad ? upkeepCounts : '',
    trips: profileWindow ? '' : tripsLine(logTrips(), tripsState.files.filter(isEmptyTrip).length),
    species: profileWindow || !speciesPlus() ? '' : speciesProfileLine(),
    certs: accountLock.locked ? '' : documentsLine(diver.certs),
    info: accountLock.locked ? '' : t('gear.profile.informationLineShort'),
  });
  const entries = /** @type {const} */ ([
    { id: 'gear', icon: 'briefcase', tone: 'blue', label: 'gear.profile.equipment' },
    { id: 'maintenance', icon: 'wrench', tone: 'amber', label: 'maintenance.entry' },
    { id: 'trips', icon: 'suitcase', tone: 'teal', label: 'trips.entry' },
    // « Espèces observées » (task 2026-12-22-653): Benthic+ only, under « Voyages ».
    { id: 'species', icon: 'leaf', tone: 'green', label: 'species.entry' },
    { id: 'certs', icon: 'idCard', tone: 'violet', label: 'gear.profile.certifications' },
    { id: 'info', icon: 'heartCross', tone: 'red', label: 'gear.profile.information' },
  ]);
</script>

<nav class="bc-profile-nav" class:bc-profile-nav--ipad={onIpad} aria-label={t('gear.profile.title')}>
  <div class="bc-profile-nav--head">
    <!-- iPad (task 2026-12-01-470): the button of the folded sidebar, before the title. -->
    <MenuButton />
    <h1 class="bc-profile-nav--title">{onIpad ? t('tabs.profile') : t('gear.profile.home')}</h1>
  </div>
  <div class="bc-profile-nav--hero">
    <span class="bc-profile-nav--initial" aria-hidden="true">{initial}</span>
    <span class="bc-profile-nav--who">
      <span class="bc-profile-nav--name">{name}</span>
      <span class="bc-profile-nav--line">{divesLine}</span>
      {#if !onIpad}<BenthicPlusChip onLight />{/if}
    </span>
  </div>
  {#if !onIpad}<h2 class="bc-profile-nav--section">{t('gear.profile.keep')}</h2>{/if}
  <div class="bc-profile-nav--list">
    {#each entries as e (e.id)}
      {#if (e.id !== 'maintenance' || hasActiveMaintenance()) && (e.id !== 'trips' || !profileWindow) && (e.id !== 'species' || (!profileWindow && speciesPlus()))}
        <button type="button" class="bc-profile-nav--row" class:bc-profile-nav--on={section === e.id} aria-current={section === e.id ? 'page' : undefined} onclick={() => showProfilePath(PROFILE_SECTIONS[e.id])}>
          <span class="bc-profile-nav--tile bc-profile-nav--tile-{e.tone}"><Icon name={onIpad && e.id === 'info' ? 'heart' : e.icon} size={22} weight={1.8} /></span>
          <span class="bc-profile-nav--texts">
            <span class="bc-profile-nav--label">{t(e.label)}</span>
            {#if lines[e.id]}<span class="bc-profile-nav--supporting">{lines[e.id]}</span>{/if}
            {#if accountLock.locked && (e.id === 'certs' || e.id === 'info')}<span class="bc-profile-nav--supporting"><LockedLine /></span>{/if}
            {#if e.id === 'maintenance' && !onIpad && upkeepText.late}<span class="bc-profile-nav--supporting bc-profile-nav--late">{upkeepText.late}</span>{/if}
            {#if e.id === 'maintenance' && !onIpad && upkeepText.soon}<span class="bc-profile-nav--supporting">{upkeepText.soon}</span>{/if}
            {#if e.id === 'info' && !accountLock.locked}<span class="bc-profile-nav--encrypted"><Icon name="lock" size={14} />{t('gear.profile.encrypted')}</span>{/if}
          </span>
          {#if e.id === 'maintenance' && !onIpad && overdue > 0}<span class="bc-profile-nav--badge" role="status" aria-label={t('maintenance.badge', { n: overdue })}>{overdue}</span>{/if}
        </button>
      {/if}
    {/each}
  </div>
</nav>

<style>
  @layer bc.components {
    .bc-profile-nav {
      flex: none;
      width: var(--bc-pf-nav);
      box-sizing: border-box;
      height: 100%;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      padding: 0 8px 16px;
      background: var(--bc-background);
      border-right: 1px solid var(--bc-separator);
    }
    /* The title's middle 41 px under the top of the pane, as the Android tablet and desktop boards draw it (task 2026-12-07-530). */
    .bc-profile-nav--head {
      flex: none;
      display: flex;
      align-items: center;
      gap: 8px;
      height: 66px;
      margin-top: 8px;
      padding: 0 12px;
    }
    /* iPad: the sidebar button as a glass circle, as in the bars. */
    .bc-profile-nav--head :global(.bc-sidebar-button) {
      flex: none;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--bc-surface);
      box-shadow: 0 1px 6px rgb(0 0 0 / 0.12);
    }
    .bc-profile-nav--title {
      margin: 0;
      font-size: 22px;
      font-weight: 500;
      line-height: 28px;
    }
    .bc-profile-nav--hero {
      flex: none;
      margin: 0 0 8px;
      padding: 16px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      background: var(--bc-surface);
    }
    .bc-profile-nav--initial {
      flex: none;
      width: 52px;
      height: 52px;
      border-radius: 26px;
      display: grid;
      place-items: center;
      background: var(--bc-nav-avatar-ink);
      color: #FFFFFF;
      font-size: 22px;
      font-weight: 600;
    }
    .bc-profile-nav--who {
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
    }
    .bc-profile-nav--name {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 18px;
      font-weight: 600;
    }
    .bc-profile-nav--line {
      color: var(--bc-text-2);
      font-size: 14px;
    }
    .bc-profile-nav--section {
      margin: 8px 12px 4px;
      color: var(--bc-text-2);
      font-size: 14px;
      font-weight: 600;
    }
    .bc-profile-nav--list {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .bc-profile-nav--row {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 64px;
      padding: 8px 12px;
      border: 0;
      border-radius: 16px;
      background: none;
      color: var(--bc-text);
      text-align: start;
      font: inherit;
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, var(--bc-text) 6%, transparent);
      }
    }
    .bc-profile-nav--on,
    .bc-profile-nav--on:hover {
      background: var(--bc-selected-container);
    }
    .bc-profile-nav--tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: grid;
      place-items: center;
      color: var(--bc-text);
    }
    .bc-profile-nav--tile-blue {
      background: var(--bc-release-tile);
    }
    .bc-profile-nav--tile-amber {
      background: var(--bc-maintenance);
      color: var(--bc-maintenance-icon);
    }
    .bc-profile-nav--tile-teal {
      background: var(--bc-tile-teal);
      color: var(--bc-tile-teal-icon);
    }
    .bc-profile-nav--tile-green {
      background: var(--bc-species-tile);
      color: var(--bc-species-tile-icon);
    }
    .bc-profile-nav--tile-violet {
      background: var(--bc-tile-violet);
    }
    .bc-profile-nav--tile-red {
      background: var(--bc-error-container);
    }
    .bc-profile-nav--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .bc-profile-nav--label {
      font-size: 16px;
      font-weight: 500;
    }
    .bc-profile-nav--supporting.bc-profile-nav--late {
      color: var(--bc-alarm);
    }
    .bc-profile-nav--supporting {
      color: var(--bc-text-2);
      font-size: 14px;
    }
    .bc-profile-nav--badge {
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      box-sizing: border-box;
      border-radius: 11px;
      display: grid;
      place-items: center;
      background: var(--bc-alarm);
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 600;
    }
    /* iPad: the iOS list of tablette-profil-voyage (340 px, 12 px sides, rows 52 px high with 10 px corners). */
    .bc-profile-nav--ipad {
      padding: 0 12px 16px;
      background: var(--bc-ipad-profile-list);
      border-right: 0.5px solid var(--bc-separator);

      .bc-profile-nav--head {
        height: auto;
        margin: 24px 0 12px;
        padding: 0 8px;
      }
      .bc-profile-nav--title {
        font-size: 34px;
        line-height: 41px;
        font-weight: 700;
      }
      .bc-profile-nav--hero {
        margin: 0 0 12px;
        padding: 10px 12px;
        border-radius: 12px;
        gap: 12px;
      }
      .bc-profile-nav--initial {
        width: 44px;
        height: 44px;
        border-radius: 22px;
        font-size: 20px;
      }
      .bc-profile-nav--name {
        font-size: 17px;
      }
      .bc-profile-nav--line,
      .bc-profile-nav--supporting {
        color: var(--bc-ios-secondary-label);
        font-size: 13px;
      }
      .bc-profile-nav--list {
        gap: 2px;
      }
      .bc-profile-nav--row {
        min-height: 52px;
        padding: 6px 12px;
        border-radius: 10px;
        &:hover {
          background: none;
        }
      }
      .bc-profile-nav--tile {
        width: 22px;
        height: 22px;
        border-radius: 0;
        background: none;
        color: var(--bc-secondary);
      }
      .bc-profile-nav--label {
        font-size: 17px;
        font-weight: 400;
      }
      .bc-profile-nav--supporting.bc-profile-nav--late {
        color: var(--bc-late);
      }
      .bc-profile-nav--on,
      .bc-profile-nav--on:hover {
        background: var(--bc-ipad-profile-on);
        color: var(--bc-on-ipad-profile-on);

        .bc-profile-nav--tile {
          color: var(--bc-on-ipad-profile-on);
        }
        .bc-profile-nav--supporting,
        .bc-profile-nav--encrypted {
          color: var(--bc-on-ipad-profile-on-2);
        }
      }
    }
    .bc-profile-nav--encrypted {
      display: flex;
      align-items: center;
      gap: 4px;
      color: var(--bc-text-2);
      font-size: 13px;
    }
  }
</style>
