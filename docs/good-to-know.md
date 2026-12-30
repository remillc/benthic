# Good to know

Features a diver may not find alone, kept for later: tips in the app, help texts, pages of the public site, release notes.
The form is not decided yet; this file only gathers what to tell.

One entry per feature:

- **What it does:** one or two sentences, from the diver's side, in plain words (`docs/ui-writing.md`).
- **For whom:** everyone, mobile, desktop, or Benthic+ only.
- **Where it could appear:** a tip, a help text, the site, the release notes.
- **Source:** the task or the code, to check that the entry is still true.

When a change makes such a feature, or changes one listed here, add or update its entry in the same commit.

---

## Zoom into the dive profile

- **What it does:** the ⤢ button of a dive's profile shows it full screen (turning a phone sideways
  no longer does it, since 26 December 2026). There, pinch (or the mouse wheel, Ctrl + wheel too) zooms on the time
  axis and the depths fit the part shown (they stay put while it only slides); a dashed guide always shows the values
  at one time: a press on it and a drag move it, a tap elsewhere puts it there, and it keeps its place while the curve
  slides under it; one finger (or the mouse) drags it sideways; a double tap zooms ×2 where it
  lands; the strip at the bottom shows the whole dive, its handles set the start and end of the part shown, and a tap
  beside the window centres it there. On the desktop, + and − zoom, 0 shows everything, the arrows move, and a double
  click on the profile or Ctrl+P opens it.
- **For whom:** everyone.
- **Where it could appear:** a tip on the profile, the help of the dive's page, the release notes.
- **Source:** task 2026-12-18-626; `app/src/components/ProfileFullscreen.svelte`, `app/src/lib/profile-zoom.js`.

---

## The suggested weight learns from « Ce lest était »

- **What it does:** after a dive marked « Trop lourd » or « Trop léger », the weight suggested for the next dive with the
  same suit, cylinders and water is lowered or raised by an amount the diver chooses in Réglages › Équipement ›
  « Correction du lest suggéré » (2 lb or 1 kg by default; a value can be typed). « Juste » keeps the same weight.
- **For whom:** Benthic+ (« Ce lest était » is a Benthic+ field); the setting follows the account.
- **Where it could appear:** a tip under « Ce lest était », the help of the weight suggestion, the release notes.
- **Source:** task 2026-12-18-625; `app/src/lib/weight-correction.js`, `app/src/lib/weight-suggestion.js`.

---

## Note dives by hand on the boat, complete them from the dive computer

- **What it does:** a dive entered by hand (site, buddies, notes, photos) is completed by the dive computer's dive of
  the same day when the dives are downloaded or a file is imported. Benthic pairs them in order, day by day; when the
  counts differ, the diver picks the note of each downloaded dive. The computer gives the profile and the measurements,
  the note keeps everything else, and the merged dive keeps the note's number. « Annuler » takes the merge back.
- **For whom:** everyone; with Benthic+ a dive noted on the phone is completed by a download on the desktop and the
  other way round.
- **Where it could appear:** a tip after a dive is entered by hand, the help of the download, the site's feature pages.
- **Source:** task 2026-12-17-614; `app/src/lib/noted-merge.js`, `merge_noted_dives` in `core/libbenthic/edit.cpp`.

---

## Create a trip before leaving

- **What it does:** a trip can be made before its first dive, with its arrival and departure dates. The dives downloaded
  from a dive computer, imported or entered by hand whose start falls within those dates go into the trip by themselves.
  A dive already in another trip is not moved; a dive already in the logbook is not moved either.
- **For whom:** Benthic+ only (task 2026-12-17-615: the trip's dates, its form and the joining by dates are Benthic+ data;
  without Benthic+ nothing joins and no trip file is written).
- **Where it could appear:** a tip on the empty trip, the help of « Voyages », the site's feature pages.
- **Source:** task 2026-12-16-610; `app/src/lib/trip-joins.svelte.js`.

---

## Show a certification card full screen

