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
          fr: 'Voyages : seul le dernier voyage garde sa grande carte avec photo ; les autres sont des cartes compactes. Un voyage sans photo de couverture montre une icône de photo.',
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
      ],
    },
    {
      title: OTHER,
      lines: [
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
  ],
  '0.16.1': [
    {
      title: OTHER,
      lines: [
        {
          label: 'fixed',
          fr: 'Profil de plongée : un bouton de courbe choisi (Température, Gaz…) est cerné de la couleur de sa courbe, et non plus rempli.',
          en: 'Dive profile: a chosen curve button (Temperature, Gas…) is outlined in its curve’s colour instead of filled.',
          de: 'Tauchprofil: Eine gewählte Kurvenschaltfläche (Temperatur, Gas…) hat einen Rahmen in der Farbe ihrer Kurve und ist nicht mehr gefüllt.',
          es: 'Perfil de inmersión: un botón de curva elegido (Temperatura, Gas…) lleva un borde del color de su curva en lugar de ir relleno.',
          ja: 'ダイブプロファイル：選んだ曲線ボタン（水温、ガスなど）は塗りつぶさず、曲線の色の枠で表示します。',
          it: 'Profilo d’immersione: un pulsante di curva scelto (Temperatura, Gas…) ha il bordo del colore della sua curva invece di essere pieno.',
          ko: '다이브 프로필: 선택한 곡선 버튼(수온, 기체 등)은 채우지 않고 곡선 색 테두리로 표시돼요.',
          zh: '潜水剖面：选中的曲线按钮（水温、气体等）改为以曲线颜色描边，不再填充。',
        },
        {
          label: 'improved',
          fr: 'Profil de plongée : la bulle de valeur s’affiche en bas à droite de son point.',
          en: 'Dive profile: a value bubble shows below and to the right of its dot.',
          de: 'Tauchprofil: Die Wertblase erscheint rechts unterhalb ihres Punkts.',
          es: 'Perfil de inmersión: la burbuja de valor aparece abajo a la derecha de su punto.',
          ja: 'ダイブプロファイル：値の吹き出しは点の右下に表示されます。',
          it: 'Profilo d’immersione: la bolla del valore compare in basso a destra del suo punto.',
          ko: '다이브 프로필: 값 말풍선이 점의 오른쪽 아래에 표시돼요.',
          zh: '潜水剖面：数值气泡显示在其圆点的右下方。',
        },
        {
          label: 'fixed',
          only: 'mobile',
          fr: 'Un bouton réagit au premier toucher, même quand le doigt glisse un peu ou juste après la fermeture d’un dialogue.',
          en: 'A button responds to the first tap, even when the finger slides a little or right after a dialog closes.',
          de: 'Eine Schaltfläche reagiert auf das erste Antippen, auch wenn der Finger etwas verrutscht oder direkt nach dem Schließen eines Dialogs.',
          es: 'Un botón responde al primer toque, incluso cuando el dedo se desliza un poco o justo después de cerrar un diálogo.',
          ja: 'ボタンは最初のタップで反応します。指が少し滑ったときや、ダイアログを閉じた直後でも反応します。',
          it: 'Un pulsante risponde al primo tocco, anche quando il dito scivola un po’ o subito dopo la chiusura di una finestra di dialogo.',
          ko: '손가락이 조금 미끄러지거나 대화 상자를 닫은 직후에도 버튼이 첫 번째 탭에 반응해요.',
          zh: '按钮在第一次轻点时就会响应，即使手指稍有滑动或刚关闭对话框。',
        },
        {
          label: 'improved',
          fr: 'Voyage : le bouton « J’y retournerais » s’affiche toujours dans Souvenirs, même sur un voyage sans souvenir.',
          en: 'Trip: the « I would go back » button always shows in Memories, even on a trip with no memories yet.',
          de: 'Reise: Die Schaltfläche „Ich würde wieder hinfahren“ erscheint immer unter Erinnerungen, auch bei einer Reise ohne Erinnerungen.',
          es: 'Viaje: el botón « Volvería » aparece siempre en Recuerdos, incluso en un viaje sin recuerdos.',
          ja: '旅行：「また行きたい」ボタンは、思い出がない旅行でも常に「思い出」に表示されます。',
          it: 'Viaggio: il pulsante « Ci tornerei » compare sempre in Ricordi, anche in un viaggio senza ricordi.',
          ko: '여행: 추억이 없는 여행에서도 « 다시 가고 싶어요 » 버튼이 항상 추억에 표시돼요.',
          zh: '旅行：即使旅行还没有回忆，“回忆”中也始终显示“我还想再去”按钮。',
        },
        {
          label: 'improved',
          fr: 'Consommation de gaz : les litres par minute s’écrivent « L/min ».',
          en: 'Gas consumption: litres per minute are written « L/min ».',
          de: 'Gasverbrauch: Liter pro Minute werden „L/min“ geschrieben.',
          es: 'Consumo de gas: los litros por minuto se escriben « L/min ».',
          ja: 'ガス消費量：毎分のリットルは「L/min」と表記します。',
          it: 'Consumo di gas: i litri al minuto si scrivono « L/min ».',
          ko: '가스 소모량: 분당 리터는 « L/min »으로 표시돼요.',
          zh: '耗气量：每分钟升数写作“L/min”。',
        },
        {
          label: 'improved',
          fr: 'Onglet Gaz : la ligne « Changements de gaz » est retirée. Chaque bouteille montre déjà son passage.',
          en: 'Gas tab: the « Gas changes » line is gone; each cylinder already shows its switch.',
          de: 'Reiter Gas: Die Zeile „Gaswechsel“ entfällt; jede Flasche zeigt ihren Wechsel bereits an.',
          es: 'Pestaña Gas: se quita la línea « Cambios de gas »; cada botella ya muestra su cambio.',
          ja: '「ガス」タブ：「ガスの切り替え」の行をなくしました。各シリンダーに切り替えが表示されます。',
          it: 'Scheda Gas: la riga « Cambi di gas » è stata tolta; ogni bombola mostra già il suo cambio.',
          ko: '가스 탭: « 가스 전환 » 줄을 없앴어요. 각 실린더에 전환이 이미 표시돼요.',
          zh: '“气体”标签页：移除了“气体切换”一行；每个气瓶已显示其切换。',
        },
        {
          label: 'improved',
          only: 'desktop',
          fr: 'Onglet Gaz : la légende « Au départ / À la sortie » reste sur la même ligne que les bouteilles.',
          en: 'Gas tab: the « At the start / At the exit » legend stays on the same line as the cylinders.',
          de: 'Reiter Gas: Die Legende „Am Anfang / Am Ende“ bleibt in derselben Zeile wie die Flaschen.',
          es: 'Pestaña Gas: la leyenda « Al inicio / A la salida » queda en la misma línea que las botellas.',
          ja: '「ガス」タブ：「開始時／浮上時」の凡例がシリンダーと同じ行に収まります。',
          it: 'Scheda Gas: la legenda « All’inizio / All’uscita » resta sulla stessa riga delle bombole.',
          ko: '가스 탭: « 시작 시 / 출수 시 » 범례가 실린더와 같은 줄에 있어요.',
          zh: '“气体”标签页：“起始 / 出水时”图例与气瓶保持在同一行。',
        },
        {
          label: 'improved',
          fr: 'Profil : la marque d’une remontée trop rapide se place au milieu de son tronçon rouge.',
          en: 'Profile: the mark of an ascent too fast sits in the middle of its red stretch.',
          de: 'Profil: Die Markierung eines zu schnellen Aufstiegs sitzt in der Mitte ihres roten Abschnitts.',
          es: 'Perfil: la marca de un ascenso demasiado rápido se sitúa en el centro de su tramo rojo.',
          ja: 'プロファイル：浮上速度超過のマークは赤い区間の中央に表示されます。',
          it: 'Profilo: il segno di una risalita troppo rapida sta al centro del suo tratto rosso.',
          ko: '프로필: 너무 빠른 상승 표시가 빨간 구간의 가운데에 놓여요.',
          zh: '潜水曲线：上升过快的标记位于其红色区段的中间。',
        },
        {
          label: 'improved',
          fr: 'Profil avec plusieurs ordinateurs : le bouton « Autres ordinateurs » activé est gris clair, et le nom de l’autre ordinateur ne chevauche plus les courbes.',
          en: 'Profile with several computers: the « Other computers » button, when on, is light grey, and the other computer’s name no longer overlaps the curves.',
          de: 'Profil mit mehreren Computern: Die aktivierte Schaltfläche „Andere Computer“ ist hellgrau, und der Name des anderen Computers überdeckt die Kurven nicht mehr.',
          es: 'Perfil con varios ordenadores: el botón « Otros ordenadores » activado es gris claro, y el nombre del otro ordenador ya no se superpone a las curvas.',
          ja: '複数のダイブコンピューターのプロファイル：オンの「他のダイブコンピュータ」ボタンは薄いグレーになり、他のコンピューターの名前が曲線に重ならなくなりました。',
          it: 'Profilo con più computer: il pulsante « Altri computer » attivo è grigio chiaro, e il nome dell’altro computer non si sovrappone più alle curve.',
          ko: '여러 컴퓨터의 프로필: 켜진 « 다른 컴퓨터 » 버튼은 밝은 회색이고, 다른 컴퓨터의 이름이 더 이상 곡선과 겹치지 않아요.',
          zh: '多台电脑的潜水曲线：开启的“其他潜水电脑”按钮为浅灰色，另一台电脑的名称不再与曲线重叠。',
        },
        {
          label: 'improved',
          fr: 'Profil en plein écran, tablette et bureau : avec plusieurs ordinateurs, les boutons des courbes suivent le choix de l’ordinateur.',
          en: 'Full-screen profile, tablet and desktop: with several computers, the curve buttons follow the computer choice.',
          de: 'Profil im Vollbild, Tablet und Desktop: Bei mehreren Computern folgen die Kurventasten direkt auf die Computerauswahl.',
          es: 'Perfil a pantalla completa, tableta y escritorio: con varios ordenadores, los botones de las curvas siguen a la elección del ordenador.',
          ja: '全画面のプロファイル（タブレットとデスクトップ）：複数のコンピューターがあるとき、曲線のボタンはコンピューターの選択のすぐ後に並びます。',
          it: 'Profilo a schermo intero, tablet e desktop: con più computer, i pulsanti delle curve seguono la scelta del computer.',
          ko: '전체 화면 프로필(태블릿, 데스크톱): 컴퓨터가 여러 대일 때 곡선 버튼이 컴퓨터 선택 바로 뒤에 놓여요.',
          zh: '全屏潜水曲线（平板和桌面版）：有多台电脑时，曲线按钮紧跟在电脑选择之后。',
        },
      ],
    },
  ],
};
