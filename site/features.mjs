// SPDX-License-Identifier: GPL-2.0
// The feature carousels of the public site (task 2026-12-17-616): the home page (5 slides), the Benthic+ page (6) and
// Benthic Bureau's page (5). Mock-ups: docs/mockups/site-accueil-carrousel.dc.html, site-btplus-carrousel,
// site-bureau-carrousel and their phone versions (site-m-*). The slides are data, one set of texts per language; the
// illustrations are drawn in HTML and CSS (site.css, .bc-feature-art) from the slide's own words.
// build.mjs typesets the texts (typeset()) and renders them with carousel() below.

/** Dive computer brands shown as chips on the home page's « Dive computers » slide, in the mock-up's order. */
const DC_BRANDS = ['Shearwater', 'Suunto', 'Garmin', 'Mares', 'Scubapro', 'Oceanic', 'Aqualung', 'Cressi', 'Heinrichs Weikamp', 'Ratio', 'Divesoft', 'Seac'];

/** Logbook formats shown as chips on Benthic Bureau's « Import » slide, in the mock-up's order. */
const IMPORT_CHIPS = ['Subsurface (.ssrf)', 'UDDF', 'Garmin FIT', 'CSV', 'DAN DL7', 'Suunto DM5', 'MacDive', 'Diving Log', 'DivingLog XML', 'Shearwater Cloud', 'JDiveLog', 'Divesoft'];

/**
 * The texts of each language. `slides.<page>` holds, per slide, the eyebrow, the title, the paragraph and `art`, the
 * words of its illustration. Counts (dive computer models and brands, import formats) are given by build.mjs.
 */
