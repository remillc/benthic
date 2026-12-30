// @ts-check
// The release notes: the one source of the app's « À propos › Nouveautés », of the site's pages « Quoi de neuf ? » and
// of TestFlight's « What to Test » (task 2026-12-14-600). Read it through lib/release-notes.js, never directly.
//
// Two entries only: the version of app/package.json, and `next`, the version being prepared (CHANGELOG.md,
// « [Unreleased] »), which nothing shows. At a release, `next` takes the version's number, the former entry is removed
// and an empty `next: []` is added (the older versions are in CHANGELOG.md).
//
// A group has a title and its lines; the order here is the order on the screen. A line is one change, in plain words
// for divers (docs/ui-writing.md, rule 10), in the eight languages:
//   label     'new' (a new feature), 'improved' (another change) or 'fixed' (a bug fix). lib/release-notes.js sorts the
//             lines of a group in that order;
//   only      who the line is for, when it is not for everyone: 'desktop' (Benthic Desktop), 'mobile' (phone and tablet)
//             or 'plus' (Benthic+, shown on the site's Benthic+ page only). It filters; it is never shown.
// Write plain spaces: lib/release-notes.js makes those of « » and of the French punctuation non-breaking.

/** @typedef {{ fr: string, en: string, de: string, es: string, ja: string, it: string, ko: string, zh: string }} Texts */
/** @typedef {Texts & { label: 'new'|'improved'|'fixed', only?: 'desktop'|'mobile'|'plus' }} Line */
/** @typedef {{ title: Texts, lines: Line[] }} Group */

const MOBILE = { fr: 'Téléphone et tablette', en: 'Phone and tablet', de: 'Smartphone und Tablet', es: 'Móvil y tableta', ja: 'スマートフォンとタブレット', it: 'Telefono e tablet', ko: '휴대폰 및 태블릿', zh: '手机和平板' };
const DESKTOP = { fr: 'Bureau', en: 'Desktop', de: 'Desktop', es: 'Escritorio', ja: 'デスクトップ', it: 'Desktop', ko: '데스크톱', zh: '桌面版' };
const VERSIONS = { fr: 'Versions d’une plongée', en: 'Versions of a dive', de: 'Versionen eines Tauchgangs', es: 'Versiones de una inmersión', ja: 'ダイブのバージョン', it: 'Versioni di un’immersione', ko: '다이브 버전', zh: '潜水的版本' };
const EXPORTS = { fr: 'Exports', en: 'Exports', de: 'Exporte', es: 'Exportaciones', ja: 'エクスポート', it: 'Esportazioni', ko: '내보내기', zh: '导出' };
const ACCOUNT = { fr: 'Compte', en: 'Account', de: 'Konto', es: 'Cuenta', ja: 'アカウント', it: 'Account', ko: '계정', zh: '账户' };
const OTHER = { fr: 'Divers', en: 'Other changes', de: 'Verschiedenes', es: 'Varios', ja: 'その他', it: 'Varie', ko: '기타', zh: '其他' };

/**
 * The Benthic+ page starts with what the subscription brings, as its mock-up draws it: these groups come first there, in
 * this order and under these titles; the others follow in the order of the version.
 * @type {Map<Texts, Texts>}
 */
export const PLUS_FIRST = new Map([
  [ACCOUNT, { fr: 'Compte et synchro', en: 'Account and sync', de: 'Konto und Synchronisierung', es: 'Cuenta y sincronización', ja: 'アカウントと同期', it: 'Account e sincronizzazione', ko: '계정 및 동기화', zh: '账户与同步' }],
  [VERSIONS, VERSIONS],
]);

