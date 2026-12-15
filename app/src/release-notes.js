// @ts-check
// The release notes: the one source of the app's « À propos › Nouveautés », of the site's pages « Quoi de neuf ? » and
// of TestFlight's « What to Test » (task 2026-12-14-600). Read it through lib/release-notes.js, never directly.
//
// Two entries only: the version of app/package.json, and `next`, the version being prepared (CHANGELOG.md,
// « [Unreleased] »), which nothing shows. At a release, `next` takes the version's number, the former entry is removed
// and an empty `next: []` is added (the older versions are in CHANGELOG.md).
//
// A group has a title and its lines; the order here is the order on the screen. A line is one change, in plain words
// for divers (docs/ui-writing.md, rule 10), in the four languages:
//   label     'new' (a new feature), 'improved' (another change) or 'fixed' (a bug fix). lib/release-notes.js sorts the
//             lines of a group in that order;
//   only      who the line is for, when it is not for everyone: 'desktop' (Benthic Bureau), 'mobile' (phone and tablet)
//             or 'plus' (Benthic+, shown on the site's Benthic+ page only). It filters; it is never shown.
// Write plain spaces: lib/release-notes.js makes those of « » and of the French punctuation non-breaking.

/** @typedef {{ fr: string, en: string, de: string, es: string }} Texts */
/** @typedef {Texts & { label: 'new'|'improved'|'fixed', only?: 'desktop'|'mobile'|'plus' }} Line */
/** @typedef {{ title: Texts, lines: Line[] }} Group */

const MOBILE = { fr: 'Téléphone et tablette', en: 'Phone and tablet', de: 'Smartphone und Tablet', es: 'Móvil y tableta' };
const DESKTOP = { fr: 'Bureau', en: 'Desktop', de: 'Desktop', es: 'Escritorio' };
const VERSIONS = { fr: 'Versions d’une plongée', en: 'Versions of a dive', de: 'Versionen eines Tauchgangs', es: 'Versiones de una inmersión' };
const EXPORTS = { fr: 'Exports', en: 'Exports', de: 'Exporte', es: 'Exportaciones' };
const ACCOUNT = { fr: 'Compte', en: 'Account', de: 'Konto', es: 'Cuenta' };
const OTHER = { fr: 'Divers', en: 'Other changes', de: 'Verschiedenes', es: 'Varios' };

/**
 * The Benthic+ page starts with what the subscription brings, as its mock-up draws it: these groups come first there, in
 * this order and under these titles; the others follow in the order of the version.
 * @type {Map<Texts, Texts>}
 */
export const PLUS_FIRST = new Map([
  [ACCOUNT, { fr: 'Compte et synchro', en: 'Account and sync', de: 'Konto und Synchronisierung', es: 'Cuenta y sincronización' }],
  [VERSIONS, VERSIONS],
]);

