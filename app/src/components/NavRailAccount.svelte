<script>
  // @ts-check
  // iPad sidebar: the account row at the bottom, above Réglages and À propos (task 2026-11-30-463; docs/mockups/
  // tablette-carnet.dc.html and the other iPad screens of the Tablette canvas). The account's initial in a 32 pt disc, the
  // diver's one name (lib/diver-name.svelte.js; the e-mail when there is none) cut with an ellipsis, and under it the sync state (« Synchronisé il y a 2 min »). It opens the account popover
  // (AccountSheet.svelte), whose arrow points at this row.
  import Icon from './Icon.svelte';
  import { benthicPlusAccount, benthicPlusSubscriber } from '../lib/benthic-plus-state.svelte.js';
  import { logbook, syncFlavour } from '../lib/logbook.svelte.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { accountEmail, sheetVariant } from '../lib/account-sheet.js';
  import { diverName } from '../lib/diver-name.svelte.js';
  import { isRelease } from '../lib/edition.js';
  import { formatShortAgo } from '../lib/format.js';
  import { useClock } from '../lib/clock.svelte.js';
  import { t } from '../lib/i18n.js';
  import { choiceWaiting, joinWaiting } from '../lib/account-sync-flows.svelte.js';

  const email = $derived(accountEmail(benthicPlusAccount, logbook));
  const free = $derived(sheetVariant({ release: isRelease, subscriber: benthicPlusSubscriber(), email: logbook.email }) === 'free');
  const who = $derived((benthicPlusAccount.signedIn ? diverName() : '') || email);
  const initial = $derived(free ? '' : who.trim().charAt(0).toLocaleUpperCase());
  const name = $derived(free ? t('account.free.deviceIpad') : who || t('menu.noAccount'));

  // « il y a N min » moves on while it is shown (lib/clock.svelte.js).
  const clock = useClock();

  /** The second line: the sync state in a few words, or the number of dives of a logbook kept on this iPad. */
  const line = $derived.by(() => {
    // « Jumeler cet appareil » waits (1 December 2026): the popover's sync line opens it.
    if (!free && joinWaiting()) return t('accountSync.join.waiting');
    // « Données d’un autre compte » waits for a choice (task 2026-12-06-520): the popover's sync line has « Choisir ».
    if (!free && choiceWaiting()) return t('accountSync.different.paused');
    if (free || logbook.sync === 'local') return t('logbook.count', { n: logbook.dives.length });
    if (logbook.loading || logbook.error) return '';
    if (logbook.sync === 'syncing') return t(`sync.syncing${syncFlavour()}`);
    if (logbook.pending > 0) return t('nav.pendingChanges', { n: logbook.pending });
    if (logbook.sync === 'offline') return t('sync.offline');
    if (logbook.lastSync) return t('sync.syncedAgo', { ago: formatShortAgo(logbook.lastSync, clock.now) });
    return t(logbook.mode === 'git' ? (logbook.benthicPlus ? 'menu.serverDives' : 'menu.gitDives') : 'menu.cloudDives', { n: logbook.dives.length });
  });
  const waiting = $derived(!free && (logbook.pending > 0 || joinWaiting() || choiceWaiting()));
  const label = $derived(free ? t('nav.accountLabelFree') : t('nav.accountLabel', { name: who || t('menu.noAccount') }));
  // Lit while the popover is open, or while the Account page shows (alpha « Gérer le compte »).
  const current = $derived(navigation.accountOpen || (navigation.section === 'account' && !navigation.page));
</script>

<button
  type="button"
  class="bc-nav-rail-account"
  class:bc-nav-rail-account--current={current}
  aria-label={label}
  aria-haspopup="dialog"
  aria-expanded={navigation.accountOpen}
  onclick={() => (navigation.accountOpen = true)}
>
  <span class="bc-nav-rail-account--initial" aria-hidden="true">
    {#if initial}{initial}{:else}<Icon name="account" size={20} weight={2} />{/if}
  </span>
  <span class="bc-nav-rail-account--texts" aria-hidden="true">
    <span class="bc-nav-rail-account--name">{name}</span>
    {#if line}<span class="bc-nav-rail-account--line" class:bc-nav-rail-account--waiting={waiting}>{line}</span>{/if}
  </span>
</button>

<style>
  @layer bc.components {
    .bc-nav-rail-account {
      flex: none;
      box-sizing: border-box;
      width: 100%;
      min-height: 52px;
      padding: 6px 10px;
      border: none;
      border-radius: 10px;
      background: none;
      color: var(--bc-text);
      font: inherit;
      text-align: start;
      display: flex;
      align-items: center;
      gap: 10px;
      cursor: pointer;

      &:focus-visible {
        outline: 2px solid var(--bc-secondary);
        outline-offset: -2px;
      }
    }

    .bc-nav-rail-account--current {
      background: var(--bc-tint);
    }

    .bc-nav-rail-account--initial {
      flex: none;
      width: 32px;
      height: 32px;
      border-radius: 16px;
      background: var(--bc-nav-avatar-ink);
      color: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      font-weight: 600;
    }

    .bc-nav-rail-account--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-nav-rail-account--name,
    .bc-nav-rail-account--line {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bc-nav-rail-account--name {
      font-size: 15px;
      line-height: 20px;
      font-weight: 600;
    }

    .bc-nav-rail-account--line {
      font-size: 12px;
      line-height: 16px;
      color: var(--bc-text-2);
    }

    .bc-nav-rail-account--waiting {
      color: var(--bc-pending);
    }
  }
</style>
