-- ============================================================
-- ONIT Market — AI appraisal requests (Dec 4, 2026)
-- Run AFTER supabase/schema.sql and migrations 002–007.
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
--
-- A buyer or seller can get an instant estimate on /appraise
-- (computed in the app from lib/appraisal.ts — a guide, not a
-- guarantee) and, when signed in, save a request for a detailed
-- appraisal. One row per request; status is 'pending' until
-- someone reviews it, then 'answered' or 'declined'.
-- ============================================================

-- ---------- Appraisals ----------
create table if not exists public.appraisals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  title text not null,
  category text not null,
  condition text not null,
  description text,
  asking_price_cents integer,
  estimate_low_cents integer not null,
  estimate_high_cents integer not null,
  status text not null default 'pending'
    check (status in ('pending', 'answered', 'declined')),
  created_at timestamptz not null default now()
);
create index if not exists appraisals_user_idx
  on public.appraisals (user_id, created_at desc);
create index if not exists appraisals_status_idx
  on public.appraisals (status, created_at desc);

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.appraisals enable row level security;

-- Appraisal requests belong to the user who made them: they can
-- insert their own rows and read their own rows. The API route
-- inserts with the signed-in user's session, so RLS is enforced.
drop policy if exists "appraisals_insert_own" on public.appraisals;
create policy "appraisals_insert_own" on public.appraisals
  for insert with check (
    user_id = auth.uid()
  );

drop policy if exists "appraisals_read_own" on public.appraisals;
create policy "appraisals_read_own" on public.appraisals
  for select using (
    user_id = auth.uid()
  );

-- ============================================================
-- Grants (see schema.sql: RLS policies are the access control,
-- but Postgres checks table privileges first).
-- ============================================================
grant select, insert on public.appraisals to anon, authenticated, service_role;