/** @type {Record<string, Group[]>} */
export const RELEASE_NOTES = {
  next: [
    {
      title: OTHER,
      lines: [
        {
          label: 'improved',
          fr: 'Les questions avant de remplacer un carnet, d’importer un fichier Benthic ou de quitter sans enregistrer offrent moins de choix, avec un seul bouton principal.',
          en: 'The questions before replacing a logbook, importing a Benthic file or leaving without saving offer fewer choices, with a single main button.',
          de: 'Die Fragen vor dem Ersetzen eines Logbuchs, dem Import einer Benthic-Datei oder dem Verlassen ohne Speichern bieten weniger Auswahl, mit nur einer Hauptschaltfläche.',
          es: 'Las preguntas antes de reemplazar un diario, importar un archivo Benthic o salir sin guardar ofrecen menos opciones, con un solo botón principal.',
          ja: 'ログブックの置き換え、Benthic ファイルの読み込み、保存せずに閉じる前の確認は、選択肢を減らし、メインのボタンを 1 つにしました。',
          it: 'Le domande prima di sostituire un logbook, importare un file Benthic o uscire senza salvare offrono meno scelte, con un solo pulsante principale.',
          ko: '로그북 교체, Benthic 파일 가져오기, 저장하지 않고 나가기 전에 묻는 창의 선택지를 줄이고 주 버튼을 하나로 했어요.',
          zh: '替换日志、导入 Benthic 文件或不保存就离开之前的提示，选项更少，只有一个主按钮。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Sur le téléphone, « Espèces observées » montre de plus grandes photos, et le nombre de plongées et la date sur deux lignes.',
          en: 'On the phone, « Species seen » shows bigger photos, with the number of dives and the date on two lines.',
          de: 'Auf dem Smartphone zeigt « Gesehene Arten » größere Fotos, Anzahl der Tauchgänge und Datum in zwei Zeilen.',
          es: 'En el móvil, « Especies vistas » muestra fotos más grandes, con el número de inmersiones y la fecha en dos líneas.',
          ja: 'スマートフォンの「観察した種」で写真を大きくし、ダイブ数と日付を 2 行に分けました。',
          it: 'Sul telefono, « Specie osservate » mostra foto più grandi, con il numero di immersioni e la data su due righe.',
          ko: '휴대폰의 「관찰한 종」에서 사진을 더 크게 하고, 다이브 수와 날짜를 두 줄로 나눴어요.',
          zh: '在手机上，「观察到的物种」显示更大的照片，潜水次数和日期分两行显示。',
        },
        {
          label: 'new',
          only: 'plus',
          fr: 'La page d’une espèce montre l’article Wikipédia entier quand l’appareil est en ligne, et son résumé hors ligne.',
          en: 'A species’ page shows the whole Wikipedia article when the device is online, and its summary offline.',
          de: 'Die Seite einer Art zeigt den ganzen Wikipedia-Artikel, wenn das Gerät online ist, und offline die Zusammenfassung.',
          es: 'La página de una especie muestra el artículo completo de Wikipedia cuando el dispositivo está en línea, y su resumen sin conexión.',
          ja: '種のページで、オンラインのときはウィキペディアの記事全文を表示します。オフラインのときは要約を表示します。',
          it: 'La pagina di una specie mostra l’intero articolo di Wikipedia quando il dispositivo è online, e il riassunto offline.',
          ko: '종 페이지에서 온라인일 때 위키백과 문서 전체를 보여 줘요. 오프라인일 때는 요약을 보여 줘요.',
          zh: '物种页面在设备联网时显示完整的维基百科条目，离线时显示摘要。',
        },
        {
          label: 'new',
          only: 'plus',
          fr: 'Sur la page d’une espèce, la photo s’ouvre en plein écran, suivie de vos photos de cette espèce.',
          en: 'On a species’ page, the photo opens full screen, followed by your photos of that species.',
          de: 'Auf der Seite einer Art öffnet sich das Foto im Vollbild, gefolgt von Ihren Fotos dieser Art.',
          es: 'En la página de una especie, la foto se abre en pantalla completa, seguida de sus fotos de esa especie.',
          ja: '種のページで写真を全画面で開けます。続けてその種のあなたの写真を表示します。',
          it: 'Nella pagina di una specie, la foto si apre a schermo intero, seguita dalle tue foto di quella specie.',
          ko: '종 페이지에서 사진을 전체 화면으로 열 수 있어요. 이어서 그 종의 내 사진을 보여 줘요.',
          zh: '在物种页面上，照片可以全屏打开，随后是您拍摄的该物种的照片。',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: 'Sur une tablette Android, la photo d’une espèce et son nom remplissent la largeur de la page, sans espace vide à côté.',
          en: 'On an Android tablet, a species’ photo and name fill the width of the page, with no empty space beside them.',
          de: 'Auf einem Android-Tablet füllen Foto und Name einer Art die Breite der Seite, ohne leeren Platz daneben.',
          es: 'En una tableta Android, la foto y el nombre de una especie ocupan el ancho de la página, sin espacio vacío al lado.',
          ja: 'Android タブレットで、種の写真と名前がページの幅いっぱいに表示され、横に空白が残らなくなりました。',
          it: 'Su un tablet Android, la foto e il nome di una specie occupano la larghezza della pagina, senza spazio vuoto accanto.',
          ko: 'Android 태블릿에서 종의 사진과 이름이 페이지 너비를 채워, 옆에 빈 공간이 남지 않아요.',
          zh: '在 Android 平板上，物种的照片和名称会占满页面宽度，旁边不再留空。',
        },
      ],
    },
  ],
  '1.0.0-rc.1': [
    {
      title: OTHER,
      lines: [
        {
          label: 'improved',
          fr: 'Les ordinateurs de plongée se téléchargent par Bluetooth seulement : le téléchargement par câble USB est retiré.',
          en: 'Dive computers download over Bluetooth only: downloading by USB cable is removed.',
          de: 'Tauchcomputer werden nur noch per Bluetooth übertragen: Die Übertragung per USB-Kabel ist entfernt.',
          es: 'Los ordenadores de buceo se descargan solo por Bluetooth: la descarga por cable USB se ha retirado.',
          ja: 'ダイブコンピューターは Bluetooth でのみダウンロードします。USB ケーブルでのダウンロードは廃止しました。',
          it: 'I computer subacquei si scaricano solo via Bluetooth: lo scaricamento con cavo USB è stato rimosso.',
          ko: '다이브 컴퓨터는 블루투스로만 다운로드해요. USB 케이블 다운로드는 없어졌어요.',
          zh: '潜水电脑表仅通过蓝牙下载：已取消 USB 线下载。',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Profil en plein écran : quand il est agrandi, cliquer et glisser avec la souris le déplace de côté.',
          en: 'Full-screen profile: when zoomed in, click and drag with the mouse to move it sideways.',
          de: 'Profil im Vollbild: Wenn es vergrößert ist, verschieben Sie es durch Klicken und Ziehen mit der Maus seitlich.',
          es: 'Perfil a pantalla completa: cuando está ampliado, haga clic y arrastre con el ratón para moverlo de lado.',
          ja: '全画面のプロファイル：拡大中はマウスでクリックしてドラッグすると左右に動かせます。',
          it: 'Profilo a schermo intero: quando è ingrandito, clicca e trascina con il mouse per spostarlo di lato.',
          ko: '전체 화면 프로필: 확대했을 때 마우스로 클릭해 끌면 옆으로 움직여요.',
          zh: '全屏潜水曲线：放大后，用鼠标点击并拖动即可左右移动。',
        },
        {
          label: 'new',
          fr: 'Sur iPhone, iPad et ordinateur, le carnet affiche « Avion dans … » tant que l’attente avant l’avion n’est pas finie. Touchez-le pour ouvrir Désaturation.',
          en: 'On iPhone, iPad and computer, the logbook shows « Flying in … » until the wait before flying is over. Tap it to open Desaturation.',
          de: 'Auf iPhone, iPad und Computer zeigt das Logbuch « Flug in … », bis die Wartezeit vor dem Fliegen vorbei ist. Tippen Sie darauf, um Desaturierung zu öffnen.',
          es: 'En iPhone, iPad y ordenador, el diario muestra « Vuelo en … » hasta que termina la espera antes de volar. Tóquelo para abrir Desaturación.',
          ja: 'iPhone、iPad、パソコンでも、飛行機までの待ち時間が終わるまでログブックに「搭乗可能まで …」を表示します。タップすると脱飽和を開きます。',
          it: 'Su iPhone, iPad e computer, il logbook mostra « Volo tra … » finché l’attesa prima del volo non è finita. Toccalo per aprire Desaturazione.',
          ko: 'iPhone, iPad, 컴퓨터에서도 비행 전 대기가 끝날 때까지 로그북에 « … 후 비행 가능 »이 표시돼요. 누르면 탈포화가 열려요.',
          zh: '在 iPhone、iPad 和电脑上，飞行前的等待结束之前，日志会显示「…后可乘机」。点按即可打开脱饱和。',
        },
      ],
    },
    {
      title: { fr: 'Entretien', en: 'Maintenance', de: 'Wartung', es: 'Mantenimiento', ja: 'メンテナンス', it: 'Manutenzione', ko: '정비', zh: '保养' },
      lines: [
        {
          label: 'new',
          only: 'plus',
          fr: 'iPad : Profil › Entretien montre les échéances et, à côté, la fiche de la pièce choisie.',
          en: 'iPad: Profile › Maintenance shows what is due and, beside it, the chosen piece of gear.',
          de: 'iPad: Profil › Wartung zeigt die fälligen Termine und daneben das gewählte Ausrüstungsteil.',
          es: 'iPad: Perfil › Mantenimiento muestra los vencimientos y, al lado, la pieza elegida.',
          ja: 'iPad：プロフィール › メンテナンスで期限の一覧と、その横に選んだ器材を表示します。',
          it: 'iPad: Profilo › Manutenzione mostra le scadenze e, accanto, il pezzo scelto.',
          ko: 'iPad: 프로필 › 정비에서 기한 목록과 그 옆에 선택한 장비를 보여 줘요.',
          zh: 'iPad：个人资料 › 保养会显示到期事项，并在旁边显示所选装备。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Tablette Android : le rappel d’entretien porte le nom de la pièce en titre, et « Retirer le rappel » est à l’écart, à gauche.',
          en: 'Android tablet: the maintenance reminder shows the piece’s name as its title, and « Remove the reminder » sits apart, on the left.',
          de: 'Android-Tablet: Die Wartungserinnerung zeigt den Namen des Teils als Titel, und « Erinnerung entfernen » steht abseits, links.',
          es: 'Tableta Android: el recordatorio de mantenimiento lleva el nombre de la pieza como título, y « Quitar el recordatorio » queda aparte, a la izquierda.',
          ja: 'Android タブレット：メンテナンスのリマインダーは器材名をタイトルに表示し、「リマインダーを削除」を左側に離して置きます。',
          it: 'Tablet Android: il promemoria di manutenzione ha come titolo il nome del pezzo, e « Rimuovi il promemoria » è a parte, a sinistra.',
          ko: 'Android 태블릿: 정비 알림의 제목이 장비 이름이 되고, « 알림 삭제 »는 왼쪽에 따로 놓여요.',
          zh: 'Android 平板：保养提醒以装备名称作为标题，「移除提醒」单独放在左侧。',
        },
      ],
    },
    {
      title: { fr: 'Voyages', en: 'Trips', de: 'Reisen', es: 'Viajes', ja: '旅行', it: 'Viaggi', ko: '여행', zh: '旅行' },
      lines: [
        {
          label: 'improved',
          fr: 'Sur une photo de couverture claire, le nom du voyage, ses dates et les boutons restent lisibles.',
          en: 'On a light cover photo, the trip’s name, its dates and the buttons stay readable.',
          de: 'Auf einem hellen Titelbild bleiben der Name der Reise, ihre Daten und die Schaltflächen lesbar.',
          es: 'Sobre una foto de portada clara, el nombre del viaje, sus fechas y los botones siguen legibles.',
          ja: '明るいカバー写真でも、旅行名、日付、ボタンが読みやすくなりました。',
          it: 'Su una foto di copertina chiara, il nome del viaggio, le date e i pulsanti restano leggibili.',
          ko: '밝은 커버 사진에서도 여행 이름, 날짜, 버튼이 잘 보여요.',
          zh: '在浅色封面照片上，旅行名称、日期和按钮依然清晰可读。',
        },
      ],
    },
    {
      title: { fr: 'Faune et flore', en: 'Wildlife', de: 'Tiere und Pflanzen', es: 'Fauna y flora', ja: '動植物', it: 'Fauna e flora', ko: '동식물', zh: '动植物' },
      lines: [
        {
          label: 'improved',
          only: 'plus',
          fr: 'Dans les notes d’une plongée, les espèces observées s’affichent en cartes, avec une grande image.',
          en: 'In a dive’s notes, the species seen show as cards, with a large picture.',
          de: 'In den Notizen eines Tauchgangs erscheinen die beobachteten Arten als Karten mit großem Bild.',
          es: 'En las notas de una inmersión, las especies observadas aparecen como tarjetas, con una imagen grande.',
          ja: 'ダイブのメモで、観察した種が大きな画像付きのカードで表示されます。',
          it: 'Nelle note di un’immersione, le specie osservate appaiono come schede, con un’immagine grande.',
          ko: '다이브 메모에서 관찰한 종이 큰 이미지가 있는 카드로 표시돼요.',
          zh: '在潜水的备注中，观察到的物种以带大图的卡片显示。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Les images des espèces sont plus grandes dans les listes et la recherche.',
          en: 'Species pictures are larger in the lists and the search.',
          de: 'Die Bilder der Arten sind in den Listen und in der Suche größer.',
          es: 'Las imágenes de las especies son más grandes en las listas y la búsqueda.',
          ja: 'リストと検索で、種の画像が大きくなりました。',
          it: 'Le immagini delle specie sono più grandi negli elenchi e nella ricerca.',
          ko: '목록과 검색에서 종 이미지가 더 커졌어요.',
          zh: '列表和搜索中的物种图片更大了。',
        },
      ],
    },
  ],
};
