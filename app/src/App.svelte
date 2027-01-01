<script>
  // @ts-check
  // Main navigation (spec, section 3). Phone layout: a top bar on each screen
  // and a side menu with the four sections and Settings. Tablet layout: the
  // iPad sidebar or the Android rail and, in the Logbook, the list and the
  // dive side by side from `splitBreakpoint` (Framework7's master-detail; on Android, see `androidPanes`).
  import { onMount, untrack } from 'svelte';
  import { diveUrlOfCore } from './lib/dive-id.js';
  import { App, Views, View, f7, f7ready } from 'framework7-svelte';
  import Logbook from './pages/Logbook.svelte';
  import DiveDetail from './pages/DiveDetail.svelte';
  import Placeholder from './pages/Placeholder.svelte';
  import Settings from './pages/Settings.svelte';
  import PaneEmpty from './pages/PaneEmpty.svelte';
  import Account from './pages/Account.svelte';
  import WelcomeStart from './pages/WelcomeStart.svelte';
  import WelcomeEntry from './pages/WelcomeEntry.svelte';
  import { isRelease } from './lib/edition.js';
  // Dives that come into the logbook join the trip whose dates hold them (task 2026-12-16-610).
  import './lib/trip-joins.svelte.js';
  import { tripsPlus } from './lib/trips.svelte.js';
  import { speciesPlus } from './lib/species.svelte.js';
  import Sites from './pages/Sites.svelte';
  import Statistics from './pages/Statistics.svelte';
  import StatisticsResult from './pages/StatisticsResult.svelte';
  import StatisticsDives from './pages/StatisticsDives.svelte';
  import Tools from './pages/Tools.svelte';
  import NavRail from './components/NavRail.svelte';
  import DesktopLogbook from './pages/DesktopLogbook.svelte';
  import DesktopStatistics from './pages/DesktopStatistics.svelte';
  import DesktopTools from './pages/DesktopTools.svelte';
  import DesktopSelection from './pages/DesktopSelection.svelte';
  import DesktopLogbookClosed from './components/DesktopLogbookClosed.svelte';
  import DesktopNewLogbook from './components/DesktopNewLogbook.svelte';
  import DesktopFirstLaunch from './components/DesktopFirstLaunch.svelte';
  import MenuBar from './components/MenuBar.svelte';
  import DocumentHost from './components/DocumentHost.svelte';
  import { doc } from './lib/document-state.svelte.js';
  import DesktopAccessBanner from './components/DesktopAccessBanner.svelte';
  import { access, accessEnforced, activationScreen, accountChanged, checkDesktopAccess, startDesktopAccess } from './lib/desktop-access.svelte.js';
  import AdaptivePage from './components/AdaptivePage.svelte';
  import { logbookToNarrow, settingsToNarrow, settingsToWide, statisticsToNarrow, statisticsToWide, toolsToNarrow, toolsToWide } from './lib/adaptive-handoff.js';
  import DesktopSites from './pages/DesktopSites.svelte';
  import RouteBadge from './components/RouteBadge.svelte';
  import { devAccounts } from './lib/dev-switch.js';
  /** Development aid: the address of the page on screen (app/.env.local, VITE_SHOW_ROUTE=1). */
  // The route badge, for development builds: shown when app/.env.local (not in git) sets
  // VITE_SHOW_ROUTE=1, on the development server and in the APKs built here. A release is
  // built without these switches (AGENTS.md, Conventions).
  const showRoute = /** @type {any} */ (import.meta).env?.VITE_SHOW_ROUTE === '1';
  // The detail of the first dive, kept at the last start: drawn in the pane while the core reads the logbook, when it is
  // of the dive the list opens (the tablet: the first row of the list snapshot; the desktop: the first row of the table's sort).
  watchStartup();
  const keptDetail = startSnapshot();
  const paneSnapshot = $derived(
    keptDetail && keptDetail.order === orderOf(layout.desktop, desk.sort) && (layout.desktop || snapshotIsOf(keptDetail, previewFirst(logbook.preview))) ? keptDetail : null,
  );
  import NavMenu from './components/NavMenu.svelte';
  import NavigationBar from './components/NavigationBar.svelte';
  import AccountSheet from './components/AccountSheet.svelte';
  import AccountManageDialog from './components/AccountManageDialog.svelte';
  import BackupDialog from './components/BackupDialog.svelte';
  import SyncFailureSheet from './components/SyncFailureSheet.svelte';
  import SharedSitesTerms from './components/SharedSitesTerms.svelte';
  import { startSharedSites } from './lib/shared-sites.svelte.js';
  import ConflictHost from './components/ConflictHost.svelte';
  import AccountSyncHost from './components/AccountSyncHost.svelte';
  import QrReceived from './components/QrReceived.svelte';
  import ValidationConfirm from './components/ValidationConfirm.svelte';
  import { connection } from './lib/online.svelte.js';
  import { flushQueue, loadValidations, refreshPending } from './lib/validation.svelte.js';
  import { benthicPlusAccount } from './lib/benthic-plus-state.svelte.js';
  import FileImportProgress from './components/FileImportProgress.svelte';
  import FileExportProgress from './components/FileExportProgress.svelte';
  import BenthicImportOverlay from './components/BenthicImportOverlay.svelte';
  import BenthicOpenDialog from './components/BenthicOpenDialog.svelte';
  import { openBenthicInWindow } from './lib/benthic-open.svelte.js';
  import Welcome from './components/Welcome.svelte';
  import DemoHost from './components/DemoHost.svelte';
  import PermissionHost from './components/PermissionHost.svelte';
  import DesktopUpdateNotice from './components/DesktopUpdateNotice.svelte';
  import { watchUpdates } from './lib/desktop-updates.svelte.js';
  import { accountGuard } from './lib/demo.svelte.js';
  import { layout, ios, listWidth, masterDetailWidth, bottomNav, ipad, sidebarDocked, desktopApp, desktopMac, profileWindow, sideWindow } from './lib/layout.svelte.js';
  import { deviceStore } from './lib/device-store.js';
  import { logbooks, noLogbook, enableLogbookCommands, renameLogbook, renameNote, renameRefusal, renameFailure, replaceWithEmpty, runAfterOpen, loadTransition, refreshRecent, exportBeforeNew, newDialogClosed } from './lib/desktop-logbooks.svelte.js';
  import { displayName } from './lib/desktop-logbooks.js';
  import DesktopAccountSheet from './components/DesktopAccountSheet.svelte';
  import { releaseModalListeners } from './lib/f7-modal-cleanup.js';
  import { startDesktopShell } from './lib/desktop-shell.js';
  import { navigation } from './lib/navigation.svelte.js';
  import { enableRouterGuard } from './lib/router-guard.js';
  import { trackSection, enableSectionSwipes, showSection, closeSidebar } from './lib/navigation.svelte.js';
  import { enableSwipeBack } from './lib/swipe-back.js';
  import { enablePageOrder } from './lib/page-order.js';
  import { startNavHealth, watchNavigation } from './lib/nav-health.js';
  import { reportError } from './lib/error-reports.svelte.js';
  import { applyMotionTokens } from './lib/motion.js';
  import { TAP_SLOP, guardFrameworkClicks } from './lib/tap.js';
  import { enableBackButton } from './lib/back-button.js';
  import { followContrast } from './lib/contrast.js';
  import { BenthicCore } from 'benthic-core';
  import { Capacitor } from '@capacitor/core';
  import { followStatusBar } from './lib/status-bar.js';
  import { App as CapacitorApp } from '@capacitor/app';
  import { enableDialogFit } from './lib/dialog-fit.js';
  import { extendRippleElements } from './lib/ripple-fix.js';
  import { enableActionsFit } from './lib/actions-fit.js';
  import { guardFramework7Html } from './lib/f7-html-guard.js';
  import { enableTopBarScroll } from './lib/top-bar.js';
  import { enableDeepLinks } from './lib/open-link.js';
  import { startFlightReminder } from './lib/flight-reminder.svelte.js';
  import { enableAccessibility } from './lib/accessibility.js';
  import { enableDetailPageCleanup } from './lib/detail-pages.js';
  import { enableModalCleanup } from './lib/modal-cleanup.js';
  import { schedulePreparingSiteMaps } from './lib/site-image.js';
  import { logbook, isSubscriber } from './lib/logbook.svelte.js';
  import { loadBenthicPlusAccount } from './lib/benthic-plus-state.svelte.js';
  import { refreshAccountName } from './lib/diver-name.svelte.js';
  import { rememberHero, heroOf, profileFirst } from './lib/profile-frame.js';
  import { resumePendingImport } from './lib/desktop-pending-import.js';
  import { t } from './lib/i18n.js';
  import { dialogTexts, startLanguageFollow } from './lib/language-follow.js';
  import { lazyRoute, safeAsync, stylesheetsReady } from './lib/lazy-route.js';
  import { mark } from './lib/perf.js';
  import { settings, getLogbookName } from './lib/settings.svelte.js';
  import DiveDetailSkeleton from './components/DiveDetailSkeleton.svelte';
  import { watchStartup } from './lib/startup.svelte.js';
  import { orderOf, previewFirst, snapshotIsOf, startSnapshot } from './lib/detail-snapshot.js';
  import { desk } from './lib/desktop-logbook.svelte.js';
  import { noteLog } from './lib/error-report.js';

  /**
   * A route whose page is its own chunk, loaded when the route is first opened (not with the first screen).
   * `props` are the page's props. A page that a master-detail view shows beside its list (detailRoutes) and the
   * roots of the sections stay in the main chunk.
   * @param {() => Promise<{ default: any }>} load
   * @param {Record<string, any>} [props]
   */
  const lazy = lazyRoute;

  // The trip's two sheets, each its own chunk (one import() per lazy(), see below): Benthic+'s and the free one.
  const tripPlusPage = lazy(() => import('./pages/Trip.svelte'));
  const tripFreePage = lazy(() => import('./pages/TripFree.svelte'));
  /** The trip's form, without Benthic+: the page change is refused. @param {{ resolve: Function, reject: Function }} context */
  const tripsPlusGuard = ({ resolve, reject }) => (tripsPlus() ? resolve() : reject());
  /** @param {{ resolve: () => void, reject: () => void }} o */
  const speciesPlusGuard = ({ resolve, reject }) => (speciesPlus() ? resolve() : reject());

  // Addresses: a resource has no trailing slash, a collection has one (AGENTS.md).
  const appRoutes = [
    { path: '/dives/new', ...lazy(() => import('./pages/NewDive.svelte')) },
    { path: '/filter', ...lazy(() => import('./pages/Filter.svelte')) },
    { path: '/filter/:key', ...lazy(() => import('./pages/FilterCriterion.svelte')) },
    { path: '/add/:what', ...lazy(() => import('./pages/AddUnavailable.svelte')) },
    { path: '/download', ...lazy(() => import('./pages/Download.svelte')) },
    // iPhone: the dives of an Apple Watch Ultra from Apple Health (to-do #67).
    { path: '/health', ...lazy(() => import('./pages/HealthImport.svelte')) },
    { path: '/download/failed', ...lazy(() => import('./pages/DownloadFailed.svelte')) },
    // After a file import: the dives noted by hand that the imported dives may complete (task 2026-12-17-614).
    { path: '/import/merge', ...lazy(() => import('./pages/Download.svelte'), { imported: true }) },
    // Desktop app from 1200 dp: Réglages as categories with a search, and À propos as a dialog
    // (task 2026-11-15-202); else the phone's pages.
    { path: '/settings/', component: AdaptivePage, options: { props: { wide: Settings, narrow: Settings, wideProps: { desk: true }, narrowProps: { desk: false } } } },
    { path: '/about', async: safeAsync(async ({ resolve }) => {
      const { default: About } = await import('./pages/About.svelte');
      await stylesheetsReady();
      resolve(layout.desktop ? { popup: { component: About } } : { component: About });
    }),
    },
    { path: '/about/notes', ...lazy(() => import('./pages/AboutText.svelte'), { which: 'notes' }) },
    { path: '/about/licence', ...lazy(() => import('./pages/AboutText.svelte'), { which: 'licence' }) },
    { path: '/about/privacy', ...lazy(() => import('./pages/AboutText.svelte'), { which: 'privacy' }) },
    { path: '/about/libraries', ...lazy(() => import('./pages/AboutLibraries.svelte')) },
    { path: '/settings/bailout', ...lazy(() => import('./pages/SettingsBailout.svelte')) },
    { path: '/settings/computers/', ...lazy(() => import('./pages/LogbookComputers.svelte')) },
    { path: '/settings/computers/edit', ...lazy(() => import('./pages/LogbookComputer.svelte')) },
    { path: '/settings/cylinders/', ...lazy(() => import('./pages/CylinderTypes.svelte')) },
    { path: '/settings/cylinders/new', ...lazy(() => import('./pages/CylinderType.svelte')) },
    { path: '/settings/cylinders/type', ...lazy(() => import('./pages/CylinderType.svelte')) },
    { path: '/settings/weights/', ...lazy(() => import('./pages/WeightTypes.svelte')) },
    { path: '/settings/weights/new', ...lazy(() => import('./pages/WeightType.svelte')) },
    { path: '/settings/weights/type', ...lazy(() => import('./pages/WeightType.svelte')) },
    // Offline maps: the list, adding a region (a rectangle drawn on the map).
    // Release edition: « Mon profil de plongeur » and the equipment inventory (task 2026-11-17-267).
    ...(isRelease
      ? [
          { path: '/profile', ...lazy(() => import('./pages/ProfileDiver.svelte')) },
          { path: '/profile/gear/', ...lazy(() => import('./pages/ProfileGear.svelte')) },
          { path: '/profile/gear/new', ...lazy(() => import('./pages/ProfilePieceEdit.svelte')) },
          { path: '/profile/gear/retired/', ...lazy(() => import('./pages/ProfileRetired.svelte')) },
          { path: '/profile/gear/:id', ...lazy(() => import('./pages/ProfilePiece.svelte')) },
          { path: '/profile/gear/:id/edit', ...lazy(() => import('./pages/ProfilePieceEdit.svelte')) },
          { path: '/profile/gear/:id/edit-computer', ...lazy(() => import('./pages/ProfileComputerEdit.svelte')) },
          { path: '/profile/gear/:id/maintenance', ...lazy(() => import('./pages/ProfilePieceMaintenance.svelte')) },
          { path: '/profile/gear/:id/maintenance/note', ...lazy(() => import('./pages/ProfileMaintenanceNote.svelte')) },
          { path: '/profile/maintenance/', ...lazy(() => import('./pages/ProfileMaintenance.svelte')) },
          { path: '/profile/trips/', ...lazy(() => import('./pages/Trips.svelte')) },
          // « Espèces observées » (task 2026-12-22-653): Benthic+ only.
          { path: '/profile/species/', ...lazy(() => import('./pages/ProfileSpecies.svelte')), beforeEnter: speciesPlusGuard },
          { path: '/profile/species/:id', ...lazy(() => import('./pages/ProfileSpecies.svelte')), beforeEnter: speciesPlusGuard },
          { path: '/profile/info', ...lazy(() => import('./pages/ProfileInfo.svelte')) },
          { path: '/profile/emergency', ...lazy(() => import('./pages/EmergencySheet.svelte')) },
          { path: '/profile/emergency/content', ...lazy(() => import('./pages/EmergencyContent.svelte')) },
          { path: '/profile/certs/', ...lazy(() => import('./pages/ProfileCerts.svelte')) },
          { path: '/profile/certs/new', ...lazy(() => import('./pages/ProfileCertEdit.svelte')) },
          { path: '/profile/certs/:id', ...lazy(() => import('./pages/ProfileCert.svelte')) },
          { path: '/profile/certs/:id/edit', ...lazy(() => import('./pages/ProfileCertEdit.svelte')) },
          { path: '/profile/documents/new/:kind', ...lazy(() => import('./pages/ProfileDocumentEdit.svelte')) },
          { path: '/profile/documents/:id', ...lazy(() => import('./pages/ProfileDocument.svelte')) },
          { path: '/profile/documents/:id/edit', ...lazy(() => import('./pages/ProfileDocumentEdit.svelte')) },
          { path: '/profile/kits/new', ...lazy(() => import('./pages/ProfileKit.svelte')) },
          { path: '/profile/kits/:id', ...lazy(() => import('./pages/ProfileKit.svelte')) },
        ]
      : []),
    { path: '/account', component: Account },
    { path: '/account/backup', ...lazy(() => import('./pages/AccountBackup.svelte')) },
    { path: '/account/backup/version/:id', ...lazy(() => import('./pages/AccountBackupVersion.svelte')) },
    { path: '/account/backup/dive/', ...lazy(() => import('./pages/AccountBackupDive.svelte')) },
    { path: '/account/backup/dive/:key', ...lazy(() => import('./pages/AccountBackupDive.svelte')) },
    { path: '/account/backup/carnet/', ...lazy(() => import('./pages/AccountBackupCarnet.svelte')) },
    { path: '/account/backup/deleted/', ...lazy(() => import('./pages/AccountBackupDeleted.svelte')) },
    { path: '/account/backup/browse/:id', ...lazy(() => import('./pages/AccountBackupBrowse.svelte')) },
    { path: '/account/manage', ...lazy(() => import('./pages/AccountManage.svelte')) },
    { path: '/account/delete', ...lazy(() => import('./pages/DeleteAccount.svelte')) },
    // Signing in and creating an account, from the Account screen without an account.
    // The Subsurface cloud (sign in, create an account) is the alpha's: the beta never opens that logbook.
    ...(isRelease
      ? []
      : [
          { path: '/account/sign-in', ...lazy(() => import('./pages/SignIn.svelte')), beforeEnter: accountGuard },
          { path: '/account/create', ...lazy(() => import('./pages/CreateAccount.svelte')), beforeEnter: accountGuard },
          { path: '/account/code', ...lazy(() => import('./pages/ConfirmCode.svelte')) },
        ]),
    { path: '/account/import', ...lazy(() => import('./pages/BringLogbook.svelte')), beforeEnter: accountGuard },
    { path: '/account/importing', ...lazy(() => import('./pages/ImportProgress.svelte')) },
    // The logbook in the user's own git repository (Modifier le dépôt) is the alpha's: the beta never offers to open a
    // logbook in a personal git repository (nor, on its first launch, in a cloud drive); the Benthic server does not
    // use these pages.
    ...(isRelease
      ? []
      : [
          { path: '/account/git', ...lazy(() => import('./pages/GitRepository.svelte'), { edit: true }), beforeEnter: accountGuard },
          { path: '/account/git/token', ...lazy(() => import('./pages/TokenHelp.svelte')) },
          { path: '/account/git/repository', ...lazy(() => import('./pages/RepositoryHelp.svelte')) },
          // Without an account (task 2026-11-14-135): the same setup, then this device's dives sent there.
          { path: '/account/git/new', ...lazy(() => import('./pages/GitRepository.svelte')) },
        ]),
    // First launch, in the view of its popup (components/Welcome.svelte).
    // The release edition has its own first launch (pages/WelcomeEntry.svelte); the alpha keeps WelcomeStart.
    { path: '/welcome', component: isRelease ? WelcomeEntry : WelcomeStart },
    ...(isRelease
      ? []
      : [
          { path: '/welcome/sign-in', ...lazy(() => import('./pages/SignIn.svelte'), { welcome: true }) },
          { path: '/welcome/create', ...lazy(() => import('./pages/CreateAccount.svelte'), { welcome: true }) },
          { path: '/welcome/code', ...lazy(() => import('./pages/ConfirmCode.svelte'), { welcome: true }) },
          { path: '/welcome/downloading', ...lazy(() => import('./pages/FirstDownload.svelte')) },
        ]),
    { path: '/welcome/local', ...lazy(() => import('./pages/WithoutAccount.svelte')) },
    { path: '/welcome/import', ...lazy(() => import('./pages/BringLogbook.svelte')) },
    { path: '/welcome/importing', ...lazy(() => import('./pages/ImportProgress.svelte')) },
    ...(isRelease
      ? []
      : [
          { path: '/welcome/git', ...lazy(() => import('./pages/GitRepository.svelte'), { welcome: true }) },
          { path: '/welcome/git/token', ...lazy(() => import('./pages/TokenHelp.svelte')) },
          { path: '/welcome/git/repository', ...lazy(() => import('./pages/RepositoryHelp.svelte')) },
          // Phone: the repository's logbook comes down on the download screen (task 2026-11-16-247).
          { path: '/welcome/git/downloading', ...lazy(() => import('./pages/FirstDownload.svelte')) },
        ]),
    // « Faire signer la plongée » (task 2026-11-19-309): the choice, the signature and the QR code, one full screen.
    { path: '/validate', ...lazy(() => import('./pages/Validate.svelte')) },
    // Phone: a full screen. Tablet: a sheet (iPad) or a pane (Android) over the
    // list and the dive, chosen when the screen opens (EditDive.svelte).
    {
      path: '/dives/:id/edit',
      async: safeAsync(async ({ resolve }) => {
        const { default: EditDive } = await import('./pages/EditDive.svelte');
        resolve(!layout.rail ? { component: EditDive } : { popup: { component: EditDive } });
      }),
    },
    // « Modifier ensemble… » on the checked dives (?ids=1,2,3): the same kind of screen.
    {
      path: '/dives/edit-together',
      async: safeAsync(async ({ resolve }) => {
        const { default: EditDivesTogether } = await import('./pages/EditDivesTogether.svelte');
        resolve(!layout.rail ? { component: EditDivesTogether } : { popup: { component: EditDivesTogether } });
      }),
    },
    // « Compléter la plongée »: the quick entry after a download (task 2026-11-14-151), a full screen.
    { path: '/dives/:id/complete', ...lazy(() => import('./pages/QuickEntry.svelte')) },
    // A dive opened from another section (site, tools) or from a trip: the
    // same screen, without the master-detail routing of the Logbook, which
    // would put a second Logbook in the history.
    { path: '/dives/:id', component: DiveDetail },
    // One import() per lazy(): Vite attaches the CSS of only one chunk to an expression holding two imports, and the
    // release trip screen was shown without its styles.
    // « Nouveau voyage » (task 2026-12-16-610): before '/trips/:id', which would take « new » as a trip. A trip's own data
    // (its form, its dates, its cover…) is Benthic+ (task 2026-12-17-615): without it the form's routes are refused, and a
    // trip opens on the free sheet (pages/TripFree.svelte, the logbook's trip page), chosen when the page opens.
    ...(isRelease ? [{ path: '/trips/new', ...lazy(() => import('./pages/TripEdit.svelte')), beforeEnter: tripsPlusGuard }] : []),
    { path: '/trips/:id', ...(isRelease ? { async: (/** @type {any} */ context) => (tripsPlus() ? tripPlusPage : tripFreePage).async(context) } : lazy(() => import('./pages/TripAlpha.svelte'))) },
    ...(isRelease ? [{ path: '/trips/:id/edit', ...lazy(() => import('./pages/TripEdit.svelte')), beforeEnter: tripsPlusGuard }] : []),
    { path: '/trips/:trip/dives/:id', component: DiveDetail },
    // Planned dives, and a saved plan reopened.
    { path: '/plans/', ...lazy(() => import('./pages/Plans.svelte')) },
    { path: '/plans/:id', ...lazy(() => import('./pages/Planner.svelte'), { reopen: true }) },
    // The planner: /plan/new for a new dive, /plan/<dive id> from a logbook dive.
    // The planner's settings, a screen of their own (task 2026-11-08-01, to-do #3 U3).
    { path: '/settings/planner', ...lazy(() => import('./pages/PlannerSettings.svelte')) },
    { path: '/plan/:id', ...lazy(() => import('./pages/Planner.svelte')) },
    // Desktop app from 1200 dp: the sites as a table beside the map (task 2026-11-15-171); else the phone's screen.
    { path: '/sites/', component: AdaptivePage, options: { props: { wide: DesktopSites, narrow: Sites } } },
    { path: '/sites/without/', ...lazy(() => import('./pages/DivesWithoutSite.svelte')) },
    { path: '/sites/without-site/:diveId', ...lazy(() => import('./pages/DiveNoSiteProfile.svelte')) },
    // « Nettoyer les sites » (task 2026-11-24-395): the status page, then one screen per problem.
    { path: '/sites/cleanup/', ...lazy(() => import('./pages/SitesCleanupStatus.svelte')) },
    { path: '/sites/cleanup/duplicates/', ...lazy(() => import('./pages/SitesCleanup.svelte')) },
    { path: '/sites/cleanup/unused/', ...lazy(() => import('./pages/SitesUnused.svelte')) },
    // « Choisir un site » (task 2026-11-14-151): lib/site-choice.js.
    { path: '/sites/choose', ...lazy(() => import('./pages/SiteChoose.svelte')) },
    { path: '/sites/unplaced/', ...lazy(() => import('./pages/SitesUnplaced.svelte')) },
    { path: '/sites/new', ...lazy(() => import('./pages/SiteEdit.svelte')) },
    { path: '/sites/base/:id', ...lazy(() => import('./pages/SharedSiteSheet.svelte')) },
    { path: '/sites/:uuid', ...lazy(() => import('./pages/SiteSheet.svelte')) },
    { path: '/sites/:uuid/edit', ...lazy(() => import('./pages/SiteEdit.svelte')) },
    { path: '/sites/:uuid/place', ...lazy(() => import('./pages/SitePlace.svelte')) },
    { path: '/statistics/', component: Statistics },
    { path: '/statistics/result', component: StatisticsResult },
    { path: '/statistics/dives/', component: StatisticsDives },
    // Tablet: a chart or « Où je plonge le plus », larger, beside the list (task 2026-11-28-425).
    { path: '/statistics/chart', ...lazy(() => import('./pages/StatisticsChart.svelte')) },
    { path: '/statistics/heatmap', ...lazy(() => import('./pages/StatisticsHeatMap.svelte')) },
    // Android: a full-screen dialog; iPhone: a sheet (the popup pushes the view back).
    {
      path: '/statistics/new',
      async: safeAsync(async ({ resolve }) => resolve({ popup: { component: (await import('./pages/StatisticNew.svelte')).default } })),
    },
    // Desktop app from 1200 dp: the tools list and the chosen tool side by side (task 2026-11-15-196).
    { path: '/tools/', component: AdaptivePage, options: { props: { wide: DesktopTools, narrow: Tools, toWide: (/** @type {any} */ r) => toolsToWide(r, '/tools/'), toNarrow: (/** @type {any} */ r) => toolsToNarrow(r, '/tools/') } } },
    { path: '/tools/desaturation', ...lazy(() => import('./pages/Desaturation.svelte')) },
    { path: '/tools/ead-mod', ...lazy(() => import('./pages/GasEadMod.svelte')) },
    { path: '/tools/best-mix', ...lazy(() => import('./pages/GasBestMix.svelte')) },
    { path: '/tools/blender', ...lazy(() => import('./pages/GasBlender.svelte')) },
    // A subpage of Réglages (task 2026-11-13-111): last, after every /settings/<name> route above.
    { path: '/settings/:section', component: Settings },
  ];

  /**
   * The Logbook view's routes: the Logbook is the master of a master-detail
   * pair, so a dive (/dives/<id>) opens beside the list on a wide enough
   * tablet, and full screen otherwise. Only this view has it, before the
   * other routes; /dives/new comes first, or it would be taken for a dive.
   */
  /** The detail pane emptied, back to its first view (pages/PaneEmpty.svelte, to-do #33). */
  const PANE_EMPTY = { path: '/pane/empty', component: PaneEmpty };

  const logbookRoutes = [
    appRoutes[0],
    {
      path: '/',
      // Desktop app from 1200 dp: the logbook as a table (task 2026-11-15-169); else the list.
      component: AdaptivePage,
      options: { props: { wide: DesktopLogbook, narrow: Logbook, toNarrow: logbookToNarrow } },
      master: true,
      detailRoutes: [{ path: '/dives/:id', component: DiveDetail }, { path: '/pane/selection', component: DesktopSelection }, PANE_EMPTY],
    },
    ...appRoutes,
  ];

  /**
   * The Statistics view's routes (tablet): the list of statistics is the
   * master, a result opens beside it (as the Logbook, above).
   */
  const statisticsRoutes = [
    {
      path: '/statistics/',
      // Desktop app from 1200 dp: the list and the chart of the chosen statistic on one page
      // (task 2026-11-15-171), not a master with a detail beside it; else the tablet's list.
      component: AdaptivePage,
      options: { props: { wide: DesktopStatistics, narrow: Statistics, toWide: statisticsToWide, toNarrow: statisticsToNarrow } },
      master: true,
      detailRoutes: [
        { path: '/statistics/result', component: StatisticsResult },
        { path: '/statistics/dives/', component: StatisticsDives },
        { path: '/statistics/chart', ...lazy(() => import('./pages/StatisticsChart.svelte')) },
        { path: '/statistics/heatmap', ...lazy(() => import('./pages/StatisticsHeatMap.svelte')) },
        PANE_EMPTY,
      ],
    },
    ...appRoutes,
  ];

  /**
   * The Account view's routes (tablet): Réglages opens there (lib/navigation.svelte.js,
   * openOver), its overview the master, a subpage beside it (task 2026-11-13-111).
   */
  const accountRoutes = [
    {
      path: '/settings/',
      // Desktop app: Réglages is one page with its categories (task 2026-11-15-202); below, a master with a detail.
      component: AdaptivePage,
      options: { props: { wide: Settings, narrow: Settings, wideProps: { desk: true }, narrowProps: { desk: false }, toWide: settingsToWide, toNarrow: settingsToNarrow } },
      master: true,
      // Only Settings' own groups are details; standalone pages must reach their appRoutes entries.
      detailRoutes: [{ path: '/settings/:section(display|language|units|notifications|logbook|equipment|decompression|gases|tools|download|advanced)', component: Settings }, PANE_EMPTY],
    },
    ...appRoutes,
  ];

  /** Width of the list beside a result (Statistics), from the tablet mock-ups. Tools has no
      list pane since task 2026-11-14-122: its page takes the width, a tool opens over it. */
  const statisticsListWidth = ios ? 420 : 400;

  const f7params = {
    name: 'Benthic',
    theme: ios ? 'ios' : 'md',
    // Settings, Display, Theme: the device's, or light or dark.
    darkMode: settings.theme === 'system' ? 'auto' : settings.theme === 'dark',
    // Framework7 derives its palette from --bc-action (theme.css); the mapped
    // variables in theme.css then take precedence.
    colors: { primary: getComputedStyle(document.documentElement).getPropertyValue('--bc-action').trim() },
    // A fingertip tap moves a little: past 5 px (Framework7's default) the tap
    // was dropped, so a button or a menu entry did nothing now and then (lib/tap.js).
    touch: { touchClicksDistanceThreshold: TAP_SLOP },
    // Framework7's own dialog buttons are in English; they follow the language (lib/language-follow.js).
    dialog: dialogTexts(),
    // A screen with a back arrow goes back with a swipe to the right, from
    // anywhere on it (not only from the edge); the page follows the finger.
    // Not where the swipe already means something: the dive detail (previous
    // dive), the map, the profile, the wheels (class no-swipeback).
    // That swipe is Benthic's own (lib/swipe-back.js), under the router guard: Framework7's is off (it never
    // ends when the system takes the touch away; docs/architecture.md, section 13). The page under the current
    // one is still kept in the document, as Framework7 does for its own swipe.
    view: {
      mdSwipeBack: false,
      iosSwipeBack: false,
      preloadPreviousPage: true,
    },
    routes: appRoutes,
    // Framework7 leaves a swipeable sheet's or popup's app listeners behind when it is destroyed.
    on: { modalBeforeDestroy: releaseModalListeners },
  };

  // Each time the logbook is loaded, the maps of its new sites are prepared.
  $effect(() => {
    if (logbook.dives.length) schedulePreparingSiteMaps();
  });

  // Desktop app: the dives the first launch brought are imported once the new logbook it made is open (task 2026-11-16-228).
  $effect(() => {
    if (desktopApp && !noLogbook && !sideWindow && !logbook.loading && !logbook.welcome && !logbook.error) void resumePendingImport();
  });

  // « Carnet fermé »'s « Importer un carnet… » and « Nouveau carnet… » ask once the logbook they opened has loaded (task 589).
  $effect(() => {
    if (desktopApp && !noLogbook && !sideWindow && !logbook.loading && !logbook.welcome && !logbook.error) runAfterOpen();
  });

  // Dive validations (task 2026-11-19-309): read the records; once online and signed in, send the confirmations this phone
  // queued offline and ask the server about the validations still waiting.
  $effect(() => {
    if (!benthicPlusAccount.signedIn || !benthicPlusAccount.subscribed) return;
    const online = connection.online;
    void loadValidations().then(() => (online ? Promise.all([flushQueue(), refreshPending()]) : undefined)).catch((e) => console.error('Validations', e));
  });

  // The diver's account data (profile, equipment, kits, maintenance, certifications) is synced with the Benthic server once the
  // logbook is open and a Benthic+ session exists (docs/account-sync.md); the triggers live in lib/account-sync.svelte.js.
  $effect(() => {
    if (!isRelease || sideWindow || !benthicPlusAccount.signedIn || !benthicPlusAccount.subscribed || logbook.loading || logbook.welcome || logbook.error) return;
    void import('./lib/account-sync.svelte.js').then((m) => m.startAccountSync()).catch((e) => console.error('Account data sync', e));
  });

  // The push channel (to-do #185): the server says when there is something new, so the syncs above run at once; they stay as the fallback.
  $effect(() => {
    if (!isRelease || sideWindow || !benthicPlusAccount.signedIn || logbook.loading || logbook.welcome || logbook.error) return;
    void import('./lib/push-sync.svelte.js').then((m) => m.startPushSync()).catch((e) => console.error('Push channel', e));
  });

  // Android (task 2026-12-01-472): two panes need a tall enough window too, which Framework7's width-only breakpoint does not
  // know. When `layout.split` changes, each list and detail view gets its breakpoint again and shows one or two panes; the
  // pages stay as they are (an open dive stays open, in full width or beside the list).
  $effect(() => {
    const width = masterDetailWidth(layout.split);
    untrack(() => {
      for (const view of f7?.views ?? []) {
        if (!(view?.params?.masterDetailBreakpoint > 0) || view.params.masterDetailBreakpoint === width) continue;
        view.params.masterDetailBreakpoint = width;
        view.checkMasterDetailBreakpoint?.();
      }
    });
  });

  // The bottom bar on screen: the content, the « + » and the snackbar make room for it (theme.css).
  $effect(() => {
    document.documentElement.classList.toggle('bc-bottom-nav-on', bottomNav() && navigation.atRoot);
    document.documentElement.classList.toggle('bc-bottom-nav', bottomNav());
  });
  // iPad (task 2026-12-01-470): the folded sidebar, the blue list headers and the dive page in reading style (theme.css).
  $effect(() => {
    document.documentElement.classList.toggle('bc-ipad', ipad());
  });
  // iPad from 1180 pt (to-do #431): the sidebar stays open beside the views (NavRail.svelte); one open over the list when the
  // window grows (turned to landscape, Stage Manager) is folded first, which gives the screens behind back.
  $effect(() => {
    const docked = sidebarDocked();
    if (docked) untrack(closeSidebar);
    document.documentElement.classList.toggle('bc-sidebar-docked', docked);
  });

  // The Profil section exists for a Benthic+ account only; when the subscription ends while it is shown, the logbook comes back.
  $effect(() => {
    const on = isRelease && isSubscriber();
    untrack(() => {
      navigation.profile = on;
      if (!on && navigation.section === 'profile') showSection('logbook');
    });
  });

  // The Mac's menu item « Mon profil de plongeur… » is on while the diver has Benthic+; the separate profile window
  // reads the diver's line from the device's store (task 2026-11-18-277).
  $effect(() => {
    if (!desktopMac || sideWindow) return;
    const on = isSubscriber();
    /** @type {any} */ (window).benthicDesktop.setProfileAvailable?.(on);
    if (on) rememberHero(heroOf(logbook, benthicPlusAccount));
  });

  // The Mac's menu bar has « Colonnes » only while the window shows the table (1200 px, task 2026-12-18-621).
  $effect(() => {
    if (!desktopMac || sideWindow) return;
    /** @type {any} */ (window).benthicDesktop.setWideLayout?.(layout.desktop);
  });

  // The right to the desktop app (task 2026-11-27-414): checked again each time the network returns and when the account changes.
  $effect(() => {
    if (!accessEnforced || !access.ready || !connection.online) return;
    untrack(() => void checkDesktopAccess());
  });
  $effect(() => {
    if (!accessEnforced || !access.ready) return;
    const signedIn = benthicPlusAccount.signedIn;
    untrack(() => {
      if (signedIn !== access.signedIn) void accountChanged();
    });
  });

  // The diver's one name (1 December 2026): read from the server as soon as the account is known, and again for another account.
  $effect(() => {
    if (!benthicPlusAccount.signedIn) return;
    void benthicPlusAccount.email;
    untrack(() => void refreshAccountName());
  });

  onMount(() => {
    if (desktopApp) watchUpdates();
    // A .benthic file the system opened in this window (task 2026-12-11-572).
    const stopOpenBenthic = desktopApp ? /** @type {any} */ (window).benthicDesktop?.onOpenBenthic?.(openBenthicInWindow) : undefined;
    applyMotionTokens();
    // The Benthic+ account of the device (signed in, subscribed), whatever the place of the logbook. Once it is known, the offline
    // species list follows it (downloaded with Benthic+, deleted without; lib/species.svelte.js).
    loadBenthicPlusAccount().finally(() => {
      if (isRelease) import('./lib/species.svelte.js').then((m) => m.startOfflineSpecies()).catch((e) => console.error('Offline species', e));
    });
    void startDesktopAccess();
    // The desktop app's shortcuts and text size; the Mac's profile window stops there (task 2026-11-18-277).
    startDesktopShell();
    // A language picked while the app runs: Framework7's dialog buttons and the notifications follow it.
    startLanguageFollow(() => f7, { notifications: !sideWindow });
    // Framework7 renders dialog and toast texts as HTML: every text becomes text again (security assessment, E1).
    guardFramework7Html(f7);
    // The pressed state (to-do #342): Framework7's ripple on the app's own pressable elements too (menu options, tabs, role=button).
    extendRippleElements(f7);
    // Framework7 drops a click on another element than the one last touched: only for the touch it remembers (lib/tap.js).
    guardFrameworkClicks(f7);
    if (sideWindow) {
      enableDialogFit(f7);
      return;
    }
    // Dialog buttons stacked when they do not fit on one line (task 2026-11-14-143).
    enableDialogFit(f7);
    // Action sheets: every choice on one line, the text a little smaller if needed (10 December 2026).
    enableActionsFit(f7);
    f7ready(() => {
      // Navigation (docs/architecture.md, section 13): the guard on every router, the swipe back under it, the
      // pages kept in the order of the history, the trace, and the check of the page once each navigation has settled.
      enableRouterGuard(f7);
      enableSwipeBack(f7);
      enablePageOrder(f7);
      watchNavigation(f7);
      startNavHealth({ report: (message) => reportError('js', new Error(message)) });
      f7.on('routeChanged', (/** @type {any} */ to) => noteLog('route', to?.path ?? ''));
      // iPhone and iPad (task 2026-12-05-516): white status bar icons over the blue band.
      if (Capacitor.getPlatform() === 'ios') {
        followStatusBar({
          setLight: (light) => BenthicCore.statusBarStyle({ light }).catch((e) => console.error('Status bar', e)),
          on: (event, listener) => f7.on(event, listener),
        });
      }
    });
    enableBackButton();
    // High contrast when the system asks for more contrast (task 2026-11-14-149).
    followContrast({
      readLevel: () => BenthicCore.contrastLevel().then((r) => r.level),
      onResume: (listener) => void CapacitorApp.addListener('resume', listener),
    });
    enableTopBarScroll();
    enableDeepLinks();
    startFlightReminder();
    if (isRelease) {
      // The maintenance notifications follow the reminders: read the inventory once at start so that they are right.
      import('./lib/maintenance-notify.js')
        .then((m) => m.startMaintenanceNotifications())
        .then(() => import('./lib/inventory.svelte.js'))
        .then((m) => m.loadInventory())
        .catch((e) => console.error('Inventory', e));
      // The same for the documents that expire (task 2026-11-19-309).
      // The world map of dive sites (task 2026-11-19-315): the terms once per version, then the account's sites sent when they change.
      startSharedSites();
      import('./lib/document-notify.js')
        .then((m) => m.startDocumentNotifications())
        .catch((e) => console.error('Documents', e));
    }
    enableAccessibility();
    enableDetailPageCleanup();
    enableModalCleanup();
    trackSection();
    enableSectionSwipes();
    // The settings are applied and the logbook is loaded from main.js, before
    // the screens are built.
    mark('onMount');
    // The list and settings of the removed offline maps (the files themselves are deleted by the plugin at start).
    deviceStore.removeItem('bc.offlineMaps');
    deviceStore.removeItem('bc.offlineMapsSettings');
    // The logbook's commands (new, rename, close), from the keyboard and the Mac's menu bar.
    const stopCommands = enableLogbookCommands();
    if (!sideWindow) {
      void loadTransition();
      // « Carnet fermé » or, in the release edition, the plan screens: which one depends on whether the logbook was ever opened.
      if (noLogbook) void refreshRecent();
    }
    return () => {
      stopCommands?.();
      stopOpenBenthic?.();
    };
  });
