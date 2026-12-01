-- ============================================================
-- ONIT Market — Phase 2 migration: payments (Stripe Connect)
-- Run AFTER supabase/schema.sql and 002_auctions_trades.sql
-- (see SETUP.md).
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
-- ============================================================

-- ---------- Profiles: Stripe Connect fields ----------
alter table public.profiles
  add column if not exists stripe_account_id text;
alter table public.profiles
  add column if not exists stripe_onboarding_complete boolean not null default false;

-- ---------- Orders ----------
-- One row per paid (or attempted) purchase. The buyer pays the full
-- amount_cents; ONIT keeps platform_fee_cents and the seller receives
-- seller_amount_cents via Stripe Connect (destination charge).
-- Rows are created by the server (service role) when a Checkout
-- session is created; the webhook moves them to "paid".
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  platform_fee_cents integer not null default 0 check (platform_fee_cents >= 0),
  seller_amount_cents integer not null check (seller_amount_cents >= 0),
  currency text not null default 'USD',
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'shipped', 'delivered', 'completed', 'cancelled', 'refunded')),
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  stripe_receipt_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_listing_idx
  on public.orders (listing_id, created_at desc);
create index if not exists orders_buyer_idx
  on public.orders (buyer_id, created_at desc);
create index if not exists orders_seller_idx
  on public.orders (seller_id, created_at desc);
create index if not exists orders_status_idx
  on public.orders (status, created_at desc);
create index if not exists orders_session_idx
  on public.orders (stripe_checkout_session_id);
drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.orders enable row level security;

-- Orders: visible only to the buyer and the seller. Inserts come
-- from the server (service role bypasses RLS) when a Checkout
-- session is created, so there is deliberately no client insert
-- policy. Either participant may update the status (shipped /
-- delivered / completed); the UI only offers the valid next step.
drop policy if exists "orders_read_participants" on public.orders;
create policy "orders_read_participants" on public.orders
  for select using (
    buyer_id = auth.uid() or seller_id = auth.uid()
  );
drop policy if exists "orders_update_participants" on public.orders;
create policy "orders_update_participants" on public.orders
  for update using (
    buyer_id = auth.uid() or seller_id = auth.uid()
  ) with check (
    buyer_id = auth.uid() or seller_id = auth.uid()
  );

-- ============================================================
-- Grants (see schema.sql: RLS policies are the access control,
-- but Postgres checks table privileges first).
-- ============================================================
grant select, insert, update on public.orders to anon, authenticated, service_role;