export const FEATURE_TEXTS = {
  en: {
    labels: { home: 'What Benthic does differently', compare: 'What Benthic+ adds', desktop: 'What Benthic Bureau offers' },
    roledescription: 'carousel',
    prev: 'Previous feature',
    next: 'Next feature',
    dots: 'Features',
    of: (/** @type {number} */ i, /** @type {number} */ n) => `${i} of ${n}`,
    slide: 'slide',
    colon: ': ',
    pictures: {
      trip: 'Two dives noted by hand, each beside the downloaded dive it matches',
      planner: 'The profile of a planned dive, with its stops and its table',
      computers: 'The number of supported models and the main brands',
      data: 'The logbook’s export files: .benthic, .ssrf, UDDF and CSV',
      offline: 'The logbook open without a connection, with three sites in Roatán',
      sync: 'A phone, a tablet and Benthic Bureau, all up to date',
      backup: 'Three encrypted backups, one a day',
      gear: 'A gear list with the next services',
      map: 'A world map with dive sites, and the card of one site',
      photos: 'Six photos and videos of a dive',
      trips: 'The card of a trip to Cozumel',
      big: 'Two dive profiles side by side on a large chart',
      where: 'A logbook in Dropbox, OneDrive, a git repository or on a WebDAV server',
      download: 'A computer plugged in by USB, another by Bluetooth, and a download under way',
      import: 'The number of imported formats and the main ones',
    },
    slides: {
      home: [
        {
          id: 'trip',
          eyebrow: 'On a trip',
          title: 'Note on the boat, download in the evening',
          text: 'Jot down your dives between immersions: the site, your buddies, a remark. In the evening, download your dive computer. Benthic joins your notes with the computer’s measurements, day by day and in order. Check the pairs at a glance, and you’re done.',
          art: {
            date: '2026-11-08',
            pairs: [
              ['No. 41 · Mary’s Place', 'Noted by hand · With Julie · 3 photos', 'Perdix 2 · 8:05 AM', '52 min', '82 ft'],
              ['No. 42 · Spooky Channel', 'Noted by hand · With Julie', 'Perdix 2 · 10:42 AM', '61 min', '59 ft'],
            ],
            downloaded: 'Downloaded',
            merge: 'Merge the 4 dives',
          },
        },
        {
          id: 'planner',
          eyebrow: 'Planner',
          title: 'Plan your dives, decompression included',
          text: 'Stops, several gases, rebreather and a slate to take along: the full planner is free, on your phone and on your tablet.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Bottom gas', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Total time', '58 min']] },
        },
        {
          id: 'computers',
          eyebrow: 'Dive computers',
          title: 'All your computers, one app',
          text: (/** @type {number} */ about, /** @type {number} */ brands) => `Over ${about} models from ${brands} brands download by Bluetooth or USB cable: Shearwater, Suunto, Garmin, Mares, Scubapro and many more. Change computers, keep your logbook.`,
          art: { line: (/** @type {number} */ brands) => `models · ${brands} brands · Bluetooth and USB`, more: (/** @type {number} */ n) => `and ${n} more…` },
        },
        {
          id: 'data',
          eyebrow: 'Your data',
          title: 'Your logbook is yours',
          text: 'Open format, full export, public source code. Export your whole logbook whenever you like, to the app of your choice. Nothing locks you in.',
          art: {
            files: [
              ['.benthic', 'My logbook.benthic', 'The whole logbook, photos included'],
              ['.ssrf', 'Logbook file (.ssrf)', 'Readable by Subsurface'],
              ['UDDF', 'UDDF exchange format', 'Readable by most logbooks'],
              ['CSV', 'Spreadsheet (CSV)', 'Your figures, in Excel or LibreOffice'],
            ],
          },
        },
        {
          id: 'offline',
          eyebrow: 'Offline',
          title: 'Anywhere, even without a network',
          text: 'The logbook and the planner work without a connection, from the boat to the ends of the earth.',
          art: { chip: 'Offline · everything works', map: 'Roatán · 3 sites' },
        },
      ],
      compare: [
        {
          id: 'sync',
          eyebrow: 'Sync',
          title: 'The same logbook on all your devices',
          text: 'Log a dive on the boat, find it on your tablet and your computer. Benthic syncs everything, photos included.',
          art: { devices: [['Julie’s iPhone', 'Up to date · 2 min ago'], ['Tablet', 'Up to date · 2 min ago'], ['Benthic Bureau', 'Up to date · 5 min ago']], total: '1,287 dives · 3,412 photos' },
        },
        {
          id: 'backup',
          eyebrow: 'Backup',
          title: 'An encrypted copy, every day',
          text: 'Your logbook backs itself up. Made a mistake? Go back to an earlier version in one step.',
          art: { copies: [['Today, 9:12 AM', 'Encrypted backup · 1,287 dives'], ['Yesterday, 9:40 PM', 'Encrypted backup · 1,283 dives'], ['December 15', 'Encrypted backup · 1,279 dives']], restore: 'Restore' },
        },
        {
          id: 'gear',
          eyebrow: 'Equipment',
          title: 'Your equipment, nothing forgotten',
          text: 'Regulators, computers, cylinders: Benthic counts each item’s dives and reminds you 30 days before each service.',
          art: { items: [['Apeks XTX50 regulator', 'Service in 30 days'], ['Perdix 2', '212 dives · battery changed in May'], ['12 L cylinder', 'Visual inspection in March 2027'], ['5 mm wetsuit', '88 dives']], soon: 'Soon' },
        },
        {
          id: 'map',
          eyebrow: 'World map',
          title: 'The sites logged by every diver',
          text: 'Find a site, see its depth and conditions, then add it to your logbook in one step.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · light current · 312 dives logged', add: 'Add' },
        },
        {
          id: 'photos',
          eyebrow: 'Photos and videos',
          title: 'Your photos, with your dives',
          text: 'Attach your photos and videos to each dive. They follow you on all your devices.',
          art: { dive: 'No. 298 · Palancar Gardens · 6 photos and videos' },
        },
        {
          id: 'trips',
          eyebrow: 'Trips',
          title: 'The whole trip, in one place',
          text: 'Cover, dive centre, documents, memories and "I’d go back": the full sheet of every trip.',
          art: { place: 'Cozumel', line: 'Quintana Roo, Mexico · March 12 to 19', chips: ['Arrecife Azul Divers', '3 documents', 'Green turtle, eagle ray'], back: 'I’d go back' },
        },
      ],
      desktop: [
        {
          id: 'big',
          eyebrow: 'Full size',
          title: 'Your dives on a big screen',
          text: 'Compare your profiles side by side, sort your logbook in columns and edit several dives at once.',
          art: { a: 'No. 298 · 26.4 m', b: 'No. 312 · 31.0 m', legend: ['Palancar Gardens, 2026', 'Palancar Gardens, 2027'] },
        },
        {
          id: 'where',
          eyebrow: 'Your logbook, wherever you like',
          title: 'A file, a git repository or WebDAV',
          text: 'Save your logbook in Dropbox or OneDrive, in a git repository or on a WebDAV server. Subsurface can still read it.',
          art: { places: [['Dropbox', 'My logbook.benthic'], ['OneDrive', 'Documents › Diving'], ['Git repository', 'git.example.org/logbook'], ['WebDAV server', 'dav.example.org']] },
        },
        {
          id: 'download',
          eyebrow: 'By cable or Bluetooth',
          title: 'Download on your computer',
          text: 'Plug in your dive computer by USB or connect it by Bluetooth: your dives go straight into the logbook.',
          art: { usb: ['Perdix 2 · USB cable', 'Plugged in · 12 new dives'], ble: ['Teric · Bluetooth', 'Nearby, ready'], progress: 'Downloading · 8 of 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Planner',
          title: 'Plan from the keyboard, decompression included',
          text: 'Stops, several gases and rebreather, with the profile and the slate in front of you.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Bottom gas', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Total time', '58 min']] },
        },
        {
          id: 'import',
          eyebrow: 'Import',
          title: 'Bring your whole logbook',
          text: (/** @type {number} */ n) => `${n} logbook formats, including Subsurface, UDDF, FIT and CSV. Your years of diving come with you.`,
          art: { line: 'logbook formats', more: (/** @type {number} */ n) => `and ${n} more…` },
        },
      ],
    },
  },
  fr: {
    labels: { home: 'Ce que Benthic fait autrement', compare: 'Ce que Benthic+ ajoute', desktop: 'Ce que Benthic Bureau offre' },
    roledescription: 'carrousel',
    prev: 'Fonction précédente',
    next: 'Fonction suivante',
    dots: 'Fonctions',
    of: (/** @type {number} */ i, /** @type {number} */ n) => `${i} sur ${n}`,
    slide: 'diapositive',
    colon: ' : ',
    pictures: {
      trip: 'Deux plongées notées à la main, chacune à côté de la plongée téléchargée qui lui correspond',
      planner: 'Le profil d’une plongée planifiée, avec ses paliers et son tableau',
      computers: 'Le nombre de modèles pris en charge et les principales marques',
      data: 'Les fichiers d’export du carnet : .benthic, .ssrf, UDDF et CSV',
      offline: 'Le carnet ouvert sans réseau, avec trois sites de Roatán',
      sync: 'Un téléphone, une tablette et Benthic Bureau, tous à jour',
      backup: 'Trois sauvegardes chiffrées, une par jour',
      gear: 'Une liste d’équipement avec les prochains entretiens',
      map: 'Une carte du monde avec des sites de plongée, et la fiche d’un site',
      photos: 'Six photos et vidéos d’une plongée',
      trips: 'La fiche d’un voyage à Cozumel',
      big: 'Deux profils de plongée côte à côte sur un grand graphique',
      where: 'Un carnet dans Dropbox, OneDrive, un dépôt git ou sur un serveur WebDAV',
      download: 'Un ordinateur branché en USB, un autre en Bluetooth, et un téléchargement en cours',
      import: 'Le nombre de formats importés et les principaux',
    },
    slides: {
      home: [
        {
          id: 'trip',
          eyebrow: 'En voyage',
          title: 'Notez sur le bateau, téléchargez le soir',
          text: 'Notez vos plongées en quelques mots entre deux immersions : le site, les compagnons, une remarque. Le soir, téléchargez votre ordinateur de plongée. Benthic réunit vos notes et les mesures de l’ordinateur, jour par jour et dans l’ordre. Vous vérifiez les paires d’un coup d’œil, et c’est fait.',
          art: {
            date: '2026-11-08',
            pairs: [
              ['Nº 41 · Mary’s Place', 'Notée à la main · Avec Julie · 3 photos', 'Perdix 2 · 8 h 05', '52 min', '82 pi'],
              ['Nº 42 · Spooky Channel', 'Notée à la main · Avec Julie', 'Perdix 2 · 10 h 42', '61 min', '59 pi'],
            ],
            downloaded: 'Téléchargée',
            merge: 'Fusionner les 4 plongées',
          },
        },
        {
          id: 'planner',
          eyebrow: 'Planificateur',
          title: 'Planifiez vos plongées, décompression comprise',
          text: 'Paliers, plusieurs gaz, recycleur et ardoise à emporter : le planificateur complet est gratuit, sur votre téléphone comme sur votre tablette.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gaz de fond', 'Tx 18/45'], ['Déco', 'EAN50 · O₂'], ['Temps total', '58 min']] },
        },
        {
          id: 'computers',
          eyebrow: 'Ordinateurs de plongée',
          title: 'Tous vos ordinateurs, une seule app',
          text: (/** @type {number} */ about, /** @type {number} */ brands) => `Plus de ${about} modèles de ${brands} marques se téléchargent en Bluetooth ou par câble USB : Shearwater, Suunto, Garmin, Mares, Scubapro et bien d’autres. Changez d’ordinateur, gardez votre carnet.`,
          art: { line: (/** @type {number} */ brands) => `modèles · ${brands} marques · Bluetooth et USB`, more: (/** @type {number} */ n) => `et ${n} autres…` },
        },
        {
          id: 'data',
          eyebrow: 'Vos données',
          title: 'Votre carnet vous appartient',
          text: 'Format ouvert, export complet, code source public. Exportez tout votre carnet quand vous voulez, vers l’app de votre choix. Rien ne vous enferme.',
          art: {
            files: [
              ['.benthic', 'Mon carnet.benthic', 'Le carnet complet, photos comprises'],
              ['.ssrf', 'Fichier carnet (.ssrf)', 'Lisible par Subsurface'],
              ['UDDF', 'Format d’échange UDDF', 'Lisible par la plupart des carnets'],
              ['CSV', 'Tableur (CSV)', 'Vos chiffres, dans Excel ou LibreOffice'],
            ],
          },
        },
        {
          id: 'offline',
          eyebrow: 'Hors ligne',
          title: 'Partout, même sans réseau',
          text: 'Le carnet et le planificateur fonctionnent sans connexion, du bateau au bout du monde.',
          art: { chip: 'Hors ligne · tout fonctionne', map: 'Roatán · 3 sites' },
        },
      ],
      compare: [
        {
          id: 'sync',
          eyebrow: 'Synchro',
          title: 'Le même carnet sur tous vos appareils',
          text: 'Notez une plongée sur le bateau, retrouvez-la sur votre tablette et votre ordinateur. Benthic synchronise tout, photos comprises.',
          art: { devices: [['iPhone de Julie', 'À jour · il y a 2 min'], ['Tablette', 'À jour · il y a 2 min'], ['Benthic Bureau', 'À jour · il y a 5 min']], total: '1 287 plongées · 3 412 photos' },
        },
        {
          id: 'backup',
          eyebrow: 'Sauvegarde',
          title: 'Une copie chiffrée, chaque jour',
          text: 'Votre carnet est sauvegardé tout seul. Une erreur ? Revenez à une version d’avant en un geste.',
          art: { copies: [['Aujourd’hui, 9 h 12', 'Sauvegarde chiffrée · 1 287 plongées'], ['Hier, 21 h 40', 'Sauvegarde chiffrée · 1 283 plongées'], ['15 décembre', 'Sauvegarde chiffrée · 1 279 plongées']], restore: 'Restaurer' },
        },
        {
          id: 'gear',
          eyebrow: 'Équipement',
          title: 'Votre équipement, sans rien oublier',
          text: 'Détendeurs, ordinateurs, bouteilles : Benthic compte les plongées de chaque pièce et vous prévient 30 jours avant chaque entretien.',
          art: { items: [['Détendeur Apeks XTX50', 'Entretien dans 30 jours'], ['Perdix 2', '212 plongées · pile changée en mai'], ['Bouteille 12 L', 'Inspection visuelle en mars 2027'], ['Combinaison 5 mm', '88 plongées']], soon: 'Bientôt' },
        },
        {
          id: 'map',
          eyebrow: 'Carte mondiale',
          title: 'Les sites notés par tous les plongeurs',
          text: 'Trouvez un site, voyez sa profondeur et ses conditions, puis ajoutez-le à votre carnet en un geste.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · courant faible · 312 plongées notées', add: 'Ajouter' },
        },
        {
          id: 'photos',
          eyebrow: 'Photos et vidéos',
          title: 'Vos photos, avec vos plongées',
          text: 'Joignez vos photos et vidéos à chaque plongée. Elles vous suivent sur tous vos appareils.',
          art: { dive: 'Nº 298 · Palancar Gardens · 6 photos et vidéos' },
        },
        {
          id: 'trips',
          eyebrow: 'Voyages',
          title: 'Tout le voyage, au même endroit',
          text: 'Couverture, centre de plongée, documents, souvenirs et « J’y retournerais » : la fiche complète de chaque voyage.',
          art: { place: 'Cozumel', line: 'Quintana Roo, Mexique · 12 au 19 mars', chips: ['Arrecife Azul Divers', '3 documents', 'Tortue verte, raie aigle'], back: 'J’y retournerais' },
        },
      ],
      desktop: [
        {
          id: 'big',
          eyebrow: 'En grand',
          title: 'Vos plongées sur grand écran',
          text: 'Comparez vos profils côte à côte, triez votre carnet en colonnes et modifiez plusieurs plongées d’un coup.',
          art: { a: 'Nº 298 · 26,4 m', b: 'Nº 312 · 31,0 m', legend: ['Palancar Gardens, 2026', 'Palancar Gardens, 2027'] },
        },
        {
          id: 'where',
          eyebrow: 'Votre carnet, où vous voulez',
          title: 'Un fichier, un dépôt git ou WebDAV',
          text: 'Enregistrez votre carnet dans Dropbox ou OneDrive, dans un dépôt git ou sur un serveur WebDAV. Il reste lisible par Subsurface.',
          art: { places: [['Dropbox', 'Mon carnet.benthic'], ['OneDrive', 'Documents › Plongée'], ['Dépôt git', 'git.exemple.org/carnet'], ['Serveur WebDAV', 'dav.exemple.org']] },
        },
        {
          id: 'download',
          eyebrow: 'Par câble ou en Bluetooth',
          title: 'Téléchargez sur l’ordinateur',
          text: 'Branchez votre ordinateur de plongée en USB ou connectez-le en Bluetooth : vos plongées arrivent directement dans le carnet.',
          art: { usb: ['Perdix 2 · câble USB', 'Branché · 12 nouvelles plongées'], ble: ['Teric · Bluetooth', 'À proximité, prêt'], progress: 'Téléchargement · 8 sur 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Planificateur',
          title: 'Planifiez au clavier, décompression comprise',
          text: 'Paliers, plusieurs gaz et recycleur, avec le profil et l’ardoise sous les yeux.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gaz de fond', 'Tx 18/45'], ['Déco', 'EAN50 · O₂'], ['Temps total', '58 min']] },
        },
        {
          id: 'import',
          eyebrow: 'Importation',
          title: 'Apportez tout votre carnet',
          text: (/** @type {number} */ n) => `${n} formats de carnet, dont Subsurface, UDDF, FIT et CSV. Vos années de plongée vous suivent.`,
          art: { line: 'formats de carnet', more: (/** @type {number} */ n) => `et ${n} autres…` },
        },
      ],
    },
  },
  de: {
    labels: { home: 'Was Benthic anders macht', compare: 'Was Benthic+ hinzufügt', desktop: 'Was Benthic Bureau bietet' },
    roledescription: 'Karussell',
    prev: 'Vorherige Funktion',
    next: 'Nächste Funktion',
    dots: 'Funktionen',
    of: (/** @type {number} */ i, /** @type {number} */ n) => `${i} von ${n}`,
    slide: 'Folie',
    colon: ': ',
    pictures: {
      trip: 'Zwei von Hand notierte Tauchgänge, jeder neben dem passenden geladenen Tauchgang',
      planner: 'Das Profil eines geplanten Tauchgangs, mit Stopps und Tabelle',
      computers: 'Die Zahl der unterstützten Modelle und die wichtigsten Marken',
      data: 'Die Exportdateien des Logbuchs: .benthic, .ssrf, UDDF und CSV',
      offline: 'Das Logbuch ohne Verbindung geöffnet, mit drei Tauchplätzen auf Roatán',
      sync: 'Ein Telefon, ein Tablet und Benthic Bureau, alle aktuell',
      backup: 'Drei verschlüsselte Sicherungen, eine pro Tag',
      gear: 'Eine Ausrüstungsliste mit den nächsten Wartungen',
      map: 'Eine Weltkarte mit Tauchplätzen und der Karte eines Tauchplatzes',
      photos: 'Sechs Fotos und Videos eines Tauchgangs',
      trips: 'Die Karte einer Reise nach Cozumel',
      big: 'Zwei Tauchprofile nebeneinander in einem großen Diagramm',
      where: 'Ein Logbuch in Dropbox, OneDrive, einem Git-Repository oder auf einem WebDAV-Server',
      download: 'Ein Computer per USB angeschlossen, ein anderer per Bluetooth, und ein laufender Download',
      import: 'Die Zahl der importierten Formate und die wichtigsten',
    },
    slides: {
      home: [
        {
          id: 'trip',
          eyebrow: 'Auf Reisen',
          title: 'Auf dem Boot notieren, am Abend herunterladen',
          text: 'Notieren Sie Ihre Tauchgänge zwischen zwei Abstiegen in wenigen Worten: Tauchplatz, Buddys, eine Bemerkung. Am Abend laden Sie Ihren Tauchcomputer herunter. Benthic führt Ihre Notizen und die Messwerte des Computers zusammen, Tag für Tag und der Reihe nach. Ein Blick auf die Paare genügt.',
          art: {
            date: '2026-11-08',
            pairs: [
              ['Nr. 41 · Mary’s Place', 'Von Hand notiert · Mit Julie · 3 Fotos', 'Perdix 2 · 08:05', '52 min', '82 ft'],
              ['Nr. 42 · Spooky Channel', 'Von Hand notiert · Mit Julie', 'Perdix 2 · 10:42', '61 min', '59 ft'],
            ],
            downloaded: 'Heruntergeladen',
            merge: 'Die 4 Tauchgänge zusammenführen',
          },
        },
        {
          id: 'planner',
          eyebrow: 'Planer',
          title: 'Planen Sie Ihre Tauchgänge, Dekompression inklusive',
          text: 'Stopps, mehrere Gase, Kreislaufgerät und eine Tafel zum Mitnehmen: Der vollständige Planer ist kostenlos, auf dem Handy wie auf dem Tablet.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Grundgas', 'Tx 18/45'], ['Deko', 'EAN50 · O₂'], ['Gesamtzeit', '58 min']] },
        },
        {
          id: 'computers',
          eyebrow: 'Tauchcomputer',
          title: 'Alle Ihre Computer, eine App',
          text: (/** @type {number} */ about, /** @type {number} */ brands) => `Über ${about} Modelle von ${brands} Marken werden per Bluetooth oder USB-Kabel heruntergeladen: Shearwater, Suunto, Garmin, Mares, Scubapro und viele mehr. Wechseln Sie den Computer, behalten Sie Ihr Logbuch.`,
          art: { line: (/** @type {number} */ brands) => `Modelle · ${brands} Marken · Bluetooth und USB`, more: (/** @type {number} */ n) => `und ${n} weitere…` },
        },
        {
          id: 'data',
          eyebrow: 'Ihre Daten',
          title: 'Ihr Logbuch gehört Ihnen',
          text: 'Offenes Format, vollständiger Export, öffentlicher Quellcode. Exportieren Sie Ihr ganzes Logbuch, wann Sie wollen, in die App Ihrer Wahl. Nichts bindet Sie.',
          art: {
            files: [
              ['.benthic', 'Mein Logbuch.benthic', 'Das ganze Logbuch, Fotos inklusive'],
              ['.ssrf', 'Logbuchdatei (.ssrf)', 'Lesbar für Subsurface'],
              ['UDDF', 'Austauschformat UDDF', 'Lesbar für die meisten Logbücher'],
              ['CSV', 'Tabelle (CSV)', 'Ihre Zahlen, in Excel oder LibreOffice'],
            ],
          },
        },
        {
          id: 'offline',
          eyebrow: 'Offline',
          title: 'Überall, auch ohne Netz',
          text: 'Logbuch und Planer funktionieren ohne Verbindung, vom Boot bis ans Ende der Welt.',
          art: { chip: 'Offline · alles funktioniert', map: 'Roatán · 3 Tauchplätze' },
        },
      ],
      compare: [
        {
          id: 'sync',
          eyebrow: 'Synchronisierung',
          title: 'Dasselbe Logbuch auf allen Geräten',
          text: 'Notieren Sie einen Tauchgang auf dem Boot und finden Sie ihn auf Tablet und Computer wieder. Benthic synchronisiert alles, Fotos inklusive.',
          art: { devices: [['Julies iPhone', 'Aktuell · vor 2 min'], ['Tablet', 'Aktuell · vor 2 min'], ['Benthic Bureau', 'Aktuell · vor 5 min']], total: '1.287 Tauchgänge · 3.412 Fotos' },
        },
        {
          id: 'backup',
          eyebrow: 'Sicherung',
          title: 'Eine verschlüsselte Kopie, jeden Tag',
          text: 'Ihr Logbuch wird von selbst gesichert. Ein Fehler? Kehren Sie mit einem Schritt zu einer früheren Version zurück.',
          art: { copies: [['Heute, 09:12', 'Verschlüsselte Sicherung · 1.287 Tauchgänge'], ['Gestern, 21:40', 'Verschlüsselte Sicherung · 1.283 Tauchgänge'], ['15. Dezember', 'Verschlüsselte Sicherung · 1.279 Tauchgänge']], restore: 'Wiederherstellen' },
        },
        {
          id: 'gear',
          eyebrow: 'Ausrüstung',
          title: 'Ihre Ausrüstung, nichts vergessen',
          text: 'Atemregler, Computer, Flaschen: Benthic zählt die Tauchgänge jedes Teils und erinnert Sie 30 Tage vor jeder Wartung.',
          art: { items: [['Atemregler Apeks XTX50', 'Wartung in 30 Tagen'], ['Perdix 2', '212 Tauchgänge · Batterie im Mai gewechselt'], ['Flasche 12 L', 'Sichtprüfung im März 2027'], ['Anzug 5 mm', '88 Tauchgänge']], soon: 'Bald' },
        },
        {
          id: 'map',
          eyebrow: 'Weltkarte',
          title: 'Die Tauchplätze aller Taucher',
          text: 'Finden Sie einen Tauchplatz, sehen Sie Tiefe und Bedingungen, und fügen Sie ihn mit einem Schritt Ihrem Logbuch hinzu.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · schwache Strömung · 312 notierte Tauchgänge', add: 'Hinzufügen' },
        },
        {
          id: 'photos',
          eyebrow: 'Fotos und Videos',
          title: 'Ihre Fotos, bei Ihren Tauchgängen',
          text: 'Hängen Sie Fotos und Videos an jeden Tauchgang. Sie begleiten Sie auf allen Geräten.',
          art: { dive: 'Nr. 298 · Palancar Gardens · 6 Fotos und Videos' },
        },
        {
          id: 'trips',
          eyebrow: 'Reisen',
          title: 'Die ganze Reise an einem Ort',
          text: 'Titelbild, Tauchbasis, Dokumente, Erinnerungen und „Würde wieder hinfahren“: das vollständige Blatt jeder Reise.',
          art: { place: 'Cozumel', line: 'Quintana Roo, Mexiko · 12. bis 19. März', chips: ['Arrecife Azul Divers', '3 Dokumente', 'Grüne Meeresschildkröte, Adlerrochen'], back: 'Würde wieder hinfahren' },
        },
      ],
      desktop: [
        {
          id: 'big',
          eyebrow: 'Im Großformat',
          title: 'Ihre Tauchgänge auf dem großen Bildschirm',
          text: 'Vergleichen Sie Profile nebeneinander, sortieren Sie Ihr Logbuch in Spalten und bearbeiten Sie mehrere Tauchgänge auf einmal.',
          art: { a: 'Nr. 298 · 26,4 m', b: 'Nr. 312 · 31,0 m', legend: ['Palancar Gardens, 2026', 'Palancar Gardens, 2027'] },
        },
        {
          id: 'where',
          eyebrow: 'Ihr Logbuch, wo Sie wollen',
          title: 'Eine Datei, ein Git-Repository oder WebDAV',
          text: 'Speichern Sie Ihr Logbuch in Dropbox oder OneDrive, in einem Git-Repository oder auf einem WebDAV-Server. Subsurface kann es weiterhin lesen.',
          art: { places: [['Dropbox', 'Mein Logbuch.benthic'], ['OneDrive', 'Dokumente › Tauchen'], ['Git-Repository', 'git.example.org/logbuch'], ['WebDAV-Server', 'dav.example.org']] },
        },
        {
          id: 'download',
          eyebrow: 'Per Kabel oder Bluetooth',
          title: 'Auf den Computer herunterladen',
          text: 'Schließen Sie Ihren Tauchcomputer per USB an oder verbinden Sie ihn per Bluetooth: Ihre Tauchgänge kommen direkt ins Logbuch.',
          art: { usb: ['Perdix 2 · USB-Kabel', 'Angeschlossen · 12 neue Tauchgänge'], ble: ['Teric · Bluetooth', 'In der Nähe, bereit'], progress: 'Herunterladen · 8 von 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Planer',
          title: 'Mit der Tastatur planen, Dekompression inklusive',
          text: 'Stopps, mehrere Gase und Kreislaufgerät, mit Profil und Tafel vor Augen.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Grundgas', 'Tx 18/45'], ['Deko', 'EAN50 · O₂'], ['Gesamtzeit', '58 min']] },
        },
        {
          id: 'import',
          eyebrow: 'Import',
          title: 'Bringen Sie Ihr ganzes Logbuch mit',
          text: (/** @type {number} */ n) => `${n} Logbuchformate, darunter Subsurface, UDDF, FIT und CSV. Ihre Taucherjahre kommen mit.`,
          art: { line: 'Logbuchformate', more: (/** @type {number} */ n) => `und ${n} weitere…` },
        },
      ],
    },
  },
  es: {
    labels: { home: 'Lo que Benthic hace de otra manera', compare: 'Lo que añade Benthic+', desktop: 'Lo que ofrece Benthic Bureau' },
    roledescription: 'carrusel',
    prev: 'Función anterior',
    next: 'Función siguiente',
    dots: 'Funciones',
    of: (/** @type {number} */ i, /** @type {number} */ n) => `${i} de ${n}`,
    slide: 'diapositiva',
    colon: ': ',
    pictures: {
      trip: 'Dos inmersiones anotadas a mano, cada una junto a la inmersión descargada que le corresponde',
      planner: 'El perfil de una inmersión planificada, con sus paradas y su tabla',
      computers: 'El número de modelos compatibles y las marcas principales',
      data: 'Los archivos de exportación del diario: .benthic, .ssrf, UDDF y CSV',
      offline: 'El diario abierto sin conexión, con tres sitios de Roatán',
      sync: 'Un teléfono, una tableta y Benthic Bureau, todos al día',
      backup: 'Tres copias cifradas, una por día',
      gear: 'Una lista de equipo con los próximos mantenimientos',
      map: 'Un mapa del mundo con sitios de buceo, y la ficha de un sitio',
      photos: 'Seis fotos y vídeos de una inmersión',
      trips: 'La ficha de un viaje a Cozumel',
      big: 'Dos perfiles de inmersión lado a lado en un gráfico grande',
      where: 'Un diario en Dropbox, OneDrive, un repositorio git o en un servidor WebDAV',
      download: 'Un ordenador conectado por USB, otro por Bluetooth, y una descarga en curso',
      import: 'El número de formatos importados y los principales',
    },
    slides: {
      home: [
        {
          id: 'trip',
          eyebrow: 'De viaje',
          title: 'Anota en el barco, descarga por la noche',
          text: 'Anota tus inmersiones en pocas palabras entre una y otra: el sitio, los compañeros, un comentario. Por la noche, descarga tu ordenador de buceo. Benthic une tus notas con las mediciones del ordenador, día a día y en orden. Revisas las parejas de un vistazo, y listo.',
          art: {
            date: '2026-11-08',
            pairs: [
              ['N.º 41 · Mary’s Place', 'Anotada a mano · Con Julie · 3 fotos', 'Perdix 2 · 8:05', '52 min', '82 ft'],
              ['N.º 42 · Spooky Channel', 'Anotada a mano · Con Julie', 'Perdix 2 · 10:42', '61 min', '59 ft'],
            ],
            downloaded: 'Descargada',
            merge: 'Unir las 4 inmersiones',
          },
        },
        {
          id: 'planner',
          eyebrow: 'Planificador',
          title: 'Planifica tus inmersiones, descompresión incluida',
          text: 'Paradas, varios gases, recicladores y una pizarra para llevar: el planificador completo es gratis, en tu teléfono y en tu tableta.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gas de fondo', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Tiempo total', '58 min']] },
        },
        {
          id: 'computers',
          eyebrow: 'Ordenadores de buceo',
          title: 'Todos tus ordenadores, una sola app',
          text: (/** @type {number} */ about, /** @type {number} */ brands) => `Más de ${about} modelos de ${brands} marcas se descargan por Bluetooth o cable USB: Shearwater, Suunto, Garmin, Mares, Scubapro y muchos más. Cambia de ordenador, conserva tu diario.`,
          art: { line: (/** @type {number} */ brands) => `modelos · ${brands} marcas · Bluetooth y USB`, more: (/** @type {number} */ n) => `y ${n} más…` },
        },
        {
          id: 'data',
          eyebrow: 'Tus datos',
          title: 'Tu diario es tuyo',
          text: 'Formato abierto, exportación completa, código fuente público. Exporta todo tu diario cuando quieras, a la app que elijas. Nada te ata.',
          art: {
            files: [
              ['.benthic', 'Mi diario.benthic', 'El diario completo, fotos incluidas'],
              ['.ssrf', 'Archivo de diario (.ssrf)', 'Legible por Subsurface'],
              ['UDDF', 'Formato de intercambio UDDF', 'Legible por la mayoría de los diarios'],
              ['CSV', 'Hoja de cálculo (CSV)', 'Tus cifras, en Excel o LibreOffice'],
            ],
          },
        },
        {
          id: 'offline',
          eyebrow: 'Sin conexión',
          title: 'En todas partes, incluso sin red',
          text: 'El diario y el planificador funcionan sin conexión, del barco al fin del mundo.',
          art: { chip: 'Sin conexión · todo funciona', map: 'Roatán · 3 sitios' },
        },
      ],
      compare: [
        {
          id: 'sync',
          eyebrow: 'Sincronización',
          title: 'El mismo diario en todos tus dispositivos',
          text: 'Anota una inmersión en el barco y encuéntrala en tu tableta y tu ordenador. Benthic lo sincroniza todo, fotos incluidas.',
          art: { devices: [['iPhone de Julie', 'Al día · hace 2 min'], ['Tableta', 'Al día · hace 2 min'], ['Benthic Bureau', 'Al día · hace 5 min']], total: '1287 inmersiones · 3412 fotos' },
        },
        {
          id: 'backup',
          eyebrow: 'Copia de seguridad',
          title: 'Una copia cifrada, cada día',
          text: 'Tu diario se guarda solo. ¿Un error? Vuelve a una versión anterior en un paso.',
          art: { copies: [['Hoy, 9:12', 'Copia cifrada · 1287 inmersiones'], ['Ayer, 21:40', 'Copia cifrada · 1283 inmersiones'], ['15 de diciembre', 'Copia cifrada · 1279 inmersiones']], restore: 'Restaurar' },
        },
        {
          id: 'gear',
          eyebrow: 'Equipo',
          title: 'Tu equipo, sin olvidar nada',
          text: 'Reguladores, ordenadores, botellas: Benthic cuenta las inmersiones de cada pieza y te avisa 30 días antes de cada revisión.',
          art: { items: [['Regulador Apeks XTX50', 'Revisión en 30 días'], ['Perdix 2', '212 inmersiones · pila cambiada en mayo'], ['Botella 12 L', 'Inspección visual en marzo de 2027'], ['Traje 5 mm', '88 inmersiones']], soon: 'Pronto' },
        },
        {
          id: 'map',
          eyebrow: 'Mapa mundial',
          title: 'Los sitios anotados por todos los buceadores',
          text: 'Encuentra un sitio, consulta su profundidad y condiciones, y añádelo a tu diario en un paso.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · corriente débil · 312 inmersiones anotadas', add: 'Añadir' },
        },
        {
          id: 'photos',
          eyebrow: 'Fotos y vídeos',
          title: 'Tus fotos, con tus inmersiones',
          text: 'Adjunta tus fotos y vídeos a cada inmersión. Te acompañan en todos tus dispositivos.',
          art: { dive: 'N.º 298 · Palancar Gardens · 6 fotos y vídeos' },
        },
        {
          id: 'trips',
          eyebrow: 'Viajes',
          title: 'Todo el viaje, en un solo lugar',
          text: 'Portada, centro de buceo, documentos, recuerdos y «Volvería»: la ficha completa de cada viaje.',
          art: { place: 'Cozumel', line: 'Quintana Roo, México · del 12 al 19 de marzo', chips: ['Arrecife Azul Divers', '3 documentos', 'Tortuga verde, raya águila'], back: 'Volvería' },
        },
      ],
      desktop: [
        {
          id: 'big',
          eyebrow: 'En grande',
          title: 'Tus inmersiones en pantalla grande',
          text: 'Compara tus perfiles lado a lado, ordena tu diario en columnas y edita varias inmersiones a la vez.',
          art: { a: 'N.º 298 · 26,4 m', b: 'N.º 312 · 31,0 m', legend: ['Palancar Gardens, 2026', 'Palancar Gardens, 2027'] },
        },
        {
          id: 'where',
          eyebrow: 'Tu diario, donde quieras',
          title: 'Un archivo, un repositorio git o WebDAV',
          text: 'Guarda tu diario en Dropbox u OneDrive, en un repositorio git o en un servidor WebDAV. Subsurface lo sigue pudiendo leer.',
          art: { places: [['Dropbox', 'Mi diario.benthic'], ['OneDrive', 'Documentos › Buceo'], ['Repositorio git', 'git.ejemplo.org/diario'], ['Servidor WebDAV', 'dav.ejemplo.org']] },
        },
        {
          id: 'download',
          eyebrow: 'Por cable o Bluetooth',
          title: 'Descarga en el ordenador',
          text: 'Conecta tu ordenador de buceo por USB o por Bluetooth: tus inmersiones llegan directamente al diario.',
          art: { usb: ['Perdix 2 · cable USB', 'Conectado · 12 inmersiones nuevas'], ble: ['Teric · Bluetooth', 'Cerca, listo'], progress: 'Descargando · 8 de 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Planificador',
          title: 'Planifica con el teclado, descompresión incluida',
          text: 'Paradas, varios gases y recicladores, con el perfil y la pizarra a la vista.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gas de fondo', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Tiempo total', '58 min']] },
        },
        {
          id: 'import',
          eyebrow: 'Importación',
          title: 'Trae todo tu diario',
          text: (/** @type {number} */ n) => `${n} formatos de diario, entre ellos Subsurface, UDDF, FIT y CSV. Tus años de buceo te acompañan.`,
          art: { line: 'formatos de diario', more: (/** @type {number} */ n) => `y ${n} más…` },
        },
      ],
    },
  },
};

