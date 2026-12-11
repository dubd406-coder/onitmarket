-- ============================================================
-- ONIT Market — 010_delivery.sql
-- Delivery section (OnIt Express merged in): local places that
-- don't offer their own delivery, delivered by couriers.
-- Run this in the Supabase SQL Editor (Market project
-- "onitmarket"). Safe to re-run: uses IF NOT EXISTS /
-- DROP POLICY IF EXISTS / DROP TRIGGER IF EXISTS throughout.
--
-- How delivery works (see lib/delivery-pricing.ts):
--   * Partners are local restaurants/stores that do NOT offer
--     their own delivery (no_own_delivery attestation).
--   * The customer pays menu prices + a service fee on the items
--     subtotal + the delivery fee they OFFER for each leg (never
--     below the flat-rate floor — they can raise it for faster
--     service). Couriers claim a leg at the offered fee or bid
--     lower to win it (see lib/delivery-bidding.ts); if a lower
--     bid wins, the difference is refunded to the customer.
--   * One delivery leg per place in the order, each with its own
--     fee. The partner is owed the full menu price for their leg;
--     the courier is owed their share of the leg's agreed delivery
--     amount (dollar amounts only — the split lives in server
--     config, never in the UI or in this file).
--   * A future multi-stop option can group legs under one courier;
--     this schema keeps legs independent (one courier per leg).
--
-- Namespacing: every delivery table is delivery_* so it can never
-- collide with the Marketplace tables (orders, offers, bids...).
-- Market's `orders` table is for marketplace listings and is NOT
-- reused here. Market's profiles trigger (handle_new_user) is NOT
-- redefined — role defaults to 'customer' for new sign-ups.
-- ============================================================

-- ---------- Extensions ----------
create extension if not exists "pgcrypto";

-- ---------- Profiles: delivery roles ----------
-- Market's profiles table already exists (id, username,
-- display_name, stripe_account_id, stripe_onboarding_complete...).
-- Delivery adds only these two columns.
alter table public.profiles
  add column if not exists role text not null default 'customer'
    check (role in ('customer', 'partner', 'courier', 'admin'));
alter table public.profiles
  add column if not exists phone text;

-- Keep updated_at fresh (function already exists in Market;
-- CREATE OR REPLACE keeps this migration safe to re-run).
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- Delivery partners ----------
-- A local restaurant or store that does NOT offer its own delivery.
-- The owner attests to that (no_own_delivery) when they sign up.
create table if not exists public.delivery_partners (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  category text not null
    check (category in ('restaurants', 'groceries', 'household', 'hardware', 'auto-parts')),
  description text,
  address text,
  city text,
  hours text,
  delivery_radius_miles integer,
  is_active boolean not null default true,
  no_own_delivery boolean not null default false,
  stripe_account_id text,
  stripe_onboarding_complete boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists delivery_partners_owner_idx on public.delivery_partners (owner_id);
create index if not exists delivery_partners_category_idx on public.delivery_partners (category);
create index if not exists delivery_partners_active_idx on public.delivery_partners (is_active, created_at desc);
drop trigger if exists delivery_partners_updated_at on public.delivery_partners;
create trigger delivery_partners_updated_at
  before update on public.delivery_partners
  for each row execute function public.set_updated_at();

-- ---------- Delivery menu / catalog items ----------
create table if not exists public.delivery_menu_items (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.delivery_partners (id) on delete cascade,
  name text not null,
  description text,
  price_cents integer not null check (price_cents >= 0),
  category text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists delivery_menu_items_partner_idx on public.delivery_menu_items (partner_id, is_available);
drop trigger if exists delivery_menu_items_updated_at on public.delivery_menu_items;
create trigger delivery_menu_items_updated_at
  before update on public.delivery_menu_items
  for each row execute function public.set_updated_at();

-- ---------- Delivery orders ----------
-- status flow: pending (awaiting payment) -> placed (paid) ->
-- accepted -> preparing -> ready -> picked_up -> delivered
-- (or cancelled). "Courier assigned" is a leg-level state:
-- a leg moves pending -> assigned when a courier claims it.
create table if not exists public.delivery_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered', 'cancelled')),
  subtotal_cents integer not null default 0,       -- menu prices only
  markup_cents integer not null default 0,        -- service fee on the subtotal
  delivery_fees_cents integer not null default 0, -- sum of the per-leg fees
  total_cents integer not null default 0,         -- subtotal + service fee + delivery fees
  currency text not null default 'USD',
  delivery_address jsonb,
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  stripe_receipt_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists delivery_orders_customer_idx on public.delivery_orders (customer_id, created_at desc);
create index if not exists delivery_orders_status_idx on public.delivery_orders (status, created_at desc);
create index if not exists delivery_orders_session_idx on public.delivery_orders (stripe_checkout_session_id);
drop trigger if exists delivery_orders_updated_at on public.delivery_orders;
create trigger delivery_orders_updated_at
  before update on public.delivery_orders
  for each row execute function public.set_updated_at();

-- ---------- Delivery order items ----------
-- name/price are snapshots at order time — the menu can change later.
create table if not exists public.delivery_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.delivery_orders (id) on delete cascade,
  partner_id uuid not null references public.delivery_partners (id) on delete cascade,
  menu_item_id uuid references public.delivery_menu_items (id) on delete set null,
  name text not null,
  price_cents integer not null check (price_cents >= 0),
  quantity integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now()
);
create index if not exists delivery_order_items_order_idx on public.delivery_order_items (order_id);
create index if not exists delivery_order_items_partner_idx on public.delivery_order_items (partner_id);

-- ---------- Delivery legs ----------
-- One leg per place in the order. Each leg has its own fee and its
-- own courier (one courier per leg). A future multi-stop option
-- can group legs under one courier — the model already supports
-- it, nothing here needs to change to add it.
-- offered_fee_cents is what the customer offered at checkout (what
-- they were charged); agreed_fee_cents is the final amount — the
-- offered fee, or a lower winning bid — set when the leg is claimed
-- or won. tip_cents is the tip the customer left for the courier
-- (0 until a tip flow is built). refund_cents is what went back to
-- the customer when a lower bid won.
create table if not exists public.delivery_legs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.delivery_orders (id) on delete cascade,
  partner_id uuid not null references public.delivery_partners (id) on delete cascade,
  courier_id uuid references public.profiles (id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'assigned', 'picked_up', 'delivered')),
  fee_cents integer not null default 1000,
  offered_fee_cents integer not null default 1000,
  agreed_fee_cents integer,
  tip_cents integer not null default 0,
  refund_cents integer not null default 0,
  stripe_refund_id text,
  refund_error text,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists delivery_legs_order_idx on public.delivery_legs (order_id);
