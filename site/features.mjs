// SPDX-License-Identifier: GPL-2.0
// The feature carousels of the public site (task 2026-12-17-616): the home page (5 slides), the Benthic+ page (6) and
// Benthic Desktop's page (5). Mock-ups: docs/mockups/site-accueil-carrousel.dc.html, site-btplus-carrousel,
// site-bureau-carrousel and their phone versions (site-m-*). The slides are data, one set of texts per language; the
// illustrations are drawn in HTML and CSS (site.css, .bc-feature-art) from the slide's own words.
// build.mjs typesets the texts (typeset()) and renders them with carousel() below.

/** Dive computer brands shown as chips on the home page's « Dive computers » slide, in the mock-up's order. */
const DC_BRANDS = ['Shearwater', 'Suunto', 'Garmin', 'Mares', 'Scubapro', 'Oceanic', 'Aqualung', 'Cressi', 'Heinrichs Weikamp', 'Ratio', 'Divesoft', 'Seac'];

/** Logbook formats shown as chips on Benthic Desktop's « Import » slide, in the mock-up's order. */
const IMPORT_CHIPS = ['Subsurface (.ssrf)', 'UDDF', 'Garmin FIT', 'CSV', 'DAN DL7', 'Suunto DM5', 'MacDive', 'Diving Log', 'DivingLog XML', 'Shearwater Cloud', 'JDiveLog', 'Divesoft'];

/**
 * The texts of each language. `slides.<page>` holds, per slide, the eyebrow, the title, the paragraph and `art`, the
 * words of its illustration. Counts (dive computer models and brands, import formats) are given by build.mjs.
 */