// --- The illustrations ----------------------------------------------------------------------------------------------

/** A stroked 24 px icon. @param {string} d @param {string} [cls] */
const icon = (d, cls = '') => `<svg class="bc-feature-art--glyph${cls ? ` ${cls}` : ''}" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const CHECK = '<svg class="bc-feature-art--check" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const PEN = '<svg class="bc-feature-art--pen" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4"/></svg>';
const DOWN = '<div class="bc-feature-art--down" aria-hidden="true"><svg width="14" height="16" viewBox="0 0 24 24"><path d="M12 3v18M7 16l5 5 5-5"/></svg></div>';
const SHIELD = 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z M9 12l2 2 4-4';
const ICONS = {
  phone: 'M7 3h10v18H7z M11 18h2',
  tablet: 'M4 4h16v16H4z M11 17h2',
  computer: 'M3 5h18v11H3z M8 20h8 M12 16v4',
  dropbox: 'M3 7l9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4',
  cloud: 'M4 15a4 4 0 0 1 1-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 1 7z',
  git: 'M6 3v12 M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M18 9c0 6-12 3-12 6',
  globe: 'M3 12h18 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18 M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  usb: 'M12 2v8 M9 5h6 M8 10h8v4a4 4 0 0 1-8 0z M12 18v4',
  bluetooth: 'M7 7l10 10-5 5V2l5 5L7 17',
};

/** A white card row: an optional leading piece, a title and its line, an optional trailing piece. */
const row = (/** @type {string} */ title, /** @type {string} */ sub, lead = '', trail = '') =>
  `<div class="bc-feature-art--card bc-feature-art--row">${lead}<span class="bc-feature-art--lines"><span class="bc-feature-art--title">${title}</span><span class="bc-feature-art--sub">${sub}</span></span>${trail}</div>`;
const iconBox = (/** @type {string} */ d) => `<span class="bc-feature-art--icon">${icon(d)}</span>`;
const chips = (/** @type {string[]} */ names, /** @type {string} */ more) =>
  `<div class="bc-feature-art--chips">${names.map((n) => `<span class="bc-feature-art--chip">${n}</span>`).join('')}<span class="bc-feature-art--more">${more}</span></div>`;
const big = (/** @type {string|number} */ n, /** @type {string} */ line) =>
  `<div class="bc-feature-art--card bc-feature-art--count"><span class="bc-feature-art--number">${n}</span><span class="bc-feature-art--sub">${line}</span></div>`;

/** The small profile of a downloaded dive, as the app's list draws it. @param {string} d @param {string} id */
const thumb = (d, id) =>
  `<svg class="bc-feature-art--thumb" width="48" height="36" viewBox="0 0 56 40" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="bc-feature-art--water-top"/><stop offset="1" class="bc-feature-art--water-bottom"/></linearGradient></defs><path d="${d} L56 0 Z" fill="url(#${id})"/><path class="bc-feature-art--thumb-line" d="${d}"/></svg>`;

/** The planner's profile and its table: the home page's and Benthic Bureau's « Planner » slides. */
const planner = (/** @type {any} */ a) =>
  `<svg class="bc-feature-art--plot" viewBox="0 0 440 170" aria-hidden="true"><rect class="bc-feature-art--plot-bg" width="440" height="170" rx="12"/><path class="bc-feature-art--plan-area" d="M20 20 L60 130 L250 130 L270 100 L300 100 L310 80 L340 80 L350 60 L390 60 L400 20 Z"/><path class="bc-feature-art--plan-line" d="M20 20 L60 130 L250 130 L270 100 L300 100 L310 80 L340 80 L350 60 L390 60 L400 20"/><text x="262" y="118">9 m · 2 min</text><text x="312" y="74">6 m · 4 min</text><text x="352" y="54">3 m · 9 min</text><text x="70" y="150">${a.bottom}</text></svg>
