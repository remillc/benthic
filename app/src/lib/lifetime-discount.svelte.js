// @ts-check
// Benthic+ for life at 30 % off for Benthic Desktop buyers (task 2026-12-22-651): whether the account the offer buys for owns Benthic
// Desktop, as the server says (GET /v1/account `lifetimeDesktopDiscount`). The offer's « À vie » card then shows the lower price, the
// usual one struck through and the line of the discount, and « Acheter Benthic+ à vie » buys the product
// app.benthicdivelog.plus.lifetime.desktop (lib/benthic-plus-billing.js, lifetimeProductFor). The server checks it again at the purchase.
// Without a session (no account yet) or without an answer, the offer keeps the usual price.
import { billing } from './benthic-plus-purchase.js';

export const lifetimeDiscount = $state({ eligible: false });

/** Asks the server again for the account the offer buys for; called when the offer opens. */
export async function refreshLifetimeDiscount() {
  let eligible = false;
  try {
    const b = await billing();
    const api = /** @type {ReturnType<typeof import('./server-api.js').createServerApi>|undefined} */ (/** @type {unknown} */ (b.api));
    if (b.sessionToken && api) eligible = (await api.accountOverview(b.sessionToken)).lifetimeDesktopDiscount === true;
  } catch {
    // No answer: the usual price.
  }
  lifetimeDiscount.eligible = eligible;
}
