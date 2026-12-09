# ONIT Market — Setup Guide (Phases 1–3 + payments)

The app builds and runs without any backend connected (it shows sample
listings in demo mode), but to use real accounts, listings, offers and
messages you need a free Supabase project. This guide walks through it.

## 1. Create a free Supabase project

1. Go to https://supabase.com and sign up / sign in.
2. **New project** → pick a name (e.g. `onitmarket`), a database password
   (save it somewhere safe), and a region close to your users.
3. Wait for the project to finish provisioning (a minute or two).

## 2. Run the database schema

1. In the Supabase dashboard, open the **SQL Editor**.
2. Open `supabase/schema.sql` from this repo, copy the whole file, paste it
   into the SQL Editor, and click **Run**.
3. Then do the same with `supabase/migrations/002_auctions_trades.sql`
   (Phase 3: auctions and trades). Run it **after** `schema.sql`.
4. Then do the same with `supabase/migrations/003_payments.sql`
   (Phase 2: payments — orders table + Stripe Connect fields on
   profiles). Run it **after** `002_auctions_trades.sql`.
5. Then do the same with `supabase/migrations/004_payouts.sql`
   (Phase 2b: fastest payouts — tracking + payout status on
   `orders`, the buyer's confirmed mailing address, and a
   completed-deal counter on `profiles`). Run it **after**
   `003_payments.sql`.
6. Then do the same with `supabase/migrations/005_categories.sql`
   (9 more categories — homes, RVs, boats, motorcycles, ATVs,
   e-bikes, sports, computers). Run it **after** `004_payouts.sql`.
7. Then do the same with `supabase/migrations/006_promotions.sql`
   (Phase 5C: promoted listings — `promotions` table +
   `promoted_until` on `listings`). Run it **after**
   `005_categories.sql`.
8. Then do the same with `supabase/migrations/007_categories.sql`,
   `008_appraisals.sql`, `009_appraisals_paid.sql`, and
   `010_delivery.sql`, in order.
9. Then do the same with `supabase/migrations/011_multi_type_bids.sql`
   (multi-type bidding — sellers choose whether they accept money,
   item, work, or combo bids; job auctions; seller-picks-winner for
   mixed auctions; `combo` offers). Run it **after** `010_delivery.sql`.
   Until it is run, the site keeps working exactly as before —
   every listing takes money bids only.
6. Together they create:
   - Tables: `profiles`, `categories` (seeded with 8 categories),
     `listings`, `listing_photos`, `offers`, `messages`, `waitlist`.
   - Phase 3 tables: `bids`, `trade_proposals`, `notifications`, plus
     auction fields on `listings` (`auction_starts_at`,
     `auction_winner_id`, `current_bid_cents`).
   - Phase 2 tables: `orders` (amount, platform fee, seller amount,
     status, Stripe session/payment ids, receipt URL), plus
     `stripe_account_id` and `stripe_onboarding_complete` on `profiles`.
   - Phase 2b fields: `tracking_carrier`, `tracking_number`,
     `shipped_at`, `payout_status` (`held/released/paid/failed`),
     `payout_released_at`, `stripe_payout_id`, `shipping_address`
     on `orders`; `completed_deals_count` on `profiles`.
   - A trigger that auto-creates a profile row (with the chosen username)
     whenever someone signs up.
   - A bid-validation trigger: bids must be on a live auction, from
     someone other than the seller, at least the starting bid (or $1
     over the current top bid).
   - Row Level Security policies: public listings are readable by everyone;
     only owners can edit their listings; offers and messages are visible
     only to the buyer and seller; bid history is public; trade proposals
     are visible to the proposer and the listing's seller; notifications
     are visible only to their recipient; orders are visible only to
     their buyer and seller.
   - A public storage bucket `listing-photos` with upload policies
     (users upload into their own folder: `<user-id>/<listing-id>/…`).

If you already ran `schema.sql` earlier, just run the migration file —
it is safe to re-run and only adds the Phase 3 pieces.

## 3. Turn on Google sign-in (optional, but recommended)

1. In Supabase: **Authentication → Providers → Google** → enable it.
2. Create OAuth credentials in the Google Cloud Console
   (https://console.cloud.google.com/apis/credentials → Create OAuth client
   ID → Web application). Add the authorized redirect URI that Supabase
   shows you on that same provider page.
