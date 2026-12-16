<script>
  // @ts-check
  // « Doublons possibles » (docs/mockups/sites-nettoyer-android.dc.html), a screen of « Nettoyer les sites »
  // (task 2026-11-24-395): the possible duplicates in pairs, "These are not duplicates" or "Merge" (one site
  // keeps all the dives; undoable). The sites without a dive have their own screen (SitesUnused.svelte).
  import { Page, Navbar, Link } from 'framework7-svelte';
  import { showSnackbar } from '../lib/snackbar.js';
  import { BenthicCore } from 'benthic-core';
  import { logbook } from '../lib/logbook.svelte.js';
  import { dismissPair, pairKey, possibleDuplicates, restorePair, siteChange } from '../lib/sites.svelte.js';
  import { t } from '../lib/i18n.js';
  import { confirmAction } from '../lib/dialogs.js';
  import { offerUndo } from '../lib/undo.js';
  import { pairsGone, withoutLeaving } from '../lib/site-cleanup.js';
  import Icon from '../components/Icon.svelte';
  import ChoiceRow from '../components/ChoiceRow.svelte';
  import DuplicateStrip from '../components/DuplicateStrip.svelte';

  /** @type {{ f7router: any }} */
  let { f7router } = $props();

  /** @type {{a: import('benthic-core').SiteSummary, b: import('benthic-core').SiteSummary, distanceM: number}[]} */
  let pairs = $state([]);
  let loaded = $state(false);

  /**
   * The pairs listed when a site editor was opened from here, and the site
   * edited. Null otherwise; any other change of the list clears it.
   * @type {{uuid: number, pairs: typeof pairs}|null}
   */
  let editing = null;

  /** The sites the running merges remove: their pairs leave the list as soon as the merge is confirmed. @type {Set<number>} */
  const leaving = new Set();

  /** The newest load: a slower, older one must not put back a pair whose site a merge has just removed. */
  let loading = 0;

  async function load() {
    const mine = ++loading;
    const found = await possibleDuplicates();
    if (mine !== loading) return;
    pairs = withoutLeaving(found, leaving);
    loaded = true;
    const done = editing;
    editing = null;
    if (done) await announceGone(done);
  }

  /** @param {{uuid: number, pairs: typeof pairs}} done */
  async function announceGone(done) {
    if (!pairsGone(done.pairs, pairs, done.uuid).length) return;
    try {
      const site = await BenthicCore.siteQuery({ kind: 'site', uuid: done.uuid });
      showSnackbar(t('sites.editedNoDuplicate', { name: site.name || t('sites.noName') }), { timeout: 4000 });
    } catch (e) {
      console.error('Site edited', e);
    }
  }

  /** @param {import('benthic-core').SiteSummary} s */
  function edit(s) {
    editing = { uuid: s.uuid, pairs: [...pairs] };
    f7router.navigate(`/sites/${s.uuid}/edit`);
  }

  $effect(() => {
    logbook.sitesVersion;
    load();
  });

  /** @param {import('benthic-core').SiteSummary} s */
  const describe = (s) =>
    [s.dives ? t('sites.diveCount', { n: s.dives }) : t('sites.noDive'), s.country || t('sites.noCountry'), s.hasLocation ? t('sites.withPosition') : t('sites.withoutPosition')].join(', ');

  /** @param {(typeof pairs)[number]} pair */
  const reason = (pair) =>
    pair.a.name.toLocaleLowerCase() === pair.b.name.toLocaleLowerCase()
      ? pair.distanceM >= 0
        ? t('sites.sameNameAt', { n: pair.distanceM })
        : t('sites.sameName')
      : t('sites.samePlace');

  /**
   * The two sites of a pair, the one kept by default first: more dives, then
   * a position.
   * @param {(typeof pairs)[number]} pair
   */
  const ordered = (pair) =>
    pair.b.dives > pair.a.dives || (pair.b.dives === pair.a.dives && pair.b.hasLocation && !pair.a.hasLocation)
      ? [pair.b, pair.a]
      : [pair.a, pair.b];

  /** The site chosen to keep, by pair key; the first of `ordered` otherwise. */
  /** @type {Record<string, number>} */
  let kept = $state({});

  /** @param {(typeof pairs)[number]} pair */
  function merge(pair) {
    editing = null;
    const [first, second] = ordered(pair);
    const key = pairKey(pair.a.uuid, pair.b.uuid);
    const [keep, other] = (kept[key] ?? first.uuid) === first.uuid ? [first, second] : [second, first];
    confirmAction({
      title: t('sites.mergeTitle'),
      text: t('sites.mergeText', { keep: keep.name || t('sites.noName'), other: other.name || t('sites.noName') }),
      action: t('sites.merge'),
      onConfirm: async () => {
        leaving.add(other.uuid);
        pairs = withoutLeaving(pairs, leaving);
        try {
          await siteChange({ action: 'merge', uuid: keep.uuid, other: other.uuid });
          offerSiteUndo();
        } catch (e) {
          // A site that is gone already (a list a merge made out of date) is not an error to report: the list is reloaded.
          if (String(/** @type {any} */ (e)?.message ?? e).includes('NOT_FOUND')) console.info('Merge sites: a site is gone', e);
          else console.error('Merge sites', e);
          showSnackbar(t('edit.failed'));
          leaving.delete(other.uuid);
          await load(); // the pair is back
        } finally {
          leaving.delete(other.uuid);
        }
      },
    });
  }

  /** @param {(typeof pairs)[number]} pair */
  function notDuplicates(pair) {
    editing = null;
    dismissPair(pair.a, pair.b);
    showSnackbar(t('sites.notDuplicatesDone', { a: pair.a.name || t('sites.noName'), b: pair.b.name || t('sites.noName') }), {
      action: t('edit.undo'),
      timeout: 6000,
      onAction: () => restorePair(pair.a, pair.b),
    });
  }

  function offerSiteUndo() {
    offerUndo(t('sites.done'));
  }
