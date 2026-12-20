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
//   only      who the line is for, when it is not for everyone: 'desktop' (Benthic Bureau), 'mobile' (phone and tablet)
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
      title: MOBILE,
      lines: [
        {
          label: 'new',
          only: 'mobile',
          fr: 'Brevets, téléphone : glissez à gauche ou à droite sur un brevet pour passer au suivant ou au précédent, dans l’ordre de la liste.',
          en: 'Certifications, phone: swipe left or right on a certification to go to the next or previous one, in the list’s order.',
          de: 'Brevets, Telefon: Auf einem Brevet nach links oder rechts wischen, um zum nächsten oder vorherigen zu wechseln, in der Reihenfolge der Liste.',
          es: 'Certificaciones, teléfono: desliza a la izquierda o a la derecha en una certificación para pasar a la siguiente o a la anterior, en el orden de la lista.',
          ja: '認定（スマートフォン）：認定の画面で左右にスワイプすると、一覧の順に次または前の認定に移ります。',
          it: 'Brevetti, telefono: scorri a sinistra o a destra su un brevetto per passare al successivo o al precedente, nell’ordine dell’elenco.',
          ko: '자격증, 휴대폰: 자격증 화면에서 왼쪽이나 오른쪽으로 밀면 목록 순서대로 다음 또는 이전 자격증으로 넘어가요.',
          zh: '潜水证书（手机）：在证书页面左右滑动，可按列表顺序切换到下一个或上一个证书。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Photo d’une carte en plein écran : la luminosité de l’écran ne change plus, et la photo garde son orientation.',
          en: 'Card photo full screen: the screen brightness no longer changes, and the photo keeps its orientation.',
          de: 'Kartenfoto im Vollbild: Die Bildschirmhelligkeit ändert sich nicht mehr, und das Foto behält seine Ausrichtung.',
          es: 'Foto de una tarjeta a pantalla completa: el brillo de la pantalla ya no cambia y la foto mantiene su orientación.',
          ja: 'カード写真の全画面表示：画面の明るさが変わらなくなり、写真は元の向きのまま表示されます。',
          it: 'Foto di una tessera a schermo intero: la luminosità dello schermo non cambia più e la foto mantiene il suo orientamento.',
          ko: '카드 사진 전체 화면: 화면 밝기가 더 이상 바뀌지 않고, 사진이 원래 방향을 유지해요.',
          zh: '卡片照片全屏显示：屏幕亮度不再改变，照片保持原来的方向。',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Formulaires : le clavier ne cache plus les derniers champs. Le champ touché reste visible au-dessus du clavier.',
          en: 'Forms: the keyboard no longer hides the last fields. The field you tap stays visible above the keyboard.',
          de: 'Formulare: Die Tastatur verdeckt die letzten Felder nicht mehr. Das angetippte Feld bleibt über der Tastatur sichtbar.',
          es: 'Formularios: el teclado ya no oculta los últimos campos. El campo que tocas queda visible encima del teclado.',
          ja: 'フォーム：キーボードが最後の項目を隠さなくなりました。タップした項目はキーボードの上に表示されたままです。',
          it: 'Moduli: la tastiera non nasconde più gli ultimi campi. Il campo toccato resta visibile sopra la tastiera.',
          ko: '양식: 키보드가 더 이상 마지막 항목을 가리지 않아요. 누른 항목은 키보드 위에 계속 보여요.',
          zh: '表单：键盘不再遮住最后几个字段；你点按的字段会保持在键盘上方可见。',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Brevets, tablette : la fiche d’un brevet a de nouveau sa flèche de retour et montre la carte à côté des détails.',
          en: 'Certifications, tablet: a certification’s page has its back arrow again and shows the card beside the details.',
          de: 'Brevets, Tablet: Die Seite eines Brevets hat wieder ihren Zurück-Pfeil und zeigt die Karte neben den Angaben.',
          es: 'Certificaciones, tableta: la ficha de una certificación vuelve a tener su flecha de volver y muestra la tarjeta junto a los detalles.',
          ja: '認定（タブレット）：認定の画面に戻る矢印が戻り、カードを詳細の横に表示します。',
          it: 'Brevetti, tablet: la scheda di un brevetto ha di nuovo la freccia indietro e mostra la tessera accanto ai dettagli.',
          ko: '자격증, 태블릿: 자격증 화면에 뒤로 화살표가 다시 생겼고 카드가 세부 정보 옆에 보여요.',
          zh: '潜水证书（平板）：证书页面重新有了返回箭头，并将卡片显示在详细信息旁。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Brevets : un toucher sur la photo de la carte l’affiche en plein écran, plus grande. Glissez à gauche ou à droite pour voir l’autre côté.',
          en: 'Certifications: a tap on the card’s photo shows it full screen, larger; swipe left or right to see the other side.',
          de: 'Brevets: Ein Tippen auf das Foto der Karte zeigt sie größer im Vollbild; nach links oder rechts wischen zeigt die andere Seite.',
          es: 'Certificaciones: un toque en la foto de la tarjeta la muestra a pantalla completa, más grande; desliza a la izquierda o a la derecha para ver el otro lado.',
          ja: '認定：カードの写真をタップすると、より大きく全画面で表示します。左右にスワイプすると裏面を表示します。',
          it: 'Brevetti: un tocco sulla foto della tessera la mostra a schermo intero, più grande; scorri a sinistra o a destra per vedere l’altro lato.',
          ko: '자격증: 카드 사진을 탭하면 더 크게 전체 화면으로 보여요. 왼쪽이나 오른쪽으로 밀면 반대쪽 면이 보여요.',
          zh: '潜水证书：轻点卡片照片即可全屏放大显示；左右滑动可查看另一面。',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Brevets : la carte en plein écran le reste quand on tourne le téléphone, sans la barre de navigation par-dessus.',
          en: 'Certifications: the full-screen card stays full screen when the phone is turned, with no navigation bar over it.',
          de: 'Brevets: Die Karte im Vollbild bleibt im Vollbild, wenn das Telefon gedreht wird, ohne Navigationsleiste darüber.',
          es: 'Certificaciones: la tarjeta a pantalla completa sigue así al girar el teléfono, sin la barra de navegación encima.',
          ja: '認定：全画面のカードは、スマートフォンを回転しても全画面のままで、ナビゲーションバーが重なりません。',
          it: 'Brevetti: la tessera a schermo intero resta tale quando si ruota il telefono, senza la barra di navigazione sopra.',
          ko: '자격증: 전체 화면 카드가 휴대폰을 돌려도 전체 화면을 유지하고 탐색 막대가 위에 겹치지 않아요.',
          zh: '潜水证书：旋转手机时，全屏卡片保持全屏，导航栏不会盖在上面。',
        },
      ],
    },
    {
      title: OTHER,
      lines: [
        {
          label: 'new',
          only: 'plus',
          fr: 'Import d’un fichier MacDive ou UDDF : l’équipement qu’il liste entre dans votre inventaire, chaque pièce une seule fois, et chaque plongée importée garde l’équipement utilisé.',
          en: 'Importing a MacDive or UDDF file: the gear it lists goes into your inventory, each piece once, and each imported dive keeps the gear it used.',
          de: 'Import einer MacDive- oder UDDF-Datei: Die darin aufgeführte Ausrüstung kommt in Ihr Inventar, jedes Teil nur einmal, und jeder importierte Tauchgang behält die verwendete Ausrüstung.',
          es: 'Importación de un archivo de MacDive o UDDF: el equipo que contiene entra en tu inventario, cada pieza una sola vez, y cada inmersión importada conserva el equipo usado.',
          ja: 'MacDive または UDDF ファイルのインポート：ファイルにある器材がインベントリに入ります。同じ器材は1つだけで、インポートした各ダイブには使った器材が記録されます。',
          it: 'Importazione di un file MacDive o UDDF: l’attrezzatura che elenca entra nel tuo inventario, ogni pezzo una sola volta, e ogni immersione importata conserva l’attrezzatura usata.',
          ko: 'MacDive 또는 UDDF 파일 가져오기: 파일에 있는 장비가 인벤토리에 들어가요. 같은 장비는 한 번만 들어가고, 가져온 각 다이브에는 사용한 장비가 남아요.',
          zh: '导入 MacDive 或 UDDF 文件：文件中列出的装备会加入你的装备清单，每件只加一次，每次导入的潜水都会记录所用的装备。',
        },
        {
          label: 'improved',
          fr: 'Brevets : la carte se retourne quand vous passez du recto au verso.',
          en: 'Certifications: the card turns over when you switch between front and back.',
          de: 'Brevets: Die Karte dreht sich um, wenn Sie zwischen Vorder- und Rückseite wechseln.',
          es: 'Certificaciones: la tarjeta se da la vuelta al pasar del anverso al reverso.',
          ja: '認定：表と裏を切り替えると、カードが裏返ります。',
          it: 'Brevetti: la tessera si gira quando passi dal fronte al retro.',
          ko: '자격증: 앞면과 뒷면을 바꾸면 카드가 뒤집혀요.',
          zh: '潜水证书：在正面和背面之间切换时，卡片会翻转。',
        },
        {
          label: 'fixed',
          fr: 'Brevets : le moniteur et son numéro tiennent sur une ligne « Moniteur », sans « (facultatif) ».',
          en: 'Certifications: the instructor and their number share one « Instructor » line, without « (optional) ».',
          de: 'Brevets: Tauchlehrer und Nummer stehen in einer Zeile „Tauchlehrer“, ohne „(optional)“.',
          es: 'Certificaciones: el instructor y su número van en una línea « Instructor », sin « (opcional) ».',
          ja: '認定：インストラクターと番号を「インストラクター」の1行にまとめ、「（任意）」を外しました。',
          it: 'Brevetti: l’istruttore e il suo numero stanno in una riga « Istruttore », senza « (facoltativo) ».',
          ko: '자격증: 강사와 강사 번호가 « 강사 » 한 줄에 표시되고 « (선택) »이 빠졌어요.',
          zh: '潜水证书：教练和教练编号合为一行“教练”，不再显示“（可选）”。',
        },
        {
          label: 'new',
          fr: 'Brevets : la National Association for Cave Diving (NACD) et ses niveaux sont dans la liste des agences.',
          en: 'Certifications: the National Association for Cave Diving (NACD) and its levels are in the list of agencies.',
          de: 'Brevets: Die National Association for Cave Diving (NACD) und ihre Stufen stehen in der Liste der Verbände.',
          es: 'Certificaciones: la National Association for Cave Diving (NACD) y sus niveles están en la lista de agencias.',
          ja: '認定：National Association for Cave Diving（NACD）とそのレベルが指導団体の一覧に入りました。',
          it: 'Brevetti: la National Association for Cave Diving (NACD) e i suoi livelli sono nell’elenco delle didattiche.',
          ko: '자격증: National Association for Cave Diving(NACD)와 그 등급이 교육 단체 목록에 들어갔어요.',
          zh: '潜水证书：National Association for Cave Diving（NACD）及其级别已加入认证机构列表。',
        },
        {
          label: 'fixed',
          fr: 'Importer un fichier : un export de MacDive, de Suunto Dive Manager ou d’un autre carnet n’est plus présenté comme un fichier Subsurface. Le format affiché est lu dans le fichier.',
          en: 'Import a file: an export from MacDive, Suunto Dive Manager or another logbook is no longer shown as a Subsurface file. The format shown is read from the file.',
          de: 'Datei importieren: Ein Export aus MacDive, Suunto Dive Manager oder einem anderen Logbuch wird nicht mehr als Subsurface-Datei angezeigt. Das angezeigte Format wird aus der Datei gelesen.',
          es: 'Importar un archivo: una exportación de MacDive, Suunto Dive Manager u otro cuaderno ya no se muestra como un archivo de Subsurface. El formato mostrado se lee en el archivo.',
          ja: 'ファイルの読み込み：MacDive、Suunto Dive Manager などのログブックから書き出したファイルが、Subsurface のファイルとして表示されなくなりました。表示される形式はファイルの中身から判断します。',
          it: 'Importa un file: un’esportazione da MacDive, Suunto Dive Manager o da un altro logbook non viene più mostrata come un file Subsurface. Il formato mostrato viene letto nel file.',
          ko: '파일 가져오기: MacDive, Suunto Dive Manager 등 다른 로그북에서 내보낸 파일이 더 이상 Subsurface 파일로 표시되지 않아요. 표시되는 형식은 파일 내용에서 읽어요.',
          zh: '导入文件：从 MacDive、Suunto Dive Manager 或其他潜水日志导出的文件不再显示为 Subsurface 文件。显示的格式根据文件内容判断。',
        },
        {
          label: 'fixed',
          fr: 'Import d’un fichier MacDive : une plongée en recycleur CCR ou SCR garde son mode, et une plongée CCR garde ses setpoints.',
          en: 'Importing a MacDive file: a CCR or SCR rebreather dive keeps its mode, and a CCR dive keeps its setpoints.',
          de: 'Import einer MacDive-Datei: Ein Tauchgang mit CCR- oder SCR-Kreislaufgerät behält seinen Modus, und ein CCR-Tauchgang behält seine Setpoints.',
          es: 'Importación de un archivo de MacDive: una inmersión con recirculador CCR o SCR conserva su modo, y una inmersión CCR conserva sus setpoints.',
          ja: 'MacDive ファイルのインポート：CCR または SCR のリブリーザーダイブはそのモードのまま、CCR ダイブはセットポイントも保たれます。',
          it: 'Importazione di un file MacDive: un’immersione con rebreather CCR o SCR mantiene la sua modalità, e un’immersione CCR mantiene i suoi setpoint.',
          ko: 'MacDive 파일 가져오기: CCR 또는 SCR 리브리더 다이브는 모드를 유지하고, CCR 다이브는 셋포인트도 유지해요.',
          zh: '导入 MacDive 文件：CCR 或 SCR 循环呼吸器潜水会保留其模式，CCR 潜水还会保留其设定点。',
        },
      ],
    },
    {
      title: DESKTOP,
      lines: [
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Brevets : la fiche d’un brevet montre la carte à côté des détails, avec sa flèche de retour.',
          en: 'Certifications: a certification’s page shows the card beside the details, with its back arrow.',
          de: 'Brevets: Die Seite eines Brevets zeigt die Karte neben den Angaben, mit dem Zurück-Pfeil.',
          es: 'Certificaciones: la ficha de una certificación muestra la tarjeta junto a los detalles, con su flecha de volver.',
          ja: '認定：認定の画面で、カードを詳細の横に表示し、戻る矢印も付けました。',
          it: 'Brevetti: la scheda di un brevetto mostra la tessera accanto ai dettagli, con la freccia indietro.',
          ko: '자격증: 자격증 화면에서 카드가 세부 정보 옆에 보이고 뒤로 화살표도 있어요.',
          zh: '潜水证书：证书页面将卡片显示在详细信息旁，并带有返回箭头。',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Mac : Réglages s’ouvrent dans la fenêtre principale, comme sous Windows et Linux.',
          en: 'Mac: Settings open in the main window, as on Windows and Linux.',
          de: 'Mac: Die Einstellungen öffnen sich im Hauptfenster, wie unter Windows und Linux.',
          es: 'Mac: los Ajustes se abren en la ventana principal, como en Windows y Linux.',
          ja: 'Mac：設定は Windows や Linux と同じく、メインウインドウで開きます。',
          it: 'Mac: le Impostazioni si aprono nella finestra principale, come su Windows e Linux.',
          ko: 'Mac: Windows와 Linux처럼 설정이 기본 창에서 열려요.',
          zh: 'Mac：设置与 Windows 和 Linux 一样，在主窗口中打开。',
        },
        {
          label: 'fixed',
          only: 'desktop',
          fr: 'Recycleur : les consignes basse et haute ne viennent plus que des données de la plongée. Une plongée sans consigne affiche « — ».',
          en: 'Rebreather: the low and high setpoints now come only from the dive’s data. A dive with no setpoint shows « — ».',
          de: 'Kreislaufgerät: Der untere und der obere Setpoint kommen nur noch aus den Daten des Tauchgangs. Ein Tauchgang ohne Setpoint zeigt « — ».',
          es: 'Recirculador: los setpoints bajo y alto ya solo vienen de los datos de la inmersión. Una inmersión sin setpoint muestra « — ».',
          ja: 'リブリーザー：低・高セットポイントはダイブのデータからのみ表示されます。セットポイントのないダイブには「—」と表示されます。',
          it: 'Rebreather: i setpoint basso e alto ora vengono solo dai dati dell’immersione. Un’immersione senza setpoint mostra « — ».',
          ko: '리브리더: 낮은 설정값과 높은 설정값은 이제 다이브 데이터에서만 가져와요. 설정값이 없는 다이브에는 « — »가 표시돼요.',
          zh: '循环呼吸器：低、高设定点现在只来自潜水数据。没有设定点的潜水显示“—”。',
        },
      ],
    },
    {
      title: ACCOUNT,
      lines: [
        {
          label: 'fixed',
          only: 'plus',
          fr: 'Unités : un appareil qui reçoit le choix Impérial ou Métrique fait sur un autre appareil montre maintenant les bonnes unités sans redémarrer.',
          en: 'Units: a device that receives Imperial or Metric chosen on another device now shows the right units without a restart.',
          de: 'Einheiten: Ein Gerät, das „Imperial“ oder „Metrisch“ von einem anderen Gerät erhält, zeigt jetzt ohne Neustart die richtigen Einheiten.',
          es: 'Unidades: un dispositivo que recibe Imperial o Métrico elegido en otro dispositivo ahora muestra las unidades correctas sin reiniciar.',
          ja: '単位：別のデバイスで選んだヤード・ポンド法またはメートル法を受け取ったデバイスが、再起動しなくても正しい単位を表示するようになりました。',
          it: 'Unità: un dispositivo che riceve Imperiale o Metrico scelto su un altro dispositivo ora mostra le unità giuste senza riavviare.',
          ko: '단위: 다른 기기에서 고른 야드파운드법 또는 미터법을 받은 기기가 이제 다시 시작하지 않아도 올바른 단위를 보여 줘요.',
          zh: '单位：接收在另一台设备上选择的英制或公制的设备，现在无需重启即可显示正确的单位。',
        },
      ],
    },
  ],
  '0.15.0': [
    {
      title: MOBILE,
      lines: [
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Tablette Android à l’horizontale : la carte d’un site est moins haute, et le formulaire d’un nouveau site créé depuis une plongée est plus compact.',
          en: 'Android tablet held sideways: a site’s map is shorter, and the form of a new site made from a dive is more compact.',
          de: 'Android-Tablet im Querformat: Die Karte eines Tauchplatzes ist niedriger, und das Formular für einen neuen Tauchplatz aus einem Tauchgang ist kompakter.',
          es: 'Tableta Android en horizontal: el mapa de un sitio es más bajo y el formulario de un sitio nuevo creado desde una inmersión es más compacto.',
          ja: 'Android タブレットの横向き：ダイブサイトの地図が低くなり、ダイブから作る新しいサイトのフォームがコンパクトになりました。',
          it: 'Tablet Android in orizzontale: la mappa di un sito è più bassa e il modulo di un nuovo sito creato da un’immersione è più compatto.',
          ko: 'Android 태블릿 가로 모드: 사이트 지도의 높이가 낮아지고, 다이브에서 만드는 새 사이트 양식이 더 간결해졌어요.',
          zh: 'Android 平板横屏：潜点地图更矮，从潜水新建潜点的表单更紧凑。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Tablette Android : la recherche du carnet se replie en loupe quand vous faites défiler la liste, comme sur le téléphone.',
          en: 'Android tablet: the logbook search folds into a magnifier when you scroll the list, as on the phone.',
          de: 'Android-Tablet: Die Suche im Logbuch wird beim Scrollen der Liste zur Lupe, wie auf dem Smartphone.',
          es: 'Tableta Android: la búsqueda del diario se pliega en una lupa al desplazar la lista, como en el móvil.',
          ja: 'Android タブレット：リストをスクロールすると、ログブックの検索欄が虫めがねに折りたたまれます（スマートフォンと同じ）。',
          it: 'Tablet Android: la ricerca del logbook si riduce a una lente quando scorri l’elenco, come sul telefono.',
          ko: 'Android 태블릿: 목록을 스크롤하면 로그북 검색창이 돋보기로 접힙니다(휴대폰과 동일).',
          zh: 'Android 平板：滚动列表时，日志的搜索框会收起为放大镜，与手机相同。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Plus de barre d’actions flottante en bas de l’écran : les actions d’une plongée, d’un site et de la sélection sont dans le menu ⋮ en haut.',
          en: 'No more floating action bar at the bottom of the screen: the actions of a dive, a site and the selection are in the ⋮ menu at the top.',
          de: 'Keine schwebende Aktionsleiste mehr unten am Bildschirm: Die Aktionen eines Tauchgangs, eines Tauchplatzes und der Auswahl sind im Menü ⋮ oben.',
          es: 'Ya no hay barra de acciones flotante abajo: las acciones de una inmersión, de un sitio y de la selección están en el menú ⋮ de arriba.',
          ja: '画面下のフローティング操作バーはなくなりました。ダイブ、ダイブサイト、選択中の項目の操作は、上部の ⋮ メニューにあります。',
          it: 'Niente più barra di azioni mobile in fondo allo schermo: le azioni di un’immersione, di un sito e della selezione sono nel menu ⋮ in alto.',
          ko: '화면 아래의 떠 있는 작업 막대가 없어졌어요. 다이빙, 사이트, 선택 항목의 작업은 위쪽 ⋮ 메뉴에 있어요.',
          zh: '屏幕底部不再有浮动操作栏：潜水、潜点和所选项的操作都在顶部的 ⋮ 菜单中。',
        },
      ],
    },
    {
      title: OTHER,
      lines: [
        {
          label: 'improved',
          fr: 'Partager le site : « Fichier » vient maintenant avant « Code QR ».',
          en: 'Share site: « File » now comes before « QR code ».',
          de: 'Tauchplatz teilen: « Datei » steht jetzt vor « QR-Code ».',
          es: 'Compartir el sitio: « Archivo » aparece ahora antes de « Código QR ».',
          ja: 'ダイブサイトを共有：「ファイル」が「QR コード」の前に表示されるようになりました。',
          it: 'Condividi il sito: « File » ora viene prima di « Codice QR ».',
          ko: '다이브 사이트 공유: 이제 「파일」이 「QR 코드」보다 먼저 나와요.',
          zh: '分享潜点：“文件”现在排在“二维码”之前。',
        },
        {
          label: 'improved',
          fr: 'Nouveau site : en quittant par ✕ avec des changements, le dialogue propose seulement Enregistrer ou Quitter.',
          en: 'New site: leaving with ✕ after changes, the dialog only offers Save or Leave.',
          de: 'Neuer Tauchplatz: Beim Verlassen mit ✕ nach Änderungen bietet der Dialog nur Speichern oder Verlassen an.',
          es: 'Nuevo sitio: al salir con ✕ tras hacer cambios, el diálogo solo ofrece Guardar o Salir.',
          ja: '新しいダイブサイト：変更後に ✕ で閉じると、ダイアログには「保存」と「終了」だけが表示されます。',
          it: 'Nuovo sito: uscendo con ✕ dopo delle modifiche, la finestra propone solo Salva o Esci.',
          ko: '새 사이트: 변경 후 ✕로 나가면 대화상자에 저장과 나가기만 표시돼요.',
          zh: '新建潜点：修改后用 ✕ 退出时，对话框只提供“保存”或“退出”。',
        },
        {
          label: 'fixed',
          fr: 'Import de MacDive : un fichier en unités « Canadian » garde ses profondeurs en pieds et ses pressions en psi, au lieu de les lire comme des mètres et des bars.',
          en: 'MacDive import: a file in « Canadian » units keeps its depths in feet and pressures in psi, instead of reading them as metres and bar.',
          de: 'MacDive-Import: Eine Datei in « Canadian »-Einheiten behält ihre Tiefen in Fuß und Drücke in psi, statt sie als Meter und bar zu lesen.',
          es: 'Importación de MacDive: un archivo en unidades « Canadian » conserva sus profundidades en pies y sus presiones en psi, en lugar de leerlas como metros y bar.',
          ja: 'MacDive の読み込み：「Canadian」単位のファイルで、深度をフィート、圧力を psi として正しく読み込むようになりました（メートルや bar と誤読しません）。',
          it: 'Importazione da MacDive: un file in unità « Canadian » mantiene le profondità in piedi e le pressioni in psi, invece di leggerle come metri e bar.',
          ko: 'MacDive 가져오기: « Canadian » 단위 파일의 수심(피트)과 압력(psi)을 미터와 bar로 잘못 읽지 않아요.',
          zh: 'MacDive 导入：“Canadian”单位的文件，深度按英尺、压力按 psi 读取，不再误读为米和 bar。',
        },
        {
          label: 'new',
          fr: 'Profil d’une plongée en plein écran : le bouton ⤢ du profil, ou le téléphone tourné à l’horizontale, puis pincez, glissez ou touchez deux fois pour agrandir une partie.',
          en: 'Dive profile in full screen: the profile’s ⤢ button, or the phone turned sideways, then pinch, drag or double-tap to zoom into a part.',
          de: 'Tauchprofil im Vollbild: die Taste ⤢ am Profil oder das Smartphone quer halten, dann zusammenziehen, ziehen oder zweimal tippen, um einen Teil zu vergrößern.',
          es: 'Perfil de la inmersión en pantalla completa: el botón ⤢ del perfil, o el móvil en horizontal; luego pellizque, deslice o toque dos veces para ampliar una parte.',
          ja: 'ダイブプロファイルを全画面表示：プロファイルの ⤢ ボタン、またはスマートフォンを横向きに。ピンチ、ドラッグ、ダブルタップで一部を拡大できます。',
          it: 'Profilo dell’immersione a schermo intero: il pulsante ⤢ del profilo, o il telefono in orizzontale; poi pizzica, trascina o tocca due volte per ingrandire una parte.',
          ko: '다이브 프로파일 전체 화면: 프로파일의 ⤢ 버튼을 누르거나 휴대폰을 가로로 돌린 뒤, 핀치·드래그·두 번 탭으로 일부를 확대합니다.',
          zh: '全屏查看潜水曲线：点按曲线上的 ⤢ 按钮，或将手机横放；然后双指缩放、拖动或轻点两下即可放大某一段。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Réglages › Équipement › Correction du lest suggéré : choisissez de combien le lest suggéré change après « trop lourd » ou « trop léger » (2 lb ou 1 kg par défaut).',
          en: 'Settings › Equipment › Suggested weight correction: choose how much the suggested weight changes after “too heavy” or “too light” (2 lb or 1 kg by default).',
          de: 'Einstellungen › Ausrüstung › Korrektur des vorgeschlagenen Bleis: Wählen Sie, um wie viel sich das vorgeschlagene Blei nach „zu schwer“ oder „zu leicht“ ändert (standardmäßig 2 lb oder 1 kg).',
          es: 'Ajustes › Equipo › Corrección del lastre sugerido: elige cuánto cambia el lastre sugerido tras «demasiado pesado» o «demasiado ligero» (2 lb o 1 kg por defecto).',
          ja: '設定 › 器材 › 提案ウェイトの補正：「重すぎた」「軽すぎた」のあとに提案ウェイトをどれだけ変えるかを選べます（初期値は 2 lb または 1 kg）。',
          it: 'Impostazioni › Attrezzatura › Correzione della zavorra suggerita: scegli di quanto cambia la zavorra suggerita dopo «troppo pesante» o «troppo leggera» (2 lb o 1 kg di default).',
          ko: '설정 › 장비 › 제안 웨이트 보정: ‘너무 무거웠어요’나 ‘너무 가벼웠어요’ 뒤에 제안 웨이트가 얼마나 바뀔지 고를 수 있어요(기본값 2 lb 또는 1 kg).',
          zh: '设置 › 装备 › 建议配重的调整量：选择在“太重”或“太轻”之后建议配重变化多少（默认 2 lb 或 1 kg）。',
        },
        {
          label: 'fixed',
          fr: 'L’écran d’accueil ne dit plus que la carte des sites marche sans réseau : elle demande une connexion.',
          en: 'The welcome screen no longer says the site map works offline: it needs a connection.',
          de: 'Der Startbildschirm sagt nicht mehr, dass die Karte der Tauchplätze offline funktioniert: Sie braucht eine Verbindung.',
          es: 'La pantalla de bienvenida ya no dice que el mapa de sitios funciona sin conexión: necesita conexión.',
          ja: 'ようこそ画面は、サイトの地図がオフラインで使えるとは言わなくなりました。地図には接続が必要です。',
          it: 'La schermata di benvenuto non dice più che la mappa dei siti funziona offline: serve una connessione.',
          ko: '시작 화면은 더 이상 사이트 지도가 오프라인에서 작동한다고 말하지 않습니다. 지도에는 연결이 필요합니다.',
          zh: '欢迎界面不再说潜点地图可以离线使用：它需要网络连接。',
        },
        {
          label: 'new',
          fr: 'Benthic est maintenant en japonais, italien, coréen et chinois simplifié.',
          en: 'Benthic is now in Japanese, Italian, Korean and Simplified Chinese.',
          de: 'Benthic gibt es jetzt auf Japanisch, Italienisch, Koreanisch und in vereinfachtem Chinesisch.',
          es: 'Benthic ya está en japonés, italiano, coreano y chino simplificado.',
          ja: 'Benthicが日本語、イタリア語、韓国語、簡体字中国語に対応しました。',
          it: 'Benthic ora è disponibile in giapponese, italiano, coreano e cinese semplificato.',
          ko: 'Benthic이 이제 일본어, 이탈리아어, 한국어, 중국어 간체를 지원합니다.',
          zh: 'Benthic 现已支持日语、意大利语、韩语和简体中文。',
        },
        {
          label: 'improved',
          fr: 'La politique de confidentialité est maintenant dans les huit langues, dans l’app et sur le site.',
          en: 'The privacy policy is now in all eight languages, in the app and on the website.',
          de: 'Die Datenschutzerklärung gibt es jetzt in allen acht Sprachen, in der App und auf der Website.',
          es: 'La política de privacidad ya está en los ocho idiomas, en la app y en el sitio web.',
          ja: 'プライバシーポリシーが8言語に対応しました。アプリとウェブサイトの両方で読めます。',
          it: 'L’informativa sulla privacy ora è in tutte e otto le lingue, nell’app e sul sito web.',
          ko: '개인정보 처리방침이 이제 8개 언어로 제공됩니다. 앱과 웹사이트 모두에서 볼 수 있습니다.',
          zh: '隐私政策现已提供全部八种语言版本，应用和网站都可查看。',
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
          ja: '狭いウィンドウでも、インポート、エクスポート、プリントが広いウィンドウと同じように使えます。「列」は表を表示しているときだけ表示されます。',
          it: 'In una finestra stretta, Importa, Esporta e Stampa funzionano come in una larga. Colonne compare solo quando è mostrata la tabella.',
          ko: '좁은 창에서도 가져오기, 내보내기, 프린트가 넓은 창과 똑같이 작동해요. 열은 표가 보일 때만 나타나요.',
          zh: '在窄窗口中，导入、导出和打印与宽窗口中一样可用。“列”仅在显示表格时出现。',
        },
      ],
    },
  ],
};
