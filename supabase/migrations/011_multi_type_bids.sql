-- ============================================================
-- ONIT Market — migration 011: multi-type auction bidding
-- Run AFTER 010_delivery.sql (see SETUP.md).
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
--
-- What this adds (Derrick's Dec 9, 2026 design):
--  * Sellers choose which kinds of bids they accept when they post
--    a listing: money, item, work, or any combination of them.
--    Stored on listings.accepted_offer_types (default: money only,
--    which is exactly how auctions behaved before this migration).
--  * Bids carry a type (money / item / work / combo) plus the item
--    or work being offered and an optional message. Money bids keep
--    the old $1 ladder; item/work/combo bids are judged by the
--    seller, not by price.
--  * Auctions can be a job: listings.listing_kind = 'job' means the
--    thing being auctioned is work that needs doing. Workers bid
--    their price to do the job (bid_type 'work', amount = quote) and
--    the poster picks the worker.
--  * Mixed and job auctions don't auto-pick a winner at close —
--    listings.awaiting_seller_choice marks them and the seller picks
--    the winning bid (listings.winning_bid_id records which bid won).
--  * Buy It Now offers gain a 'combo' type (cash plus an item/work).
--
-- The app code treats a missing accepted_offer_types value as
-- money-only, so pages keep working until this migration is run.
-- ============================================================

-- ---------- Listings: accepted offer types + kind + pick state ----------
alter table public.listings
  add column if not exists accepted_offer_types text[]
    not null default '{money}';
alter table public.listings
  add column if not exists listing_kind text
    not null default 'item'
    check (listing_kind in ('item', 'job'));
alter table public.listings
  add column if not exists awaiting_seller_choice boolean
    not null default false;
alter table public.listings
  add column if not exists winning_bid_id uuid
    references public.bids (id) on delete set null;

-- Every element of accepted_offer_types must be a known kind.
-- (A check on array elements needs a function-free form: each element
-- must be one of the three kinds.)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'listings_accepted_offer_types_check'
  ) then
    alter table public.listings
      add constraint listings_accepted_offer_types_check
      check (accepted_offer_types <@ array['money', 'item', 'work']);
  end if;
end $$;

create index if not exists listings_awaiting_choice_idx
  on public.listings (awaiting_seller_choice)
  where listing_type = 'auction';

-- ---------- Bids: type + what is offered ----------
alter table public.bids
  add column if not exists bid_type text
    not null default 'money'
    check (bid_type in ('money', 'item', 'work', 'combo'));
alter table public.bids
  add column if not exists item_title text;
alter table public.bids
  add column if not exists item_description text;
alter table public.bids
  add column if not exists work_description text;
alter table public.bids
  add column if not exists message text;

-- Item/work bids carry no cash amount, so the old "more than $0"
-- rule becomes "at least $0". Money and combo bids still need a
-- positive cash amount — the trigger below enforces that per type.
alter table public.bids
  drop constraint if exists bids_amount_cents_check;
alter table public.bids
  add constraint bids_amount_cents_check
  check (amount_cents >= 0);

create index if not exists bids_listing_type_idx
  on public.bids (listing_id, bid_type);