<div class="bc-feature-art--card bc-feature-art--table">${a.rows.map(([k, v]) => `<div class="bc-feature-art--table-row"><span>${k}</span><span class="bc-feature-art--sub">${v}</span></div>`).join('')}</div>`;

/** The pins of the world map, as the mock-up places them. */
const PINS = [[60, 70], [92, 96], [130, 60], [168, 120], [200, 84], [236, 140], [276, 66], [318, 110], [352, 150], [380, 80], [406, 124], [110, 150], [222, 40], [300, 170]];

/**
 * The illustration of a slide, from its words.
 * @param {string} id @param {any} a the slide's `art` @param {{ models: number, brands: number, formats: number, page: string }} n
 */
function art(id, a, n) {
  switch (id) {
    case 'trip':
      return `<div class="bc-feature-art--date">${a.date}</div>
${a.pairs
  .map(
    (/** @type {string[]} */ [noted, line, dl, time, depth], /** @type {number} */ i) => `<div class="bc-feature-art--card bc-feature-art--pair"><div class="bc-feature-art--row"><span class="bc-feature-art--hand">${PEN}</span><span class="bc-feature-art--lines"><span class="bc-feature-art--title">${noted}</span><span class="bc-feature-art--sub">${line}</span></span></div>${DOWN}<div class="bc-feature-art--row">${thumb(i ? 'M0 0 L4 6 L10 22 L20 24 L30 20 L40 23 L48 12 L52 4 L56 0' : 'M0 0 L4 8 L10 30 L20 32 L30 28 L40 24 L48 12 L52 4 L56 0', `bc-sg-${n.page}-${i}`)}<span class="bc-feature-art--lines"><span class="bc-feature-art--title">${dl}</span><span class="bc-feature-art--sub">${a.downloaded}</span></span><span class="bc-feature-art--figures"><span class="bc-feature-art--strong">${time}</span><span class="bc-feature-art--sub">${depth}</span></span></div></div>`,
  )
  .join('\n')}
