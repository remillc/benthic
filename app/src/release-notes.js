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
      title: { fr: 'Carnet et Sites', en: 'Logbook and Sites', de: 'Logbuch und Tauchplätze', es: 'Diario y Sitios' },
      lines: [
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Sur téléphone, l’en-tête bleu se replie d’un seul geste quand vous faites défiler la liste vers le bas, et se déplie quand vous remontez. Il ne reste plus à moitié replié.',
          en: 'On a phone, the blue header folds in one motion when you scroll the list down, and unfolds when you scroll back up. It no longer stays half folded.',
          de: 'Auf dem Telefon klappt die blaue Kopfzeile in einer Bewegung ein, wenn Sie die Liste nach unten scrollen, und klappt beim Zurückscrollen wieder auf. Sie bleibt nicht mehr halb eingeklappt.',
          es: 'En el teléfono, el encabezado azul se pliega de una vez al desplazar la lista hacia abajo y se despliega al volver arriba. Ya no se queda medio plegado.',
        },
      ],
    },
    {
      title: { fr: 'Voyages', en: 'Trips', de: 'Reisen', es: 'Viajes' },
      lines: [
        {
          label: 'improved',
          only: 'plus',
          fr: 'Fuseau horaire d’un voyage : le décalage des heures est proposé aussi pour les plongées téléchargées après votre réponse.',
          en: 'Trip time zone: the time shift is also offered for the dives downloaded after you answered.',
          de: 'Zeitzone einer Reise: Die Zeitverschiebung wird auch für Tauchgänge angeboten, die nach Ihrer Antwort heruntergeladen wurden.',
          es: 'Zona horaria de un viaje: el ajuste de hora también se ofrece para las inmersiones descargadas después de tu respuesta.',
        },
        {
          label: 'new',
          fr: 'Voyage ouvert depuis le Carnet : le nombre de plongées, le temps sous l’eau, la plus grande profondeur et la carte des sites, dans l’ordre des plongées.',
          en: 'A trip opened from the Logbook: the number of dives, the time under water, the greatest depth and the map of the sites, in dive order.',
          de: 'Eine Reise, aus dem Logbuch geöffnet: Anzahl der Tauchgänge, Zeit unter Wasser, größte Tiefe und die Karte der Tauchplätze in Tauchgang-Reihenfolge.',
          es: 'Un viaje abierto desde el Diario: el número de inmersiones, el tiempo bajo el agua, la mayor profundidad y el mapa de los sitios, en el orden de las inmersiones.',
        },
      ],
    },
    {
      title: { fr: 'Téléchargement', en: 'Download', de: 'Herunterladen', es: 'Descarga' },
      lines: [
        {
          label: 'new',
          fr: 'Les plongées notées à la main se fusionnent avec celles de l’ordinateur de plongée, après un téléchargement ou une importation. L’ordinateur fournit les mesures, et le site, les compagnons, les notes et les photos restent.',
          en: 'Dives noted by hand merge with the dive computer’s dives after a download or an import. The computer gives the measurements, and the site, buddies, notes and photos stay.',
          de: 'Von Hand notierte Tauchgänge werden nach dem Herunterladen oder Importieren mit denen des Tauchcomputers zusammengeführt. Der Computer liefert die Messwerte, Tauchplatz, Buddys, Notizen und Fotos bleiben.',
          es: 'Las inmersiones anotadas a mano se fusionan con las del ordenador de buceo tras una descarga o una importación. El ordenador da las medidas, y el sitio, los compañeros, las notas y las fotos se mantienen.',
        },
        {
          label: 'new',
          fr: 'Quand le nombre de plongées diffère, vous choisissez la note de chaque plongée téléchargée.',
          en: 'When the number of dives differs, you choose the note of each downloaded dive.',
          de: 'Wenn die Anzahl der Tauchgänge abweicht, wählen Sie die Notiz jedes heruntergeladenen Tauchgangs.',
          es: 'Cuando el número de inmersiones no coincide, eliges la nota de cada inmersión descargada.',
        },
        {
          label: 'improved',
          fr: 'Un ordinateur de plongée sans photo montre le logo de sa marque, sinon un dessin de montre de plongée.',
          en: 'A dive computer without a photo shows its brand’s logo, else a drawing of a dive watch.',
          de: 'Ein Tauchcomputer ohne Foto zeigt das Logo seiner Marke, sonst die Zeichnung einer Tauchuhr.',
          es: 'Un ordenador de buceo sin foto muestra el logotipo de su marca o, si no, el dibujo de un reloj de buceo.',
        },
      ],
    },
  ],
  '0.13.0': [
    {
      title: { fr: 'Voyages', en: 'Trips', de: 'Reisen', es: 'Viajes' },
      lines: [
        {
          label: 'new',
          only: 'plus',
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
};
