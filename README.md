# ONIT Market — Phases 1–3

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
  notifications/      In-app notifications (auction wins)
  api/waitlist/       Waitlist signup endpoint
components/           Header, Footer, ListingCard, ListingForm,
                      OfferForm, MessageBox, OfferActions, WaitlistForm,
                      Countdown, BidForm, BidHistory, TradeForm,
                      TradeActions, MarkAllReadButton
lib/                  Supabase clients, types, demo data, auction rules
                      (lib/auction.ts) and auction finalization
                      (lib/auction-server.ts)
supabase/schema.sql   Full database schema + RLS policies + storage
supabase/migrations/002_auctions_trades.sql
                      Phase 3: bids, trade proposals, notifications
SETUP.md              Step-by-step setup for Derrick
```

## Scripts

- `npm run dev` — local dev server
- `npm run build` — production build
- `npm start` — serve the production build
- `npm run typecheck` — TypeScript check