- **What it does:** on a certification's page, a tap on the card's photo shows it full screen, as the ⤢ button does,
  in the photo's own orientation and with the screen's brightness unchanged; a tap on the card, or a swipe left or right, shows the other
  side (the arrow keys on a keyboard too): the card turns over, and a swipe turns it with the finger. On the page, Recto / Verso turns the card over too.
- **For whom:** Benthic+ (the profile).
- **Where it could appear:** a tip on the certification's page, the release notes.
- **Source:** `app/src/pages/ProfileCert.svelte`, `app/src/components/DocumentFullScreen.svelte`.

## Swipe from one certification to the next

- **What it does:** on a phone (and a tablet held upright), a swipe left on a certification's page shows the next card
  of « Brevets et documents », a swipe right the previous one, in the list's order; the page follows the finger, as on
  a dive's page. A swipe that starts on the card's photo does it too (a tap still opens the photo full screen). The
  first and last cards only give a little. Back then goes to the list, not to the cards seen before.
- **For whom:** Benthic+ (the profile).
- **Where it could appear:** a tip on the certification's page, the release notes.
- **Source:** `app/src/pages/ProfileCert.svelte`, `app/src/lib/page-swipe.js`.

## The gear of an imported file fills the inventory

- **What it does:** importing a MacDive XML export or a UDDF file brings the gear the file lists (lamps, suits,
  undergarments, heated pieces, computers…) into the inventory: each piece once, however many dives list it, and a piece
  already there (same type, brand and model, or same serial number) is reused. Each imported dive gets the pieces it used.
  A type the app does not have becomes « Autre » with the file's type as its name. Nothing tells it on screen.
- **For whom:** Benthic+ only; without Benthic+ the gear of a file is not kept.
- **Where it could appear:** the help of « Importer », a tip in the inventory, the site's Benthic+ page, the release notes.
- **Source:** Christian's decision of 20 December 2026; `app/src/lib/gear-import.js`, `importGear` in
  `app/src/lib/inventory.svelte.js`.

## A MacDive rebreather dive keeps its mode and setpoints

- **What it does:** importing a MacDive XML export, a dive whose types include CCR comes in as a CCR rebreather dive (SCR
  or pSCR: semi-closed), and its setpoints are read from MacDive's « Set Point » events and from the logged ppO₂ when
  that is made of fixed steps (a ppO₂ that changes all the time is a sensor reading and is not taken as a setpoint).
  Nothing tells it on screen.
- **For whom:** everyone.
- **Where it could appear:** the help of « Importer », the release notes.
- **Source:** Christian's decision of 20 December 2026; `core/compat/xslt/MacDive.xslt` (header comment).

## The profile's event marks open a list or a bubble

- **What it does:** on the dive profile, a touch (or a click) on an amber badge with a number lists the dive computer's
  events grouped under it (name, value, time); a touch on a single event's icon shows its name and value in a bubble, which
  the next touch on the chart puts away. On the desktop, hovering an icon shows the bubble.
- **For whom:** everyone.
- **Where it could appear:** a tip on the profile, the help of the dive sheet, the release notes.
- **Source:** Christian's decision of 21 December 2026, task 2026-12-21-639; `app/src/components/DiveProfile.svelte`.

## A dive on two computers shows either one's profile

- **What it does:** when a dive holds the data of two dive computers (worn together, or two dives merged), the button above
  the profile chooses which computer's curve and values are drawn; the dive's figures stay the main computer's, and the
  dive opens on the main one again. The « Autres ordinateurs » layer draws the others' depth as a grey dashed line, and
  their depth at the cursor.
- **For whom:** everyone.
- **Where it could appear:** a tip on the profile, the help of the dive sheet, the release notes.
- **Source:** Christian's decision of 21 December 2026, task 2026-12-21-641; `app/src/lib/profile-computers.js`.

## A photo deleted from a trip leaves every device

- **What it does:** « Supprimer la photo » in « Modifier le voyage » deletes Benthic's copies of the photo (original and
  thumbnail) on every device of the Benthic+ account, once « Annuler » is gone; the other devices delete theirs at their
  next sync. A copy still used by a dive or another trip stays. The original in the phone's gallery or the computer's
  folder is never touched, and the server keeps the photo 90 days in its trash. Closing the app while « Annuler » shows
  still deletes it, at the next start.