export const FEATURE_TEXTS = {
  en: {
    labels: { home: 'What Benthic does differently', compare: 'What Benthic+ adds', desktop: 'What Benthic Desktop offers' },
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
      sync: 'The same logbook on a phone, a tablet and a computer, all up to date',
      backup: 'Three encrypted backups, one a day',
      gear: 'A gear list with the next services',
      map: 'A world map with dive sites, and the card of one site',
      photos: 'Six photos and videos of a dive',
      trips: 'The card of a trip to Cozumel',
      big: 'Benthic Desktop showing the Rockport Wall dive: its figures, its profile and its tissues',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} models from ${brands} brands download by Bluetooth or USB cable: Shearwater, Suunto, Garmin, Mares, Scubapro and many more. Change computers, keep your logbook.`,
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
          text: 'Log a dive on the boat, find it on your tablet and your computer. Benthic+ syncs everything, photos included.',
          art: { devices: [['Tablet', 'The logbook on a tablet'], ['Computer', 'The logbook in Benthic Desktop'], ['Phone', 'The logbook on a phone']], total: '1,287 dives · 3,412 photos' },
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
    labels: { home: 'Ce que Benthic fait autrement', compare: 'Ce que Benthic+ ajoute', desktop: 'Ce que Benthic Desktop offre' },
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
      sync: 'Le même carnet sur un téléphone, une tablette et un ordinateur, tous à jour',
      backup: 'Trois sauvegardes chiffrées, une par jour',
      gear: 'Une liste d’équipement avec les prochains entretiens',
      map: 'Une carte du monde avec des sites de plongée, et la fiche d’un site',
      photos: 'Six photos et vidéos d’une plongée',
      trips: 'La fiche d’un voyage à Cozumel',
      big: 'Benthic Desktop affichant la plongée Rockport Wall : ses chiffres, son profil et ses tissus',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} modèles de ${brands} marques se téléchargent en Bluetooth ou par câble USB : Shearwater, Suunto, Garmin, Mares, Scubapro et bien d’autres. Changez d’ordinateur, gardez votre carnet.`,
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
          text: 'Notez une plongée sur le bateau, retrouvez-la sur votre tablette et votre ordinateur. Benthic+ synchronise tout, photos comprises.',
          art: { devices: [['Tablette', 'Le carnet sur une tablette'], ['Ordinateur', 'Le carnet dans Benthic Desktop'], ['Téléphone', 'Le carnet sur un téléphone']], total: '1 287 plongées · 3 412 photos' },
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
    labels: { home: 'Was Benthic anders macht', compare: 'Was Benthic+ hinzufügt', desktop: 'Was Benthic Desktop bietet' },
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
      sync: 'Dasselbe Logbuch auf einem Telefon, einem Tablet und einem Computer, alle aktuell',
      backup: 'Drei verschlüsselte Sicherungen, eine pro Tag',
      gear: 'Eine Ausrüstungsliste mit den nächsten Wartungen',
      map: 'Eine Weltkarte mit Tauchplätzen und der Karte eines Tauchplatzes',
      photos: 'Sechs Fotos und Videos eines Tauchgangs',
      trips: 'Die Karte einer Reise nach Cozumel',
      big: 'Benthic Desktop mit dem Tauchgang Rockport Wall: seine Werte, sein Profil und seine Gewebe',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} Modelle von ${brands} Marken werden per Bluetooth oder USB-Kabel heruntergeladen: Shearwater, Suunto, Garmin, Mares, Scubapro und viele mehr. Wechseln Sie den Computer, behalten Sie Ihr Logbuch.`,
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
          text: 'Notieren Sie einen Tauchgang auf dem Boot und finden Sie ihn auf Tablet und Computer wieder. Benthic+ synchronisiert alles, Fotos inklusive.',
          art: { devices: [['Tablet', 'Das Logbuch auf einem Tablet'], ['Computer', 'Das Logbuch in Benthic Desktop'], ['Telefon', 'Das Logbuch auf einem Telefon']], total: '1.287 Tauchgänge · 3.412 Fotos' },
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
    labels: { home: 'Lo que Benthic hace de otra manera', compare: 'Lo que añade Benthic+', desktop: 'Lo que ofrece Benthic Desktop' },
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
      sync: 'El mismo diario en un teléfono, una tableta y un ordenador, todos al día',
      backup: 'Tres copias cifradas, una por día',
      gear: 'Una lista de equipo con los próximos mantenimientos',
      map: 'Un mapa del mundo con sitios de buceo, y la ficha de un sitio',
      photos: 'Seis fotos y vídeos de una inmersión',
      trips: 'La ficha de un viaje a Cozumel',
      big: 'Benthic Desktop con la inmersión Rockport Wall: sus cifras, su perfil y sus tejidos',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} modelos de ${brands} marcas se descargan por Bluetooth o cable USB: Shearwater, Suunto, Garmin, Mares, Scubapro y muchos más. Cambia de ordenador, conserva tu diario.`,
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
          text: 'Anota una inmersión en el barco y encuéntrala en tu tableta y tu ordenador. Benthic+ lo sincroniza todo, fotos incluidas.',
          art: { devices: [['Tableta', 'El diario en una tableta'], ['Ordenador', 'El diario en Benthic Desktop'], ['Teléfono', 'El diario en un teléfono']], total: '1287 inmersiones · 3412 fotos' },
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
  ja: {
    labels: { home: 'Benthic ならではの機能', compare: 'Benthic+ で加わるもの', desktop: 'Benthic Desktop でできること' },
    roledescription: 'カルーセル',
    prev: '前の機能',
    next: '次の機能',
    dots: '機能',
    of: (/** @type {number} */ i, /** @type {number} */ n) => `${i}/${n}`,
    slide: 'スライド',
    colon: '：',
    pictures: {
      trip: '手で記録した2本のダイブ。それぞれ、対応するダウンロード済みのダイブの隣に並んでいる',
      planner: '計画したダイブのプロファイル。停止と表つき',
      computers: '対応機種の数と主なブランド',
      data: 'ログブックのエクスポートファイル：.benthic、.ssrf、UDDF、CSV',
      offline: '接続なしで開いたログブック。ロアタンの3つのダイブサイト',
      sync: '同じログブックがスマートフォン、タブレット、パソコンで、すべて最新の状態',
      backup: '暗号化されたバックアップ3件。1日に1件',
      gear: '次のメンテナンスつきの器材リスト',
      map: 'ダイブサイトを示した世界地図と、1つのダイブサイトのカード',
      photos: '1本のダイブの写真と動画6点',
      trips: 'コスメルへのトリップのカード',
      big: 'Benthic DesktopでRockport Wallのダイブを表示：数値、プロファイル、組織',
      where: 'Dropbox、OneDrive、git リポジトリ、WebDAV サーバーにあるログブック',
      download: 'USB で接続したコンピューターと Bluetooth で接続したコンピューター、進行中のダウンロード',
      import: 'インポートできる形式の数と主な形式',
    },
    slides: {
      home: [
        {
          id: 'trip',
          eyebrow: 'トリップで',
          title: '船上でメモ、夜にダウンロード',
          text: 'ダイブの合間に、ダイブサイト、バディ、ひとことをメモします。夜になったら、ダイブコンピューターをダウンロード。Benthic がメモとダイブコンピューターの計測値を、日ごと、順番どおりにまとめます。組み合わせをひと目で確認すれば完了です。',
          art: {
            date: '2026-11-08',
            pairs: [
              ['No.41 · Mary’s Place', '手動で記録 · Julie と · 写真3枚', 'Perdix 2 · 8:05', '52 min', '82 ft'],
              ['No.42 · Spooky Channel', '手動で記録 · Julie と', 'Perdix 2 · 10:42', '61 min', '59 ft'],
            ],
            downloaded: 'ダウンロード済み',
            merge: '4本のダイブを統合',
          },
        },
        {
          id: 'planner',
          eyebrow: 'プランナー',
          title: '減圧つきでダイブをプランニング',
          text: '停止、複数のガス、リブリーザー、持ち運べるスレート。本格的なプランナーが、スマートフォンでもタブレットでも無料です。',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['ボトムガス', 'Tx 18/45'], ['減圧', 'EAN50 · O₂'], ['合計時間', '58 min']] },
        },
        {
          id: 'computers',
          eyebrow: 'ダイブコンピューター',
          title: 'すべてのダイブコンピューターを、1つのアプリで',
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${brands}ブランドの${models}機種を、Bluetooth または USB ケーブルでダウンロードできます。Shearwater、Suunto、Garmin、Mares、Scubapro など。ダイブコンピューターを買い替えても、ログブックはそのまま使えます。`,
          art: { line: (/** @type {number} */ brands) => `機種 · ${brands}ブランド · Bluetooth と USB`, more: (/** @type {number} */ n) => `ほか${n}件…` },
        },
        {
          id: 'data',
          eyebrow: 'あなたのデータ',
          title: 'ログブックはあなたのもの',
          text: 'オープンな形式、完全なエクスポート、公開されたソースコード。ログブックのすべてを、いつでも好きなアプリにエクスポートできます。囲い込みはありません。',
          art: {
            files: [
              ['.benthic', 'My logbook.benthic', '写真を含むログブックのすべて'],
              ['.ssrf', 'ログブックファイル（.ssrf）', 'Subsurface で読み込める'],
              ['UDDF', 'UDDF 交換形式', 'ほとんどのログブックで読み込める'],
              ['CSV', '表計算ファイル（CSV）', '数値を Excel や LibreOffice で'],
            ],
          },
        },
        {
          id: 'offline',
          eyebrow: 'オフライン',
          title: 'ネットワークがなくても、どこでも',
          text: 'ログブックとプランナーは、接続なしで使えます。ボートの上でも、地の果てでも。',
          art: { chip: 'オフライン · すべて使えます', map: 'ロアタン · 3か所のダイブサイト' },
        },
      ],
      compare: [
        {
          id: 'sync',
          eyebrow: '同期',
          title: 'すべての端末で同じログブック',
          text: 'ボートの上でダイブを記録すれば、タブレットとコンピューターにも反映されます。Benthic+ は写真を含むすべてを同期します。',
          art: { devices: [['タブレット', 'タブレットのログブック'], ['パソコン', 'Benthic Desktop のログブック'], ['スマートフォン', 'スマートフォンのログブック']], total: '1,287本のダイブ · 写真3,412枚' },
        },
        {
          id: 'backup',
          eyebrow: 'バックアップ',
          title: '暗号化されたコピーを毎日',
          text: 'ログブックは自動でバックアップされます。間違えても、ワンステップで以前のバージョンに戻せます。',
          art: { copies: [['今日 9:12', '暗号化バックアップ · 1,287本のダイブ'], ['昨日 21:40', '暗号化バックアップ · 1,283本のダイブ'], ['12月15日', '暗号化バックアップ · 1,279本のダイブ']], restore: '復元' },
        },
        {
          id: 'gear',
          eyebrow: '器材',
          title: '器材の管理を、うっかりなく',
          text: 'レギュレーター、ダイブコンピューター、タンク。Benthic は器材ごとのダイブ数を数え、メンテナンスの30日前にお知らせします。',
          art: { items: [['Apeks XTX50 レギュレーター', '30日後にメンテナンス'], ['Perdix 2', '212本のダイブ · 電池交換は5月'], ['12 L タンク', '2027年3月に外観検査'], ['5 mm ウェットスーツ', '88本のダイブ']], soon: 'まもなく' },
        },
        {
          id: 'map',
          eyebrow: '世界地図',
          title: 'ダイバーが記録したダイブサイト',
          text: 'ダイブサイトを探して、水深と条件を確認し、ワンステップで自分のログブックに追加できます。',
          art: { site: 'Bear’s Den · ロアタン', line: '24 m · 弱い流れ · 312本のダイブが記録済み', add: '追加' },
        },
        {
          id: 'photos',
          eyebrow: '写真と動画',
          title: '写真を、ダイブといっしょに',
          text: '写真と動画をダイブごとに添付できます。すべての端末で、いつでも見られます。',
          art: { dive: 'No.298 · Palancar Gardens · 写真と動画6点' },
        },
        {
          id: 'trips',
          eyebrow: 'トリップ',
          title: 'トリップのすべてを、1か所に',
          text: 'カバー写真、ダイブセンター、書類、思い出、「また行きたい」。トリップごとの完全なシートです。',
          art: { place: 'コスメル', line: 'メキシコ、キンタナ・ロー州 · 3月12日〜19日', chips: ['Arrecife Azul Divers', '書類3件', 'アオウミガメ、マダラトビエイ'], back: 'また行きたい' },
        },
      ],
      desktop: [
        {
          id: 'big',
          eyebrow: '大画面で',
          title: '大きな画面でダイブを見る',
          text: 'プロファイルを並べて比較し、ログブックを列で並べ替え、複数のダイブをまとめて編集できます。',
        },
        {
          id: 'where',
          eyebrow: 'ログブックは好きな場所に',
          title: 'ファイル、git リポジトリ、WebDAV',
          text: 'ログブックは Dropbox や OneDrive、git リポジトリ、WebDAV サーバーに保存できます。Subsurface でも読み込めます。',
          art: { places: [['Dropbox', 'My logbook.benthic'], ['OneDrive', 'ドキュメント › ダイビング'], ['git リポジトリ', 'git.example.org/logbook'], ['WebDAV サーバー', 'dav.example.org']] },
        },
        {
          id: 'download',
          eyebrow: 'ケーブルまたは Bluetooth',
          title: 'コンピューターにダウンロード',
          text: 'ダイブコンピューターを USB で接続するか Bluetooth でつなぐと、ダイブがそのままログブックに入ります。',
          art: { usb: ['Perdix 2 · USB ケーブル', '接続済み · 新しいダイブ12本'], ble: ['Teric · Bluetooth', '近くにあり、準備完了'], progress: 'ダウンロード中 · 8/12' },
        },
        {
          id: 'planner',
          eyebrow: 'プランナー',
          title: 'キーボードで減圧つきのプランニング',
          text: '停止、複数のガス、リブリーザー。プロファイルとスレートを目の前に見ながら計画できます。',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['ボトムガス', 'Tx 18/45'], ['減圧', 'EAN50 · O₂'], ['合計時間', '58 min']] },
        },
        {
          id: 'import',
          eyebrow: 'インポート',
          title: 'ログブックを丸ごと持ち込む',
          text: (/** @type {number} */ n) => `Subsurface、UDDF、FIT、CSV を含む${n}種類のログブック形式に対応。何年分ものダイブをそのまま引き継げます。`,
          art: { line: '種類のログブック形式', more: (/** @type {number} */ n) => `ほか${n}件…` },
        },
      ],
    },
  },
  it: {
    labels: { home: 'Cosa fa Benthic in modo diverso', compare: 'Cosa aggiunge Benthic+', desktop: 'Cosa offre Benthic Desktop' },
    roledescription: 'carosello',
    prev: 'Funzione precedente',
    next: 'Funzione successiva',
    dots: 'Funzioni',
    of: (/** @type {number} */ i, /** @type {number} */ n) => `${i} di ${n}`,
    slide: 'diapositiva',
    colon: ': ',
    pictures: {
      trip: 'Due immersioni annotate a mano, ciascuna accanto all’immersione scaricata che le corrisponde',
      planner: 'Il profilo di un’immersione pianificata, con le soste e la tabella',
      computers: 'Il numero di modelli compatibili e le marche principali',
      data: 'I file di esportazione del logbook: .benthic, .ssrf, UDDF e CSV',
      offline: 'Il logbook aperto offline, con tre siti di Roatán',
      sync: 'Lo stesso logbook su un telefono, un tablet e un computer, tutti aggiornati',
      backup: 'Tre copie cifrate, una al giorno',
      gear: 'Un elenco dell’attrezzatura con le prossime manutenzioni',
      map: 'Una mappa del mondo con siti di immersione e la scheda di un sito',
      photos: 'Sei foto e video di un’immersione',
      trips: 'La scheda di un viaggio a Cozumel',
      big: 'Benthic Desktop con l’immersione Rockport Wall: i suoi valori, il profilo e i tessuti',
      where: 'Un logbook su Dropbox, OneDrive, un repository git o un server WebDAV',
      download: 'Un computer collegato via USB, un altro via Bluetooth e un download in corso',
      import: 'Il numero di formati importati e i principali',
    },
    slides: {
      home: [
        {
          id: 'trip',
          eyebrow: 'In viaggio',
          title: 'Annota in barca, scarica la sera',
          text: 'Annota le tue immersioni in poche parole tra una e l’altra: il sito, i compagni, un commento. La sera, scarica il tuo computer subacqueo. Benthic unisce le tue note alle misure del computer, giorno per giorno e in ordine. Controlli le coppie a colpo d’occhio, e hai finito.',
          art: {
            date: '2026-11-08',
            pairs: [
              ['N. 41 · Mary’s Place', 'Annotata a mano · Con Julie · 3 foto', 'Perdix 2 · 8:05', '52 min', '82 ft'],
              ['N. 42 · Spooky Channel', 'Annotata a mano · Con Julie', 'Perdix 2 · 10:42', '61 min', '59 ft'],
            ],
            downloaded: 'Scaricata',
            merge: 'Unisci le 4 immersioni',
          },
        },
        {
          id: 'planner',
          eyebrow: 'Pianificatore',
          title: 'Pianifica le tue immersioni, decompressione compresa',
          text: 'Soste, più gas, rebreather e una lavagna da portare con te: il pianificatore completo è gratuito, sul tuo telefono e sul tuo tablet.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gas di fondo', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Tempo totale', '58 min']] },
        },
        {
          id: 'computers',
          eyebrow: 'Computer subacquei',
          title: 'Tutti i tuoi computer, un’unica app',
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} modelli di ${brands} marche si scaricano via Bluetooth o cavo USB: Shearwater, Suunto, Garmin, Mares, Scubapro e molti altri. Cambi computer, tieni il tuo logbook.`,
          art: { line: (/** @type {number} */ brands) => `modelli · ${brands} marche · Bluetooth e USB`, more: (/** @type {number} */ n) => `e altri ${n}…` },
        },
        {
          id: 'data',
          eyebrow: 'I tuoi dati',
          title: 'Il tuo logbook è tuo',
          text: 'Formato aperto, esportazione completa, codice sorgente pubblico. Esporta tutto il tuo logbook quando vuoi, verso l’app che scegli. Nulla ti vincola.',
          art: {
            files: [
              ['.benthic', 'Il mio logbook.benthic', 'Il logbook completo, foto incluse'],
              ['.ssrf', 'File di logbook (.ssrf)', 'Leggibile da Subsurface'],
              ['UDDF', 'Formato di scambio UDDF', 'Leggibile dalla maggior parte dei logbook'],
              ['CSV', 'Foglio di calcolo (CSV)', 'I tuoi numeri, in Excel o LibreOffice'],
            ],
          },
        },
        {
          id: 'offline',
          eyebrow: 'Offline',
          title: 'Ovunque, anche senza rete',
          text: 'Il logbook e il pianificatore funzionano offline, dalla barca ai confini del mondo.',
          art: { chip: 'Offline · tutto funziona', map: 'Roatán · 3 siti' },
        },
      ],
      compare: [
        {
          id: 'sync',
          eyebrow: 'Sincronizzazione',
          title: 'Lo stesso logbook su tutti i tuoi dispositivi',
          text: 'Annota un’immersione in barca e ritrovala sul tuo tablet e sul tuo computer. Benthic+ sincronizza tutto, foto incluse.',
          art: { devices: [['Tablet', 'Il logbook su un tablet'], ['Computer', 'Il logbook in Benthic Desktop'], ['Telefono', 'Il logbook su un telefono']], total: '1287 immersioni · 3412 foto' },
        },
        {
          id: 'backup',
          eyebrow: 'Backup',
          title: 'Una copia cifrata, ogni giorno',
          text: 'Il tuo logbook si salva da solo. Un errore? Torni a una versione precedente in un passo.',
          art: { copies: [['Oggi, 9:12', 'Copia cifrata · 1287 immersioni'], ['Ieri, 21:40', 'Copia cifrata · 1283 immersioni'], ['15 dicembre', 'Copia cifrata · 1279 immersioni']], restore: 'Ripristina' },
        },
        {
          id: 'gear',
          eyebrow: 'Attrezzatura',
          title: 'La tua attrezzatura, senza dimenticare nulla',
          text: 'Erogatori, computer, bombole: Benthic conta le immersioni di ogni pezzo e ti avvisa 30 giorni prima di ogni revisione.',
          art: { items: [['Erogatore Apeks XTX50', 'Revisione tra 30 giorni'], ['Perdix 2', '212 immersioni · batteria cambiata a maggio'], ['Bombola 12 L', 'Ispezione visiva a marzo 2027'], ['Muta 5 mm', '88 immersioni']], soon: 'A breve' },
        },
        {
          id: 'map',
          eyebrow: 'Mappa mondiale',
          title: 'I siti annotati da tutti i subacquei',
          text: 'Trova un sito, guarda profondità e condizioni, e aggiungilo al tuo logbook in un passo.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · corrente debole · 312 immersioni annotate', add: 'Aggiungi' },
        },
        {
          id: 'photos',
          eyebrow: 'Foto e video',
          title: 'Le tue foto, con le tue immersioni',
          text: 'Allega foto e video a ogni immersione. Ti seguono su tutti i tuoi dispositivi.',
          art: { dive: 'N. 298 · Palancar Gardens · 6 foto e video' },
        },
        {
          id: 'trips',
          eyebrow: 'Viaggi',
          title: 'Tutto il viaggio, in un unico posto',
          text: 'Copertina, diving center, documenti, ricordi e “Ci tornerei”: la scheda completa di ogni viaggio.',
          art: { place: 'Cozumel', line: 'Quintana Roo, Messico · dal 12 al 19 marzo', chips: ['Arrecife Azul Divers', '3 documenti', 'Tartaruga verde, aquila di mare'], back: 'Ci tornerei' },
        },
      ],
      desktop: [
        {
          id: 'big',
          eyebrow: 'In grande',
          title: 'Le tue immersioni su uno schermo grande',
          text: 'Confronta i profili affiancati, ordina il logbook in colonne e modifica più immersioni insieme.',
        },
        {
          id: 'where',
          eyebrow: 'Il tuo logbook, dove vuoi',
          title: 'Un file, un repository git o WebDAV',
          text: 'Salva il logbook su Dropbox o OneDrive, in un repository git o su un server WebDAV. Subsurface può ancora leggerlo.',
          art: { places: [['Dropbox', 'Il mio logbook.benthic'], ['OneDrive', 'Documenti › Immersioni'], ['Repository git', 'git.esempio.org/logbook'], ['Server WebDAV', 'dav.esempio.org']] },
        },
        {
          id: 'download',
          eyebrow: 'Via cavo o Bluetooth',
          title: 'Scarica sul computer',
          text: 'Collega il tuo computer subacqueo via USB o Bluetooth: le tue immersioni arrivano direttamente nel logbook.',
          art: { usb: ['Perdix 2 · cavo USB', 'Collegato · 12 nuove immersioni'], ble: ['Teric · Bluetooth', 'Vicino, pronto'], progress: 'Download in corso · 8 di 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Pianificatore',
          title: 'Pianifica con la tastiera, decompressione compresa',
          text: 'Soste, più gas e rebreather, con il profilo e la lavagna sempre in vista.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gas di fondo', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Tempo totale', '58 min']] },
        },
        {
          id: 'import',
          eyebrow: 'Importazione',
          title: 'Porta con te tutto il tuo logbook',
          text: (/** @type {number} */ n) => `${n} formati di logbook, tra cui Subsurface, UDDF, FIT e CSV. I tuoi anni di immersioni ti seguono.`,
          art: { line: 'formati di logbook', more: (/** @type {number} */ n) => `e altri ${n}…` },
        },
      ],
    },
  },
  ko: {
    labels: { home: 'Benthic이 다르게 하는 것', compare: 'Benthic+가 더하는 것', desktop: 'Benthic Desktop가 주는 것' },
    roledescription: '캐러셀',
    prev: '이전 기능',
    next: '다음 기능',
    dots: '기능',
    of: (/** @type {number} */ i, /** @type {number} */ n) => `${n} 중 ${i}`,
    slide: '슬라이드',
    colon: ': ',
    pictures: {
      trip: '손으로 적은 다이빙 두 건, 각각 짝이 되는 내려받은 다이빙 옆에 놓여 있어요',
      planner: '정지 구간과 표가 있는 계획한 다이빙의 프로파일',
      computers: '지원하는 모델 수와 주요 브랜드',
      data: '로그북 내보내기 파일: .benthic, .ssrf, UDDF, CSV',
      offline: '연결 없이 열린 로그북, 로아탄의 다이브 사이트 세 곳',
      sync: '휴대폰, 태블릿, 컴퓨터의 같은 로그북이 모두 최신 상태',
      backup: '하루에 하나씩 만든 암호화 백업 세 개',
      gear: '다음 정비 일정이 있는 장비 목록',
      map: '다이브 사이트가 있는 세계 지도와 한 사이트의 카드',
      photos: '한 다이빙의 사진과 동영상 여섯 개',
      trips: '코수멜 여행의 카드',
      big: 'Benthic Desktop에 표시된 Rockport Wall 다이빙: 수치, 프로파일, 조직',
      where: 'Dropbox, OneDrive, git 저장소 또는 WebDAV 서버에 있는 로그북',
      download: 'USB로 연결한 컴퓨터, Bluetooth로 연결한 컴퓨터, 진행 중인 내려받기',
      import: '가져오는 형식의 수와 주요 형식',
    },
    slides: {
      home: [
        {
          id: 'trip',
          eyebrow: '여행 중',
          title: '배에서 적고, 저녁에 내려받기',
          text: '다이빙 사이사이에 간단히 적어 두세요. 사이트, 버디, 메모 한 줄이면 돼요. 저녁에 다이브 컴퓨터를 내려받으면 Benthic이 내 메모와 컴퓨터의 측정값을 날짜와 순서에 맞춰 이어 줘요. 짝을 한눈에 확인하면 끝이에요.',
          art: {
            date: '2026-11-08',
            pairs: [
              ['No. 41 · Mary’s Place', '직접 기록 · 버디 Julie · 사진 3장', 'Perdix 2 · 오전 8:05', '52분', '82 ft'],
              ['No. 42 · Spooky Channel', '직접 기록 · 버디 Julie', 'Perdix 2 · 오전 10:42', '61분', '59 ft'],
            ],
            downloaded: '내려받음',
            merge: '다이빙 4회 합치기',
          },
        },
        {
          id: 'planner',
          eyebrow: '플래너',
          title: '감압까지 포함해 다이빙 계획하기',
          text: '정지 구간, 여러 가스, 리브리더, 가져갈 슬레이트까지. 전체 플래너가 휴대폰과 태블릿에서 무료예요.',
          art: { bottom: '40 m · 25분 · 트라이믹스 18/45', rows: [['바닥 가스', 'Tx 18/45'], ['감압', 'EAN50 · O₂'], ['총 시간', '58분']] },
        },
        {
          id: 'computers',
          eyebrow: '다이브 컴퓨터',
          title: '모든 컴퓨터를 앱 하나로',
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${brands}개 브랜드의 ${models}개 모델을 Bluetooth나 USB 케이블로 내려받아요. Shearwater, Suunto, Garmin, Mares, Scubapro 등이 있어요. 컴퓨터를 바꿔도 로그북은 그대로예요.`,
          art: { line: (/** @type {number} */ brands) => `모델 · ${brands}개 브랜드 · Bluetooth와 USB`, more: (/** @type {number} */ n) => `외 ${n}개…` },
        },
        {
          id: 'data',
          eyebrow: '내 데이터',
          title: '내 로그북은 내 것',
          text: '공개 형식, 전체 내보내기, 공개 소스 코드. 원할 때 언제든 로그북 전체를 원하는 앱으로 내보내세요. 아무것도 나를 묶어 두지 않아요.',
          art: {
            files: [
              ['.benthic', '내 로그북.benthic', '사진을 포함한 로그북 전체'],
              ['.ssrf', '로그북 파일 (.ssrf)', 'Subsurface에서 읽을 수 있어요'],
              ['UDDF', 'UDDF 교환 형식', '대부분의 로그북에서 읽을 수 있어요'],
              ['CSV', '스프레드시트 (CSV)', 'Excel이나 LibreOffice에서 보는 내 수치'],
            ],
          },
        },
        {
          id: 'offline',
          eyebrow: '오프라인',
          title: '어디서나, 네트워크가 없어도',
          text: '로그북과 플래너는 연결 없이도 작동해요. 배 위에서도, 세상 끝에서도요.',
          art: { chip: '오프라인 · 모두 작동', map: '로아탄 · 다이브 사이트 3곳' },
        },
      ],
      compare: [
        {
          id: 'sync',
          eyebrow: '동기화',
          title: '모든 기기에서 같은 로그북',
          text: '배에서 다이빙을 기록하면 태블릿과 컴퓨터에서 바로 찾을 수 있어요. Benthic+가 사진을 포함해 모든 것을 동기화해요.',
          art: { devices: [['태블릿', '태블릿의 로그북'], ['컴퓨터', 'Benthic Desktop의 로그북'], ['휴대폰', '휴대폰의 로그북']], total: '다이빙 1,287회 · 사진 3,412장' },
        },
        {
          id: 'backup',
          eyebrow: '백업',
          title: '매일 만드는 암호화 사본',
          text: '로그북이 알아서 백업돼요. 실수했나요? 한 번에 이전 버전으로 되돌리세요.',
          art: { copies: [['오늘 오전 9:12', '암호화 백업 · 다이빙 1,287회'], ['어제 오후 9:40', '암호화 백업 · 다이빙 1,283회'], ['12월 15일', '암호화 백업 · 다이빙 1,279회']], restore: '복원' },
        },
        {
          id: 'gear',
          eyebrow: '장비',
          title: '내 장비, 빠뜨림 없이',
          text: '레귤레이터, 컴퓨터, 탱크까지 Benthic이 장비별 다이빙 횟수를 세고 정비 30일 전에 알려 줘요.',
          art: { items: [['Apeks XTX50 레귤레이터', '30일 후 정비'], ['Perdix 2', '다이빙 212회 · 5월에 배터리 교체'], ['12 L 탱크', '2027년 3월 육안 검사'], ['5 mm 웻슈트', '다이빙 88회']], soon: '곧' },
        },
        {
          id: 'map',
          eyebrow: '세계 지도',
          title: '모든 다이버가 기록한 사이트',
          text: '사이트를 찾아 수심과 환경을 확인하고, 한 번에 내 로그북에 추가하세요.',
          art: { site: 'Bear’s Den · 로아탄', line: '24 m · 약한 조류 · 기록된 다이빙 312회', add: '추가' },
        },
        {
          id: 'photos',
          eyebrow: '사진 및 동영상',
          title: '다이빙과 함께 보는 사진',
          text: '다이빙마다 사진과 동영상을 붙이세요. 모든 기기에서 함께해요.',
          art: { dive: 'No. 298 · Palancar Gardens · 사진 및 동영상 6개' },
        },
        {
          id: 'trips',
          eyebrow: '여행',
          title: '여행 전체를 한곳에',
          text: '표지, 다이브 센터, 문서, 추억, “다시 갈래요”까지. 여행마다 완전한 시트가 있어요.',
          art: { place: '코수멜', line: '멕시코 킨타나로오 · 3월 12일~19일', chips: ['Arrecife Azul Divers', '문서 3개', '그린 거북, 독수리가오리'], back: '다시 갈래요' },
        },
      ],
      desktop: [
        {
          id: 'big',
          eyebrow: '큰 화면',
          title: '큰 화면에서 보는 내 다이빙',
          text: '프로파일을 나란히 비교하고, 로그북을 열 단위로 정렬하고, 여러 다이빙을 한 번에 편집하세요.',
        },
        {
          id: 'where',
          eyebrow: '원하는 곳에 있는 내 로그북',
          title: '파일, git 저장소, WebDAV',
          text: '로그북을 Dropbox나 OneDrive, git 저장소, WebDAV 서버에 저장하세요. Subsurface에서도 계속 읽을 수 있어요.',
          art: { places: [['Dropbox', '내 로그북.benthic'], ['OneDrive', '문서 › 다이빙'], ['git 저장소', 'git.example.org/logbook'], ['WebDAV 서버', 'dav.example.org']] },
        },
        {
          id: 'download',
          eyebrow: '케이블 또는 Bluetooth',
          title: '컴퓨터에서 내려받기',
          text: '다이브 컴퓨터를 USB로 꽂거나 Bluetooth로 연결하세요. 다이빙이 곧바로 로그북에 들어와요.',
          art: { usb: ['Perdix 2 · USB 케이블', '연결됨 · 새 다이빙 12회'], ble: ['Teric · Bluetooth', '근처에 있음, 준비됨'], progress: '내려받는 중 · 12회 중 8회' },
        },
        {
          id: 'planner',
          eyebrow: '플래너',
          title: '키보드로 계획하기, 감압 포함',
          text: '정지 구간, 여러 가스, 리브리더를 프로파일과 슬레이트를 보면서 계획하세요.',
          art: { bottom: '40 m · 25분 · 트라이믹스 18/45', rows: [['바닥 가스', 'Tx 18/45'], ['감압', 'EAN50 · O₂'], ['총 시간', '58분']] },
        },
        {
          id: 'import',
          eyebrow: '가져오기',
          title: '내 로그북 전체를 가져오세요',
          text: (/** @type {number} */ n) => `Subsurface, UDDF, FIT, CSV를 포함한 로그북 형식 ${n}가지. 오랜 다이빙 기록이 그대로 따라와요.`,
          art: { line: '로그북 형식', more: (/** @type {number} */ n) => `외 ${n}개…` },
        },
      ],
    },
  },
  zh: {
    labels: { home: 'Benthic的与众不同之处', compare: 'Benthic+增加的功能', desktop: 'Benthic Desktop提供的功能' },
    roledescription: '轮播',
    prev: '上一项功能',
    next: '下一项功能',
    dots: '功能',
    of: (/** @type {number} */ i, /** @type {number} */ n) => `第${i}项，共${n}项`,
    slide: '幻灯片',
    colon: '：',
    pictures: {
      trip: '两次手动记录的潜水，每次旁边是与之对应的已下载潜水',
      planner: '一次计划潜水的剖面，以及它的停留和数据表',
      computers: '支持的机型数量和主要品牌',
      data: '日志的导出文件：.benthic、.ssrf、UDDF和CSV',
      offline: '离线打开的日志，含罗阿坦岛的三个潜点',
      sync: '同一本日志在手机、平板和电脑上，全部已是最新',
      backup: '三份加密备份，每天一份',
      gear: '带有下次保养时间的装备清单',
      map: '带有潜点的世界地图，以及一个潜点的信息卡',
      photos: '一次潜水的六张照片和视频',
      trips: '科苏梅尔之旅的信息卡',
      big: 'Benthic Desktop 显示 Rockport Wall 潜水：数据、剖面和组织',
      where: '保存在Dropbox、OneDrive、git仓库或WebDAV服务器中的日志',
      download: '一台通过USB连接的电脑、一台通过蓝牙连接的电脑，以及正在进行的下载',
      import: '导入的格式数量和主要格式',
    },
    slides: {
      home: [
        {
          id: 'trip',
          eyebrow: '旅行中',
          title: '在船上记录，晚上下载',
          text: '两次潜水之间，随手记下几句：潜点、潜伴、一句备注。晚上再下载你的潜水电脑表。Benthic会把你的笔记和潜水电脑表的测量数据按日期和顺序合在一起。一眼检查每一对，就完成了。',
          art: {
            date: '2026-11-08',
            pairs: [
              ['第41次 · Mary’s Place', '手动记录 · 与Julie同潜 · 3张照片', 'Perdix 2 · 8:05', '52分钟', '82 ft'],
              ['第42次 · Spooky Channel', '手动记录 · 与Julie同潜', 'Perdix 2 · 10:42', '61分钟', '59 ft'],
            ],
            downloaded: '已下载',
            merge: '合并这4次潜水',
          },
        },
        {
          id: 'planner',
          eyebrow: '计划器',
          title: '计划你的潜水，减压也包括在内',
          text: '停留、多种气体、循环呼吸器，还有可随身携带的潜水板：完整的计划器免费，在手机和平板上都能用。',
          art: { bottom: '40 m · 25分钟 · Trimix 18/45', rows: [['底气', 'Tx 18/45'], ['减压气', 'EAN50 · O₂'], ['总时间', '58分钟']] },
        },
        {
          id: 'computers',
          eyebrow: '潜水电脑表',
          title: '你所有的潜水电脑表，一个App搞定',
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${brands}个品牌的${models}款机型可通过蓝牙或USB线下载：Shearwater、Suunto、Garmin、Mares、Scubapro等。换潜水电脑表，日志不变。`,
          art: { line: (/** @type {number} */ brands) => `款机型 · ${brands}个品牌 · 蓝牙和USB`, more: (/** @type {number} */ n) => `还有${n}个……` },
        },
        {
          id: 'data',
          eyebrow: '你的数据',
          title: '你的日志归你所有',
          text: '开放格式、完整导出、公开的源代码。随时把整份日志导出到你选择的App。没有任何束缚。',
          art: {
            files: [
              ['.benthic', '我的日志.benthic', '完整的日志，含照片'],
              ['.ssrf', '日志文件（.ssrf）', 'Subsurface可读取'],
              ['UDDF', 'UDDF交换格式', '大多数日志软件可读取'],
              ['CSV', '电子表格（CSV）', '你的数据，可用Excel或LibreOffice打开'],
            ],
          },
        },
        {
          id: 'offline',
          eyebrow: '离线',
          title: '随处可用，没有网络也行',
          text: '日志和计划器无需联网即可使用，从船上到天涯海角。',
          art: { chip: '离线 · 一切正常', map: '罗阿坦岛 · 3个潜点' },
        },
      ],
      compare: [
        {
          id: 'sync',
          eyebrow: '同步',
          title: '所有设备上都是同一份日志',
          text: '在船上记下一次潜水，到平板和电脑上就能看到。Benthic+ 同步所有内容，包括照片。',
          art: { devices: [['平板', '平板上的日志'], ['电脑', 'Benthic Desktop 中的日志'], ['手机', '手机上的日志']], total: '1287次潜水 · 3412张照片' },
        },
        {
          id: 'backup',
          eyebrow: '备份',
          title: '每天一份加密副本',
          text: '日志会自动备份。出错了？一步回到较早的版本。',
          art: { copies: [['今天 9:12', '加密备份 · 1287次潜水'], ['昨天 21:40', '加密备份 · 1283次潜水'], ['12月15日', '加密备份 · 1279次潜水']], restore: '恢复' },
        },
        {
          id: 'gear',
          eyebrow: '装备',
          title: '你的装备，一样不落',
          text: '调节器、潜水电脑表、气瓶：Benthic统计每件装备的潜水次数，并在每次保养前30天提醒你。',
          art: { items: [['Apeks XTX50调节器', '30天后保养'], ['Perdix 2', '212次潜水 · 5月已换电池'], ['12 L气瓶', '2027年3月目视检查'], ['5 mm湿式潜水服', '88次潜水']], soon: '即将到期' },
        },
        {
          id: 'map',
          eyebrow: '世界地图',
          title: '所有潜水员记录的潜点',
          text: '找到一个潜点，查看它的深度和条件，一步添加到你的日志。',
          art: { site: 'Bear’s Den · 罗阿坦岛', line: '24 m · 水流较弱 · 已记录312次潜水', add: '添加' },
        },
        {
          id: 'photos',
          eyebrow: '照片和视频',
          title: '你的照片，与潜水在一起',
          text: '把照片和视频附加到每次潜水上。它们会跟随你出现在所有设备上。',
          art: { dive: '第298次 · Palancar Gardens · 6张照片和视频' },
        },
        {
          id: 'trips',
          eyebrow: '旅行',
          title: '整趟旅行，集中在一处',
          text: '封面、潜水中心、文件、回忆和“还想再去”：每趟旅行的完整信息页。',
          art: { place: '科苏梅尔', line: '墨西哥金塔纳罗奥州 · 3月12日至19日', chips: ['Arrecife Azul Divers', '3份文件', '绿海龟、鹰鲼'], back: '还想再去' },
        },
      ],
      desktop: [
        {
          id: 'big',
          eyebrow: '大屏幕',
          title: '在大屏幕上看你的潜水',
          text: '并排比较剖面，按列排序日志，一次编辑多次潜水。',
        },
        {
          id: 'where',
          eyebrow: '日志保存在你想要的位置',
          title: '文件、git仓库或WebDAV',
          text: '把日志保存在Dropbox或OneDrive、git仓库或WebDAV服务器中。Subsurface仍可读取。',
          art: { places: [['Dropbox', '我的日志.benthic'], ['OneDrive', '文档 › 潜水'], ['git仓库', 'git.example.org/logbook'], ['WebDAV服务器', 'dav.example.org']] },
        },
        {
          id: 'download',
          eyebrow: '通过线缆或蓝牙',
          title: '在电脑上下载',
          text: '用USB连接潜水电脑表，或通过蓝牙连接：你的潜水直接进入日志。',
          art: { usb: ['Perdix 2 · USB线', '已连接 · 12次新潜水'], ble: ['Teric · 蓝牙', '在附近，已就绪'], progress: '正在下载 · 第8次，共12次' },
        },
        {
          id: 'planner',
          eyebrow: '计划器',
          title: '用键盘做计划，减压也包括在内',
          text: '停留、多种气体和循环呼吸器，剖面和潜水板就在眼前。',
          art: { bottom: '40 m · 25分钟 · Trimix 18/45', rows: [['底气', 'Tx 18/45'], ['减压气', 'EAN50 · O₂'], ['总时间', '58分钟']] },
        },
        {
          id: 'import',
          eyebrow: '导入',
          title: '带上你的整份日志',
          text: (/** @type {number} */ n) => `${n}种日志格式，包括Subsurface、UDDF、FIT和CSV。你多年的潜水记录都能带过来。`,
          art: { line: '种日志格式', more: (/** @type {number} */ n) => `还有${n}种……` },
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

/** The planner's profile and its table: the home page's and Benthic Desktop's « Planner » slides. */
const planner = (/** @type {any} */ a) =>
  `<svg class="bc-feature-art--plot" viewBox="0 0 440 170" aria-hidden="true"><rect class="bc-feature-art--plot-bg" width="440" height="170" rx="12"/><path class="bc-feature-art--plan-area" d="M20 20 L60 130 L250 130 L270 100 L300 100 L310 80 L340 80 L350 60 L390 60 L400 20 Z"/><path class="bc-feature-art--plan-line" d="M20 20 L60 130 L250 130 L270 100 L300 100 L310 80 L340 80 L350 60 L390 60 L400 20"/><text x="262" y="118">9 m · 2 min</text><text x="312" y="74">6 m · 4 min</text><text x="352" y="54">3 m · 9 min</text><text x="70" y="150">${a.bottom}</text></svg>
<div class="bc-feature-art--card bc-feature-art--table">${a.rows.map(([k, v]) => `<div class="bc-feature-art--table-row"><span>${k}</span><span class="bc-feature-art--sub">${v}</span></div>`).join('')}</div>`;

/**
 * The picture of Benthic Desktop's « Full size » slide: the desktop app showing the MacDive dive « Rockport Wall », its
 * dive pane cropped (`width` × `height` CSS pixels of the app, `top` pixels under the pane's top: the map's empty band), made by site/screenshots/capture.mjs in each language
 * (site/images/dive-<language>-<width>.webp, at `widths`).
 */
export const DIVE_SHOT = { top: 56, width: 744, height: 776, widths: [480, 960] };

/** The « Full size » slide's picture, in the page's language. @param {string} lang */
const shot = (lang) => {
  const [small, large] = DIVE_SHOT.widths;
  const src = (/** @type {number} */ w) => `/assets/images/dive-${lang}-${w}.webp`;
  return `<img class="bc-feature-art--shot" src="${src(large)}" srcset="${src(small)} ${small}w, ${src(large)} ${large}w" sizes="(max-width: 560px) calc(100vw - 80px), 480px" width="${large}" height="${Math.round((large * DIVE_SHOT.height) / DIVE_SHOT.width)}" loading="lazy" decoding="async" alt="">`;
};

/**
 * The « Synchro » slide's pictures (task 2026-12-22-652): the logbook on a phone and on an upright tablet, made by
 * site/screenshots/capture.mjs (site/images/phone-<language>-<width>.webp, portrait-<language>-<width>.webp), beside
 * Benthic Desktop's picture of the hero (desktop-<language>-600.webp).
 */
export const SYNC_SHOTS = { phone: [160, 320], portrait: [260, 520] };

/** One device of the « Synchro » slide: its frame with the app's picture, and its name with a check mark. */
const device = (/** @type {string} */ kind, /** @type {string} */ name, /** @type {string} */ alt, /** @type {string} */ lang) => {
  const [file, widths, size] = kind === 'phone' ? ['phone', SYNC_SHOTS.phone, 72] : kind === 'tablet' ? ['portrait', SYNC_SHOTS.portrait, 124] : ['desktop', [600], 216];
  const src = (/** @type {number} */ w) => `/assets/images/${file}-${lang}-${w}.webp`;
  const large = widths[widths.length - 1];
  const img = `<img class="bc-feature-art--screen-shot" src="${src(large)}" srcset="${widths.map((w) => `${src(w)} ${w}w`).join(', ')}" sizes="${size}px" alt="${alt}" loading="lazy" decoding="async">`;
  const screen = `<div class="bc-feature-art--screen bc-feature-art--screen-${kind}">${img}</div>`;
  const frame = kind === 'desktop' ? `<div class="bc-feature-art--monitor">${screen}<div class="bc-feature-art--stand"></div><div class="bc-feature-art--base"></div></div>` : screen;
  return `<div class="bc-feature-art--device">${frame}<span class="bc-feature-art--device-name">${CHECK}${name}</span></div>`;
};

/** The pins of the world map, as the mock-up places them. */
const PINS = [[60, 70], [92, 96], [130, 60], [168, 120], [200, 84], [236, 140], [276, 66], [318, 110], [352, 150], [380, 80], [406, 124], [110, 150], [222, 40], [300, 170]];

/**
 * The illustration of a slide, from its words.
 * @param {string} id @param {any} a the slide's `art` @param {{ models: number, brands: number, formats: number, page: string, lang: string }} n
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
      // Task 2026-12-22-652: the three device frames with the app's pictures (tablet, computer, phone), no longer the rows.
      return `<div class="bc-feature-art--devices">${a.devices.map((/** @type {string[]} */ [name, alt], /** @type {number} */ i) => device(['tablet', 'desktop', 'phone'][i], name, alt, n.lang)).join('')}</div>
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
      return shot(n.lang);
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
 * @param {{ models: number, brands: number, formats: number, lang: string }} counts
 */
export function carousel(t, page, counts) {
  const slides = t.slides[page];
  const n = { ...counts, page };
  const total = slides.length;
  const slide = (/** @type {any} */ s, /** @type {number} */ i) => {
    const text = typeof s.text === 'function' ? (s.id === 'computers' ? s.text(counts.models, counts.brands) : s.text(counts.formats)) : s.text;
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
