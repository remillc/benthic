// @ts-check
// The desktop app's updates as the interface shows them (task 2026-12-08-558; mock-ups bureau-maj-*): the version line of
// « À propos » and the notice « Mise à jour prête ». The state comes from the main process (desktop/updates.cjs); this
// module only turns it into texts and an action, so that it is tested without a window (tests/app/desktop-updates.test.mjs).

/**
 * @typedef {{ status: 'off' }
 *   | { status: 'current', checkedAt: number|null }
 *   | { status: 'checking', checkedAt: number|null }
 *   | { status: 'downloading', version: string, percent: number, transferred: number, total: number }
 *   | { status: 'ready', version: string, perMachine?: boolean, notice?: boolean }
 *   | { status: 'failed', phase: 'check'|'download'|'install', version: string|null, checkedAt?: number|null }} UpdateState
 */

/**
 * @typedef {object} UpdateLine
 * @property {'current'|'checking'|'downloading'|'ready'|'failed'} kind the disc and its icon
 * @property {string} title
 * @property {string} text
 * @property {number|null} progress 0 to 100 while downloading, else null
 * @property {{ op: 'check'|'restart'|'retry', label: string, style: 'text'|'filled'|'tonal', shield: boolean }|null} action
 */

const MB = 1000 * 1000;

/**
 * « il y a 12 minutes », in the interface's locale; null under a minute (the texts then say « à l'instant »).
 * @param {number} at ms
 * @param {number} now ms
 * @param {string} locale
 */
export function agoText(at, now, locale) {
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return null;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'always', style: 'long' });
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return rtf.format(-hours, 'hour');
  return rtf.format(-Math.floor(hours / 24), 'day');
}

/**
 * The version line of « À propos »; null when this build does not update itself (a store package, a development build).
 * @param {UpdateState|null|undefined} state
 * @param {{ t: (key: string, params?: Record<string, any>) => string, now: number, locale: string }} o
 * @returns {UpdateLine|null}
 */
export function updateLine(state, { t, now, locale }) {
  if (!state || state.status === 'off' || !('status' in state)) return null;
  const ago = (/** @type {number|null|undefined} */ at) => (at ? agoText(at, now, locale) : null);
  switch (state.status) {
    case 'current': {
      const when = ago(state.checkedAt);
      return {
        kind: 'current',
        title: t('desktopUpdates.current.title'),
        text: when ? t('desktopUpdates.current.text', { ago: when }) : t('desktopUpdates.current.textNow'),
        progress: null,
        action: { op: 'check', label: t('desktopUpdates.checkNow'), style: 'text', shield: false },
      };
    }
    case 'checking': {
      const when = ago(state.checkedAt);
      return {
        kind: 'checking',
        title: t('desktopUpdates.checking.title'),
        text: state.checkedAt ? (when ? t('desktopUpdates.checking.text', { ago: when }) : t('desktopUpdates.checking.textNow')) : '',
        progress: null,
        action: null,
      };
    }
    case 'downloading': {
      const percent = Math.max(0, Math.min(100, Math.floor(state.percent || 0)));
      return {
        kind: 'downloading',
        title: t('desktopUpdates.downloading.title', { version: state.version }),
        text: t('desktopUpdates.downloading.text', {
          percent,
          done: Math.round((state.transferred || 0) / MB),
          total: Math.round((state.total || 0) / MB),
        }),
        progress: percent,
        action: null,
      };
    }
    case 'ready':
      return {
        kind: 'ready',
        title: t('desktopUpdates.ready.title', { version: state.version }),
        text: t(state.perMachine ? 'desktopUpdates.ready.textAdmin' : 'desktopUpdates.ready.text'),
        progress: null,
        action: { op: 'restart', label: t('desktopUpdates.restart'), style: 'filled', shield: !!state.perMachine },
      };
    case 'failed': {
      const key = state.phase === 'check' || !state.version ? 'check' : state.phase === 'install' ? 'install' : 'download';
      return {
        kind: 'failed',
        title: t('desktopUpdates.failed.title'),
        text: t(`desktopUpdates.failed.${key}`, { version: state.version ?? '' }),
        progress: null,
        action: { op: 'retry', label: t('desktopUpdates.retry'), style: 'tonal', shield: false },
      };
    }
    default:
      return null;
  }
}

/**
 * The notice « Mise à jour prête »: its text and whether « Redémarrer maintenant » carries the shield; null when it is not shown.
 * @param {UpdateState|null|undefined} state
 * @param {(key: string, params?: Record<string, any>) => string} t
 */
export function updateNotice(state, t) {
  if (!state || state.status !== 'ready' || !state.notice) return null;
  return {
    text: t(state.perMachine ? 'desktopUpdates.notice.readyAdmin' : 'desktopUpdates.notice.ready', { version: state.version }),
    later: t('desktopUpdates.notice.later'),
    restart: t('desktopUpdates.restart'),
    shield: !!state.perMachine,
  };
}
