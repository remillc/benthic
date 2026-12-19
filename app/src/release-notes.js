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
  '0.14.0': [
    {
      title: { fr: 'Carnet et Sites', en: 'Logbook and Sites', de: 'Logbuch und Tauchplätze', es: 'Diario y Sitios', ja: 'ログブックとサイト', it: 'Logbook e siti', ko: '로그북과 사이트', zh: '日志与潜点' },
      lines: [
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Sur téléphone, l’en-tête bleu se replie d’un seul geste quand vous faites défiler la liste vers le bas, et se déplie quand vous remontez. Il ne reste plus à moitié replié.',
          en: 'On a phone, the blue header folds in one motion when you scroll the list down, and unfolds when you scroll back up. It no longer stays half folded.',
          de: 'Auf dem Telefon klappt die blaue Kopfzeile in einer Bewegung ein, wenn Sie die Liste nach unten scrollen, und klappt beim Zurückscrollen wieder auf. Sie bleibt nicht mehr halb eingeklappt.',
          es: 'En el teléfono, el encabezado azul se pliega de una vez al desplazar la lista hacia abajo y se despliega al volver arriba. Ya no se queda medio plegado.',
          ja: 'スマートフォンでは、リストを下にスクロールすると青いヘッダーが一度に折りたたまれ、上に戻すと開きます。半分だけ折りたたまれたままになることはなくなりました。',
          it: 'Sul telefono, l’intestazione blu si chiude in un solo gesto quando scorri l’elenco verso il basso e si riapre quando torni su. Non resta più a metà.',
          ko: '휴대폰에서는 목록을 아래로 스크롤하면 파란 머리글이 한 번에 접히고, 다시 올리면 펼쳐집니다. 더 이상 반쯤 접힌 채로 남지 않습니다.',
          zh: '在手机上，向下滚动列表时蓝色标题栏会一次性收起，向上滚动时再展开，不会再停在半收起的状态。',
        },
      ],
    },
    {
      title: { fr: 'Voyages', en: 'Trips', de: 'Reisen', es: 'Viajes', ja: '旅行', it: 'Viaggi', ko: '여행', zh: '旅行' },
      lines: [
        {
          label: 'improved',
          only: 'plus',
          fr: 'Fuseau horaire d’un voyage : le décalage des heures est proposé aussi pour les plongées téléchargées après votre réponse.',
          en: 'Trip time zone: the time shift is also offered for the dives downloaded after you answered.',
          de: 'Zeitzone einer Reise: Die Zeitverschiebung wird auch für Tauchgänge angeboten, die nach Ihrer Antwort heruntergeladen wurden.',
          es: 'Zona horaria de un viaje: el ajuste de hora también se ofrece para las inmersiones descargadas después de tu respuesta.',
          ja: '旅行のタイムゾーン：回答のあとにダウンロードしたダイブにも、時刻のずれの修正が提案されます。',
          it: 'Fuso orario di un viaggio: lo spostamento dell’ora viene proposto anche per le immersioni scaricate dopo la tua risposta.',
          ko: '여행의 시간대: 답한 뒤에 다운로드한 다이브에도 시간 이동이 제안됩니다.',
          zh: '旅行时区：在您回答之后下载的潜水也会提示调整时差。',
        },
        {
          label: 'new',
          fr: 'Voyage ouvert depuis le Carnet : le nombre de plongées, le temps sous l’eau, la plus grande profondeur et la carte des sites, dans l’ordre des plongées.',
          en: 'A trip opened from the Logbook: the number of dives, the time under water, the greatest depth and the map of the sites, in dive order.',
          de: 'Eine Reise, aus dem Logbuch geöffnet: Anzahl der Tauchgänge, Zeit unter Wasser, größte Tiefe und die Karte der Tauchplätze in Tauchgang-Reihenfolge.',
          es: 'Un viaje abierto desde el Diario: el número de inmersiones, el tiempo bajo el agua, la mayor profundidad y el mapa de los sitios, en el orden de las inmersiones.',
          ja: 'ログブックから開いた旅行には、ダイブ数、水中にいた時間、最大水深、サイトの地図がダイブ順に表示されます。',
          it: 'Un viaggio aperto dal Logbook: il numero di immersioni, il tempo sott’acqua, la profondità massima e la mappa dei siti, nell’ordine delle immersioni.',
          ko: '로그북에서 연 여행에는 다이브 수, 수중 시간, 최대 수심, 사이트 지도가 다이브 순서대로 표시됩니다.',
          zh: '从日志中打开的旅行：潜水次数、水下时间、最大深度和潜点地图，按潜水顺序显示。',
        },
      ],
    },
    {
      title: { fr: 'Téléchargement', en: 'Download', de: 'Herunterladen', es: 'Descarga', ja: 'ダウンロード', it: 'Download', ko: '다운로드', zh: '下载' },
      lines: [
        {
          label: 'new',
          fr: 'Les plongées notées à la main se fusionnent avec celles de l’ordinateur de plongée, après un téléchargement ou une importation. L’ordinateur fournit les mesures, et le site, les compagnons, les notes et les photos restent.',
          en: 'Dives noted by hand merge with the dive computer’s dives after a download or an import. The computer gives the measurements, and the site, buddies, notes and photos stay.',
          de: 'Von Hand notierte Tauchgänge werden nach dem Herunterladen oder Importieren mit denen des Tauchcomputers zusammengeführt. Der Computer liefert die Messwerte, Tauchplatz, Buddys, Notizen und Fotos bleiben.',
          es: 'Las inmersiones anotadas a mano se fusionan con las del ordenador de buceo tras una descarga o una importación. El ordenador da las medidas, y el sitio, los compañeros, las notas y las fotos se mantienen.',
          ja: '手で記録したダイブは、ダウンロードまたはインポートのあと、ダイブコンピュータのダイブと統合されます。測定値はコンピュータのものになり、サイト、バディ、メモ、写真はそのまま残ります。',
          it: 'Le immersioni annotate a mano si uniscono a quelle del computer subacqueo dopo uno scaricamento o un’importazione. Le misure vengono dal computer; sito, compagni, note e foto restano.',
          ko: '손으로 기록한 다이브는 다운로드나 가져오기 후 다이브 컴퓨터의 다이브와 합쳐집니다. 측정값은 컴퓨터의 것이 되고, 사이트, 버디, 메모, 사진은 그대로 남습니다.',
          zh: '手动记录的潜水会在下载或导入后与潜水电脑表的潜水合并。测量数据来自电脑表，潜点、潜伴、备注和照片都会保留。',
        },
        {
          label: 'new',
          fr: 'Quand le nombre de plongées diffère, vous choisissez la note de chaque plongée téléchargée.',
          en: 'When the number of dives differs, you choose the note of each downloaded dive.',
          de: 'Wenn die Anzahl der Tauchgänge abweicht, wählen Sie die Notiz jedes heruntergeladenen Tauchgangs.',
          es: 'Cuando el número de inmersiones no coincide, eliges la nota de cada inmersión descargada.',
          ja: 'ダイブ数が異なるときは、ダウンロードしたダイブごとにメモを選べます。',
          it: 'Quando il numero di immersioni è diverso, scegli la nota di ogni immersione scaricata.',
          ko: '다이브 수가 다를 때는 다운로드한 다이브마다 메모를 고릅니다.',
          zh: '潜水次数不一致时，您可以为每次下载的潜水选择备注。',
        },
        {
          label: 'improved',
          fr: 'Un ordinateur de plongée sans photo montre le logo de sa marque, sinon un dessin de montre de plongée.',
          en: 'A dive computer without a photo shows its brand’s logo, else a drawing of a dive watch.',
          de: 'Ein Tauchcomputer ohne Foto zeigt das Logo seiner Marke, sonst die Zeichnung einer Tauchuhr.',
          es: 'Un ordenador de buceo sin foto muestra el logotipo de su marca o, si no, el dibujo de un reloj de buceo.',
          ja: '写真のないダイブコンピュータには、ブランドのロゴが表示されます。ロゴもない場合はダイブウォッチのイラストが表示されます。',
          it: 'Un computer subacqueo senza foto mostra il logo della sua marca, altrimenti il disegno di un orologio subacqueo.',
          ko: '사진이 없는 다이브 컴퓨터는 브랜드 로고를, 로고도 없으면 다이브 워치 그림을 보여줍니다.',
          zh: '没有照片的潜水电脑表会显示其品牌标志，否则显示潜水表的图案。',
        },
        {
          label: 'improved',
          fr: 'Photos de 129 autres modèles d’ordinateurs de plongée, et 32 photos corrigées.',
          en: 'Photos of 129 more dive computer models, and 32 corrected photos.',
          de: 'Fotos von 129 weiteren Tauchcomputer-Modellen und 32 korrigierte Fotos.',
          es: 'Fotos de 129 modelos más de ordenadores de buceo y 32 fotos corregidas.',
          ja: 'さらに129機種のダイブコンピュータの写真を追加し、32枚の写真を修正しました。',
          it: 'Foto di altri 129 modelli di computer subacquei e 32 foto corrette.',
          ko: '다이브 컴퓨터 129개 모델의 사진을 추가하고 사진 32장을 고쳤습니다.',
          zh: '新增129款潜水电脑表的照片，并更正了32张照片。',
        },
      ],
    },
  ],
};
