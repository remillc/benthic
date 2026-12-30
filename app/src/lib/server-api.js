// @ts-check
// The Benthic server's sign-in API (docs/architecture.md, section 11.2): an e-mail code, no password. Pure apart
// from the transport it is given, so that node:test can drive it. The `message` of an error is for logs only; the
// screens show their own translated text for each `code`.

import { speciesDescriptionOf } from './species.js';
import { speciesArticleOf } from './species-article.js';
import { drawingKey } from './species-drawings.js';

/** The codes the screens know. */
export const SERVER_ERRORS = /** @type {const} */ (['INVALID_ADDRESS', 'WRONG_CODE', 'CODE_EXPIRED', 'TOO_MANY_ATTEMPTS', 'RESEND_TOO_SOON', 'UNREACHABLE']);

/** The codes of the dive validation routes (lib/validation.js); they have no sentence in the dev tools. */
export const VALIDATION_ERRORS = /** @type {const} */ (['TOKEN_UNKNOWN', 'TOKEN_EXPIRED', 'TOKEN_USED', 'OWN_CODE', 'SUBSCRIPTION_REQUIRED', 'TOO_MANY_REQUESTS']);

/** The codes of the photo and video routes (lib/media-sync.js). */
export const MEDIA_ERRORS = /** @type {const} */ (['QUOTA_EXCEEDED']);

/** The codes of the store purchase route (lib/benthic-plus-billing.js): the transaction does not verify, or it belongs to another account. */
export const PURCHASE_ERRORS = /** @type {const} */ (['PURCHASE_INVALID', 'PURCHASE_OTHER_ACCOUNT', 'NOT_ELIGIBLE']);

/** @typedef {typeof SERVER_ERRORS[number]|typeof VALIDATION_ERRORS[number]|typeof MEDIA_ERRORS[number]|typeof PURCHASE_ERRORS[number]|'NOT_FOUND'} ServerErrorCode */

