<script>
  // @ts-check
  // « Mon profil » while this device has no key for the encrypted data (inbox tasks 2026-12-01-467 and 2026-12-05-500; mock-ups
  // ios-chiffre-verrouille, android-chiffre-verrouille, android-tablette-chiffre-verrouille-paysage, tablette-protege-verrouille,
  // bureau-chiffre-verrouille): the page's title, the amber card (LockedDataCard), then the two sealed sections, Fiche d'urgence and
  // Brevets et documents, as white cards: a grey lock, the section's name, grey bars where the content would be, what it holds,
  // and the « Chiffré » pill. A column of the page's full width (350 px on a phone, 760 px on a tablet and the desktop) that
  // draws its own title: the page's top bar is hidden while it shows. The certificates' count is sealed too: their line says what
  // the section holds.
  import Icon from './Icon.svelte';
  import LockedDataCard from './LockedDataCard.svelte';
  import LockedLine from './LockedLine.svelte';
  import { t } from '../lib/i18n.js';
  import { desktopApp, layout } from '../lib/layout.svelte.js';

  const wide = $derived(!layout.phone || desktopApp);
  const sections = $derived([
    { id: 'emergency', title: t('emergency.entry'), line: t(wide ? 'accountSync.locked.emergencyLineWide' : 'accountSync.locked.emergencyLine'), bars: wide ? [62, 40] : [70] },
    { id: 'certs', title: t('gear.profile.certifications'), line: t('accountSync.locked.certsLine'), bars: wide ? [54, 34] : [60] },
  ]);
</script>

<div class="bc-locked-profile" class:bc-locked-profile--wide={wide} data-bc-scroll>
  <div class="bc-locked-profile--column">
    <h1 class="bc-locked-profile--title">{t('gear.profile.short')}</h1>
    <LockedDataCard />
    {#each sections as s (s.id)}
      <div class="bc-locked-profile--section" data-locked-section={s.id}>
        <span class="bc-locked-profile--lock" aria-hidden="true"><Icon name="padlock" size={22} /></span>
        <span class="bc-locked-profile--texts">
          <span class="bc-locked-profile--name">{s.title}</span>
          <span class="bc-locked-profile--bars" aria-hidden="true">
            {#each s.bars as w, i (i)}<span class="bc-locked-profile--bar" style:width="{w}%"></span>{/each}
          </span>
          <span class="bc-locked-profile--line">{s.line}</span>
        </span>
        <LockedLine pill />
      </div>
    {/each}
  </div>
</div>

<style>
  @layer bc.components {
    /* Over the page's content, below its status bar; the page's own top bar is hidden. */
    .bc-locked-profile {
      position: absolute;
      inset: 0;
      overflow-y: auto;
      box-sizing: border-box;
      padding: calc(max(var(--f7-safe-area-top, 0px), 44px) + 8px) 20px 24px;
      background: var(--bc-background);
      color: var(--bc-text);
      line-height: normal;
    }

    .bc-locked-profile--column {
      max-width: 350px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 10px;

      & :global(.bc-locked-card) {
        margin: 0;
      }
    }

    .bc-locked-profile--title {
      margin: 0;
      font-family: var(--bc-title-font);
      font-size: 28px;
      line-height: 34px;
      font-weight: 700;
    }

    .bc-locked-profile--section {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 20px;
      background: var(--bc-surface);
    }

    .bc-locked-profile--lock {
      flex: none;
      width: 44px;
      height: 44px;
      border-radius: 14px;
      background: var(--bc-locked-section-icon-bg);
      color: var(--bc-locked-section-icon);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bc-locked-profile--texts {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bc-locked-profile--name {
      font-size: 16px;
      font-weight: 600;
    }

    .bc-locked-profile--bars {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .bc-locked-profile--bar {
      display: block;
      height: 10px;
      border-radius: 5px;
      background: var(--bc-locked-bar);
    }

    .bc-locked-profile--line {
      font-size: 13px;
      color: var(--bc-encrypted-muted);
    }

    /* Tablet and desktop: a 760 px column under the status bar, a larger title, roomier sections. */
    .bc-locked-profile--wide {
      padding: calc(var(--f7-safe-area-top, 0px) + 32px) 24px 32px;

      & .bc-locked-profile--column {
        max-width: 760px;
        gap: 16px;
      }

      & .bc-locked-profile--title {
        font-size: 32px;
        line-height: 40px;
      }

      & .bc-locked-profile--section {
        gap: 16px;
        padding: 18px 20px;
      }
    }

    /* The page's own top bar: the column draws the title. */
    :global(.page:has(.bc-locked-profile) > .navbar) {
      display: none;
    }
  }
</style>
