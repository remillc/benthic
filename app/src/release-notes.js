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
  next: [],
  '0.17.0': [
    {
      title: { fr: 'Prix', en: 'Prices', de: 'Preise', es: 'Precios', ja: '価格', it: 'Prezzi', ko: '가격', zh: '价格' },
      lines: [
        {
          label: 'improved',
          fr: 'Benthic+ coûte maintenant 12,99 $ US par an, soit environ 1 $ par mois.',
          en: 'Benthic+ now costs $12.99 US a year, about $1 a month.',
          de: 'Benthic+ kostet jetzt $12.99 US im Jahr, etwa $1 im Monat.',
          es: 'Benthic+ cuesta ahora $12.99 US al año, unos $1 al mes.',
          ja: 'Benthic+ は年額 $12.99 US（月あたり約$1）になりました。',
          it: 'Benthic+ ora costa $12.99 US all’anno, circa $1 al mese.',
          ko: 'Benthic+ 가격이 연 $12.99 US(월 약 $1)로 바뀌었어요.',
          zh: 'Benthic+ 现价每年 $12.99 US（每月约$1）。',
        },
        {
          label: 'new',
          fr: 'Benthic+ à vie : 49,99 $ US une seule fois, sans renouvellement, pour toute la durée du service Benthic. Mêmes fonctions que l’abonnement annuel.',
          en: 'Benthic+ for life: $49.99 US once, no renewal, for as long as the Benthic service runs. The same features as the yearly subscription.',
          de: 'Benthic+ auf Lebenszeit: $49.99 US einmalig, ohne Verlängerung, solange der Benthic-Dienst läuft. Dieselben Funktionen wie das Jahresabo.',
          es: 'Benthic+ de por vida: $49.99 US una sola vez, sin renovación, mientras funcione el servicio Benthic. Las mismas funciones que la suscripción anual.',
          ja: 'Benthic+ 永久版：$49.99 US の1回払いで更新なし、Benthicのサービスが続く限り使えます。機能は年額サブスクリプションと同じです。',
          it: 'Benthic+ a vita: $49.99 US una sola volta, senza rinnovo, per tutta la durata del servizio Benthic. Le stesse funzioni dell’abbonamento annuale.',
          ko: 'Benthic+ 평생 이용권: $49.99 US 한 번 결제, 갱신 없이 Benthic 서비스가 운영되는 동안 이용해요. 기능은 연간 구독과 같아요.',
          zh: 'Benthic+ 终身版：一次付 $49.99 US，不续订，在Benthic服务运营期间一直有效。功能与年度订阅相同。',
        },
        {
          label: 'new',
          fr: 'Vous avez acheté Benthic Desktop ? Benthic+ à vie vous coûte 34,99 $ US au lieu de 49,99 $ US, dans l’app sur votre téléphone ou votre tablette.',
          en: 'Bought Benthic Desktop? Benthic+ for life costs you $34.99 US instead of $49.99 US, in the app on your phone or tablet.',
          de: 'Sie haben Benthic Desktop gekauft? Benthic+ auf Lebenszeit kostet Sie $34.99 US statt $49.99 US, in der App auf Ihrem Smartphone oder Tablet.',
          es: '¿Compraste Benthic Desktop? Benthic+ de por vida te cuesta $34.99 US en lugar de $49.99 US, en la app de tu móvil o tableta.',
          ja: 'Benthic Desktop をご購入の方は、スマートフォンやタブレットのアプリで Benthic+ 永久版を $49.99 US ではなく $34.99 US で購入できます。',
          it: 'Hai acquistato Benthic Desktop? Benthic+ a vita ti costa $34.99 US invece di $49.99 US, nell’app sul telefono o sul tablet.',
          ko: 'Benthic Desktop을 구매하셨나요? 휴대폰이나 태블릿 앱에서 Benthic+ 평생 이용권을 $49.99 US 대신 $34.99 US에 살 수 있어요.',
          zh: '已购买 Benthic Desktop？在手机或平板应用中，Benthic+ 终身版只需 $34.99 US，而不是 $49.99 US。',
        },
        {
          label: 'new',
          only: 'mobile',
          fr: 'L’offre Benthic+ montre deux choix, « Par an » et « À vie ». Compte › Gérer le compte affiche « Voir les offres » aux abonnés annuels, et « Forfait » à ceux qui ont Benthic+ à vie.',
          en: 'The Benthic+ offer shows two choices, « Yearly » and « For life ». Account › Manage account shows « See the plans » to yearly subscribers, and « Plan » to those who have Benthic+ for life.',
          de: 'Das Benthic+-Angebot zeigt zwei Möglichkeiten, « Jährlich » und « Auf Lebenszeit ». Konto › Konto verwalten zeigt Jahresabonnenten « Angebote ansehen » und Besitzern von Benthic+ auf Lebenszeit « Tarif ».',
          es: 'La oferta Benthic+ muestra dos opciones, « Anual » y « De por vida ». Cuenta › Gestionar la cuenta muestra « Ver las ofertas » a los suscriptores anuales, y « Plan » a quienes tienen Benthic+ de por vida.',
          ja: 'Benthic+ のプランは「年額」と「永久版」の2つから選べます。アカウント › アカウントを管理 には、年額の方に「プランを見る」、永久版の方に「プラン」が表示されます。',
          it: 'L’offerta Benthic+ mostra due scelte, « Annuale » e « A vita ». Account › Gestisci l’account mostra « Vedi le offerte » agli abbonati annuali e « Piano » a chi ha Benthic+ a vita.',
          ko: 'Benthic+ 요금제를 「연간」과 「평생」 중에서 고를 수 있어요. 계정 › 계정 관리에서 연간 구독자에게는 「요금제 보기」가, 평생 이용권이 있는 분에게는 「요금제」가 보여요.',
          zh: 'Benthic+ 现在有两个选择：「按年」和「终身」。账户 › 管理账户 会向年度订阅者显示「查看方案」，向终身版用户显示「方案」。',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Compte : Benthic+ à vie s’affiche comme un achat unique, sans date de renouvellement.',
          en: 'Account: Benthic+ for life shows as a one-time purchase, with no renewal date.',
          de: 'Konto: Benthic+ auf Lebenszeit erscheint als einmaliger Kauf, ohne Verlängerungsdatum.',
          es: 'Cuenta: Benthic+ de por vida aparece como una compra única, sin fecha de renovación.',
          ja: 'アカウント：Benthic+ 永久版は1回限りの購入として、更新日なしで表示されます。',
          it: 'Account: Benthic+ a vita appare come acquisto unico, senza data di rinnovo.',
          ko: '계정: Benthic+ 평생 이용권은 갱신일 없이 한 번 구매로 표시돼요.',
          zh: '账户：Benthic+ 终身版显示为一次性购买，没有续订日期。',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'L’app de bureau vendue seule s’appelle maintenant Benthic Desktop, dans toutes les langues.',
          en: 'The desktop app sold on its own is now called Benthic Desktop in every language.',
          de: 'Die einzeln verkaufte Desktop-App heißt jetzt in allen Sprachen Benthic Desktop.',
          es: 'La app de escritorio que se vende sola se llama ahora Benthic Desktop en todos los idiomas.',
          ja: '単体で販売するデスクトップアプリの名前は、すべての言語で Benthic Desktop になりました。',
          it: 'L’app per computer venduta da sola ora si chiama Benthic Desktop in tutte le lingue.',
          ko: '따로 판매하는 데스크톱 앱의 이름이 모든 언어에서 Benthic Desktop으로 바뀌었어요.',
          zh: '单独销售的桌面应用现在在所有语言中都叫 Benthic Desktop。',
        },
      ],
    },
    {
      title: { fr: 'Équipement', en: 'Equipment', de: 'Ausrüstung', es: 'Equipo', ja: '器材', it: 'Attrezzatura', ko: '장비', zh: '装备' },
      lines: [
        {
          label: 'new',
          only: 'plus',
          fr: 'Cinq nouveaux types de pièce, chacun avec son icône : Bottes, Ardoise, Tuba, Arbalète et Émetteur. L’import d’équipement les reconnaît aussi.',
          en: 'Five new piece types, each with its icon: Boots, Slate, Snorkel, Speargun and Transmitter. Equipment import recognises them too.',
          de: 'Fünf neue Teiletypen, jeder mit eigenem Symbol: Füßlinge, Schreibtafel, Schnorchel, Harpune und Sender. Der Ausrüstungsimport erkennt sie auch.',
          es: 'Cinco tipos de pieza nuevos, cada uno con su icono: Escarpines, Pizarra, Tubo, Arpón y Transmisor. La importación de equipo también los reconoce.',
          ja: '新しい器材の種類を5つ追加し、それぞれにアイコンを付けました：ブーツ、スレート、スノーケル、水中銃、トランスミッター。器材のインポートでも認識されます。',
          it: 'Cinque nuovi tipi di pezzo, ognuno con la sua icona: Calzari, Lavagnetta, Aeratore, Fucile subacqueo e Trasmettitore. Anche l’importazione dell’attrezzatura li riconosce.',
          ko: '새 장비 종류 5가지가 아이콘과 함께 추가됐어요: 부츠, 슬레이트, 스노클, 작살총, 트랜스미터. 장비 가져오기에서도 알아봐요.',
          zh: '新增五种装备类型，各有图标：潜水靴、写字板、呼吸管、鱼枪和发射器。导入装备时也能识别它们。',
        },
      ],
    },
    {
      title: { fr: 'Voyages', en: 'Trips', de: 'Reisen', es: 'Viajes', ja: '旅行', it: 'Viaggi', ko: '여행', zh: '旅行' },
      lines: [
        {
          label: 'new',
          only: 'plus',
          fr: 'Modifier le voyage : le « × » d’une photo la supprime du carnet sur tous vos appareils, avec « Annuler ». L’original reste dans la galerie ou le dossier.',
          en: 'Edit trip: a photo’s « × » deletes it from the logbook on all your devices, with « Undo ». The original stays in the gallery or folder.',
          de: 'Reise bearbeiten: Das « × » eines Fotos löscht es auf allen deinen Geräten aus dem Logbuch, mit « Rückgängig ». Das Original bleibt in der Galerie oder im Ordner.',
          es: 'Editar viaje: la « × » de una foto la elimina del diario en todos tus dispositivos, con « Deshacer ». El original se queda en la galería o la carpeta.',
          ja: 'トリップを編集：写真の「×」ですべてのデバイスのログブックから削除し、「元に戻す」もできます。元の写真はギャラリーやフォルダーに残ります。',
          it: 'Modifica viaggio: la « × » di una foto la elimina dal logbook su tutti i tuoi dispositivi, con « Annulla ». L’originale resta nella galleria o nella cartella.',
          ko: '여행 편집: 사진의 « × »를 누르면 모든 기기의 로그북에서 삭제되고 « 실행 취소 »도 할 수 있어요. 원본은 갤러리나 폴더에 남아요.',
          zh: '编辑旅行：点照片上的「×」即可在你所有设备的日志中删除，并可「撤销」；原图仍留在图库或文件夹中。',
        },
        {
          label: 'new',
          only: 'plus',
          fr: 'Voyage : une photo s’ouvre en plein écran, avec Partager et Télécharger. Touchez sa plongée sous la photo pour l’ouvrir. Glissez pour voir les autres photos du voyage.',
          en: 'Trip: a photo opens full screen, with Share and Download. Tap its dive under the photo to open it; swipe to see the trip’s other photos.',
          de: 'Reise: Ein Foto öffnet sich im Vollbild, mit Teilen und Herunterladen. Tippe unter dem Foto auf seinen Tauchgang, um ihn zu öffnen; wische zu den anderen Fotos der Reise.',
          es: 'Viaje: una foto se abre a pantalla completa, con Compartir y Descargar. Toca su inmersión bajo la foto para abrirla; desliza para ver las demás fotos del viaje.',
          ja: '旅行：写真を全画面で開き、共有とダウンロードができます。写真の下のダイブをタップするとそのダイブを開きます。スワイプで旅行のほかの写真を表示します。',
          it: 'Viaggio: una foto si apre a schermo intero, con Condividi e Scarica. Tocca la sua immersione sotto la foto per aprirla; scorri per vedere le altre foto del viaggio.',
          ko: '여행: 사진을 전체 화면으로 열고 공유와 다운로드를 할 수 있어요. 사진 아래 다이브를 누르면 그 다이브가 열리고, 밀어서 여행의 다른 사진을 볼 수 있어요.',
          zh: '旅行：照片可全屏打开，可分享和下载。点照片下方的潜水即可打开该潜水；滑动查看旅行的其他照片。',
        },
        {
          label: 'new',
          only: 'plus',
          fr: 'Voyage : Télécharger enregistre l’original dans Photos (dans Téléchargements sur ordinateur), avec « Annuler », qui supprime la copie.',
          en: 'Trip: Download saves the original to Photos (to Downloads on a computer), with « Undo », which deletes the copy.',
          de: 'Reise: Herunterladen speichert das Original in Fotos (am Computer in Downloads), mit « Rückgängig », das die Kopie löscht.',
          es: 'Viaje: Descargar guarda el original en Fotos (en Descargas en un ordenador), con « Deshacer », que elimina la copia.',
          ja: '旅行：ダウンロードで元の写真を「写真」に保存します（パソコンでは「ダウンロード」）。「元に戻す」でコピーを削除します。',
          it: 'Viaggio: Scarica salva l’originale in Foto (in Download sul computer), con « Annulla », che elimina la copia.',
          ko: '여행: 다운로드를 누르면 원본이 사진 앱에 저장돼요(컴퓨터에서는 다운로드 폴더). « 실행 취소 »를 누르면 사본이 삭제돼요.',
          zh: '旅行：下载会把原图存入“照片”（电脑上存入“下载”），可「撤销」以删除副本。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Voyage : les photos sont plus grandes, sur trois colonnes, dans la fiche et dans « Modifier le voyage ».',
          en: 'Trip: photos are larger, in three columns, on the trip and in « Edit trip ».',
          de: 'Reise: Die Fotos sind größer, in drei Spalten, in der Reise und in « Reise bearbeiten ».',
          es: 'Viaje: las fotos son más grandes, en tres columnas, en el viaje y en « Editar viaje ».',
          ja: '旅行：写真が大きくなり、旅行画面と「トリップを編集」で3列に並びます。',
          it: 'Viaggio: le foto sono più grandi, su tre colonne, nel viaggio e in « Modifica viaggio ».',
          ko: '여행: 사진이 더 커지고, 여행 화면과 « 여행 편집 »에서 세 열로 표시돼요.',
          zh: '旅行：照片更大，在旅行页面和「编辑旅行」中分三列显示。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Voyages : seul le dernier voyage garde sa grande carte avec photo. Les autres sont des cartes compactes. Un voyage sans photo de couverture montre une icône de photo.',
          en: 'Trips: only the latest trip keeps its large card with a photo; the others are compact cards. A trip without a cover photo shows a photo icon.',
          de: 'Reisen: Nur die letzte Reise behält ihre große Karte mit Foto; die anderen sind kompakte Karten. Eine Reise ohne Titelfoto zeigt ein Fotosymbol.',
          es: 'Viajes: solo el último viaje conserva su tarjeta grande con foto; los demás son tarjetas compactas. Un viaje sin foto de portada muestra un icono de foto.',
          ja: '旅行：写真付きの大きなカードは最新の旅行だけになり、ほかはコンパクトなカードになりました。カバー写真のない旅行には写真アイコンが表示されます。',
          it: 'Viaggi: solo l’ultimo viaggio mantiene la scheda grande con foto; gli altri sono schede compatte. Un viaggio senza foto di copertina mostra un’icona foto.',
          ko: '여행: 사진이 있는 큰 카드는 최근 여행만 남고, 나머지는 간단한 카드로 표시돼요. 커버 사진이 없는 여행에는 사진 아이콘이 보여요.',
          zh: '旅行：只有最近的旅行保留带照片的大卡片，其他显示为紧凑卡片。没有封面照片的旅行显示照片图标。',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: 'Profil : le nombre de voyages compte aussi les voyages sans plongée, comme la liste.',
          en: 'Profile: the number of trips also counts trips with no dive, as the list does.',
          de: 'Profil: Die Anzahl der Reisen zählt auch Reisen ohne Tauchgang, wie die Liste.',
          es: 'Perfil: el número de viajes también cuenta los viajes sin inmersión, como la lista.',
          ja: 'プロフィール：旅行の数に、リストと同じくダイブのない旅行も含まれるようになりました。',
          it: 'Profilo: il numero di viaggi conta anche i viaggi senza immersioni, come l’elenco.',
          ko: '프로필: 여행 수에 목록처럼 다이브가 없는 여행도 포함돼요.',
          zh: '个人资料：旅行数量现在与列表一致，也计入没有潜水的旅行。',
        },
        {
          label: 'fixed',
          only: 'plus',
          fr: 'Modifier un voyage : Pays, Type de voyage et Fuseau horaire disent « Aucun » quand ils sont vides, et non plus « Aucune ».',
          en: 'Edit trip: an empty menu now says « None » in the right form for its field.',
          de: 'Reise bearbeiten: Ein leeres Menü sagt jetzt « Keins », « Keine » oder « Keiner », passend zum Feld.',
          es: 'Editar viaje: País y Tipo de viaje dicen « Ninguno » cuando están vacíos, y no « Ninguna ».',
          ja: '旅行の編集：空のメニューの「なし」の表示を見直しました。',
          it: 'Modifica viaggio: Immersione preferita dice « Nessuna » quando è vuota, e non « Nessuno ».',
          ko: '여행 편집: 빈 메뉴의 « 없음 » 표시를 바로잡았어요.',
          zh: '编辑旅行：修正了空菜单中“无”的显示。',
        },
        {
          label: 'improved',
          only: 'plus',
          fr: 'Voyages : nouveau type de voyage « Certification », et les types sont en ordre alphabétique.',
          en: 'Trips: new trip type « Certification », and the types are in alphabetical order.',
          de: 'Reisen: neue Reiseart « Brevetkurs », und die Arten sind alphabetisch sortiert.',
          es: 'Viajes: nuevo tipo de viaje « Certificación », y los tipos están en orden alfabético.',
          ja: '旅行：旅行の種類に「ライセンス取得」を追加し、種類を五十音順に並べました。',
          it: 'Viaggi: nuovo tipo di viaggio « Corso per brevetto », e i tipi sono in ordine alfabetico.',
          ko: '여행: 여행 유형에 « 자격 취득 »을 추가하고 유형을 가나다순으로 정렬했어요.',
          zh: '旅行：新增旅行类型“考证”，类型按字母顺序排列。',
        },
      ],
    },
    {
      title: OTHER,
      lines: [
        {
          label: 'improved',
          fr: 'Les messages en bas de l’écran sont centrés, aussi sur tablette.',
          en: 'Messages at the bottom of the screen are centred, on tablets too.',
          de: 'Meldungen unten am Bildschirm sind zentriert, auch auf dem Tablet.',
          es: 'Los mensajes de la parte inferior de la pantalla están centrados, también en la tableta.',
          ja: '画面下部のメッセージは、タブレットでも中央に表示されます。',
          it: 'I messaggi in fondo allo schermo sono centrati, anche sul tablet.',
          ko: '화면 아래의 메시지가 태블릿에서도 가운데에 표시돼요.',
          zh: '屏幕底部的消息居中显示，平板上也一样。',
        },
        {
          label: 'improved',
          fr: 'Profil de plongée : la couche « Plafond calculé » colore en violet la zone au-dessus du plafond, comme « Déco » en rouge.',
          en: 'Dive profile: the « Computed ceiling » layer shades the area above the ceiling in violet, as « Deco » does in red.',
          de: 'Tauchprofil: Die Ebene « Berechnete Deckelung » färbt den Bereich über der Deckelung violett, wie « Deko » in Rot.',
          es: 'Perfil de inmersión: la capa « Techo calculado » colorea de violeta la zona por encima del techo, como « Deco » en rojo.',
          ja: 'ダイブプロファイル：「計算した減圧天井」レイヤーは、「減圧」の赤と同じように、天井より上の範囲を紫で塗ります。',
          it: 'Profilo d’immersione: il livello « Ceiling calcolato » colora di viola la zona sopra il ceiling, come « Deco » in rosso.',
          ko: '다이브 프로필: « 계산된 감압 한계 » 레이어가 « 감압 »의 빨간색처럼 한계 위 영역을 보라색으로 칠해요.',
          zh: '潜水剖面：「计算的减压上限」图层会像「减压」的红色一样，把上限以上的区域涂成紫色。',
        },
        {
          label: 'fixed',
          fr: 'Plongées téléchargées : le temps jusqu’à la surface et le temps de fond restant ne retombent plus à zéro aux événements de l’ordinateur.',
          en: 'Downloaded dives: the time to surface and the remaining bottom time no longer drop to zero at dive computer events.',
          de: 'Heruntergeladene Tauchgänge: Die Zeit bis zur Oberfläche und die verbleibende Grundzeit fallen bei Ereignissen des Tauchcomputers nicht mehr auf null.',
          es: 'Inmersiones descargadas: el tiempo hasta la superficie y el tiempo de fondo restante ya no caen a cero en los eventos del ordenador.',
          ja: 'ダウンロードしたダイブ：ダイブコンピュータのイベント時に、浮上までの時間と残り底時間が0に戻らなくなりました。',
          it: 'Immersioni scaricate: il tempo fino alla superficie e il tempo di fondo rimanente non scendono più a zero agli eventi del computer.',
          ko: '내려받은 다이브: 다이브 컴퓨터 이벤트에서 수면까지 시간과 남은 바닥 시간이 더 이상 0으로 떨어지지 않아요.',
          zh: '已下载的潜水：潜水电脑事件处，上升时间和剩余底部时间不再归零。',
        },
        {
          label: 'fixed',
          fr: 'Profil de plongée : la courbe ppO₂ ne part plus de zéro quand l’ordinateur n’a pas encore de valeur.',
          en: 'Dive profile: the ppO₂ curve no longer starts at zero when the computer has no value yet.',
          de: 'Tauchprofil: Die ppO₂-Kurve beginnt nicht mehr bei null, wenn der Computer noch keinen Wert hat.',
          es: 'Perfil de inmersión: la curva de ppO₂ ya no empieza en cero cuando el ordenador aún no tiene valor.',
          ja: 'ダイブプロファイル：コンピュータにまだ値がないとき、ppO₂ の曲線が0から始まらなくなりました。',
          it: 'Profilo d’immersione: la curva della ppO₂ non parte più da zero quando il computer non ha ancora un valore.',
          ko: '다이브 프로필: 컴퓨터에 아직 값이 없을 때 ppO₂ 곡선이 더 이상 0에서 시작하지 않아요.',
          zh: '潜水曲线：电脑尚无数值时，ppO₂ 曲线不再从零开始。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Profil sur Android : votre nom, vos plongées et Benthic+ sont dans l’en-tête bleu, comme sur les autres pages.',
          en: 'Profile on Android: your name, your dives and Benthic+ are in the blue header, as on the other pages.',
          de: 'Profil unter Android: Ihr Name, Ihre Tauchgänge und Benthic+ stehen im blauen Kopfbereich, wie auf den anderen Seiten.',
          es: 'Perfil en Android: tu nombre, tus inmersiones y Benthic+ están en la cabecera azul, como en las demás páginas.',
          ja: 'Android のプロフィール：名前、ダイブ数、Benthic+ が他のページと同じ青いヘッダーに表示されます。',
          it: 'Profilo su Android: il tuo nome, le tue immersioni e Benthic+ sono nell’intestazione blu, come nelle altre pagine.',
          ko: 'Android 프로필: 이름, 다이브 수, Benthic+가 다른 페이지처럼 파란 헤더에 표시돼요.',
          zh: 'Android 上的个人资料：您的姓名、潜水次数和 Benthic+ 显示在蓝色页眉中，与其他页面一致。',
        },
        {
          label: 'improved',
          fr: 'Profil : la « Fiche d’urgence » est maintenant rose pâle, et la ligne « Informations » dit ce qu’elle contient.',
          en: 'Profile: the « Emergency card » is now pale pink, and the « Information » row says what it holds.',
          de: 'Profil: Die « Notfallkarte » ist jetzt blassrosa, und die Zeile « Informationen » sagt, was sie enthält.',
          es: 'Perfil: la « Ficha de emergencia » ahora es rosa pálido, y la fila « Información » dice lo que contiene.',
          ja: 'プロフィール：「緊急カード」を淡いピンクにし、「情報」の行に中身を表示します。',
          it: 'Profilo: la « Scheda di emergenza » ora è rosa chiaro, e la riga « Informazioni » dice cosa contiene.',
          ko: '프로필: « 응급 카드 »가 연분홍으로 바뀌고, « 정보 » 행에 담긴 내용이 표시돼요.',
          zh: '个人资料：“紧急卡”改为浅粉色，“信息”一行显示其中的内容。',
        },
        {
          label: 'improved',
          fr: 'Profil : « N plongées depuis » compte jusqu’au plus haut numéro de plongée du carnet, depuis l’année de la plongée au plus petit numéro.',
          en: 'Profile: « N dives since » counts up to the highest dive number in the logbook, since the year of the lowest-numbered dive.',
          de: 'Profil: « N Tauchgänge seit » zählt bis zur höchsten Tauchgangsnummer im Logbuch, seit dem Jahr des Tauchgangs mit der kleinsten Nummer.',
          es: 'Perfil: « N inmersiones desde » cuenta hasta el número de inmersión más alto del diario, desde el año de la inmersión con el número más bajo.',
          ja: 'プロフィール：「N 本のダイブ」はログブックで最も大きいダイブ番号まで数え、最も小さい番号のダイブの年から表示します。',
          it: 'Profilo: « N immersioni dal » conta fino al numero d’immersione più alto del logbook, dall’anno dell’immersione con il numero più basso.',
          ko: '프로필: « N회 다이브 »는 로그북에서 가장 큰 다이브 번호까지 세고, 가장 작은 번호 다이브의 연도부터 표시해요.',
          zh: '个人资料：“N 次潜水”按日志中最大的潜水编号计算，起始年份为编号最小的潜水所在年份。',
        },
        {
          label: 'improved',
          fr: 'Feedback : la description est obligatoire.',
          en: 'Feedback: the description is required.',
          de: 'Feedback: Die Beschreibung ist Pflicht.',
          es: 'Comentarios: la descripción es obligatoria.',
          ja: 'フィードバック：説明の入力が必要になりました。',
          it: 'Feedback: la descrizione è obbligatoria.',
          ko: '피드백: 설명을 꼭 입력해야 해요.',
          zh: '反馈：必须填写描述。',
        },
      ],
    },
    {
      title: { fr: 'Profil de plongée', en: 'Dive profile', de: 'Tauchprofil', es: 'Perfil de inmersión', ja: 'ダイブプロファイル', it: 'Profilo dell’immersione', ko: '다이브 프로필', zh: '潜水曲线' },
      lines: [
        {
          label: 'improved',
          fr: 'Chaque événement de l’ordinateur a maintenant sa propre icône sur le graphique : palier profond, plafond dépassé, limite sans palier, toxicité de l’O₂, effort, etc. Le changement de gaz montre une bouteille redessinée.',
          en: 'Each dive computer event now has its own icon on the chart: deep stop, ceiling broken, no-deco limit, oxygen toxicity, workload and more. A gas change shows a redrawn cylinder.',
          de: 'Jedes Ereignis des Tauchcomputers hat jetzt ein eigenes Symbol im Diagramm: Tiefenstopp, Ceiling überschritten, Nullzeit, Sauerstofftoxizität, Belastung und mehr. Ein Gaswechsel zeigt eine neu gezeichnete Flasche.',
          es: 'Cada evento del ordenador tiene ahora su propio icono en el gráfico: parada profunda, techo superado, límite sin descompresión, toxicidad del oxígeno, esfuerzo y más. Un cambio de gas muestra una botella redibujada.',
          ja: 'ダイブコンピューターの各イベントに、グラフ上で専用のアイコンが付きました（ディープストップ、シーリング違反、無減圧限界、酸素毒性、負荷など）。ガス切り替えは描き直したタンクで表示されます。',
          it: 'Ogni evento del computer ha ora la sua icona sul grafico: sosta profonda, tetto superato, limite di non decompressione, tossicità dell’ossigeno, sforzo e altro. Un cambio di gas mostra una bombola ridisegnata.',
          ko: '다이브 컴퓨터의 각 이벤트가 그래프에 고유한 아이콘으로 표시돼요. 딥 스톱, 실링 위반, 무감압 한계, 산소 독성, 운동량 등이에요. 기체 변경은 새로 그린 실린더로 보여요.',
          zh: '潜水电脑的每种事件现在在图表上都有自己的图标：深度停留、突破上限、免减压极限、氧中毒、负荷等。换气显示为重新绘制的气瓶。',
        },
        {
          label: 'fixed',
          fr: 'La bulle d’un événement près de la surface, comme la batterie faible, n’est plus coupée par le haut du graphique.',
          en: 'The bubble of an event near the surface, such as low battery, is no longer cut by the top of the chart.',
          de: 'Die Blase eines Ereignisses nahe der Oberfläche, etwa schwache Batterie, wird nicht mehr am oberen Rand des Diagramms abgeschnitten.',
          es: 'La burbuja de un evento cerca de la superficie, como batería baja, ya no se corta en la parte superior del gráfico.',
          ja: '水面近くのイベント（バッテリー低下など）の吹き出しが、グラフの上端で切れなくなりました。',
          it: 'Il fumetto di un evento vicino alla superficie, come la batteria scarica, non viene più tagliato dal bordo superiore del grafico.',
          ko: '배터리 부족처럼 수면 가까이에서 생긴 이벤트의 말풍선이 더 이상 그래프 위쪽에서 잘리지 않아요.',
          zh: '靠近水面的事件（如电量低）的提示框不再被图表顶部截断。',
        },
        {
          label: 'fixed',
          fr: 'Le gaz du début de la plongée n’est plus montré comme un changement de gaz.',
          en: 'The gas a dive starts on is no longer shown as a gas change.',
          de: 'Das Gas zu Beginn des Tauchgangs wird nicht mehr als Gaswechsel angezeigt.',
          es: 'El gas con el que empieza la inmersión ya no se muestra como un cambio de gas.',
          ja: 'ダイブ開始時のガスがガス切り替えとして表示されなくなりました。',
          it: 'Il gas con cui inizia l’immersione non viene più mostrato come cambio di gas.',
          ko: '다이빙을 시작할 때의 기체가 더 이상 기체 변경으로 표시되지 않아요.',
          zh: '潜水开始时使用的气体不再显示为换气。',
        },
      ],
    },
  ],
};
