<script>
  // @ts-check
  // The content of the maintenance of one piece, shared by its page (pages/ProfilePieceMaintenance.svelte) and the area behind
  // « Noter un entretien » on a tablet or a desktop, so that the dialog opens over this screen. The maintenance of one piece (task 2026-11-18-274, docs/mockups-release/ent-piece-android.dc.html): for each
  // reminder a card with its rule, the progress (« 82 plongées sur 100 », « Échéance : … »), « Noter un entretien »
  // and « Modifier le rappel »; a row to add the next suggested reminder (a second one, such as « Contrôle avant
  // voyage »); then « Historique ». The dives counted are those where the piece is in the equipment.
  // iPad (task 2026-12-27-685, tablette-profil-entretien): the piece's name in large type with « Modifier » at the top right,
  // uppercase group headers, each card with its delay at the top right, the dives and the due date on one line over a thin
  // bar, two buttons sharing the width (filled, tinted), and the history as an iOS grouped list.
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import GearIcon from './GearIcon.svelte';
  import ReadOnlyNotice from './ReadOnlyNotice.svelte';
  import MaintenanceRuleSheet from './MaintenanceRuleSheet.svelte';
  import { desktopApp, ipad } from '../lib/layout.svelte.js';
  import TipBubble from './TipBubble.svelte';
  import { offerTip, featureUsed, onScreen } from '../lib/tips.svelte.js';
  import { startKeyOf } from '../lib/inventory.js';
  import { gear, loadInventory, change, evaluations, figuresOf, suitFigures, diveStartsOf } from '../lib/inventory.svelte.js';
  import { suggestionsFor, leadDays, ownLeadDays, stampOf } from '../lib/maintenance.js';
  import { settings } from '../lib/settings.svelte.js';
  import { ruleText, taskLabel, tagText } from '../lib/maintenance-text.js';
  import { afterReminderSaved } from '../lib/maintenance-notify.js';
  import { formatDate, formatMonthYear, formatNumber, formatHours } from '../lib/format.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { t, tValue } from '../lib/i18n.js';

  /**
   * `id`: the piece; `f7router`: the router that opens « Noter un entretien » (absent when the screen is only shown behind a
   * dialog, which also passes `sheet` false: no rule sheet); `hero`: the phone page (ent-piece-android, astuce-rappel-android):
   * the type, the name and the line in large type above grey section labels, the history in a card. `onedit`: « Modifier »
   * of the iPad's pane (the piece's edit).
   * @type {{ id: string, f7router?: any, sheet?: boolean, hero?: boolean, onedit?: () => void }}
   */
  let { id, f7router, sheet = true, hero = false, onedit } = $props();
  /** The iPad's pane (tablette-profil-entretien). */
  const onIpad = $derived(!hero && ipad());
  /** A suit tied to the logbook's « Combinaison » texts counts the dives of those texts too. @type {{ dives: number, seconds: number }|null} */
  let suitStats = $state(null);
  onMount(async () => {
    await loadInventory();
    const g = gear.pieces.find((x) => x.id === id);
    if (g) suitStats = await suitFigures(g);
  });

  const piece = $derived(gear.pieces.find((g) => g.id === id));
  const all = $derived(evaluations().filter((e) => e.item.gearId === id));
  /** The cards in the order of the tasks: a bottle shows its inspection, then its hydrostatic test. */
  const withRule = $derived(all.filter((e) => e.active).sort((a, b) => ['o2Cells', 'service', 'inspection', 'hydrostatic', 'seals'].indexOf(a.item.task) - ['o2Cells', 'service', 'inspection', 'hydrostatic', 'seals'].indexOf(b.item.task)));
  const figures = $derived(piece ? (suitStats ?? figuresOf(piece)) : { dives: 0, seconds: 0 });
  const isCylinder = $derived(piece?.type === 'cylinder');

  /** The date of a cylinder's hydrostatic test is known to the month (the stamp on the bottle). @param {import('../lib/maintenance.js').Evaluation} e @param {string} iso */
  const dateText = (e, iso) => (e.item.task === 'hydrostatic' ? formatMonthYear(iso) : formatDate(iso));

  /** The button of a card: « Noter l'inspection », « Noter l'épreuve » on a bottle, else « Noter un entretien ». @param {import('../lib/maintenance.js').Evaluation} e */
  const noteLabel = (e) => (e.item.task === 'inspection' && isCylinder ? t('maintenance.piece.noteInspection') : e.item.task === 'hydrostatic' ? t('maintenance.piece.noteHydrostatic') : t('maintenance.piece.note'));

  /** The line under a card's title: the rule, and for a hydrostatic test the stamp of the last one. @param {import('../lib/maintenance.js').Evaluation} e */
  const ruleLine = (e) => (e.item.task === 'hydrostatic' && e.item.lastDoneOn ? t('maintenance.piece.stamped', { rule: ruleText(e.item), stamp: stampOf(e.item.lastDoneOn) }) : ruleText(e.item));

  /** Hours under water since the last service, next to the dive count (« 82 plongées sur 100 · 61 h »). @param {import('../lib/maintenance.js').Evaluation} e */
  function hoursSince(e) {
    const since = new Set(diveStartsOf(e.item.gearId).filter((k) => (e.item.lastDoneOn ? k.slice(0, 10) > e.base : k.slice(0, 10) >= e.base)));
    let seconds = 0;
    for (const d of logbook.dives) if (since.has(startKeyOf(d))) seconds += d.durationSeconds;
    return seconds;
  }

  /** The suggestions of the type that have no reminder yet: the first of them is offered as the next one to add. */
  const free = $derived(suggestionsFor(piece?.type ?? '', piece?.details ?? {}).filter((s) => !all.some((e) => e.item.task === s.task && e.active)));
  const next = $derived(free[0]);

  /** The history of all the piece's reminders, latest first. */
  const history = $derived(
    all
      .flatMap((e) => (e.item.history ?? []).map((h) => ({ ...h, item: e.item })))
      .sort((a, b) => (a.doneOn < b.doneOn ? 1 : a.doneOn > b.doneOn ? -1 : 0)),
  );

  /**
   * The rule sheet's target: an existing reminder, or a suggestion to add.
   * @type {{ item?: import('../lib/maintenance.js').MaintenanceItem, task: import('../lib/maintenance.js').Task, months: number|null, dives: number|null, notifyDays: 14|30|60, warnInDive: boolean }|null}
   */
  let target = $state(null);

  /** @param {import('../lib/maintenance.js').Evaluation} e */
  function editRule(e) {
    target = { item: e.item, task: e.item.task, months: e.item.intervalMonths, dives: e.item.intervalDives, notifyDays: leadDays(e.item, settings.maintenanceLeadDays), warnInDive: e.item.warnInDive };
  }

  /** @param {import('../lib/maintenance.js').Suggestion} s */
  function addRule(s) {
    const existing = all.find((e) => e.item.task === s.task)?.item;
    target = { item: existing, task: s.task, months: s.months ?? null, dives: s.dives ?? null, notifyDays: existing ? leadDays(existing, settings.maintenanceLeadDays) : settings.maintenanceLeadDays, warnInDive: existing?.warnInDive ?? true };
  }

  /** @param {{ months: number|null, dives: number|null, notifyDays: 14|30|60, warnInDive: boolean }} rule */
  async function saveRule(rule) {
    const tg = target;
    if (!tg) return;
    target = null;
    try {
      await change((inv) =>
        inv.saveMaintenance({ id: tg.item?.id, gearId: id, task: tg.task, label: tg.item?.label, intervalMonths: rule.months, intervalDives: rule.dives, notifyDays: ownLeadDays(rule.notifyDays, settings.maintenanceLeadDays), warnInDive: rule.warnInDive }),
      );
      showSnackbar(t('maintenance.ruleSheet.saved'));
      featureUsed('reminder');
      afterReminderSaved();
    } catch (e) {
      showSnackbar(t(/** @type {any} */ (e)?.name === 'ReadOnlyError' ? 'gear.inventory.readOnlyRefused' : 'maintenance.ruleSheet.failed'));
    }
  }

  async function removeRule() {
    const item = target?.item;
    target = null;
    if (!item) return;
    try {
      await change((inv) => inv.removeRule(item.id));
      showSnackbar(t('maintenance.ruleSheet.removed'));
    } catch {
      showSnackbar(t('gear.inventory.readOnlyRefused'));
    }
  }

  /** @param {import('../lib/maintenance.js').Evaluation} e the share of the way to the due point, 0 to 1 */
  function progress(e) {
    if (e.item.intervalDives != null) return Math.min(1, Math.max(0, e.divesSince / e.item.intervalDives));
    if (e.dueDate && e.item.intervalMonths != null) {
      const span = Math.max(1, Math.round((Date.parse(e.dueDate) - Date.parse(e.base)) / 86400000));
      return Math.min(1, Math.max(0, 1 - (e.daysLeft ?? 0) / span));
    }
    return 0;
  }

  /** @param {string} path */
  const go = (path) => f7router?.navigate(path);

  // No reminder yet (task 2026-12-26-680, astuce-rappel-android): the card with « Noter un entretien » and « Ajouter un
  // rappel », and the tip on that button.
  /** @type {HTMLElement|null} */
  let addReminderButton = $state(null);
  $effect(() => {
    const button = addReminderButton;
    if (!button) return;
    const ready = !evaluations().some((e) => e.active);
    const timer = setTimeout(() => onScreen(button) && offerTip('reminder', 'piece', ready), 700);
    return () => clearTimeout(timer);
  });

  /** @param {number} cost */
  const money = (cost) => formatNumber(cost, Number.isInteger(cost) ? 0 : 2);