3. Paste the Google **Client ID** and **Client Secret** into the Supabase
   Google provider settings and save.

Email sign-up/sign-in works without this step. Google is an extra option.

## 4. Set the environment variables

1. Copy `.env.local.example` to `.env.local`:
   ```bash
   cp .env.local.example .env.local
   ```
2. In the Supabase dashboard, go to **Settings → API** and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **Publishable / anon key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **Service role key** → `SUPABASE_SERVICE_ROLE_KEY` (server-only;
     used only by the waitlist API route — never put it in client code
     and never commit `.env.local`)
3. Never commit `.env.local` — it is already in `.gitignore`.

## 5. Set up Stripe (payments)

You need a Stripe account (https://stripe.com — free to create).
**Use test mode first** — test keys start with `sk_test_` and test
cards (e.g. `4242 4242 4242 4242`, any future date, any CVC) never
charge real money. Switch to live keys only when you're ready to
take real payments.

1. In the Stripe Dashboard, make sure you're in **Test mode** (toggle
   top right), then go to **Developers → API keys** and copy:
   - **Secret key** → `STRIPE_SECRET_KEY`
   - **Publishable key** → `STRIPE_PUBLISHABLE_KEY`
2. Still in the Dashboard, go to **Developers → Webhooks → Add
   endpoint** and add:
   - Endpoint URL: `https://YOUR-DOMAIN/api/stripe/webhook`
     (for local testing use the Stripe CLI: `stripe listen --forward-to
     localhost:3000/api/stripe/webhook` — it prints a signing secret)
   - Events to send — select exactly these three:
     `checkout.session.completed`, `checkout.session.async_payment_failed`,
     `checkout.session.expired`
   - Copy the **Signing secret** (starts `whsec_...`) →
     `STRIPE_WEBHOOK_SECRET`
3. Turn on Stripe Connect: **Settings → Connect** (or search
   "Connect" in the Dashboard) and make sure Connect is enabled for
   your country. Sellers onboard through the app — no Dashboard
   setup per seller is needed. The app uses **Connect Accounts v2**
   (`stripe.v2.core.accounts`): Stripe retired Accounts v1 for new
   integrations, so the old Express account creation now fails.
   Each seller gets a Recipient account (the platform is the
   merchant of record; the seller receives destination charges),
   with the Express-style dashboard. Onboarding is complete only
   when the account's requirements are clear and its
   `stripe_balance.stripe_transfers` + `stripe_balance.payouts`
   capabilities are active — the return route checks exactly that
   (`app/api/stripe/onboarding/return/route.ts`).
4. Platform fee: `PLATFORM_FEE_PERCENT` in `.env.local` is the fee
   ONIT keeps on each order, in percent. It defaults to **6** — change
   that one number to change the fee everywhere. Restart the dev
   server after editing it.
5. Run migrations `003_payments.sql` and `004_payouts.sql` in
   Supabase (step 2 above) if you haven't already — 003 creates the
   `orders` table and the Stripe fields on `profiles`; 004 adds
   tracking + payout status to `orders` and the completed-deal
   counter to `profiles`.
6. Test it end to end (in test mode): sign in as a seller, open your
   **Dashboard** and click **Set up payments** — Stripe's onboarding
   asks for test business details (use Stripe's test data). Then list
   an item, sign in as a second account, and click **Buy now** — pay
   with `4242 4242 4242 4242`. The order should show as **Paid** on
   the **Orders** page, and the listing as sold.

### Fastest payouts (Phase 2b) — how the payout rule works

People often sell because they're in a pinch and need the money
now, not after days or weeks on hold. So ONIT pays sellers on
**shipment**, not on delivery — with one guardrail:

- **Trusted seller** — Stripe onboarding complete (verified) AND
  at least one completed deal. When they ship an order and add the
  carrier + tracking number, the payout is released right away.
  The buyer pays the full amount; ONIT keeps the configured platform fee
  and the seller's share goes to their bank (standard Stripe
  payout, usually about 2 business days).
- **New / unverified seller** — the payout stays **held** until
  that first deal is completed (marked delivered, then completed).
  Completing the deal releases it, and from then on they're a
  trusted seller who gets paid on shipment. The hold is the fraud
  protection: it stops someone shipping an empty box on a fresh
  account and running off with the money.

