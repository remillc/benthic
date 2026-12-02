<script>
  // @ts-check
  // Tools section (task 2026-11-14-122; docs/ui-specification.md, section 1, "Tools page and
  // gas tools"; docs/mockups/android-outils.dc.html, android-tablette-outils-*.dc.html). The two
  // dive tools are cards that say their state: the planned dives of the logbook, and the wait
  // before flying with the time since the last dive. The three gas tools are rows of one card
  // (task 2026-11-14-128).
  // On a tablet the page takes the width, the two cards side by side, until a tool is chosen (task 2026-11-29-428,
  // docs/mockups/android-tablette-melangeur-paysage.dc.html): the page then becomes the tools list on the left (the open
  // tool highlighted) and the tool on the right, as on the desktop (pages/DesktopTools.svelte), with its components. The
  // tool is the desktop's state (lib/desktop-tools.svelte.js), not a route. The planner opens as a page, as on a phone.
  import { Page, Navbar, NavRight, theme } from 'framework7-svelte';
  import { BenthicCore } from 'benthic-core';
  import MenuButton from '../components/MenuButton.svelte';
  import AccountAvatar from '../components/AccountAvatar.svelte';
  import SectionBand from '../components/SectionBand.svelte';
  import BandBackdrop from '../components/BandBackdrop.svelte';
  import Icon from '../components/Icon.svelte';
  import DesktopEadMod from '../components/DesktopEadMod.svelte';
  import DesktopBestMix from '../components/DesktopBestMix.svelte';
  import DesaturationPanel from '../components/DesaturationPanel.svelte';
  import { t } from '../lib/i18n.js';
  import { logbook } from '../lib/logbook.svelte.js';
  import { settings } from '../lib/settings.svelte.js';
  import { navigation } from '../lib/navigation.svelte.js';
  import { startup } from '../lib/startup.svelte.js';
  import { layout, ipad, ios } from '../lib/layout.svelte.js';
  import { desaturationState } from '../lib/tools-page.js';
  import { DESKTOP_TOOLS, desaturationLine, plansLine } from '../lib/desktop-tools.js';
  import { desktopTools, openTool, resetTools } from '../lib/desktop-tools.svelte.js';
  import { formatHoursMinutes } from '../lib/tools.js';
  import { formatDuration, localNowIso } from '../lib/format.js';

  // The time moves: read the clock again every 30 seconds, and when the app comes back.
  let now = $state(localNowIso());
  $effect(() => {
    const tick = () => (now = localNowIso());
    const timer = setInterval(tick, 30000);
    const back = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
    };
  });

  const desat = $derived(logbook.loading ? null : desaturationState(logbook.dives, settings.flightWait, now));
  /** "55 min", "6 h 10": as the wait before flying is written. @param {number} seconds */
  const spell = (seconds) => (seconds < 3600 ? formatDuration(seconds, 'minutes') : formatHoursMinutes(seconds));
  const wait = $derived(desat?.kind === 'waiting' ? spell(desat.remainingSeconds) : '');
  // The time since surfacing counts whole minutes behind (the wait, rounded up, counts ahead).
  const ago = $derived(desat && desat.sinceSeconds >= 0 ? spell(desat.sinceSeconds - (desat.sinceSeconds % 60)) : '');
  const desatLabel = $derived(desat ? t(`tools.desaturationLabel.${desat.kind}`, { time: wait, ago }) : t('tools.desaturation'));

  /** The planned dives of the logbook; null until read. */
  let plans = $state(/** @type {number|null} */ (null));
  let reading = false;
  /** Asked again while a read was running: read once more after it. */
  let again = false;

  async function readPlans() {
    if (reading) {
      again = true;
      return;
    }
    reading = true;
    do {
      again = false;
      try {
        plans = (await BenthicCore.listPlans()).length;
      } catch {
        plans = null;
      }
    } while (again);
    reading = false;
  }

  // Read again each time the page is shown at the root of its section, and when the logbook
  // changes (a download, a sync, a saved plan).
  $effect(() => {
    void logbook.dives;
    if (logbook.loading || !startup.ready || navigation.section !== 'tools' || !navigation.atRoot) return;
    readPlans();
  });

  const plansText = $derived(plans === null ? '' : plans === 0 ? t('tools.plansNone') : t('tools.plansCount', { n: plans }));

  /** Tablet: a tool chosen in the list, shown in the right pane; the planner is a page of its own. */
  /**
   * iPad (task 2026-12-01-470, tablette-outils): the list and a tool side by side from the start, as the desktop: until a tool is
   * chosen, the pane shows the planner (Christian, 1 December 2026), components/DesktopPlanner.svelte in its iPad reading style
   * (tasks 2026-12-01-474 and 475), on the same route. Android tablets keep the planner as a page of its own (task 2026-11-29-428).
   */
  const paneTool = $derived(desktopTools.tool);
  const open = $derived(layout.split && (desktopTools.chosen || ipad()) && (paneTool !== 'planner' || ipad()));
  const current = $derived(DESKTOP_TOOLS.find((tool) => tool.id === paneTool) ?? DESKTOP_TOOLS[0]);
  const groups = /** @type {const} */ ([
    { id: 'dive', heading: 'desktopTools.groupDive' },
    { id: 'gas', heading: 'tools.groupGas' },
  ]);
  /** The page of the planner, the only tool of the list that is not shown in the pane. */
  const PLANNER_PAGE = '/plans/';
  /** The live line of a tool in the list: as the desktop's. @param {typeof DESKTOP_TOOLS[number]} tool */
  function lineOf(tool) {
    const line = tool.text ? { key: tool.text, params: {} } : tool.id === 'planner' ? plansLine(plans) : desaturationLine(desat, desat?.kind === 'waiting' ? wait : '');
    return line ? t(line.key, line.params) : '';
  }

  /**
   * The system Back and Escape (lib/back-button.js sends « bc-cancel ») close the open tool first: the pane goes away and
   * the list stands alone again, as before a tool was chosen (decided on 29 November 2026).
   * @param {HTMLElement} node
   */
  function closable(node) {
    node.addEventListener('bc-cancel', resetTools);
    return { destroy: () => node.removeEventListener('bc-cancel', resetTools) };
  }

  // The blender is its own chunk, read when first shown (as the desktop's pane).
  let Blender = $state.raw(/** @type {any} */ (null));
  $effect(() => {
    if (open && paneTool === 'blender' && !Blender) import('../components/DesktopBlender.svelte').then((m) => (Blender = m.default));
  });
  // iPad: the planner in the pane, read when first shown, once the first screen is up (lib/startup.svelte.js).
  let PanePlanner = $state.raw(/** @type {any} */ (null));
  $effect(() => {
    if (open && paneTool === 'planner' && startup.ready && !PanePlanner) import('../components/DesktopPlanner.svelte').then((m) => (PanePlanner = m.default));
  });

  /** @type {{ id: 'eadMod'|'bestMix'|'blender', href: string, icon: 'depthGauge'|'bestMix'|'blender', shape: string, name: string, text: string }[]} */
  const gases = $derived([
    { id: 'eadMod', href: '/tools/ead-mod', icon: 'depthGauge', shape: 'square', name: t('tools.eadMod'), text: t('tools.eadModText') },
    { id: 'bestMix', href: '/tools/best-mix', icon: 'bestMix', shape: 'circle', name: t('tools.bestMixTool'), text: t('tools.bestMixText') },
    { id: 'blender', href: '/tools/blender', icon: 'blender', shape: 'leaf', name: t('tools.blender'), text: t('tools.blenderText') },
  ]);
