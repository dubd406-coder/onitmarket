# ONIT Market — Phases 1–3 + payments

A real marketplace for buying, selling, bartering, trading items and
services, and timed auctions — with shipping and local pickup.

Built with Next.js (App Router) + TypeScript, Supabase (Postgres, Auth,
Storage), deployed on Vercel. The design keeps the original
onitmarket.com look: dark navy, lime green, Arial/Helvetica.

## What works

- **Landing page** matching the original design and copy, with real
  listings once Supabase is connected (sample listings in demo mode).
- **Accounts** — email sign-up/sign-in with private usernames, plus
  Google OAuth. Profiles are created automatically on sign-up.
- **Listings** — create, edit and delete, with photo uploads to
  Supabase Storage, price, category, location, pickup/shipping options.
- **Browse** — search, category and deal-type filters, listing detail
  pages.
- **Offers** — cash, trade and work offers; sellers accept or decline.
- **Messaging** — buyer/seller conversations per listing.
- **Waitlist** — email signup that actually saves to Supabase.
- **Timed auctions** — auction listings with start/end times, live
  countdowns, bids (minimum $1 over the top bid, enforced in the
  database), public bid history, and a winner announced + notified
  in-app when the clock runs out.
- **Trade proposals** — item-for-item, item-for-work, and work-for-work
  proposals on any listing; accept, decline, counter, withdraw, and
  mark completed. Trades surface on the Offers page and dashboard.
- **Notifications** — in-app notifications (bell in the header) for
  auction wins.
- **Partner Deals (Phase 5A, preview)** — a Partner Deals feed
  (`/deals`) with a provider abstraction (`lib/partner-deals.ts`)
  for Amazon, eBay, AliExpress, Temu, and TikTok Shop, plus an
  affiliate disclosure (`/affiliate-disclosure`) and privacy policy
  (`/privacy`), both linked in the footer. No partner is connected
  yet: every deal is a clearly labeled example with an example
  price and no outbound link. Affiliate applications are
  Derrick's (business + tax info); see SETUP.md.
- **Promoted listings (Phase 5C)** — a seller pays a flat fee
  (default $5 for 7 days; `PROMOTED_LISTING_PRICE_CENTS` /
  `PROMOTED_LISTING_DAYS`) to boost one of their own listings to
  the top of browse, search, and the homepage, clearly labeled
  "Promoted". The promotion activates only when the Stripe
  Checkout session completes (webhook); a second purchase extends
  it. ONIT keeps the whole fee — it is not a marketplace sale, so
  no platform fee and no seller payout apply. Display ads and
  brand sponsors come later, once traffic grows.
- **Payments (Stripe Connect, Accounts v2)** — sellers onboard through Stripe
  Connect from the dashboard; buyers pay by card through Stripe
  Checkout (platform fee, default 6%, configurable with
  `PLATFORM_FEE_PERCENT`). Orders track paid → shipped → delivered →
  completed, with an amount breakdown and Stripe receipt link.
  Auction winners pay from the listing page with a **Pay now** button.
  **Fastest payouts (Phase 2b)** — sellers' Connect accounts use
  manual payouts, and the platform releases the money on the
  payout rule: a trusted seller (verified + at least one completed
  deal) is paid as soon as the order ships with tracking; a new
  seller's payout is held until their first deal is completed.
  Without Stripe keys, checkout, onboarding, and shipping with
  tracking say payments aren't connected yet instead of crashing.

Without Supabase credentials the app runs in demo mode: sample listings,
a setup banner, and sign-in disabled. It never crashes on missing env vars.

## Quick start

```bash
cp .env.local.example .env.local   # fill in your Supabase values
npm install
npm run dev
```

See **SETUP.md** for the full guide: creating the Supabase project,
running the schema, enabling Google sign-in, and deploying to Vercel.

## Project layout

```
app/                  Next.js App Router pages
  page.tsx            Landing page (original design + real listings)
  browse/             Search + filters
  listings/[id]/      Detail page, edit page
  listings/new/       Create a listing
  auth/               Sign in, sign up, OAuth callback, sign out
  dashboard/          My listings + recent offers, auctions won, trades
  messages/           Buyer/seller conversations
  offers/             Offers received + offers made, trade proposals
  orders/             Orders placed + orders received, order detail
  checkout/           Checkout success / cancel pages
  notifications/      In-app notifications (auction wins)
  api/waitlist/       Waitlist signup endpoint
  api/stripe/         Checkout, Connect onboarding + return, webhook
components/           Header, Footer, ListingCard, ListingForm,
                      OfferForm, MessageBox, OfferActions, WaitlistForm,
                      Countdown, BidForm, BidHistory, TradeForm,
                      TradeActions, MarkAllReadButton, PayNowButton,
                      OnboardingButton, OrderStatusActions
lib/                  Supabase clients, types, demo data, auction rules
                      (lib/auction.ts) and auction finalization
                      (lib/auction-server.ts), Stripe helpers (lib/stripe.ts),
                      payout rule + release (lib/payouts.ts),
                      Partner Deals providers + example deals
                      (lib/partner-deals.ts), promoted listings
                      (lib/promotions.ts + components/PromoteButton.tsx)
supabase/schema.sql   Full database schema + RLS policies + storage
supabase/migrations/002_auctions_trades.sql
                      Phase 3: bids, trade proposals, notifications
supabase/migrations/003_payments.sql
                      Phase 2: orders table, Stripe fields on profiles
supabase/migrations/004_payouts.sql
                      Phase 2b: tracking + payout status on orders,
                      completed-deal counting on profiles
supabase/migrations/005_categories.sql
                      9 more categories (homes, RVs, boats, motorcycles,
                      ATVs, e-bikes, sports, computers)
supabase/migrations/006_promotions.sql
                      Phase 5C: promotions table + promoted_until on
                      listings
SETUP.md              Step-by-step setup for Derrick
```

## Scripts

- `npm run dev` — local dev server
- `npm run build` — production build
- `npm start` — serve the production build
- `npm run typecheck` — TypeScript check