<div class="bc-feature-art--button">${a.merge}</div>`;
    case 'planner':
      return planner(a);
    case 'computers':
      return `${big(n.models, a.line(n.brands))}\n${chips(DC_BRANDS, a.more(n.brands - DC_BRANDS.length))}`;
    case 'data':
      return a.files.map((/** @type {string[]} */ [ext, name, line]) => row(name, line, `<span class="bc-feature-art--file">${ext}</span>`)).join('\n');
    case 'offline':
      return `<div class="bc-feature-art--chip bc-feature-art--status"><svg class="bc-feature-art--offline" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8.5a15 15 0 0 1 20 0 M5 12a10 10 0 0 1 14 0 M8.5 15.5a5 5 0 0 1 7 0 M12 19v.01 M3 3l18 18"/></svg>${a.chip}</div>
<svg class="bc-feature-art--plot" viewBox="0 0 440 200" aria-hidden="true"><rect class="bc-feature-art--sea" width="440" height="200" rx="12"/><path class="bc-feature-art--land" d="M0 140 C80 120 120 160 200 140 S330 110 440 130 L440 200 L0 200Z"/><path class="bc-feature-art--sand" d="M260 0 C250 60 300 90 280 200 L440 200 L440 0Z"/><circle class="bc-feature-art--spot" cx="150" cy="96" r="7"/><circle class="bc-feature-art--spot" cx="210" cy="74" r="7"/><circle class="bc-feature-art--spot" cx="118" cy="62" r="7"/><text class="bc-feature-art--small" x="16" y="186">${a.map}</text></svg>`;
    case 'sync':
      return `${a.devices.map((/** @type {string[]} */ [name, line], /** @type {number} */ i) => row(name, line, iconBox([ICONS.phone, ICONS.tablet, ICONS.computer][i]), CHECK)).join('\n')}
