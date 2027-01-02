# Changelog

All notable changes to Benthic are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the app uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). This file is updated at
each release; the app's own "What's new" list (About) describes the current version
in fewer words.

## [Unreleased]

## [1.0.4] - 2027-01-02

### Fixed

- Android and desktop: every floating action button (the logbook's « + », the gear, weight-type, cylinder-type,
  plan, trip, certification and site lists, the dive gallery) has the Material 3 primary container colour, #D4E2F2
  with a #114477 icon (dark theme: #1E3552 with #D4E2F2), as task 696 asked; they had kept the grey #EBEAE5.

## [1.0.3] - 2027-01-02

### Changed

- iPhone and iPad: the Benthic+ purchase screens end their renewal terms with links to the terms of use and the privacy
  policy, in the app's language (App Store guideline 3.1.2, review of 1.0.1).
- App Store: each description ends with a link to the terms of use.

## [1.0.2] - 2027-01-01

### Changed

- iPad: from 1180 pt wide (an 11-inch iPad in landscape and wider) the sidebar stays open beside the views, with no sidebar
  button, as the Android rail; narrower windows keep it folded (to-do #431).
- The lifetime Benthic+ offer no longer shows the « Meilleure valeur » badge (to-do #432).
- Android: the floating « + » button takes Material 3's primary container colour (task 696).
- The review request comes after one dive, at most every 40 days, with no wait after the first opening.

## [1.0.1] - 2026-12-31

### Changed

- The beta testers' « Feedback » tab is no longer shown, on any device: it was for the beta only. The component stays for a
  permanent feedback tool (to-do #407).

## [1.0.0] - 2026-12-31

First stable release. The app is the same as 1.0.0-rc.2; the app's « Nouveautés » keep the lines of 1.0.0-rc.2.

### Changed

- About: copyright year 2027 (the public site's footer too).
- Public site: `robots.txt` lets every robot index the site (`SITE_INDEX` removed).

## [1.0.0-rc.2] - 2026-12-30

Second release candidate of 1.0.0.

### Added

- Species page (Benthic+, tasks 692 and 693): when the device is online, the whole Wikipedia article is shown under the
  summary, sections and images included, from the Benthic server's cache (`GET /v1/species/article`); offline, the
  summary stays. The server never asks Wikipedia on its own: the cache is refreshed from the admin console only. A
  source in another language is marked as automatically translated, with its original language.
- Species page (Benthic+, task 695): the species photo opens full screen in the platform's photo viewer, followed by the
  diver's photos of that species; the species photo has no actions and shows its names and credit. A « Vos photos »
  thumbnail opens the same series at that photo.

### Changed

- Dialogs (task 689): the questions before replacing a logbook, importing a Benthic file or leaving without saving offer
  fewer choices, with one filled main button.
- Phone species list (task 691): 96 px pictures, the number of dives and the last date on two lines.
- Public site comparison table (task 690): trip page, species, merge, gas tools and diver profile rows.
- Store listings: new Google Play and App Store texts in every language, without price.

### Fixed

- Android tablet species page (task 694): the photo and the names fill the column's width (side by side from 600 px,
  stacked under it), with no empty space beside them.
- iPhone and iPad photo viewer: a long back label (species name, trip place) stays on one line and is cut short.

## [1.0.0-rc.1] - 2026-12-29

First release candidate of 1.0.0.

### Added

- Flight wait on iPhone, iPad and desktop (task 683): the logbook shows « Avion dans … » until the wait before flying is
  over, as on Android; tapping it opens Désaturation.
- iPad (Benthic+, task 685): Profil › Entretien shows what is due and, beside it, the sheet of the chosen piece, in the
  iPad's style.

### Changed

- Dive computers download over Bluetooth only, on every platform: the USB path (Android's USB serial cables, the
  desktop's serial ports and USB HID computers) is turned off (`USB_DOWNLOADS` in `app/src/lib/usb.js`). The download
  screen no longer lists plugged devices nor remembered USB computers, and the desktop's hint names Bluetooth only.
- Android tablet maintenance reminder (Benthic+, task 687): the piece's name is the title, under a « Rappel d'entretien »
  overline; « Retirer le rappel » sits apart on the left, with a crossed-out bell.
- Trip page (task 684): a dark gradient over the large cover keeps the name, the dates and the buttons readable on a
  light photo, with or without a photo.
- Species (Benthic+, task 682): thumbnails 25 % larger in the lists and the search; in a dive's Notes tab, « Faune et
  flore » shows the species as cards with a large picture.
- Version numbers: a pre-release such as 1.0.0-rc.1 keeps the desktop's update feed on `latest.yml`
  (`detectUpdateChannel: false`), so installed desktop apps update to it; Apple receives 1.0.0 (numbers only).

### Fixed

- Desktop full-screen profile: when zoomed in, click and drag with the mouse moves it sideways.
- Trips list: the cover effect no longer loops on its own writes (effect_update_depth_exceeded, reported by the Android
  tablet since 0.12.0).

## [0.18.0] - 2026-12-26

### Added

- Species page (Benthic+, task 678): a « Répartition » section lists the fresh-water ecoregions (FEOW) and the seas (IHO)
  where the species was recorded, in the server's order, most records first; the dive site's area comes first. Marine
  Regions is credited for the seas in the species credits.
- Add a species (Benthic+): species living near the dive site come first, online and offline; marine species are ranked
  by IHO sea and fresh-water species by FEOW ecoregion; online results are grouped into « Signalées dans cette région »
  and « Ailleurs » (the server's `inRegion`).
- Tips (task 680): one-time bubbles point out features a diver may not find alone (selecting several dives, profile
  values, grey fields, service reminders); Réglages › Affichage › Aide turns them off or shows them again.
- Kit from a dive's equipment (Benthic+, task 681): a dive's Kit card always shows « Mettre à jour » (the kit takes the
  dive's equipment; off while the dive's pieces are already the kit's) and « Nouveau kit », each with « Annuler »; past
  dives keep their equipment.
- Empty logbook on phones and tablets (task 679): « Explorer un carnet d'exemple » opens a sample logbook; « Télécharger
  mes plongées » is a blue button.

### Changed

- Permissions (task 679): nothing is asked at first launch; location, camera and Bluetooth are asked the first time they
  are needed, after a short explanation screen, and a refused permission shows how to allow it in the system settings or
  how to go on without it. The Bluetooth permission screen of the download follows the Android phone and tablet mock-ups.
- Phone dive detail (task 674): Informations, Équipement, Gaz, Notes and Carte are real tabs, each showing its own
  content instead of one long page; the cards follow the tab mock-ups for Android and iPhone.
- Turning a phone to landscape no longer opens the dive profile full screen; the ⤢ button does.
- The permanent help lines under the profile and above a dive's fields are removed (replaced by the tips). The planner
  button opened from a dive is called « Simplifier le profil » and shows a profile icon.
- Gear service (Benthic+): a piece with no reminder shows a Service card with « Noter un entretien » and « Ajouter un
  rappel »; on phones, a piece's service page shows its type and name in large type, the pencil and the ⋮ menu at the
  top, and the history in a card.
- Offline species search (Benthic+): the list holds the 3,000 most observed species (from the full production import,
  algae admitted, microscopic and shore plants left out); it is no longer shipped in the app but downloaded with
  Benthic+, in the app's language, with its photos (large photos over Wi-Fi only).
- Add a species: the search field stays at the top while the results scroll.
- The Android phone's empty logbook has no ⋮ menu, as its mock-up draws it.
- Privacy policy and Benthic+ terms, in 8 languages: Benthic+ uses the species logged at dived sites.
- Releases: Android builds are published on Google Play's internal and alpha tracks (`tools/dev/play-publish.mjs`);
  TestFlight's « What to Test » holds every release note, Benthic+ and desktop lines prefixed, with a link past 4,000
  characters.

### Fixed

- Equipment: a dive computer's dive count counts only the dives of its exact model, no longer those of a longer model
  name that contains it (a « Shearwater Perdix » counted the dives of a « Shearwater Perdix AI »).
- Add a species: a common name that several results share is treated as generic and no longer puts one of them on top
  as an exact match.
- « Ajouter une espèce » no longer says « Sans réseau » when the network works but the Benthic server does not answer.
- A « B+ » label no longer shows by mistake next to some titles (Photos et vidéos, Faune et flore, the site map): it was
  a mock-up annotation.

## [0.17.0] - 2026-12-24

### Added

- Fauna and flora (Benthic+ only): the species seen on a dive and on a trip, and the « Espèces observées » list. A
  catalogue of aquatic species searched on the server, with an offline list of the 1,200 most observed
  (`app/src/assets/species-offline.json`) for searches without a network; photos with their credits; descriptions from
  Wikipedia, with AI translations into French, German and Spanish; a drawing per group of species when there is no photo;
  a genus or family name tag for species without a common name; a species page before adding it to the dive; adding a
  species yourself, with a photo or a drawing.
- Five new equipment types, each with its icon: Boots, Slate, Snorkel, Speargun and Transmitter (task 652); the
  equipment import of other logbooks recognises them too. The site's Synchro slide shows pictures of the app.
- Trip photo in full screen (task 659): a photo of a trip opens full screen with Share and Download; its dive, under the
  photo, opens the dive; a swipe shows the trip's other photos; the desktop has arrows. Download saves the original to
  Photos (to Downloads on a computer) with « Annuler », which deletes the copy; Android 7 to 9 asks for storage access.
- Edit trip (tasks 644 and 645): a photo's « × » deletes it from the logbook on every device, with « Annuler »; the
  original stays in the gallery or folder.
- Trips: the trip type « Certification ».
- Dive profile: an icon for every dive computer event type (task 672): deep stop, ceiling broken, no-deco limit, oxygen
  toxicity, workload and more; a gas change shows a redrawn cylinder.
- Benthic+ for life at 30 % off for Benthic Desktop buyers: 34.99 USD instead of 49.99 USD, through a second product,
  `app.benthicdivelog.plus.lifetime.desktop` (App Store non-consumable, Google Play one-time product; the Android plugin
  treats it as INAPP like the first). The server says whether the account owns Benthic Desktop (`GET /v1/account`
  `lifetimeDesktopDiscount`) and checks it again at the purchase (`NOT_ELIGIBLE` otherwise); both products give the same
  lifetime right and restore the same way. The offer's « À vie » card then reads « 34,99 $ US » under « 49,99 $ » struck
  through, with « Rabais de 30 % pour les acheteurs de Benthic Desktop », and the button buys the discounted product;
  « Découvrir Benthic+ » in Benthic Desktop reads « …ou 34,99 $ US une fois, à vie, avec votre rabais Benthic Desktop ».
  The website keeps 49.99 USD.
- Benthic+ for life (`app.benthicdivelog.plus.lifetime`): 49.99 USD once, no renewal, the same features as the yearly
  subscription. A non-consumable in the App Store and a one-time product in Google Play (the Android plugin queries and
  restores INAPP purchases next to the subscription, and acknowledges them); the server verifies it and grants Benthic+
  with no end. The offer shows two cards, « Par an » (the default) and « À vie », and one button that follows the card;
  « Voir les offres » opens it in subscriber mode for a yearly subscriber; « Gérer le compte » shows « Forfait » for a
  lifetime owner, and while a yearly subscription still renews, a reminder to cancel it in its store, and after the
  purchase the alert « Benthic+ à vie est actif ». Benthic Desktop: « Achat unique » with no renewal date, and the lifetime
  price in « Aucun forfait actif » and « Découvrir Benthic+ ». The website: the lifetime line on the plan cards and the
  comparison, a Help item, and the Conditions' section « Benthic+ à vie » with the 90-day notice before any end of service.

### Changed

- iPad: a dive's page is wider (a 640 pt column with 24 pt margins, the same for every tab); « Photos et vidéos » is an iOS
  grouped block with the photo count on its own line and « Tout voir ».
- Fauna and flora on Android phones, iPhone and iPad follow their mock-ups (sheet heights, header drawings, « Votre
  photo, de cette plongée » pill, catalogue drawing can be taken back, outline bin also on Android tablets).
- Trip photos are larger, in a 3-column grid, on the trip and in « Modifier le voyage »; a trip with exactly six photos
  shows all six.
- Trip list (tasks 656 and 657): only the newest trip keeps its large card, with a 200 px cover; older trips are compact
  cards; a trip without a cover shows a photo icon. The desktop list is aligned the same way.
- Trips: the trip types are offered in alphabetical order, in every language.
- Dive profile: the « Plafond calculé » layer fills the area above the computed ceiling in violet, as « Déco » does in red
  (task 646).
- Profile on Android (task 660): the diver's name, dive count and Benthic+ are in the blue header, as on the other pages;
  « N plongées depuis » counts up to the highest dive number of the logbook, since the year of the lowest-numbered dive;
  the emergency card is pale pink and the « Informations » row says what it holds.
- Snackbars are centred across the window, on tablets too.
- Feedback: the description is required again.
- The Subsurface pin moves from a156ece90 to e6ebf3c5e (December 2026); the roundtrip suite gains two sample logs (100).
- Site: the Synchro slide names Benthic+, which syncs, in every language; Benthic Desktop's « Taille réelle » slide shows
  the MacDive dive Rockport Wall captured from the desktop app; the carousels' text and picture are centred with a fixed
  gap.
- Benthic+ costs 12.99 USD a year (was 14.99): the app's fallback prices read « 12,99 $ US (environ 1 $ par mois) » in
  every language, as do the site's plan cards, the comparison and the store listings.
- The desktop app sold alone is renamed « Benthic Desktop » (was « Benthic Bureau ») in the app, the site, the privacy
  policy, the terms of sale and the docs. Stored identifiers (`bureau` plan, `benthic-bureau` analytics id, the site's
  `/bureau` addresses) keep their names.
- Benthic Desktop in Canada: 39.99 CA$ (the purchase page's test stub and its analytics check follow).

### Removed

- The Mac App Store: Benthic Desktop is sold only on the website (Paddle), on macOS as elsewhere. The `mas` build target,
  its CI job, entitlements, StoreKit helper, `desktop/mas-store.cjs` and `desktop/mas-access.cjs`, the app's
  `lib/desktop-store*.js`, « Restaurer les achats » on the Mac, the « Merci ! » and « Benthic Desktop est à vous » screens,
  « Achat unique dans l’App Store » and their strings and tests.

### Fixed

- Downloaded dives: the time to surface (TTS) and the remaining bottom time (RBT) no longer drop to zero at dive computer
  events (from the Subsurface pin).
- Dive profile: ppO₂ samples with no value are left out of the curve instead of being drawn at 0.
- Dive profile: the first gas change in the dive's first minute is the start gas, not a gas change.
- Dive profile: an event's bubble goes below its icon when the chart has no room above (low battery near the surface).
- Profile: the number of trips also counts trips with no dive, as the list does.
- Edit trip: an empty menu says « Aucun » or « Aucune » in its field's gender (country, type and time zone).
- Navigation tests: the e2e flows follow the current screens (the site edit form from the Android sheet's ⋮ menu, the
  tablet's master column, the units saved with the logbook reset between blocks).

## [0.16.1] - 2026-12-21

### Changed

- Dive profile, value bubbles at the cursor: each bubble sits below and to the right of its dot (south-east), flipped
  near the right or bottom edge of the profile.
- Trip: « Souvenirs » always shows, with the « J'y retournerais » toggle alone on its row when the trip has no souvenir,
  even before the trip has a Benthic file.
- Gas tab: the old « Changements de gaz » line is removed (each cylinder already shows the depth and time of its switch),
  with its helpers and translation keys; litres per minute are written « L/min » everywhere.
- Gas tab, desktop: the cylinder tiles shrink as the mock-up draws them, so that the « Au départ / À la sortie » legend
  stays on the tiles' line in the detail pane.
- Profile events: the mark of an alert that lasts (ascent too fast…) sits in the middle of its red stretch.
- Several computers on one dive: the « Autres ordinateurs » layer button, when on, is tonal grey with an outline; the
  other computer's name is placed where it clears both curves; in the full-screen profile (tablet and desktop) the layer
  buttons follow the computer selector.

### Fixed

- Dive profile, layer buttons (Température, Gaz, Déco…): a chosen button was filled with its curve's colour; it is now
  outlined, its check and text in that colour, on the card, with a light tint in full screen, as in the mock-ups of
  tasks 635 to 641. The phone's sheet gets the same outlined 32 px chips and the full « Température » label, and its
  chips keep the same width on and off; the 8 px before a chosen chip's check applies only where an unchosen chip drops
  the room of its check (one column, iPad reading, desktop).
- First tap ignored (« parfois le premier clic ne fait rien »), three causes:
  - an Android WebView gives no click once the finger has slid past its slop, even where nothing scrolls (a click at
    6 px, none at 9 px on the tablet). `lib/tap.js` now follows every touch of the window: a touch on a control lifted
    within 12 px that gets no click from the browser is clicked by the app, unless it scrolled something, stopped a
    scroll still gliding, lasted as long as a long press, had a second finger or was refused by the code;
  - Framework7 dropped a click on another element than the one the last touch began on and remembered that element
    after its touch, so a mouse click after a touch that scrolled was dropped and a control drawn again under the finger
    lost its click. Its filter is now asked only for the click of the touch it remembers, on another control;
  - the backdrop of a closing dialog, sheet, popup or action sheet kept taking the touches of the whole screen during
    its 400 ms fade.
  `tests/e2e/first-tap.mjs` replays each case on the phone and the tablet.

## [0.16.0] - 2026-12-21

### Added

- Dive profile, values at the cursor: touching or hovering over the profile shows a bar above it with the time, depth and
  temperature, then what the dive computer recorded at that moment (NDL, or in deco the stop and TTS, and CNS), with a dot
  and a value bubble on each curve shown. The façade exports the computer's per-sample NDL, TTS, stop, deco flag and CNS.
- Dive profile, « Déco » layer: the stops the computer required. The ceiling is split into the computer's stop and the
  calculated ceiling, now « Plafond calculé », in violet.
- Dive profile, « Pression » layer: one curve per cylinder with at least three logged pressure readings (transmitter),
  on its own right-hand axis, with dots, bubbles and one item per cylinder in the values bar.
- Dive profile, rebreather: « Cellules O₂ » (one curve per O₂ cell the computer recorded) and « Consigne » (the setpoint
  as a step line) layers, with a ppO₂ scale.
- Dive profile, computer events: bookmarks, gas changes, ascent too fast, missed stop, ppO₂, battery… are marked on the
  curve (alerts in amber, a red stretch for an alert that lasts, count badges for close marks); touching a mark reads it,
  and the event at the cursor appears in the values bar.
- Dive profile, several computers on one dive: a selector above the profile chooses which computer's curve and layers
  are drawn (the dive's values stay the main computer's, the choice is not kept), and an « Autres ordinateurs » layer
  draws the other computers' depth as a grey dashed line, shown at the cursor.
- Full-screen profile: a Share button, as a PDF (profile and values) or a WebP image.
- Dive sheet: « Déco de l'ordinateur », the deco model and gradient factors the computer used, when it recorded them;
  under each computer, a collapsed « Données de l'ordinateur » row with what it recorded (firmware, battery, serial…).
- Dive sheet: « Profondeur moyenne » after OTU, and « Moy. » in the values bar, the running average from the start to the
  cursor.
- Gas tab: each cylinder shows what it gave (pressure, and litres on the desktop) or « non utilisée », and the depth and
  time of each switch to its gas; « Consommation » has one row per cylinder breathed (pressure used, litres, SAC).
- Benthic+: importing a MacDive or UDDF file puts the gear it lists into the inventory, each piece once (an existing piece
  with the same type and brand and model, or serial, is reused), and ties each imported dive to the gear it used; the
  closing message says how many pieces were added. Without Benthic+ nothing of the gear is read or kept.
- Certifications on a phone: swipe left or right to the previous or next certification, in the list's order.
- Certifications: the National Association for Cave Diving (NACD) and its levels in the list of agencies.
- Mac App Store: Benthic Bureau can be bought and restored with StoreKit, with the « Merci ! » sequence after a purchase.

### Changed

- Full-screen profile on phones and tablets: a back arrow (Android) or chevron (iOS) left of the title replaces the ✕;
  a phone held upright gets a portrait layout with the zoom buttons at the bottom. The desktop keeps its close button, on
  the right.
- Réglages › Affichage: the three ceiling switches and the « Rebreather pO₂ graph » group are removed (the profile's layer
  buttons decide); the values an older version stored are dropped and no longer synced with the account.
- MacDive import: the deco model is read as gradient factors (« GF Low », « GF High ») and the dive types (trimix, deco,
  CCR…) become tags, each once.
- Accepted import formats: MacDive (XML export) is in the list, now 21 formats; a file opened from another app is imported
  in every XML format the import reads (MacDive, Suunto Dive Manager, Diving Log, JDiveLog, divelogs.de…).
- Certifications: a tap on the card's photo shows it full screen, larger, and a swipe shows the other side; the card turns
  over between front and back. The full screen no longer changes the screen's brightness and keeps the photo's
  orientation.
- Desktop: a certification's page shows the card beside the details, with its back arrow.
- macOS: Settings open in the main window, as on Windows and Linux.
- Trip: the map shows the sites with no dashed line between them; « J'y retournerais » is toggled from the trip screen
  itself (saved at once, undoable), and its thumb is filled when on.

### Fixed

- Settings that follow the account: a device that received Impérial (or Métrique) chosen on another device after units set
  one by one showed the core's default units (metric) until the next start: the five forgotten units were sent to the core
  after the system. The defaults now go first and the system last (`applyIncomingSettings`).
- Import of a dive file: the progress screen named the format from the extension only, so a MacDive export (or any other
  `.xml` export: Suunto Dive Manager, Diving Log, JDiveLog, Mares…) was shown as « Subsurface », and a `.db` had no name.
  The format is now read from the file's content the way Subsurface's core picks its reader (the XML root element; the
  tables of a SQLite database; a UDDF file's generator): `app/src/lib/file-sniff.js`.
- Import of a logbook (`.benthic`): the progress stood still while the core read the dives (it now says « Lecture des
  plongées… » over an indeterminate bar), and the first launch showed an empty logbook before the import ended.
- MacDive import: a CCR or SCR rebreather dive kept no mode (it came in as open circuit); a CCR dive now keeps its
  setpoints (from its Set Point events first), and the one cylinder of a CCR dive becomes its diluent.
- Rebreather (desktop): the low and high setpoints were taken from the ppO₂ trace, which the core computes for any dive;
  they now come only from the setpoints the dive logged, and a dive with none shows « — ».
- Full-screen profile, Android: grabbing a zoom-bar handle near the screen edge closed the profile (the system Back
  gesture); the strip is now excluded from it.
- Forms on Android: the on-screen keyboard hid the last fields (edge to edge since Android 15); the focused field now
  stays above the keyboard, and an Android tablet in landscape keeps its two panes while the keyboard is up.
- Certifications, tablet: a certification's page has its back arrow again and shows the card beside the details; the
  full-screen card stays full screen when the phone is turned, with no navigation bar over it.
- Certifications: the instructor and their number share one « Instructeur » line, without « (facultatif) ».
- Development builds: the route badge's long press no longer fires during pinches, drags or in dialogs.

## [0.15.0] - 2026-12-19

### Added

- Languages: the app, the public site, the privacy policy, the terms of the free version and the store listings in
  Japanese, Italian, Korean and Simplified Chinese (second language wave).
- Dive profile in full screen, from the profile's ⤢ button or by turning the phone sideways: pinch, drag or double-tap
  to zoom into a part. The depth axis fits on a zoom and stays put while panning; a dashed guide is always shown and
  moves with a press and a drag; its reading shows one value per line.
- Settings › Equipment › Suggested weight correction (Benthic+): how much the suggested weight changes after « too
  heavy » or « too light » (2 lb or 1 kg by default).

### Changed

- Phone and tablet: the floating action bar is gone; the actions of a dive, a site and the selection are in the header's
  ⋮ menu.
- Android tablet: the logbook search folds into a magnifier while scrolling, as on the phone.
- Dive profile: a chosen curve chip (temperature, gases…) is filled with its colour and keeps its check, in the dive's
  detail and in full screen; the full-screen button has no circle.
- The privacy policy is in all eight languages, in the app and on the site.
- Public site: feature carousels keep to the page's content width, with a margin above; the comparison page gives the
  buddy signature to Benthic+ only.
- Android tablet in landscape: the site map is 320 dp high (site sheet, its share sheets, « Modifier le site »); « Nouveau
  site » opened from a dive has no cards, its fields grouped under « Emplacement » and « Description et notes », the
  coordinates narrower, country and region side by side.
- « Partager le site »: the options are « Fiche PDF », « Fichier », « Code QR », in that order.
- « Nouveau site »: leaving with ✕ after changes, the dialog offers only « Enregistrer » or « Quitter ».

### Fixed

- MacDive import: a file in « Canadian » units (feet, psi, Celsius) was read as metric (feet as metres, psi as bar).
- Texts: a water type, gear type, maintenance kind, document kind, trip kind, signature method, plan error or stored
  setting the app does not know no longer shows « Missing text » (feedback #19); an unknown cylinder use is named
  « OC-gas » instead of reading outside the core's table.
- Desktop: in a narrow window, Import, Export and Print work as in a wide one; Columns only appears with the table.
- The welcome screen no longer says the site map works offline.

## [0.14.0] - 2026-12-17

### Added

- Download and import: dives noted by hand merge with the dive computer's dives after a download or a file import. The
  computer gives the profile and the measurements; the site, buddies, notes, tags and photos of the noted dive stay.
  The pairs are proposed by date and time; when the numbers of dives differ, the diver picks the note of each
  downloaded dive. One undoable step for the whole merge. On every device, as the mock-ups draw it.
- Trips: a trip opened from the Logbook without Benthic+ shows its sheet: number of dives, time under water, greatest
  depth and the map of its sites in dive order. A trip's own data (photos, notes, time zone) is Benthic+ only.

### Changed

- Phone (Logbook, Sites): the blue header folds in one motion past a scroll threshold and unfolds when scrolling back
  up, with a spring; it no longer stays half folded.
- Trips: the time-zone offer also covers dives downloaded after the diver answered it; only the dives a download,
  import or entry adds are placed in a trip.
- Dive computer tiles: a model without a photo shows its brand's logo, else a generic dive computer silhouette; the
  tile is grey while its picture loads.
- Dive computer pictures (served by the Benthic server): 129 more models, 21 brand logos, Garmin Descent G2, Mk1 and
  X50i; 32 corrected pictures; no infrared Uwatec models.

## [0.13.0] - 2026-12-16

### Added

- Trips: Profile, “Trips”: “New trip” makes a trip before its dives. With its dates, the dives of those days join it by
  themselves, except those already in a trip.
- File import: Importing a dive file (Subsurface, UDDF, FIT, CSV…): a screen shows how far the import has got, step by
  step. Cancel adds no dive.
- Download by USB cable: Android: dives also download by USB cable. The plugged-in computer shows under “Plugged in by
  USB”. (phone and tablet)
- Download by USB cable: Dives also download by USB cable. The plugged-in computer shows under “Plugged in by USB”.
  (desktop)
- Download by USB cable: A cable that does not tell the model: “Choose the model” offers the manufacturer, then the
  model. Benthic remembers it for that cable.
- Download by USB cable: Cable unplugged during the download: the dives received stay in the logbook, and “Try again”
  resumes where it stopped.
- Desktop: “Rename logbook…” is in the logbook’s ⋮ menu. A logbook in a file renames its file too. In a git repository,
  the name is kept at the next “Save”. (desktop)

### Changed

- Trips: A trip’s page on Android: no more floating bar at the bottom. “Add dives” is the first choice of the ⋮ menu, at
  the top right. (phone and tablet)
- File import: Import from divelogs.de: the dive site keeps its own name alone (“Nohoch Nah Chich”), and the place
  (“Mexico”) goes into its place details, country or region. Logbooks already imported do not change.
- File import: Importing UDDF, MacDive, Diving Log, DiveLog, Suunto, JDiveLog, Shearwater and Cobalt files: the dive
  site keeps its own name alone, and the country, region and city go into its place details. Logbooks already imported
  do not change.
- File import: Importing UDDF files: a large file (more than 1000 dives) is read in seconds instead of hours.
- File import: Upload to divelogs.de: the place sent is the site’s country, or its region when it has none.
- Other changes: Sign-in with Google or Apple: the failure message has a red error icon.
- Other changes: Download dives: each computer’s “Download” button is blue. (phone and tablet)
- Other changes: Dive profile: the Ceiling button is always there, greyed out when the dive has no ceiling.
- Other changes: Sharing by QR code: the codes go by faster, so the dive transfers in less time. (phone and tablet)
- Other changes: iPad: on the sign-in and Benthic+ screens, the blue panel is narrower and leaves more room on the
  right. Its dive profile is a little less tall. (phone and tablet)
- Other changes: Android phone: the logbook’s ⋮ menu starts with its name and where it is kept, then Rename, New
  logbook, Import and Export, as on the tablet. (phone and tablet)
- Desktop: Logbook: a dive’s actions (Plan, Share, Export, Delete) are in the ⋮ menu, with their names. (desktop)
- Desktop: “New logbook”: the button shows that the logbook is being prepared, which can take a few seconds. (desktop)

### Fixed

- Trips: Trips: opening another logbook no longer deletes the region, country and other details of your account’s trips.
  (Benthic+)
- Other changes: Account button: when signed out, it shows the silhouette, no longer the initial of a former e-mail.
- Other changes: Import from divelogs.de: the progress moves while the dives are downloaded and read.
- Other changes: Tablet: the “Dive received” window of a QR code shows all its content, buttons included. (phone and
  tablet)
- Other changes: Tablet: on the sign-in and Benthic+ screens, the “Max. depth” label follows the dive profile of the
  blue panel, whatever its width. (phone and tablet)
- Other changes: “Clean up sites”: after a merge, the list of duplicates no longer brings back a site that was already
  merged.
- Desktop: At start, the white line on the blue header shows the exchange with the server again. (desktop)
- Desktop: A second click on the account icon closes its menu. (desktop)
- Desktop: When the window changes size, the logbook column follows it, even after moving the divider. (desktop)
- Desktop: In a large window, the text of the dive profile keeps its size. (desktop)

## [0.12.0] - 2026-12-15

### Added

- Phones and tablets, signing in to Benthic+ (task 603): with no logbook on the account, « Conserver votre carnet ? »
  asks before the device's logbook is sent; with a logbook on both, « Quel carnet gardez-vous ? » no longer saves a copy
  in Téléchargements or Fichiers, and « Exporter ce carnet » under each logbook saves a copy where the diver chooses.
- Benthic Bureau on the desktop: the logbook is a document the diver saves with « Enregistrer » (Ctrl+S, ⌘S), in a
  `.benthic` file, a git repository or on a WebDAV server. « Ouvrir… », « Ouvrir un carnet récent » and « Enregistrer
  sous… »; a dot before the name when there are unsaved changes, and a question before they are left; after a forced stop,
  the next start offers to recover them; a warning when the logbook changed elsewhere; progress and « Annuler » for a long
  save. The logbook a buyer already has opens as an unsaved document; nothing is moved or deleted (task 596).
- Benthic Bureau, after a subscription to Benthic+: « Conserver « Mon carnet » ? ». « Conserver » sends the logbook, with its
  unsaved changes, to the account; « Ne pas conserver » opens the account's logbook or a new one. The file, git repository or
  WebDAV file is neither changed nor deleted, and a transfer that stops starts again (task 598).
- Benthic Bureau: « Sauvegarde et restauration » shows the versions of a logbook kept in a git repository (task 596).
- Windows and Linux: the menus Fichier, Édition, Affichage, Plongée and Aide, with their keyboard shortcuts (tasks 597
  and 601).
- Android: with an « Android System WebView » older than version 111, which cannot run the app, a page says so and opens
  Google Play on it (on Google Chrome for Android 7 to 9), instead of the app failing at start.
- Site: « Quoi de neuf ? », in the menu of every page, with a page of release notes for Benthic, Benthic+ and Benthic
  Bureau, in English, French, German and Spanish (task 600).
- Site: Google Analytics, only after « Accepter » in a banner; « Témoins » in the footer changes the choice, and
  `?no-analytics` in an address turns the measurement off for the tab. The privacy policy has a section about it. The app
  measures nothing (task 602). The steps of a purchase of Benthic Bureau and the clicks on its installers are measured too.

### Changed

- Phones and tablets: after « Se déconnecter » of Benthic+ (without « Effacer aussi la copie de cet appareil »), and after
  deleting the account, the logbook stays open on the device without an account; nothing is sent.
- Tablet in landscape: the Carnet's list of dives is about 30 % wider (468 dp on Android, 442 pt on iPad); the iPad's two
  Équipement columns start at 900 pt.
- « Cet appareil contient déjà des données »: « Garder seulement les données de mon compte » is no longer red, and has the
  look of the other choice (task 605). The Benthic file card shows the logo alone; divelogs.de's « Importer » stays greyed
  while its fields are empty (task 604).
- Terms of sale of Benthic Bureau (15 December 2026): the logbook is saved where the buyer chooses (the computer, a git
  repository or a WebDAV server). Privacy policy: without Benthic+, the logbook stays on the device or where the diver
  saves it; the server keeps the app's language, for the emails it sends unasked. Comparison table: « Équipement et
  plongeur » and « Compagnons » start on a grey row, as the mock-ups draw them (task 599).
- Benthic Bureau: the app says the logbook is saved where the diver wants (computer, git repository, WebDAV server); the first choices
  are « Nouveau carnet » and « Ouvrir un carnet », and a new logbook says it is not saved yet. WebDAV: « Où trouver cette
  adresse ? » opens the help page of the site (task 599).
- Desktop, edit a trip: « Pays » is typed and completed (a text that names no country cannot be saved); « Région » is completed
  from the regions of the trips, then of the logbook's sites.
- Edit a trip: the helper « Aussi dans le carnet Subsurface. » is gone (phones, tablets, desktop).
- Windows and Linux: one 36 px title bar holds the logo, the menus, the logbook's name and the window's buttons.
  « Réglages » leaves the rail for « Fichier », « À propos de Benthic » is in « Aide », and the « Mon carnet ▾ » selector is
  now a plain heading (tasks 597 and 601).
- « À propos », « Nouveautés »: the changes are grouped by subject, each with a label « Nouveau », « Amélioré » or « Corrigé », and
  each app shows the changes of its platform. The app and the site read the same list (task 600).
- Site, download page: one button for the visitor's system, the other systems as links, the picture of the app, and the
  three steps after the installation (task 600).
- Site: Benthic Bureau saves the logbook where the diver wants (a file, a git repository or a WebDAV server), on the home
  page, the Benthic Bureau page, its purchase page, Help and the comparison, which has a new row for it. The Benthic Bureau
  page answers « Où puis-je enregistrer mon carnet ? », and Help says where Nextcloud, ownCloud, kDrive, Koofr, pCloud and
  Synology show their WebDAV address (task 599).
- macOS desktop: the main window has no title bar any more. The system's three buttons lie over the
  top left of the app, whose content starts at the top of the window; the strip at the top moves the
  window. « Aide » holds « À propos de Benthic » only, without the search field macOS adds, and the items of « Fenêtre » follow the app's language
  (task 594).
- macOS: the app is named « Benthic », no longer « Benthic Log », in the menu bar, the Dock and the Finder
  (task 595).
- Desktop: the messages at the bottom of the window are centred (to-do 376).
- Windows: uninstalling Benthic signs this device out first (to-do 369). The uninstaller starts the installed program once,
  with no window, to end the Benthic server session of this device (the same call as « Se déconnecter », which also drops its
  push tokens) and to delete the stored credentials (server session, git access, Subsurface cloud account), whether or not the
  data are deleted; the logbook and the data key stay when the data are kept. Offline, or with a server that does not answer,
  the credentials are still deleted and the uninstall waits 8 seconds at most. An update never signs out. The Microsoft
  Store, macOS and Linux packages have no uninstall step: their session stays listed until it is ended or expires.

### Fixed

- « Quel carnet gardez-vous ? »: « Annuler la connexion » really signs out, and the device's logbook stays as it was; the
  server session is ended too.
- « Gérer le compte »: after « Se déconnecter » the page closes and the Carnet shows.
- Android phone: the bottom bar (Carnet, Sites, Statistiques, Outils) shows as soon as the logbook opens after the first
  launch.
- « Se déconnecter »: with « Effacer aussi la copie de cet appareil » checked, the text says the copy is erased.
- Site: the picture of Benthic Bureau no longer shows the logbook menu « Mon carnet ▾ » removed with task 597, nor the
  « Feedback » tab, in English, French, German and Spanish. The German footer stays on one row at 1440 px, with
  « Témoins » (« Cookies ») aligned with the other links.
- Small tablet in landscape (under 700 px high): « Pour commencer » fits without scrolling, and the help link no longer
  lies over the column above a navigation bar (to-do #32).
- Desktop, profile, « Voyages » beside the trip: choosing a trip low in a long list no longer sends the list back to its top.
- Terms of the free version, in the app and on the site: the logbook is kept on the device; they no longer name the cloud or
  a git repository.
- « Doublons possibles »: the pair being merged leaves the list as soon as the merge is confirmed. On a
  large logbook the merge takes several seconds, and a second one could start on a site already gone.

## [0.11.0] - 2026-12-13

### Added

- The UDDF export of the whole logbook also holds the equipment and the diver's profile
  (certifications, insurance, medical certificates), and each dive lists the gear it used
  (to-do 175).
- The « Fichier Benthic » export shows its progress while the file is built, with « Annuler »,
  which deletes the partial file (to-do 323).
- Every password field has a button that shows or hides the password (to-do 356).
- Versions of a dive: each version names the site the dive had at that version, and the history is
  read with a progress bar (task 593).
- Desktop, wide windows: « Voyages » shows the list and, on the right, the chosen trip or its form
  (task 592).
- Desktop: the « Sauvegarde et restauration » dialog moves by its header.
- Windows uninstaller: offers to delete all the user data (logbook, accounts, settings). « No » is
  the default, and an update never asks.

### Changed

- Desktop: one logbook in one window. The diver changes logbook by importing one that replaces the
  current one. « Fermer le carnet » shows a closed-logbook screen, and « Nouveau carnet… » offers
  to export first. After the update, the former logbook file is offered for import once, unless it
  is empty, and is never changed (tasks 589 and 591).
- Desktop: the account sheet says « Se déconnecter » instead of « Changer de dépôt »; « Aucun
  forfait actif » has the account menu; « Votre forfait » says when Benthic Bureau was bought in the
  App Store (tasks 587 and 588).
- Desktop: the sign-in opened over a logbook follows its mock-up, and « Revenir à l'accueil »
  returns to the logbook.
- Dive site dialog: the world map's sites read like the logbook's (country and dives), with one
  scrollbar per column.
- The « Feedback » tab shows the press, slides out to the right when tapped, and comes back when the
  dialog closes.
- iPhone: « Annuler » is on the left in « Site de la plongée » and « Décaler l'heure »; the field
  names of the divelogs.de form are one-line placeholders.
- Android tablet: « À propos » keeps its margins when opened from the first launch, lines its
  buttons up with the columns and fits without scrolling in landscape.
- Mac: one universal package, signed and notarised.

### Removed

- Desktop: « Ouvrir un carnet… », « Carnets récents », « Ouvrir au démarrage », the logbooks kept in
  a file or a personal cloud, opening a .ssrf file as a logbook, and importing a file dropped on
  the window.

### Fixed

- Versions of a dive: the page asks the server for its latest state, and waits for a running sync,
  before reading the history, so a change made on another device is listed.
- iOS: the stream that announces the changes of the other devices stays open between two pings of
  the server; it was cut after 15 seconds without data.
- iOS: the app starts on iPhone and iPad with the modules loaded one after the other; since the
  split of the start files, after 0.10.0, it could stay on a blank screen.
- When the Benthic server refuses a device's access, the app asks to sign in again and leaves the
  logbook and its unsent changes as they are.
- Windows: « Garder seulement les données de mon compte » no longer fails on read-only files, nor
  after an interrupted try or when another program holds the folder.
- Profile: the date of birth is saved even when the server does not respond, and choosing a month or
  a year in the calendar moves the date.
- divelogs.de import: a connection cut short is reported as a network error, no longer as an
  unreadable logbook; a refused sign-in no longer sends an error report.
- Desktop: the logbook menu is drawn above the column headers.
- iPad: the « Entretien » title of a service reminder sits at the top of its own pane.

## [0.10.0] - 2026-12-12

### Added

- A new logbook starts with ten common cylinder types from Subsurface's default table (AL40,
  AL80, LP85, HP100, HP119, 3L 232 bar, 10L 232 bar, 12L 232 bar, 15L 232 bar, D12 232 bar),
  with their volumes and working pressures. They are added when the logbook is created (empty,
  from an import, or a new Benthic+ logbook), never to an existing logbook; a name already in the
  list is not added twice. They can be renamed or deleted like any added type, and a deleted one
  does not come back (task 582).
- Every « Feedback » report carries the app's technical log (the last 40 log lines and the last
  60 navigation steps, each cut to 300 characters, personal data removed), shown to the team in
  the console. The privacy policy (English and French) says so.
- On Android, every pressable element shows the Material 3 pressed state: menu options, tabs,
  account sheet and settings rows, filter rows, Tools cards, statistics cards, the « Centrer sur
  ma position » map button; the navigation bar and rail show a pressed layer on their pill.

### Changed

- The « Feedback » description is optional: a report can be sent with only a screen capture or
  the log.
- divelogs.de import form: the field names sit inside the empty fields, with the mock-up's 12 dp
  between the title and the first field; a « Lecture des sites et de l'équipement » step is shown
  while the downloaded dives are read.
- Dives marked invalid (for example by Subsurface on a computer) are shown and counted like any
  other dive, statistics included. The « Plongée invalide » switch and the « Afficher les
  plongées invalides » setting are removed. The mark itself is kept in the logbook, so Subsurface
  reads it as before (to-do 27).

### Fixed

- « Télécharger depuis divelogs.de » on the empty logbook no longer fails at the end with an
  error: it opens the divelogs.de form and adds the dives to the open logbook, with Undo.
- « Le serveur ne répond pas » is shown only when the server gave no answer; an answer the app
  cannot use, or a local error, now says « Erreur de l'app ». An account with no logbook on the
  server signs in, on the phone and on the desktop.
- When divelogs.de sends an answer that cannot be read, the app's log keeps its HTTP status, its
  size and its first 300 characters, so a report shows what went wrong.

## [0.9.2] - 2026-12-12

### Changed

- The report tab on the right edge is now a vertical « Feedback » label, read from bottom to top,
  with no icon (34 px wide, rust fill, white semi-bold text). Its label is « Feedback » in every
  language; the dialog it opens keeps its title « Signaler ». Its place and the rules that hide it
  (keyboard, sheets, dialogs, menus, screen capture) are unchanged.
- The privacy policy (English and French) and the release notes name the tab « Feedback ».

## [0.9.1] - 2026-12-11

### Changed

- The « Signaler » (Report) tab is shown in every version of the app, free version and local mode
  included, signed in or not; it no longer needs Benthic+ or the beta tester status. Without an
  account, a report is sent anonymously and carries no account. A report written while signed in
  goes with that account only if it is still signed in when the report is sent; otherwise it goes
  anonymously. An offline report waits on the device as before.
- When a report cannot be sent, the dialog says « Réessayez plus tard. Votre texte est gardé. »
  instead of naming the server.
- The privacy policy (English and French) describes the Report tab with or without an account, and
  how the IP address limits abuse (counted in memory only, forgotten after 24 hours, never stored
  with the report).
- « Benthic+, tout ce qui est inclus »: the equipment line ends after the regulators (« Vos
  bouteilles, ordinateurs et détendeurs à vous. »), in every language.

## [0.9.0] - 2026-12-11

Everything since 0.8.0 (11 December 2026).

### Added

- **Beta testers' feedback:** an account holding Benthic+ and tagged « Bêta-testeur » sees a small
  « Signaler » tab on the right edge of every page (hidden under keyboards, sheets and dialogs).
  It opens a dialog: type (Bogue, Interface, Suggestion, Idée), a required description, an
  optional screenshot of the screen of origin taken without the tab, and the list of what goes
  with it (app version, device or system, language, screen; no logbook data). Full-screen dialog
  on Android phones, Material 3 dialog on Android tablets and the desktop, form sheet on iPad,
  full-height sheet on iPhone. Sent to the server's `POST /v1/feedback`; offline, it waits in a
  queue and leaves once when the network is back; a server failure shows « Envoi impossible »
  with « Réessayer » and keeps the text (task 579). New plugin method `captureScreen` (PixelCopy
  on Android, the web view's snapshot on iOS, `capturePage` on the desktop).

### Changed

- **iOS build:** on GitHub's macos-26 runner with the newest Xcode 26 or later (a warning says so
  until Xcode 27 is there).
- **TestFlight:** each new build is sent to the external testers automatically; an older build
  still waiting for Beta App Review is expired first.

### Fixed

- **Microsoft Store:** the package carries Benthic's tiles instead of Electron's defaults
  (certification rule 10.1.1.11).

## [0.8.0] - 2026-12-11

Everything since 0.7.0 (9 December 2026).

### Added

- **Benthic Bureau, dive detail:** the header above the tabs is the Android tablet's: the site's
  map behind it, « N° {n} {weekday} {date} », the site name, its country, the rating, the three
  figures (deepest, time under water, coldest water), the profile in its card with its hint, axes,
  entry and exit times and chips, then the conditions grid (Air, Eau, Pression atm., Mode, CNS,
  OTU). The actions (Planifier, Faire signer, Partager, Exporter, Supprimer) are round buttons
  over the map. The chart shrinks with the pane and never overflows (task 571).
- **Opening a .benthic file** from the system on every device: a double click, « Open with » or a
  drop on the window on the desktop (a drop zone shows while dragging); « Open with » or a share
  to Benthic on Android and iOS. The same dialog, « Importer un fichier Benthic », opens for a
  .benthic file imported from inside the app. It lists what the file holds and offers « Ajouter »
  (only what the logbook lacks: dives, sites, equipment, kits, maintenance, certifications,
  documents; the profile does not change) or « Remplacer » (the whole logbook, photos included;
  a group the file does not hold is emptied), with « Exporter d’abord » to save the open logbook
  first. « Remplacer » is greyed for a Benthic+, Subsurface cloud or git logbook. Without Benthic+
  only dives and sites are imported, and a note says so. A single shared dive asks « Ajouter
  cette plongée ? ». A damaged file shows why it cannot be opened and changes nothing. The full
  export now carries each dive's photo list (task 572).
- **Benthic Bureau, sample logbook:** the banner links to the site's plan comparison
  (« Comparer les offres »).

### Changed

- **Benthic+ sign-in:** the device's logbook is sent with no choice screen; with no dive on the
  device an empty logbook is created. When the device and the account each have a different
  logbook, « Quel carnet gardez-vous ? » asks which to keep: keeping the account's first saves the
  device's logbook to a visible .benthic file (Téléchargements on Android and the desktop, Files ›
  Benthic on iOS); keeping the device's replaces the account's logbook, whose former version stays
  in Sauvegarde et restauration. Nothing is erased on a failure (task 567).
- **« Cet appareil contient déjà des données »** (formerly « Données d’un autre compte »): a
  bottom sheet on phones, a form sheet on iPad, a Material dialog on tablets and the desktop; each
  account named once, long addresses shortened in the middle; « Ajouter les données de cet
  appareil à mon compte » and « Garder seulement les données de mon compte » (task 569).
- **« S’abonner »** of the free account sheet opens the store purchase directly, after the sign-in
  if needed. While subscriptions are closed (the beta tests), it shows « Option non disponible
  pendant les tests bêta. »
- **Import:** a big UDDF file is read in pieces of whole dives (Subsurface's UDDF transform takes a
  time that grows with the square of the file's size): 206 dives in about 6 s instead of over
  10 minutes, with the same logbook as a reading in one piece. The import's progress bar follows
  the pieces read. « Importer un carnet… » accepts every import format on every platform, as do
  the desktop's « Envoyer un carnet » (except .benthic) and the other import pickers. « Formats
  acceptés » has a « Benthic » line (.benthic) and a « Subsurface » line (.ssrf, .xml): 20 formats.
- **Subsurface core updated** (pin 258beb446 → a156ece90, 8 December 2026; its libdivecomputer
  617ffd77e → 66c395283). Dive computer downloads: each cylinder gets the gas mix the computer
  links to its tank; a stage cylinder logged with a closed valve starts at its full pressure;
  the Suunto remaining bottom time is read in minutes; a reported no-decompression limit clears
  the previous stop time; the Cressi Raffaello is in the list; fixes for the Suunto EON Steel
  (tank count, imperial tanks), Shearwater (T3 and T4 transmitter battery, logs behind a deleted
  dive), Aqualung i330R, i770R, Apeks DSX, Mares, OSTC, Halcyon Symbios, Pelagic and Oceanic
  Geo Air (gas mix). Subsurface cloud: a server that fails the connection check is not tried
  again in the same check, and the other servers are tried in a fixed order; a log counts as
  Subsurface cloud by its server name only, never by text in its address.
- **Website, search engines and sharing:** titles and descriptions per page and language,
  canonical links, absolute hreflang with x-default, a sitemap, Open Graph and Twitter
  cards with a picture per language, structured data (the apps, Help's questions,
  breadcrumbs), a year of cache for the fingerprinted files, and the hero picture loaded
  first. The store badges lead to the published apps (App Store and Google Play), and
  Safari offers the iPhone app on the pages about it. New copy for the home, compatibility and
  comparison pages; an anonymised sample UDDF logbook at /carnet-exemple.uddf.

### Fixed

- Benthic Bureau no longer shows the last logbook for a moment before « Pour commencer »: the
  window stays plain until the account's right is read.
- « Réessayer » after « Serveur injoignable » restarts the connection or the sending.
- A server that answers with an error is no longer reported as unreachable.
- Creating the logbook works on a server repository that only holds the Benthic branch; a stale
  local copy is moved aside when the server repository is empty; a re-created account with the
  same address can send its logbook again.
- An access granted in the console shows as granted access, not as a Google Play subscription.
- Importing a file whose dives are all in the logbook says « Aucune nouvelle plongée » instead of
  « Import impossible »; « Importer un carnet » has no question under its title and no « Carnet
  de la version précédente » rows; importing a logbook from the logbook menu confirms when done
  and lands on the logbook; a name ending in a browser-added extension (« .uddf.xml ») is cleaned.
- iPhone: a lone field's label sits above the field; the terms screens fit the width with their
  buttons after the text; the logbook name uses the title row up to the buttons; action sheets
  show every choice on one line (smaller text when needed); no « + » mark on the account avatar.
- Android: the wavy progress bar while sending the logbook to the Benthic server.
- Tablets: wider account dialog; Benthic+ terms in one scroll area with the button under the text;
  the Benthic+ offer keeps a margin above the system bar.
- The .benthic file card shows the logo alone and « 312 plongées et 48 sites ».

## [0.7.0] - 2026-12-09

Everything since 0.6.1 (8 December 2026). The sharing below was merged after the 0.6.1 tag:
it ships in this version.

### Added

- **Sharing:** a dive as a .benthic, UDDF, .ssrf or CSV file; a site as a PDF sheet, a QR code
  (« Pour un compagnon à proximité qui a Benthic ») or a UDDF, GPX, KML, CSV or GeoJSON file; a
  one-dive .benthic file received is added to the open logbook with its photos. The share sheets
  follow their mock-ups on tablets and the desktop.
- **Benthic Bureau updates:** the version downloaded from the website updates itself, with an
  « Mise à jour prête » notice; About shows the update state.
- **Free version terms:** shown at first launch and before importing a logbook, with
  « Refuser »; they hold the choice to send error reports or not.

### Changed

- **Benthic Bureau:** About and « Découvrir Benthic+ » redrawn after their mock-ups (official
  logo, an « x » in the title row, the Benthic+ pill above the price); the logbook in rounded
  blocks for trips and runs of dives, with year headings that stay at the top and the month in
  the blue band while scrolling; the keyboard moves through trips.
- Android tablets in landscape: About shows its links in two columns.
- The Benthic+ price is the app's own text (« 14,99 $ US », "$14.99 US"), never the store's
  price.
- The QR share dialog fits on the screen and its codes turn faster.
- German: « Offenes System » for open circuit; task names keep their capital.
- French: an overdue maintenance reads « Prévue le ».

### Fixed

- The dive profile ends at the exit, with no empty band after it.
- On Android tablets, the Settings back arrow returns to the screen they were opened from,
  never to an empty right pane.
- Every dive opens on Informations, on tablets and on the desktop.
- The sample logbook opens over an empty device logbook.
- Benthic Bureau on Windows: the UDDF export works.

## [0.6.1] - 2026-12-08

Everything since 0.6.0 (6 December 2026).

### Added

- **German and Spanish:** the app follows the device language, or the language chosen in
  Settings.
- **Benthic+ offer:** an updated list of features, with trips, equipment kits, undergarments,
  encrypted information and buddy signatures; the offer and the full list redrawn on tablets
  and iPad.
- **Account:** choose which data to keep when another account signs in on a device that already
  synced; a new recovery key when the old one is lost; « Exporter mes données »; a device's
  equipment joins the account's on its own, with an « Équipement combiné » summary; the first
  logbook download shows the percentage received, then the copy to the device.
- **Trips:** names on the map when zoomed in; editing in two columns on tablets and computers.
- **Logbook:** « Scanner un code QR » in the empty logbook; a confirmation before replacing a
  logbook that has dives.
- **Error reports** sent on their own, only with your consent (off at first), chosen on the
  first screen, in the Benthic+ conditions or in Settings › Advanced.

### Changed

- The account menu on tablets and computers is laid out as on phones.
- The empty logbook has no drawing; on tablets and iPad, the empty logbook and the empty Sites
  use a white card.
- « Importer un carnet… » replaces « Ouvrir un autre carnet » in the logbook menu.
- First launch: « Abonnement Benthic+ » on « Se connecter » and a « Version gratuite » heading;
  a clearer line under the e-mail field.
- A dive's map on phones: the site and the coordinates one under the other.
- Sharing a dive: orange icons, no « Lien » option.

### Fixed

- **Benthic Bureau on Windows:** « Continuer avec Google » and the personal clouds (Google
  Drive, OneDrive, Dropbox) work in the installed app; the 0.6.0 installer lacked their
  sign-in settings.
- Importing a .benthic file on Android is about four times faster, with progress shown at every
  step.
- The logbook name follows the account between devices.

## [0.6.0] - 2026-12-06

Everything since 0.5.0 (4 December 2026).

### Added

- **Trips:** every trip of the logbook in Profile, with a cover photo, a map of its sites,
  memories, organisation, documents and the local emergency numbers.
- **Benthic+ in Google Play and the App Store:** subscribe on Android, iPhone and iPad with your
  store account.
- **Sign in with Google** (Android, iPhone, iPad, computer) and **with Apple** (Android,
  computer), with the account of your subscription.
- **Benthic Bureau:** start screens to sign in and choose between Benthic Bureau and Benthic+,
  a « Votre forfait » page, a notice when the computer has been offline too long, and dive
  computer downloads over Bluetooth with pairing codes.
- **Languages:** a language change applies at once, without a restart.
- **Account:** one optional name; the same settings on all your devices; the key to your encrypted information explained in My profile and shown at
  sign-in.
- **Dive:** weight suggested from the previous dive; an optional suit and any number of
  undergarments; the dive computer's clock set after each download; duplicate computers merged
  in Profile › Equipment (Benthic+); « Remettre en service » in the ⋮ menu of a retired piece.
- **Logbook:** « Tout sélectionner » while selecting.
- **iPhone and iPad:** the blue header band on iPhone, with the current month kept in view; the
  site list as a sheet over the map; the iOS back button on every page and forms as iOS lists;
  dive computer downloads over Bluetooth; reading a gauge from a photo; the planner in Tools on
  iPad.

### Changed

- Planner: date and time of a new dive on every device, a faster starting-dive list, the
  decompression model on one row, the time axis under the profile, « Annuler la
  simplification » in the menu.
- The download in progress shows the time left and the dive computer's name.
- Android tablets: one pane at a time on small tablets; a taller planner profile.
- Segmented buttons look the same on every device; a larger account button on phones.
- Emergency sheet: Share without a frame, a settings icon and links to the information to
  change. The site sources line of the world map moved to About.

### Fixed

- ⋮ menus open on every tap; the logbook year reads « 2026 », never « 2 026 ».
- Every text the interface shows as HTML is escaped, and the app and the desktop windows have a
  Content-Security-Policy.

## [0.5.0] - 2026-12-04

Everything since 0.4.0 (29 November 2026).

### Added

- **Benthic+ in the App Store:** subscribe on iPhone and iPad with your Apple account;
  renewal is managed in the App Store.
- **Benthic Bureau start screens:** sign in, choose between Benthic Bureau and Benthic+, see
  your plan in "Your plan", and get a notice when the computer has been offline too long to
  check it (30 days).
- **New public website:** home, Benthic Bureau purchase, download, comparison and Help
  pages, with store badges, a language menu and a support address.
- **Account name:** one name for your account, edited in "Manage account"; leave it empty
  to show your e-mail address instead.
- **Settings that follow you:** with Benthic+, your settings are the same on all your
  devices. A new language applies right away, without a restart.
- **Suggested weight:** based on your previous dive and how you rated it.
- **Suit and undergarments:** one optional suit and as many undergarments as you like.
- **Dive computer clock:** set to your device's time after each download, when the computer
  allows it (Settings > Computers and download).
- **Duplicate dive computers:** with Benthic+, Profile > Equipment points them out and
  merges them, dives included.
- **Weight types:** renaming a type renames it in every dive.
- **Planner:** date and time of a new dive on every device; starting-dive list that opens
  faster; decompression model on one row; confirmation when a plan is saved.
- **iPad:** planner in Tools, sidebar that folds away, and a dive page that reads like a
  page.
- **Android tablets:** one pane at a time on small tablets; taller planner profile.
- **Desktop settings:** grouped, with text size and high contrast under "Appearance", and
  a file to open at start-up.
- **Links:** an icon marks every link that leaves the app.

### Changed

- **Production server:** release builds on Android, iOS and the desktop now connect to it.
- **Segmented buttons:** same look on every device.
- **iPhone:** iOS back button on every page; iOS lists for the account screen, cylinder and
  weight types, the site card and suits.
- **Settings:** "Language and formats" moved before Notifications; "Forget remembered
  computers" and "Rename" removed from Computers and download.
- **Sites:** world map and name suggestions when you create a site; on Android, Delete
  moved to the three-dot menu.
- **Desktop logbook:** the year stays visible while you scroll.
- **iOS:** iOS 15.0 or later is now required.

### Fixed

- Joining a device no longer brings back items deleted from your account.
- Export now uses the logbook on screen, not the device's.
- A .benthic file is now recognised by its content, not only its name.
- Cylinder type form: size errors show under the right field; deleting a type keeps the
  list open.
- Logbook, sections and the menu open from the start; on the desktop, Back from a screen
  opened over Settings returns to Settings.
- The desktop installer now includes all of the app's files.
- A map that cannot be drawn says "Map unavailable on this device".

## [0.4.0] - 2026-11-29

This release covers everything since 0.3.0 (24 November 2026): a dive detail that takes
over the edit screen, an equipment inventory that now holds suits and dive computers and
many new types, a shared world map of dive sites, tablet and desktop layouts for Tools,
Statistics and equipment, and the Benthic+ and Benthic Desktop access rules.

### Added

- **Benthic Desktop access.** The desktop app opens with Benthic+ or with a Benthic Desktop
  purchase. When a subscription ends, a grace period keeps the logbook editable, then it
  becomes read-only. An account whose subscription has ended stays signed in, keeps
  "Manage account" and can still be deleted.
- **World map of dive sites** (formerly the shared map). Its sites are grouped on the
  device, live while zooming, and drawn like your own, with pin groups in dark blue and a
  translucent halo. A shared site's card has copy, directions and add actions, and
  "Report an error". It gains three feeds (Michigan underwater preserve wrecks, Queensland
  public moorings, coastal British Columbia dive sites), credited in About.
- **Choose or create the site of a dive** from the dive detail. The new-site map shows the
  shared sites, the dive's position is found through same-named sites, and "Voyage" sits
  under "Site" everywhere.
- **Dive detail map.** A full-screen button, a 5:3 map on tablets, "Open in Maps", a copy of
  the coordinates and a site field with a chevron.
- **Equipment types and icons.** New types (wet and dry gloves, hoods, heated pieces, ankle
  weights, O2 cells and others), regulator type, connection type and brand suggestions,
  notes on three lines, and a redrawn icon set (suits, drysuit, jacket BCD, rebreather,
  wetsuit, three-finger glove, O2 cell) in one 1.35 stroke.
- **Suits and dive computers are equipment.** Every suit written in your dives and every
  dive computer of the logbook is a piece of equipment, linked to the dive's "Combinaison"
  field and to its computer. Suits written several ways merge into one piece, a downloaded
  computer is matched with the inventory before it is added, and the diver's own photo of a
  piece shows whole.
- **Equipment selection.** A long press selects several pieces to merge, retire or delete.
- **Maintenance.** Notes and reminders are bottom dialogs with an "Adjustment" entry type,
  a "Cost" field, a history, suggestions for who did the work and overdue lines under
  "Maintenance". Every date of a piece is chosen in the calendar.
- **Weight types.** Settings > Types de lest (on the desktop too): one list of your types,
  with dive counts, renamed in every dive. A weight chosen starts from the previous dive's
  weight, and "Previous dive" copies the weights too.
- **Dive detail takes over the edit screen.** Weights, cylinders, missing fields, the
  oxygen first, the main dive computer and its renaming, the four conditions (current,
  waves, surge, chill) and the undersuit are edited in place. Cylinders are edited in their
  dialogs on phones, tablets and the desktop, with pressures editable on every dive, an
  "Other…" type, an order you set, rebreather defaults and a removal confirmation.
- **Conditions and Information.** A Conditions card (visibility and current are a setting),
  "Invalid dive" in its own card, signatures as cards, tag chips and a plainer "New site"
  card.
- **Tablets.** Tools open in a right pane with the gas tools on two columns; Statistics open
  a chart or the heat map larger in the right pane; the Gas tab has a wider first column in
  landscape; swiping between dives beside the list shows both dives, drawn ahead.
- **Desktop.** The first column sits under the blue wavy header, a site's card opens on the
  map and is edited in place, and the logbook is named "Mon carnet" by default, with a
  two-line summary.
- **Desaturation.** Recent dives, a chart scale and a warning icon.
- **Date pickers.** iPhone and iPad open the system's date picker; Android's calendar opens
  on today when the field is empty, with month and year buttons.
- **About.** "Version x.y.z (YYYY-MM-DD)", the date of the release tag, on every device.
- **Dive computer images.** Uwatec Aladin Tec 2G.
- **Device report.** The app reports its device (type, system, model, version, edition) with
  its session, so the Benthic+ administration console lists an account's devices.

### Changed

- **Lists on white paper.** Dive and site lists sit on white paper with Material 3 row
  states, and a long press on a row never selects text.
- **Account and sync.** "Synchronisé il y a …" is the sync status's only line, with the
  last server check as its second line. The tablet sync state sits under "Manage account"
  after a divider, the diver's full name shows above the e-mail, "Bought on" has its own
  line, and the account menu on tablets and the desktop is as wide as its longest text. The
  subscription card names the store that manages the subscription, and the photo space
  counts in 2^30 bytes so 10 GiB reads 10 GB.
- **Desktop menus.** Settings leaves the rail above the account button and About leaves the
  three-dot menus; the Tools home shows when Tools is chosen.
- **Faster start.** The cached logbook is read as soon as the app starts on Android, the
  neighbour dives wait for the list, a dive's detail is sent as text and parsed in
  JavaScript, and the band shows a placeholder line while the logbook loads.
- **Section bands.** The band's gradient continues under the 4 px scrollbar gutter of
  phones and tablets, with one gradient for the tablet logbook's band.
- **Choice fields** open their menu when the finger lifts and never throw; the suit and
  undersuit fields list every suit on opening.
- **Planner.** Its back arrow returns to the screen it was opened from, a dive included.
- **Equipment list.** Piece types are sorted alphabetically; "Pièces retirées" opens under
  its row on wide screens; "Exporter ou imprimer" offers PDF or CSV with "check all"; the
  profile opens on Equipment on wide screens; the piece menu has no share action; the
  catalog photo of the model chosen shows in the list and the pane.
- **Renamed.** "Carte commune" becomes "Carte mondiale" (World map).

### Fixed

- Dismissed dive computers are synced; a refresh after a download is no longer a conflict
  or an edit that beats a deletion.
- Waiting account data is sent once the server is back, even when the device's network never
  dropped.
- A dive's water type survives an edit or an undo; two logbook sites with the same name no
  longer crash the site sheet.
- A dive's long date wraps inside its field; the profile's curve chips keep their width
  when chosen and show their press on the chip, with no grey square.
- A suit's hours, deepest and last dive are counted from the same dives as its dive count.
- A computer's photo falls back to the computer's own name when the typed model is unknown.
- On tablets, Back from a page opened over another section returns to that section; deleting
  a piece goes back one page.
- The gas blender accepts a final pressure that shows the working pressure; the "Prepare"
  button of the best mix fits its content on the desktop.
- Push notifications register only when the build has Firebase set up.

## [0.3.0] - 2026-11-24

This release covers everything since 0.2.0 (8 November 2026): the app became Benthic,
gained a desktop version and an iPhone and iPad build, a paid offer (Benthic+) with its
own server, and a rebuilt planner, equipment and interface. It is not published on
Google Play.

### Added

- **Benthic+ (paid offer).** Sign in with your e-mail address and a 6-digit code, no
  password. The logbook, the diver profile, the equipment, the certifications and the
  documents are saved on the Benthic server and follow the diver on every device. The
  offer page lists what is included, with "Continue without a subscription" under
  "Subscribe". Without Benthic+, the logbook stays on the device and every other
  function stays free.
- **Sign in with Apple.** "Continue with Apple" (iPhone, iPad) signs in or creates the
  account, with Apple's official button ("Continue with Google" is shown but not active
  yet). An existing Benthic+ account with the same address is reused; deleting the
  account also revokes the access Apple gave.
- **New devices.** A new device is paired by asking for access: a device already paired
  shows the request with a 6-digit code to compare before approving, or a 26-character
  recovery key can be used. Benthic notifies you, even when closed, when a device asks
  (phone and tablet). Encrypted data (the date of birth included) is readable only on
  paired devices.
- **Automatic sync.** The logbook syncs by itself with the server: offline with
  changes waiting, failures explained with what to do, conflicts resolved from a dialog
  with readable differences and "Later". "Wi-Fi or cable only" stays an option. A white
  line drawn on the header's faint profile shows the progress while the app talks to the
  server.
- **Backup and restore (Benthic+).** "What do you want to recover?" offers a deleted
  dive, a version of a dive or the whole logbook at a date, each on its own screen. The
  logbook is browsed on a timeline by day showing what changed since each version, and a
  version shows what will change if you restore it. Deleted dives are shown as readable
  cards, including those deleted before the account was created. A restored dive takes
  the missing number at its position.
- **Photos and videos (Benthic+).** A dive shows its photos and videos as thumbnails,
  with "Add" and "See all", which opens a gallery in shooting order with the profile
  depth at the moment of each picture. Pictures are sent to the account (10 GB):
  thumbnails stay on every device, originals follow on Wi-Fi. Select to share or remove.
  They are included in the Benthic file by default.
- **Diver profile (Benthic+).** A "Profile" entry with its own home page: full name,
  information (date of birth, blood group, phone, relationship), certifications and
  documents, equipment, maintenance and the emergency sheet. A red badge counts overdue
  maintenance reminders.
- **Certifications and documents (Benthic+).** Each certification is drawn like the
  physical card in the agency's colours, with a long list of agencies and levels (free
  entry for others), an optional number and the instructor's number. A card or a document
  can be scanned and read on the device. The emergency sheet shows your highest
  certification.
- **Equipment (Benthic+).** "New piece" in two steps with 20 types (dive computer,
  regulator, suit, undersuit, cylinder, rebreather, O₂ cells, BCD, mask, fins, lamp,
  scooter, camera, knife, line cutter, compass, weight belt, surface buoy, other), a photo
  and a suggested reminder. Kits can be applied to a dive, copied from the previous
  dive, edited, and show how many dives used them. Dive computers belong to the
  equipment and show their photo wherever the model appears. A piece can be retired
  (sold, lost, broken, other) or deleted for good.
- **Maintenance reminders (Benthic+).** A reminder by time, by number of dives or both
  (the first reached counts), for cylinders (two deadlines: visual inspection and
  hydrostatic test), BCDs, regulators, rebreathers (service every year), drysuits
  (annual service, valve included) and O₂ cells (earlier of 18 months after manufacture
  and 12 months after installation). "Note a service" keeps the date and who did it.
  Notifications, a "Service" list and a card in Equipment show what is overdue, coming up
  or up to date.
- **Dive signatures (Benthic+).** "Get the dive signed" asks a buddy or an instructor to
  sign a dive; on tablet and desktop, several dives can be signed at once.
- **Desktop app (Windows, macOS, Linux).** Built with Electron on the same interface,
  with a three-pane layout, a sortable and resizable logbook table that stays fast with
  thousands of dives, a dive page in five tabs, right-click menus, several windows on several
  logbooks, and dive computers over Bluetooth.
- **iPhone and iPad.** Benthic runs on iPhone and iPad with the iOS look: a tab bar at
  the bottom (Logbook, Sites, Statistics, Tools), a side menu, tablet layouts, dive
  computer download over Bluetooth, and "Import from Apple Health" for the dives of an
  Apple Watch Ultra (depth and temperature). Files from other apps open in Benthic from
  "Open with" and the share sheet.
- **First launch.** New choices: sign in, start a logbook on this device, import a
  logbook, try the sample logbook, discover Benthic+. Creating an account asks for a
  6-digit code in six boxes; a screen says where a local logbook stays. A user of the
  alpha is offered a copy of the alpha's logbook (read from the device, without the
  network, the alpha's files untouched).
- **Benthic file (.benthic).** Export writes the whole logbook and your data (equipment,
  profile, certifications, settings), checked file by file against its fingerprints when
  imported; an incomplete file imports nothing. "Replace this logbook?" protects a
  logbook that is already there. Export is one dialog of plain rows, one per format
  (UDDF, SSRF, CSV…), with "Send to divelogs.de" that resumes after a lost connection.
- **Import.** Several files at once; Suunto app .json files; dives from Garmin watches
  (.fit, also the .zip of Garmin Connect's "Export Original"); one progress line for a
  logbook or a dive sites file. A logbook file (.ssrf, .xml, .benthic) sent from a mail
  or file app opens to be imported, after a confirmation.
- **Shared sites.** A shared map of dive sites (OpenDiving Commons) next to your own
  sites, with names from a view about 75 km wide, nearby sites grouped, and a list that
  follows the visible area.
- **Heat map.** Statistics gets "Where I dive most": the dives of the filter on a map you
  can pan and zoom, blue (few dives) to red (the most), with the leading site; up close,
  the sites' pins replace the halos.
- **Clean up the sites.** One row "Clean up the sites" opens a status page with the
  possible duplicates on a map strip, a pencil to edit each site and "Not duplicates"; it
  also lists the dives without a site (with the nearest site within 500 m) and the sites
  without a dive. A search field on Sites, a sort menu and a long press to merge sites.
- **Planned dives.** The planner is rebuilt: plans are saved in the logbook as planned
  dives and synced, with several levels and gases, volumes per gas with a bar for the
  consumed part and the reserve, a CNS bar, a decompression model for each plan, and
  sharing. A plan can start from a logbook dive; from a rebreather dive it starts on the
  diluent. The result lists every row of the dive (descent, levels, ascents, stops, the
  final ascent) with start, duration, end, speeds and gas; two SAC fields, "At the
  bottom" and "During deco"; a reserve with a SAC factor under stress and a number of
  divers; "Simplify profile" turns a measured profile into editable levels; "Save" asks
  for a title.
- **Plan sharing.** "Share plan" offers the water slate (a pocket card to print at actual
  size with cut marks, with backup plans: 5 min more, 3 m / 10 ft deeper or a lost deco
  gas, each calculated again), the PDF sheet, the table image, the planned dive's .ssrf
  file and the text summary. A dive or a plan can be shared as scrolling QR codes.
- **Best mix.** Two tabs, Nitrox and Trimix; the maximum END only applies to the trimix.
  "Prepare this mix" opens the gas blender with that mix.
- **Desaturation and flying.** A "Last dive" section with the time since surfacing, and
  "You can fly" once the wait is over; a "Wait before flying" setting (12, 18 or 24
  hours, or from the dives) puts the wait above the logbook.
- **Rebreather dives.** The Gas section draws the rebreather seen from the back, diluent
  on the left and oxygen on the right, with the bailout and stage cylinders beside it;
  "Edit dive" draws the same unit. Dive mode (open circuit, rebreather, freediving)
  chooses what the form shows.
- **Reading a gauge with the camera (Android).** In "Edit dive", a camera button in the Start and
  End fields of each cylinder reads the pressure on a digital gauge or dive computer
  display (one or two gauges, bar or psi), or on a photo. On-device text recognition;
  the photo is not kept.
- **Dive computers.** In Settings and the logbook's ⋮ menu: rename, remove or merge
  duplicates, found by serial number, then by comparing the profiles. A dive with
  several computers shows them all and "Make main" chooses one. After a download from a
  computer that is not in your equipment, "Complete the dive" offers to add it.
- **Several dives at once.** "Merge into one dive" and "Edit together…" (four tabs, a
  "Several values" state) in the logbook's selection menu, and "Shift date and time…".
- **The dives of a statistic.** Each row of My statistics and of the "By …" sections
  opens the list of its dives, newest first, under the filter in force.
- **Trips and the logbook list.** A trip can be selected and deleted while its dives stay;
  "Remove from trip" is in the dive's ⋮ menu; a bar shows where a dragged dive would
  land; dives are grouped by year; while scrolling, the band shows the month; the logbook
  can be renamed from its ⋮ menu.
- **Site map on the dive page.** When the site has GPS coordinates, a map of the site
  sits behind the header.
- **Settings.** An overview in three cards (General, Diving, Devices and data); a "Tool
  conditions" group (water type and altitude) for the planner and the gas tools; the
  water type written on downloaded dives that have none; default cylinders for open
  circuit and rebreather (diluent, oxygen, bailout); a "Download" group for Bluetooth
  devices and remembered computers; "Partial pressures" in bar or ATA; "Paper size
  (printing)": Automatic, Letter or A4; "Cylinder types" with a "Delete" for your own
  types.
- **Links.** `benthic://` and `https://benthicdivelog.app/` addresses open a dive, a
  site, the planner or a tool; a dive and a site can be shared as a link.
- **Leaving a form.** Leaving a form whose values changed (←, ✕, Android Back, the iOS
  swipe) asks "Leave without saving?" with Stay, Save and Leave. Forms are checked as you
  type.
- **Accessibility and languages.** A high-contrast mode follows the system setting
  (Android 14 and later, iOS "Increase Contrast"). French (Canada) is a language of its
  own ("courriel", "nuage"; times read "10 h 44") and a phone set to it picks it.
- **Statistics.** The "By …" sections fold; a total of time under water from 24 h is
  written in days.
- **Sample logbook.** 40 dives from 2023 to 2026 at 8 sites to try the app.
- **Scrollbar.** A dialog, a sheet or a page whose content is taller than its viewport
  shows a scrollbar on the part that scrolls, for as long as it can scroll, on every
  device.
- **Release check for the planner and the tools** (`tests/release-check.sh`, no tag
  without a green report for the commit): the 17 cases of Subsurface's planner tests
  through the façade, an independent ZH-L16C checker over 360 plans, the app chain
  (units, request, displayed values, alarms), the gas calculator, the blender against an
  independent real-gas solution and the desaturation against an independent ZH-L16C
  replay of real dives, proof that wrong inputs make each fail, the same tests compiled
  with the NDK and run on the emulator, and planner scenarios in the real app.

### Changed

- **New name.** The app is called Benthic, the paid offer Benthic+, and the name under
  the icon and in notifications Benthic Log (stores: "Benthic – Dive Log", site
  benthicdivelog.app). Installed data and sign-ins keep working.
- **New look.** The three-wave logo (a deep-blue disc with a white wave) for the app icon
  (blue to its edge on iPhone, iPad and Mac, a full blue disc on Android), the launch
  screen and About; ocean-blue header bands with a wave, side menu, profile water,
  thumbnails, cylinder drawings, selections and progress bars; rust and sand for data such
  as water temperature. Light rays and the name Benthic in its own typeface on first
  launch, with a "Beta" badge.
- **Release edition.** The default build only offers the Benthic server: it no longer
  offers to open a logbook in OneDrive, Google Drive or a personal git repository, or
  to sign in to the Subsurface cloud. A logbook that was on the Subsurface cloud is not
  opened; its files stay on the device as they were.
- **Icons.** 89 icons move to the rounded glyphs of Material Symbols; the equipment types
  take new drawings (rebreather, BCD, mask, fins, scooter); the reminder card of a new
  piece uses a bell with a plus.
- **Navigation.** On Android phones, a bottom navigation bar (Logbook, Sites, Statistics,
  Tools), an account avatar at the top right that opens a sheet (account, sync,
  Settings, About) and a back arrow on every other page; iPhone has a tab bar; tablets
  keep a sidebar or navigation rail, and no rail in portrait on Android. Back, Escape and
  the edge swipe go through one path, so a page change can no longer leave the app
  half-way.
- **Material 3 Expressive (Android).** Springy motion; dates and times in the Material
  date picker and clock; dropdown menus under their field instead of wheels and radio
  buttons; connected button groups; large titles that shrink as you scroll; a floating
  toolbar for the actions of a dive, a trip, a site and a selection; a wavy progress
  line; one snackbar style above the + button.
- **Dive page.** Redesigned: top bar with the site's name once scrolled, trip
  as a link, people and tags as chips, full-width profile with entry and exit times and
  the average depth, cylinder pressure bars from 0 to the working pressure, Gas and
  Equipment as two sections (a drawing of each cylinder with its gas, use, size and
  pressures; unused cylinders show), Conditions with the average of its stars, Tags and
  Notes under the equipment. Swiping to the next or previous dive moves both dives side
  by side. No curve is on by default, "Ceiling" shows the one given by the dive
  computer, and curves are thinner.
- **Edit dive.** A Gas group before Equipment with the dive mode and the cylinder
  drawings, each cylinder in its own sheet or card with its gas in plain words and its
  size from the type; cylinders can be reordered; deleting one asks first; Conditions
  start collapsed; People and Notes are two cards; the suggested weight comes from the
  latest dive with the same suit.
- **Dive rows.** No dividers; the dive number comes before the date; on Android the
  duration above and the depth below; the dives of an open trip are indented and can be
  checked in selection mode; "Last dive … ago" no longer breaks across lines.
- **Durations and dates.** From one hour, durations follow the language ("1 h 11" in
  French, "1:11" in English); every date follows the format chosen in Settings; relative
  times read "2 min ago".
- **Cylinder drawings.** A slimmer, more realistic shape with shoulders and a neck, no
  valve, in every screen, with a thin outline; a cylinder with only one pressure or none
  is hatched in grey. Cylinder types are one list: the types of the logbook's dives and
  your own.
- **Planner.** One "Result" card with the total time and the deco stops as key figures,
  the stops (the starting gas highlighted), the volume per gas (large type, a bar and
  its legend) and the oxygen exposure; SAC fields are dropdowns (steps of 0.01 cu ft/min
  in cubic feet); oxygen, helium and altitude are dropdowns of the usual values; the SAC
  factor under stress is 2.0 by default.
- **Sync conflict.** A dialog with readable differences, "Later" and "Undo" before
  anything is sent. With several dives, a full-screen dialog with a "Same choice for all"
  switch.
- **Filter.** The Android page is rebuilt: cylinder and gas criteria grouped, a saved
  filter fills the page and can be deleted at once with "Undo"; trips are sorted
  alphabetically.
- **Statistics.** Rows no longer show the maximum depth; charts that do not measure depth
  are blue.
- **Settings.** "Reset all settings" asks first, then keeps your list of cylinders; the
  chosen units and sort orders are kept in the system's preferences; "Renumber dives"
  moves to the logbook's menu; "Group dives into trips", "Sync automatically" and
  "Show photo and video fields" are gone (Benthic never groups on its own, sync is
  always automatic, and a Benthic+ subscriber always sees the photos).
- **Export and About.** The description says "Open-source dive logbook"; each open
  source library opens its website; the privacy policy's links can be tapped; a "Rate
  Benthic" row; the version date shows in "What's new".
- **Tablets.** The logbook list is wider in landscape and opens the first dive when none
  is shown; Settings and About open full width; the detail pane's back arrow only goes
  back inside the pane; first launch fills the screen with a blue panel and every choice
  in view.
- **Secure connections.** The OpenSSL library is replaced by Mbed TLS, compatible with
  the app's licence.
- **Editing a piece of equipment.** The piece type is a dropdown with the type's icon
  (iPhone: a "Type" row under the title); the grid of type tiles stays only in step 1 of
  "New piece" on tablet and desktop. Rebreather: its O₂ cell dates move into a new
  O₂ cells piece with the rebreather's brand left empty, and its suggested reminder is a
  service every year.
- **Interface texts.** Shorter and clearer, following the writing guide; "courriel" in
  French everywhere.

### Fixed

- **Slow buttons.** Navigation buttons reacted a fraction of a second late, and a tap that
  slid a little was sometimes ignored.
- **Large logbooks.** A logbook of a thousand dives with profiles loads faster and with
  far less memory; a long profile is drawn with fewer points; the dives behind a
  statistic open faster.
- **Units.** The units chosen on the device no longer go back to the logbook's at
  restart, and a single unit changed after "Imperial" or "Metric" is kept.
- **Saved plans.** A plan keeps its rates, reserve and other settings, and gives the same
  result when reopened.
- **Gas blender.** The helium step of a trimix was about 0.8 % short (the core read pure
  helium as air in its compressibility), and the oxygen step as much too long.
- **Planner.** The keyboard closed while typing in a level, gas or GF field; in cubic feet,
  the SAC from Settings was rounded to 0.01 cu ft/min before the calculation (20 L/min
  became 20.1).
- **Dates (desktop).** In edit mode, the date fields of the equipment and profile forms
  followed another format than Settings › "Date format".
- **Windows.** "Edit dive" and the quick entry saved only part of their fields.
- **Offline.** An unreachable server no longer opens an error report: the logbook shows
  that it is offline and tries again later. Changes made on another device reach an open
  dive without closing it.
- **Sync.** Changes received appear in Sites and in the logbook without reopening the
  app; a server that does not answer is no longer shown as a refused token; dropping a
  dive back on its own place changes nothing.
- **Dive computers.** Downloading no longer freezes the screen; a lamp or a scale whose
  name starts with "S1" is no longer taken for a dive computer.
- **Trips and numbers.** A trip of one dive is shown as a dive, and a dive on its own no
  longer shows a trip. Deleting or merging dives adjusts the numbers of later dives,
  also when some are unnumbered.
- **Sharing.** The app no longer stays stuck under a grey veil after sharing a dive or a
  plan.
- **Start-up.** The app no longer stays on a white screen before its look has loaded, and
  the launch screen stays until the first real screen is drawn.
- **Navigation.** Back no longer misbehaves after swiping to the neighbouring dive; after
  signing out on a tablet, the last dive no longer stays beside the empty logbook.
- **Statistics and layout.** A value is no longer cut in the middle of a number or word;
  a row no longer stays tinted grey after turning a large phone to landscape and back; the
  header band no longer stays darkened after touching the logbook search.
- **Logbook margins (Android).** Dive rows had 8 dp too much on each side.
- **What's new.** The list stopped after 20 entries.

## [0.2.0] - 2026-11-08

### Added

- **Dive editor with every field Subsurface desktop edits**: date and time, site, trip,
  rating, people and tags, notes, suit, dive mode, every cylinder field (type, use,
  size, working pressure, start and end pressures, O₂, He, gas switch depth with the
  MOD as helper), weights, conditions, air and water temperatures, water type,
  atmospheric pressure and "Invalid dive". Duration and maximum depth are shown, as
  measured by the dive computer. Cylinders and weights can be added and removed (a
  cylinder used by the profile cannot be removed).
- **Weights**: choosing a weight location fills in the last weight used for it, from
  Subsurface's own table.
- **Site and trip typed or chosen**: the list narrows with every word typed, in any
  order, case and accents aside; a new name creates the site or the trip. The same
  applies to the suit.
- **Renumber a dive** from the dive's ⋮ menu: the dives in between shift by one, so
  numbers stay unique and without gaps; said live under the field. One undoable step,
  as Subsurface's RenumberDives.
- **Share a dive** from its ⋮ menu: a one-page PDF sheet (profile, gas, equipment,
  people, conditions, notes), or a short text with the profile image, through the
  system share sheet.
- **Export the selected dives** from the logbook's selection menu: full logbook
  (.ssrf), UDDF, CSV list of dives, CSV profiles or PDF sheets (one page per dive),
  with Subsurface's Anonymize option. The last format is remembered.
- **Dive profile**: graduated depth and time axes, and layers to show or hide as filter
  chips: water temperature (on by default), gas, ppO₂ (0 to 1.6 bar with the 1.4 and
  1.6 limits), decompression ceiling and the 16 tissue compartments at the cursor. The
  cursor readout adds the value of each layer shown.
- **Download from the dive computer**: a "Stop download" button; the progress bar moves
  steadily while each dive is transferred.
- **Planner**: settings on their own screen (rates, stops, gas, reserve), plan data
  edited in place, the decompression ceiling on the planned profile, the SAC chosen
  from a menu.
- **Sync**: the current stage and a progress bar in the side menu; "Sync now" shows its
  progress in the button and a message confirms the end or reports the error.
- **Tablets**: list and detail side by side for Statistics, Tools and Sites (list and
  map); the dive editor opens as a sheet (iPad) or a pane (Android) over the logbook.
- **Settings**: paper size of the PDF sheets ("System" follows the region: US Letter
  where it is used, A4 elsewhere).
- **Sites**: map, site page, dives without a site, sites without coordinates and
  duplicate clean-up.
- **Delete a dive** from its ⋮ menu, with "Undo" for 10 seconds.
- **About**: privacy policy (also published as a web page) and "Question / report a
  problem" by email.
- **Swipes** between the sections of the side menu and back from a sub-screen.

### Changed

- **Units**: every measure follows the units of the settings; round defaults in each
  system (45 ft, 3,000 psi, 30 and 60 ft/min, 500 psi); the SAC in cubic feet has two
  decimals; imperial symbols are translated in the language of use.
- **Planner**: a single ascent rate; the last stop as a choice of depth.
- **Gas blender**: nitrox by default, the last mode chosen is remembered.
- **Snackbars** stay at least 4 seconds, 6 seconds when they offer "Undo".
- **Text**: the app now uses the Source Sans 3 typeface; shorter profile hint.
- **Addresses** inside the app: collections end with a slash, resources do not
  (`/dives/42`, `/sites/`).
- The "What's new" list is headed by the app's version, read from `package.json`.

### Fixed

- **Downloads**: new dives are numbered after the last dive of the logbook even when
  the download also reads older dives again.
- **Sharing by email**: Gmail sent a broken attachment, as it reads the file after the
  share sheet closes; the receiving apps now keep read access to the shared file.
- **Exports and imports through XSLT** (UDDF, CSV): Subsurface's stylesheets are shipped
  with the app, and stylesheets that include another one load again.
- **Back key**: closes only the search of the screen shown.
- **Sync now**: the list and the menu stay in place while it runs.

## [0.1.0] - 2026-11-07

First test version, for Android: logbook synced with the Subsurface cloud or kept on
the device only, dive pages with the profile, trips, sites on a map, download from the
dive computer over Bluetooth, statistics, planner and gas tools.

[0.3.0]: https://github.com/remillc/opendives/releases/tag/v0.3.0
[0.2.0]: https://github.com/remillc/opendives/releases/tag/v0.2.0