Mechanics worth knowing:

- **Card payments have to clear before any payout can move.**
  A payment lands in the seller's Stripe balance as PENDING and
  only becomes AVAILABLE after Stripe's clearing delay — about 7
  days for a brand-new account's first funds, then about 2 days.
  So even for a trusted seller, a payout attempted the same day as
  the purchase can't go out yet. `releasePayout` checks the
  available balance first: if the money hasn't cleared it keeps
  the payout HELD with a plain-words "still clearing" message
  (never FAILED), and the release is retried automatically when
  the seller opens the order page, or by hand with the Release
  payout button (which also appears when a payout is failed, so a
  real failure can always be retried). Only a genuine Stripe error
  marks a payout FAILED.
- Sellers' Connect accounts use **manual payouts**. Accounts v2
  has no payout-schedule field, so the onboarding route sets it
  with the v1 accounts update right after creating the v2 account
  (`settings.payouts.schedule.interval = 'manual'` — the v1 update
  accepts it for v2 accounts, verified Dec 1 2026). With automatic
  payouts Stripe would send the money on its own schedule and ONIT
  couldn't keep the "paid on shipment" promise — manual means the
  platform decides exactly when funds move. Accounts created before
  this change keep their automatic schedule; switch them in the
  Stripe Dashboard (Connect → the account → Payout settings).
  Note: the `bank_accounts.*` Recipient capabilities are NOT
  requested at account creation — they need Stripe's Global Payouts
  feature enabled on the platform account. They aren't needed: a US
  seller's payouts work through the `stripe_balance.payouts`
  capability, which activates when they link a bank account during
  onboarding.
- The buyer's mailing address is collected at card checkout and
  saved on the order; the seller ships to that address, and
  tracking + that address together are the shipment proof.
- A payout is never sent twice for the same order: the release
  checks `payout_status` is still `held` and uses an idempotency
  key (`onit-payout-<order-id>`) at Stripe.
- **Instant payouts (optional, not built):** Stripe can pay an
  eligible seller's debit card in ~30 minutes for about 1% of the
  payout. That would be an opt-in extra on top of the standard
  payout — see the note in `lib/payouts.ts`.
- **Testing payouts:** in test mode, payouts are simulated and no
  real money moves. Use Stripe's test Connect onboarding, pay with
  a test card, then ship with any tracking number — the payout
  shows as Released on the order page. Test mode needs a test
  balance on the Connect account, which the test destination
  charge provides.

### Accounts v2 (Connect) — what changed and why

Stripe retired Accounts v1 for new Connect integrations
(`stripe.accounts.create({ type: 'express' })` now fails with
"Create connected accounts with POST /v2/core/accounts instead"),
so seller onboarding was rebuilt on Accounts v2 (Dec 1 2026):

- **Account creation** — `stripe.v2.core.accounts.create` with a
  Recipient configuration (`stripe_balance.stripe_transfers`
  requested). The platform stays the merchant of record and the
  seller receives destination charges without `on_behalf_of`.
  Note: `defaults.responsibilities` in the v2 create call takes
  only `fees_collector` + `losses_collector` (both `'application'`);
  there is no `requirements_collector` field at creation — Stripe
  collects requirements through the hosted onboarding flow.
- **Onboarding link** — `stripe.v2.core.accountLinks.create`
  (`use_case.type: 'account_onboarding'`); the response still has
  a `url`, so the dashboard button is unchanged.
- **Return check** — `stripe.v2.core.accounts.retrieve` with
  `include: ['requirements', 'configuration.recipient']`;
  onboarding is complete only when no requirement is currently or
  past due AND `stripe_transfers` + `payouts` are both `active`.
  A seller who hasn't finished is sent back to the dashboard
  without being marked complete and can resume later.
- **Webhook** — unchanged: it still only handles the three v1
  `checkout.session.*` events. No v2 event handler was needed,
  because onboarding completion is checked directly on the return
  route; the webhook never has to learn about it.
- **Checkout and payouts** — unchanged v1 calls (Checkout Sessions
  with destination charges, `stripe.payouts.create` on the
  connected account). A destination charge needs the seller's
  `stripe_transfers` capability active, which is exactly what the
  return check requires — so by the time checkout is allowed, the
  destination works.
