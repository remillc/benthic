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
      title: { fr: 'Voyages', en: 'Trips', de: 'Reisen', es: 'Viajes' },
      lines: [
        {
          label: 'new',
          fr: 'Profil, « Voyages » : « Nouveau voyage » crée un voyage avant ses plongées. Avec ses dates, les plongées de ces jours s’y ajoutent d’elles-mêmes, sauf celles qui font déjà partie d’un voyage.',
          en: 'Profile, “Trips”: “New trip” makes a trip before its dives. With its dates, the dives of those days join it by themselves, except those already in a trip.',
          de: 'Profil, „Reisen“: „Neue Reise“ legt eine Reise vor ihren Tauchgängen an. Mit ihren Daten kommen die Tauchgänge dieser Tage von selbst dazu, außer solche, die schon zu einer Reise gehören.',
          es: 'Perfil, «Viajes»: «Nuevo viaje» crea un viaje antes de sus inmersiones. Con sus fechas, las inmersiones de esos días se añaden solas, salvo las que ya forman parte de un viaje.',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Fiche d’un voyage sur Android : plus de barre flottante en bas. « Ajouter des plongées » est le premier choix du menu ⋮, en haut à droite.',
          en: 'A trip’s page on Android: no more floating bar at the bottom. “Add dives” is the first choice of the ⋮ menu, at the top right.',
          de: 'Seite einer Reise unter Android: keine schwebende Leiste mehr unten. „Tauchgänge hinzufügen“ ist die erste Wahl im Menü ⋮ oben rechts.',
          es: 'Ficha de un viaje en Android: ya no hay barra flotante abajo. «Añadir inmersiones» es la primera opción del menú ⋮, arriba a la derecha.',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: 'Voyages : ouvrir un autre carnet ne supprime plus la région, le pays et les autres informations des voyages de votre compte.',
          en: 'Trips: opening another logbook no longer deletes the region, country and other details of your account’s trips.',
          de: 'Reisen: Das Öffnen eines anderen Logbuchs löscht Region, Land und die anderen Angaben der Reisen Ihres Kontos nicht mehr.',
          es: 'Viajes: abrir otro cuaderno ya no borra la región, el país ni los demás datos de los viajes de su cuenta.',
        },
      ],
    },
    {
      title: { fr: 'Import de fichiers', en: 'File import', de: 'Dateiimport', es: 'Importar archivos' },
      lines: [
        {
          label: 'new',
          fr: 'Import d’un fichier de plongées (Subsurface, UDDF, FIT, CSV…) : un écran montre où en est l’import, étape par étape. Annuler n’ajoute aucune plongée.',
          en: 'Importing a dive file (Subsurface, UDDF, FIT, CSV…): a screen shows how far the import has got, step by step. Cancel adds no dive.',
          de: 'Import einer Tauchgangsdatei (Subsurface, UDDF, FIT, CSV…): Ein Bildschirm zeigt Schritt für Schritt, wie weit der Import ist. Abbrechen fügt keinen Tauchgang hinzu.',
          es: 'Importar un archivo de inmersiones (Subsurface, UDDF, FIT, CSV…): una pantalla muestra paso a paso cómo va la importación. Cancelar no añade ninguna inmersión.',
        },
        {
          label: 'improved',
          fr: 'Import depuis divelogs.de : le site de plongée porte son nom seul (« Nohoch Nah Chich »), et le lieu (« Mexique ») va dans ses informations de lieu, pays ou région. Les carnets déjà importés ne changent pas.',
          en: 'Import from divelogs.de: the dive site keeps its own name alone (“Nohoch Nah Chich”), and the place (“Mexico”) goes into its place details, country or region. Logbooks already imported do not change.',
          de: 'Import von divelogs.de: Der Tauchplatz behält allein seinen Namen („Nohoch Nah Chich“), und der Ort („Mexiko“) kommt in seine Ortsangaben, Land oder Region. Bereits importierte Logbücher ändern sich nicht.',
          es: 'Importar desde divelogs.de: el sitio de inmersión conserva solo su nombre («Nohoch Nah Chich») y el lugar («México») pasa a sus datos de lugar, país o región. Los diarios ya importados no cambian.',
        },
        {
          label: 'improved',
          fr: 'Import de fichiers UDDF, MacDive, Diving Log, DiveLog, Suunto, JDiveLog, Shearwater et Cobalt : le site de plongée porte son nom seul, et le pays, la région et la ville vont dans ses informations de lieu. Les carnets déjà importés ne changent pas.',
          en: 'Importing UDDF, MacDive, Diving Log, DiveLog, Suunto, JDiveLog, Shearwater and Cobalt files: the dive site keeps its own name alone, and the country, region and city go into its place details. Logbooks already imported do not change.',
          de: 'Import von UDDF-, MacDive-, Diving-Log-, DiveLog-, Suunto-, JDiveLog-, Shearwater- und Cobalt-Dateien: Der Tauchplatz behält allein seinen Namen, und Land, Region und Stadt kommen in seine Ortsangaben. Bereits importierte Logbücher ändern sich nicht.',
          es: 'Importar archivos UDDF, MacDive, Diving Log, DiveLog, Suunto, JDiveLog, Shearwater y Cobalt: el sitio de inmersión conserva solo su nombre, y el país, la región y la ciudad pasan a sus datos de lugar. Los diarios ya importados no cambian.',
        },
        {
          label: 'improved',
          fr: 'Import de fichiers UDDF : un gros fichier (plus de 1000 plongées) se lit en quelques secondes au lieu de plusieurs heures.',
          en: 'Importing UDDF files: a large file (more than 1000 dives) is read in seconds instead of hours.',
          de: 'Import von UDDF-Dateien: Eine große Datei (mehr als 1000 Tauchgänge) wird in Sekunden statt in Stunden gelesen.',
          es: 'Importar archivos UDDF: un archivo grande (más de 1000 inmersiones) se lee en segundos en lugar de horas.',
        },
        {
          label: 'improved',
          fr: 'Envoi vers divelogs.de : le lieu envoyé est le pays du site, ou à défaut sa région.',
          en: 'Upload to divelogs.de: the place sent is the site’s country, or its region when it has none.',
          de: 'Hochladen zu divelogs.de: Als Ort wird das Land des Tauchplatzes gesendet, sonst seine Region.',
          es: 'Enviar a divelogs.de: el lugar enviado es el país del sitio o, si no tiene, su región.',
        },
      ],
    },
    {
      title: { fr: 'Téléchargement par câble USB', en: 'Download by USB cable', de: 'Download per USB-Kabel', es: 'Descarga por cable USB' },
      lines: [
        {
          label: 'new',
          only: 'mobile',
          fr: 'Android : les plongées se téléchargent aussi par câble USB. L’ordinateur branché s’affiche sous « Branché par USB ».',
          en: 'Android: dives also download by USB cable. The plugged-in computer shows under “Plugged in by USB”.',
          de: 'Android: Tauchgänge lassen sich auch per USB-Kabel herunterladen. Der angeschlossene Computer erscheint unter „Per USB angeschlossen“.',
          es: 'Android: las inmersiones también se descargan por cable USB. El ordenador conectado aparece en «Conectado por USB».',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: 'Les plongées se téléchargent aussi par câble USB. L’ordinateur branché s’affiche sous « Branché par USB ».',
          en: 'Dives also download by USB cable. The plugged-in computer shows under “Plugged in by USB”.',
          de: 'Tauchgänge lassen sich auch per USB-Kabel herunterladen. Der angeschlossene Computer erscheint unter „Per USB angeschlossen“.',
          es: 'Las inmersiones también se descargan por cable USB. El ordenador conectado aparece en «Conectado por USB».',
        },
        {
          label: 'new',
          fr: 'Un câble qui ne dit pas le modèle : « Choisir le modèle » propose le fabricant, puis le modèle. Benthic s’en souvient pour ce câble.',
          en: 'A cable that does not tell the model: “Choose the model” offers the manufacturer, then the model. Benthic remembers it for that cable.',
          de: 'Ein Kabel, das das Modell nicht nennt: „Modell wählen“ bietet den Hersteller, dann das Modell an. Benthic merkt es sich für dieses Kabel.',
          es: 'Un cable que no indica el modelo: «Elegir el modelo» ofrece el fabricante y luego el modelo. Benthic lo recuerda para ese cable.',
        },
        {
          label: 'new',
          fr: 'Câble débranché pendant le téléchargement : les plongées reçues restent dans le carnet, et « Réessayer » reprend où il s’est arrêté.',
          en: 'Cable unplugged during the download: the dives received stay in the logbook, and “Try again” resumes where it stopped.',
          de: 'Kabel während des Downloads getrennt: Die empfangenen Tauchgänge bleiben im Logbuch, und „Erneut versuchen“ setzt dort fort, wo er aufgehört hat.',
          es: 'Cable desconectado durante la descarga: las inmersiones recibidas se quedan en el diario y «Reintentar» continúa donde se detuvo.',
        },
      ],
    },
    {
      title: OTHER,
      lines: [
        {
          label: 'fixed',
          fr: 'Bouton du compte : déconnecté, il montre la silhouette, plus l’initiale d’un ancien courriel.',
          en: 'Account button: when signed out, it shows the silhouette, no longer the initial of a former e-mail.',
          de: 'Kontoschaltfläche: Abgemeldet zeigt sie die Silhouette, nicht mehr den Anfangsbuchstaben einer früheren E-Mail.',
          es: 'Botón de la cuenta: sin sesión, muestra la silueta, ya no la inicial de un correo anterior.',
        },
        {
          label: 'fixed',
          fr: 'Import depuis divelogs.de : la progression avance pendant le téléchargement et la lecture des plongées.',
          en: 'Import from divelogs.de: the progress moves while the dives are downloaded and read.',
          de: 'Import von divelogs.de: Der Fortschritt bewegt sich, während die Tauchgänge heruntergeladen und gelesen werden.',
          es: 'Importar desde divelogs.de: el progreso avanza mientras se descargan y se leen las inmersiones.',
        },
        {
          label: 'improved',
          fr: 'Connexion avec Google ou Apple : le message d’échec a une icône d’erreur rouge.',
          en: 'Sign-in with Google or Apple: the failure message has a red error icon.',
          de: 'Anmeldung mit Google oder Apple: Die Fehlermeldung hat ein rotes Fehlersymbol.',
          es: 'Inicio de sesión con Google o Apple: el mensaje de error tiene un icono de error rojo.',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Télécharger des plongées : le bouton « Télécharger » de chaque ordinateur est bleu.',
          en: 'Download dives: each computer’s “Download” button is blue.',
          de: 'Tauchgänge herunterladen: Die Schaltfläche „Herunterladen“ jedes Computers ist blau.',
          es: 'Descargar inmersiones: el botón «Descargar» de cada ordenador es azul.',
        },
        {
          label: 'improved',
          fr: 'Profil d’une plongée : le bouton Plafond est toujours là, grisé quand la plongée n’a pas de plafond.',
          en: 'Dive profile: the Ceiling button is always there, greyed out when the dive has no ceiling.',
          de: 'Tauchprofil: Die Schaltfläche Deckelung ist immer da, ausgegraut, wenn der Tauchgang keine Deckelung hat.',
          es: 'Perfil de una inmersión: el botón Techo siempre está, en gris cuando la inmersión no tiene techo.',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Partage par code QR : les codes défilent plus vite, la plongée passe en moins de temps.',
          en: 'Sharing by QR code: the codes go by faster, so the dive transfers in less time.',
          de: 'Teilen per QR-Code: Die Codes wechseln schneller, der Tauchgang wird in kürzerer Zeit übertragen.',
          es: 'Compartir por código QR: los códigos pasan más rápido y la inmersión se transfiere en menos tiempo.',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Tablette : la fenêtre « Plongée reçue » d’un code QR montre tout son contenu, boutons compris.',
          en: 'Tablet: the “Dive received” window of a QR code shows all its content, buttons included.',
          de: 'Tablet: Das Fenster „Tauchgang empfangen“ eines QR-Codes zeigt den ganzen Inhalt, Schaltflächen inklusive.',
          es: 'Tableta: la ventana «Inmersión recibida» de un código QR muestra todo su contenido, botones incluidos.',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Tablette : sur les écrans de connexion et de Benthic+, l’étiquette « Profondeur max. » suit le profil de plongée du panneau bleu, quelle que soit sa largeur.',
          en: 'Tablet: on the sign-in and Benthic+ screens, the “Max. depth” label follows the dive profile of the blue panel, whatever its width.',
          de: 'Tablet: Auf den Anmelde- und Benthic+-Bildschirmen folgt die Beschriftung „Max. Tiefe“ dem Tauchprofil der blauen Fläche, egal wie breit sie ist.',
          es: 'Tableta: en las pantallas de inicio de sesión y de Benthic+, la etiqueta «Prof. máx.» sigue el perfil de inmersión del panel azul, sea cual sea su ancho.',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'iPad : sur les écrans de connexion et de Benthic+, le panneau bleu est plus étroit et laisse plus de place à droite. Son profil de plongée est un peu moins haut.',
          en: 'iPad: on the sign-in and Benthic+ screens, the blue panel is narrower and leaves more room on the right. Its dive profile is a little less tall.',
          de: 'iPad: Auf den Anmelde- und Benthic+-Bildschirmen ist die blaue Fläche schmaler und lässt rechts mehr Platz. Ihr Tauchprofil ist etwas niedriger.',
          es: 'iPad: en las pantallas de inicio de sesión y de Benthic+, el panel azul es más estrecho y deja más espacio a la derecha. Su perfil de inmersión es un poco más bajo.',
        },
        {
          label: 'fixed',
          fr: '« Nettoyer les sites » : après une fusion, la liste des doublons ne remet plus un site déjà fusionné.',
          en: '“Clean up sites”: after a merge, the list of duplicates no longer brings back a site that was already merged.',
          de: '„Orte aufräumen“: Nach einem Zusammenführen zeigt die Liste der Duplikate keinen bereits zusammengeführten Ort mehr.',
          es: '«Limpiar sitios»: tras una fusión, la lista de duplicados ya no vuelve a mostrar un sitio ya fusionado.',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Téléphone Android : le menu ⋮ du carnet commence par son nom et l’endroit où il est gardé, puis Renommer, Nouveau carnet, Importer et Exporter, comme sur la tablette.',
          en: 'Android phone: the logbook’s ⋮ menu starts with its name and where it is kept, then Rename, New logbook, Import and Export, as on the tablet.',
          de: 'Android-Telefon: Das ⋮-Menü des Logbuchs beginnt mit seinem Namen und dem Ort, an dem es gespeichert ist, dann Umbenennen, Neues Logbuch, Importieren und Exportieren, wie auf dem Tablet.',
          es: 'Teléfono Android: el menú ⋮ del diario empieza con su nombre y dónde se guarda, y luego Cambiar nombre, Nuevo diario, Importar y Exportar, como en la tableta.',
        },
      ],
    },
    {
      title: DESKTOP,
      lines: [
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Au lancement, la ligne blanche sur l’en-tête bleu montre de nouveau l’échange avec le serveur.',
          en: 'At start, the white line on the blue header shows the exchange with the server again.',
          de: 'Beim Start zeigt die weiße Linie im blauen Kopfbereich wieder den Austausch mit dem Server.',
          es: 'Al iniciar, la línea blanca del encabezado azul vuelve a mostrar el intercambio con el servidor.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Un second clic sur l’icône du compte ferme son menu.',
          en: 'A second click on the account icon closes its menu.',
          de: 'Ein zweiter Klick auf das Kontosymbol schließt sein Menü.',
          es: 'Un segundo clic en el icono de la cuenta cierra su menú.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Carnet : les actions d’une plongée (Planifier, Partager, Exporter, Supprimer) sont dans le menu ⋮, avec leur nom.',
          en: 'Logbook: a dive’s actions (Plan, Share, Export, Delete) are in the ⋮ menu, with their names.',
          de: 'Logbuch: Die Aktionen eines Tauchgangs (Planen, Teilen, Exportieren, Löschen) sind im Menü ⋮, mit ihrem Namen.',
          es: 'Diario: las acciones de una inmersión (Planificar, Compartir, Exportar, Eliminar) están en el menú ⋮, con su nombre.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Quand la fenêtre change de taille, la colonne du carnet la suit, même après avoir déplacé la séparation.',
          en: 'When the window changes size, the logbook column follows it, even after moving the divider.',
          de: 'Wenn sich die Fenstergröße ändert, folgt ihr die Logbuchspalte, auch nach dem Verschieben der Trennlinie.',
          es: 'Cuando la ventana cambia de tamaño, la columna del diario la sigue, incluso tras mover la separación.',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Dans une grande fenêtre, les textes du profil de plongée gardent leur taille.',
          en: 'In a large window, the text of the dive profile keeps its size.',
          de: 'In einem großen Fenster behalten die Texte des Tauchprofils ihre Größe.',
          es: 'En una ventana grande, los textos del perfil de inmersión mantienen su tamaño.',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: '« Nouveau carnet » : le bouton montre que le carnet se prépare, ce qui peut prendre quelques secondes.',
          en: '“New logbook”: the button shows that the logbook is being prepared, which can take a few seconds.',
          de: '„Neues Logbuch“: Die Schaltfläche zeigt, dass das Logbuch vorbereitet wird; das kann einige Sekunden dauern.',
          es: '«Nuevo diario»: el botón muestra que el diario se está preparando, lo que puede tardar unos segundos.',
        },
        {
          label: 'new',
          only: 'desktop',
          fr: '« Renommer le carnet… » est dans le menu ⋮ du carnet. Un carnet dans un fichier renomme aussi son fichier. Dans un dépôt git, le nom est gardé au prochain « Enregistrer ».',
          en: '“Rename logbook…” is in the logbook’s ⋮ menu. A logbook in a file renames its file too. In a git repository, the name is kept at the next “Save”.',
          de: '„Logbuch umbenennen…“ ist im ⋮-Menü des Logbuchs. Ein Logbuch in einer Datei benennt auch seine Datei um. In einem Git-Repository wird der Name beim nächsten „Speichern“ gespeichert.',
          es: '«Cambiar nombre del diario…» está en el menú ⋮ del diario. Un diario en un archivo también cambia el nombre de su archivo. En un repositorio git, el nombre se guarda al próximo «Guardar».',
        },
      ],
    },
  ],
  '0.12.0': [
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

};
