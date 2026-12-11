-- ============================================================
-- 014: one account, every role.
--
-- profiles.role is a single value, so becoming a partner
-- overwrote the courier role (and vice versa) — contradicting
-- the one-account-all-roles design. Add a roles array; code
-- checks membership in roles (falling back to role), and every
-- role grant appends instead of overwriting. `role` stays as
-- the most recently granted role for compatibility.
-- Safe to re-run.
-- ============================================================

alter table public.profiles
  add column if not exists roles text[] not null default array['customer'];

update public.profiles
set roles = array(
  select distinct r from unnest(roles || array[role]) as r
)
where role is not null;
