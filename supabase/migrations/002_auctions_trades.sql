-- ============================================================
-- ONIT Market — Phase 3 migration: auctions & trades
-- Run AFTER supabase/schema.sql (see SETUP.md).
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
-- ============================================================

-- ---------- Listings: auction fields ----------
alter table public.listings
  add column if not exists auction_starts_at timestamptz;
alter table public.listings
  add column if not exists auction_winner_id uuid
    references public.profiles (id) on delete set null;
-- Denormalized top bid so browse cards can show the current bid
-- without loading every bid (kept fresh by a trigger below).
alter table public.listings
  add column if not exists current_bid_cents integer;

create index if not exists listings_auction_ends_idx
  on public.listings (auction_ends_at) where listing_type = 'auction';
create index if not exists listings_auction_winner_idx
  on public.listings (auction_winner_id);

-- ---------- Bids ----------
-- One row per bid. Bids are final — no updates or deletes.
-- Bid history is public (like any auction house), so anyone can read it.
create table if not exists public.bids (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  bidder_id uuid not null references public.profiles (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);
create index if not exists bids_listing_amount_idx
  on public.bids (listing_id, amount_cents desc);
create index if not exists bids_bidder_idx
  on public.bids (bidder_id, created_at desc);

-- Validate every bid at the database level: auction listings only,
-- inside the live window, never the seller, at least the starting bid
-- (or $1 over the current top bid once bidding has started).
-- Default rule: minimum increment is $1 (100 cents).
create or replace function public.validate_bid()
returns trigger language plpgsql as $$
declare
  l record;
  high_bid integer;
begin
  select * into l from public.listings where id = new.listing_id;
  if l is null or l.listing_type <> 'auction' then
    raise exception 'Bids are only allowed on auction listings.';
  end if;
  if l.seller_id = new.bidder_id then
    raise exception 'You cannot bid on your own auction.';
  end if;
  if l.auction_starts_at is not null and now() < l.auction_starts_at then
    raise exception 'This auction has not started yet.';
  end if;
  if l.auction_ends_at is null or now() >= l.auction_ends_at then
    raise exception 'This auction has ended.';
  end if;
  select coalesce(max(amount_cents), 0) into high_bid
    from public.bids where listing_id = new.listing_id;
  if high_bid = 0 then
    if l.price_cents is not null and new.amount_cents < l.price_cents then
      raise exception 'Your bid must be at least the starting bid.';
    end if;
  elsif new.amount_cents < high_bid + 100 then
    raise exception 'Your bid must be at least $1 more than the current bid.';
  end if;
  return new;
end;
$$;
drop trigger if exists bids_validate on public.bids;
create trigger bids_validate
  before insert on public.bids
  for each row execute function public.validate_bid();

-- Keep listings.current_bid_cents in sync with the top bid.
create or replace function public.update_listing_current_bid()
returns trigger language plpgsql as $$
begin
  update public.listings
    set current_bid_cents = new.amount_cents
    where id = new.listing_id
      and (current_bid_cents is null or new.amount_cents > current_bid_cents);
  return new;
end;
$$;
drop trigger if exists bids_update_current_bid on public.bids;
create trigger bids_update_current_bid
  after insert on public.bids
  for each row execute function public.update_listing_current_bid();

-- ---------- Trade proposals ----------
-- Structured trades: item-for-item, item-for-work, work-for-work.
-- A counter is a new proposal that points back at the original
-- (counter_of); the original moves to status 'countered'.
create table if not exists public.trade_proposals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  proposer_id uuid not null references public.profiles (id) on delete cascade,
  trade_type text not null
    check (trade_type in ('item-for-item', 'item-for-work', 'work-for-work')),
  offer_title text not null,
  offer_description text,
  message text,
  status text not null default 'proposed'
    check (status in ('proposed', 'accepted', 'declined', 'countered', 'completed', 'withdrawn')),
  counter_of uuid references public.trade_proposals (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trade_proposals_listing_idx
  on public.trade_proposals (listing_id, created_at desc);
create index if not exists trade_proposals_proposer_idx
  on public.trade_proposals (proposer_id, created_at desc);
drop trigger if exists trade_proposals_updated_at on public.trade_proposals;
create trigger trade_proposals_updated_at
  before update on public.trade_proposals
  for each row execute function public.set_updated_at();

-- ---------- In-app notifications ----------
-- Used for auction results (winner notified when the clock runs out).
-- Written by the server (service role) when an auction is finalized.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  listing_id uuid references public.listings (id) on delete set null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx
  on public.notifications (user_id, created_at desc);

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.bids enable row level security;
alter table public.trade_proposals enable row level security;
alter table public.notifications enable row level security;

-- Bids: public read (auction history is transparent); only the bidder
-- can place a bid, only on a live auction they don't own.
drop policy if exists "bids_read_all" on public.bids;
create policy "bids_read_all" on public.bids
  for select using (true);
drop policy if exists "bids_insert_bidder" on public.bids;
create policy "bids_insert_bidder" on public.bids
  for insert with check (
    bidder_id = auth.uid()
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.listing_type = 'auction'
        and l.seller_id <> auth.uid()
        and (l.auction_starts_at is null or l.auction_starts_at <= now())
        and l.auction_ends_at is not null
        and l.auction_ends_at > now()
    )
  );

-- Trade proposals: visible to the proposer and the listing's seller.
-- A counter-offer is also visible to the person it answers (the
-- proposer of the original proposal).
drop policy if exists "trade_proposals_read_participants" on public.trade_proposals;
create policy "trade_proposals_read_participants" on public.trade_proposals
  for select using (
    proposer_id = auth.uid()
    or exists (select 1 from public.listings l
               where l.id = listing_id and l.seller_id = auth.uid())
    or exists (select 1 from public.trade_proposals orig
               where orig.id = counter_of and orig.proposer_id = auth.uid())
  );
drop policy if exists "trade_proposals_insert_proposer" on public.trade_proposals;
create policy "trade_proposals_insert_proposer" on public.trade_proposals
  for insert with check (
    proposer_id = auth.uid()
    and exists (select 1 from public.listings l
                where l.id = listing_id
                  and (l.seller_id <> auth.uid() or counter_of is not null))
  );
drop policy if exists "trade_proposals_update_participants" on public.trade_proposals;
create policy "trade_proposals_update_participants" on public.trade_proposals
  for update using (
    proposer_id = auth.uid()
    or exists (select 1 from public.listings l
               where l.id = listing_id and l.seller_id = auth.uid())
    or exists (select 1 from public.trade_proposals orig
               where orig.id = counter_of and orig.proposer_id = auth.uid())
  );

-- Notifications: only the recipient reads/marks them read.
-- Inserts come from the server (service role bypasses RLS); sellers
-- may also insert a notification tied to one of their own listings.
drop policy if exists "notifications_read_own" on public.notifications;
create policy "notifications_read_own" on public.notifications
  for select using (user_id = auth.uid());
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "notifications_insert_listing_seller" on public.notifications;
create policy "notifications_insert_listing_seller" on public.notifications
  for insert with check (
    exists (select 1 from public.listings l
            where l.id = listing_id and l.seller_id = auth.uid())
  );

-- ============================================================
-- Grants (see schema.sql: RLS policies are the access control,
-- but Postgres checks table privileges first).
-- ============================================================
grant select, insert on public.bids to anon, authenticated, service_role;
grant select, insert, update on public.trade_proposals to anon, authenticated, service_role;
grant select, insert, update on public.notifications to anon, authenticated, service_role;
