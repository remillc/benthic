<script>
  // @ts-check
  // « Partager le site » (task 2026-12-08-555; mock-ups android-tablette-site-partage-paysage and
  // android-tablette-site-partage-fichier-paysage): the share sheet of the dives (ShareSheet.svelte, tertiary icons) with
  // three rows, « Fiche PDF », « Fichier » and « Code QR » (that order since task 2026-12-19-631, on every device and for
  // TalkBack and VoiceOver); « Fichier » turns the same sheet into « Choisir le format »,
  // with a back arrow and one row per format. A map format is disabled for a site without coordinates. The link that
  // opened the site in the app is no longer offered (task 2026-12-08-554). Used by the site sheet and the desktop card.
  import ShareSheet from './ShareSheet.svelte';
  import QrShare from './QrShare.svelte';
  import { logbook } from '../lib/logbook.svelte.js';
  import { showSnackbar } from '../lib/snackbar.js';
  import { SITE_FORMATS } from '../lib/site-files.js';
  import { shareSiteFile, shareSitePdf, siteShareSubtitle, siteTransfer } from '../lib/site-share.js';
  import { t } from '../lib/i18n.js';

  /** @type {{ site: import('benthic-core').SiteDetail, onclose: () => void }} */
  let { site, onclose } = $props();

  /** The sheet's step: the three options, or the formats; then the QR screen. */
  let step = $state(/** @type {'options'|'formats'|'qr'|'closed'} */ ('options'));

  /** Icons of the format rows (Icon.svelte), as android-tablette-site-partage-fichier-paysage draws them: a bound book, a pin, a globe, a table, code marks. */
  const FORMAT_ICONS = { uddf: 'benthicFile', gpx: 'pinLine', kml: 'globeLine', csv: 'table', geojson: 'codeMarks' };

  /** @param {() => Promise<void>} run */
  async function share(run) {
    step = 'closed';
    try {
      await run();
    } catch (e) {
      // Closing the system's share sheet without choosing is not an error.
      if (/cancel/i.test(String(/** @type {any} */ (e)?.message ?? ''))) return;
      console.error('Share a site', e);
      showSnackbar(t('share.siteFailed'));
    } finally {
      onclose();
    }
  }

  const options = $derived([
    { id: 'pdf', icon: 'pdf', title: t('share.pdf'), text: t('siteShare.pdfText'), onclick: () => share(() => shareSitePdf(site, logbook.prefs)) },
    { id: 'file', icon: 'fileDownload', title: t('siteShare.file'), text: t('siteShare.fileText'), onclick: () => (step = 'formats') },
    { id: 'qr', icon: 'qrRounded', title: t('share.qr'), text: t('share.qrText'), onclick: () => (step = 'qr') },
  ]);

  const formats = $derived(
    SITE_FORMATS.map((f) => ({
      id: f.id,
      icon: FORMAT_ICONS[f.id],
      title: t(`siteShare.formats.${f.id}`),
      text: f.map && !site.hasLocation ? t('siteShare.noCoordinates') : t(`siteShare.formatTexts.${f.id}`),
      disabled: f.map && !site.hasLocation,
      onclick: () => share(() => shareSiteFile(site, f.id, logbook.prefs)),
    })),
  );
</script>

{#if step === 'options' || step === 'formats'}
  <!-- One sheet for both steps: « Fichier » changes its title and rows, the back arrow brings the options back. -->
  <ShareSheet
    heading={step === 'formats' ? t('siteShare.formatTitle') : t('siteShare.title')}
    subtitle={siteShareSubtitle(site)}
    rows={step === 'formats' ? formats : options}
    onback={step === 'formats' ? () => (step = 'options') : undefined}
    onclose={() => (step === 'options' || step === 'formats') && onclose()}
  />
{:else if step === 'qr'}
  <QrShare kind="s" summary={siteShareSubtitle(site)} codes={() => siteTransfer(site)} onclose={onclose} />
{/if}
