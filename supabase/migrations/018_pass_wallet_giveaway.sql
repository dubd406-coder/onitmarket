-- OnIt Pass membership, OnIt Money wallet ledger, giveaway entries.
-- Tables only; billing/card issuing run through Stripe (Connect/Issuing)
-- and a licensed banking partner. No customer funds are held by ONIT
-- directly. Apply in Supabase SQL editor when ready to launch Pass.

create table if not exists public.pass_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'waitlist'
    check (status in ('waitlist','active','past_due','cancelled')),
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  monthly_savings_cap_cents int not null default 3000,
  savings_used_cents int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id)
);

create table if not exists public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in
    ('sale_payout','courier_payout','work_payout','p2p_in','p2p_out',
     'spend','cash_out','discount','adjustment')),
  amount_cents int not null,
  balance_after_cents int not null,
  counterparty_user_id uuid references public.profiles(id),
  reference text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_ledger_user_idx
  on public.wallet_ledger (user_id, created_at desc);

create table if not exists public.giveaway_entries (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  user_id uuid references public.profiles(id) on delete set null,
  entries int not null default 1,
  source text not null default 'giveaway',
  created_at timestamptz not null default now(),
  unique (email)
);

alter table public.pass_memberships enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.giveaway_entries enable row level security;

create policy "own membership" on public.pass_memberships
  for select using (auth.uid() = user_id);
create policy "own ledger" on public.wallet_ledger
  for select using (auth.uid() = user_id);
-- giveaway_entries: service-role only (no public policy).