- **Testing note:** completing test onboarding needs the hosted
  flow in a browser — the platform API can't accept the Terms of
  Service or attach a bank account for a Stripe-collected v2
  account (both are rejected: TOS acceptance and external-account
  creation must happen in the hosted flow). That is also why the
  return route's happy path is verified by completing onboarding
  in the browser, not by an API script.

Without Stripe keys the app still runs fine — checkout, onboarding,
and shipping with tracking just say "Payments aren't connected yet"
instead of crashing.

## 6. Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. The demo-mode banner at the top of the page
disappears once Supabase is connected. Try it end to end:

1. Create an account (email + username) and confirm the email.
2. Create a listing with a photo.
3. In a second browser (or incognito window), create another account and
   make an offer / send a message on that listing.
4. Accept the offer from the first account's **Offers** page.
5. Auctions: create an auction listing with an end time a few minutes
   out, place a bid from the second account, and watch the countdown.
   After it ends, refresh the page — the winner is announced and
   notified (bell icon in the header, plus a message from the seller).
6. Trades: propose a trade on a listing from the second account, then
   accept, decline, or counter it from the first account's **Offers**
   page. An accepted trade can be marked completed by either side.

## 7. Deploy to Vercel

1. Push this folder to GitHub (new repo, or the `onitmarket` repo on a
   new branch — the current live site is a static page, so keep the
   deployment separate until you're ready to switch).
2. In Vercel: **Add New → Project** → import the repo.
3. Set the same environment variables from steps 4–5 in
   **Settings → Environment Variables** (the three Supabase values
   plus the four Stripe values).
4. Deploy. Vercel gives you a preview URL like
   `onitmarket-xxx.vercel.app`. Test the full flow there first.
5. When you're happy, point the `onitmarket.com` domain at the new
   Vercel project (Vercel → **Settings → Domains** → add
   `onitmarket.com` and `www.onitmarket.com`, then update DNS as shown).

## 8. After launch

- **Google sign-in redirect:** after the custom domain is live, the OAuth
  redirect still goes through Supabase, so nothing changes — but double
  check the redirect URL in Supabase → Authentication → URL Configuration
  (Site URL should be `https://onitmarket.com`).
- **Email confirmations:** Supabase sends them from its default sender.
  For a production sender, set up a custom SMTP provider in
  Authentication → Settings.
- **Backups:** Supabase free tier includes daily backups on paid plans;
  on the free tier, export the database regularly
  (Database → Backups, or `pg_dump`).
- **Going live with payments:** switch Stripe to **Live mode** and
  replace the test keys with live keys (locally and in Vercel), create
  a live-mode webhook endpoint for the production domain, and update
  `STRIPE_WEBHOOK_SECRET` to the live signing secret. Test one real
  (small) purchase end to end before announcing the launch.

## 9. Partner Deals (Phase 5A) — affiliate applications (Derrick)

The foundation is built and live: a Partner Deals feed (`/deals`),
a provider abstraction (`lib/partner-deals.ts`), an affiliate
disclosure (`/affiliate-disclosure`) and a privacy policy
(`/privacy`), both linked in the footer. **No partner is connected
yet** — every deal is a labeled example with an example price and no
outbound link. Do not edit the example prices into "real" ones;
live prices come from each partner's API once it is connected.

What only Derrick can do — apply to each program with the business's
own info and tax details (Gizmo can't apply in his name):

- **Amazon Associates** (affiliate-program.amazon.com) — then
  PA-API access needs 3 qualifying sales through Associates links
  before live prices can be pulled.
- **eBay Partner Network** (partnernetwork.ebay.com).
- **AliExpress Portals** (portals.aliexpress.com).
- **Temu Affiliate** (run through Impact).
- **TikTok Shop Affiliate**.

Rules that apply once a program is approved: prices must be pulled
live via that partner's API (never hard-coded, never disguised as
ONIT's own checkout — partner purchases happen on the partner's
site), and no affiliate ID, tracking link, or API key goes into the
code or a commit — credentials live in env vars only. Update
`/affiliate-disclosure` the day the first program goes live (it
currently says no affiliate links exist yet).

## 10. Dropshipping catalog (Phase 5B) — supplier accounts (Derrick)

The foundation is built and live: a dropshipping catalog
(`/catalog`), a supplier abstraction (`lib/dropship.ts`) for
CJdropshipping, AliExpress Dropshipping, Zendrop, and Spocket.
**No supplier is connected yet** — every product is a labeled
example with an example supplier cost and example catalog price
(illustrating the 15–30% margin target) and no checkout. The
catalog now holds 40 example products across 12 categories, with
search + supplier filter + category filter + sorting (featured,
price low-to-high / high-to-low, newest), and the homepage has a
"Shop the Catalog" section linking to it. Do not
edit the example prices into "real" ones; live prices come from
each supplier's API once it is connected, set from the live
supplier cost plus ONIT's margin.

What only Derrick can do — create each supplier account with the
business's own info (Gizmo can't apply in his name). API keys go
in env vars only, never in code or a commit:

- **CJdropshipping** (cjdropshipping.com).
- **AliExpress Dropshipping API**.
- **Zendrop** (zendrop.com).
- **Spocket** (spocket.co).

Rules that apply once a supplier is connected: the supplier ships
directly to the buyer — ONIT holds no inventory, warehouse, or
shipping. Amazon and Temu are never dropship suppliers (their
retail sites prohibit retail dropshipping); they stay in Partner
Deals as affiliate links only.

## 11. Promoted listings (Phase 5C) — first ad product

Built and live: a seller can pay a flat fee to boost one of their
own listings to the top of browse, search, and the homepage for a
set number of days. **Default: $2 for 7 days** — cheaper than
anywhere else (Etsy starts at $1/day, Facebook boosts start around
$5). Change it with env vars (no code change needed):

- `PROMOTED_LISTING_PRICE_CENTS` — flat fee in cents (default 200).
- `PROMOTED_LISTING_DAYS` — days one purchase buys (default 7).

How it works:

- The seller clicks **Promote** on their own listing (dashboard or
  listing page) and pays by card through Stripe Checkout
  (`POST /api/listings/[id]/promote`). Only the listing's owner can
  promote it, and only while the listing is active.
- This is a **platform payment** — ONIT keeps the whole fee. It is
  NOT a marketplace sale: no platform fee, no seller payout, and
  the seller needs no Stripe Connect account to buy one.
- The promotion only becomes active when the webhook sees
  `checkout.session.completed` (metadata `type: "promotion"`) — it
  sets `listings.promoted_until` and marks the promotion paid. A
  failed or expired session never activates anything, and the
  pending promotion row is removed. No new webhook event is needed:
  the existing endpoint already listens to
  `checkout.session.completed` / `async_payment_failed` / `expired`.
- A second purchase **extends** the current promotion: the new
  period starts at the existing `promoted_until` when the listing
  is still promoted, otherwise now. Expired promotions drop back
  automatically — nothing has to unset the column.
- Promoted listings are always labeled **"Promoted"** (gold badge)
  on cards, the listing page, and the dashboard, and they still
  respect the buyer's category/search/type filters — promotion only
  changes the order, never what matches.
- After checkout, `/checkout/success` confirms the promotion and
  its end date.

Database: run `supabase/migrations/006_promotions.sql` in the
Supabase SQL Editor (it creates the `promotions` table and adds
`promoted_until` to `listings`). Until it runs, the Promote button
says so plainly instead of failing with a database error, and
browse/homepage simply show no promoted listings.

Display ads and brand sponsors come later, once traffic grows:
promoted listings are the ad product that earns at any traffic
level, because sellers pay for visibility rather than eyeballs.
AdSense/AdMob accounts are Derrick's (business info) when the time
comes.

## 12. Detailed appraisals (free)

Built: the instant estimate on /appraise is always free, and a
detailed appraisal is **free** too (env `APPRAISAL_PRICE_CENTS`,
default 0). ONIT makes its money when the item sells, so the
appraisal is a lead-in: it brings sellers and buyers to the
marketplace. Set the env var to charge again if that ever changes.

How it works:

- The user gets the instant estimate, then **Request a detailed
  appraisal — free** (signed in only) saves the request via
  `POST /api/appraisals` and submits it for review right away —
  no payment step. The `paid` flag is set true on creation when
  the price is 0.