<div class="bc-feature-art--foot">${a.total}</div>`;
    case 'backup':
      return a.copies
        .map((/** @type {string[]} */ [when, line], /** @type {number} */ i) => row(when, line, iconBox(SHIELD), i === 1 ? `<span class="bc-feature-art--action">${a.restore}</span>` : ''))
        .join('\n');
    case 'gear':
      return a.items.map((/** @type {string[]} */ [name, line], /** @type {number} */ i) => row(name, line, '', i ? '' : `<span class="bc-feature-art--soon">${a.soon}</span>`)).join('\n');
    case 'map':
      return `<svg class="bc-feature-art--plot" viewBox="0 0 440 210" aria-hidden="true"><rect class="bc-feature-art--sea" width="440" height="210" rx="12"/><path class="bc-feature-art--land" d="M0 160 C80 140 120 180 200 160 S330 130 440 150 L440 210 L0 210Z"/><path class="bc-feature-art--sand bc-feature-art--faded" d="M290 0 C280 60 330 90 310 210 L440 210 L440 0Z"/>${PINS.map(([x, y]) => `<circle class="bc-feature-art--pin" cx="${x}" cy="${y}" r="5"/>`).join('')}</svg>
${row(a.site, a.line, '', `<span class="bc-feature-art--action bc-feature-art--filled">${a.add}</span>`)}`;
    case 'photos':
      return `<div class="bc-feature-art--caption">${a.dive}</div>
