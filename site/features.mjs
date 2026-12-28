// SPDX-License-Identifier: GPL-2.0
// The feature carousels of the public site (task 2026-12-17-616): the home page (5 slides), the Benthic+ page (7) and
// Benthic Desktop's page (5) (task 2026-12-28-688). Mock-ups: docs/mockups/site-accueil-carrousel.dc.html,
// site-btplus-carrousel-1 and -2, site-bureau-carrousel and their phone versions (site-m-*). The slides are data, one set
// of texts per language; the illustrations are drawn in HTML and CSS (site.css, .bc-feature-art) from the slide's own
// words, with real pictures where the mock-ups show them (the app's screens and maps, photos with their credits).
// build.mjs typesets the texts (typeset()) and renders them with carousel() below.

/** Dive computer brands shown as chips on the home page's « Dive computers » slide, in the mock-up's order. */
const DC_BRANDS = ['Shearwater', 'Suunto', 'Mares', 'Scubapro', 'Oceanic', 'Aqualung', 'Cressi', 'Heinrichs Weikamp', 'Ratio', 'Divesoft', 'Seac'];


/**
 * The texts of each language. `slides.<page>` holds, per slide, the eyebrow, the title, the paragraph and `art`, the
 * words of its illustration. Counts (dive computer models and brands, import formats, species of the catalogue) are given by build.mjs.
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
      gear: 'The service tracker: 1 overdue, 1 within 60 days, 9 up to date, and the Apeks XTX50 regulator’s service in 25 days',
      species: 'The Picasso triggerfish’s card: photo, Latin name, 5 dives, first seen in 2022',
      map: 'A map of western Roatán with dive sites, and the card of Bear’s Den',
      photos: 'Six photos and videos of a dive',
      trips: 'The Bonaire trip’s card: cover, figures, map of the sites and photos',
      sync: 'The same logbook on a phone, a tablet and a computer, in sync',
      backup: 'Three encrypted backups, one a day',
      price: '$29.99 US one time, no subscription, on Windows, macOS and Linux',
      where: 'A logbook in Dropbox, OneDrive, a git repository or on a WebDAV server, and the number of import formats',
      big: 'A dive’s profile with the temperature, ppO₂, computed ceiling and tissue saturation',
      download: 'Two dive computers over Bluetooth and a download under way',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} models from ${brands} brands download by Bluetooth: Shearwater, Suunto, Mares, Scubapro, Cressi and many more. Change computers, keep your logbook.`,
          art: { line: (/** @type {number} */ brands) => `models · ${brands} brands · by Bluetooth`, more: (/** @type {number} */ n) => `and ${n} more…` },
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
          id: 'gear',
          eyebrow: 'Equipment',
          title: 'Your equipment, nothing forgotten',
          text: 'Regulators, computers, cylinders: Benthic counts each item’s dives and reminds you 30 days before each service.',
          art: { counts: [['1', 'overdue'], ['1', 'within 60 days'], ['9', 'up to date']], late: ['Yellow AL80 · visual inspection', 'Due 2026-11-05', '46 days overdue', 'Overdue'], next: ['Apeks XTX50 · service', 'Every 2 years or every 50 dives', 'In 25 days', '25 of 50 dives · due 2027-01-15', 'Log a service'] },
        },
        {
          id: 'species',
          eyebrow: 'Species',
          title: (/** @type {any} */ c) => `More than ${c.species} aquatic species, in your logbook`,
          text: 'Fish, corals, nudibranchs, marine mammals: Benthic knows the wildlife and plants of the world’s seas and fresh waters. Each species has its card, with a photo and a description.',
          art: { name: 'Picasso triggerfish', credit: 'Photo: Arpingstone, Wikimedia Commons · Name: WoRMS', stats: [['5', 'dives'], ['2022', 'first seen'], ['March 2022', 'last seen']] },
        },
        {
          id: 'map',
          eyebrow: 'World map',
          title: 'The sites logged by every diver',
          text: 'Find a site, see its depth and conditions, then add it to your logbook in one step.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · light current · 312 dives logged', add: 'Add', osm: '© OpenStreetMap contributors' },
        },
        {
          id: 'photos',
          eyebrow: 'Photos and videos',
          title: 'Your photos, with your dives',
          text: 'Attach your photos and videos to each dive. They follow you on all your devices.',
          art: { dive: 'No. 298 · Palancar Gardens · 6 photos and videos', alts: ['Cozumel reef', 'Diver in the blue, Cozumel (video)', 'Green turtle', 'Splendid toadfish', 'Hawksbill turtle', 'Green moray, Cozumel'], credit: 'Photos, Wikimedia Commons:', pd: 'public domain' },
        },
        {
          id: 'trips',
          eyebrow: 'Trips',
          title: 'The whole trip, in one place',
          text: 'Dives, sites, photos, plane tickets and bookings: each trip fits on one card, always in your pocket. Relive it at a glance, find your documents in one tap.',
          art: { stats: [['9', 'dives'], ['7 h 48', 'underwater'], ['31 m', 'deepest']], cover: 'Cover of the Bonaire trip', map: 'Map of the trip’s 4 sites', photos: 'Photos of the trip' },
        },
        {
          id: 'sync',
          eyebrow: 'Sync',
          title: 'The same logbook on all your devices',
          text: 'Log a dive on the boat, find it on your tablet and your computer. Benthic syncs everything, photos included.',
          art: { devices: [['Tablet', 'The logbook on a tablet'], ['Computer', 'The logbook in Benthic Desktop'], ['Phone', 'The logbook on a phone']], total: '1,287 dives · 3,412 photos' },
        },
        {
          id: 'backup',
          eyebrow: 'Backup',
          title: 'An encrypted copy, always up to date',
          text: 'Your logbook backs itself up. Made a mistake? Go back to an earlier version in one step.',
          art: { copies: [['Today, 9:12 AM', 'Encrypted backup · 1,287 dives'], ['Yesterday, 9:40 PM', 'Encrypted backup · 1,283 dives'], ['December 15', 'Encrypted backup · 1,279 dives']], restore: 'Restore' },
        },
      ],
      desktop: [
        {
          id: 'price',
          eyebrow: 'One-time purchase',
          title: 'Pay once, it’s yours',
          text: 'Benthic Desktop is bought once, with no subscription, and installs on Windows, macOS and Linux.',
          art: { price: '$29.99', note: 'US, one time', checks: ['No subscription', 'Free trial with the sample logbook', 'On as many computers as you like'] },
        },
        {
          id: 'where',
          eyebrow: 'Your logbook, wherever you like',
          title: 'Your logbook belongs to you',
          text: (/** @type {any} */ c) => `Save it on your computer, for example in your Dropbox or OneDrive folder, in a git repository or on a WebDAV server. Subsurface can still read it, and ${c.formats} logbook formats import: your years of diving come with you.`,
          art: { places: [['Dropbox', 'My logbook.benthic'], ['OneDrive', 'Documents › Diving'], ['Git repository', 'git.example.org/logbook'], ['WebDAV server', 'dav.example.org']], formats: 'logbook formats to import, including Subsurface, UDDF, FIT and CSV' },
        },
        {
          id: 'big',
          eyebrow: 'Full size',
          title: 'Every dive, full size',
          text: 'The profile with the temperature, gases, ppO₂, decompression ceiling and tissue saturation, beside the list and the map, on your big screen.',
        },
        {
          id: 'download',
          eyebrow: 'By Bluetooth',
          title: 'Download on your computer',
          text: 'Connect your dive computer by Bluetooth: your dives go straight into the logbook.',
          art: { rows: [['Perdix 2 · Bluetooth', 'Connected · 12 new dives'], ['Teric · Bluetooth', 'Nearby, ready']], progress: 'Downloading · 8 of 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Planner',
          title: 'Plan your technical dives',
          text: 'Bühlmann ZH-L16C with gradient factors, stops and several gases, with the profile and the slate in front of you.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Bottom gas', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Total time', '58 min']] },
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
      gear: 'Le suivi d’entretien : 1 en retard, 1 dans 60 jours, 9 à jour, et l’entretien du détendeur Apeks XTX50 dans 25 jours',
      species: 'La fiche du Baliste picasso : photo, nom latin, 5 plongées, vu la première fois en 2022',
      map: 'Une carte de l’ouest de Roatán avec des sites de plongée, et la fiche de Bear’s Den',
      photos: 'Six photos et vidéos d’une plongée',
      trips: 'La fiche du voyage à Bonaire : couverture, chiffres, carte des sites et photos',
      sync: 'Le même carnet sur un téléphone, une tablette et un ordinateur, synchronisés',
      backup: 'Trois sauvegardes chiffrées, une par jour',
      price: '29,99 $ US une seule fois, sans abonnement, sur Windows, macOS et Linux',
      where: 'Un carnet dans Dropbox, OneDrive, un dépôt git ou sur un serveur WebDAV, et le nombre de formats à importer',
      big: 'Profil d’une plongée avec la température, la ppO₂, le plafond calculé et la saturation des tissus',
      download: 'Deux ordinateurs de plongée en Bluetooth et un téléchargement en cours',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} modèles de ${brands} marques se téléchargent en Bluetooth : Shearwater, Suunto, Mares, Scubapro, Cressi et bien d’autres. Changez d’ordinateur, gardez votre carnet.`,
          art: { line: (/** @type {number} */ brands) => `modèles · ${brands} marques · en Bluetooth`, more: (/** @type {number} */ n) => `et ${n} autres…` },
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
          id: 'gear',
          eyebrow: 'Équipement',
          title: 'Votre équipement, sans rien oublier',
          text: 'Détendeurs, ordinateurs, bouteilles : Benthic compte les plongées de chaque pièce et vous prévient 30 jours avant chaque entretien.',
          art: { counts: [['1', 'en retard'], ['1', 'dans 60 jours'], ['9', 'à jour']], late: ['AL80 jaune · inspection visuelle', 'Prévue le 2026-11-05', 'En retard de 46 jours', 'En retard'], next: ['Apeks XTX50 · entretien', 'Tous les 2 ans ou toutes les 50 plongées', 'Dans 25 jours', '25 plongées sur 50 · échéance le 2027-01-15', 'Noter un entretien'] },
        },
        {
          id: 'species',
          eyebrow: 'Espèces',
          title: (/** @type {any} */ c) => `Plus de ${c.species} espèces aquatiques, dans votre carnet`,
          text: 'Poissons, coraux, nudibranches, mammifères marins : Benthic connaît la faune et la flore des mers et des eaux douces du monde entier. Chaque espèce a sa fiche, avec photo et description.',
          art: { name: 'Baliste picasso', credit: 'Photo : Arpingstone, Wikimedia Commons · Nom : WoRMS', stats: [['5', 'plongées'], ['2022', 'première fois'], ['mars 2022', 'dernière fois']] },
        },
        {
          id: 'map',
          eyebrow: 'Carte mondiale',
          title: 'Les sites notés par tous les plongeurs',
          text: 'Trouvez un site, voyez sa profondeur et ses conditions, puis ajoutez-le à votre carnet en un geste.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · courant faible · 312 plongées notées', add: 'Ajouter', osm: '© contributeurs OpenStreetMap' },
        },
        {
          id: 'photos',
          eyebrow: 'Photos et vidéos',
          title: 'Vos photos, avec vos plongées',
          text: 'Joignez vos photos et vidéos à chaque plongée. Elles vous suivent sur tous vos appareils.',
          art: { dive: 'Nº 298 · Palancar Gardens · 6 photos et vidéos', alts: ['Récif de Cozumel', 'Plongeur dans le bleu, Cozumel (vidéo)', 'Tortue verte', 'Poisson-crapaud splendide', 'Tortue imbriquée', 'Murène verte, Cozumel'], credit: 'Photos, Wikimedia Commons :', pd: 'domaine public' },
        },
        {
          id: 'trips',
          eyebrow: 'Voyages',
          title: 'Tout le voyage, au même endroit',
          text: 'Plongées, sites, photos, billets d’avion et réservations : chaque voyage tient sur une seule fiche, toujours dans votre poche. Revivez-le d’un coup d’œil, retrouvez vos documents en un geste.',
          art: { stats: [['9', 'plongées'], ['7 h 48', 'sous l’eau'], ['31 m', 'au plus profond']], cover: 'Couverture du voyage à Bonaire', map: 'Carte des 4 sites du voyage', photos: 'Photos du voyage' },
        },
        {
          id: 'sync',
          eyebrow: 'Synchro',
          title: 'Le même carnet sur tous vos appareils',
          text: 'Notez une plongée sur le bateau, retrouvez-la sur votre tablette et votre ordinateur. Benthic synchronise tout, photos comprises.',
          art: { devices: [['Tablette', 'Le carnet sur une tablette'], ['Ordinateur', 'Le carnet dans Benthic Desktop'], ['Téléphone', 'Le carnet sur un téléphone']], total: '1 287 plongées · 3 412 photos' },
        },
        {
          id: 'backup',
          eyebrow: 'Sauvegarde',
          title: 'Une copie chiffrée, toujours à jour',
          text: 'Votre carnet est sauvegardé tout seul. Une erreur ? Revenez à une version d’avant en un geste.',
          art: { copies: [['Aujourd’hui, 9 h 12', 'Sauvegarde chiffrée · 1 287 plongées'], ['Hier, 21 h 40', 'Sauvegarde chiffrée · 1 283 plongées'], ['15 décembre', 'Sauvegarde chiffrée · 1 279 plongées']], restore: 'Restaurer' },
        },
      ],
      desktop: [
        {
          id: 'price',
          eyebrow: 'Achat unique',
          title: 'Payez une fois, c’est à vous',
          text: 'Benthic Desktop s’achète une seule fois, sans abonnement, et s’installe sur Windows, macOS et Linux.',
          art: { price: '29,99 $', note: 'US, une seule fois', checks: ['Aucun abonnement', 'Essai gratuit avec le carnet d’exemple', 'Sur autant d’ordinateurs que vous voulez'] },
        },
        {
          id: 'where',
          eyebrow: 'Votre carnet, où vous voulez',
          title: 'Votre carnet vous appartient',
          text: (/** @type {any} */ c) => `Enregistrez-le sur votre ordinateur, par exemple dans votre dossier Dropbox ou OneDrive, dans un dépôt git ou sur un serveur WebDAV. Il reste lisible par Subsurface, et ${c.formats} formats de carnet s’importent : vos années de plongée vous suivent.`,
          art: { places: [['Dropbox', 'Mon carnet.benthic'], ['OneDrive', 'Documents › Plongée'], ['Dépôt git', 'git.exemple.org/carnet'], ['Serveur WebDAV', 'dav.exemple.org']], formats: 'formats de carnet à importer, dont Subsurface, UDDF, FIT et CSV' },
        },
        {
          id: 'big',
          eyebrow: 'En grand',
          title: 'Chaque plongée, en grand',
          text: 'Le profil avec la température, les gaz, la ppO₂, le plafond de décompression et la saturation des tissus, à côté de la liste et de la carte, sur votre grand écran.',
        },
        {
          id: 'download',
          eyebrow: 'En Bluetooth',
          title: 'Téléchargez sur l’ordinateur',
          text: 'Connectez votre ordinateur de plongée en Bluetooth : vos plongées arrivent directement dans le carnet.',
          art: { rows: [['Perdix 2 · Bluetooth', 'Connecté · 12 nouvelles plongées'], ['Teric · Bluetooth', 'À proximité, prêt']], progress: 'Téléchargement · 8 sur 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Planificateur',
          title: 'Planifiez vos plongées techniques',
          text: 'Bühlmann ZH-L16C avec facteurs de gradient, paliers et plusieurs gaz, avec le profil et l’ardoise sous les yeux.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gaz de fond', 'Tx 18/45'], ['Déco', 'EAN50 · O₂'], ['Temps total', '58 min']] },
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
      gear: 'Die Wartungsübersicht: 1 überfällig, 1 in 60 Tagen, 9 aktuell, und die Wartung des Atemreglers Apeks XTX50 in 25 Tagen',
      species: 'Die Karte des Picasso-Drückerfischs: Foto, lateinischer Name, 5 Tauchgänge, zum ersten Mal 2022 gesehen',
      map: 'Eine Karte von West-Roatán mit Tauchplätzen und der Karte von Bear’s Den',
      photos: 'Sechs Fotos und Videos eines Tauchgangs',
      trips: 'Die Karte der Reise nach Bonaire: Titelbild, Zahlen, Karte der Tauchplätze und Fotos',
      sync: 'Dasselbe Logbuch auf Telefon, Tablet und Computer, synchronisiert',
      backup: 'Drei verschlüsselte Sicherungen, eine pro Tag',
      price: '$29.99 US einmalig, ohne Abo, für Windows, macOS und Linux',
      where: 'Ein Logbuch in Dropbox, OneDrive, einem Git-Repository oder auf einem WebDAV-Server, und die Zahl der Importformate',
      big: 'Das Profil eines Tauchgangs mit Temperatur, ppO₂, berechneter Ceiling und Gewebesättigung',
      download: 'Zwei Tauchcomputer per Bluetooth und ein laufender Download',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} Modelle von ${brands} Marken werden per Bluetooth heruntergeladen: Shearwater, Suunto, Mares, Scubapro, Cressi und viele mehr. Wechseln Sie den Computer, behalten Sie Ihr Logbuch.`,
          art: { line: (/** @type {number} */ brands) => `Modelle · ${brands} Marken · per Bluetooth`, more: (/** @type {number} */ n) => `und ${n} weitere…` },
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
          id: 'gear',
          eyebrow: 'Ausrüstung',
          title: 'Ihre Ausrüstung, nichts vergessen',
          text: 'Atemregler, Computer, Flaschen: Benthic zählt die Tauchgänge jedes Teils und erinnert Sie 30 Tage vor jeder Wartung.',
          art: { counts: [['1', 'überfällig'], ['1', 'in 60 Tagen'], ['9', 'aktuell']], late: ['AL80 gelb · Sichtprüfung', 'Fällig am 2026-11-05', '46 Tage überfällig', 'Überfällig'], next: ['Apeks XTX50 · Wartung', 'Alle 2 Jahre oder alle 50 Tauchgänge', 'In 25 Tagen', '25 von 50 Tauchgängen · fällig am 2027-01-15', 'Wartung eintragen'] },
        },
        {
          id: 'species',
          eyebrow: 'Arten',
          title: (/** @type {any} */ c) => `Mehr als ${c.species} Wasserarten, in Ihrem Logbuch`,
          text: 'Fische, Korallen, Nacktschnecken, Meeressäuger: Benthic kennt Tiere und Pflanzen der Meere und Süßgewässer der ganzen Welt. Jede Art hat ihre Karte, mit Foto und Beschreibung.',
          art: { name: 'Picasso-Drückerfisch', credit: 'Foto: Arpingstone, Wikimedia Commons · Name: WoRMS', stats: [['5', 'Tauchgänge'], ['2022', 'zum ersten Mal'], ['März 2022', 'zuletzt']] },
        },
        {
          id: 'map',
          eyebrow: 'Weltkarte',
          title: 'Die Tauchplätze aller Taucher',
          text: 'Finden Sie einen Tauchplatz, sehen Sie Tiefe und Bedingungen, und fügen Sie ihn mit einem Schritt Ihrem Logbuch hinzu.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · schwache Strömung · 312 notierte Tauchgänge', add: 'Hinzufügen', osm: '© OpenStreetMap-Mitwirkende' },
        },
        {
          id: 'photos',
          eyebrow: 'Fotos und Videos',
          title: 'Ihre Fotos, bei Ihren Tauchgängen',
          text: 'Hängen Sie Fotos und Videos an jeden Tauchgang. Sie begleiten Sie auf allen Geräten.',
          art: { dive: 'Nr. 298 · Palancar Gardens · 6 Fotos und Videos', alts: ['Riff vor Cozumel', 'Taucher im Blauwasser, Cozumel (Video)', 'Grüne Meeresschildkröte', 'Pracht-Krötenfisch', 'Echte Karettschildkröte', 'Grüne Muräne, Cozumel'], credit: 'Fotos, Wikimedia Commons:', pd: 'gemeinfrei' },
        },
        {
          id: 'trips',
          eyebrow: 'Reisen',
          title: 'Die ganze Reise an einem Ort',
          text: 'Tauchgänge, Tauchplätze, Fotos, Flugtickets und Buchungen: Jede Reise passt auf eine Karte, immer in Ihrer Tasche. Erleben Sie sie auf einen Blick wieder, finden Sie Ihre Unterlagen mit einem Tippen.',
          art: { stats: [['9', 'Tauchgänge'], ['7 h 48', 'unter Wasser'], ['31 m', 'am tiefsten']], cover: 'Titelbild der Reise nach Bonaire', map: 'Karte der 4 Tauchplätze der Reise', photos: 'Fotos der Reise' },
        },
        {
          id: 'sync',
          eyebrow: 'Synchronisierung',
          title: 'Dasselbe Logbuch auf allen Geräten',
          text: 'Notieren Sie einen Tauchgang auf dem Boot und finden Sie ihn auf Tablet und Computer wieder. Benthic synchronisiert alles, Fotos inklusive.',
          art: { devices: [['Tablet', 'Das Logbuch auf einem Tablet'], ['Computer', 'Das Logbuch in Benthic Desktop'], ['Telefon', 'Das Logbuch auf einem Telefon']], total: '1.287 Tauchgänge · 3.412 Fotos' },
        },
        {
          id: 'backup',
          eyebrow: 'Sicherung',
          title: 'Eine verschlüsselte Kopie, immer aktuell',
          text: 'Ihr Logbuch wird von selbst gesichert. Ein Fehler? Kehren Sie mit einem Schritt zu einer früheren Version zurück.',
          art: { copies: [['Heute, 09:12', 'Verschlüsselte Sicherung · 1.287 Tauchgänge'], ['Gestern, 21:40', 'Verschlüsselte Sicherung · 1.283 Tauchgänge'], ['15. Dezember', 'Verschlüsselte Sicherung · 1.279 Tauchgänge']], restore: 'Wiederherstellen' },
        },
      ],
      desktop: [
        {
          id: 'price',
          eyebrow: 'Einmalkauf',
          title: 'Einmal zahlen, für immer Ihres',
          text: 'Benthic Desktop kaufen Sie einmal, ohne Abo, und installieren es unter Windows, macOS und Linux.',
          art: { price: '$29.99', note: 'US, einmalig', checks: ['Kein Abo', 'Kostenlos testen mit dem Beispiel-Logbuch', 'Auf so vielen Computern, wie Sie wollen'] },
        },
        {
          id: 'where',
          eyebrow: 'Ihr Logbuch, wo Sie wollen',
          title: 'Ihr Logbuch gehört Ihnen',
          text: (/** @type {any} */ c) => `Speichern Sie es auf Ihrem Computer, zum Beispiel in Ihrem Dropbox- oder OneDrive-Ordner, in einem Git-Repository oder auf einem WebDAV-Server. Subsurface kann es weiter lesen, und ${c.formats} Logbuchformate lassen sich importieren: Ihre Taucherjahre kommen mit.`,
          art: { places: [['Dropbox', 'Mein Logbuch.benthic'], ['OneDrive', 'Dokumente › Tauchen'], ['Git-Repository', 'git.example.org/logbuch'], ['WebDAV-Server', 'dav.example.org']], formats: 'Logbuchformate zum Importieren, darunter Subsurface, UDDF, FIT und CSV' },
        },
        {
          id: 'big',
          eyebrow: 'Im Großformat',
          title: 'Jeder Tauchgang im Großformat',
          text: 'Das Profil mit Temperatur, Gasen, ppO₂, Deko-Ceiling und Gewebesättigung, neben der Liste und der Karte, auf Ihrem großen Bildschirm.',
        },
        {
          id: 'download',
          eyebrow: 'Per Bluetooth',
          title: 'Auf den Computer herunterladen',
          text: 'Verbinden Sie Ihren Tauchcomputer per Bluetooth: Ihre Tauchgänge kommen direkt ins Logbuch.',
          art: { rows: [['Perdix 2 · Bluetooth', 'Verbunden · 12 neue Tauchgänge'], ['Teric · Bluetooth', 'In der Nähe, bereit']], progress: 'Herunterladen · 8 von 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Planer',
          title: 'Planen Sie Ihre technischen Tauchgänge',
          text: 'Bühlmann ZH-L16C mit Gradientenfaktoren, Stopps und mehreren Gasen, mit Profil und Tafel vor Augen.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Grundgas', 'Tx 18/45'], ['Deko', 'EAN50 · O₂'], ['Gesamtzeit', '58 min']] },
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
      gear: 'El seguimiento de revisiones: 1 atrasada, 1 en 60 días, 9 al día, y la revisión del regulador Apeks XTX50 en 25 días',
      species: 'La ficha del pez ballesta Picasso: foto, nombre latino, 5 inmersiones, visto por primera vez en 2022',
      map: 'Un mapa del oeste de Roatán con sitios de buceo, y la ficha de Bear’s Den',
      photos: 'Seis fotos y vídeos de una inmersión',
      trips: 'La ficha del viaje a Bonaire: portada, cifras, mapa de los sitios y fotos',
      sync: 'El mismo diario en un teléfono, una tableta y un ordenador, sincronizados',
      backup: 'Tres copias cifradas, una al día',
      price: '$29.99 US un solo pago, sin suscripción, en Windows, macOS y Linux',
      where: 'Un diario en Dropbox, OneDrive, un repositorio git o un servidor WebDAV, y el número de formatos que se importan',
      big: 'El perfil de una inmersión con la temperatura, la ppO₂, el techo calculado y la saturación de los tejidos',
      download: 'Dos ordenadores de buceo por Bluetooth y una descarga en curso',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} modelos de ${brands} marcas se descargan por Bluetooth: Shearwater, Suunto, Mares, Scubapro, Cressi y muchos más. Cambia de ordenador, conserva tu diario.`,
          art: { line: (/** @type {number} */ brands) => `modelos · ${brands} marcas · por Bluetooth`, more: (/** @type {number} */ n) => `y ${n} más…` },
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
          id: 'gear',
          eyebrow: 'Equipo',
          title: 'Tu equipo, sin olvidar nada',
          text: 'Reguladores, ordenadores, botellas: Benthic cuenta las inmersiones de cada pieza y te avisa 30 días antes de cada revisión.',
          art: { counts: [['1', 'atrasada'], ['1', 'en 60 días'], ['9', 'al día']], late: ['AL80 amarilla · inspección visual', 'Prevista el 2026-11-05', '46 días de retraso', 'Atrasada'], next: ['Apeks XTX50 · revisión', 'Cada 2 años o cada 50 inmersiones', 'En 25 días', '25 de 50 inmersiones · vence el 2027-01-15', 'Anotar una revisión'] },
        },
        {
          id: 'species',
          eyebrow: 'Especies',
          title: (/** @type {any} */ c) => `Más de ${c.species} especies acuáticas, en tu diario`,
          text: 'Peces, corales, nudibranquios, mamíferos marinos: Benthic conoce la fauna y la flora de los mares y las aguas dulces de todo el mundo. Cada especie tiene su ficha, con foto y descripción.',
          art: { name: 'Pez ballesta Picasso', credit: 'Foto: Arpingstone, Wikimedia Commons · Nombre: WoRMS', stats: [['5', 'inmersiones'], ['2022', 'primera vez'], ['marzo de 2022', 'última vez']] },
        },
        {
          id: 'map',
          eyebrow: 'Mapa mundial',
          title: 'Los sitios anotados por todos los buceadores',
          text: 'Encuentra un sitio, consulta su profundidad y condiciones, y añádelo a tu diario en un paso.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · corriente débil · 312 inmersiones anotadas', add: 'Añadir', osm: '© colaboradores de OpenStreetMap' },
        },
        {
          id: 'photos',
          eyebrow: 'Fotos y vídeos',
          title: 'Tus fotos, con tus inmersiones',
          text: 'Adjunta tus fotos y vídeos a cada inmersión. Te acompañan en todos tus dispositivos.',
          art: { dive: 'N.º 298 · Palancar Gardens · 6 fotos y vídeos', alts: ['Arrecife de Cozumel', 'Buceador en el azul, Cozumel (vídeo)', 'Tortuga verde', 'Pez sapo espléndido', 'Tortuga carey', 'Morena verde, Cozumel'], credit: 'Fotos, Wikimedia Commons:', pd: 'dominio público' },
        },
        {
          id: 'trips',
          eyebrow: 'Viajes',
          title: 'Todo el viaje, en un solo lugar',
          text: 'Inmersiones, sitios, fotos, billetes de avión y reservas: cada viaje cabe en una sola ficha, siempre en tu bolsillo. Revívelo de un vistazo y encuentra tus documentos con un toque.',
          art: { stats: [['9', 'inmersiones'], ['7 h 48', 'bajo el agua'], ['31 m', 'máxima']], cover: 'Portada del viaje a Bonaire', map: 'Mapa de los 4 sitios del viaje', photos: 'Fotos del viaje' },
        },
        {
          id: 'sync',
          eyebrow: 'Sincronización',
          title: 'El mismo diario en todos tus dispositivos',
          text: 'Anota una inmersión en el barco y encuéntrala en tu tableta y tu ordenador. Benthic lo sincroniza todo, fotos incluidas.',
          art: { devices: [['Tableta', 'El diario en una tableta'], ['Ordenador', 'El diario en Benthic Desktop'], ['Teléfono', 'El diario en un teléfono']], total: '1287 inmersiones · 3412 fotos' },
        },
        {
          id: 'backup',
          eyebrow: 'Copia de seguridad',
          title: 'Una copia cifrada, siempre al día',
          text: 'Tu diario se guarda solo. ¿Un error? Vuelve a una versión anterior en un paso.',
          art: { copies: [['Hoy, 9:12', 'Copia cifrada · 1287 inmersiones'], ['Ayer, 21:40', 'Copia cifrada · 1283 inmersiones'], ['15 de diciembre', 'Copia cifrada · 1279 inmersiones']], restore: 'Restaurar' },
        },
      ],
      desktop: [
        {
          id: 'price',
          eyebrow: 'Pago único',
          title: 'Paga una vez, es tuyo',
          text: 'Benthic Desktop se compra una sola vez, sin suscripción, y se instala en Windows, macOS y Linux.',
          art: { price: '$29.99', note: 'US, un solo pago', checks: ['Sin suscripción', 'Prueba gratis con el diario de ejemplo', 'En todos los ordenadores que quieras'] },
        },
        {
          id: 'where',
          eyebrow: 'Tu diario, donde quieras',
          title: 'Tu diario te pertenece',
          text: (/** @type {any} */ c) => `Guárdalo en tu ordenador, por ejemplo en tu carpeta de Dropbox u OneDrive, en un repositorio git o en un servidor WebDAV. Subsurface lo sigue pudiendo leer, y se importan ${c.formats} formatos de diario: tus años de buceo te acompañan.`,
          art: { places: [['Dropbox', 'Mi diario.benthic'], ['OneDrive', 'Documentos › Buceo'], ['Repositorio git', 'git.ejemplo.org/diario'], ['Servidor WebDAV', 'dav.ejemplo.org']], formats: 'formatos de diario que se importan, entre ellos Subsurface, UDDF, FIT y CSV' },
        },
        {
          id: 'big',
          eyebrow: 'En grande',
          title: 'Cada inmersión, en grande',
          text: 'El perfil con la temperatura, los gases, la ppO₂, el techo de descompresión y la saturación de los tejidos, junto a la lista y el mapa, en tu pantalla grande.',
        },
        {
          id: 'download',
          eyebrow: 'Por Bluetooth',
          title: 'Descarga en el ordenador',
          text: 'Conecta tu ordenador de buceo por Bluetooth: tus inmersiones llegan directamente al diario.',
          art: { rows: [['Perdix 2 · Bluetooth', 'Conectado · 12 inmersiones nuevas'], ['Teric · Bluetooth', 'Cerca, listo']], progress: 'Descargando · 8 de 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Planificador',
          title: 'Planifica tus inmersiones técnicas',
          text: 'Bühlmann ZH-L16C con factores de gradiente, paradas y varios gases, con el perfil y la pizarra a la vista.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gas de fondo', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Tiempo total', '58 min']] },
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
      gear: 'メンテナンスの一覧：期限切れ1件、60日以内1件、最新9件、Apeks XTX50 レギュレーターのメンテナンスは25日後',
      species: 'ムラサメモンガラのページ：写真、学名、ダイブ5本、初めて見たのは2022年',
      map: 'ダイブサイトのあるロアタン島西部の地図と、Bear’s Den のカード',
      photos: 'ダイブの写真と動画6点',
      trips: 'ボネール島トリップのページ：カバー写真、数字、サイトの地図、写真',
      sync: 'スマートフォン、タブレット、コンピューターで同期された同じログブック',
      backup: '1日1回の暗号化バックアップ3件',
      price: '買い切り$29.99 US、サブスクなし、Windows、macOS、Linux 対応',
      where: 'Dropbox、OneDrive、git リポジトリ、WebDAV サーバー上のログブックと、インポートできる形式の数',
      big: '水温、ppO₂、計算シーリング、組織の飽和度を表示したダイブのプロファイル',
      download: 'Bluetooth で接続した2台のダイブコンピューターと、進行中のダウンロード',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${brands}ブランドの${models}機種を、Bluetooth でダウンロードできます。Shearwater、Suunto、Mares、Scubapro、Cressi など。ダイブコンピューターを買い替えても、ログブックはそのまま使えます。`,
          art: { line: (/** @type {number} */ brands) => `機種 · ${brands}ブランド · Bluetooth`, more: (/** @type {number} */ n) => `ほか${n}件…` },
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
          id: 'gear',
          eyebrow: '器材',
          title: '器材の管理を、うっかりなく',
          text: 'レギュレーター、ダイブコンピューター、タンク。Benthic は器材ごとのダイブ数を数え、メンテナンスの30日前にお知らせします。',
          art: { counts: [['1', '期限切れ'], ['1', '60日以内'], ['9', '最新']], late: ['黄色の AL80 · 外観検査', '予定日 2026-11-05', '46日超過', '期限切れ'], next: ['Apeks XTX50 · メンテナンス', '2年ごとまたは50本ごと', '25日後', '50本中25本 · 期限 2027-01-15', 'メンテナンスを記録'] },
        },
        {
          id: 'species',
          eyebrow: '生物',
          title: (/** @type {any} */ c) => `${c.species}種以上の水生生物を、ログブックに`,
          text: '魚、サンゴ、ウミウシ、海の哺乳類。Benthic は世界中の海と淡水の動植物を知っています。どの種にも写真と説明つきのページがあります。',
          art: { name: 'ムラサメモンガラ', credit: '写真：Arpingstone、Wikimedia Commons · 名前：WoRMS', stats: [['5', 'ダイブ'], ['2022', '初めて'], ['2022年3月', '最後']] },
        },
        {
          id: 'map',
          eyebrow: '世界地図',
          title: 'ダイバーが記録したダイブサイト',
          text: 'ダイブサイトを探して、水深と条件を確認し、ワンステップで自分のログブックに追加できます。',
          art: { site: 'Bear’s Den · ロアタン', line: '24 m · 弱い流れ · 312本のダイブが記録済み', add: '追加', osm: '© OpenStreetMap contributors' },
        },
        {
          id: 'photos',
          eyebrow: '写真と動画',
          title: '写真を、ダイブといっしょに',
          text: '写真と動画をダイブごとに添付できます。すべての端末で、いつでも見られます。',
          art: { dive: 'No.298 · Palancar Gardens · 写真と動画6点', alts: ['コスメルのサンゴ礁', '青い海のダイバー、コスメル（動画）', 'アオウミガメ', 'スプレンディッド・トードフィッシュ', 'タイマイ', 'グリーンモレイ、コスメル'], credit: '写真（Wikimedia Commons）：', pd: 'パブリックドメイン' },
        },
        {
          id: 'trips',
          eyebrow: 'トリップ',
          title: 'トリップのすべてを、1か所に',
          text: 'ダイブ、サイト、写真、航空券、予約。どのトリップも1枚のページにまとまり、いつもポケットの中に。ひと目で振り返り、書類もすぐに見つかります。',
          art: { stats: [['9', 'ダイブ'], ['7 h 48', '水中'], ['31 m', '最大水深']], cover: 'ボネール島トリップのカバー写真', map: 'トリップの4サイトの地図', photos: 'トリップの写真' },
        },
        {
          id: 'sync',
          eyebrow: '同期',
          title: 'すべての端末で同じログブック',
          text: 'ボートの上でダイブを記録すれば、タブレットとコンピューターにも反映されます。Benthic は写真を含むすべてを同期します。',
          art: { devices: [['タブレット', 'タブレットのログブック'], ['パソコン', 'Benthic Desktop のログブック'], ['スマートフォン', 'スマートフォンのログブック']], total: '1,287本のダイブ · 写真3,412枚' },
        },
        {
          id: 'backup',
          eyebrow: 'バックアップ',
          title: '暗号化されたコピーを、いつも最新に',
          text: 'ログブックは自動でバックアップされます。間違えても、ワンステップで以前のバージョンに戻せます。',
          art: { copies: [['今日 9:12', '暗号化バックアップ · 1,287本のダイブ'], ['昨日 21:40', '暗号化バックアップ · 1,283本のダイブ'], ['12月15日', '暗号化バックアップ · 1,279本のダイブ']], restore: '復元' },
        },
      ],
      desktop: [
        {
          id: 'price',
          eyebrow: '買い切り',
          title: '一度払えば、ずっとあなたのもの',
          text: 'Benthic Desktop は一度の購入で、サブスクなし。Windows、macOS、Linux にインストールできます。',
          art: { price: '$29.99', note: 'US、買い切り', checks: ['サブスクなし', 'サンプルのログブックで無料で試せる', '好きなだけのコンピューターで使える'] },
        },
        {
          id: 'where',
          eyebrow: 'ログブックは好きな場所に',
          title: 'ログブックはあなたのもの',
          text: (/** @type {any} */ c) => `コンピューターの Dropbox や OneDrive のフォルダー、git リポジトリ、WebDAV サーバーに保存できます。Subsurface でも読み込め、${c.formats}種類のログブック形式をインポートできます。何年分ものダイブがそのままついてきます。`,
          art: { places: [['Dropbox', 'My logbook.benthic'], ['OneDrive', 'ドキュメント › ダイビング'], ['git リポジトリ', 'git.example.org/logbook'], ['WebDAV サーバー', 'dav.example.org']], formats: '種類のログブック形式をインポート（Subsurface、UDDF、FIT、CSV など）' },
        },
        {
          id: 'big',
          eyebrow: '大画面で',
          title: 'どのダイブも、大きな画面で',
          text: '水温、ガス、ppO₂、減圧シーリング、組織の飽和度を表示したプロファイルを、リストと地図の横に大きく表示します。',
        },
        {
          id: 'download',
          eyebrow: 'Bluetooth で',
          title: 'コンピューターにダウンロード',
          text: 'ダイブコンピューターを Bluetooth でつなぐと、ダイブがそのままログブックに入ります。',
          art: { rows: [['Perdix 2 · Bluetooth', '接続済み · 新しいダイブ12本'], ['Teric · Bluetooth', '近くにあり、準備完了']], progress: 'ダウンロード中 · 8/12' },
        },
        {
          id: 'planner',
          eyebrow: 'プランナー',
          title: 'テクニカルダイブを計画',
          text: 'グラディエントファクター付きの Bühlmann ZH-L16C、減圧停止、複数のガス。プロファイルとスレートを見ながら計画できます。',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['ボトムガス', 'Tx 18/45'], ['減圧', 'EAN50 · O₂'], ['合計時間', '58 min']] },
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
      gear: 'Il riepilogo delle revisioni: 1 in ritardo, 1 entro 60 giorni, 9 in regola, e la revisione dell’erogatore Apeks XTX50 tra 25 giorni',
      species: 'La scheda del pesce balestra Picasso: foto, nome latino, 5 immersioni, visto per la prima volta nel 2022',
      map: 'Una mappa di Roatán ovest con i siti di immersione, e la scheda di Bear’s Den',
      photos: 'Sei foto e video di un’immersione',
      trips: 'La scheda del viaggio a Bonaire: copertina, cifre, mappa dei siti e foto',
      sync: 'Lo stesso logbook su un telefono, un tablet e un computer, sincronizzati',
      backup: 'Tre backup cifrati, uno al giorno',
      price: '$29.99 US una volta sola, senza abbonamento, su Windows, macOS e Linux',
      where: 'Un logbook su Dropbox, OneDrive, un repository git o un server WebDAV, e il numero di formati da importare',
      big: 'Il profilo di un’immersione con temperatura, ppO₂, ceiling calcolato e saturazione dei tessuti',
      download: 'Due computer subacquei via Bluetooth e un download in corso',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${models} modelli di ${brands} marche si scaricano via Bluetooth: Shearwater, Suunto, Mares, Scubapro, Cressi e molti altri. Cambi computer, tieni il tuo logbook.`,
          art: { line: (/** @type {number} */ brands) => `modelli · ${brands} marche · via Bluetooth`, more: (/** @type {number} */ n) => `e altri ${n}…` },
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
          id: 'gear',
          eyebrow: 'Attrezzatura',
          title: 'La tua attrezzatura, senza dimenticare nulla',
          text: 'Erogatori, computer, bombole: Benthic conta le immersioni di ogni pezzo e ti avvisa 30 giorni prima di ogni revisione.',
          art: { counts: [['1', 'in ritardo'], ['1', 'entro 60 giorni'], ['9', 'in regola']], late: ['AL80 gialla · ispezione visiva', 'Prevista il 2026-11-05', 'In ritardo di 46 giorni', 'In ritardo'], next: ['Apeks XTX50 · revisione', 'Ogni 2 anni o ogni 50 immersioni', 'Tra 25 giorni', '25 immersioni su 50 · scadenza 2027-01-15', 'Registra una revisione'] },
        },
        {
          id: 'species',
          eyebrow: 'Specie',
          title: (/** @type {any} */ c) => `Più di ${c.species} specie acquatiche, nel tuo logbook`,
          text: 'Pesci, coralli, nudibranchi, mammiferi marini: Benthic conosce la fauna e la flora dei mari e delle acque dolci di tutto il mondo. Ogni specie ha la sua scheda, con foto e descrizione.',
          art: { name: 'Pesce balestra Picasso', credit: 'Foto: Arpingstone, Wikimedia Commons · Nome: WoRMS', stats: [['5', 'immersioni'], ['2022', 'prima volta'], ['marzo 2022', 'ultima volta']] },
        },
        {
          id: 'map',
          eyebrow: 'Mappa mondiale',
          title: 'I siti annotati da tutti i subacquei',
          text: 'Trova un sito, guarda profondità e condizioni, e aggiungilo al tuo logbook in un passo.',
          art: { site: 'Bear’s Den · Roatán', line: '24 m · corrente debole · 312 immersioni annotate', add: 'Aggiungi', osm: '© contributori di OpenStreetMap' },
        },
        {
          id: 'photos',
          eyebrow: 'Foto e video',
          title: 'Le tue foto, con le tue immersioni',
          text: 'Allega foto e video a ogni immersione. Ti seguono su tutti i tuoi dispositivi.',
          art: { dive: 'N. 298 · Palancar Gardens · 6 foto e video', alts: ['Barriera di Cozumel', 'Subacqueo nel blu, Cozumel (video)', 'Tartaruga verde', 'Pesce rospo splendido', 'Tartaruga embricata', 'Murena verde, Cozumel'], credit: 'Foto, Wikimedia Commons:', pd: 'pubblico dominio' },
        },
        {
          id: 'trips',
          eyebrow: 'Viaggi',
          title: 'Tutto il viaggio, in un unico posto',
          text: 'Immersioni, siti, foto, biglietti aerei e prenotazioni: ogni viaggio sta in una sola scheda, sempre in tasca. Rivivilo a colpo d’occhio, ritrova i tuoi documenti con un tocco.',
          art: { stats: [['9', 'immersioni'], ['7 h 48', 'sott’acqua'], ['31 m', 'massima']], cover: 'Copertina del viaggio a Bonaire', map: 'Mappa dei 4 siti del viaggio', photos: 'Foto del viaggio' },
        },
        {
          id: 'sync',
          eyebrow: 'Sincronizzazione',
          title: 'Lo stesso logbook su tutti i tuoi dispositivi',
          text: 'Annota un’immersione in barca e ritrovala sul tuo tablet e sul tuo computer. Benthic sincronizza tutto, foto incluse.',
          art: { devices: [['Tablet', 'Il logbook su un tablet'], ['Computer', 'Il logbook in Benthic Desktop'], ['Telefono', 'Il logbook su un telefono']], total: '1287 immersioni · 3412 foto' },
        },
        {
          id: 'backup',
          eyebrow: 'Backup',
          title: 'Una copia cifrata, sempre aggiornata',
          text: 'Il tuo logbook si salva da solo. Un errore? Torni a una versione precedente in un passo.',
          art: { copies: [['Oggi, 9:12', 'Copia cifrata · 1287 immersioni'], ['Ieri, 21:40', 'Copia cifrata · 1283 immersioni'], ['15 dicembre', 'Copia cifrata · 1279 immersioni']], restore: 'Ripristina' },
        },
      ],
      desktop: [
        {
          id: 'price',
          eyebrow: 'Acquisto unico',
          title: 'Paghi una volta, ed è tuo',
          text: 'Benthic Desktop si compra una volta sola, senza abbonamento, e si installa su Windows, macOS e Linux.',
          art: { price: '$29.99', note: 'US, una volta sola', checks: ['Nessun abbonamento', 'Prova gratuita con il logbook di esempio', 'Su tutti i computer che vuoi'] },
        },
        {
          id: 'where',
          eyebrow: 'Il tuo logbook, dove vuoi',
          title: 'Il tuo logbook ti appartiene',
          text: (/** @type {any} */ c) => `Salvalo sul tuo computer, per esempio nella cartella di Dropbox o OneDrive, in un repository git o su un server WebDAV. Subsurface può ancora leggerlo, e si importano ${c.formats} formati di logbook: i tuoi anni di immersioni ti seguono.`,
          art: { places: [['Dropbox', 'Il mio logbook.benthic'], ['OneDrive', 'Documenti › Immersioni'], ['Repository git', 'git.esempio.org/logbook'], ['Server WebDAV', 'dav.esempio.org']], formats: 'formati di logbook da importare, tra cui Subsurface, UDDF, FIT e CSV' },
        },
        {
          id: 'big',
          eyebrow: 'In grande',
          title: 'Ogni immersione, in grande',
          text: 'Il profilo con temperatura, gas, ppO₂, ceiling di decompressione e saturazione dei tessuti, accanto all’elenco e alla mappa, sul tuo schermo grande.',
        },
        {
          id: 'download',
          eyebrow: 'Via Bluetooth',
          title: 'Scarica sul computer',
          text: 'Collega il tuo computer subacqueo via Bluetooth: le tue immersioni arrivano direttamente nel logbook.',
          art: { rows: [['Perdix 2 · Bluetooth', 'Collegato · 12 nuove immersioni'], ['Teric · Bluetooth', 'Vicino, pronto']], progress: 'Download in corso · 8 di 12' },
        },
        {
          id: 'planner',
          eyebrow: 'Pianificatore',
          title: 'Pianifica le tue immersioni tecniche',
          text: 'Bühlmann ZH-L16C con fattori di gradiente, soste e più gas, con il profilo e la lavagna sempre in vista.',
          art: { bottom: '40 m · 25 min · Trimix 18/45', rows: [['Gas di fondo', 'Tx 18/45'], ['Deco', 'EAN50 · O₂'], ['Tempo totale', '58 min']] },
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
      gear: '정비 현황: 기한 지남 1개, 60일 이내 1개, 최신 9개, Apeks XTX50 레귤레이터 정비는 25일 후',
      species: '피카소트리거피시 카드: 사진, 학명, 다이빙 5회, 2022년에 처음 봄',
      map: '다이빙 사이트가 있는 로아탄 서부 지도와 Bear’s Den 카드',
      photos: '다이빙 한 번의 사진과 동영상 6개',
      trips: '보네르 여행 카드: 표지, 숫자, 사이트 지도, 사진',
      sync: '휴대폰, 태블릿, 컴퓨터에서 동기화된 같은 로그북',
      backup: '하루 한 번 만든 암호화 백업 3개',
      price: '한 번만 결제 $29.99 US, 구독 없음, Windows, macOS, Linux',
      where: 'Dropbox, OneDrive, git 저장소, WebDAV 서버의 로그북과 가져올 수 있는 형식 수',
      big: '수온, ppO₂, 계산된 실링, 조직 포화도가 보이는 다이빙 프로파일',
      download: 'Bluetooth로 연결한 다이브 컴퓨터 2대와 진행 중인 내려받기',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${brands}개 브랜드의 ${models}개 모델을 Bluetooth로 내려받아요. Shearwater, Suunto, Mares, Scubapro, Cressi 등이 있어요. 컴퓨터를 바꿔도 로그북은 그대로예요.`,
          art: { line: (/** @type {number} */ brands) => `모델 · ${brands}개 브랜드 · Bluetooth`, more: (/** @type {number} */ n) => `외 ${n}개…` },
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
          id: 'gear',
          eyebrow: '장비',
          title: '내 장비, 빠뜨림 없이',
          text: '레귤레이터, 컴퓨터, 탱크까지 Benthic이 장비별 다이빙 횟수를 세고 정비 30일 전에 알려 줘요.',
          art: { counts: [['1', '기한 지남'], ['1', '60일 이내'], ['9', '최신']], late: ['노란색 AL80 · 육안 검사', '예정일 2026-11-05', '46일 지남', '기한 지남'], next: ['Apeks XTX50 · 정비', '2년마다 또는 다이빙 50회마다', '25일 후', '다이빙 50회 중 25회 · 기한 2027-01-15', '정비 기록'] },
        },
        {
          id: 'species',
          eyebrow: '생물',
          title: (/** @type {any} */ c) => `${c.species}종이 넘는 수중 생물을 내 로그북에`,
          text: '물고기, 산호, 갯민숭달팽이, 해양 포유류까지. Benthic은 전 세계 바다와 민물의 동식물을 알고 있어요. 종마다 사진과 설명이 있는 카드가 있어요.',
          art: { name: '피카소트리거피시', credit: '사진: Arpingstone, Wikimedia Commons · 이름: WoRMS', stats: [['5', '다이빙'], ['2022', '처음'], ['2022년 3월', '마지막']] },
        },
        {
          id: 'map',
          eyebrow: '세계 지도',
          title: '모든 다이버가 기록한 사이트',
          text: '사이트를 찾아 수심과 환경을 확인하고, 한 번에 내 로그북에 추가하세요.',
          art: { site: 'Bear’s Den · 로아탄', line: '24 m · 약한 조류 · 기록된 다이빙 312회', add: '추가', osm: '© OpenStreetMap 기여자' },
        },
        {
          id: 'photos',
          eyebrow: '사진 및 동영상',
          title: '다이빙과 함께 보는 사진',
          text: '다이빙마다 사진과 동영상을 붙이세요. 모든 기기에서 함께해요.',
          art: { dive: 'No. 298 · Palancar Gardens · 사진 및 동영상 6개', alts: ['코수멜 산호초', '파란 바다 속 다이버, 코수멜 (동영상)', '푸른바다거북', '스플렌디드 토드피시', '매부리바다거북', '그린 모레이, 코수멜'], credit: '사진, Wikimedia Commons:', pd: '퍼블릭 도메인' },
        },
        {
          id: 'trips',
          eyebrow: '여행',
          title: '여행 전체를 한곳에',
          text: '다이빙, 사이트, 사진, 항공권과 예약까지. 여행마다 카드 한 장에 담겨 늘 주머니 속에 있어요. 한눈에 다시 보고, 서류도 한 번에 찾으세요.',
          art: { stats: [['9', '다이빙'], ['7 h 48', '수중'], ['31 m', '최대 수심']], cover: '보네르 여행 표지', map: '여행의 사이트 4곳 지도', photos: '여행 사진' },
        },
        {
          id: 'sync',
          eyebrow: '동기화',
          title: '모든 기기에서 같은 로그북',
          text: '배에서 다이빙을 기록하면 태블릿과 컴퓨터에서 바로 찾을 수 있어요. Benthic이 사진을 포함해 모든 것을 동기화해요.',
          art: { devices: [['태블릿', '태블릿의 로그북'], ['컴퓨터', 'Benthic Desktop의 로그북'], ['휴대폰', '휴대폰의 로그북']], total: '다이빙 1,287회 · 사진 3,412장' },
        },
        {
          id: 'backup',
          eyebrow: '백업',
          title: '늘 최신인 암호화 사본',
          text: '로그북이 알아서 백업돼요. 실수했나요? 한 번에 이전 버전으로 되돌리세요.',
          art: { copies: [['오늘 오전 9:12', '암호화 백업 · 다이빙 1,287회'], ['어제 오후 9:40', '암호화 백업 · 다이빙 1,283회'], ['12월 15일', '암호화 백업 · 다이빙 1,279회']], restore: '복원' },
        },
      ],
      desktop: [
        {
          id: 'price',
          eyebrow: '한 번 구매',
          title: '한 번 결제하면 내 것',
          text: 'Benthic Desktop은 구독 없이 한 번만 구매하고, Windows, macOS, Linux에 설치할 수 있어요.',
          art: { price: '$29.99', note: 'US, 한 번만 결제', checks: ['구독 없음', '예시 로그북으로 무료 체험', '원하는 만큼 많은 컴퓨터에서'] },
        },
        {
          id: 'where',
          eyebrow: '원하는 곳에 있는 내 로그북',
          title: '로그북은 내 것',
          text: (/** @type {any} */ c) => `컴퓨터의 Dropbox나 OneDrive 폴더, git 저장소, WebDAV 서버에 저장하세요. Subsurface에서도 계속 읽을 수 있고, 로그북 형식 ${c.formats}가지를 가져올 수 있어요. 오랜 다이빙 기록이 그대로 따라와요.`,
          art: { places: [['Dropbox', '내 로그북.benthic'], ['OneDrive', '문서 › 다이빙'], ['git 저장소', 'git.example.org/logbook'], ['WebDAV 서버', 'dav.example.org']], formats: '가지 로그북 형식 가져오기 (Subsurface, UDDF, FIT, CSV 등)' },
        },
        {
          id: 'big',
          eyebrow: '큰 화면',
          title: '모든 다이빙을 큰 화면으로',
          text: '수온, 가스, ppO₂, 감압 실링, 조직 포화도가 보이는 프로파일을 목록과 지도 옆에 큰 화면으로 보여 줘요.',
        },
        {
          id: 'download',
          eyebrow: 'Bluetooth로',
          title: '컴퓨터에서 내려받기',
          text: '다이브 컴퓨터를 Bluetooth로 연결하세요. 다이빙이 곧바로 로그북에 들어와요.',
          art: { rows: [['Perdix 2 · Bluetooth', '연결됨 · 새 다이빙 12회'], ['Teric · Bluetooth', '근처에 있음, 준비됨']], progress: '내려받는 중 · 12회 중 8회' },
        },
        {
          id: 'planner',
          eyebrow: '플래너',
          title: '테크니컬 다이빙 계획하기',
          text: '그래디언트 팩터를 쓰는 Bühlmann ZH-L16C, 감압 정지, 여러 가스를 프로파일과 슬레이트를 보면서 계획하세요.',
          art: { bottom: '40 m · 25분 · 트라이믹스 18/45', rows: [['바닥 가스', 'Tx 18/45'], ['감압', 'EAN50 · O₂'], ['총 시간', '58분']] },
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
      gear: '保养概览：1项逾期、1项60天内到期、9项正常，Apeks XTX50调节器25天后保养',
      species: '叉斑锉鳞鲀的信息页：照片、学名、5次潜水、2022年首次看到',
      map: '罗阿坦岛西部的潜点地图，以及Bear’s Den的卡片',
      photos: '一次潜水的6张照片和视频',
      trips: '博奈尔岛旅行的信息页：封面、数据、潜点地图和照片',
      sync: '手机、平板和电脑上同步的同一份日志',
      backup: '三份加密备份，每天一份',
      price: '一次性$29.99 US，无需订阅，支持Windows、macOS和Linux',
      where: '保存在Dropbox、OneDrive、git仓库或WebDAV服务器上的日志，以及可导入的格式数量',
      big: '显示水温、ppO₂、计算上限和组织饱和度的潜水剖面',
      download: '两台通过蓝牙连接的潜水电脑表，以及正在进行的下载',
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
          text: (/** @type {number} */ models, /** @type {number} */ brands) => `${brands}个品牌的${models}款机型可通过蓝牙下载：Shearwater、Suunto、Mares、Scubapro、Cressi等。换潜水电脑表，日志不变。`,
          art: { line: (/** @type {number} */ brands) => `款机型 · ${brands}个品牌 · 蓝牙`, more: (/** @type {number} */ n) => `还有${n}个……` },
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
          id: 'gear',
          eyebrow: '装备',
          title: '你的装备，一样不落',
          text: '调节器、潜水电脑表、气瓶：Benthic统计每件装备的潜水次数，并在每次保养前30天提醒你。',
          art: { counts: [['1', '逾期'], ['1', '60天内'], ['9', '正常']], late: ['黄色AL80 · 目视检查', '应于2026-11-05', '逾期46天', '逾期'], next: ['Apeks XTX50 · 保养', '每2年或每50次潜水', '25天后', '50次中已潜25次 · 到期2027-01-15', '记录保养'] },
        },
        {
          id: 'species',
          eyebrow: '物种',
          title: (/** @type {any} */ c) => `超过${c.species}种水生生物，尽在你的日志`,
          text: '鱼类、珊瑚、海蛞蝓、海洋哺乳动物：Benthic了解全球海洋和淡水中的动植物。每个物种都有带照片和介绍的信息页。',
          art: { name: '叉斑锉鳞鲀', credit: '照片：Arpingstone，Wikimedia Commons · 名称：WoRMS', stats: [['5', '次潜水'], ['2022', '首次'], ['2022年3月', '最近']] },
        },
        {
          id: 'map',
          eyebrow: '世界地图',
          title: '所有潜水员记录的潜点',
          text: '找到一个潜点，查看它的深度和条件，一步添加到你的日志。',
          art: { site: 'Bear’s Den · 罗阿坦岛', line: '24 m · 水流较弱 · 已记录312次潜水', add: '添加', osm: '© OpenStreetMap 贡献者' },
        },
        {
          id: 'photos',
          eyebrow: '照片和视频',
          title: '你的照片，与潜水在一起',
          text: '把照片和视频附加到每次潜水上。它们会跟随你出现在所有设备上。',
          art: { dive: '第298次 · Palancar Gardens · 6张照片和视频', alts: ['科苏梅尔的珊瑚礁', '蓝水中的潜水员，科苏梅尔（视频）', '绿海龟', '华丽蟾鱼', '玳瑁', '绿裸胸鳝，科苏梅尔'], credit: '照片，Wikimedia Commons：', pd: '公有领域' },
        },
        {
          id: 'trips',
          eyebrow: '旅行',
          title: '整趟旅行，集中在一处',
          text: '潜水、潜点、照片、机票和预订：每趟旅行都在一页上，随时放在口袋里。一眼回顾，一点就找到你的文件。',
          art: { stats: [['9', '次潜水'], ['7 h 48', '水下时间'], ['31 m', '最大深度']], cover: '博奈尔岛旅行的封面', map: '旅行中4个潜点的地图', photos: '旅行照片' },
        },
        {
          id: 'sync',
          eyebrow: '同步',
          title: '所有设备上都是同一份日志',
          text: '在船上记下一次潜水，到平板和电脑上就能看到。Benthic 同步所有内容，包括照片。',
          art: { devices: [['平板', '平板上的日志'], ['电脑', 'Benthic Desktop 中的日志'], ['手机', '手机上的日志']], total: '1287次潜水 · 3412张照片' },
        },
        {
          id: 'backup',
          eyebrow: '备份',
          title: '一份加密副本，始终最新',
          text: '日志会自动备份。出错了？一步回到较早的版本。',
          art: { copies: [['今天 9:12', '加密备份 · 1287次潜水'], ['昨天 21:40', '加密备份 · 1283次潜水'], ['12月15日', '加密备份 · 1279次潜水']], restore: '恢复' },
        },
      ],
      desktop: [
        {
          id: 'price',
          eyebrow: '一次性购买',
          title: '付一次，永久归你',
          text: 'Benthic Desktop只需购买一次，无需订阅，可安装在Windows、macOS和Linux上。',
          art: { price: '$29.99', note: 'US，一次性付费', checks: ['无需订阅', '用示例日志免费试用', '想装多少台电脑都可以'] },
        },
        {
          id: 'where',
          eyebrow: '日志保存在你想要的位置',
          title: '你的日志属于你',
          text: (/** @type {any} */ c) => `保存在你的电脑上，例如Dropbox或OneDrive文件夹、git仓库或WebDAV服务器。Subsurface仍可读取，还可导入${c.formats}种日志格式：你多年的潜水记录都能带过来。`,
          art: { places: [['Dropbox', '我的日志.benthic'], ['OneDrive', '文档 › 潜水'], ['git仓库', 'git.example.org/logbook'], ['WebDAV服务器', 'dav.example.org']], formats: '种可导入的日志格式，包括Subsurface、UDDF、FIT和CSV' },
        },
        {
          id: 'big',
          eyebrow: '大屏幕',
          title: '每次潜水，都在大屏幕上',
          text: '剖面显示水温、气体、ppO₂、减压上限和组织饱和度，与列表和地图并排，显示在你的大屏幕上。',
        },
        {
          id: 'download',
          eyebrow: '通过蓝牙',
          title: '在电脑上下载',
          text: '通过蓝牙连接潜水电脑表：你的潜水直接进入日志。',
          art: { rows: [['Perdix 2 · 蓝牙', '已连接 · 12次新潜水'], ['Teric · 蓝牙', '在附近，已就绪']], progress: '正在下载 · 第8次，共12次' },
        },
        {
          id: 'planner',
          eyebrow: '计划器',
          title: '计划你的技术潜水',
          text: '带梯度因子的Bühlmann ZH-L16C、减压停留和多种气体，剖面和潜水板就在眼前。',
          art: { bottom: '40 m · 25分钟 · Trimix 18/45', rows: [['底气', 'Tx 18/45'], ['减压气', 'EAN50 · O₂'], ['总时间', '58分钟']] },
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
  bluetooth: 'M7 7l10 10-5 5V2l5 5L7 17',
  sync: 'M20 12a8 8 0 0 1-14 5.3 M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M6 21v-4h4',
};

/** A white card row: an optional leading piece, a title and its line, an optional trailing piece. */
const row = (/** @type {string} */ title, /** @type {string} */ sub, lead = '', trail = '') =>
  `<div class="bc-feature-art--card bc-feature-art--row">${lead}<span class="bc-feature-art--lines"><span class="bc-feature-art--title">${title}</span><span class="bc-feature-art--sub">${sub}</span></span>${trail}</div>`;
const iconBox = (/** @type {string} */ d) => `<span class="bc-feature-art--icon">${icon(d)}</span>`;
const chips = (/** @type {string[]} */ names, /** @type {string} */ more) =>
  `<div class="bc-feature-art--chips">${names.map((n) => `<span class="bc-feature-art--chip">${n}</span>`).join('')}<span class="bc-feature-art--more">${more}</span></div>`;
const big = (/** @type {string|number} */ n, /** @type {string} */ line) =>
  `<div class="bc-feature-art--card bc-feature-art--count"><span class="bc-feature-art--number">${n}</span><span class="bc-feature-art--sub">${line}</span></div>`;
/** Figures side by side, each a value over its label (the gear counters, the species card, the trip). @param {string[][]} list @param {string} cls */
const figures = (list, cls) => `<span class="${cls}">${list.map(([v, l]) => `<span class="bc-feature-art--figure"><span class="bc-feature-art--value">${v}</span><span class="bc-feature-art--sub">${l}</span></span>`).join('')}</span>`;

/** The small profile of a downloaded dive, as the app's list draws it. @param {string} d @param {string} id */
const thumb = (d, id) =>
  `<svg class="bc-feature-art--thumb" width="48" height="36" viewBox="0 0 56 40" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="bc-feature-art--water-top"/><stop offset="1" class="bc-feature-art--water-bottom"/></linearGradient></defs><path d="${d} L56 0 Z" fill="url(#${id})"/><path class="bc-feature-art--thumb-line" d="${d}"/></svg>`;

/** The planner's profile and its table: the home page's and Benthic Desktop's « Planner » slides. */
const planner = (/** @type {any} */ a) =>
  `<svg class="bc-feature-art--plot" viewBox="0 0 440 170" aria-hidden="true"><rect class="bc-feature-art--plot-bg" width="440" height="170" rx="12"/><path class="bc-feature-art--plan-area" d="M20 20 L60 130 L250 130 L270 100 L300 100 L310 80 L340 80 L350 60 L390 60 L400 20 Z"/><path class="bc-feature-art--plan-line" d="M20 20 L60 130 L250 130 L270 100 L300 100 L310 80 L340 80 L350 60 L390 60 L400 20"/><text x="262" y="118">9 m · 2 min</text><text x="312" y="74">6 m · 4 min</text><text x="352" y="54">3 m · 9 min</text><text x="70" y="150">${a.bottom}</text></svg>
<div class="bc-feature-art--card bc-feature-art--table">${a.rows.map(([k, v]) => `<div class="bc-feature-art--table-row"><span>${k}</span><span class="bc-feature-art--sub">${v}</span></div>`).join('')}</div>`;

/**
 * The pictures of the carousels, in site/images (task 2026-12-28-688), copied by build.mjs to /assets/images:
 * - `profile`: Benthic Desktop's « Chaque plongée, en grand » slide, the profile of the dive « Rockport Wall » in the
 *   desktop app with its Température, Gaz, ppO₂, Plafond calculé and Tissus layers on, one per language, made by
 *   site/screenshots/capture.mjs --only dive (the profile's card, at `widths`);
 * - `roatan`, `bonaire`: the app's OpenFreeMap map of western Roatán (« Carte mondiale ») and of the Bonaire trip's four
 *   sites (« Voyages »), labels in the language, made by site/screenshots/maps.mjs;
 * - the photos, the same in every language (`PHOTOS`, `TRIP_PHOTOS`, `SPECIES_PHOTO`).
 */
export const PROFILE_SHOT = { widths: [480, 960] };
export const MAP_SHOTS = { roatan: { width: 480, height: 250, widths: [480, 960] }, bonaire: { width: 234, height: 144, widths: [234, 468] } };
/** The six photos of the « Photos et vidéos » slide (docs/mockups/site-photos/README.md): file, author, licence (`pd`: public domain). */
export const PHOTOS = [
  ['photo-cozumel.webp', 'Matthew T Rader', 'CC BY-SA 4.0'],
  ['photo-plongeur-cozumel.webp', 'Matthewselig2019', 'CC0'],
  ['photo-tortue-verte.webp', 'P. Lindgren', 'CC BY-SA 3.0'],
  ['photo-poisson-crapaud.webp', 'Laban712', 'pd'],
  ['photo-tortue-imbriquee.webp', 'magicOlf', 'CC BY-SA 2.0'],
  ['photo-murene-verte.webp', 'P. Lindgren', 'CC BY-SA 3.0'],
];
/** The Bonaire trip's cover and three of its photos (Christian Rémillard, docs/mockups/app-store/README.md). */
export const TRIP_PHOTOS = ['trip-bonaire-cover.webp', 'trip-bonaire-1.webp', 'trip-bonaire-2.webp', 'trip-bonaire-3.webp'];
/** Baliste picasso's photo (Arpingstone, Wikimedia Commons, public domain). */
export const SPECIES_PHOTO = 'species-baliste-picasso.webp';
/** The « Synchro » slide's pictures of the app: the desktop picture of the hero, the tablet's and the phone's (capture.mjs). */
export const SYNC_SHOTS = { phone: [160, 320] };

/** Every file of site/images the carousels show in a language. @param {string} lang */
export function carouselImages(lang) {
  return [
    ...PROFILE_SHOT.widths.map((w) => `profile-${lang}-${w}.webp`),
    ...Object.entries(MAP_SHOTS).flatMap(([name, m]) => m.widths.map((w) => `${name}-${lang}-${w}.webp`)),
    ...SYNC_SHOTS.phone.map((w) => `phone-${lang}-${w}.webp`),
  ];
}
/** The pictures shared by every language. */
export const SHARED_IMAGES = [...PHOTOS.map(([f]) => f), ...TRIP_PHOTOS, SPECIES_PHOTO];

const img = (/** @type {string} */ file, /** @type {string} */ alt, cls = '', extra = '') =>
  `<img class="bc-feature-art--img${cls ? ` ${cls}` : ''}" src="/assets/images/${file}" alt="${alt}" loading="lazy" decoding="async"${extra}>`;
/** A picture made per language at several widths. @param {string} name @param {string} lang @param {number[]} widths @param {string} sizes @param {string} alt @param {string} [cls] */
const shotOf = (name, lang, widths, sizes, alt, cls = '') => {
  const src = (/** @type {number} */ w) => `/assets/images/${name}-${lang}-${w}.webp`;
  return `<img class="bc-feature-art--img${cls ? ` ${cls}` : ''}" src="${src(widths[widths.length - 1])}" srcset="${widths.map((w) => `${src(w)} ${w}w`).join(', ')}" sizes="${sizes}" alt="${alt}" loading="lazy" decoding="async">`;
};

/** The markers of the world map over western Roatán, as the mock-up places them on its 480 × 250 picture: clusters, a dot, the site selected. */
const CLUSTERS = [[115, 20, 14], [13, 57, 6], [65, 105, 11], [25, 223, 8], [289, 203, 9], [433, 121, 23], [369, 173, 5]];

/**
 * The illustration of a slide, from its words.
 * @param {string} id @param {any} a the slide's `art` @param {{ models: number, brands: number, formats: number, page: string, lang: string }} n
 */
function art(id, a, n) {
  const pct = (/** @type {number} */ v, /** @type {number} */ of) => `${((v / of) * 100).toFixed(2)}%`;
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
    case 'gear':
      // After the iPad « Entretien » screen (docs/mockups/site-btplus-carrousel-1.dc.html): the counters, the overdue row, the next service.
      return `<div class="bc-feature-art--card bc-feature-art--counters">${a.counts.map((/** @type {string[]} */ [v, l], /** @type {number} */ i) => `<span class="bc-feature-art--figure"><span class="bc-feature-art--value${i ? '' : ' bc-feature-art--late'}">${v}</span><span class="bc-feature-art--sub">${l}</span></span>`).join('')}</div>
<div class="bc-feature-art--card bc-feature-art--row bc-feature-art--tight"><span class="bc-feature-art--lines"><span class="bc-feature-art--title">${a.late[0]}</span><span class="bc-feature-art--sub">${a.late[1]} · <strong class="bc-feature-art--late">${a.late[2]}</strong></span></span><span class="bc-feature-art--tag">${a.late[3]}</span></div>
<div class="bc-feature-art--card bc-feature-art--service"><span class="bc-feature-art--service-head"><span class="bc-feature-art--lines"><strong class="bc-feature-art--name">${a.next[0]}</strong><span class="bc-feature-art--sub">${a.next[1]}</span></span><strong class="bc-feature-art--due">${a.next[2]}</strong></span><span class="bc-feature-art--meter"><span class="bc-feature-art--meter-fill"></span></span><span class="bc-feature-art--service-foot"><span class="bc-feature-art--sub">${a.next[3]}</span><span class="bc-feature-art--action bc-feature-art--filled">${a.next[4]}</span></span></div>`;
    case 'species':
      return `<div class="bc-feature-art--species">${img(SPECIES_PHOTO, a.name, 'bc-feature-art--species-photo')}<div class="bc-feature-art--species-card"><span class="bc-feature-art--lines"><span class="bc-feature-art--species-name">${a.name}</span><em class="bc-feature-art--latin">Rhinecanthus aculeatus</em><span class="bc-feature-art--credit">${a.credit}</span></span>${figures(a.stats, 'bc-feature-art--species-figures')}</div></div>`;
    case 'map': {
      const m = MAP_SHOTS.roatan;
      const marker = (/** @type {number[]} */ [x, y, count]) => `<span class="bc-feature-art--cluster" style="left: ${pct(x, m.width)}; top: ${pct(y, m.height)}">${count}</span>`;
      return `<div class="bc-feature-art--map">${shotOf('roatan', n.lang, m.widths, '(max-width: 560px) calc(100vw - 80px), 480px', '', 'bc-feature-art--map-picture')}${CLUSTERS.map(marker).join('')}<span class="bc-feature-art--dot" style="left: ${pct(55, m.width)}; top: ${pct(155, m.height)}"></span><span class="bc-feature-art--dot bc-feature-art--selected" style="left: ${pct(48, m.width)}; top: ${pct(197, m.height)}"></span><span class="bc-feature-art--osm">${a.osm}</span></div>
${row(a.site, a.line, '', `<span class="bc-feature-art--action bc-feature-art--filled">${a.add}</span>`)}`;
    }
    case 'photos': {
      const licence = (/** @type {string} */ l) => (l === 'pd' ? a.pd : l);
      return `<div class="bc-feature-art--caption">${a.dive}</div>
<div class="bc-feature-art--photos">${PHOTOS.map(([file], i) => `<span class="bc-feature-art--photo">${img(file, a.alts[i])}${i === 1 ? '<span class="bc-feature-art--play"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span>' : ''}</span>`).join('')}</div>
<div class="bc-feature-art--credit">${a.credit} ${PHOTOS.map(([, author, l]) => `${author} (${licence(l)})`).join(' · ')}</div>`;
    }
    case 'trips': {
      const m = MAP_SHOTS.bonaire;
      const [cover, ...photos] = TRIP_PHOTOS;
      return `<div class="bc-feature-art--trip"><div class="bc-feature-art--trip-column">${img(cover, a.cover, 'bc-feature-art--trip-cover')}<div class="bc-feature-art--card bc-feature-art--trip-figures">${a.stats.map((/** @type {string[]} */ [v, l]) => `<span class="bc-feature-art--figure"><span class="bc-feature-art--value">${v}</span><span class="bc-feature-art--sub">${l}</span></span>`).join('')}</div></div><div class="bc-feature-art--trip-column">${shotOf('bonaire', n.lang, m.widths, '(max-width: 560px) calc(50vw - 46px), 234px', a.map, 'bc-feature-art--trip-map')}<div class="bc-feature-art--trip-photos">${photos.map((f, i) => img(f, i ? '' : a.photos)).join('')}</div></div></div>`;
    }
    case 'sync': {
      // After App Store iPad screenshot 9 (docs/mockups/site-btplus-carrousel-2.dc.html): the computer, the tablet and the
      // phone on the blue background, dotted lines to the sync badge. Every size is a multiple of --bc-sync-unit.
      const [[, tabletAlt], [, desktopAlt], [, phoneAlt]] = a.devices;
      const src = (/** @type {string} */ file, /** @type {number[]} */ widths) => `src="/assets/images/${file}-${n.lang}-${widths[widths.length - 1]}.webp" srcset="${widths.map((w) => `/assets/images/${file}-${n.lang}-${w}.webp ${w}w`).join(', ')}"`;
      return `<div class="bc-feature-art--stage"><svg class="bc-feature-art--links" viewBox="0 0 480 252" aria-hidden="true"><path d="M240 186 V202"/><path d="M168 236 Q196 232 219 226"/><path d="M261 224 Q330 200 392 168"/></svg>
<div class="bc-feature-art--monitor"><div class="bc-feature-art--screen bc-feature-art--screen-desktop"><img class="bc-feature-art--screen-shot" ${src('desktop', [600])} sizes="256px" alt="${desktopAlt}" loading="lazy" decoding="async"></div><div class="bc-feature-art--stand"></div><div class="bc-feature-art--base"></div></div>
<div class="bc-feature-art--screen bc-feature-art--screen-tablet"><img class="bc-feature-art--screen-shot" ${src('tablet', [700])} sizes="172px" alt="${tabletAlt}" loading="lazy" decoding="async"></div>
<div class="bc-feature-art--screen bc-feature-art--screen-phone"><img class="bc-feature-art--screen-shot" ${src('phone', SYNC_SHOTS.phone)} sizes="88px" alt="${phoneAlt}" loading="lazy" decoding="async"></div>
<span class="bc-feature-art--sync">${icon(ICONS.sync)}</span></div>
<div class="bc-feature-art--foot">${a.total}</div>`;
    }
    case 'backup':
      return a.copies
        .map((/** @type {string[]} */ [when, line], /** @type {number} */ i) => row(when, line, iconBox(SHIELD), i === 1 ? `<span class="bc-feature-art--action">${a.restore}</span>` : ''))
        .join('\n');
    case 'price':
      return `<div class="bc-feature-art--card bc-feature-art--price"><div class="bc-feature-art--price-line"><span class="bc-feature-art--amount">${a.price}</span><span class="bc-feature-art--price-note">${a.note}</span></div><div class="bc-feature-art--checks">${a.checks.map((/** @type {string} */ c) => `<span class="bc-feature-art--check-line">${CHECK}${c}</span>`).join('')}</div></div>
<div class="bc-feature-art--systems">${['Windows', 'macOS', 'Linux'].map((s) => `<span class="bc-feature-art--chip">${s}</span>`).join('')}</div>`;
    case 'big':
      return shotOf('profile', n.lang, PROFILE_SHOT.widths, '(max-width: 560px) calc(100vw - 80px), 480px', '', 'bc-feature-art--shot');
    case 'where':
      return `${a.places.map((/** @type {string[]} */ [name, line], /** @type {number} */ i) => row(name, line, iconBox([ICONS.dropbox, ICONS.cloud, ICONS.git, ICONS.globe][i]))).join('\n')}
<div class="bc-feature-art--formats"><span class="bc-feature-art--formats-count">${n.formats}</span>${a.formats}</div>`;
    case 'download':
      return `${a.rows.map((/** @type {string[]} */ [title, line]) => row(title, line, iconBox(ICONS.bluetooth))).join('\n')}
<div class="bc-feature-art--card bc-feature-art--progress"><div class="bc-feature-art--title">${a.progress}</div><div class="bc-feature-art--bar"><div class="bc-feature-art--bar-fill"></div></div></div>`;
    default:
      throw new Error(`no illustration for the slide ${id}`);
  }
}

/** The locale of each site language, for numbers. */
const LOCALES = { en: 'en-US', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN' };

const ARROWS = {
  prev: '<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
};

/**
 * One feature carousel (one component for the three pages). Without JavaScript the slides scroll sideways; the script
 * (CAROUSEL_SCRIPT) moves them with the arrows, the dots and ← →, and follows a swipe.
 * @param {any} t the language's FEATURE_TEXTS, typeset
 * @param {'home'|'compare'|'desktop'} page
 * @param {{ models: number, brands: number, formats: number, species: number, lang: string }} counts
 */
export function carousel(t, page, counts) {
  const slides = t.slides[page];
  const n = { ...counts, page };
  const total = slides.length;
  // The figures a slide's words take: the formats, the species of the catalogue (written as the language writes numbers).
  const figures = { formats: counts.formats, species: counts.species.toLocaleString(LOCALES[counts.lang] ?? counts.lang) };
  const words = (/** @type {any} */ v) => (typeof v === 'function' ? v(figures) : v);
  const slide = (/** @type {any} */ s, /** @type {number} */ i) => {
    const text = s.id === 'computers' ? s.text(counts.models, counts.brands) : words(s.text);
    s = { ...s, title: words(s.title) };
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