</script>

<Page class="bc-tools{open ? ' bc-tools--split' : ''}" pageContent={false} onPageBeforeIn={() => startup.ready && readPlans()}>
  <!-- iPad (task 2026-12-01-470): the bar over the blue header, which holds the title (SectionBand). -->
  <Navbar large={theme.ios && !ipad()} class={ipad() ? 'bc-band-bar' : theme.ios ? 'bc-ios-bar' : 'bc-band-bar bc-band-titled'} title={t('tools.title')}>
    {#snippet left()}<MenuButton />{/snippet}
    <NavRight><AccountAvatar /></NavRight>
  </Navbar>

  <div class="page-content bc-tools--scroll">
  {#if !theme.ios}<BandBackdrop short />{/if}
  <SectionBand bare={!theme.ios} title={t('tools.title')} summary={t('band.tools')} />
  {#if open}
    <!-- The list of the tablet's split: the desktop's two groups of rows, the open tool highlighted. -->
    <nav class="bc-tools--list" aria-label={t('tools.title')}>
      {#each groups as group (group.id)}
        <h2 class="bc-tools--title">{t(group.heading)}</h2>
        <div class="bc-tools--gases" role="list">
          {#each DESKTOP_TOOLS.filter((tool) => tool.group === group.id) as tool (tool.id)}
            <div role="listitem">
              {#if tool.id === 'planner' && !ipad()}
                <a class="bc-tools--gas" href={PLANNER_PAGE}>
                  <span class="bc-tools--gas-icon bc-tools--plain"><Icon name={tool.icon} /></span>
                  <span class="bc-tools--texts">
                    <span class="bc-tools--card-title">{t(tool.name)}</span>
                    <span class="bc-tools--card-line">{lineOf(tool)}</span>
                  </span>
                  <span class="bc-tools--chevron"><Icon name="chevron" size={20} /></span>
                </a>
              {:else}
                <button
                  type="button"
                  class="bc-tools--gas"
                  class:bc-tools--selected={paneTool === tool.id}
                  data-tool={tool.id}
                  aria-current={paneTool === tool.id ? 'page' : undefined}
                  onclick={() => openTool(tool.id)}
                >
                  <span class="bc-tools--gas-icon bc-tools--plain"><Icon name={tool.icon} /></span>
                  <span class="bc-tools--texts">
                    <span class="bc-tools--card-title">{t(tool.name)}</span>
                    <span class="bc-tools--card-line">{lineOf(tool)}</span>
                  </span>
                  <span class="bc-tools--chevron"><Icon name="chevron" size={20} /></span>
                </button>
              {/if}
            </div>
          {/each}
        </div>
      {/each}
    </nav>
  {:else}
  <div class="bc-tools--content">
    <div class="bc-tools--dive">
      <a class="bc-tools--card" href="/plans/">
        <span class="bc-tools--card-row">
          <span class="bc-tools--card-icon bc-tools--plan-icon"><Icon name="plan" /></span>
          <span class="bc-tools--texts">
            <span class="bc-tools--card-title">{t('tools.planner')}</span>
            <span class="bc-tools--card-line">{plansText}</span>
          </span>
          <span class="bc-tools--chevron"><Icon name="chevron" size={20} /></span>
        </span>
      </a>

      <svelte:element
        this={layout.split ? 'button' : 'a'}
        class="bc-tools--card"
        href={layout.split ? undefined : '/tools/desaturation'}
        type={layout.split ? 'button' : undefined}
        data-tool="desaturation"
        aria-label={desatLabel}
        onclick={layout.split ? () => openTool('desaturation') : undefined}
      >
        <span class="bc-tools--card-row">
          <span class="bc-tools--card-icon bc-tools--desat-icon" class:bc-tools--idle={desat?.kind === 'rest' || desat?.kind === 'empty'}>
            <Icon name="desaturation" />
          </span>
          <span class="bc-tools--texts">
            <span class="bc-tools--card-title">{t('tools.desaturation')}</span>
            <span class="bc-tools--card-line">
              {#if desat?.kind === 'waiting'}
                <span class="bc-tools--flight bc-value">{t('tools.flightIn', { time: wait })}</span>
                · {t('tools.diveAgo', { time: ago })}
              {:else if desat?.kind === 'allowed'}
                {t('tools.flightAllowed')} · {t('tools.diveAgo', { time: ago })}
              {:else if desat?.kind === 'rest'}
                {t('tools.atRest')}
              {:else if desat?.kind === 'empty'}
                {t('tools.noDives')}
              {/if}
            </span>
          </span>
          <span class="bc-tools--chevron"><Icon name="chevron" size={20} /></span>
        </span>
        {#if desat?.kind === 'waiting'}
          <span class="bc-tools--track" aria-hidden="true"><span class="bc-tools--fill" style="width: {(desat.share * 100).toFixed(1)}%"></span></span>
        {/if}
      </svelte:element>
    </div>

    <h2 class="bc-tools--title">{t('tools.groupGas')}</h2>
    <!-- One card, a row per tool, laid out like the Planificateur card (task 2026-11-14-128). -->
    <div class="bc-tools--gases" role="list">
      {#each gases as tool (tool.href)}
        <div role="listitem">
          <!-- A tablet opens the tool in its pane, a phone as a page. -->
          <svelte:element
            this={layout.split ? 'button' : 'a'}
            class="bc-tools--gas"
            href={layout.split ? undefined : tool.href}
            type={layout.split ? 'button' : undefined}
            data-tool={tool.id}
            onclick={layout.split ? () => openTool(tool.id) : undefined}
          >
            <span class="bc-tools--gas-icon bc-tools--{tool.shape}"><Icon name={tool.icon} /></span>
            <span class="bc-tools--texts">
              <span class="bc-tools--card-title">{tool.name}</span>
              <span class="bc-tools--card-line">{tool.text}</span>
            </span>
            <span class="bc-tools--chevron"><Icon name="chevron" size={20} /></span>
          </svelte:element>
        </div>
      {/each}
    </div>
  </div>
  <div class="bc-tools--bottom"></div>
  {/if}
  </div>

  {#if open}
    <!-- The chosen tool, as the desktop's pane (pages/DesktopTools.svelte): its title, then the tool on its own layout. The
         container is the pane itself, so that a tool lays out by the pane's width (@container bc-tool). -->
    <main class="bc-tools--pane" data-bc-scroll aria-label={t(current.name)} use:closable>
      <div class="bc-tools--pane-body" class:bc-tools--pane-planner={paneTool === 'planner'}>
        {#if paneTool !== 'planner'}<h2 class="bc-tools--pane-title">{t(current.name)}</h2>{/if}
        {#if paneTool === 'planner'}
          {#if PanePlanner}<PanePlanner />{/if}
        {:else if paneTool === 'desaturation'}
          <DesaturationPanel tablet />
        {:else if paneTool === 'eadMod'}
          <DesktopEadMod />
        {:else if paneTool === 'bestMix'}
          <DesktopBestMix />
        {:else if Blender}
          <Blender />
        {/if}
      </div>
    </main>
  {/if}
</Page>

<style>
  @layer bc.components {
    .bc-tools--content {
      container-type: inline-size;
    }

    /* The two dive tools: one under the other on a phone, side by side when there is room. */
    .bc-tools--dive {
      margin: 12px 16px 0;
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
    }

    @container (min-width: 600px) {
      .bc-tools--dive {
        grid-template-columns: 1fr 1fr;
      }
    }

    .bc-tools--card {
      display: block;
      padding: 16px;
      border-radius: 28px;
      background: var(--bc-surface);
      color: var(--bc-text);
      text-decoration: none;
    }

    .bc-tools--card-row {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .bc-tools--card-icon {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-tools--plan-icon {
      background: var(--bc-secondary-container);
      color: var(--bc-secondary);
    }

    .bc-tools--desat-icon {
      background: var(--bc-tertiary-container);
      color: var(--bc-tertiary);

      &.bc-tools--idle {
        background: var(--bc-idle-container);
        color: var(--bc-text-2);
      }
    }

    .bc-tools--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .bc-tools--card-title {
      font-size: 16px;
      line-height: 24px;
      font-weight: 600;
    }

    .bc-tools--card-line {
      min-height: 20px;
      font-size: 14px;
      line-height: 20px;
      color: var(--bc-text-2);
    }

    .bc-tools--flight {
      color: var(--bc-tertiary);
      font-weight: 600;
    }

    .bc-tools--chevron {
      flex: none;
      display: flex;
      color: var(--bc-text-2);
    }

    /* The wait before flying: the share of it already behind, under the text (52 dp in). */
    .bc-tools--track {
      display: block;
      margin: 12px 0 0 52px;
      height: 4px;
      border-radius: 2px;
      background: var(--bc-flight-track);
      overflow: hidden;
    }

    .bc-tools--fill {
      display: block;
      height: 100%;
      border-radius: 2px;
      background: var(--bc-tertiary);
    }

    .bc-tools--title {
      margin: 20px 16px 8px 20px;
      font-size: 18px;
      line-height: 24px;
      font-weight: 700;
      color: var(--bc-text);

      /* iPad (tablette-outils; Christian's answer of 2 December 2026): the list's group titles in small grey capitals. */
      :global(html.bc-ipad) .bc-tools--list & {
        margin: 16px 16px 6px 32px;
        font-size: 13px;
        line-height: 18px;
        font-weight: 600;
        letter-spacing: 0.3px;
        text-transform: uppercase;
        color: var(--bc-ios-secondary-label);
      }
    }

    .bc-tools--gases {
      margin: 0 16px;
      border-radius: 28px;
      background: var(--bc-surface);
      overflow: hidden;

      [role='listitem'] + [role='listitem'] .bc-tools--gas::before {
        content: '';
        position: absolute;
        top: 0;
        left: 68px;
        right: 0;
        height: 1px;
        background: var(--bc-row-divider);
      }
    }

    .bc-tools--gas {
      position: relative;
      box-sizing: border-box;
      min-height: 72px;
      padding: 12px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--bc-text);
      text-decoration: none;
    }

    /* Each tool keeps its shape, in the Material 3 Expressive spirit: rounded square, circle, leaf. */
    .bc-tools--gas-icon {
      flex: none;
      width: 40px;
      height: 40px;
      background: var(--bc-secondary-container);
      color: var(--bc-secondary);
      display: flex;
      align-items: center;
      justify-content: center;

      &.bc-tools--square {
        border-radius: 14px;
      }

      &.bc-tools--circle {
        border-radius: 20px;
      }

      &.bc-tools--leaf {
        border-radius: 10px 20px 10px 20px;
      }
    }

    .bc-tools--bottom {
      height: 24px;
    }

    /* On a tablet a tool opens in a button, not a link: the same look. */
    button.bc-tools--card,
    button.bc-tools--gas {
      width: 100%;
      border: 0;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    button.bc-tools--gas {
      background: none;
    }

    /* The tablet's list (a tool is open): the rows are plain, the open one highlighted as on the desktop (#D4E2F2). */
    .bc-tools--list {
      padding-bottom: 24px;
    }
    .bc-tools--gas-icon.bc-tools--plain {
      width: 24px;
      height: 40px;
      background: none;
      color: var(--bc-text);
    }
    .bc-tools--gas.bc-tools--selected {
      background: var(--bc-desktop-selected);
      color: var(--bc-desktop-selected-ink);

      & .bc-tools--card-line,
      & .bc-tools--chevron,
      & .bc-tools--gas-icon.bc-tools--plain {
        color: var(--bc-desktop-selected-ink);
      }
    }
    .bc-tools--gas:focus-visible {
      outline: 2px solid var(--bc-text);
      outline-offset: -2px;
    }

    /* The tool's pane: scrolls on its own; the container the tools lay out by (@container bc-tool). The form column is 340 dp wide. */
    .bc-tools--pane {
      --bc-tool-form: 340px;
      container: bc-tool / inline-size;
      background: var(--bc-background);
    }
    /* The blender's fields two by two in the form column (the mock-up): the pairs dissolve into the form's grid. */
    .bc-tools--pane :global(.bc-desktop-blender--inputs.bc-desktop-blender--inputs) {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px 16px;

      > :global(.bc-desktop-segments),
      > :global(.bc-desktop-blender--label) {
        grid-column: 1 / -1;
      }
      > :global(.bc-desktop-segments) {
        justify-self: start;
      }
    }
    .bc-tools--pane :global(.bc-desktop-blender--pair.bc-desktop-blender--pair) {
      display: contents;
    }
    /* The three tiles share the results column (about 420 dp): a figure of 24 dp, as in the mock-up. */
    .bc-tools--pane :global(.bc-desktop-result-card--value) {
      font-size: 24px;
    }

    .bc-tools--pane-body {
      padding: calc(var(--f7-safe-area-top) + 12px) 16px 32px;
    }
    /* iPad (tasks 2026-12-01-474 and 475): the planner in reading style brings its own bar, pinned at the top of the pane. */
    .bc-tools--pane-body.bc-tools--pane-planner {
      padding: 0;
    }
    .bc-tools--pane-title {
      margin: 0 0 12px 4px;
      font-family: var(--bc-title-font);
      font-size: 24px;
      font-weight: 500;
      color: var(--bc-text);
    }
  }
</style>