/** @type {Record<string, Group[]>} */
export const RELEASE_NOTES = {
  next: [
    {
      title: MOBILE,
      lines: [
        {
          label: 'new',
          only: 'mobile',
          fr: 'Android : si « Android System WebView » est trop ancien, l’app propose de le mettre à jour.',
          en: 'Android: if “Android System WebView” is too old, the app offers to update it.',
          de: 'Android: Ist „Android System WebView“ zu alt, bietet die App das Update an.',
          es: 'Android: si «Android System WebView» es demasiado antiguo, la app propone actualizarlo.',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Après « Se déconnecter » de Benthic+, votre carnet reste ouvert sur l’appareil, sans compte : vous le consultez et le modifiez, rien n’est envoyé.',
          en: 'After “Sign out” of Benthic+, your logbook stays open on the device, without an account: you view and edit it, nothing is sent.',
          de: 'Nach „Abmelden“ von Benthic+ bleibt dein Logbuch auf dem Gerät geöffnet, ohne Konto: Du kannst es ansehen und ändern, nichts wird gesendet.',
          es: 'Tras «Cerrar sesión» en Benthic+, tu diario sigue abierto en el dispositivo, sin cuenta: lo consultas y lo editas, y no se envía nada.',
        },
        {
          label: 'new',
          only: 'mobile',
          fr: 'Connexion à Benthic+ sans carnet sur le compte : l’app demande si vous conservez le carnet de l’appareil avant de l’envoyer.',
          en: 'Signing in to Benthic+ with no logbook on the account: the app asks whether you keep the device’s logbook before sending it.',
          de: 'Anmeldung bei Benthic+ ohne Logbuch im Konto: Die App fragt, ob Sie das Logbuch des Geräts behalten, bevor sie es sendet.',
          es: 'Inicio de sesión en Benthic+ sin diario en la cuenta: la app pregunta si conserva el diario del dispositivo antes de enviarlo.',
        },
        {
          label: 'new',
          only: 'mobile',
          fr: '« Quel carnet gardez-vous ? » : « Exporter ce carnet » sous chaque carnet en enregistre une copie à l’endroit choisi.',
          en: '“Which logbook do you keep?”: “Export this logbook” under each logbook saves a copy where you choose.',
          de: '„Welches Logbuch behalten Sie?“: „Dieses Logbuch exportieren“ unter jedem Logbuch speichert eine Kopie am gewählten Ort.',
          es: '«¿Qué diario conserva?»: «Exportar este diario» bajo cada diario guarda una copia donde elija.',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: '« Quel carnet gardez-vous ? » : garder le carnet du compte n’enregistre plus de fichier dans Téléchargements ou Fichiers.',
          en: '“Which logbook do you keep?”: keeping the account’s logbook no longer saves a file in Downloads or Files.',
          de: '„Welches Logbuch behalten Sie?“: Wer das Logbuch des Kontos behält, bekommt keine Datei mehr unter Downloads oder Dateien.',
          es: '«¿Qué diario conserva?»: conservar el diario de la cuenta ya no guarda un archivo en Descargas ni en Archivos.',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: '« Se déconnecter » : avec « Effacer aussi la copie de cet appareil » coché, le texte dit que la copie est effacée.',
          en: '“Sign out”: with “Also delete the copy on this device” checked, the text says the copy is deleted.',
          de: '„Abmelden“: Ist „Auch die Kopie auf diesem Gerät löschen“ angehakt, sagt der Text, dass die Kopie gelöscht wird.',
          es: '«Cerrar sesión»: con «Eliminar también la copia de este dispositivo» marcado, el texto dice que la copia se elimina.',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Petite tablette à l’horizontale : l’écran « Pour commencer » tient en entier, sans défiler.',
          en: 'Small tablet held sideways: the “Get started” screen fits without scrolling.',
          de: 'Kleines Tablet im Querformat: „Erste Schritte“ passt ganz auf den Bildschirm, ohne Scrollen.',
          es: 'Tableta pequeña en horizontal: la pantalla «Para empezar» cabe entera, sin desplazarse.',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Téléphone Android : la barre du bas (Carnet, Sites, Statistiques, Outils) s’affiche dès la première ouverture du carnet.',
          en: 'Android phone: the bottom bar (Logbook, Sites, Statistics, Tools) shows from the first time the logbook opens.',
          de: 'Android-Smartphone: Die untere Leiste (Logbuch, Tauchplätze, Statistik, Werkzeuge) erscheint schon beim ersten Öffnen des Logbuchs.',
          es: 'Móvil Android: la barra inferior (Diario, Sitios, Estadísticas, Herramientas) aparece desde la primera apertura del diario.',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Tablette à l’horizontale : la liste des plongées du Carnet est plus large.',
          en: 'Tablet held sideways: the dive list in Logbook is wider.',
          de: 'Tablet im Querformat: Die Tauchgangsliste im Logbuch ist breiter.',
          es: 'Tableta en horizontal: la lista de inmersiones del Diario es más ancha.',
        },
      ],
    },
    {
      title: DESKTOP,
      lines: [
        {
          label: 'new',
          only: 'desktop',
          fr: 'Benthic Bureau : enregistrez votre carnet dans un fichier, un dépôt git ou sur un serveur WebDAV.',
          en: 'Benthic Bureau: save your logbook in a file, a git repository or on a WebDAV server.',
          de: 'Benthic Bureau: Speichere dein Logbuch in einer Datei, einem Git-Repository oder auf einem WebDAV-Server.',
          es: 'Benthic Bureau: guarda tu diario en un archivo, un repositorio git o un servidor WebDAV.',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: 'Benthic Bureau : après un arrêt imprévu, l’app propose de récupérer les modifications non enregistrées.',
          en: 'Benthic Bureau: after an unexpected stop, the app offers to recover unsaved changes.',
          de: 'Benthic Bureau: Nach einem unerwarteten Abbruch bietet die App an, nicht gespeicherte Änderungen wiederherzustellen.',
          es: 'Benthic Bureau: tras un cierre inesperado, la app propone recuperar los cambios no guardados.',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: 'Benthic Bureau : si vous passez à Benthic+, l’app propose d’envoyer votre carnet à votre compte.',
          en: 'Benthic Bureau: if you switch to Benthic+, the app offers to send your logbook to your account.',
          de: 'Benthic Bureau: Wenn du zu Benthic+ wechselst, bietet die App an, dein Logbuch an dein Konto zu senden.',
          es: 'Benthic Bureau: si pasas a Benthic+, la app propone enviar tu diario a tu cuenta.',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: 'Benthic Bureau : après la connexion, choisissez « Nouveau carnet » ou « Ouvrir un carnet ».',
          en: 'Benthic Bureau: after signing in, choose “New logbook” or “Open a logbook”.',
          de: 'Benthic Bureau: Wähle nach der Anmeldung „Neues Logbuch“ oder „Logbuch öffnen“.',
          es: 'Benthic Bureau: tras iniciar sesión, elige «Nuevo diario» o «Abrir un diario».',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: 'Benthic Bureau : « Où trouver cette adresse ? » ouvre l’aide sur les serveurs WebDAV.',
          en: 'Benthic Bureau: “Where do I find this address?” opens the help about WebDAV servers.',
          de: 'Benthic Bureau: „Wo finde ich diese Adresse?“ öffnet die Hilfe zu WebDAV-Servern.',
          es: 'Benthic Bureau: «¿Dónde encuentro esta dirección?» abre la ayuda sobre los servidores WebDAV.',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: 'Benthic Bureau : « Sauvegarde et restauration » montre les versions d’un carnet gardé dans un dépôt git.',
          en: 'Benthic Bureau: “Backup and restore” shows the versions of a logbook kept in a git repository.',
          de: 'Benthic Bureau: „Sicherung und Wiederherstellung“ zeigt die Versionen eines Logbuchs in einem Git-Repository.',
          es: 'Benthic Bureau: «Copia de seguridad y restauración» muestra las versiones de un diario guardado en un repositorio git.',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: 'Windows et Linux : menus Fichier, Édition, Affichage, Plongée et Aide, avec leurs raccourcis clavier.',
          en: 'Windows and Linux: File, Edit, View, Dive and Help menus, with their keyboard shortcuts.',
          de: 'Windows und Linux: Menüs Datei, Bearbeiten, Ansicht, Tauchgang und Hilfe, mit Tastenkürzeln.',
          es: 'Windows y Linux: menús Archivo, Edición, Ver, Inmersión y Ayuda, con sus atajos de teclado.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Windows et Linux : les menus et le nom du carnet sont dans la barre de titre.',
          en: 'Windows and Linux: the menus and the logbook’s name are in the title bar.',
          de: 'Windows und Linux: Die Menüs und der Name des Logbuchs stehen in der Titelleiste.',
          es: 'Windows y Linux: los menús y el nombre del diario están en la barra de título.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Windows et Linux : « Réglages » est dans le menu Fichier.',
          en: 'Windows and Linux: “Settings” is in the File menu.',
          de: 'Windows und Linux: „Einstellungen“ steht im Menü Datei.',
          es: 'Windows y Linux: «Ajustes» está en el menú Archivo.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Sur Mac, la fenêtre n’a plus de barre de titre : ses trois boutons sont en haut à gauche de l’app.',
          en: 'On Mac, the window no longer has a title bar: its three buttons are at the top left of the app.',
          de: 'Auf dem Mac hat das Fenster keine Titelleiste mehr: Seine drei Knöpfe sitzen oben links in der App.',
          es: 'En Mac, la ventana ya no tiene barra de título: sus tres botones están arriba a la izquierda de la app.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Sur Mac, l’app s’appelle « Benthic », et non plus « Benthic Log ».',
          en: 'On Mac, the app is named “Benthic”, no longer “Benthic Log”.',
          de: 'Auf dem Mac heißt die App „Benthic“, nicht mehr „Benthic Log“.',
          es: 'En Mac, la app se llama «Benthic», ya no «Benthic Log».',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Les messages au bas de la fenêtre sont centrés.',
          en: 'The messages at the bottom of the window are centred.',
          de: 'Die Meldungen unten im Fenster sind zentriert.',
          es: 'Los mensajes de la parte inferior de la ventana están centrados.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Modifier un voyage : « Pays » se tape au clavier, et « Pays » et « Région » proposent des valeurs pendant la frappe.',
          en: 'Edit a trip: “Country” can be typed, and “Country” and “Region” suggest values as you type.',
          de: 'Reise bearbeiten: „Land“ lässt sich eintippen, und „Land“ und „Region“ schlagen beim Tippen Werte vor.',
          es: 'Editar un viaje: «País» se puede escribir, y «País» y «Región» proponen valores al escribir.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Sur Mac, le menu « Fenêtre » restait en partie dans la langue du système : il suit maintenant celle de l’app.',
          en: 'On Mac, part of the “Window” menu stayed in the system’s language: it now follows the app’s.',
          de: 'Auf dem Mac blieb das Menü „Fenster“ zum Teil in der Systemsprache: Es folgt jetzt der Sprache der App.',
          es: 'En Mac, parte del menú «Ventana» seguía en el idioma del sistema: ahora sigue el de la app.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Sous Windows, désinstaller Benthic ferme aussi votre session : cet ordinateur n’apparaît plus connecté à votre compte.',
          en: 'On Windows, uninstalling Benthic also ends your session: this computer no longer shows as signed in to your account.',
          de: 'Unter Windows beendet das Deinstallieren von Benthic auch deine Sitzung: Dieser Computer gilt nicht mehr als bei deinem Konto angemeldet.',
          es: 'En Windows, desinstalar Benthic también cierra tu sesión: este ordenador ya no figura como conectado a tu cuenta.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Profil, « Voyages » : la liste reste en place quand vous choisissez un voyage plus bas.',
          en: 'Profile, “Trips”: the list stays in place when you choose a trip further down.',
          de: 'Profil, „Reisen“: Die Liste bleibt an ihrer Stelle, wenn du weiter unten eine Reise wählst.',
          es: 'Perfil, «Viajes»: la lista se queda en su sitio al elegir un viaje más abajo.',
        },
      ],
    },
    {
      title: OTHER,
      lines: [
        {
          label: 'improved',
          fr: '« Nouveautés » classe les changements par sujet et dit lesquels sont nouveaux, améliorés ou corrigés.',
          en: '“What’s new” sorts the changes by subject and says which are new, improved or fixed.',
          de: '„Neuheiten“ ordnet die Änderungen nach Themen und zeigt, was neu, verbessert oder behoben ist.',
          es: '«Novedades» ordena los cambios por tema e indica cuáles son nuevos, mejorados o corregidos.',
        },
        {
          label: 'fixed',
          fr: 'Doublons de sites : la paire fusionnée quitte la liste tout de suite.',
          en: 'Duplicate sites: the merged pair leaves the list right away.',
          de: 'Doppelte Tauchplätze: Das zusammengeführte Paar verschwindet sofort aus der Liste.',
          es: 'Sitios duplicados: la pareja fusionada sale de la lista enseguida.',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: '« Cet appareil contient déjà des données » : « Garder seulement les données de mon compte » n’est plus en rouge et prend la même forme que l’autre choix.',
          en: '“This device already has data”: “Keep only my account’s data” is no longer red and looks like the other choice.',
          de: '„Dieses Gerät enthält bereits Daten“: „Nur die Daten meines Kontos behalten“ ist nicht mehr rot und sieht aus wie die andere Wahl.',
          es: '«Este dispositivo ya tiene datos»: «Conservar solo los datos de mi cuenta» ya no está en rojo y se ve como la otra opción.',
        },
        {
          label: 'improved',
          fr: 'Importer un fichier Benthic : la carte du fichier montre le logo seul, sur un fond bleu pâle.',
          en: 'Importing a Benthic file: the file card shows the logo alone, on a pale blue background.',
          de: 'Benthic-Datei importieren: Die Dateikarte zeigt nur das Logo, auf hellblauem Grund.',
          es: 'Importar un archivo Benthic: la tarjeta del archivo muestra solo el logotipo, sobre fondo azul pálido.',
        },
        {
          label: 'improved',
          fr: 'Import depuis divelogs.de : « Importer » reste grisé tant que les deux champs sont vides.',
          en: 'Import from divelogs.de: “Import” stays greyed out while the two fields are empty.',
          de: 'Import von divelogs.de: „Importieren“ bleibt ausgegraut, solange die beiden Felder leer sind.',
          es: 'Importar desde divelogs.de: «Importar» sigue en gris mientras los dos campos estén vacíos.',
        },
        {
          label: 'fixed',
          fr: '« Quel carnet gardez-vous ? » : « Annuler la connexion » vous déconnecte vraiment, et le carnet de l’appareil reste tel quel.',
          en: '“Which logbook do you keep?”: “Cancel sign-in” really signs you out, and the device’s logbook stays as it was.',
          de: '„Welches Logbuch behalten Sie?“: „Anmeldung abbrechen“ meldet dich wirklich ab, und das Logbuch auf dem Gerät bleibt unverändert.',
          es: '«¿Qué diario conserva?»: «Cancelar el inicio de sesión» cierra tu sesión de verdad, y el diario del dispositivo queda como estaba.',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Les conditions de la version gratuite disent maintenant que le carnet est conservé sur l’appareil.',
          en: 'The terms of the free version now say that the logbook is kept on the device.',
          de: 'Die Bedingungen der kostenlosen Version sagen jetzt, dass das Logbuch auf dem Gerät gespeichert ist.',
          es: 'Las condiciones de la versión gratuita ahora dicen que el diario se guarda en el dispositivo.',
        },
      ],
    },
  ],

  '0.11.0': [
    {
      title: MOBILE,
      lines: [
        {
          label: 'improved',
          only: 'mobile',
          fr: 'iPhone : « Annuler » est à gauche dans « Site de la plongée » et « Décaler l’heure ».',
          en: 'iPhone: “Cancel” is on the left in “Dive site” and “Shift time”.',
          de: 'iPhone: „Abbrechen“ steht links in „Tauchplatz“ und „Zeit verschieben“.',
          es: 'iPhone: «Cancelar» está a la izquierda en «Sitio de buceo» y «Desplazar hora».',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'iPad : le titre « Entretien » est en haut de son volet.',
          en: 'iPad: the “Service” title sits at the top of its pane.',
          de: 'iPad: Der Titel „Wartung“ steht oben in seinem Bereich.',
          es: 'iPad: el título «Mantenimiento» está arriba de su panel.',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Tablette Android : « À propos » tient sans défilement en paysage.',
          en: 'Android tablet: “About” fits without scrolling in landscape.',
          de: 'Android-Tablet: „Über“ passt im Querformat ohne Scrollen auf den Bildschirm.',
          es: 'Tableta Android: «Acerca de» cabe sin desplazamiento en horizontal.',
        },
      ],
    },
    {
      title: DESKTOP,
      lines: [
        {
          label: 'new',
          only: 'desktop',
          fr: 'Sur une grande fenêtre, « Voyages » montre la liste et le voyage choisi côte à côte.',
          en: 'On a wide window, “Trips” shows the list and the chosen trip side by side.',
          de: 'In einem breiten Fenster zeigt „Reisen“ die Liste und die gewählte Reise nebeneinander.',
          es: 'En una ventana ancha, «Viajes» muestra la lista y el viaje elegido lado a lado.',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: 'Windows : la désinstallation propose de supprimer aussi le carnet, les comptes et les réglages.',
          en: 'Windows: uninstalling offers to delete the logbook, the accounts and the settings too.',
          de: 'Windows: Die Deinstallation bietet an, auch Logbuch, Konten und Einstellungen zu löschen.',
          es: 'Windows: la desinstalación propone eliminar también el diario, las cuentas y los ajustes.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Un seul carnet, dans une seule fenêtre. Pour changer de carnet, importez-en un qui remplace l’actuel.',
          en: 'One logbook, in one window. To change logbook, import one that replaces the current one.',
          de: 'Ein Logbuch in einem Fenster. Zum Wechseln importierst du eines, das das aktuelle ersetzt.',
          es: 'Un solo diario, en una sola ventana. Para cambiar de diario, importa uno que sustituya al actual.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: '« Ouvrir un carnet… », « Carnets récents » et « Ouvrir au démarrage » sont retirés.',
          en: 'Opening another logbook, the recent logbooks and the choice of the logbook opened at start are removed.',
          de: 'Das Öffnen eines anderen Logbuchs, die letzten Logbücher und die Wahl des Logbuchs beim Start sind entfernt.',
          es: 'Se quitan la apertura de otro diario, los diarios recientes y la elección del diario que se abre al iniciar.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Déposer un fichier dans la fenêtre ne l’importe plus.',
          en: 'Dropping a file on the window no longer imports it.',
          de: 'Eine Datei, die du auf das Fenster ziehst, wird nicht mehr importiert.',
          es: 'Soltar un archivo en la ventana ya no lo importa.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Après la mise à jour, l’ancien fichier de carnet est proposé à l’import une fois, sans être modifié.',
          en: 'After the update, the former logbook file is offered for import once and is not changed.',
          de: 'Nach dem Update wird die frühere Logbuchdatei einmal zum Import angeboten und nicht verändert.',
          es: 'Después de actualizar, el antiguo archivo del diario se propone para importar una vez, sin modificarlo.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: '« Nouveau carnet… » propose d’abord d’exporter le carnet actuel.',
          en: '“New Logbook…” first offers to export the current logbook.',
          de: '„Neues Logbuch…“ bietet zuerst an, das aktuelle Logbuch zu exportieren.',
          es: '«Nuevo diario…» propone primero exportar el diario actual.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Mac : un seul téléchargement pour tous les Mac, Intel ou Apple.',
          en: 'Mac: one download for every Mac, Intel or Apple.',
          de: 'Mac: ein Download für jeden Mac, Intel oder Apple.',
          es: 'Mac: una sola descarga para todos los Mac, Intel o Apple.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'La fenêtre « Sauvegarde et restauration » se déplace par son titre.',
          en: 'The “Backup and restore” window moves by its title.',
          de: 'Das Fenster „Sicherung und Wiederherstellung“ lässt sich an seinem Titel verschieben.',
          es: 'La ventana «Copia de seguridad y restauración» se mueve por su título.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Le menu du carnet passait sous les titres des colonnes : il s’affiche maintenant au-dessus.',
          en: 'The logbook menu went under the column headers: it now shows above them.',
          de: 'Das Logbuchmenü lag unter den Spaltentiteln: Jetzt liegt es darüber.',
          es: 'El menú del diario quedaba debajo de los títulos de las columnas: ahora se muestra encima.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Après une connexion ouverte depuis un carnet, « Revenir à l’accueil » ramène à ce carnet.',
          en: 'After a sign-in opened from a logbook, “Back to the start” returns to that logbook.',
          de: 'Nach einer Anmeldung aus einem Logbuch führt „Zurück zum Start“ zu diesem Logbuch zurück.',
          es: 'Después de un inicio de sesión abierto desde un diario, «Volver al inicio» lleva a ese diario.',
        },
      ],
    },
    {
      title: VERSIONS,
      lines: [
        {
          label: 'new',
          fr: 'Chaque version d’une plongée nomme son site.',
          en: 'Each version of a dive names its site.',
          de: 'Jede Version eines Tauchgangs nennt den Tauchplatz.',
          es: 'Cada versión de una inmersión indica su sitio.',
        },
        {
          label: 'improved',
          fr: 'L’avancement s’affiche pendant la lecture des versions.',
          en: 'Progress shows while the versions are read.',
          de: 'Der Fortschritt ist sichtbar, während die Versionen gelesen werden.',
          es: 'El progreso se muestra mientras se leen las versiones.',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: 'Un changement fait sur un autre appareil apparaît à l’ouverture.',
          en: 'A change made on another device shows when the page opens.',
          de: 'Eine Änderung von einem anderen Gerät erscheint beim Öffnen.',
          es: 'Un cambio hecho en otro dispositivo aparece al abrir la página.',
        },
      ],
    },
    {
      title: EXPORTS,
      lines: [
        {
          label: 'new',
          fr: 'L’export UDDF du carnet complet contient aussi votre équipement et votre profil de plongeur, et chaque plongée indique l’équipement utilisé.',
          en: 'The UDDF export of the whole logbook also holds your gear and your diver profile, and each dive lists the gear it used.',
          de: 'Der UDDF-Export des ganzen Logbuchs enthält auch deine Ausrüstung und dein Taucherprofil, und jeder Tauchgang nennt die verwendete Ausrüstung.',
          es: 'La exportación UDDF del diario completo incluye también tu equipo y tu perfil de buceador, y cada inmersión indica el equipo usado.',
        },
        {
          label: 'improved',
          fr: 'L’export « Fichier Benthic » affiche son avancement, avec « Annuler ».',
          en: 'The “Benthic file” export shows its progress, with “Cancel”.',
          de: 'Der Export „Benthic-Datei“ zeigt seinen Fortschritt, mit „Abbrechen“.',
          es: 'La exportación «Archivo Benthic» muestra su progreso, con «Cancelar».',
        },
      ],
    },
    {
      title: ACCOUNT,
      lines: [
        {
          label: 'new',
          fr: 'Un bouton permet d’afficher le mot de passe que vous tapez.',
          en: 'A button lets you show the password you are typing.',
          de: 'Mit einer Schaltfläche kannst du das eingegebene Passwort anzeigen.',
          es: 'Un botón permite mostrar la contraseña que escribes.',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: '« Synchro impossible : reconnectez-vous » ouvre la connexion sans toucher au carnet.',
          en: '“Can’t sync: sign in again” opens the sign-in and leaves the logbook as it is.',
          de: '„Synchronisierung nicht möglich: erneut anmelden“ öffnet die Anmeldung und lässt das Logbuch unverändert.',
          es: '«No se puede sincronizar: inicia sesión de nuevo» abre el inicio de sesión sin tocar el diario.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: '« Se déconnecter » remplace « Changer de dépôt » dans le menu du compte.',
          en: '“Sign out” replaces the change of repository in the account menu.',
          de: '„Abmelden“ ersetzt den Wechsel des Repositorys im Kontomenü.',
          es: '«Cerrar sesión» sustituye al cambio de repositorio en el menú de la cuenta.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: '« Votre forfait » indique quand Benthic Bureau a été acheté dans l’App Store.',
          en: '“Your plan” says when Benthic Bureau was bought in the App Store.',
          de: '„Dein Abo“ zeigt, wenn Benthic Bureau im App Store gekauft wurde.',
          es: '«Tu plan» indica cuándo Benthic Bureau se compró en el App Store.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Sous Windows, « Garder seulement les données de mon compte » fonctionne aussi après un essai échoué.',
          en: 'On Windows, “Keep only my account’s data” also works after a failed try.',
          de: 'Unter Windows funktioniert „Nur die Daten meines Kontos behalten“ auch nach einem Fehlversuch.',
          es: 'En Windows, «Conservar solo los datos de mi cuenta» funciona también después de un intento fallido.',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: 'iPhone et iPad : les changements de vos autres appareils continuent d’arriver quand l’app reste ouverte.',
          en: 'iPhone and iPad: the changes from your other devices keep coming in while the app stays open.',
          de: 'iPhone und iPad: Änderungen von deinen anderen Geräten kommen weiter an, solange die App offen ist.',
          es: 'iPhone y iPad: los cambios de tus otros dispositivos siguen llegando mientras la app está abierta.',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: 'La date de naissance du profil s’enregistre même quand le serveur ne répond pas.',
          en: 'The profile’s date of birth is saved even when the server does not respond.',
          de: 'Das Geburtsdatum im Profil wird auch gespeichert, wenn der Server nicht antwortet.',
          es: 'La fecha de nacimiento del perfil se guarda aunque el servidor no responda.',
        },
      ],
    },
    {
      title: OTHER,
      lines: [
        {
          label: 'fixed',
          fr: 'Choix du site d’une plongée : les sites de la carte mondiale s’écrivent comme ceux du carnet.',
          en: 'Choosing a dive’s site: the world map’s sites read like the logbook’s.',
          de: 'Wahl des Tauchplatzes: Die Plätze der Weltkarte stehen wie die des Logbuchs in der Liste.',
          es: 'Elección del sitio de una inmersión: los sitios del mapa mundial se escriben como los del diario.',
        },
        {
          label: 'fixed',
          fr: 'Import divelogs.de : une connexion coupée n’est plus prise pour un carnet illisible.',
          en: 'divelogs.de import: a connection cut short is no longer taken for an unreadable logbook.',
          de: 'Import von divelogs.de: Eine getrennte Verbindung gilt nicht mehr als unlesbares Logbuch.',
          es: 'Importación de divelogs.de: una conexión cortada ya no se toma por un diario ilegible.',
        },
        {
          label: 'fixed',
          fr: 'L’onglet « Feedback » glisse vers la droite quand on le touche.',
          en: 'The “Feedback” tab slides to the right when tapped.',
          de: 'Der Reiter „Feedback“ gleitet beim Antippen nach rechts.',
          es: 'La pestaña «Feedback» se desliza a la derecha al tocarla.',
        },
      ],
    },
  ],
};