</script>

<Page class="bc-sites-cleanup">
  <Navbar title={t('sites.duplicatesTitle')}>
    {#snippet left()}
      <Link back iconOnly><i class="icon icon-back"></i><span class="bc-sr-only">{t('common.back')}</span></Link>
    {/snippet}
  </Navbar>

  <p class="bc-intro">{t('sites.cleanupIntro')}</p>
  {#if loaded && !pairs.length}<p class="bc-intro" role="status">{t('desktopSites.noDuplicates')}</p>{/if}

  <!-- One surface per possible duplicate: the site kept is chosen with a tinted, checked row (radio buttons on iOS). -->
  {#each pairs as pair (pairKey(pair.a.uuid, pair.b.uuid))}
    {@const key = pairKey(pair.a.uuid, pair.b.uuid)}
    {@const both = ordered(pair)}
    <fieldset class="bc-sites-cleanup--surface">
      <legend class="bc-sites-cleanup--head">
        <span class="bc-sites-cleanup--name">{both[0].name || t('sites.noName')}</span>
        <span class="bc-sites-cleanup--sub">{reason(pair)}</span>
      </legend>
      <!-- Both sites on a map strip, when both have a position (task 2026-11-14-148). -->
      {#if both[0].hasLocation && both[1].hasLocation}
        <div class="bc-sites-cleanup--strip">
          <DuplicateStrip a={both[0]} b={both[1]} kept={kept[key] ?? both[0].uuid} distanceM={pair.distanceM} />
        </div>
      {/if}
      {#each both as s (s.uuid)}
        <div class="bc-sites-cleanup--keep-row">
          <ChoiceRow class="bc-sites-cleanup--keep-pick" name="keep-{key}" selected={(kept[key] ?? both[0].uuid) === s.uuid} onselect={() => (kept[key] = s.uuid)}>
            <span class="bc-sites-cleanup--text"><span class="bc-sites-cleanup--label">{s.name || t('sites.noName')}</span><span class="bc-sites-cleanup--sub">{describe(s)}</span></span>
          </ChoiceRow>
          <button type="button" class="bc-icon-button bc-sites-cleanup--keep-edit" aria-label={t('sites.editSite', { name: s.name || t('sites.noName') })} onclick={() => edit(s)}>
            <Icon name="edit" />
          </button>
        </div>
      {/each}
      <div class="bc-sites-cleanup--actions">
        <button type="button" class="bc-text-button" onclick={() => notDuplicates(pair)}>{t('sites.notDuplicates')}</button>
        <button type="button" class="bc-sites-cleanup--filled" onclick={() => merge(pair)}>{t('sites.merge')}</button>
      </div>
    </fieldset>
  {/each}
</Page>

<style>
  @layer bc.components {
    .bc-sites-cleanup--surface {
      margin: 0 16px 12px;
      padding: 0;
      border: none;
      border-radius: 20px;
      background: var(--bc-surface);
      overflow: hidden;
      min-width: 0;
    }

    /* The map strip spans the card, under the floating header. */
    .bc-sites-cleanup--strip {
      clear: both;
    }

    /* Header of a duplicate group: the site's name, then the reason. */
    .bc-sites-cleanup--head {
      float: left;
      width: 100%;
      box-sizing: border-box;
      padding: 12px 16px 10px;
      display: flex;
      flex-direction: column;

      .bc-sites-cleanup--name {
        font-size: 16px;
        line-height: 24px;
        font-weight: 600;
      }

      + * {
        clear: both;
      }
    }

    .bc-sites-cleanup--sub {
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }


    /* A choice and, apart from it, the button that edits the site. */
    .bc-sites-cleanup--keep-row {
      min-height: 56px;
      box-sizing: border-box;
      padding-right: 4px;
      display: flex;
      align-items: center;
      border-top: 1px solid var(--bc-separator);
    }

    :global(.bc-sites-cleanup--keep-pick) {
      flex: 1;
      width: auto;
      min-width: 0;
      min-height: 56px;
      padding: 8px 16px;
    }

    .bc-sites-cleanup--keep-edit {
      flex: none;
      width: 48px;
    }

    .bc-sites-cleanup--text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .bc-sites-cleanup--label {
      font-size: 16px;
      line-height: 24px;
    }

    .bc-sites-cleanup--actions {
      padding: 10px 16px 12px;
      border-top: 1px solid var(--bc-separator);
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    /* Filled button in ink: "Fusionner", "Supprimer la sélection". */
    .bc-sites-cleanup--filled {
      width: auto;
      height: 40px;
      padding: 0 20px;
      border: none;
      border-radius: 20px;
      background: var(--bc-primary-action);
      color: var(--bc-on-primary-action);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 0.1px;
      cursor: pointer;

      &:disabled {
        opacity: 0.38;
      }
    }
  }
</style>