- If a price is ever set again, `POST /api/appraisals/[id]/pay`
  collects it: this is a **platform payment** — ONIT keeps the
  whole fee. It is NOT a marketplace sale: no platform fee, no
  seller payout. Only the requester can pay.
- When a price is set, the appraisal is only marked paid when the
  webhook sees `checkout.session.completed` (metadata `type:
  "appraisal"`) — it sets `appraisals.paid` and records the session
  id. A failed or expired session never marks anything paid, and
  the request stays payable. No new webhook event is needed.
- A buyer appraisal from a listing page is tied to that listing
  (`?listing=<id>` → `listing_id`).
- The old ONIT Money refund hook for the $5 fee is gone — there is
  nothing to refund now that appraisals are free.

Database: run `supabase/migrations/009_appraisals_paid.sql` in the
Supabase SQL Editor (it adds `paid` and `stripe_session_id` to the
`appraisals` table). Until it runs, the Pay button says so plainly
instead of failing with a database error.

## 13. AI features (OpenAI)

One AI brain powers three features: the AI appraisal on /appraise,
the "Write my description with AI" button on the listing form, and
(email replies later). The app uses OpenAI's API (model gpt-4o-mini
by default — cheap; set `OPENAI_MODEL=gpt-4o` for better vision
accuracy on photo appraisals).

What it costs: pennies per call — a few cents at most for an
appraisal or a description. Detailed appraisals are free to the
user, and the AI cost is a fraction of a cent, so ONIT covers it
easily out of the platform fee when the item sells.

How to switch it on:

1. Create an account at platform.openai.com and add a payment
   method (pay-as-you-go). Set a monthly spend limit in your OpenAI
   account so a runaway can't surprise you.
2. Create an API key (Dashboard → API keys) and copy it.
3. Add `OPENAI_API_KEY` to Vercel → your project → Settings →
   Environment Variables (Production, Preview, Development) and
   redeploy. Locally, put it in `.env.local` and restart the dev
   server.
4. Never commit a real key, and never paste one in chat — it goes in
   env vars only.

Without a key the app keeps working: /appraise shows the free
instant estimate guide, the "Get an AI appraisal" button shows a
short note that AI appraisals switch on once the key is added, and
the listing form's AI button shows the same kind of note. Nothing
errors.

## Troubleshooting

- **"Supabase isn't connected yet" banner:** `.env.local` is missing or
  the values are empty. Restart `npm run dev` after editing it —
  Next.js only reads env files at startup.
- **Sign-up says "User already registered":** the email is already an
  auth user — use sign-in, or delete the user in Supabase →
  Authentication → Users.
- **Photo upload fails:** make sure `supabase/schema.sql` ran fully —
  the `listing-photos` bucket and its storage policies are created there.
- **Bids or trade proposals fail:** make sure
  `supabase/migrations/002_auctions_trades.sql` ran — it creates the
  `bids`, `trade_proposals`, and `notifications` tables and their
  policies.
- **"Payments aren't connected yet":** the Stripe keys are missing.
  Add `STRIPE_SECRET_KEY` (and `STRIPE_WEBHOOK_SECRET` for the
  webhook) to `.env.local` and restart the dev server.
- **Checkout says the seller hasn't set up payments:** the seller
  needs to finish Stripe Connect onboarding from their **Dashboard**
  ("Get paid" card). The dashboard shows whether onboarding is
  complete.
- **Orders stay "Payment pending" after paying:** the webhook isn't
  reaching the app. Check the endpoint in Stripe → Developers →
  Webhooks (it should show successful deliveries), that the URL is
  `https://YOUR-DOMAIN/api/stripe/webhook`, and that
  `STRIPE_WEBHOOK_SECRET` matches the endpoint's signing secret.
  Locally, use the Stripe CLI (`stripe listen`) — the Dashboard
  endpoint can't reach localhost.
- **"Promotions aren't set up yet":** run
  `supabase/migrations/006_promotions.sql` in the Supabase SQL
  Editor (see §11) — it creates the `promotions` table and adds
  `promoted_until` to `listings`.
- **Google sign-in fails with `redirect_uri_mismatch`:** the redirect URI
  in Google Cloud Console must exactly match the one Supabase shows on
  the Google provider page.