-- ---------- Bid validation ----------
-- Replaces the 002 rule. Money bids keep the old $1 ladder, measured
-- against the highest cash amount seen (money bids and the cash part
-- of combo bids). Item, work, and combo bids are judged by the
-- seller, so they skip the ladder — but they must be a kind the
-- seller accepts, and they must actually offer something.
-- Job auctions take work bids only: the amount is the worker's price
-- to do the job, and it must fit the poster's budget when one is set.
create or replace function public.validate_bid()
returns trigger language plpgsql as $$
declare
  l record;
  accepted text[];
  high_cash integer;
  combo_parts integer;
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

  -- Job auctions: workers bid their price to do the job.
  if coalesce(l.listing_kind, 'item') = 'job' then
    if new.bid_type <> 'work' then
      raise exception 'Job auctions only take work bids (your price to do the job).';
    end if;
    if new.amount_cents <= 0 then
      raise exception 'Your price to do this job must be more than $0.';
    end if;
    if l.price_cents is not null and new.amount_cents > l.price_cents then
      raise exception 'Your price is over the poster''s budget for this job.';
    end if;
    return new;
  end if;

  accepted := coalesce(l.accepted_offer_types, array['money']);

  -- Every bid type must be one the seller accepts.
  if new.bid_type = 'money' and not ('money' = any (accepted)) then
    raise exception 'This seller does not accept money bids.';
  end if;
  if new.bid_type = 'item' and not ('item' = any (accepted)) then
    raise exception 'This seller does not accept item bids.';
  end if;
  if new.bid_type = 'work' and not ('work' = any (accepted)) then
    raise exception 'This seller does not accept work bids.';
  end if;
  if new.bid_type = 'combo' then
    if new.amount_cents > 0 and not ('money' = any (accepted)) then
      raise exception 'This seller does not accept money as part of a bid.';
    end if;
    if new.item_title is not null and btrim(new.item_title) <> ''
      and not ('item' = any (accepted)) then
      raise exception 'This seller does not accept items as part of a bid.';
    end if;
    if new.work_description is not null and btrim(new.work_description) <> ''
      and not ('work' = any (accepted)) then
      raise exception 'This seller does not accept work as part of a bid.';
    end if;
    -- A combo needs at least two parts: cash + item, cash + work,
    -- or item + work.
    combo_parts :=
      (case when new.amount_cents > 0 then 1 else 0 end)
      + (case when new.item_title is not null and btrim(new.item_title) <> '' then 1 else 0 end)
      + (case when new.work_description is not null and btrim(new.work_description) <> '' then 1 else 0 end);
    if combo_parts < 2 then
      raise exception 'A combo bid needs at least two parts — cash plus an item, cash plus work, or an item plus work.';
    end if;
  end if;

  -- Money bids keep the $1 ladder against the highest cash amount.
  if new.bid_type = 'money' then
    if new.amount_cents <= 0 then
      raise exception 'Your bid must be more than $0.';
    end if;
    select coalesce(max(amount_cents), 0) into high_cash
      from public.bids
      where listing_id = new.listing_id
        and bid_type in ('money', 'combo');
    if high_cash = 0 then
      if l.price_cents is not null and new.amount_cents < l.price_cents then
        raise exception 'Your bid must be at least the starting bid.';
      end if;
    elsif new.amount_cents < high_cash + 100 then
      raise exception 'Your bid must be at least $1 more than the current bid.';
    end if;
  end if;

  -- Item bids offer an item and no cash.
  if new.bid_type = 'item' then
    if new.amount_cents <> 0 then
      raise exception 'Item bids do not include a cash amount.';
    end if;
    if new.item_title is null or btrim(new.item_title) = '' then
      raise exception 'Say what item you are offering.';
    end if;
  end if;

  -- Work bids offer labor and no cash.
  if new.bid_type = 'work' then
    if new.amount_cents <> 0 then
      raise exception 'Work bids do not include a cash amount.';
    end if;
    if new.work_description is null or btrim(new.work_description) = '' then
      raise exception 'Describe the work you are offering.';
    end if;
  end if;

  return new;
end;
$$;
drop trigger if exists bids_validate on public.bids;
create trigger bids_validate
  before insert on public.bids
  for each row execute function public.validate_bid();

-- Keep listings.current_bid_cents tracking cash only: item/work bids
-- carry amount 0 and must not drag the displayed current bid to $0.
create or replace function public.update_listing_current_bid()
returns trigger language plpgsql as $$
begin
  if new.amount_cents <= 0 then
    return new;
  end if;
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

-- ---------- Buy It Now offers: combo type ----------
-- A combo offer is cash plus an item or work (amount_cents = cash part).
alter table public.offers
  drop constraint if exists offers_offer_type_check;
alter table public.offers
  add constraint offers_offer_type_check
  check (offer_type in ('cash', 'trade', 'work', 'combo'));

-- ---------- Grants ----------
-- No new tables; the new columns ride on the existing grants.
-- Bids keep their existing RLS policies (public read, bidder-only
-- insert on live auctions they don't own); the trigger above is the
-- per-type enforcement.
