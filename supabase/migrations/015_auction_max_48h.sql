-- 015: auctions run at most 48 hours (Derrick's rule, Dec 11, 2026).
--
-- The clock starts at auction_starts_at, or at created_at when the
-- seller left the start blank ("start now"). The listing form
-- enforces the same rule (lib/auction.ts auctionWindowError); this
-- constraint makes the database reject longer windows too, so a
-- direct write can't bypass the form.
--
-- Added NOT VALID so existing rows are untouched: any auction
-- already stored with a longer window keeps its data and keeps
-- running. New inserts/updates are checked immediately. Once any
-- pre-existing long auctions have ended, validate with:
--   alter table public.listings
--     validate constraint listings_auction_max_48h;

alter table public.listings
  drop constraint if exists listings_auction_max_48h;

alter table public.listings
  add constraint listings_auction_max_48h
  check (
    listing_type <> 'auction'
    or auction_ends_at is null
    or auction_ends_at <= coalesce(auction_starts_at, created_at) + interval '48 hours'
  )
  not valid;