</script>

{#if sideWindow}
<App {...f7params}>
  <Views class="safe-areas">
    <View id="view-profile-window" main url="/profile/gear/" />
  </Views>
</App>
{:else}
<App {...f7params}>
  <!-- Tablet, both orientations: the rail (Android) or the sidebar (iPad). Android phone: the
       bottom bar; iPhone: the tab bar (task 2026-11-14-127). The account sheet: phones and
       Android tablets (tasks 2026-11-14-120, 126, 127); on iPad a popover from the sidebar (task 2026-11-30-463). The ☰ side menu only remains for a
       window between the phone and tablet layouts that has no rail. -->
  <!-- The menu bar of Windows and Linux (task 2026-12-14-597); the Mac has the system's. -->
  {#if desktopApp && !desktopMac}<MenuBar />{/if}
  {#if layout.rail}<NavRail />{:else if !bottomNav()}<NavMenu />{/if}
  {#if layout.desktop}<DesktopAccountSheet />{:else if bottomNav() || layout.rail}<AccountSheet />{/if}
  {#if bottomNav() && navigation.atRoot}<NavigationBar />{/if}
  <AccountManageDialog />
  {#if layout.desktop}<BackupDialog />{/if}
  <SyncFailureSheet />
  {#if isRelease}<SharedSitesTerms />{/if}
  <ConflictHost />
  {#if isRelease}<AccountSyncHost />{/if}
  <QrReceived />
  <ValidationConfirm />
  <FileImportProgress />
  <FileExportProgress />
  <BenthicImportOverlay />
  <!-- A .benthic file opened from the system: add or replace (task 2026-12-11-572). -->
  <BenthicOpenDialog />
  {#if showRoute}<RouteBadge />{/if}
  {#if devAccounts}{#await import('./components/DevToolsHost.svelte') then { default: DevToolsHost }}<DevToolsHost />{/await}{/if}
  <Welcome />
  <DemoHost />
  <!-- A permission's explanation, asked at first use (task 2026-12-26-679), and Android's refused camera. -->
  <PermissionHost />
  <!-- The beta testers' « Feedback » tab (task 2026-12-11-579) is not shown since 1.0.1 (Christian, 31 December 2026): it was for
       the beta only. components/FeedbackHost.svelte stays for a permanent feedback tool (to-do #407). -->
  <!-- Desktop: with the logbook closed (« Fermer le carnet ») the window shows its start screen. The release edition shows « Pour commencer » (task 2026-11-16-228). -->
  <!-- Desktop, release edition (Christian, 11 December 2026): until the account's right is read (access.ready, a call to the
       core), the window shows its plain background, so the last logbook never flashes before « Pour commencer ». -->
  {#if accessEnforced && !access.ready && !noLogbook}<div class="bc-desktop-start-cover" aria-hidden="true"></div>{/if}
  <!-- The logbook closed: « Carnet fermé », unless the release edition's activation comes first (no plan, nobody signed in). -->
  {#if desktopApp && noLogbook && (!isRelease || logbooks.recentLoaded) && !(isRelease && activationScreen(true, doc.on || logbooks.recent.length > 0) !== '')}<DesktopLogbookClosed />{:else if desktopApp && ((isRelease && ((noLogbook && logbooks.recentLoaded) || activationScreen(false) !== '')) || logbooks.transitionPending)}<DesktopFirstLaunch />{/if}
  {#if desktopApp && logbooks.newDialog && !noLogbook}<DesktopNewLogbook current={getLogbookName() || t('desktopLogbooks.mainName')} dives={logbook.dives.length} initialName={logbooks.newName || t('desktopLogbooks.new.defaultName', { year: new Date().getFullYear() })} onexport={exportBeforeNew} onreplace={replaceWithEmpty} onclose={newDialogClosed} />{/if}
  {#if desktopApp}<DocumentHost />{/if}
  {#if desktopApp && !sideWindow}<DesktopAccessBanner />{/if}
  <!-- « Mise à jour prête » (task 2026-12-08-558): the downloaded packages only, never a store package (desktop/updates.cjs). -->
  {#if desktopApp && !sideWindow}<DesktopUpdateNotice />{/if}
  {#if desktopApp && logbooks.renameDialog}{#await import('./components/RenameLogbook.svelte') then { default: RenameLogbook }}<RenameLogbook initialName={getLogbookName() || displayName(logbooks.current ?? { name: '' }, t)} onsave={renameLogbook} note={renameNote} taken={renameRefusal} failure={renameFailure} onclose={() => (logbooks.renameDialog = false)} />{/await}{/if}
  <Views tabs class="safe-areas {layout.rail ? 'bc-tablet' : ''}" style="--f7-page-master-width: {listWidth}px; --bc-no-dive: '{t('tablet.noDive')}'">
    <View id="view-logbook" main tab tabActive url="/" routes={logbookRoutes} masterDetailBreakpoint={masterDetailWidth(layout.split)}>
      <!-- At start, the pane beside the list shows the skeleton of the detail until its first dive opens (navigation.paneOpening). -->
      {#if layout.split && navigation.paneOpening && !logbook.welcome && !(desktopApp && noLogbook)}
        {#if paneSnapshot}
          <!-- The detail kept at the last start, in the real page's look; inert until the real dive opens over it (lib/detail-snapshot.js). -->
          <div class="bc-pane-opening bc-pane-opening--snapshot" class:bc-pane-opening--desk={layout.desktop} inert aria-hidden="true">
            <DiveDetail f7route={{ params: { id: String(paneSnapshot.detail.id) }, url: diveUrlOfCore(paneSnapshot.detail.id) }} f7router={null} preview={paneSnapshot.detail} />
          </div>
        {:else}
          <div class="bc-pane-opening" class:bc-pane-opening--desk={layout.desktop}><DiveDetailSkeleton desk={layout.desktop} /></div>
        {/if}
      {/if}
    </View>
    <View id="view-sites" tab url="/sites/" />
    <!-- Profil (Benthic+, task 2026-11-23-347): the diver profile, after Sites; it exists only for a subscriber. -->
    <!-- A wide screen opens on its default pane (Informations) at once: replacing the home page in place at start raced with the
         view's own start and left two current pages on a loaded tablet (report 35). -->
    {#if navigation.profile}<View id="view-profile" tab url={profileFirst()} />{/if}
    <View
      id="view-statistics"
      tab
      url="/statistics/"
      routes={statisticsRoutes}
      masterDetailBreakpoint={masterDetailWidth(layout.split)}
      style="--f7-page-master-width: {statisticsListWidth}px; --bc-no-dive: '{t('tablet.noStatistic')}'"
    />
    <View id="view-tools" tab url="/tools/" />
    <View id="view-account" tab url="/account" routes={accountRoutes} masterDetailBreakpoint={masterDetailWidth(layout.split)} />
  </Views>
</App>
{/if}

<style>
  @layer bc.components {
    .bc-desktop-start-cover {
      position: fixed;
      inset: 0;
      z-index: 6200;
      background: var(--bc-background);
    }

    /* Tablet: the views leave room for the sidebar or the rail (NavRail.svelte). */
    :global(.views.bc-tablet) {
      /* The rail or sidebar takes the left safe area (camera cut-out in
         landscape): the pages beside it must not add it again. */
      --f7-safe-area-left: 0px;
      margin-left: calc(var(--bc-nav-width) + var(--bc-safe-left));
      width: calc(100% - var(--bc-nav-width) - var(--bc-safe-left));
    }
    /* iPad (task 2026-12-01-470): the sidebar is folded behind a button and opens over the list; the views take the width. */
    :global(html.bc-ipad .views.bc-tablet) {
      --f7-safe-area-left: var(--bc-safe-left);
      margin-left: 0;
      width: 100%;
    }
    /* iPad from 1180 pt (to-do #431): the sidebar stays open, the views beside it, as beside the Android rail. */
    :global(html.bc-ipad.bc-sidebar-docked .views.bc-tablet) {
      --f7-safe-area-left: 0px;
      margin-left: calc(var(--bc-nav-width) + var(--bc-safe-left));
      width: calc(100% - var(--bc-nav-width) - var(--bc-safe-left));
    }
    /* iPad: the Carnet's list 320 pt wide in portrait (tablette-plongee-lecture-portrait); 340 in landscape on a phone held sideways
       with the iOS tablet layout; 442 on an iPad in landscape (below, Christian, 15 December 2026; tablette-carnet draws 340). */
    :global(html.bc-ipad .views.bc-tablet #view-logbook) {
      --f7-page-master-width: 340px;
    }
    /* Portrait and landscape from html.bc-portrait, not the orientation query: the keyboard shortens the window (lib/layout.svelte.js). */
    :global(html.bc-ipad.bc-portrait .views.bc-tablet #view-logbook) {
      --f7-page-master-width: 320px;
    }

    :global(:where(html:not(.bc-desktop-app, .bc-portrait) .views.bc-tablet #view-logbook)) {
      --f7-page-master-width: 360px;
    }
    /* Tablets in landscape: the Carnet's list 30 % wider, 468 dp on Android (360 + 30 %) and 442 pt on iPad (340 + 30 %).
       Christian's decision of 15 December 2026, which wins over the mock-ups on this point (android-tablette-* and
       tablette-carnet draw the old 360 and 340). Portrait, phones held sideways (html without .bc-tablet-screen), the desktop
       app and the other sections keep their widths. */
    :global(html.bc-tablet-screen:not(.bc-ipad, .bc-portrait) .views.bc-tablet #view-logbook) {
      --f7-page-master-width: 468px;
    }
    :global(html.bc-tablet-screen.bc-ipad:not(.bc-portrait) .views.bc-tablet #view-logbook) {
      --f7-page-master-width: 442px;
    }
    /* Réglages: the list as wide as its longest name and summary on one line, measured in French and English (« Voyages ·
       champs affichés et masqués » needs 43 px more than the 340 of android-tablette-reglages-*: Christian, 30 November 2026). */
    :global(:where(html:not(.bc-desktop-app) .views.bc-tablet #view-account)) {
      --f7-page-master-width: 384px;
    }

    /* Logbook, list and dive side by side (Framework7 master-detail). */
    /* Adaptive pages: the desktop layout of a master route fills the view, with no list column's width or border. */
    :global(.view-master-detail .page-master:is(.bc-desktop-statistics, .bc-desktop-settings)) {
      width: 100%;
      border-right: 0;
    }
    /* ... and no detail pane or empty-pane notice beside it (a detail opened in the tablet layout comes back when the window narrows). */
    :global(.view-master-detail:has(> .page-master:is(.bc-desktop-statistics, .bc-desktop-settings)) > .page-master-detail:is(.bc-settings, .bc-statistics-result, .bc-statistics-dives, .bc-statistics-chart, .bc-statistics-heatmap, .bc-pane-empty, .bc-dive-detail, .bc-desktop-selection)),
    :global(.view-master-detail:has(> .page-master:is(.bc-desktop-statistics, .bc-desktop-settings))::after) {
      display: none;
    }
    /* A screen opened over the section (the profile, an equipment piece, About's pages) is a detail page to Framework7 too:
       over the full-width desktop page it takes the whole view. Hidden, it measured 0 wide (bug of 19 November 2026). */
    :global(.view-master-detail:has(> .page-master:is(.bc-desktop-statistics, .bc-desktop-settings)) > .page-master-detail:not(.bc-settings, .bc-statistics-result, .bc-statistics-dives, .bc-statistics-chart, .bc-statistics-heatmap, .bc-pane-empty, .bc-dive-detail, .bc-desktop-selection)) {
      inset: 0;
      width: 100%;
      z-index: 1000;
    }
    /* ... and it is not a pane's first screen: its Back button stays (nothing else leads back to the page under it). */
    :global(.view-master-detail:has(> .page-master:is(.bc-desktop-statistics, .bc-desktop-settings)) > .page-master-detail-root:not(.bc-settings, .bc-statistics-result, .bc-statistics-dives, .bc-statistics-chart, .bc-statistics-heatmap, .bc-pane-empty, .bc-dive-detail, .bc-desktop-selection) .navbar .left),
    :global(.view-master-detail:has(> .page-master:is(.bc-desktop-statistics, .bc-desktop-settings)) > .page-master-detail-root:not(.bc-settings, .bc-statistics-result, .bc-statistics-dives, .bc-statistics-chart, .bc-statistics-heatmap, .bc-pane-empty, .bc-dive-detail, .bc-desktop-selection) .navbar .left .back) {
      display: flex;
    }
    :global(.view-master-detail .page-master-detail) {
      background: var(--bc-surface);
    }

    /* Android download panes: the computers are white cards on the page background. */
    :global(.md .view-master-detail .page-master-detail:is(.bc-download, .bc-download-failed)) {
      background: var(--bc-background);

      :global(.navbar-bg) {
        background: var(--bc-background);
      }
    }

    /* First screen of the detail pane (what a row of the list opened): no Back button, the list stays on screen.
       The download pages keep their ✕: it closes the task (back to the previous pane).
       A screen opened from inside the pane keeps its ← (lib/pane-history.js). */
    :global(.view-master-detail .page-master-detail-root:not(.bc-download, .bc-download-failed) .navbar .left .back) {
      display: none;
    }

    /* No ☰ button on a tablet and no Back button beside the list: no empty button bubble (iOS). */
    :global(.views.bc-tablet .navbar .left:not(:has(a, button))),
    :global(.view-master-detail .page-master-detail-root:not(.bc-download, .bc-download-failed) .navbar .left) {
      display: none;
    }

    /* Without a button before it, the title keeps the side margin of the pane. */
    :global(.views.bc-tablet .navbar .left:not(:has(a, button)) + .title),
    :global(.view-master-detail .page-master-detail-root:not(.bc-download, .bc-download-failed) .navbar .left + .title) {
      margin-left: 16px;
    }

    /* The release edition's empty logbook in portrait: the list pane is the whole width, under the band (task 224). */
    @media (orientation: portrait) {
      :global(.view-master-detail:not(:has(.page-master-detail)):has(.bc-release-empty)) {
        --f7-page-master-width: 100%;
      }
    }

    /* At start, the first dive on its way: its skeleton instead of « nothing chosen » (gone once a page shows in the pane). */
    .bc-pane-opening {
      position: absolute;
      inset: 0 0 0 var(--f7-page-master-width);
      z-index: 1;
      overflow: hidden;
      padding-top: calc(var(--f7-safe-area-top) + var(--f7-navbar-height));
      background: var(--bc-surface);
      pointer-events: none;
    }
    /* The kept detail is a whole page (its own bar): no room to leave for the navigation bar. */
    .bc-pane-opening--snapshot {
      padding-top: 0;

      /* Beside the list the real page has no Back (Framework7 hides it on the detail root): the kept one neither. */
      & :global(.navbar .left) {
        display: none;
      }
    }
    .bc-pane-opening--desk {
      padding-top: 0;
      background: var(--bc-background);
    }
    :global(.view-master-detail:has(.page-master-detail)) .bc-pane-opening,
    :global(.view:not(.view-master-detail)) .bc-pane-opening {
      display: none;
    }

    /* Nothing chosen yet. */
    :global(.view-master-detail:not(:has(.page-master-detail))::after) {
      content: var(--bc-no-dive);
      position: absolute;
      inset: 0 0 0 var(--f7-page-master-width);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: var(--bc-surface);
      color: var(--bc-text-2);
      font-size: 16px;
      text-align: center;
    }
  }
</style>