create index if not exists delivery_legs_courier_idx on public.delivery_legs (courier_id, created_at desc);
create index if not exists delivery_legs_available_idx on public.delivery_legs (status, created_at desc);
drop trigger if exists delivery_legs_updated_at on public.delivery_legs;
create trigger delivery_legs_updated_at
  before update on public.delivery_legs
  for each row execute function public.set_updated_at();

-- ---------- Delivery leg bids ----------
-- A courier's binding bid to run a leg for less than the customer's
-- offered fee. The lowest open bid wins when the order becomes
-- ready (or immediately, if it already is). A courier claiming the
-- leg at the offered fee beats every bid.
create table if not exists public.delivery_leg_bids (
  id uuid primary key default gen_random_uuid(),
  leg_id uuid not null references public.delivery_legs (id) on delete cascade,
  courier_id uuid not null references public.profiles (id) on delete cascade,
  bid_cents integer not null check (bid_cents > 0),
  status text not null default 'open'
    check (status in ('open', 'won', 'lost')),
  created_at timestamptz not null default now()
);
create index if not exists delivery_leg_bids_leg_idx on public.delivery_leg_bids (leg_id, bid_cents, created_at);
create index if not exists delivery_leg_bids_courier_idx on public.delivery_leg_bids (courier_id, created_at desc);

-- ---------- Delivery payouts ----------
-- Money owed to partners and couriers, recorded when a leg is
-- delivered. Partner: the leg's menu-price subtotal. Courier: their
-- share of the leg's agreed delivery amount. Paid out via Stripe
-- Connect transfers (see lib/delivery-payouts.ts /
-- POST /api/delivery/payouts/[id]/release).
create table if not exists public.delivery_payouts (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('partner', 'courier')),
  order_id uuid references public.delivery_orders (id) on delete set null,
  leg_id uuid references public.delivery_legs (id) on delete set null,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'USD',
  status text not null default 'owed'
    check (status in ('owed', 'paid', 'failed')),
  stripe_payout_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists delivery_payouts_recipient_idx on public.delivery_payouts (recipient_id, created_at desc);
create index if not exists delivery_payouts_status_idx on public.delivery_payouts (status, created_at desc);
create index if not exists delivery_payouts_leg_idx on public.delivery_payouts (leg_id);
drop trigger if exists delivery_payouts_updated_at on public.delivery_payouts;
create trigger delivery_payouts_updated_at
  before update on public.delivery_payouts
  for each row execute function public.set_updated_at();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.delivery_partners enable row level security;
alter table public.delivery_menu_items enable row level security;
alter table public.delivery_orders enable row level security;
alter table public.delivery_order_items enable row level security;
alter table public.delivery_legs enable row level security;
alter table public.delivery_leg_bids enable row level security;
alter table public.delivery_payouts enable row level security;

-- Delivery partners: anyone can read active partners; owners manage their own.
drop policy if exists "delivery_partners_read_active" on public.delivery_partners;
create policy "delivery_partners_read_active" on public.delivery_partners
  for select using (is_active = true or owner_id = auth.uid());
drop policy if exists "delivery_partners_insert_own" on public.delivery_partners;
create policy "delivery_partners_insert_own" on public.delivery_partners
  for insert with check (owner_id = auth.uid());
