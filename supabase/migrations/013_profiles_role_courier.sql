-- ============================================================
-- 013: allow the 'courier' role on profiles.
--
-- The live profiles table predates migration 010 and already had
-- a `role` column whose check constraint (profiles_role_check)
-- did not include 'courier'. Migration 010 used
-- ADD COLUMN IF NOT EXISTS, so it silently kept the old
-- constraint — "Become a courier" then failed with a check
-- constraint violation. Replace the constraint with the full
-- role set. Safe to re-run.
-- ============================================================

alter table public.profiles
  add column if not exists role text not null default 'customer';
alter table public.profiles
  add column if not exists phone text;

alter table public.profiles
  drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('customer', 'partner', 'courier', 'admin'));