</script>

<div class="bc-piece-maintenance--body" class:bc-piece-maintenance--ipad={onIpad}>
  <ReadOnlyNotice />

  {#if piece}
    {#if onIpad}
      <div class="bc-piece-maintenance--ipad-head">
        <h2 class="bc-piece-maintenance--ipad-name">{piece.name}</h2>
        <p class="bc-piece-maintenance--ipad-line">{[tValue('gear.inventory.type', piece.type, 'other'), piece.note, figures.dives ? t('gear.inventory.dives', { n: figures.dives }) : ''].filter(Boolean).join(' · ')}</p>
        {#if onedit && !piece.retired}<button type="button" class="bc-piece-maintenance--ipad-edit" onclick={onedit}>{t('gear.piece.edit')}</button>{/if}
      </div>
    {:else if hero}
      <div class="bc-piece-maintenance--hero">
        <span class="bc-piece-maintenance--hero-type" class:bc-piece-maintenance--hero-green={piece.type === 'regulator'}>{tValue('gear.inventory.type', piece.type, 'other')}</span>
        <h2 class="bc-piece-maintenance--hero-name">{piece.name}</h2>
        {#if piece.note || figures.dives}<p class="bc-piece-maintenance--hero-line">{[piece.note, figures.dives ? t('gear.inventory.dives', { n: figures.dives }) : ''].filter(Boolean).join(' · ')}</p>{/if}
      </div>
    {:else}
      <div class="bc-piece-maintenance--head">
        <span class="bc-piece-maintenance--tile"><GearIcon type={piece.type} name={piece.name} size={26} {piece} tile={48} radius={14} /></span>
        <span class="bc-piece-maintenance--who">
          <span class="bc-piece-maintenance--type">{tValue('gear.inventory.type', piece.type, 'other')}</span>
          <span class="bc-piece-maintenance--name">{piece.name}</span>
          <span class="bc-piece-maintenance--line">{[piece.note, figures.dives ? t('gear.inventory.dives', { n: figures.dives }) : ''].filter(Boolean).join(' · ')}</span>
        </span>
      </div>
    {/if}

    <h2 class="bc-piece-maintenance--title" class:bc-piece-maintenance--label={hero || onIpad}>{t('maintenance.piece.cardTitle')}</h2>

    {#each withRule as e (e.item.id)}
      <section class="bc-piece-maintenance--card" aria-label={taskLabel(e.item)}>
        {#if onIpad}
          <div class="bc-piece-maintenance--card-head">
            <span class="bc-piece-maintenance--ipad-texts">
              <span class="bc-piece-maintenance--task">{taskLabel(e.item)}</span>
              <span class="bc-piece-maintenance--rule">{ruleLine(e)}</span>
            </span>
            <span class="bc-piece-maintenance--delay bc-piece-maintenance--delay-{e.status}">{tagText(e)}</span>
          </div>
          <div class="bc-piece-maintenance--ipad-progress">
            <span>{#if e.item.intervalDives != null}{t('maintenance.piece.dives', { n: e.divesSince, done: e.divesSince, total: e.item.intervalDives })}{#if hoursSince(e)} · {formatHours(hoursSince(e))}{/if}{:else if e.item.lastDoneOn}{t('maintenance.piece.last', { date: dateText(e, e.item.lastDoneOn) })}{/if}</span>
            {#if e.dueDate}<span>{t('maintenance.piece.due', { date: dateText(e, e.dueDate) })}</span>{/if}
          </div>
        {:else}
        <div class="bc-piece-maintenance--card-head">
          <span class="bc-piece-maintenance--task">{taskLabel(e.item)}</span>
          <span class="bc-piece-maintenance--tag bc-piece-maintenance--tag-{e.status}">{tagText(e)}</span>
        </div>
        <p class="bc-piece-maintenance--rule">{ruleLine(e)}</p>
        {/if}
        <div class="bc-piece-maintenance--bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress(e) * 100)} aria-label={taskLabel(e.item)}>
          <span class="bc-piece-maintenance--bar-fill bc-piece-maintenance--bar-{e.status}" style:width={`${Math.round(progress(e) * 100)}%`}></span>
        </div>
        {#if !onIpad && e.item.intervalDives != null}
          <p class="bc-piece-maintenance--progress">{t('maintenance.piece.dives', { n: e.divesSince, done: e.divesSince, total: e.item.intervalDives })}{#if hoursSince(e)} · {formatHours(hoursSince(e))}{/if}</p>
        {/if}
        {#if !onIpad && e.item.lastDoneOn}
          <p class="bc-piece-maintenance--progress">{t('maintenance.piece.last', { date: dateText(e, e.item.lastDoneOn) })}</p>
        {/if}
        {#if !onIpad && e.dueDate}
          <p class="bc-piece-maintenance--progress">{t('maintenance.piece.due', { date: dateText(e, e.dueDate) })}</p>
        {/if}
        <div class="bc-piece-maintenance--buttons">
          <button type="button" class="bc-piece-maintenance--filled" disabled={gear.readOnly} onclick={() => go(`/profile/gear/${id}/maintenance/note?item=${e.item.id}`)}>
            {#if !onIpad}<Icon name="check" size={20} />{/if}{noteLabel(e)}
          </button>
          <button type="button" class="bc-piece-maintenance--outlined" disabled={gear.readOnly} onclick={() => editRule(e)}>{t('maintenance.piece.editRule')}</button>
        </div>
      </section>
    {/each}

    {#if !withRule.length}
      <section class="bc-piece-maintenance--card bc-piece-maintenance--empty" aria-label={t('maintenance.piece.title')}>
        <div class="bc-piece-maintenance--empty-head">
          <span class="bc-piece-maintenance--empty-tile"><svg class="bc-piece-maintenance--empty-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.19 8.17 L20.06 7.28 L19.78 6.48 L17.33 8.93 L15.07 6.67 L17.52 4.22 L16.39 3.87 L15.15 3.82 L13.94 4.11 L12.95 4.64 L12.35 5.15 L11.84 5.75 L11.44 6.43 L11.14 7.28 L11.01 8.06 L11.02 8.85 L11.17 9.63 L11.49 10.46 L4.08 17.88 L3.86 18.25 L3.76 18.66 L3.81 19.22 L3.99 19.61 L4.39 20.01 L4.92 20.22 L5.48 20.22 L6.12 19.92 L13.54 12.51 L14.70 12.91 L15.94 12.99 L17.15 12.73 L18.25 12.16 L19.08 11.40 L19.71 10.47 L20.09 9.41Z"></path></svg></span>
          <span class="bc-piece-maintenance--second-texts">
            <span class="bc-piece-maintenance--empty-title">{t('maintenance.piece.title')}</span>
            <span class="bc-piece-maintenance--second-line">{t('maintenance.piece.noReminder')}</span>
          </span>
        </div>
        <div class="bc-piece-maintenance--buttons bc-piece-maintenance--empty-buttons">
          <button type="button" class="bc-piece-maintenance--filled" disabled={gear.readOnly} onclick={() => go(`/profile/gear/${id}/maintenance/note`)}><Icon name="plus" size={18} />{t('maintenance.piece.note')}</button>
          <button type="button" class="bc-piece-maintenance--outlined" disabled={gear.readOnly} bind:this={addReminderButton} onclick={() => addRule(next ?? { task: 'service', months: 24 })}>{t('maintenance.piece.addReminder')}</button>
        </div>
      </section>
      <!-- The arrow 85 px into the bubble on a desktop, 184 px on a tablet (bureau-astuce-rappel, android-tablette-astuce-rappel-paysage). -->
      <TipBubble id="reminder" anchor={addReminderButton} text={t('tips.reminder')} arrowAt={desktopApp ? 85 : 184} />
    {:else if next}
      <div class="bc-piece-maintenance--second">
        <Icon name="clock" size={22} />
        <span class="bc-piece-maintenance--second-texts">
          <span class="bc-piece-maintenance--second-title">{taskLabel({ task: next.task })}</span>
          <span class="bc-piece-maintenance--second-line">{t('maintenance.piece.none')}</span>
        </span>
        <button type="button" class="bc-piece-maintenance--outlined" disabled={gear.readOnly} onclick={() => addRule(next)}>{t('maintenance.piece.add')}</button>
      </div>
    {/if}

    <h2 class="bc-piece-maintenance--title" class:bc-piece-maintenance--label={hero || onIpad}>{t('maintenance.piece.history')}</h2>
    {#if history.length}
      <ul class="bc-piece-maintenance--history" class:bc-piece-maintenance--history-card={hero} class:bc-piece-maintenance--history-grouped={onIpad}>
        {#each history as h (h.id)}
          <li>
            {#if !onIpad}<span class="bc-piece-maintenance--history-icon"><Icon name="check" size={18} /></span>{/if}
            <span class="bc-piece-maintenance--history-texts">
              <span class="bc-piece-maintenance--history-title">{h.kind === 'service' ? taskLabel(h.item) : tValue('maintenance.kind', h.kind, 'other')}</span>
              <span class="bc-piece-maintenance--history-line">
                {[h.item.task === 'hydrostatic' ? formatMonthYear(h.doneOn) : formatDate(h.doneOn), h.item.task === 'hydrostatic' ? t('maintenance.piece.stampedEntry') : '', h.doneBy ? t('maintenance.piece.by', { who: h.doneBy }) : t('maintenance.piece.byYou'), h.cost != null ? money(h.cost) : ''].filter(Boolean).join(' · ')}
              </span>
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="bc-piece-maintenance--none">{t('maintenance.piece.historyEmpty')}</p>
    {/if}

    <p class="bc-piece-maintenance--note" class:bc-piece-maintenance--note-plain={hero || onIpad}>{#if !hero && !onIpad}<Icon name="info" size={18} />{/if}<span>{t('maintenance.piece.countNote')}</span></p>
  {/if}
  <div class="bc-piece-maintenance--bottom"></div>
</div>

{#if sheet}
<MaintenanceRuleSheet
  opened={!!target}
  name={piece?.name ?? ''}
  initial={{ months: target?.months ?? null, dives: target?.dives ?? null, notifyDays: target?.notifyDays ?? settings.maintenanceLeadDays, warnInDive: target?.warnInDive ?? true }}
  removable={!!target?.item && (target.item.intervalMonths != null || target.item.intervalDives != null)}
  onclose={() => (target = null)}
  onsave={saveRule}
  onremove={removeRule}
/>
{/if}

<style>
  @layer bc.components {
    .bc-piece-maintenance--head {
      margin: 8px 16px 0;
      padding: 16px;
      border-radius: 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      background: var(--bc-surface);
    }

    .bc-piece-maintenance--tile {
      flex: none;
      width: 48px;
      height: 48px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bc-release-tile);
    }

    .bc-piece-maintenance--who {
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-piece-maintenance--type,
    .bc-piece-maintenance--line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-piece-maintenance--name {
      font-size: 20px;
      line-height: 26px;
      font-weight: 500;
    }

    .bc-piece-maintenance--title {
      margin: 20px 20px 8px;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
    }

    .bc-piece-maintenance--card,
    .bc-piece-maintenance--second {
      margin: 0 16px 8px;
      padding: 16px;
      border-radius: 20px;
      background: var(--bc-surface);
    }

    .bc-piece-maintenance--card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .bc-piece-maintenance--task {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-piece-maintenance--tag {
      flex: none;
      padding: 2px 10px;
      border-radius: 12px;
      font-size: 13px;
      line-height: 20px;
      font-weight: 500;
      background: var(--bc-surface-2);
    }

    .bc-piece-maintenance--tag-overdue {
      background: var(--bc-alarm-tint);
      color: var(--bc-alarm);
    }

    .bc-piece-maintenance--tag-soon {
      background: var(--bc-pending-container, var(--bc-surface-2));
    }

    .bc-piece-maintenance--rule {
      margin: 4px 0 12px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-piece-maintenance--bar {
      height: 8px;
      border-radius: 4px;
      overflow: hidden;
      background: var(--bc-surface-2);
    }

    .bc-piece-maintenance--bar-fill {
      display: block;
      height: 100%;
      border-radius: 4px;
      background: var(--bc-secondary);
    }

    .bc-piece-maintenance--bar-overdue {
      background: var(--bc-alarm);
    }

    .bc-piece-maintenance--progress {
      margin: 8px 0 0;
      font-size: 14px;
      line-height: 20px;
    }

    .bc-piece-maintenance--buttons {
      margin-top: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .bc-piece-maintenance--filled,
    .bc-piece-maintenance--outlined {
      width: auto;
      height: 40px;
      padding: 0 20px;
      border-radius: 20px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font: inherit;
      font-size: 14px;
      font-weight: 500;
    }

    .bc-piece-maintenance--filled {
      padding: 0 20px 0 14px;
      border: none;
      background: var(--bc-secondary);
      color: var(--bc-on-secondary);
    }

    .bc-piece-maintenance--outlined {
      border: var(--bc-outline-width) solid var(--bc-outline);
      background: none;
      color: var(--bc-secondary);
    }

    .bc-piece-maintenance--filled:disabled,
    .bc-piece-maintenance--outlined:disabled {
      opacity: 0.38;
    }

    .bc-piece-maintenance--second {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-piece-maintenance--second-texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-piece-maintenance--second-title {
      font-size: 16px;
      line-height: 22px;
      font-weight: 500;
    }

    .bc-piece-maintenance--second-line {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-piece-maintenance--empty-head {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-piece-maintenance--empty-tile {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 14px;
      display: grid;
      place-items: center;
      background: var(--bc-surface-2);
    }

    .bc-piece-maintenance--empty-icon {
      fill: none;
      stroke: var(--bc-text-2);
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The mock-up keeps both buttons on one line: narrower paddings, the outlined one in ink. */
    .bc-piece-maintenance--empty-buttons {
      flex-wrap: nowrap;

      .bc-piece-maintenance--filled {
        padding: 0 16px 0 12px;
        gap: 6px;
      }

      .bc-piece-maintenance--outlined {
        padding: 0 16px;
        color: var(--bc-text);
      }
    }

    .bc-piece-maintenance--empty-title {
      font-size: 16px;
      line-height: 22px;
      font-weight: 600;
    }

    .bc-piece-maintenance--history {
      margin: 0 16px;
      padding: 0;
      list-style: none;

      li {
        min-height: 56px;
        display: flex;
        align-items: center;
        gap: 12px;
      }
    }

    .bc-piece-maintenance--history-icon {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    .bc-piece-maintenance--history-texts {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .bc-piece-maintenance--history-title {
      font-size: 16px;
      line-height: 22px;
    }

    .bc-piece-maintenance--history-line,
    .bc-piece-maintenance--none {
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    .bc-piece-maintenance--none {
      margin: 0 20px;
    }

    .bc-piece-maintenance--note {
      margin: 16px 20px 0;
      display: flex;
      gap: 8px;
      font-size: 13px;
      line-height: 18px;
      color: var(--bc-text-2);
    }

    /* The phone page (ent-piece-android): the type over the name in large type, grey section labels, the history in a card. */
    .bc-piece-maintenance--hero {
      padding: 0 20px;
      display: flex;
      flex-direction: column;
    }

    .bc-piece-maintenance--hero-type {
      font-size: 13px;
      line-height: 18px;
      font-weight: 600;
      color: var(--bc-secondary);
    }

    .bc-piece-maintenance--hero-green {
      color: var(--bc-piece-type-green);
    }

    .bc-piece-maintenance--hero-name {
      margin: 2px 0 0;
      font-size: 28px;
      line-height: 36px;
      font-weight: 500;
    }

    .bc-piece-maintenance--hero-line {
      margin: 2px 0 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-piece-maintenance--title.bc-piece-maintenance--label {
      margin: 20px 32px 8px;
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
      color: var(--bc-text-2);
    }

    .bc-piece-maintenance--history.bc-piece-maintenance--history-card {
      border-radius: 20px;
      overflow: hidden;
      background: var(--bc-surface);

      li {
        min-height: 64px;
        padding: 8px 16px;
        box-sizing: border-box;
        gap: 16px;
      }

      li + li {
        position: relative;
      }

      li + li::before {
        content: '';
        position: absolute;
        top: 0;
        left: 54px;
        right: 0;
        height: 1px;
        background: var(--bc-separator);
      }
    }

    .bc-piece-maintenance--note.bc-piece-maintenance--note-plain {
      margin: 12px 32px 0;
    }

    .bc-piece-maintenance--bottom {
      height: 48px;
    }

    /* iPad (tablette-profil-entretien): the iOS grouped style, white cards with 10 pt corners 16 pt from the sides. */
    .bc-piece-maintenance--ipad {
      .bc-piece-maintenance--ipad-head {
        position: relative;
        /* 44 pt from the top of the screen, the status bar's 24 pt included (the frame starts under it). */
        padding: 20px 24px 0;
      }
      .bc-piece-maintenance--ipad-name {
        margin: 0;
        padding-inline-end: 96px;
        font-size: 28px;
        line-height: 34px;
        font-weight: 700;
      }
      .bc-piece-maintenance--ipad-line {
        margin: 4px 0 0;
        font-size: 15px;
        line-height: 20px;
        color: var(--bc-ios-secondary-label);
      }
      .bc-piece-maintenance--ipad-edit {
        position: absolute;
        top: 20px;
        right: 24px;
        width: auto;
        padding: 0;
        border: 0;
        background: none;
        color: var(--bc-secondary);
        font: inherit;
        font-size: 17px;
        line-height: 22px;
        cursor: pointer;
      }
      .bc-piece-maintenance--title.bc-piece-maintenance--label {
        margin: 22px 16px 6px;
        font-size: 13px;
        line-height: 18px;
        font-weight: 400;
        text-transform: uppercase;
        color: var(--bc-ios-secondary-label);
      }
      .bc-piece-maintenance--card,
      .bc-piece-maintenance--second {
        padding: 14px 16px;
        border-radius: 10px;
      }
      .bc-piece-maintenance--card-head {
        align-items: flex-start;
        gap: 12px;
      }
      .bc-piece-maintenance--ipad-texts {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .bc-piece-maintenance--task {
        font-size: 17px;
        line-height: 22px;
      }
      .bc-piece-maintenance--rule {
        margin: 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--bc-ios-secondary-label);
      }
      .bc-piece-maintenance--delay {
        flex: none;
        font-size: 15px;
        font-weight: 600;
        white-space: nowrap;
        color: var(--bc-ios-secondary-label);
      }
      .bc-piece-maintenance--delay-soon {
        color: var(--bc-ipad-upkeep-soon);
      }
      .bc-piece-maintenance--delay-overdue {
        color: var(--bc-late);
      }
      .bc-piece-maintenance--ipad-progress {
        margin: 14px 0 6px;
        display: flex;
        justify-content: space-between;
        gap: 12px;
        font-size: 13px;
        color: var(--bc-ios-secondary-label);
      }
      .bc-piece-maintenance--bar {
        height: 6px;
        border-radius: 3px;
        background: var(--bc-ipad-upkeep-track);
      }
      .bc-piece-maintenance--bar-fill {
        border-radius: 3px;
      }
      .bc-piece-maintenance--bar-soon {
        background: var(--bc-ipad-upkeep-soon-bar);
      }
      .bc-piece-maintenance--bar-overdue {
        background: var(--bc-late);
      }
      .bc-piece-maintenance--buttons {
        flex-wrap: nowrap;
        gap: 10px;
      }
      .bc-piece-maintenance--buttons .bc-piece-maintenance--filled,
      .bc-piece-maintenance--buttons .bc-piece-maintenance--outlined {
        flex: 1;
        height: 44px;
        padding: 0 12px;
        border: 0;
        border-radius: 12px;
        justify-content: center;
        font-size: 17px;
        font-weight: 600;
      }
      .bc-piece-maintenance--buttons .bc-piece-maintenance--outlined {
        background: var(--bc-ipad-upkeep-tinted);
        color: var(--bc-secondary);
      }
      .bc-piece-maintenance--history-grouped {
        border-radius: 10px;
        overflow: hidden;
        background: var(--bc-surface);

        li {
          position: relative;
          min-height: 0;
          padding: 10px 16px;
        }
        li + li::before {
          content: '';
          position: absolute;
          top: 0;
          left: 16px;
          right: 0;
          height: 0.5px;
          background: var(--bc-ipad-upkeep-divider);
        }
      }
      .bc-piece-maintenance--history-texts {
        gap: 1px;
      }
      .bc-piece-maintenance--history-title {
        font-size: 17px;
        line-height: 22px;
      }
      .bc-piece-maintenance--history-line,
      .bc-piece-maintenance--none,
      .bc-piece-maintenance--note {
        color: var(--bc-ios-secondary-label);
      }
      .bc-piece-maintenance--none {
        margin: 0 32px;
      }
      .bc-piece-maintenance--note.bc-piece-maintenance--note-plain {
        margin: 8px 32px 0;
      }
    }
  }
</style>