drop policy if exists "delivery_partners_update_own" on public.delivery_partners;
create policy "delivery_partners_update_own" on public.delivery_partners
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "delivery_partners_delete_own" on public.delivery_partners;
create policy "delivery_partners_delete_own" on public.delivery_partners
  for delete using (owner_id = auth.uid());

-- Delivery menu items: anyone can read items of active partners; the partner
-- owner manages their own menu.
drop policy if exists "delivery_menu_items_read" on public.delivery_menu_items;
create policy "delivery_menu_items_read" on public.delivery_menu_items
  for select using (
    exists (select 1 from public.delivery_partners p
            where p.id = partner_id and (p.is_active = true or p.owner_id = auth.uid()))
  );
drop policy if exists "delivery_menu_items_manage_owner" on public.delivery_menu_items;
create policy "delivery_menu_items_manage_owner" on public.delivery_menu_items
  for all using (
    exists (select 1 from public.delivery_partners p
            where p.id = partner_id and p.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.delivery_partners p
            where p.id = partner_id and p.owner_id = auth.uid())
  );

-- Delivery orders: the customer reads their own; a partner reads orders that
-- include one of their places; a courier reads orders for legs they
-- claimed (or any leg's order once assigned).
drop policy if exists "delivery_orders_read_customer" on public.delivery_orders;
create policy "delivery_orders_read_customer" on public.delivery_orders
  for select using (
    customer_id = auth.uid()
    or exists (select 1 from public.delivery_order_items oi
               join public.delivery_partners p on p.id = oi.partner_id
               where oi.order_id = delivery_orders.id and p.owner_id = auth.uid())
    or exists (select 1 from public.delivery_legs dl
               where dl.order_id = delivery_orders.id and dl.courier_id = auth.uid())
  );
drop policy if exists "delivery_orders_insert_customer" on public.delivery_orders;
create policy "delivery_orders_insert_customer" on public.delivery_orders
  for insert with check (customer_id = auth.uid());
-- Status changes go through the API routes (service role), not the client.

-- Delivery order items: same visibility as their order.
drop policy if exists "delivery_order_items_read" on public.delivery_order_items;
create policy "delivery_order_items_read" on public.delivery_order_items
  for select using (
    exists (select 1 from public.delivery_orders o
            where o.id = order_id and (
              o.customer_id = auth.uid()
              or exists (select 1 from public.delivery_partners p
                         where p.id = partner_id and p.owner_id = auth.uid())
              or exists (select 1 from public.delivery_legs dl
                         where dl.order_id = o.id and dl.courier_id = auth.uid())
            ))
  );
drop policy if exists "delivery_order_items_insert_customer" on public.delivery_order_items;
create policy "delivery_order_items_insert_customer" on public.delivery_order_items
  for insert with check (
    exists (select 1 from public.delivery_orders o
            where o.id = order_id and o.customer_id = auth.uid())
  );

-- Delivery legs: unclaimed legs are visible to couriers (so they can
-- see what's available); claimed legs to their courier; partners see
-- legs for their own places; customers see legs for their orders.
drop policy if exists "delivery_legs_read" on public.delivery_legs;
create policy "delivery_legs_read" on public.delivery_legs
  for select using (
    courier_id = auth.uid()
    or status = 'pending'
    or exists (select 1 from public.delivery_partners p
               where p.id = partner_id and p.owner_id = auth.uid())
    or exists (select 1 from public.delivery_orders o
               where o.id = order_id and o.customer_id = auth.uid())
  );
-- Claims and status changes go through the API routes (service role).

-- Delivery leg bids: visible to couriers on legs they can see (pending legs
-- are public to couriers) and to the courier who placed them.
-- Writes go through the API routes (service role) only.
drop policy if exists "delivery_leg_bids_read" on public.delivery_leg_bids;
create policy "delivery_leg_bids_read" on public.delivery_leg_bids
  for select using (
    courier_id = auth.uid()
    or exists (select 1 from public.delivery_legs dl
               where dl.id = leg_id and dl.status = 'pending')
    or exists (select 1 from public.delivery_legs dl
               where dl.id = leg_id and dl.courier_id = auth.uid())
  );

-- Delivery payouts: only the recipient reads their own payouts.
drop policy if exists "delivery_payouts_read_own" on public.delivery_payouts;
create policy "delivery_payouts_read_own" on public.delivery_payouts
  for select using (recipient_id = auth.uid());

-- ============================================================
-- Grants
-- Row Level Security is enabled on every table above, and the
-- policies are the real access control. But Postgres checks table
-- privileges before RLS, so without these grants every query fails
-- with "permission denied for table ..." — even for service_role.
-- ============================================================
grant select, insert, update, delete on public.delivery_partners to anon, authenticated, service_role;
grant select, insert, update, delete on public.delivery_menu_items to anon, authenticated, service_role;
grant select, insert, update on public.delivery_orders to anon, authenticated, service_role;
grant select, insert on public.delivery_order_items to anon, authenticated, service_role;
grant select, insert, update on public.delivery_legs to anon, authenticated, service_role;
grant select, insert, update on public.delivery_leg_bids to anon, authenticated, service_role;
grant select, insert, update on public.delivery_payouts to anon, authenticated, service_role;
