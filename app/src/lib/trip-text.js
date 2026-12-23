// @ts-check
// The words of « Voyages » (task 2026-12-06-523): the profile's line, the dates of a trip, a dive's line, a time zone. The rules
// are lib/trips.js; the texts are the `trips.*` keys of the translation files.
import { t, currentLocale, currentLanguage } from './i18n.js';
import { formatDate, formatTimeOfDay } from './format.js';
import { countryNamer, utcLabel, zoneCity, zoneOffsetMinutes } from './trips.js';

/** @typedef {import('./trips.js').LogTrip} LogTrip */
/** @typedef {import('./trips.js').TripFile} TripFile */

/** The place of a trip, or « Lieu à préciser ». @param {LogTrip} trip */
export const tripPlace = (trip) => trip.location || t('tripScreen.placeToSpecify');

/**
 * The profile's line under « Voyages »: « 5 voyages · dernier : Cozumel », or « Aucun voyage ». The count is the list's
 * (task 2026-12-23-656): the logbook's trips and the trips with no dive yet; the place is the newest logbook trip's.
 * @param {LogTrip[]} trips the newest first @param {number} [noDives] the trips with no dive yet
 */
export function tripsLine(trips, noDives = 0) {
  const n = trips.length + noDives;
  if (!n) return t('trips.none');
  return trips.length ? t('trips.line', { n, place: tripPlace(trips[0]) }) : t('trips.count', { n });
}

/** @param {string} iso YYYY-MM-DD… @returns {Date} */
const dayOf = (iso) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

/**
 * Two days as the language writes a range: « 12 au 19 mars », « 12 mars au 2 avril 2026 », « March 12 – 19, 2026 ». One day
 * when both are the same.
 * @param {string} from YYYY-MM-DD… @param {string} to @param {{ year?: boolean }} [options]
 */
export function dayRange(from, to, { year = false } = {}) {
  const format = new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
  const a = dayOf(from);
  const b = dayOf(to || from);
  if (from.slice(0, 10) === (to || from).slice(0, 10)) return format.format(a);
  const range = /** @type {any} */ (format).formatRange ? /** @type {any} */ (format).formatRange(a, b) : `${format.format(a)} – ${format.format(b)}`;
  const join = t('trips.rangeJoin');
  return join ? String(range).replace(/\s*[–-]\s*/, join) : String(range);
}

/** « du 12 au 19 mars 2026 », or « le 12 mars 2026 » for one day. @param {string} from @param {string} to */
export function tripDates(from, to) {
  const one = from.slice(0, 10) === to.slice(0, 10);
  return one ? t('trips.oneDay', { date: dayRange(from, from, { year: true }) }) : t('trips.dates', { range: dayRange(from, to, { year: true }) });
}

/**
 * The dates of a trip in the logbook's date format (the free trip sheet, task 2026-12-17-615; voyage-android-plongees):
 * « du 12 au 2026-03-19 » when both days are in the same month and the format writes the year first, else « du 2026-02-26 au
 * 2026-03-02 »; « le 2026-03-12 » for one day. Languages without a joining word write « 2026-03-12 – 2026-03-19 ».
 * @param {string} from YYYY-MM-DD… @param {string} to
 */
export function logDates(from, to) {
  const a = formatDate(from);
  const b = formatDate(to || from);
  if (a === b) return t('trips.oneDay', { date: a });
  const join = t('trips.rangeJoin');
  const short = join && from.slice(0, 7) === to.slice(0, 7) && /^\d{4}\D\d{2}\D\d{2}$/.test(b);
  return t('trips.dates', { range: `${short ? String(Number(from.slice(8, 10))) : a}${join || '\u00a0– '}${b}` });
}

/** The same with a capital first letter, alone at the top of a line (« Du 12 au 2026-03-19 », ios-voyage-plongees). @param {string} from @param {string} to */
export function logDatesLine(from, to) {
  const s = logDates(from, to);
  return s.charAt(0).toLocaleUpperCase(currentLocale()) + s.slice(1);
}

/** « Quintana Roo, Mexique », from the file. @param {TripFile|null} file */
export function regionLine(file) {
  const country = file?.country ? countryNamer(currentLanguage())(file.country) : '';
  return [file?.region ?? '', country].filter(Boolean).join(', ');
}

/** A dive's line in the trip: « N° 298 · 12 mars, 9 h 10 ». @param {{ number?: number, date: string }} dive */
export function diveLine(dive) {
  const day = new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'long' }).format(dayOf(dive.date));
  const when = `${day}, ${formatTimeOfDay(dive.date)}`;
  return dive.number ? t('trips.diveLine', { n: dive.number, when }) : when;
}

/** « UTC−5 · Cancún », at the trip's first day (summer time counts). @param {string} timeZone @param {string} [at] YYYY-MM-DD… */
export function zoneLabel(timeZone, at = '') {
  const when = at ? Date.parse(`${at.slice(0, 10)}T12:00:00Z`) : Date.now();
  const offset = zoneOffsetMinutes(timeZone, Number.isFinite(when) ? when : Date.now());
  const city = t('trips.zoneCity', { city: zoneCity(timeZone) });
  return offset === null ? city : `${utcLabel(offset)} · ${city}`;
}

/** The time zones the system knows, each with its label, sorted by offset then city. @param {string} [at] */
export function zoneOptions(at = '') {
  /** @type {string[]} */
  let zones = [];
  try {
    zones = /** @type {any} */ (Intl).supportedValuesOf('timeZone');
  } catch {
    zones = [];
  }
  const when = at ? Date.parse(`${at.slice(0, 10)}T12:00:00Z`) : Date.now();
  return zones
    .map((z) => ({ value: z, label: zoneLabel(z, at), offset: zoneOffsetMinutes(z, when) ?? 0 }))
    .sort((a, b) => a.offset - b.offset || a.label.localeCompare(b.label))
    .map(({ value, label }) => ({ value, label }));
}

/** « 6 h plus tôt » @param {number} seconds */
export function shiftText(seconds) {
  const minutes = Math.abs(Math.round(seconds / 60));
  const h = minutes % 60 ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}` : `${minutes / 60} h`;
  return t(seconds < 0 ? 'trips.shift.earlier' : 'trips.shift.later', { h });
}
