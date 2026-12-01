-- ============================================================
-- ONIT Market — Phase 2b migration: payout on shipment
-- Run AFTER supabase/schema.sql, 002_auctions_trades.sql and
-- 003_payments.sql (see SETUP.md).
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
-- ============================================================

-- ---------- Orders: tracking + payout fields ----------
-- The payout rule (see SETUP.md): a trusted seller — verified
-- (Stripe onboarding complete) with at least one completed deal —
-- is paid as soon as the order ships with tracking, not on
-- delivery. A new/unverified seller's payout stays held until
-- their first deal is completed.
alter table public.orders
  add column if not exists tracking_carrier text;
alter table public.orders
  add column if not exists tracking_number text;
alter table public.orders
  add column if not exists shipped_at timestamptz;
alter table public.orders
  add column if not exists payout_status text not null default 'held'
    check (payout_status in ('held', 'released', 'paid', 'failed'));
alter table public.orders
  add column if not exists payout_released_at timestamptz;
alter table public.orders
  add column if not exists stripe_payout_id text;
-- The buyer's mailing address, confirmed at card checkout
-- (Stripe Checkout collects it). The seller ships to this address;
-- tracking + this address together are the shipment proof.
alter table public.orders
  add column if not exists shipping_address jsonb;

-- Set once by the trigger below, so a completed deal is counted
-- exactly once even if the order status is flipped back and forth.
alter table public.orders
  add column if not exists completed_deals_counted boolean not null default false;

create index if not exists orders_payout_status_idx
  on public.orders (payout_status, created_at desc);

-- ---------- Profiles: completed deals ----------
-- How many orders this seller has completed. Drives the
-- trusted-seller check (see lib/payouts.ts): a seller is trusted
-- once onboarding is complete AND this is at least 1.
alter table public.profiles
  add column if not exists completed_deals_count integer not null default 0;

-- Count a completed deal exactly once: when an order first moves
-- to 'completed', increment the seller's counter. SECURITY DEFINER
-- so it works whoever marks the order complete — the buyer may
-- mark it complete, and RLS would otherwise block the update of
-- the seller's profile row. The function only ever adds 1 and
-- only on the first transition into 'completed'.
create or replace function public.count_completed_deal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed'
     and old.status is distinct from 'completed'
     and not coalesce(new.completed_deals_counted, false) then
    update public.profiles
      set completed_deals_count = completed_deals_count + 1
      where id = new.seller_id;
    new.completed_deals_counted := true;
  end if;
  return new;
end;
$$;
drop trigger if exists orders_count_completed_deal on public.orders;
create trigger orders_count_completed_deal
  before update on public.orders
  for each row execute function public.count_completed_deal();

-- ============================================================
-- Row Level Security / grants
-- No new policies or grants are needed: the new columns live on
-- tables whose RLS policies and grants already cover select /
-- insert / update for the buyer, the seller and the service role
-- (grants are per-table, not per-column). See 003_payments.sql
-- and the missing-grants lesson in SETUP.md.
-- ============================================================
