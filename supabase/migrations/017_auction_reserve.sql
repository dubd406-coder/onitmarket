-- ============================================================
-- ONIT Market — migration 017: auction reserve price + bid status
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
--
-- Derrick's Dec 11, 2026 rules:
--  * A seller may set a reserve price on an auctioned item and
--    pays a $1 fee for it (Stripe Checkout, like promoted
--    listings). The reserve only becomes active when the payment
--    clears (webhook moves pending_reserve_cents to
--    reserve_cents).
--  * Buyers see "Reserve met" / "Reserve not met" but NEVER the
--    reserve amount. That is why the amount lives in its own
--    table with owner-only read access instead of on the public
--    listings row (listings are publicly readable, so a column
--    there would leak the amount to anyone querying the API).
--  * At close, a money-only auction whose top cash bid is below
--    the reserve ends unsold: listings.reserve_not_met is set
--    (public, no amount) and the listing is archived so the
--    seller can edit/relist it. Mixed auctions still go to
--    seller pick-winner; the reserve applies to the cash portion
--    and the seller's choice is authoritative for item/work bids.
--  * Sellers can accept a bid early. bids.status records the
--    outcome ('open' / 'won' / 'lost') when a winner is picked,
--    accepted early, or decided by the clock.
-- ============================================================

-- ---------- Reserve amounts (owner-only) ----------
create table if not exists public.auction_reserves (
  listing_id uuid primary key
    references public.listings (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  -- The active, paid-for reserve. Null = no reserve in force.
  reserve_cents integer check (reserve_cents is null or reserve_cents > 0),
  -- A reserve the seller asked for but hasn't paid the $1 fee for
  -- yet. The webhook promotes it to reserve_cents on payment.
  pending_reserve_cents integer
    check (pending_reserve_cents is null or pending_reserve_cents > 0),
  stripe_checkout_session_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists auction_reserves_seller_idx
  on public.auction_reserves (seller_id);
create index if not exists auction_reserves_session_idx
  on public.auction_reserves (stripe_checkout_session_id);
drop trigger if exists auction_reserves_updated_at on public.auction_reserves;
create trigger auction_reserves_updated_at
  before update on public.auction_reserves
  for each row execute function public.set_updated_at();

alter table public.auction_reserves enable row level security;

-- Only the seller can read their reserve amount. Inserts/updates
-- come from the server (service role bypasses RLS) when checkout
-- is created and when the webhook activates it, so there is
-- deliberately no client insert/update policy.
drop policy if exists "auction_reserves_read_seller" on public.auction_reserves;
create policy "auction_reserves_read_seller" on public.auction_reserves
  for select using (
    seller_id = auth.uid()
  );

grant select, insert, update, delete
  on public.auction_reserves to anon, authenticated, service_role;

-- ---------- Public outcome flag (no amount) ----------
alter table public.listings
  add column if not exists reserve_not_met boolean
    not null default false;

-- ---------- Bid outcome ----------
alter table public.bids
  add column if not exists status text
    not null default 'open'
    check (status in ('open', 'won', 'lost'));