<div class="bc-feature-art--photos">${[1, 2, 3, 4, 5, 6].map((i) => `<span class="bc-feature-art--photo bc-feature-art--photo-${i}">${i === 2 ? '<span class="bc-feature-art--play"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span>' : ''}</span>`).join('')}</div>`;
    case 'trips':
      return `<div class="bc-feature-art--cover"><div class="bc-feature-art--cover-text"><div class="bc-feature-art--place">${a.place}</div><div>${a.line}</div></div></div>
<div class="bc-feature-art--chips">${a.chips.map((/** @type {string} */ c) => `<span class="bc-feature-art--chip">${c}</span>`).join('')}<span class="bc-feature-art--chip"><svg class="bc-feature-art--thumbs-up" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H3V10z M7 10l4-8c1.7 0 3 1.3 3 3v3h6a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.6 20H7"/></svg>${a.back}</span></div>`;
    case 'big':
      return `<svg class="bc-feature-art--plot" viewBox="0 0 440 180" aria-hidden="true"><rect class="bc-feature-art--plot-bg" width="440" height="180" rx="12"/><path class="bc-feature-art--profile-a" d="M20 20 L50 120 L180 126 L230 110 L300 104 L360 70 L400 30 L420 20"/><path class="bc-feature-art--profile-b" d="M20 20 L44 140 L160 146 L220 130 L280 96 L340 80 L390 40 L420 20"/><line class="bc-feature-art--cursor" x1="230" y1="14" x2="230" y2="166"/><rect class="bc-feature-art--tip" x="238" y="18" width="150" height="44" rx="8"/><text class="bc-feature-art--text-a" x="248" y="36">${a.a}</text><text class="bc-feature-art--text-b" x="248" y="54">${a.b}</text></svg>
<div class="bc-feature-art--card bc-feature-art--legend"><span class="bc-feature-art--key-a"></span><span class="bc-feature-art--title">${a.legend[0]}</span><span class="bc-feature-art--key-b"></span><span class="bc-feature-art--title">${a.legend[1]}</span></div>`;
    case 'where':
      return a.places.map((/** @type {string[]} */ [name, line], /** @type {number} */ i) => row(name, line, iconBox([ICONS.dropbox, ICONS.cloud, ICONS.git, ICONS.globe][i]))).join('\n');
    case 'download':
      return `${row(a.usb[0], a.usb[1], iconBox(ICONS.usb))}
${row(a.ble[0], a.ble[1], iconBox(ICONS.bluetooth))}
<div class="bc-feature-art--card bc-feature-art--progress"><div class="bc-feature-art--title">${a.progress}</div><div class="bc-feature-art--bar"><div class="bc-feature-art--bar-fill"></div></div></div>`;
    case 'import':
      return `${big(n.formats, a.line)}\n${chips(IMPORT_CHIPS, a.more(n.formats - IMPORT_CHIPS.length))}`;
    default:
      throw new Error(`no illustration for the slide ${id}`);
  }
}