export class ServerError extends Error {
  /**
   * @param {ServerErrorCode} code
   * @param {number} [retryAfterSeconds] only for TOO_MANY_ATTEMPTS and RESEND_TOO_SOON
   */
  constructor(code, retryAfterSeconds) {
    super(code);
    this.name = 'ServerError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * The error of an answer the app cannot use (an error without a known code, a body that lacks what the route promises). It keeps
 * the code `UNREACHABLE`, which the callers that wait and try again read, and carries `answered`: the server did answer, so a
 * screen never shows it as « Le serveur ne répond pas » (lib/failure-kind.js).
 * @returns {ServerError}
 */
export function unusableAnswer() {
  return Object.assign(new ServerError('UNREACHABLE'), { answered: true });
}

/**
 * The error of a response: its own code when the body carries a known one; anything else (a 5xx, an unknown route,
 * a body that is not JSON) is the server being unreachable.
 * @param {number} status
 * @param {any} body the parsed JSON, or null
 * @returns {ServerError}
 */
export function errorFromResponse(status, body) {
  const code = body?.error?.code;
  const retry = Number.isFinite(body?.error?.retryAfterSeconds) ? Number(body.error.retryAfterSeconds) : undefined;
  if (typeof code === 'string' && (/** @type {readonly string[]} */ (SERVER_ERRORS).includes(code) || /** @type {readonly string[]} */ (VALIDATION_ERRORS).includes(code) || /** @type {readonly string[]} */ (MEDIA_ERRORS).includes(code) || /** @type {readonly string[]} */ (PURCHASE_ERRORS).includes(code)) && code !== 'UNREACHABLE') {
    return new ServerError(/** @type {ServerErrorCode} */ (code), retry);
  }
  const unreachable = unusableAnswer();
  // What the server said, for the one caller that tells a missing object from a missing route (mediaDownloadUrl).
  /** @type {any} */ (unreachable).serverCode = typeof code === 'string' ? code : '';
  return unreachable;
}

/**
 * @typedef {{ method: string, url: string, headers?: Record<string, string>, body?: unknown }} ServerRequest
 * @typedef {{ status: number, text: string }} ServerResponse
 * @typedef {(request: ServerRequest) => Promise<ServerResponse>} ServerTransport
 */

/**
 * @typedef {Object} ServerSession
 * @property {string} sessionToken
 * @property {{ id: string, email: string, isNew: boolean, subscribed?: boolean, desktopAccess?: boolean, subscriptionEndedOn?: string|null }} user
 * @property {{ url: string, branch: string }} repository
 * @property {{ username: string, token: string }} git
 */

/**
 * @typedef {{
 *   email?: string,
 *   name?: string,
 *   signInMethod?: 'google'|'apple'|'email',
 *   subscription?: { subscribed?: boolean, store?: 'google'|'apple', price?: string, renewsOn?: string, willRenew?: boolean },
 *   storage?: { usedBytes?: number, limitBytes?: number },
 *   benthicPlus?: { active: boolean, endsOn?: string, endedOn?: string, storeName?: 'apple'|'google', dataDeletedOn?: string,
 *     store?: boolean, manualUntil?: string, manualReason?: string, lifetime?: { store: 'apple'|'google', purchasedOn?: string } },
 *   benthicDesktop?: { purchased: boolean, purchasedOn?: string, store?: 'apple'|'web' },
 *   desktopAccess?: { granted: boolean, source?: 'benthic_plus'|'benthic_desktop' },
 *   lifetimeDesktopDiscount?: boolean,
 * }} AccountOverview
 * Tasks 2026-11-27-414 and 416: `benthicPlus` is the annual subscription (`endsOn`: the end of the period paid, `endedOn`: the day the last
 * one ended), `benthicDesktop` the one-time web purchase (no end date), `desktopAccess` what the desktop app computes from them.
 * Task 2026-12-22-648: `benthicPlus.lifetime` is Benthic+ for life, bought once in a store (no end date); `subscription.willRenew`
 * says whether a yearly subscription still renews (absent when the server does not know), for the reminder to cancel it.
 * Task 2026-12-22-651: `lifetimeDesktopDiscount` is true while the account owns Benthic Desktop: Benthic+ for life is then offered at
 * 30 % off (the product app.benthicdivelog.plus.lifetime.desktop).
 * Task 2026-12-01-465: `name` is the account's name, absent when it has none (benthic-server task 466).
 */

/**
 * A sign-in answer as the app keeps it. A Benthic Desktop buyer has no logbook on the server (benthic-server task 484): the answer
 * then has no repository and no git token, given here as empty strings; any other answer without a session is refused.
 * @param {any} r
 * @returns {ServerSession}
 */
export function sessionOf(r) {
  if (typeof r?.sessionToken !== 'string' || !r.sessionToken) throw unusableAnswer();
  const hasLogbook = !!r.repository?.url;
  if (hasLogbook && !r.git?.token) throw unusableAnswer();
  if (!hasLogbook && r.user?.desktopAccess !== true && r.user?.subscribed === true) throw unusableAnswer();
  return {
    ...r,
    repository: hasLogbook ? r.repository : { url: '', branch: '' },
    git: hasLogbook ? r.git : { username: '', token: '' },
  };
}

/** The longest account name the server keeps (benthic-server task 466). */
export const ACCOUNT_NAME_MAX = 80;

/**
 * An account name as the server keeps it: trimmed, inner runs of white space made one space, at most 80 characters.
 * @param {unknown} text
 * @returns {string} '' when nothing is left (the name cannot be saved)
 */
export function cleanAccountName(text) {
  if (typeof text !== 'string') return '';
  return [...text.trim().replace(/\s+/g, ' ')].slice(0, ACCOUNT_NAME_MAX).join('').trim();
}

/**
 * The parts of the account overview that are well formed; anything else is dropped (the screen has a placeholder).
 * @param {any} r
 * @returns {AccountOverview}
 */
export function overviewOf(r) {
  /** @type {AccountOverview} */
  const out = {};
  if (typeof r?.email === 'string') out.email = r.email;
  const name = cleanAccountName(r?.name);
  if (name) out.name = name;
  if (['google', 'apple', 'email'].includes(r?.signInMethod)) out.signInMethod = r.signInMethod;
  const sub = r?.subscription;
  if (sub && typeof sub === 'object') {
    out.subscription = {};
    if (typeof sub.subscribed === 'boolean') out.subscription.subscribed = sub.subscribed;
    if (sub.store === 'google' || sub.store === 'apple') out.subscription.store = sub.store;
    if (typeof sub.price === 'string' && sub.price) out.subscription.price = sub.price;
    if (typeof sub.renewsOn === 'string' && /^\d{4}-\d{2}-\d{2}/.test(sub.renewsOn)) out.subscription.renewsOn = sub.renewsOn.slice(0, 10);
    if (typeof sub.willRenew === 'boolean') out.subscription.willRenew = sub.willRenew;
  }
  // The two rights apart and the desktop access computed from them (tasks 2026-11-27-414 and 416).
  const day = (/** @type {unknown} */ v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);
  const plus = r?.benthicPlus;
  if (plus && typeof plus === 'object' && typeof plus.active === 'boolean') {
    out.benthicPlus = { active: plus.active };
    if (day(plus.endsOn)) out.benthicPlus.endsOn = day(plus.endsOn);
    if (day(plus.endedOn)) out.benthicPlus.endedOn = day(plus.endedOn);
    // Task 2026-12-03-483: the store of a running store subscription, and the day an ended one's data is deleted.
    if (plus.storeName === 'apple' || plus.storeName === 'google') out.benthicPlus.storeName = plus.storeName;
    if (day(plus.dataDeletedOn)) out.benthicPlus.dataDeletedOn = day(plus.dataDeletedOn);
    // A hand grant of the console (benthic-server, docs/desktop-access.md): `store` false, the grant's end and its reason.
    if (typeof plus.store === 'boolean') out.benthicPlus.store = plus.store;
    if (day(plus.manualUntil)) out.benthicPlus.manualUntil = day(plus.manualUntil);
    if (typeof plus.manualReason === 'string' && /^[a-z_]{1,20}$/.test(plus.manualReason)) out.benthicPlus.manualReason = plus.manualReason;
    // Task 2026-12-22-648: Benthic+ for life, the store it was bought in and the day.
    const life = plus.lifetime;
    if (life && typeof life === 'object' && (life.store === 'apple' || life.store === 'google')) {
      out.benthicPlus.lifetime = { store: life.store };
      if (day(life.purchasedOn)) out.benthicPlus.lifetime.purchasedOn = day(life.purchasedOn);
    }
  }
  const desktop = r?.benthicDesktop;
  if (desktop && typeof desktop === 'object' && typeof desktop.purchased === 'boolean') {
    out.benthicDesktop = { purchased: desktop.purchased };
    if (day(desktop.purchasedOn)) out.benthicDesktop.purchasedOn = day(desktop.purchasedOn);
    if (desktop.store === 'apple' || desktop.store === 'web') out.benthicDesktop.store = desktop.store;
  }
  if (typeof r?.lifetimeDesktopDiscount === 'boolean') out.lifetimeDesktopDiscount = r.lifetimeDesktopDiscount;
  const da = r?.desktopAccess;
  if (da && typeof da === 'object' && typeof da.granted === 'boolean') {
    out.desktopAccess = { granted: da.granted };
    if (da.source === 'benthic_plus' || da.source === 'benthic_desktop') out.desktopAccess.source = da.source;
  }
  const st = r?.storage;
  if (st && typeof st === 'object' && typeof st.usedBytes === 'number' && st.usedBytes >= 0) {
    out.storage = { usedBytes: st.usedBytes };
    if (typeof st.limitBytes === 'number' && st.limitBytes > 0) out.storage.limitBytes = st.limitBytes;
  }
  return out;
}

/**
 * A catalogue photo of a server's answer, checked, or null.
 * @param {any} p @returns {import('./species.js').CataloguePhoto|null}
 */
function cataloguePhotoOf(p) {
  return p && typeof p.url === 'string' ? {
    url: p.url, thumbUrl: typeof p.thumbUrl === 'string' ? p.thumbUrl : p.url, author: String(p.author ?? ''),
    license: String(p.license ?? ''), licenseUrl: p.licenseUrl ?? null, source: String(p.source ?? ''), sourceUrl: p.sourceUrl ?? null,
  } : null;
}

/**
 * The catalogue species of a server's answer (search, lookup; benthic-server docs/species-catalogue.md), checked field by field.
 * @param {any[]} list @param {string} lang
 * @returns {import('./species.js').CatalogueSpecies[]}
 */
function catalogueSpecies(list, lang) {
  return list
    .filter((/** @type {any} */ s) => s && typeof s.id === 'string' && typeof s.scientificName === 'string')
    .map((/** @type {any} */ s) => ({
      id: s.id,
      name: typeof s.name === 'string' && s.name ? s.name : s.scientificName,
      // The name is its genus's or family's (task 2026-12-24-668): the screens tag it. A server that does not say: the species' own.
      ...(s.name && (s.nameSource === 'genus' || s.nameSource === 'family') ? { nameSource: /** @type {'genus'|'family'} */ (s.nameSource) } : {}),
      scientificName: s.scientificName,
      family: typeof s.family === 'string' ? s.family : '',
      habitats: Array.isArray(s.habitats) ? s.habitats.filter((/** @type {unknown} */ h) => typeof h === 'string') : [],
      // The drawing shown when there is no photo (task 2026-12-24-665): a key the app knows, else none.
      drawing: drawingKey(s.drawing),
      // The name the text matched when it is not the one shown (« aussi appelée … »), from a server that gives it.
      ...(typeof s.matchedName === 'string' && s.matchedName && s.matchedName !== s.name ? { alias: s.matchedName.toLocaleLowerCase(lang) } : {}),
      photo: cataloguePhotoOf(s.photo),
      ...('description' in s ? { description: speciesDescriptionOf(s.description) } : {}),
      // « Répartition » (task 2026-12-26-678): the areas the species was recorded in, most records first; a server from before gives none.
      ...(s.range && typeof s.range === 'object' ? { range: serverRangeOf(s.range) } : {}),
      // With a position: recorded in the site's own sea or ecoregion (« Signalées dans cette région »).
      ...(typeof s.inRegion === 'boolean' ? { inRegion: s.inRegion } : {}),
    }));
}

/** @param {any} r @returns {import('./species.js').ServerRange} */
function serverRangeOf(r) {
  /** @param {unknown} list */
  const areas = (list) => (Array.isArray(list) ? list : [])
    .filter((/** @type {any} */ a) => a && typeof a.name === 'string' && a.name.trim() !== '')
    .map((/** @type {any} */ a) => ({ name: a.name.trim(), here: a.here === true }));
  return { ecoregions: areas(r.ecoregions), seas: areas(r.seas) };
}

/**
 * @param {{ baseUrl: string, transport: ServerTransport }} options an empty `baseUrl`: no server configured
 */
export function createServerApi({ baseUrl, transport }) {
  /**
   * @param {string} method @param {string} path @param {unknown} [body] @param {Record<string, string>} [headers]
   * @returns {Promise<any>}
   */
  async function call(method, path, body, headers) {
    if (!baseUrl) throw new ServerError('UNREACHABLE');
    let response;
    try {
      response = await transport({ method, url: baseUrl + path, body, ...(headers ? { headers } : {}) });
    } catch (e) {
      // No answer: the one case that is the network. What the transport said is kept for the log (lib/failure-kind.js).
      throw Object.assign(new ServerError('UNREACHABLE'), { cause: e });
    }
    let json = null;
    try {
      json = response.text ? JSON.parse(response.text) : null;
    } catch {
      json = null;
    }
    // A deletion answers with an empty body (204) as well as with a JSON one.
    if (response.status >= 200 && response.status < 300 && (json || method === 'DELETE' || response.status === 204)) return json ?? {};
    const failure = errorFromResponse(response.status, json);
    // The HTTP status, for the one caller that tells a session the server ended (401) from a server that does not answer (reportDevice).
    /** @type {any} */ (failure).status = response.status;
    throw failure;
  }

  return {
    /**
     * Sends a code to the address, in the app's language (the server writes the e-mail in it).
     * @param {string} email
     * @param {string} [language] the interface language (currentLanguage(): 'fr', 'fr-CA', 'en', 'de', 'es', 'ja', 'it', 'ko', 'zh'); sent as `locale`, 'fr' or 'en' (the server has no other language yet)
     * @returns {Promise<{ expiresInSeconds: number, resendAfterSeconds: number }>}
     */
    async requestCode(email, language) {
      const r = await call('POST', '/v1/auth/code', { email: email.trim(), ...(language ? { locale: /^fr/i.test(language) ? 'fr' : 'en' } : {}) });
      return { expiresInSeconds: Number(r.expiresInSeconds) || 600, resendAfterSeconds: Number(r.resendAfterSeconds) || 30 };
    },

    /**
     * Checks the code; the account is created when the address is new.
     * @param {string} email @param {string} code
     * @param {import('./device-report.js').DeviceReport|null} [device] what this device tells the server about itself (lib/device-report.js)
     * @returns {Promise<ServerSession>}
     */
    async verifyCode(email, code, device) {
      const r = await call('POST', '/v1/auth/verify', { email: email.trim(), code, ...(device ? { device } : {}) });
      return sessionOf(r);
    },

    /**
     * A single-use nonce for the next Google or Apple sign-in, valid 10 minutes (benthic-server docs/sign-in-with-google.md,
     * « Server-issued nonces »). null when the server is older and has no such route (404): the app then makes its own.
     * @param {'google'|'apple'} provider
     * @returns {Promise<string|null>}
     */
    async authNonce(provider) {
      let r;
      try {
        r = await call('POST', '/v1/auth/nonce', { provider });
      } catch (e) {
        if (/** @type {any} */ (e)?.status === 404) return null;
        throw e;
      }
      if (typeof r?.nonce !== 'string' || r.nonce.length < 16) throw unusableAnswer();
      return r.nonce;
    },

    /**
     * Signs in with an Apple account (the answer of signInWithApple); the account is created when it is new.
     * @param {{ idToken: string, nonce: string, authorizationCode?: string, name?: string, device?: import('./device-report.js').DeviceReport|null }} apple
     * @returns {Promise<ServerSession>}
     */
    async signInApple({ idToken, nonce, authorizationCode, name, device }) {
      const r = await call('POST', '/v1/auth/apple', { identityToken: idToken, nonce, ...(authorizationCode ? { authorizationCode } : {}), ...(name ? { name } : {}), ...(device ? { device } : {}) });
      return sessionOf(r);
    },

    /**
     * Signs in with a Google account (the answer of signInWithGoogle); the account is created when it is new.
     * @param {{ idToken: string, nonce: string, name?: string, device?: import('./device-report.js').DeviceReport|null }} google
     * @returns {Promise<ServerSession>}
     */
    async signInGoogle({ idToken, nonce, name, device }) {
      const r = await call('POST', '/v1/auth/google', { idToken, nonce, ...(name ? { name } : {}), ...(device ? { device } : {}) });
      return sessionOf(r);
    },

    /**
     * What the account screen shows (task 2026-11-18-281): how the diver signs in, the subscription and the photo space.
     * Every field is optional and the screen shows a placeholder for what is missing. Expected shape:
     * `{ email, signInMethod: 'google'|'apple'|'email', subscription: { subscribed: boolean, store:
     * 'google'|'apple', price: string, renewsOn: 'YYYY-MM-DD' }, storage: { usedBytes, limitBytes } }`.
     * @param {string} sessionToken
     * @returns {Promise<AccountOverview>}
     */
    async accountOverview(sessionToken) {
      return overviewOf(await call('GET', '/v1/account', undefined, { Authorization: `Bearer ${sessionToken}` }));
    },

    /**
     * Renames the account (task 2026-12-01-465, `PATCH /v1/account { name }`, benthic-server task 466). The server answers
     * with the overview, so the name shown is the one it kept. An empty name clears it (2 December 2026: the apps then show
     * the e-mail; benthic-server 549b7b5).
     * @param {string} sessionToken @param {string} name
     * @returns {Promise<AccountOverview>}
     */
    async renameAccount(sessionToken, name) {
      const clean = cleanAccountName(name);
      return overviewOf(await call('PATCH', '/v1/account', { name: clean }, { Authorization: `Bearer ${sessionToken}` }));
    },

    /**
     * The apps' public configuration (`GET /v1/config`, no session): `subscriptionsOpen`, whether a store purchase of Benthic+ may
     * start (lib/subscriptions-open.js).
     * @returns {Promise<{ subscriptionsOpen?: boolean }>}
     */
    async config() {
      return call('GET', '/v1/config');
    },

    /**
     * The account's appAccountToken (`GET /v1/purchases/apple/token`): the UUID put in an App Store purchase, so that the
     * server knows which Benthic account bought it.
     * @param {string} sessionToken
     * @returns {Promise<string>}
     */
    async appleAccountToken(sessionToken) {
      const r = await call('GET', '/v1/purchases/apple/token', undefined, { Authorization: `Bearer ${sessionToken}` });
      if (typeof r?.appAccountToken !== 'string' || !/^[0-9a-f-]{36}$/i.test(r.appAccountToken)) throw unusableAnswer();
      return r.appAccountToken;
    },

    /**
     * Sends an App Store transaction (its JWS) to the server, which verifies it and grants Benthic+ (`POST /v1/purchases/apple`).
     * Rejects with PURCHASE_INVALID, PURCHASE_OTHER_ACCOUNT or NOT_ELIGIBLE (task 2026-12-22-651). `session`: a fresh sign-in answer, when the purchase made the
     * account's logbook (an account that had none): the app keeps it instead of the session it bought with.
     * @param {string} sessionToken @param {string} signedTransaction
     * `lifetime`: the transaction is Benthic+ for life (task 2026-12-22-648).
     * @returns {Promise<{ subscribed: boolean, endsOn: string|null, lifetime?: boolean, session?: ServerSession }>}
     */
    async applePurchase(sessionToken, signedTransaction) {
      const r = await call('POST', '/v1/purchases/apple', { signedTransaction }, { Authorization: `Bearer ${sessionToken}` });
      const out = { subscribed: r?.subscribed === true, endsOn: typeof r?.endsOn === 'string' ? r.endsOn : null, ...(r?.lifetime === true ? { lifetime: true } : {}) };
      return r?.session ? { ...out, session: sessionOf(r.session) } : out;
    },

    /**
     * The account's obfuscated id for Google Play (`GET /v1/purchases/google/token`): an opaque UUID put in the purchase
     * (`setObfuscatedAccountId`), so that the server knows which Benthic account bought it. Never the e-mail.
     * @param {string} sessionToken
     * @returns {Promise<string>}
     */
    async googleAccountId(sessionToken) {
      const r = await call('GET', '/v1/purchases/google/token', undefined, { Authorization: `Bearer ${sessionToken}` });
      if (typeof r?.obfuscatedAccountId !== 'string' || !/^[0-9a-f-]{36}$/i.test(r.obfuscatedAccountId)) throw unusableAnswer();
      return r.obfuscatedAccountId;
    },

    /**
     * Sends a Google Play purchase (its purchase token) to the server, which reads it from Google and grants Benthic+
     * (`POST /v1/purchases/google`). Rejects with PURCHASE_INVALID, PURCHASE_OTHER_ACCOUNT or NOT_ELIGIBLE (task 2026-12-22-651). `pending`: a payment still to
     * clear (nothing granted yet). `session`: as for applePurchase.
     * `productId`: the product bought (the yearly subscription when absent; Benthic+ for life, a one-time product, task
     * 2026-12-22-648), which Google's API needs to read the purchase.
     * @param {string} sessionToken @param {string} purchaseToken @param {string} [productId]
     * @returns {Promise<{ subscribed: boolean, endsOn: string|null, pending?: boolean, lifetime?: boolean, session?: ServerSession }>}
     */
    async googlePurchase(sessionToken, purchaseToken, productId) {
      const body = productId ? { purchaseToken, productId } : { purchaseToken };
      const r = await call('POST', '/v1/purchases/google', body, { Authorization: `Bearer ${sessionToken}` });
      const out = { subscribed: r?.subscribed === true, endsOn: typeof r?.endsOn === 'string' ? r.endsOn : null, ...(r?.pending === true ? { pending: true } : {}), ...(r?.lifetime === true ? { lifetime: true } : {}) };
      return r?.session ? { ...out, session: sessionOf(r.session) } : out;
    },

    /**
     * Whether the server says the account is subscribed (`GET /v1/account`, `subscription.subscribed`).
     * @param {string} sessionToken
     * @returns {Promise<boolean|null>} null when the answer does not say
     */
    async subscribed(sessionToken) {
      const r = await call('GET', '/v1/account', undefined, { Authorization: `Bearer ${sessionToken}` });
      return typeof r?.subscription?.subscribed === 'boolean' ? r.subscription.subscribed : null;
    },

    /**
     * Deletes the account and what the server keeps for it (the logbook's repository, the photos). The server does not
     * answer this route yet. The logbook on the device is not touched.
     * @param {string} sessionToken
     * @returns {Promise<void>}
     */
    async deleteAccount(sessionToken) {
      await call('DELETE', '/v1/account', undefined, { Authorization: `Bearer ${sessionToken}` });
    },

    /**
     * Dive validation by QR code (inbox task 2026-11-19-309): a one-time code for the dives, valid 10 minutes.
     * @param {string} sessionToken @param {import('./validation.js').Summary} summary
     * @returns {Promise<{ token: string, expiresAt: string }>}
     */
    async createValidationCode(sessionToken, summary) {
      const r = await call('POST', '/v1/validations/tokens', { summary }, { Authorization: `Bearer ${sessionToken}` });
      if (typeof r.token !== 'string' || typeof r.expiresAt !== 'string') throw unusableAnswer();
      return { token: r.token, expiresAt: r.expiresAt };
    },

    /**
     * The signer confirms: his name, role and instructor number; `scannedAt` when the confirmation was queued offline.
     * @param {string} sessionToken
     * @param {{ token: string, signer: { name: string, role: string, instructorNumber: string }, scannedAt?: string }} f
     * @returns {Promise<void>}
     */
    async confirmValidation(sessionToken, { token, signer, scannedAt }) {
      await call('POST', '/v1/validations/confirm', { token, ...signer, ...(scannedAt ? { scannedAt } : {}) }, { Authorization: `Bearer ${sessionToken}` });
    },

    /**
     * What the signer answered, for the diver's pending validation.
     * @param {string} sessionToken @param {string} token
     * @returns {Promise<{ status: 'waiting'|'confirmed'|'expired', signer?: { name: string, role: string, instructorNumber?: string }, confirmedAt?: string }>}
     */
    async validationResult(sessionToken, token) {
      return call('POST', '/v1/validations/result', { token }, { Authorization: `Bearer ${sessionToken}` });
    },

    /**
     * A signed address to upload an object of the account (photos and videos, docs/architecture.md 11.6). `exists`: the
     * server already holds it, nothing to send. QUOTA_EXCEEDED when the account is full; SUBSCRIPTION_REQUIRED without Benthic+.
     * @param {string} sessionToken @param {string} hash @param {number} size
     * @returns {Promise<{ exists: true }|{ exists: false, url: string, headers: Record<string, string> }>}
     */
    async mediaUploadUrl(sessionToken, hash, size) {
      const r = await call('POST', '/v1/media/upload-url', { hash, size }, { Authorization: `Bearer ${sessionToken}` });
      if (r.exists === true) return { exists: true };
      if (typeof r.url !== 'string') throw unusableAnswer();
      return { exists: false, url: r.url, headers: r.headers && typeof r.headers === 'object' ? r.headers : {} };
    },

    /**
     * A signed address to download an object of the account. NOT_FOUND when the server does not hold it (yet).
     * @param {string} sessionToken @param {string} hash @returns {Promise<{ url: string, size: number|null }>}
     */
    async mediaDownloadUrl(sessionToken, hash) {
      let r;
      try {
        r = await call('POST', '/v1/media/download-url', { hash }, { Authorization: `Bearer ${sessionToken}` });
      } catch (e) {
        // 404 NOT_FOUND from the route itself: the object is not on the server (yet).
        if (/** @type {any} */ (e)?.serverCode === 'NOT_FOUND') throw new ServerError('NOT_FOUND');
        throw e;
      }
      if (typeof r.url !== 'string') throw unusableAnswer();
      return { url: r.url, size: Number.isFinite(r.size) ? r.size : null };
    },

    /**
     * Moves an object of the account to the server's trash (a photo deleted from the logbook, task 2026-12-22-645): kept 90
     * days there, then purged (benthic-server/docs/media-retention.md). NOT_FOUND when the server does not hold it.
     * @param {string} sessionToken @param {string} hash @returns {Promise<void>}
     */
    async mediaTrash(sessionToken, hash) {
      try {
        await call('POST', '/v1/media/trash', { hash }, { Authorization: `Bearer ${sessionToken}` });
      } catch (e) {
        if (/** @type {any} */ (e)?.serverCode === 'NOT_FOUND') throw new ServerError('NOT_FOUND');
        throw e;
      }
    },

    /**
     * Searches the species catalogue (task 2026-12-22-653; benthic-server docs/species-catalogue.md): any name, in any language;
     * the common name comes in `lang`. With `lat` and `lon` (the dive site, rounded: lib/species-region.js searchPosition), the
     * species living near it come first within each kind of match. SUBSCRIPTION_REQUIRED without Benthic+, TOO_MANY_REQUESTS past 120
     * searches a minute.
     * @param {string} sessionToken @param {{ q: string, lang: string, limit?: number, offset?: number, lat?: number|null, lon?: number|null }} o
     * @returns {Promise<{ results: import('./species.js').CatalogueSpecies[], nextOffset: number|null }>}
     */
    async speciesSearch(sessionToken, { q, lang, limit = 20, offset = 0, lat = null, lon = null }) {
      const query = new URLSearchParams({ q, lang, limit: String(limit), offset: String(offset) });
      if (typeof lat === 'number' && typeof lon === 'number') {
        query.set('lat', String(lat));
        query.set('lon', String(lon));
      }
      const r = await call('GET', `/v1/species/search?${query}`, undefined, { Authorization: `Bearer ${sessionToken}` });
      if (!Array.isArray(r.results)) throw unusableAnswer();
      return { results: catalogueSpecies(r.results, lang), nextOffset: Number.isInteger(r.nextOffset) ? r.nextOffset : null };
    },

    /**
     * Species the app already has, by their catalogue ids (1 to 100; task 2026-12-23-661): the same objects as search, with the
     * description in `lang` (else English, else null). Unknown ids are left out.
     * With `lat` and `lon` (the dive site, rounded), each species' `range` marks the site's area.
     * @param {string} sessionToken @param {{ ids: string[], lang: string, lat?: number|null, lon?: number|null }} o
     * @returns {Promise<{ species: import('./species.js').CatalogueSpecies[] }>}
     */
    async speciesLookup(sessionToken, { ids, lang, lat = null, lon = null }) {
      const query = new URLSearchParams({ ids: ids.join(','), lang });
      if (typeof lat === 'number' && typeof lon === 'number') {
        query.set('lat', String(lat));
        query.set('lon', String(lon));
      }
      const r = await call('GET', `/v1/species/lookup?${query}`, undefined, { Authorization: `Bearer ${sessionToken}` });
      if (!Array.isArray(r.species)) throw unusableAnswer();
      return { species: catalogueSpecies(r.species, lang) };
    },

    /**
     * The whole Wikipedia article of a catalogue species (task 2026-12-30-692; benthic-server task 693), its sections after the lead,
     * in `lang` else in the language of the summary's source. The server fetches and keeps it; the app never asks Wikipedia.
     * `article` null: Wikipedia has none (or none the app can show). Benthic+ only.
     * @param {string} sessionToken @param {{ id: string, lang: string }} o
     * @returns {Promise<{ article: import('./species-article.js').SpeciesArticle|null }>}
     */
    async speciesArticle(sessionToken, { id, lang }) {
      const r = await call('GET', `/v1/species/article?${new URLSearchParams({ id, lang })}`, undefined, { Authorization: `Bearer ${sessionToken}` });
      if (!r || typeof r !== 'object' || !('article' in r)) throw unusableAnswer();
      return { article: speciesArticleOf(r.article) };
    },

    /**
     * The catalogue's offline list: the most observed species, names in `lang` and English, each one's photo, and the archive of
     * their thumbnails (`thumbs`, null when the server has none), and the lookups of the seas and freshwater ecoregions for ranking near
     * the dive (`seas`, `ecoregions`, null likewise).
     * @param {string} sessionToken @param {string} lang the app's language without its region
     * @returns {Promise<{ version: number, generatedAt: string, lang: string, species: import('./species.js').OfflineSpecies[], thumbs: { url: string, size: number, sha256: string }|null, seas: import('./species-region.js').SeaLookup|null, ecoregions: import('./species-region.js').SeaLookup|null }>}
     */
    async speciesOfflineList(sessionToken, lang) {
      const r = await call('GET', `/v1/species/offline-list?${new URLSearchParams({ lang })}`, undefined, { Authorization: `Bearer ${sessionToken}` });
      if (!Array.isArray(r.species)) throw unusableAnswer();
      const species = r.species
        .filter((/** @type {any} */ s) => s && typeof s.id === 'string' && typeof s.scientificName === 'string')
        .map((/** @type {any} */ s) => {
          const { photo: raw, ...rest } = s;
          const photo = cataloguePhotoOf(raw);
          return { ...rest, names: s.names && typeof s.names === 'object' ? s.names : {}, ...(photo ? { photo } : {}) };
        });
      const t = r.thumbs;
      const thumbs = t && typeof t.url === 'string' && typeof t.sha256 === 'string' && Number.isFinite(Number(t.size)) ? { url: t.url, size: Number(t.size), sha256: t.sha256 } : null;
      // The seas' and ecoregions' lookups (lib/species-region.js): kept as given when they have their parts, else none (an older server).
      const lookupOf = (/** @type {any} */ z) => (z && Number(z.deg) > 0 && typeof z.grid === 'string' && Array.isArray(z.ids) && Array.isArray(z.neighbours)
        ? { version: Number(z.version) || 1, deg: Number(z.deg), ids: z.ids.map(Number), grid: z.grid, neighbours: z.neighbours.map(String),
        ...(Array.isArray(z.names) ? { names: z.names.map(String) } : {}) } : null);
      return { version: Number(r.version) || 1, generatedAt: String(r.generatedAt ?? ''), lang: typeof r.lang === 'string' ? r.lang : '', species, thumbs, seas: lookupOf(r.seas), ecoregions: lookupOf(r.ecoregions) };
    },

    /**
     * Registers or refreshes this device's push token (inbox task 2026-11-23-356, part 3): only an access request wakes a
     * closed app. `deviceId` is the id of the device's `keys/devices/<id>.json` record.
     * @param {string} sessionToken @param {{ deviceId: string, platform: 'android'|'ios', token: string }} f
     * @returns {Promise<void>}
     */
    async registerPushToken(sessionToken, { deviceId, platform, token }) {
      await call('POST', '/v1/devices/push-token', { deviceId, platform, token }, { Authorization: `Bearer ${sessionToken}` });
    },

    /**
     * Removes this device's push token (sign-out, device unpaired).
     * @param {string} sessionToken @param {string} deviceId
     * @returns {Promise<void>}
     */
    async removePushToken(sessionToken, deviceId) {
      await call('DELETE', `/v1/devices/push-token?deviceId=${encodeURIComponent(deviceId)}`, undefined, { Authorization: `Bearer ${sessionToken}` });
    },

    /**
     * Ends the session on the server; the tokens registered with it go too.
     * @param {string} sessionToken
     * @returns {Promise<void>}
     */
    async signOut(sessionToken) {
      await call('POST', '/v1/auth/sign-out', undefined, { Authorization: `Bearer ${sessionToken}` });
    },

    /**
     * Tells the server what this device is (task 2026-11-28-431): `PUT /v1/session/device`, at each sync and each desktop access check. 'ended'
     * when the server says the session is gone (the device was signed out from the console); 'failed' for anything else.
     * @param {string} sessionToken @param {import('./device-report.js').DeviceReport} device
     * @returns {Promise<'ok'|'ended'|'failed'>}
     */
    async reportDevice(sessionToken, device) {
      try {
        await call('PUT', '/v1/session/device', device, { Authorization: `Bearer ${sessionToken}` });
        return 'ok';
      } catch (e) {
        return /** @type {any} */ (e)?.status === 401 ? 'ended' : 'failed';
      }
    },

    /**
     * Sends a feedback (task 2026-12-11-579, `POST /v1/feedback`, benthic-server docs/feedback.md): with the session when
     * there is one, anonymous (no Authorization header) when `sessionToken` is empty. Never throws: resolves with the HTTP
     * status, undefined when the server could not be reached (lib/feedback.js, feedbackOutcome).
     * @param {string} sessionToken '' for an anonymous feedback @param {Record<string, unknown>} body lib/feedback.js, feedbackBody
     * @returns {Promise<number|undefined>}
     */
    async sendFeedback(sessionToken, body) {
      if (!baseUrl) return undefined;
      try {
        const headers = sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {};
        const response = await transport({ method: 'POST', url: `${baseUrl}/v1/feedback`, body, headers });
        return typeof response?.status === 'number' ? response.status : undefined;
      } catch {
        return undefined;
      }
    },

    /** @returns {Promise<boolean>} whether the server answers */
    async reachable() {
      try {
        const r = await call('GET', '/v1/health');
        return r.status === 'ok' || r.status === 'degraded';
      } catch {
        return false;
      }
    },
  };
}

/**
 * A plain address check before asking for a code: something before the @, a dot in the domain. The server has the
 * last word (INVALID_ADDRESS).
 * @param {string} email
 */
export function plausibleEmail(email) {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email.trim());
}
