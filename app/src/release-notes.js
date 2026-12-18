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
      title: OTHER,
      lines: [
        {
          label: 'fixed',
          fr: 'L’écran d’accueil ne dit plus que la carte des sites marche sans réseau : elle demande une connexion.',
          en: 'The welcome screen no longer says the site map works offline: it needs a connection.',
          de: 'Der Startbildschirm sagt nicht mehr, dass die Karte der Tauchplätze offline funktioniert: Sie braucht eine Verbindung.',
          es: 'La pantalla de bienvenida ya no dice que el mapa de sitios funciona sin conexión: necesita conexión.',
        },
      ],
    },
    {
      title: DESKTOP,
      lines: [
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Dans une fenêtre étroite, Importer, Exporter et Imprimer marchent comme dans une fenêtre large. Colonnes n’apparaît que lorsque le tableau est affiché.',
          en: 'In a narrow window, Import, Export and Print work as in a wide one. Columns only appears when the table is shown.',
          de: 'In einem schmalen Fenster funktionieren Importieren, Exportieren und Drucken wie in einem breiten. Spalten erscheint nur, wenn die Tabelle angezeigt wird.',
          es: 'En una ventana estrecha, Importar, Exportar e Imprimir funcionan como en una ancha. Columnas solo aparece cuando se muestra la tabla.',
        },
      ],
    },
  ],
  '0.14.0': [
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
        {
          label: 'improved',
          fr: 'Photos de 129 autres modèles d’ordinateurs de plongée, et 32 photos corrigées.',
          en: 'Photos of 129 more dive computer models, and 32 corrected photos.',
          de: 'Fotos von 129 weiteren Tauchcomputer-Modellen und 32 korrigierte Fotos.',
          es: 'Fotos de 129 modelos más de ordenadores de buceo y 32 fotos corregidas.',
        },
      ],
    },
  ],
};
