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
  '1.0.2': [
    {
      title: OTHER,
      lines: [
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Sur Android, le bouton « + » prend la couleur du thème.',
          en: 'On Android, the « + » button takes the theme’s colour.',
          de: 'Unter Android hat die Schaltfläche « + » die Farbe des Designs.',
          es: 'En Android, el botón « + » toma el color del tema.',
          ja: 'Android では「+」ボタンがテーマの色になりました。',
          it: 'Su Android, il pulsante « + » prende il colore del tema.',
          ko: 'Android에서 「+」 버튼이 테마 색상을 따릅니다.',
          zh: '在 Android 上，「+」按钮采用主题颜色。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'Sur un grand iPad en paysage, la barre latérale reste ouverte.',
          en: 'On a large iPad in landscape, the sidebar stays open.',
          de: 'Auf einem großen iPad im Querformat bleibt die Seitenleiste geöffnet.',
          es: 'En un iPad grande en horizontal, la barra lateral queda abierta.',
          ja: '大きな iPad を横向きにすると、サイドバーが開いたままになります。',
          it: 'Su un iPad grande in orizzontale, la barra laterale resta aperta.',
          ko: '큰 iPad를 가로로 두면 사이드바가 열린 채로 유지됩니다.',
          zh: '在大尺寸 iPad 横屏时，侧边栏保持打开。',
        },
        {
          label: 'improved',
          only: 'mobile',
          fr: 'L’offre Benthic+ à vie n’affiche plus « Meilleure valeur ».',
          en: 'The lifetime Benthic+ offer no longer shows « Best value ».',
          de: 'Das lebenslange Benthic+-Angebot zeigt nicht mehr « Bester Preis ».',
          es: 'La oferta de Benthic+ de por vida ya no muestra « Mejor precio ».',
          ja: 'Benthic+ 永久版のオファーに「お得」の表示がなくなりました。',
          it: 'L’offerta Benthic+ a vita non mostra più « Più conveniente ».',
          ko: 'Benthic+ 평생 이용권 오퍼에 「최고의 가치」 표시가 없어졌어요.',
          zh: 'Benthic+ 终身版不再显示「最超值」。',
        },
      ],
    },
  ],
};
