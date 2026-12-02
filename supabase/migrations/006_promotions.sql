-- ============================================================
-- ONIT Market — Phase 5C migration: promoted listings
-- Run AFTER supabase/schema.sql and migrations 002–005
-- (see SETUP.md §11).
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
--
-- A seller pays a flat fee (default $5 for 7 days, see
-- PROMOTED_LISTING_PRICE_CENTS / PROMOTED_LISTING_DAYS) to boost
-- one of their own listings to the top of browse, search, and the
-- homepage. The money is a platform payment — ONIT keeps the whole
-- fee; it is NOT a marketplace sale, so no platform fee and no
-- seller payout apply. A promotion only becomes active when the
-- Stripe Checkout session completes (see the webhook); a second
-- purchase extends the current promotion instead of replacing it.
-- ============================================================

-- ---------- Listings: promotion flag ----------
-- When set in the future, the listing is promoted (shown first,
-- with a "Promoted" badge). Expired promotions drop back
-- automatically — nothing has to unset the column.
alter table public.listings
  add column if not exists promoted_until timestamptz;

create index if not exists listings_promoted_idx
  on public.listings (promoted_until desc nulls last, created_at desc);

-- ---------- Promotions ----------
-- One row per promotion purchase. Rows are created by the server
-- (service role) when a Checkout session is created; the webhook
-- moves them to "paid" and sets listings.promoted_until.
create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  -- How many days this purchase buys (from PROMOTED_LISTING_DAYS
  -- at purchase time, so the webhook extends by the right amount
  -- even if the env var changes later).
  duration_days integer not null check (duration_days > 0),
  stripe_checkout_session_id text,
  status text not null default 'pending'
    check (status in ('pending', 'paid')),
  -- The window this purchase covers. Both are null until the
  -- webhook activates the promotion on payment.
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists promotions_listing_idx
  on public.promotions (listing_id, created_at desc);
create index if not exists promotions_seller_idx
  on public.promotions (seller_id, created_at desc);
create index if not exists promotions_session_idx
  on public.promotions (stripe_checkout_session_id);
create index if not exists promotions_status_idx
  on public.promotions (status, created_at desc);
drop trigger if exists promotions_updated_at on public.promotions;
create trigger promotions_updated_at
  before update on public.promotions
  for each row execute function public.set_updated_at();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.promotions enable row level security;

-- Promotions: visible only to the seller who bought them. Inserts
-- and updates come from the server (service role bypasses RLS)
-- when a Checkout session is created and when the webhook
-- activates it, so there is deliberately no client insert/update
-- policy.
drop policy if exists "promotions_read_seller" on public.promotions;
create policy "promotions_read_seller" on public.promotions
  for select using (
    seller_id = auth.uid()
  );

-- ============================================================
-- Grants (see schema.sql: RLS policies are the access control,
-- but Postgres checks table privileges first).
-- ============================================================
grant select, insert, update on public.promotions to anon, authenticated, service_role;