const ARROWS = {
  prev: '<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
};

/**
 * One feature carousel (one component for the three pages). Without JavaScript the slides scroll sideways; the script
 * (CAROUSEL_SCRIPT) moves them with the arrows, the dots and ← →, and follows a swipe.
 * @param {any} t the language's FEATURE_TEXTS, typeset
 * @param {'home'|'compare'|'desktop'} page
 * @param {{ models: number, modelsAbout: number, brands: number, formats: number }} counts
 */
export function carousel(t, page, counts) {
  const slides = t.slides[page];
  const n = { ...counts, page };
  const total = slides.length;
  const slide = (/** @type {any} */ s, /** @type {number} */ i) => {
    const text = typeof s.text === 'function' ? (s.id === 'computers' ? s.text(counts.modelsAbout, counts.brands) : s.text(counts.formats)) : s.text;
    // A slide about a Benthic+ feature carries the pill, except on Benthic+'s own page (none does today).
    const pill = s.plus && page !== 'compare' ? ' <span class="bc-feature-carousel--plus">Benthic+</span>' : '';
    return `<div class="bc-feature-carousel--slide" role="group" aria-roledescription="${t.slide}" aria-label="${t.of(i + 1, total)}" data-status="${t.of(i + 1, total)}${t.colon}${s.title}">
  <div class="bc-feature-carousel--text">
    <p class="bc-feature-carousel--eyebrow">${s.eyebrow}${pill}</p>
    <h2>${s.title}</h2>
    <p class="bc-feature-carousel--para">${text}</p>
  </div>
  <div class="bc-feature-art" role="img" aria-label="${t.pictures[s.id]}"><div class="bc-feature-art--drawing" aria-hidden="true">
${art(s.id, s.art, n)}
  </div></div>
</div>`;
  };
  return `<section class="bc-feature-carousel" aria-roledescription="${t.roledescription}" aria-label="${t.labels[page]}" data-carousel>
<div class="bc-feature-carousel--track" tabindex="-1">
${slides.map(slide).join('\n')}
</div>
<button type="button" class="bc-feature-carousel--arrow bc-feature-carousel--prev" aria-label="${t.prev}" aria-disabled="true">${ARROWS.prev}</button>
<button type="button" class="bc-feature-carousel--arrow bc-feature-carousel--next" aria-label="${t.next}" aria-disabled="false">${ARROWS.next}</button>
<div class="bc-feature-carousel--dots" role="group" aria-label="${t.dots}">${slides.map((_, i) => `<button type="button" class="bc-feature-carousel--dot" aria-label="${t.slide[0].toUpperCase()}${t.slide.slice(1)} ${t.of(i + 1, total)}"${i ? '' : ' aria-current="true"'}></button>`).join('')}</div>
<p class="bc-feature-carousel--status" aria-live="polite" aria-atomic="true"></p>
</section>`;
}

/**
 * The carousels' behaviour: the arrows (disabled at the ends, no looping), the dots, ← and → while the focus is inside,
 * and the dots following a swipe (the track scrolls with CSS scroll snapping); on a phone the track takes the height of
 * the slide shown, so that the dots stay under its illustration. No autoplay; with
 * prefers-reduced-motion, the slides change without animation.
 */
export const CAROUSEL_SCRIPT = `<script>
(function () {
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var phone = window.matchMedia('(max-width: 720px)');
  document.querySelectorAll('[data-carousel]').forEach(function (box) {
    var track = box.querySelector('.bc-feature-carousel--track');
    var slides = track.children;
    var dots = box.querySelectorAll('.bc-feature-carousel--dot');
    var prev = box.querySelector('.bc-feature-carousel--prev');
    var next = box.querySelector('.bc-feature-carousel--next');
    var status = box.querySelector('.bc-feature-carousel--status');
    var current = 0;
    // On a phone the dots sit right under the illustration: the track takes the height of the slide shown.
    function fit() { track.style.height = phone.matches ? slides[current].offsetHeight + 'px' : ''; }
    // The slides not shown are out of reach of the keyboard and of screen readers; a change is announced.
    function show(i, quiet) {
      current = i;
      fit();
      for (var k = 0; k < slides.length; k++) slides[k].inert = k !== i;
      if (!quiet) status.textContent = slides[i].getAttribute('data-status');
      prev.setAttribute('aria-disabled', String(i === 0));
      next.setAttribute('aria-disabled', String(i === slides.length - 1));
      dots.forEach(function (d, k) { if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    }
    function go(i) {
      if (i < 0 || i >= slides.length) return;
      show(i);
      track.scrollTo({ left: slides[i].offsetLeft - track.offsetLeft, behavior: still.matches ? 'auto' : 'smooth' });
    }
    prev.addEventListener('click', function () { go(current - 1); });
    next.addEventListener('click', function () { go(current + 1); });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { go(k); }); });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(current - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(current + 1); }
    });
    // A new window size keeps the slide shown (scroll snapping alone can settle on another one).
    function realign() { fit(); track.scrollTo({ left: slides[current].offsetLeft - track.offsetLeft, behavior: 'instant' }); }
    phone.addEventListener('change', realign);
    window.addEventListener('resize', realign);
    show(0, true);
    var timer;
    track.addEventListener('scroll', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var i = Math.round(track.scrollLeft / track.clientWidth);
        if (i !== current && i >= 0 && i < slides.length) show(i);
      }, 80);
    }, { passive: true });
  });
})();
</script>`;
