# Paddle: going live

Benthic Desktop is sold through Paddle Billing. Since 7 December 2026, the purchase works end to end in Paddle's **Sandbox**: the site's purchase page, the webhook to the server, the account's access and the confirmation e-mail.

Paddle's **live** account is a separate account (vendors.paddle.com). Nothing in the Sandbox is copied to it. This list is what to do, in order, the day Benthic Desktop goes on sale, after the beta.

## Before: account verification

Christian sent the verification on 7 December 2026:

- the account type: sole proprietorship, Canada;
- the product description;
- the domain `benthicdivelog.app`, with the pricing page `/desktop/buy`, the terms and the refund policy `/sale-terms`, and the privacy policy `/privacy`.

Paddle reviews it and writes if it needs more, such as an identity document.

To do before Paddle reviews the domain: the terms of sale (`site/sale-terms/en.html` and `fr.html`) must name the seller, with the legal name Paddle has on file.

## 1. Live account: catalog

1. Open Paddle → **Catalog** → **Products** and create the product « Benthic Desktop », with the same name, description and tax category (standard digital goods / software) as in the Sandbox.
2. Add its price: a one-time price of US$29.99, with the price overrides by country of the business plan (section 2), the same as in the Sandbox; Canada: CA$39.99 (in Quebec, with 5.99 of taxes: 45.98 at checkout).
3. Note the price id (`pri_…`).

## 2. Live account: checkout

1. Open **Checkout** → **Checkout settings**:
   - set the default payment link to `https://benthicdivelog.app/desktop/buy`;
   - check that `benthicdivelog.app` appears in the approved domains (done: « Checkout approved » in the live account on 14 December 2026).
   - under **Checkout configuration** → **Payment methods**: PayPal, Apple Pay, Google Pay and Bancontact (Christian turned them on on 14 December 2026; check that they are on in the live account). Bancontact shows only to buyers in Belgium and only for a price in euros;
   - Apple Pay: Paddle's domain association file is on the site (`https://benthicdivelog.app/.well-known/apple-developer-merchantid-domain-association`, from `site/`); open **My account** → **Settings** → **Website approval** → **Confirm verification**. Without it, Apple Pay opens in a pop-up on a Paddle.com domain. Done in the live account on 14 December 2026 (« Apple Pay approved »).
2. Open **Checkout settings** → **Styling** and set the values of `PADDLE_STYLING` in `site/build.mjs`, which are the ones set in the Sandbox.
3. Open **Developer tools** → **Authentication** and create a **client-side token**. It starts with `live_`; a Sandbox token starts with `test_`.

## 3. Live account: notifications and API

1. Open **Developer tools** → **Notifications** → **New destination**:
   - URL: `https://api.benthicdivelog.app/v1/hooks/purchase/paddle`;
   - events: the same as the Sandbox destination « benthic-dev » (at least `transaction.completed` and the refund and adjustment events). Copy them from the Sandbox, one by one.
2. Copy the destination's **secret key**.
3. Open **Developer tools** → **Authentication** and create an **API key** that can read customers and transactions.

## 4. Server (production)

1. Set these values in `/srv/benthic/.env.production` (never in git):

   | Variable | Value |
   |---|---|
   | `PADDLE_ENV` | `production` |
   | `PADDLE_API_KEY` | the live API key |
   | `PADDLE_WEBHOOK_SECRET` | the secret key of the live destination |
   | `PADDLE_BUREAU_PRICE_ID` | the live `pri_…` |

2. Redeploy (`scripts/prod/deploy.sh`).
3. The route is off while the secret or the price id is empty (benthic-server `docs/desktop-access.md`).

## 5. Site

1. Build with the live values:

   ```sh
   PADDLE_ENVIRONMENT=production PADDLE_CLIENT_TOKEN=live_… PADDLE_PRICE_ID=pri_… node site/build.mjs
   ```

2. Deploy: `npx wrangler pages deploy build/site --project-name benthic --branch main --commit-dirty=true`.
3. Keep the live values next to the Sandbox ones, in `F:\projets\benthic-keys` (`paddle-site-live.txt`), never in git.

## 6. Check with a real purchase

1. Buy Benthic Desktop with a real card, in English and in French. Check:
   - the thank-you page;
   - the e-mail and its links (`/download`, `/privacy`);
   - the access in the console (« Comptes »);
   - the desktop app opening the logbook for writing.
2. Refund the purchase from Paddle. Check that the access is revoked and that the logbook opens read-only. The account is then deleted 90 days later, by the server's purge.