- **For whom:** Benthic+.
- **Where it could appear:** the help of the trip's form, the release notes.
- **Source:** Christian's decision of 22 December 2026; `app/src/lib/media-sync.js` (`purge`, `finishDeletion`).

## Benthic+ for life does not cancel the yearly subscription

- **What it does:** a yearly subscriber can buy Benthic+ for life from Compte › Gérer le compte › « Voir les offres ».
  The store keeps renewing the yearly subscription until it is cancelled there: right after the purchase, and on
  « Gérer le compte » until it is cancelled, Benthic says so, with a link to the store's subscriptions page. Benthic+
  stays active after the cancellation. On a new phone or tablet, « Restaurer les achats » brings Benthic+ for life back.
- **For whom:** mobile, Benthic+.
- **Where it could appear:** the help of « Gérer le compte », the site's Aide, the release notes.
- **Source:** task 2026-12-22-648; `app/src/lib/lifetime-upgrade.js`, `app/src/lib/account-sheet.js` (`subscriptionDisplay`).

## Benthic Desktop buyers pay less for Benthic+ for life

- **What it does:** signed in on a phone or tablet with the account that bought Benthic Desktop, the Benthic+ offer's
  « À vie » card shows 34,99 $ US instead of 49,99 $ US (30 % off), by itself. Another account sees 49,99 $ US. The
  website always shows 49,99 $ US. Benthic Desktop's « Découvrir Benthic+ » says so too.
- **For whom:** Benthic Desktop buyers, on mobile.
- **Where it could appear:** Benthic Desktop's « Découvrir Benthic+ », the purchase e-mail of Benthic Desktop, the site's Aide.
- **Source:** task 2026-12-22-651; `app/src/lib/lifetime-discount.svelte.js`, `app/src/components/BenthicPlusPlans.svelte`.

## A trip's photos in full screen: swipe, the dive under the photo

- **What it does:** a photo tapped in « Photos » of a trip opens full screen. A swipe (‹ › on a tablet and on the
  computer, and the arrow keys there) goes through all the trip's photos, its own and its dives', with « n sur N » at the
  top. The line under the photo names its dive (« Palancar Gardens · N° 298 »): a tap opens that dive. « Télécharger »
  saves the original in Photos (in Téléchargements on the computer); « Annuler » deletes that copy. On iPhone and iPad
  the system asks for access to the library, then to confirm the deletion.
- **For whom:** Benthic+.
- **Where it could appear:** the help of the trip's page, the release notes.
- **Source:** task 2026-12-23-659; `app/src/components/MediaViewerBody.svelte` (`ondownload`, `diveOf`), `app/src/lib/media-share.js` (`downloadPhoto`).

## Species: offline search, a gallery photo joins the dive, the logbook by species

