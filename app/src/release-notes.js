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
  '0.18.0': [
    {
      title: { fr: 'Autorisations', en: 'Permissions', de: 'Berechtigungen', es: 'Permisos', ja: '許可', it: 'Autorizzazioni', ko: '권한', zh: '权限' },
      lines: [
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Benthic ne demande plus rien au premier lancement : la position, l’appareil photo et le Bluetooth sont demandés à la première utilisation, après une courte explication.',
          en: 'Benthic no longer asks for anything at first launch: location, camera and Bluetooth are asked the first time you use them, after a short explanation.',
          de: 'Benthic fragt beim ersten Start nichts mehr: Position, Kamera und Bluetooth werden bei der ersten Nutzung angefragt, nach einer kurzen Erklärung.',
          es: 'Benthic ya no pide nada en el primer inicio: la posición, la cámara y el Bluetooth se piden la primera vez que se usan, tras una breve explicación.',
          ja: '初回起動時に何も求めなくなりました。位置情報、カメラ、Bluetooth は、初めて使うときに短い説明のあとで求めます。',
          it: 'Benthic non chiede più nulla al primo avvio: posizione, fotocamera e Bluetooth vengono chiesti al primo utilizzo, dopo una breve spiegazione.',
          ko: '처음 실행할 때 아무것도 묻지 않아요. 위치, 카메라, 블루투스는 처음 사용할 때 짧은 설명 뒤에 요청해요.',
          zh: 'Benthic 首次启动时不再请求任何权限：位置、相机和蓝牙会在你首次使用时、简短说明之后才请求。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Une autorisation refusée : un message dit comment la permettre dans les réglages, ou comment continuer sans elle.',
          en: 'A refused permission: a message says how to allow it in the settings, or how to go on without it.',
          de: 'Eine verweigerte Berechtigung: Eine Meldung zeigt, wie sie in den Einstellungen erlaubt wird oder wie es ohne sie weitergeht.',
          es: 'Un permiso denegado: un mensaje indica cómo permitirlo en los ajustes o cómo seguir sin él.',
          ja: '許可を拒否したとき、設定で許可する方法か、許可なしで続ける方法を表示します。',
          it: 'Un’autorizzazione negata: un messaggio spiega come consentirla nelle impostazioni o come proseguire senza.',
          ko: '권한을 거부하면 설정에서 허용하는 방법이나 권한 없이 계속하는 방법을 알려 줘요.',
          zh: '权限被拒绝时，会提示如何在设置中允许，或如何在没有该权限时继续。',
        },
      ],
    },
    {
      title: { fr: 'Carnet vide', en: 'Empty logbook', de: 'Leeres Logbuch', es: 'Diario vacío', ja: '空のログブック', it: 'Logbook vuoto', ko: '빈 로그북', zh: '空日志' },
      lines: [
        {
          label: 'new',
          only: 'mobile',
          fr: '« Explorer un carnet d’exemple » ouvre un carnet d’exemple pour découvrir l’app.',
          en: '“Explore a sample logbook” opens a sample logbook to discover the app.',
          de: '„Ein Beispiel-Logbuch ansehen“ öffnet ein Beispiel-Logbuch, um die App kennenzulernen.',
          es: '“Explorar un diario de ejemplo” abre un diario de ejemplo para descubrir la app.',
          ja: '「サンプルのログブックを見る」で、アプリを試せるサンプルのログブックが開きます。',
          it: '“Esplora un logbook di esempio” apre un logbook di esempio per scoprire l’app.',
          ko: '“샘플 로그북 둘러보기”로 앱을 살펴볼 수 있는 샘플 로그북이 열려요.',
          zh: '“浏览示例日志”会打开一个示例日志，帮助你了解应用。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: '« Télécharger mes plongées » est un bouton bleu, plus facile à repérer.',
          en: '“Download my dives” is a blue button, easier to spot.',
          de: '„Meine Tauchgänge laden“ ist eine blaue Schaltfläche und leichter zu finden.',
          es: '“Descargar mis inmersiones” es un botón azul, más fácil de ver.',
          ja: '「ダイブをダウンロード」は青いボタンになり、見つけやすくなりました。',
          it: '“Scarica le mie immersioni” è un pulsante blu, più facile da trovare.',
          ko: '“내 다이빙 내려받기”가 파란 버튼이 되어 찾기 쉬워졌어요.',
          zh: '“下载我的潜水”现在是蓝色按钮，更容易找到。',
        },
      ],
    },
    {
      title: { fr: 'Astuces', en: 'Tips', de: 'Tipps', es: 'Consejos', ja: 'ヒント', it: 'Suggerimenti', ko: '팁', zh: '提示' },
      lines: [
        {
          label: 'new',
          fr: 'Une bulle signale une fonction peu visible, une seule fois : sélection de plusieurs plongées, valeurs du profil, champs gris, rappels d’entretien. Réglages › Affichage › Aide les coupe ou les fait revoir.',
          en: 'A bubble points out a hidden feature, once: selecting several dives, profile values, grey fields, service reminders. Settings › Display › Help turns them off or shows them again.',
          de: 'Eine Blase zeigt einmal auf eine versteckte Funktion: mehrere Tauchgänge auswählen, Profilwerte, graue Felder, Wartungserinnerungen. Einstellungen › Anzeige › Hilfe schaltet sie aus oder zeigt sie erneut.',
          es: 'Una burbuja señala una función poco visible, una sola vez: seleccionar varias inmersiones, valores del perfil, campos grises, recordatorios de mantenimiento. Ajustes › Pantalla › Ayuda las desactiva o las vuelve a mostrar.',
          ja: '目立たない機能を吹き出しで一度だけ案内します（複数ダイブの選択、プロファイルの値、グレーの項目、メンテナンスのリマインダー）。設定 › 表示 › ヘルプでオフにしたり、もう一度表示したりできます。',
          it: 'Un fumetto segnala una funzione poco visibile, una sola volta: selezione di più immersioni, valori del profilo, campi grigi, promemoria di manutenzione. Impostazioni › Schermo › Aiuto li disattiva o li mostra di nuovo.',
          ko: '잘 보이지 않는 기능을 말풍선으로 한 번만 알려 줘요: 여러 다이빙 선택, 프로필 값, 회색 칸, 정비 알림. 설정 › 화면 › 도움말에서 끄거나 다시 볼 수 있어요.',
          zh: '气泡会提示一次不易发现的功能：多选潜水、剖面数值、灰色字段、保养提醒。可在“设置 › 显示 › 帮助”中关闭或重新显示。',
        },
        {
          label: 'improved',
          fr: 'Les phrases d’aide permanentes sous le profil et au-dessus des champs d’une plongée sont retirées.',
          en: 'The permanent help lines under the profile and above a dive’s fields are gone.',
          de: 'Die festen Hilfezeilen unter dem Profil und über den Feldern eines Tauchgangs sind entfernt.',
          es: 'Se quitan las frases de ayuda fijas bajo el perfil y sobre los campos de una inmersión.',
          ja: 'プロファイルの下とダイブの項目の上にあった常設のヘルプ文を削除しました。',
          it: 'Le frasi di aiuto fisse sotto il profilo e sopra i campi di un’immersione sono state tolte.',
          ko: '프로필 아래와 다이빙 칸 위에 늘 있던 도움말 문장을 없앴어요.',
          zh: '移除了剖面下方和潜水字段上方的常驻帮助文字。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Une pièce d’équipement sans rappel montre une carte Entretien avec « Noter un entretien » et « Ajouter un rappel ».',
          en: 'A piece of gear with no reminder shows a Service card with « Note a service » and « Add a reminder ».',
          de: 'Ein Ausrüstungsteil ohne Erinnerung zeigt eine Karte Wartung mit « Wartung notieren » und « Erinnerung hinzufügen ».',
          es: 'Una pieza de equipo sin recordatorio muestra una tarjeta Mantenimiento con « Anotar un mantenimiento » y « Añadir un recordatorio ».',
          ja: 'リマインダーのない器材に、「サービスを記録」と「リマインダーを追加」のあるメンテナンスカードを表示します。',
          it: 'Un pezzo di attrezzatura senza promemoria mostra una scheda Manutenzione con « Registra una manutenzione » e « Aggiungi un promemoria ».',
          ko: '알림이 없는 장비에 「정비 기록」과 「알림 추가」가 있는 정비 카드가 보여요.',
          zh: '没有提醒的装备会显示“保养”卡片，带有“记录一次保养”和“添加提醒”。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Téléphone, entretien d’une pièce : son type et son nom en grand, le crayon et le menu ⋮ en haut, l’historique dans une carte.',
          en: 'Phone, a piece’s service page: its type and name in large type, the pencil and the ⋮ menu at the top, the history in a card.',
          de: 'Smartphone, Wartung eines Teils: Typ und Name groß, Stift und Menü ⋮ oben, der Verlauf in einer Karte.',
          es: 'Móvil, mantenimiento de una pieza: su tipo y su nombre en grande, el lápiz y el menú ⋮ arriba, el historial en una tarjeta.',
          ja: 'スマートフォンの器材メンテナンス画面：種類と名前を大きく表示し、上部に鉛筆と ⋮ メニュー、履歴はカードにまとめました。',
          it: 'Telefono, manutenzione di un pezzo: tipo e nome in grande, la matita e il menu ⋮ in alto, lo storico in una scheda.',
          ko: '휴대폰의 장비 정비 화면: 종류와 이름을 크게, 위에 연필과 ⋮ 메뉴, 이력은 카드에 담았어요.',
          zh: '手机上的装备保养页：类型和名称以大字显示，顶部有铅笔和 ⋮ 菜单，历史记录放在卡片中。',
        },
      ],
    },
    {
      title: { fr: 'Équipement', en: 'Equipment', de: 'Ausrüstung', es: 'Equipo', ja: '器材', it: 'Attrezzatura', ko: '장비', zh: '装备' },
      lines: [
        {
          label: 'new',
          only: 'plus',
          fr: 'La carte Kit d’une plongée propose « Mettre à jour » le kit avec l’équipement de la plongée, ou « Nouveau kit », chacun avec « Annuler ». Les plongées passées gardent leur équipement.',
          en: 'A dive’s Kit card offers « Update » the kit with the dive’s equipment, or « New kit », each with « Undo ». Past dives keep their equipment.',
          de: 'Die Karte Set eines Tauchgangs bietet « Aktualisieren » des Sets mit der Ausrüstung des Tauchgangs oder « Neues Set » an, jeweils mit « Rückgängig ». Frühere Tauchgänge behalten ihre Ausrüstung.',
          es: 'La tarjeta Kit de una inmersión ofrece « Actualizar » el kit con el equipo de la inmersión, o « Nuevo kit », cada uno con « Deshacer ». Las inmersiones pasadas conservan su equipo.',
          ja: 'ダイブのキットのカードで、ダイブの器材でキットを「更新」するか「新しいキット」を作れます（どちらも取り消し可能）。過去のダイブの器材は変わりません。',
          it: 'La scheda Kit di un’immersione propone « Aggiorna » il kit con l’attrezzatura dell’immersione, o « Nuovo kit », ciascuno con « Annulla ». Le immersioni passate mantengono la loro attrezzatura.',
          ko: '다이빙의 키트 카드에서 다이빙 장비로 키트를 「업데이트」하거나 「새 키트」를 만들 수 있어요(둘 다 취소 가능). 지난 다이빙의 장비는 그대로예요.',
          zh: '潜水的“套组”卡片可用该潜水的装备“更新”套组，或创建“新套组”，都可以撤销。过去的潜水保留各自的装备。',
        },
        {
          label: 'fixed',
          fr: 'Le nombre de plongées d’un ordinateur ne compte plus celles d’un autre modèle dont le nom contient le sien (par exemple « Perdix » et « Perdix AI »).',
          en: 'A dive computer’s dive count no longer includes the dives of another model whose name contains its own (for example « Perdix » and « Perdix AI »).',
          de: 'Die Zahl der Tauchgänge eines Computers zählt nicht mehr die eines anderen Modells mit, dessen Name seinen enthält (zum Beispiel „Perdix“ und „Perdix AI“).',
          es: 'El número de inmersiones de un ordenador ya no cuenta las de otro modelo cuyo nombre contiene el suyo (por ejemplo «Perdix» y «Perdix AI»).',
          ja: 'ダイブコンピューターのダイブ数に、名前にその名前を含む別のモデル（例：「Perdix」と「Perdix AI」）のダイブが数えられなくなりました。',
          it: 'Il numero di immersioni di un computer non conta più quelle di un altro modello il cui nome contiene il suo (per esempio «Perdix» e «Perdix AI»).',
          ko: '다이브 컴퓨터의 다이빙 수에 이름에 그 이름이 들어간 다른 모델(예: 「Perdix」와 「Perdix AI」)의 다이빙이 더 이상 포함되지 않아요.',
          zh: '潜水电脑的潜水次数不再计入名称包含其名称的另一型号的潜水（例如「Perdix」和「Perdix AI」）。',
        },
      ],
    },
    {
      title: { fr: 'Planificateur', en: 'Planner', de: 'Planer', es: 'Planificador', ja: 'プランナー', it: 'Pianificatore', ko: '플래너', zh: '计划器' },
      lines: [
        {
          label: 'improved',
          fr: 'Le planificateur ouvert depuis une plongée : le bouton s’appelle « Simplifier le profil » et montre une icône de profil.',
          en: 'The planner opened from a dive: the button is called « Simplify the profile » and shows a profile icon.',
          de: 'Der Planer aus einem Tauchgang heraus: Die Schaltfläche heißt « Profil vereinfachen » und zeigt ein Profilsymbol.',
          es: 'El planificador abierto desde una inmersión: el botón se llama « Simplificar el perfil » y muestra un icono de perfil.',
          ja: 'ダイブから開いたプランナー：ボタン名が「プロファイルを簡略化」になり、プロファイルのアイコンが付きました。',
          it: 'Il pianificatore aperto da un’immersione: il pulsante si chiama « Semplifica il profilo » e mostra un’icona del profilo.',
          ko: '다이빙에서 연 플래너: 버튼 이름이 「프로파일 단순화」로 바뀌고 프로필 아이콘이 생겼어요.',
          zh: '从潜水打开的计划器：按钮改名为“简化剖面”，并显示剖面图标。',
        },
      ],
    },
    {
      title: { fr: 'Faune et flore', en: 'Wildlife', de: 'Tiere und Pflanzen', es: 'Fauna y flora', ja: '動植物', it: 'Fauna e flora', ko: '동식물', zh: '动植物' },
      lines: [
        {
          label: 'new',
          only: 'plus',
          fr: 'Page d’une espèce : nouvelle section « Répartition », avec les régions d’eau douce et les mers où elle a été signalée. La zone du site de plongée vient en premier.',
          en: 'Species page: new “Distribution” section, with the freshwater regions and seas where the species was reported. The dive site’s area comes first.',
          de: 'Artenseite: neuer Abschnitt „Verbreitung“ mit den Süßwasserregionen und Meeren, in denen die Art gemeldet wurde. Das Gebiet des Tauchplatzes steht zuerst.',
          es: 'Página de una especie: nueva sección «Distribución», con las regiones de agua dulce y los mares donde se ha registrado. La zona del sitio de buceo aparece primero.',
          ja: '種のページ：新しい「分布」欄に、記録のある淡水域と海域を表示します。ダイブサイトの区域が先頭です。',
          it: 'Pagina di una specie: nuova sezione «Distribuzione», con le regioni d’acqua dolce e i mari in cui è stata segnalata. La zona del sito di immersione viene per prima.',
          ko: '종 페이지: 새 「분포」 항목에 기록된 담수 지역과 해역을 보여 줘요. 다이빙 사이트의 지역이 맨 위에 있어요.',
          zh: '物种页面：新增「分布」部分，列出有记录的淡水区域和海域；潜点所在区域排在最前。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Ajouter une espèce : les résultats sont groupés en « Signalées dans cette région » et « Ailleurs ».',
          en: 'Add a species: results are grouped into “Reported in this region” and “Elsewhere”.',
          de: 'Art hinzufügen: Die Ergebnisse sind in „In dieser Region gemeldet“ und „Anderswo“ gruppiert.',
          es: 'Añadir una especie: los resultados se agrupan en «Registradas en esta región» y «En otros lugares».',
          ja: '種を追加：結果が「この地域で記録あり」と「その他の地域」に分かれて表示されます。',
          it: 'Aggiungi una specie: i risultati sono raggruppati in «Segnalate in questa regione» e «Altrove».',
          ko: '종 추가: 결과가 「이 지역에서 기록됨」과 「다른 지역」으로 나뉘어 나와요.',
          zh: '添加物种：结果分为「本区域有记录」和「其他地区」两组。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Ajouter une espèce : en eau douce, les espèces vivant près du site de plongée viennent en premier selon des régions d’eau douce plus précises.',
          en: 'Add a species: in fresh water, species living near the dive site come first, using more precise freshwater regions.',
          de: 'Art hinzufügen: Im Süßwasser stehen Arten aus der Nähe des Tauchplatzes oben, nach genaueren Süßwasserregionen.',
          es: 'Añadir una especie: en agua dulce, las especies que viven cerca del sitio de buceo aparecen primero, según regiones de agua dulce más precisas.',
          ja: '種を追加：淡水では、より細かい淡水域の区分で、ポイント周辺に生息する種が先に表示されます。',
          it: 'Aggiungi una specie: in acqua dolce, le specie che vivono vicino al sito compaiono per prime, secondo regioni d’acqua dolce più precise.',
          ko: '종 추가: 담수에서는 더 세밀한 담수 지역 구분에 따라 다이빙 포인트 근처에 사는 종이 먼저 나와요.',
          zh: '添加物种：在淡水中，按更精确的淡水区域划分，潜点附近的物种排在前面。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Ajouter une espèce : le champ de recherche reste en haut quand on fait défiler les résultats.',
          en: 'Add a species: the search field stays at the top while you scroll the results.',
          de: 'Art hinzufügen: Das Suchfeld bleibt oben, während Sie durch die Ergebnisse scrollen.',
          es: 'Añadir una especie: el campo de búsqueda se queda arriba al desplazar los resultados.',
          ja: '種を追加：結果をスクロールしても検索欄が上に残ります。',
          it: 'Aggiungi una specie: il campo di ricerca resta in alto mentre scorri i risultati.',
          ko: '종 추가: 결과를 스크롤해도 검색 칸이 위에 그대로 있어요.',
          zh: '添加物种：滚动结果时，搜索框会停留在顶部。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Sans réseau, la recherche d’espèces couvre 3 000 espèces au lieu de 1 200.',
          en: 'Without a network, species search covers 3,000 species instead of 1,200.',
          de: 'Ohne Netz durchsucht die Artensuche 3.000 statt 1.200 Arten.',
          es: 'Sin red, la búsqueda de especies abarca 3000 especies en lugar de 1200.',
          ja: 'オフラインでも、種の検索が1,200種から3,000種に広がりました。',
          it: 'Senza rete, la ricerca delle specie copre 3.000 specie invece di 1.200.',
          ko: '네트워크가 없어도 종 검색이 1,200종에서 3,000종으로 늘었어요.',
          zh: '无网络时，物种搜索范围从1200种扩大到3000种。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'L’app est plus légère : la liste des espèces sans réseau se télécharge avec Benthic+, dans la langue de l’app, avec les photos. Les grandes photos arrivent en Wi-Fi.',
          en: 'The app is lighter: the species list for use without a network downloads with Benthic+, in the app’s language, with photos. Large photos come over Wi-Fi.',
          de: 'Die App ist leichter: Die Artenliste für die Nutzung ohne Netz wird mit Benthic+ heruntergeladen, in der Sprache der App, mit Fotos. Große Fotos kommen über WLAN.',
          es: 'La app es más ligera: la lista de especies para usar sin red se descarga con Benthic+, en el idioma de la app, con fotos. Las fotos grandes llegan por Wi-Fi.',
          ja: 'アプリが軽くなりました。オフライン用の種リストは Benthic+ でアプリの言語のまま写真付きでダウンロードされます。大きな写真は Wi-Fi で届きます。',
          it: 'L’app è più leggera: l’elenco delle specie da usare senza rete si scarica con Benthic+, nella lingua dell’app, con le foto. Le foto grandi arrivano con il Wi-Fi.',
          ko: '앱이 가벼워졌어요. 오프라인용 종 목록은 Benthic+로 앱 언어에 맞춰 사진과 함께 내려받아요. 큰 사진은 Wi-Fi에서 받아요.',
          zh: '应用更轻了：离线物种列表随 Benthic+ 按应用语言下载，并附带照片。大图在 Wi-Fi 下下载。',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: '« Ajouter une espèce » ne dit plus « Sans réseau » quand le réseau marche mais que le serveur de Benthic ne répond pas.',
          en: '“Add a species” no longer says “No network” when the network works but the Benthic server does not respond.',
          de: '„Art hinzufügen“ zeigt nicht mehr „Ohne Netz“, wenn das Netz funktioniert, aber der Benthic-Server nicht antwortet.',
          es: '«Añadir una especie» ya no dice «Sin red» cuando la red funciona pero el servidor de Benthic no responde.',
          ja: '「種を追加」で、ネットワークは使えるのに Benthic のサーバーが応答しないとき、「ネットワークなし」と表示されなくなりました。',
          it: '«Aggiungi una specie» non dice più «Senza rete» quando la rete funziona ma il server di Benthic non risponde.',
          ko: '네트워크는 되는데 Benthic 서버가 응답하지 않을 때 「종 추가」에 더 이상 「네트워크 없음」이 표시되지 않아요.',
          zh: '网络正常但 Benthic 服务器无响应时，「添加物种」不再显示「无网络」。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'En ajoutant une espèce à une plongée, les espèces qui vivent près du site viennent en premier.',
          en: 'When you add a species to a dive, species that live near the site come first.',
          de: 'Beim Hinzufügen einer Art zu einem Tauchgang stehen Arten, die in der Nähe des Tauchplatzes leben, oben.',
          es: 'Al añadir una especie a una inmersión, las especies que viven cerca del sitio aparecen primero.',
          ja: 'ダイビングに種を追加するとき、ポイントの近くにすむ種が先に表示されます。',
          it: 'Quando aggiungi una specie a un’immersione, le specie che vivono vicino al sito compaiono per prime.',
          ko: '다이빙에 종을 추가할 때 포인트 근처에 사는 종이 먼저 나와요.',
          zh: '为潜水添加物种时，生活在潜点附近的物种排在前面。',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: 'Ajouter une espèce : un nom commun que portent plusieurs espèces n’en place plus une seule en tête des résultats.',
          en: 'Add a species: a common name shared by several species no longer puts just one of them at the top of the results.',
          de: 'Art hinzufügen: Ein Trivialname, den mehrere Arten tragen, setzt nicht mehr nur eine von ihnen an die Spitze der Ergebnisse.',
          es: 'Añadir una especie: un nombre común que comparten varias especies ya no pone solo una de ellas al principio de los resultados.',
          ja: '種を追加：複数の種に共通する一般名で、そのうち 1 種だけが結果の先頭に出ることはなくなりました。',
          it: 'Aggiungi una specie: un nome comune condiviso da più specie non mette più una sola di esse in cima ai risultati.',
          ko: '종 추가: 여러 종이 함께 쓰는 일반 이름으로 검색해도 그중 한 종만 맨 위에 나오지 않아요.',
          zh: '添加物种：多个物种共用的俗名不再只把其中一种排在结果最前面。',
        },
      ],
    },
    {
      title: { fr: 'Détail d’une plongée', en: 'Dive details', de: 'Tauchgangsdetails', es: 'Detalle de la inmersión', ja: 'ダイブの詳細', it: 'Dettaglio dell’immersione', ko: '다이브 상세', zh: '潜水详情' },
      lines: [
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Tourner le téléphone n’ouvre plus le profil de plongée en plein écran : le bouton ⤢ l’ouvre.',
          en: 'Turning the phone no longer opens the dive profile full screen: the ⤢ button does.',
          de: 'Das Drehen des Telefons öffnet das Tauchprofil nicht mehr im Vollbild: Das tut die Taste ⤢.',
          es: 'Girar el teléfono ya no abre el perfil de la inmersión a pantalla completa: lo abre el botón ⤢.',
          ja: 'スマートフォンを横にしても、ダイブプロファイルが全画面で開かなくなりました。⤢ ボタンで開きます。',
          it: 'Ruotare il telefono non apre più il profilo dell’immersione a schermo intero: lo apre il pulsante ⤢.',
          ko: '휴대폰을 돌려도 다이브 프로필이 전체 화면으로 열리지 않아요. ⤢ 버튼으로 열어요.',
          zh: '旋转手机不再全屏打开潜水剖面图，请使用 ⤢ 按钮。',
        },
        {
          label: 'fixed',
          fr: 'Une étiquette « B+ » ne s’affiche plus par erreur à côté de certains titres (Photos et vidéos, Faune et flore, carte des sites).',
          en: 'A « B+ » label no longer shows by mistake next to some titles (Photos and videos, Wildlife, the site map).',
          de: 'Ein Etikett « B+ » erscheint nicht mehr versehentlich neben einigen Titeln (Fotos und Videos, Tiere und Pflanzen, Karte der Tauchplätze).',
          es: 'Una etiqueta « B+ » ya no aparece por error junto a algunos títulos (Fotos y vídeos, Fauna y flora, mapa de sitios).',
          ja: '一部の見出し（写真と動画、動植物、ポイントの地図）の横に「B+」ラベルが誤って表示されなくなりました。',
          it: 'Un’etichetta « B+ » non compare più per errore accanto ad alcuni titoli (Foto e video, Fauna e flora, mappa dei siti).',
          ko: '일부 제목(사진과 동영상, 동식물, 포인트 지도) 옆에 「B+」 표시가 잘못 나오지 않아요.',
          zh: '部分标题（照片和视频、动植物、潜点地图）旁不再误显示“B+”标签。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Sur téléphone, les onglets Informations, Équipement, Gaz, Notes et Carte montrent chacun leur propre contenu, au lieu d’une seule longue page.',
          en: 'On phones, the Information, Equipment, Gas, Notes and Map tabs each show their own content, instead of one long page.',
          de: 'Auf dem Telefon zeigen die Tabs Informationen, Ausrüstung, Gas, Notizen und Karte jeweils ihren eigenen Inhalt statt einer langen Seite.',
          es: 'En el teléfono, las pestañas Información, Equipo, Gas, Notas y Mapa muestran cada una su propio contenido, en lugar de una sola página larga.',
          ja: 'スマートフォンでは、情報・器材・ガス・メモ・地図の各タブが、1つの長いページではなくそれぞれの内容を表示します。',
          it: 'Sul telefono, le schede Informazioni, Attrezzatura, Gas, Note e Mappa mostrano ciascuna il proprio contenuto, invece di un’unica pagina lunga.',
          ko: '휴대폰에서 정보, 장비, 기체, 메모, 지도 탭이 긴 한 페이지 대신 각자의 내용을 보여 줘요.',
          zh: '在手机上，“信息”“装备”“气体”“笔记”和“地图”标签各自显示自己的内容，不再是一整页长页面。',
        },
      ],
    },
    {
      title: { fr: 'Voyages', en: 'Trips', de: 'Reisen', es: 'Viajes', ja: '旅行', it: 'Viaggi', ko: '여행', zh: '旅行' },
      lines: [
        {
          label: 'fixed',
          fr: 'La liste des voyages ne provoque plus d’erreur quand le dernier voyage a une photo de couverture.',
          en: 'The trip list no longer causes an error when the latest trip has a cover photo.',
          de: 'Die Reiseliste verursacht keinen Fehler mehr, wenn die neueste Reise ein Titelfoto hat.',
          es: 'La lista de viajes ya no provoca un error cuando el último viaje tiene una foto de portada.',
          ja: '最新の旅行にカバー写真があるとき、旅行の一覧でエラーが起きなくなりました。',
          it: 'L’elenco dei viaggi non causa più un errore quando l’ultimo viaggio ha una foto di copertina.',
          ko: '최근 여행에 커버 사진이 있을 때 여행 목록에서 오류가 나지 않아요.',
          zh: '最新的旅行有封面照片时，旅行列表不再出错。',
        },
      ],
    },
  ],
};
