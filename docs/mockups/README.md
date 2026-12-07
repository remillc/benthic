# Mock-ups (source)

Copies of every board of the design canvas on claude.ai ([online](https://claude.ai/artifact/Jpuj8pGER3xz8n383JvYep), private), for the coding agent, refreshed on 6 November 2026 (latest: account buttons, conditions, Sites, trip). They are the HTML source of the boards: read them for structure, texts, sizes and colours. They need the canvas runtime to render, so they do not display correctly when opened alone. UI texts are in French, the reference language.

When a mock-up disagrees with `docs/system-design.md` or `docs/ui-specification.md`, those documents win. Some older boards predate later decisions (for example, the bottom bar was replaced by the side menu on phones, and the full dive detail is `detail3-*`); follow the specification and the tasks in `docs/agent-inbox.md`.

| File | Board |
| --- | --- |
| `Main.dc.html` | iPhone, Carnet |
| `ios-telechargement.dc.html` | iPhone, Téléchargement en cours |
| `ios-saisie.dc.html` | iPhone, Saisie rapide sur le bateau |
| `ios-stats-tableau.dc.html` | Statistiques · iPhone |
| `ios-stats.dc.html` | Statistiques, résultat filtré · iPhone |
| `ios-filtre.dc.html` | iPhone, Filtre libre |
| `ios-accueil.dc.html` | iPhone, Premier lancement |
| `ios-sites.dc.html` | iPhone, Sites (carte hors ligne) |
| `ios-outils.dc.html` | iPhone, Outils et calculateur de gaz |
| `ios-planificateur.dc.html` | iPhone, Planificateur (résultat réel du cœur Subsurface) |
| `ios-edition.dc.html` | iPhone, Modifier une plongée recycleur |
| `ios-reglages.dc.html` | iPhone, Réglages |
| `ios-etat-vide.dc.html` | iPhone, État : carnet vide |
| `ios-etat-echec.dc.html` | iPhone, État : téléchargement échoué |
| `ios-etat-horsligne.dc.html` | iPhone, État : hors ligne, modifications en attente |
| `ios-etat-conflit.dc.html` | iPhone, État : conflit de synchronisation |
| `ios-compte-import.dc.html` | iPhone, Nouveau compte : reprendre un carnet (divelogs.de) |
| `tablette-carnet.dc.html` | iPad, Carnet, liste et détail |
| `tablette-stats.dc.html` | iPad, Statistiques précompilées |
| `tablette-sites.dc.html` | iPad, Sites et carte |
| `tablette-outils.dc.html` | iPad, Outils : planificateur et calculateur de gaz |
| `tablette-edition.dc.html` | iPad, Modifier une plongée (feuille) |
| `tablette-reglages.dc.html` | iPad, Réglages |
| `android-carnet.dc.html` | Téléphone Android, Carnet |
| `android-carnet-menu.dc.html` | Téléphone Android, Carnet, menu ⋮ ouvert (Filtrer, Renuméroter les plongées) |
| `android-stats.dc.html` | Téléphone Android, Statistiques précompilées |
| `android-stats-plongees.dc.html` | Téléphone Android, Statistiques, plongées d’une ligne |
| `android-accueil.dc.html` | Téléphone Android, Premier lancement (remplacée par android-accueil-c, retirée du canevas) |
| `android-accueil-c.dc.html` | Téléphone Android, Premier lancement (retenue) |
| `android-sites.dc.html` | Téléphone Android, Sites (carte hors ligne) |
| `android-outils.dc.html` | Téléphone Android, Outils et calculateur de gaz |
| `android-planificateur.dc.html` | Téléphone Android, Planificateur depuis une plongée du carnet |
| `android-planificateur-menu.dc.html` | Téléphone Android, Planificateur, menu ⋮ ouvert (Partager le plan, Réglages) |
| `android-planificateur-nouveau.dc.html` | Téléphone Android, Planificateur d'une nouvelle plongée (niveaux, gaz, conditions) |
| `android-plans.dc.html` | Téléphone Android, Plongées planifiées (liste) |
| `android-plans-menu.dc.html` | Téléphone Android, Plongées planifiées, menu d'un plan |
| `android-plans-vide.dc.html` | Téléphone Android, Plongées planifiées, liste vide |
| `reglages-planificateur-android.dc.html` | Téléphone Android, Réglages du planificateur (vitesses, paliers, gaz, réserve) |
| `android-edition.dc.html` | Téléphone Android, Modifier une plongée recycleur |
| `android-reglages.dc.html` | Téléphone Android, Réglages |
| `android-etat-vide.dc.html` | Téléphone Android, État : carnet vide |
| `android-etat-echec.dc.html` | Téléphone Android, État : téléchargement échoué |
| `android-etat-horsligne.dc.html` | Téléphone Android, État : hors ligne, modifications en attente |
| `android-etat-conflit.dc.html` | Téléphone Android, État : conflit de synchronisation |
| `android-compte-import.dc.html` | Téléphone Android, Nouveau compte : reprendre un carnet (divelogs.de) |
| `android-tablette-carnet.dc.html` | Tablette Android, Carnet, liste et détail |
| `android-tablette-stats.dc.html` | Tablette Android, Statistiques précompilées |
| `android-tablette-sites.dc.html` | Tablette Android, Sites et carte |
| `android-tablette-outils.dc.html` | Tablette Android, Outils : planificateur et calculateur de gaz |
| `android-tablette-edition.dc.html` | Tablette Android, Modifier une plongée |
| `android-tablette-reglages.dc.html` | Tablette Android, Réglages |
| `detail2-ios-menu.dc.html` | Détail, menu en haut à droite ouvert, iPhone |
| `detail2-android-menu.dc.html` | Détail, menu en haut à droite ouvert, Android |
| `partage-android.dc.html` | Téléphone Android, Partager : choix entre « Fiche PDF » et « Résumé et image » |
| `partage-pdf-fiche.dc.html` | Fiche PDF d’une plongée, format lettre |
| `detail3-ios.dc.html` | Détail complet, iPhone |
| `detail3-android.dc.html` | Détail complet, Android |
| `detail3-ios-sombre.dc.html` | Détail complet, iPhone, sombre |
| `detail3-android-sombre.dc.html` | Détail complet, Android, sombre |
| `appbar-tiroir-android.dc.html` | Barre du haut, menu latéral, Android |
| `appbar-tiroir-android-ouvert.dc.html` | Barre du haut, menu latéral, Android, ouvert |
| `appbar-tiroir-ios.dc.html` | Barre du haut, menu latéral, iPhone |
| `appbar-tiroir-ios-ouvert.dc.html` | Barre du haut, menu latéral, iPhone, ouvert |
| `compte-ios-connecte.dc.html` | Compte, iPhone, connecté |
| `compte-android-connecte.dc.html` | Compte, Android, connecté |
| `compte-ios-sans-compte.dc.html` | Compte, iPhone, sans compte |
| `compte-android-sans-compte.dc.html` | Compte, Android, sans compte |
| `appbar-tiroir-android-ouvert-manuel.dc.html` | Barre du haut, menu latéral, Android, ouvert, synchronisation manuelle |
| `compte-android-connecte-manuel.dc.html` | Compte, Android, synchronisation manuelle |
| `compte-android-deconnexion.dc.html` | Compte, Android, confirmation de déconnexion |
| `compte-android-suppression.dc.html` | Compte, Android, supprimer le compte |
| `compte-suppression-etape1-android.dc.html` | Supprimer le compte cloud, assistant, étape 1 sur 3 · Android |
| `compte-suppression-etape2-android.dc.html` | Supprimer le compte cloud, assistant, étape 2 sur 3 · Android |
| `compte-suppression-etape3-android.dc.html` | Supprimer le compte cloud, assistant, étape 3 sur 3 · Android |
| `compte-connexion-android.dc.html` | Se connecter · Android |
| `compte-connexion-encours-android.dc.html` | Se connecter, connexion en cours · Android |
| `compte-connexion-erreur-android.dc.html` | Se connecter, adresse ou mot de passe incorrect · Android |
| `compte-creation-android.dc.html` | Nouveau compte, étape 1 sur 2 · Android |
| `compte-code-android.dc.html` | Nouveau compte, code de confirmation · Android |
| `compte-code-erreur-android.dc.html` | Nouveau compte, code incorrect · Android |
| `compte-connexion-ios.dc.html` | Se connecter · iPhone |
| `compte-connexion-encours-ios.dc.html` | Se connecter, connexion en cours · iPhone |
| `compte-connexion-erreur-ios.dc.html` | Se connecter, adresse ou mot de passe incorrect · iPhone |
| `compte-creation-ios.dc.html` | Nouveau compte, étape 1 sur 2 · iPhone |
| `compte-code-ios.dc.html` | Nouveau compte, code de confirmation · iPhone |
| `compte-code-erreur-ios.dc.html` | Nouveau compte, code incorrect · iPhone |
| `compte-import-identifiants-android.dc.html` | Nouveau compte, étape 2, identifiants refusés · Android |
| `compte-import-identifiants-ios.dc.html` | Nouveau compte, étape 2, identifiants refusés · iPhone |
| `compte-import-encours-android.dc.html` | Nouveau compte, import en cours · Android |
| `compte-import-echec-android.dc.html` | Nouveau compte, import échoué · Android |
| `compte-import-encours-ios.dc.html` | Nouveau compte, import en cours · iPhone |
| `compte-import-echec-ios.dc.html` | Nouveau compte, import échoué · iPhone |
| `alarme-sombre-1.dc.html` | Couleurs alarme et en attente, sombre |
| `voyage-android.dc.html` | Voyage, Android |
| `sites-fiche-android.dc.html` | Sites, Android, fiche d'un site |
| `sites-edition-android.dc.html` | Sites, Android, nouveau site |
| `sites-sans-site-android.dc.html` | Sites, Android, plongées sans site |
| `sites-nettoyer-android.dc.html` | Sites, Android, nettoyer les sites |
| `reglages-choix-android.dc.html` | Réglages, choix d’une valeur · Android |
| `reglages-nombre-android.dc.html` | Réglages, choix d’un nombre · Android |
| `reglages-menu-android.dc.html` | Réglages, menu d’un ordinateur · Android |
| `reglages-bouteilles-android.dc.html` | Types de bouteilles · Android |
| `reglages-bouteille-choix-android.dc.html` | Téléphone Android, Réglages, choix de la bouteille par défaut |
| `reglages-secours-android.dc.html` | Téléphone Android, Réglages, bouteilles de secours (bailout) du recycleur |
| `reglages-bouteille-type-android.dc.html` | Téléphone Android, Nouveau type de bouteille |
| `reglages-bouteille-modifier-android.dc.html` | Téléphone Android, Modifier un type de bouteille |
| `reglages-vitesse-android.dc.html` | Réglages, vitesses · Android |
| `reglages-duree-android.dc.html` | Réglages, durée · Android |
| `reglages-coordonnees-android.dc.html` | Réglages, coordonnées GPS · Android |
| `logo-variante-trois.dc.html` | Logo · Trois vagues (retenu le 9 novembre 2026) |
| `palette-roles.dc.html` | Palette · rôles MD3 (retenue le 9 novembre 2026) |
| `logo-anneau-adaptatif.dc.html` | Logo · Hublot, ancien logo |
| `stats-annee-android.dc.html` | Statistiques, une année · Android |
| `stats-filtre-android.dc.html` | Statistiques, résultat filtré · Android |
| `stats-nouvelle-android.dc.html` | Nouvelle statistique · Android |
| `ios-stats-annee.dc.html` | Statistiques, une année · iPhone |
| `ios-stats-nouvelle.dc.html` | Nouvelle statistique · iPhone |
| `outils-desaturation-android.dc.html` | Désaturation · Android |
| `outils-desaturation-terminee-android.dc.html` | Désaturation, avion permis · Android |
| `sites-modifier-android.dc.html` | Modifier le site · Android |
| `police-source-android.dc.html` | Police du texte courant, Source Sans 3 (retenue) · Android |
| `outils-ead-mod-android.dc.html` | Outils, EAD et MOD · Android |
| `outils-meilleur-melange-android.dc.html` | Outils, meilleur mélange · Android |
| `outils-melangeur-nitrox-android.dc.html` | Outils, mélangeur de gaz, nitrox · Android |
| `outils-melangeur-android.dc.html` | Outils, mélangeur de gaz, trimix · Android |
| `apropos-android.dc.html` | À propos · Android |
| `apropos-bibliotheques-android.dc.html` | Téléphone Android, À propos › Bibliothèques libres (chaque ligne ouvre le site) |

Example values (decided on 8 November 2026): the mock-ups show depths in feet, pressures in psi and weights in pounds, volumes in cubic feet (cylinder sizes as gas capacity at the working pressure, SAC in cuft/min), with temperatures in °C, as with personalised units. Partial pressures (ppO₂, pN₂, pHe, setpoints) stay in bar, as in Subsurface. These are only examples: the app always follows the units chosen in Settings.
| `detail3-android-curseur.dc.html` | Téléphone Android, détail avec le profil touché : curseur et lecture du temps et de la profondeur |
| `carnet-selection-android.dc.html` | Téléphone Android, carnet en sélection multiple (dessiné d’après l’app) |
| `carnet-selection-menu-android.dc.html` | Téléphone Android, carnet en sélection multiple, menu ⋮ ouvert |
| `carnet-fusion-menu-android.dc.html` | Carnet, deux plongées qui se suivent, menu ouvert · Android |
| `carnet-fusion-android.dc.html` | Carnet, deux plongées fusionnées · Android |
| `carnet-modifier-ensemble-android.dc.html` | Modifier ensemble, trois plongées · Android |
| `android-tablette-carnet-selection-menu-paysage.dc.html` | 03 · Carnet, sélection, menu ⋮ · tablette Android, paysage |
| `android-tablette-modifier-ensemble-paysage.dc.html` | 03 · Modifier ensemble, trois plongées · tablette Android, paysage |
| `ios-carnet-selection-menu.dc.html` | Carnet, sélection, menu « … » · iPhone |
| `ios-carnet-fusion.dc.html` | Carnet, deux plongées fusionnées · iPhone |
| `ios-modifier-ensemble.dc.html` | Modifier ensemble, trois plongées · iPhone |
| `carnet-export-android.dc.html` | Téléphone Android, exporter les plongées cochées : choix du format |
| `compte-git-android.dc.html` | Téléphone Android, Compte en mode dépôt git (#11) |
| `git-config-android.dc.html` | Téléphone Android, Dépôt git : configuration, dépôt trouvé, branches lues |
| `git-jeton-aide-android.dc.html` | Téléphone Android, Créer un jeton d’accès (aide du dépôt git) |
| `git-config-erreur-android.dc.html` | Téléphone Android, Dépôt git : accès refusé |
| `git-config-adresse-android.dc.html` | Téléphone Android, Dépôt git : aucun dépôt à cette adresse |
| `android-tablette-compte-connexion-paysage.dc.html` | Tablette Android, Se connecter, paysage |
| `android-tablette-compte-connexion-portrait.dc.html` | Tablette Android, Se connecter, portrait |
| `android-tablette-compte-creation-paysage.dc.html` | Tablette Android, Nouveau compte, paysage |
| `android-tablette-compte-creation-portrait.dc.html` | Tablette Android, Nouveau compte, portrait |
| `android-tablette-depot-git-paysage.dc.html` | Tablette Android, Dépôt git, paysage |
| `android-tablette-depot-git-portrait.dc.html` | Tablette Android, Dépôt git, portrait |
| `android-tablette-premier-lancement-paysage.dc.html` | Tablette Android, Premier lancement, paysage |
| `android-tablette-premier-lancement-portrait.dc.html` | Tablette Android, Premier lancement, portrait |
| `android-tablette-accueil-portrait.dc.html` | Tablette Android, Carnet, accueil, portrait |
| `android-tablette-accueil-portrait-menu.dc.html` | Tablette Android, Carnet, accueil, menu ouvert, portrait |
| `sites-carte-plein-ecran-android.dc.html` | Sites, carte en plein écran · Android |
| `stats-carte-chaleur-plein-ecran-android.dc.html` | Statistiques, carte de chaleur en plein écran · Android |
| `contraste-eleve-echantillons.dc.html` | Contraste élevé · échantillons (to-do #75) |
| `sites-superposes-android.dc.html` | Sites, épingles superposées · Android |
| `saisie-bateau-android.dc.html` | Saisie sur le bateau · Android |
| `choisir-site-android.dc.html` | Choisir un site · Android |
| `bureau-demarrage.dc.html` | Écran de démarrage · bureau |
| `bureau-demarrage-actuel.dc.html` | Démarrage sans carnet · bureau (app actuelle, capture du 15 novembre 2026) |
| `bureau-carnet-profil-droite.dc.html` | Carnet · bureau (Windows, Linux) |
| `bureau-carnet-macos.dc.html` | Carnet · bureau macOS, barre de menus |
| `bureau-carnet-menu-contextuel.dc.html` | Carnet · bureau, deux plongées sélectionnées, menu au clic droit |
| `bureau-carnet-groupe.dc.html` | Carnet · bureau · copie du groupe |
| `bureau-sites.dc.html` | Sites · bureau (Windows, Linux) |
| `bureau-sites-groupe.dc.html` | Sites · bureau · copie du groupe |
| `bureau-sites-fiche.dc.html` | Sites · bureau, fiche d’un site |
| `bureau-sites-modifier.dc.html` | Sites · bureau, modifier un site sur place |
| `bureau-sites-modifier-pays.dc.html` | Sites · bureau, pays proposé pendant la saisie |
| `bureau-sites-recherche.dc.html` | Sites · bureau, recherche ouverte |
| `bureau-sites-superposes.dc.html` | Sites · bureau, épingles superposées |
| `bureau-sites-nouveau.dc.html` | Sites · bureau, nouveau site |
| `bureau-sites-sans-site.dc.html` | Sites · bureau, plongées sans site |
| `bureau-sites-sans-site-choisir.dc.html` | Sites · bureau, choisir un site pour une plongée |
| `bureau-sites-nettoyer.dc.html` | Sites · bureau, nettoyer les sites |
| `bureau-sites-nettoyer-fusion.dc.html` | Sites · bureau, sites fusionnés |
| `bureau-stats.dc.html` | Statistiques · bureau (Windows, Linux) |
| `bureau-stats-groupe.dc.html` | Statistiques · bureau · copie du groupe |
| `bureau-stats-profondeur.dc.html` | Statistiques · bureau, profondeur maximale |
| `bureau-stats-plongees.dc.html` | Statistiques · bureau, plongées d’une barre |
| `bureau-stats-carte-chaleur.dc.html` | Statistiques · bureau, carte de chaleur |
| `bureau-stats-filtre.dc.html` | Statistiques · bureau, filtrer |
| `bureau-stats-filtre-actif.dc.html` | Statistiques · bureau, filtre actif |
| `bureau-stats-nouvelle.dc.html` | Statistiques · bureau, nouvelle statistique |
| `bureau-outils.dc.html` | Outils, planificateur · bureau (Windows, Linux) |
| `bureau-outils-groupe.dc.html` | Outils · bureau · copie du groupe |
| `bureau-outils-desaturation.dc.html` | Outils · bureau, désaturation |
| `bureau-outils-ead-mod.dc.html` | Outils · bureau, EAD et MOD |
| `bureau-outils-meilleur-melange.dc.html` | Outils · bureau, meilleur mélange |
| `bureau-outils-melangeur.dc.html` | Outils · bureau, mélangeur de gaz |
| `bureau-reglages.dc.html` | Réglages · bureau (Windows, Linux), unités |
| `bureau-reglages-groupe.dc.html` | Réglages · bureau · copie du groupe |
| `bureau-reglages-affichage.dc.html` | Réglages · bureau, affichage |
| `bureau-reglages-carnet.dc.html` | Réglages · bureau, carnet |
| `bureau-compte.dc.html` | Compte · bureau, feuille du compte |
| `bureau-reglages-recherche.dc.html` | Réglages · bureau, recherche |
| `bureau-reglages-macos.dc.html` | Réglages · bureau macOS, fenêtre séparée |
| `bureau-carnet-edition-sur-place.dc.html` | Carnet · bureau, modification sur place |
| `bureau-carnet-colonnes.dc.html` | Carnet · bureau, déplacer une colonne |
| `bureau-carnet-exporter.dc.html` | Carnet · bureau, exporter des plongées |
| `bureau-carnets-selecteur.dc.html` | Carnet · bureau (Windows, Linux), choisir un carnet |
| `bureau-carnets-menu-fichier-macos.dc.html` | Carnet · bureau macOS, menu Fichier et carnets récents |
| `bureau-carnets-accueil.dc.html` | Bureau · aucun carnet ouvert |
| `bureau-nouveau-carnet-choix.dc.html` | Nouveau carnet, étape 1 : nom et où le garder · bureau |
| `bureau-nouveau-carnet-nuage.dc.html` | (étape 3, compte connecté) Nouveau carnet, étape 2 : dans votre nuage · bureau |
| `bureau-nouveau-carnet-nuage-fournisseur.dc.html` | Nouveau carnet, étape 2 : choisir le service · bureau |
| `bureau-nouveau-carnet-nuage-connexion.dc.html` | Nouveau carnet, étape 3 : se connecter · bureau |
| `bureau-nouveau-carnet-nuage-webdav.dc.html` | Nouveau carnet, étape 3 : serveur WebDAV ou Nextcloud · bureau |
| `bureau-nouveau-carnet-git.dc.html` | Nouveau carnet, étape 2 : dans un dépôt git · bureau |
| `bureau-nouveau-carnet-vide.dc.html` | Nouveau carnet créé, carnet vide · bureau |
| `logo-profil-claude.dc.html` | Logo · simple (icône de Claude VC) |
| `logo-fusion.dc.html` | Logo · fusion (proposition de Claude) |
| `logo-vagues-bulles.dc.html` | Logo · vagues et bulles (proposition de Claude, retirée du canevas) |
| `logo-simple-bulles.dc.html` | Logo · simple avec bulles (proposition de Claude, retirée du canevas) |
| `logo-simple-relief.dc.html` | Logo · simple en relief (proposition de Claude) |
| `bureau-carnet-vide-actuel.dc.html` | Carnet vide · bureau (app actuelle, capture du 15 novembre 2026) |
| `android-tablette-carnet-menu-paysage.dc.html` | Carnet, menu ⋮ ouvert, exporter le carnet · tablette Android, paysage |
| `android-tablette-carnet-exporter-paysage.dc.html` | Exporter le carnet, format .benthic · tablette Android, paysage |
| `android-tablette-profil-piece-nouvelle-type-paysage.dc.html` | Mon profil de plongeur, nouvelle pièce, étape 1 : type · tablette Android, paysage |
| `bureau-profil-piece-nouvelle-type.dc.html` | Mon profil de plongeur, nouvelle pièce, étape 1 : type · bureau |
| `profil-piece-nouvelle-recycleur-android.dc.html` | Mon profil de plongeur, nouvelle pièce, type Recycleur · Android |
| `bureau-carnets-rail-survol.dc.html` | Carnet · bureau (Windows, Linux), rail entre les volets survolé |
| `icone-fichier-benthic.dc.html` | Icône du fichier .benthic (30 novembre 2026) |
| `android-tablette-reglages-notifications-paysage.dc.html` | Réglages, Notifications · tablette Android, paysage |
| `tablette-reglages-notifications.dc.html` | Réglages, Notifications · iPad |
| `android-tablette-reglages-langue-paysage.dc.html` | Réglages, section langue · tablette Android, paysage (deux volets) |
| `android-tablette-reglages-unites-paysage.dc.html` | Réglages, section unites · tablette Android, paysage (deux volets) |
| `android-tablette-reglages-carnet-paysage.dc.html` | Réglages, section carnet · tablette Android, paysage (deux volets) |
| `android-tablette-reglages-equipement-paysage.dc.html` | Réglages, section equipement · tablette Android, paysage (deux volets) |
| `android-tablette-reglages-deco-paysage.dc.html` | Réglages, section deco · tablette Android, paysage (deux volets) |
| `android-tablette-reglages-gaz-paysage.dc.html` | Réglages, section gaz · tablette Android, paysage (deux volets) |
| `android-tablette-reglages-outils-paysage.dc.html` | Réglages, section outils · tablette Android, paysage (deux volets) |
| `android-tablette-reglages-ordinateurs-paysage.dc.html` | Réglages, section ordinateurs · tablette Android, paysage (deux volets) |
| `android-tablette-reglages-avance-paysage.dc.html` | Réglages, section avance · tablette Android, paysage (deux volets) |
| `android-tablette-lest-paysage.dc.html` | Réglages, lest · tablette Android, paysage |
| `android-tablette-lest-modifier-paysage.dc.html` | Réglages, lest-modifier · tablette Android, paysage |
| `btplus-conditions-android.dc.html` | Benthic+, conditions d’utilisation au premier démarrage, avec « Envoyer les rapports d’erreurs » · Android (tâche 528) |