- **What it does:** without network, « Ajouter une espèce » searches the 3,000 most observed species. The list is not in
  the app (since 25 December 2026): Benthic+ downloads it by itself, in the app's language and English, when there is a network
  (again when the app's language changes, and once a week), with the thumbnails of the species in one archive (about 7 MB). The
  large photos come down by themselves on Wi-Fi only (about 66 MB), a few at a time, and resume where they stopped; without
  network a species shows its thumbnail when its large photo is not there yet. Before the first download, the offline search
  finds nothing but « Ajouter … vous-même ». Losing Benthic+ or signing out deletes the list and its photos (those of the
  logbook's species stay). When the network comes back while the dialog is open, the
  results switch to the full catalogue by themselves (task 2026-12-24-664). A photo chosen from the gallery for a species is added to the
  dive's « Photos et vidéos » too. A species added by hand (« Ajouter … vous-même ») is offered first in later searches.
  On a species' page, « Voir les N plongées dans le carnet » (under « Plongées », past 5 dives) filters the logbook to its
  dives; the × of the chip in the search box ends the filter.
  By itself, with no setting, « Ajouter une espèce » lists first the species living near the dive site (else near the phone):
  by sea for salt water (Marine Regions), by freshwater region for lakes, rivers and springs (FEOW), then the regions next to
  it, within each kind of name match. The species recorded in the site's own sea or freshwater region are grouped under
  « Signalées dans cette région », the others under « Ailleurs » (task 2026-12-26-678). « Répartition », at the bottom of a
  species' page, lists the regions where the species was recorded most first and marks the dive site's region « ce site »; it
  comes from the server, and without a network from the offline list (then only for the species that list holds).
- **For whom:** Benthic+.
- **Where it could appear:** the help of the dive's « Faune et flore », the release notes.
- **Source:** tasks 2026-12-22-653, 2026-12-24-664 and 2026-12-26-678; `app/src/lib/species.svelte.js` (`searchSpecies`, `syncOfflineSpecies`, `filterLogbookBySpecies`), `app/src/lib/species-offline.js`,
  `app/src/components/SpeciesAddBody.svelte`, `app/src/components/SpeciesPhotoChoice.svelte`.

## Species: the Wikipedia description stays on the device

- **What it does:** the description of every species of the logbook (the start of its Wikipedia article, in the app's
  language, else English) is downloaded by itself as soon as the species is added to a dive, and refreshed once a week with
  a network: a species' page and its observations show it without a network. A species without an article has no
  « Description » tab and no section.
- **For whom:** Benthic+.
- **Where it could appear:** the help of « Espèces observées », the release notes.
- **Source:** tasks 2026-12-23-661 and 2026-12-24-662; `app/src/lib/species.svelte.js` (`speciesDescription`,
  `refreshDescriptions`), benthic-server `docs/species-catalogue.md` (« Descriptions »).

## Species: an observation saves itself; a drawing for your own species

- **What it does:** an observation of a dive has no « Enregistrer » button: a note or a photo changed there is kept as it is
  typed or chosen, and when the observation closes. A species you add yourself can take a generic drawing (« Choisir une
  image », « Dessin générique »: a fish, a crab, a seaweed…) that shows wherever the species shows, until you give it a photo.
- **For whom:** Benthic+.
- **Where it could appear:** a tip on the first observation, the help of the dive's « Faune et flore », the release notes.
- **Source:** task 2026-12-24-673; `app/src/components/DiveSpeciesSection.svelte` (`flushObservation`),
  `app/src/components/SpeciesImageChoice.svelte`, `app/src/components/SpeciesDrawingPicker.svelte`.

## Species: the species of the dive's region come first

- **What it does:** in « Ajouter une espèce », the species recorded near the dive site come first, with or without a network:
  first those recorded in the site's sea (an IHO sea area, such as « Mediterranean Sea - Western Basin » or « Caribbean Sea »;
  a site ashore within 200 km of a sea counts in it) or, for fresh water, its 5° square (about 550 km), then in the seas next to
  it or the squares around it, then the others (since 25 December 2026; the seas replaced the squares for marine species). The
  kind of match still comes first (a name that starts with the text before one that contains it). Without coordinates for the
  site, the phone's position is used when the app may already read it (it never asks for it); else the order is as before.
  The offline list learns the regions at its next download (once a week, or when the app's language changes).
- **For whom:** Benthic+.
- **Where it could appear:** the help of « Ajouter une espèce », the release notes.
- **Source:** 25 December 2026; `app/src/lib/species-region.js`, `app/src/lib/species.js` (`searchOffline`),
  `app/src/lib/species.svelte.js` (the offline list's `seas`),
  `app/src/components/SpeciesAddBody.svelte`, benthic-server `docs/species-catalogue.md` (« Regions »).

---

## A refused permission can be given later

- **What it does:** Benthic asks for the position, the camera or Bluetooth only the first time a feature needs it, after
  a short explanation. « Plus tard » closes it and the next use asks again. A permission refused for good is given back
  in the system settings: Benthic's message has a « Réglages » or « Ouvrir les réglages » button that opens them. Back from
  the settings with the camera allowed, the gauge camera opens by itself (Android).
- **For whom:** mobile.
- **Where it could appear:** the help of the gauge photo and of the download, the site's privacy page, the release notes.
- **Source:** task 2026-12-26-679; `app/src/lib/permissions.svelte.js`, `app/src/components/CameraDeniedScreen.svelte`.

---

## Try the app with the sample logbook

- **What it does:** on an empty logbook, « Explorer un carnet d’exemple » under the ways to add dives opens a sample
  logbook to look around. « Commencer mon carnet » in its banner leaves it and erases the sample.
- **For whom:** mobile, without an account.
- **Where it could appear:** a tip on the empty logbook, the site.
- **Source:** task 2026-12-26-679; `app/src/pages/Logbook.svelte`, `app/src/components/ReleaseEmptyLogbook.svelte`,
  `app/src/lib/demo.svelte.js`.

---

## Tips: one bubble, once, for a hidden feature

- **What it does:** from the second visit of a screen (never in the first session), a dark blue bubble points once at a
  feature a diver may not find alone, one tip per session: selecting several dives (long press; Ctrl-click or Shift-click
  on the desktop), the profile's values (touch or hover the profile), the grey fields of a dive (touch or click one to fill
  it), a service reminder on a piece of gear, saving a dive's equipment as a kit. Using the feature, the X or a touch
  elsewhere closes it for good. Réglages › Affichage › Aide: the « Astuces » switch turns them off, « Revoir les astuces »
  shows them again. Kept on the device, not in the account.
- **For whom:** everyone (the reminder and kit tips: Benthic+).
- **Where it could appear:** the help of the settings, the release notes.
- **Source:** task 2026-12-26-680; `app/src/lib/tips.js`, `app/src/lib/tips.svelte.js`, `app/src/components/TipBubble.svelte`.

---

## Kit: save a dive's equipment as a kit

- **What it does:** the Kit card of a dive's Équipement tab always offers « Mettre à jour » (the kit takes the dive's
  pieces; its computers and archived pieces stay; off while the dive's pieces are the kit's) and « + Nouveau kit » (a kit of
  the dive's pieces, named after the kit plus « 2 », which becomes the dive's kit). A note says when the pieces differ. Both have « Annuler » in their snackbar. Dives that
  already used the kit keep their own equipment: only the next uses of the kit change.
- **For whom:** Benthic+.
- **Where it could appear:** the « Kit » tip, the help of Mon profil › Équipement, the release notes.
- **Source:** task 2026-12-26-681; `app/src/lib/kit-from-dive.js`, `app/src/components/DesktopDiveFields.svelte`,
  `app/src/components/KitNameDialog.svelte`, `app/src/lib/kit-name-ios.js`.

---

## A species' whole Wikipedia article, online only

- **What it does:** online, a species' « Description » tab shows the rest of its Wikipedia article under the summary
  (sections, pictures with their credit, links that open the browser), asked from the Benthic server when the page opens;
  offline, only the summary and « Article entier accessible en ligne ». The article is never kept on the device: it is
  asked again each time the page opens. When the article has no version in the app's language, it shows in its original
  language after « Article en anglais », and a machine-translated summary says so.
- **For whom:** Benthic+.
- **Where it could appear:** the help of Mon profil › Espèces observées, the release notes.
- **Source:** task 2026-12-30-692; `app/src/lib/species-article.js`, `app/src/components/SpeciesArticle.svelte`,
  `app/src/components/SpeciesDescription.svelte`, `app/src/components/SpeciesPage.svelte`.

## A species' photo full screen, then your photos of it

- **What it does:** on a species' page, a tap on the photo at the top opens it full screen, with the species' name and the
  photo's credit, and no button. A swipe (‹ › and the arrow keys on a tablet and on the computer) then goes through your
  photos of that species, in the order of « Vos photos », each with its usual buttons (share, remove, use as the site's
  photo). A tap on a « Vos photos » thumbnail opens the same series at that photo.
- **For whom:** Benthic+.
- **Where it could appear:** a tip on the species' page, the help of Mon profil › Espèces observées, the release notes.
- **Source:** task 2026-12-30-695; `app/src/components/SpeciesPhotoViewer.svelte`, `app/src/lib/species.js`
  (`speciesPhotoSeries`), `app/src/components/MediaViewerBody.svelte` (`species`).
