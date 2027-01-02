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
          label: 'fixed',
          fr: 'Sur Android et sur ordinateur, les boutons « + » flottants sont bleus, comme prévu.',
          en: 'On Android and on the computer, the floating « + » buttons are blue, as intended.',
          de: 'Unter Android und am Computer sind die schwebenden « + »-Schaltflächen blau, wie vorgesehen.',
          es: 'En Android y en el ordenador, los botones flotantes « + » son azules, como estaba previsto.',
          ja: 'Android とパソコンで、フローティングの「+」ボタンが本来の青色になりました。',
          it: 'Su Android e sul computer, i pulsanti mobili « + » sono blu, come previsto.',
          ko: 'Android와 컴퓨터에서 떠 있는 « + » 버튼이 원래대로 파란색입니다.',
          zh: '在 Android 和电脑上，悬浮的“+”按钮现在是预期的蓝色。',
        },
      ],
    },
  ],
  '1.0.3': [
    {
      title: OTHER,
      lines: [
        {
          label: 'improved',
          fr: 'Sur iPhone et iPad, l’écran d’achat de Benthic+ a des liens vers les conditions d’utilisation et la confidentialité.',
          en: 'On iPhone and iPad, the Benthic+ purchase screen links to the terms of use and the privacy policy.',
          de: 'Auf iPhone und iPad verlinkt der Kaufbildschirm von Benthic+ auf die Nutzungsbedingungen und den Datenschutz.',
          es: 'En iPhone y iPad, la pantalla de compra de Benthic+ enlaza con las condiciones de uso y la privacidad.',
          ja: 'iPhone と iPad の Benthic+ 購入画面に、利用規約とプライバシーへのリンクを追加しました。',
          it: 'Su iPhone e iPad, la schermata di acquisto di Benthic+ rimanda alle condizioni d’uso e alla privacy.',
          ko: 'iPhone과 iPad의 Benthic+ 구매 화면에 이용 약관과 개인정보 보호 링크가 생겼어요.',
          zh: '在 iPhone 和 iPad 上，Benthic+ 购买页面提供使用条款和隐私政策的链接。',
        },
      ],
    },
  ],
};
