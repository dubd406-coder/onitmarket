-- 023: Fix infinite recursion in delivery RLS policies.
-- Migration 010's policies cross-reference each other (orders policy
-- reads items+legs; items/legs policies read orders), so Postgres
-- raises 42P17 on direct anon/authenticated reads (verified live
-- Dec 25, 2026). Same fix pattern as 022: route cross-table checks
-- through SECURITY DEFINER helpers that bypass RLS for the lookup.
--
-- NOT APPLIED as of Dec 25, 2026 — run in the Supabase SQL editor,
-- then re-probe: GET /rest/v1/delivery_orders?select=id&limit=0
-- should return 200 [] instead of 500 42P17.

create or replace function public.delivery_order_customer(p_order uuid)
returns uuid language sql stable security definer set search_path = public
as $$ select customer_id from public.delivery_orders where id = p_order $$;

create or replace function public.delivery_order_has_partner_owner(p_order uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.delivery_order_items oi
    join public.delivery_partners p on p.id = oi.partner_id
    where oi.order_id = p_order and p.owner_id = p_user
  )
$$;

create or replace function public.delivery_order_has_courier(p_order uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.delivery_legs dl
    where dl.order_id = p_order and dl.courier_id = p_user
  )
$$;

create or replace function public.delivery_leg_courier(p_leg uuid)
returns uuid language sql stable security definer set search_path = public
as $$ select courier_id from public.delivery_legs where id = p_leg $$;

create or replace function public.delivery_leg_status(p_leg uuid)
returns text language sql stable security definer set search_path = public
as $$ select status from public.delivery_legs where id = p_leg $$;

revoke all on function public.delivery_order_customer(uuid) from public;
revoke all on function public.delivery_order_has_partner_owner(uuid, uuid) from public;
revoke all on function public.delivery_order_has_courier(uuid, uuid) from public;
revoke all on function public.delivery_leg_courier(uuid) from public;
revoke all on function public.delivery_leg_status(uuid) from public;
grant execute on function public.delivery_order_customer(uuid) to anon, authenticated, service_role;
grant execute on function public.delivery_order_has_partner_owner(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.delivery_order_has_courier(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.delivery_leg_courier(uuid) to anon, authenticated, service_role;
grant execute on function public.delivery_leg_status(uuid) to anon, authenticated, service_role;

drop policy if exists "delivery_orders_read_customer" on public.delivery_orders;
create policy "delivery_orders_read_customer" on public.delivery_orders
  for select using (
    customer_id = auth.uid()
    or public.delivery_order_has_partner_owner(id, auth.uid())
    or public.delivery_order_has_courier(id, auth.uid())
  );

drop policy if exists "delivery_order_items_read" on public.delivery_order_items;
create policy "delivery_order_items_read" on public.delivery_order_items
  for select using (
    public.delivery_order_customer(order_id) = auth.uid()
    or exists (select 1 from public.delivery_partners p
               where p.id = partner_id and p.owner_id = auth.uid())
    or public.delivery_order_has_courier(order_id, auth.uid())
  );

drop policy if exists "delivery_order_items_insert_customer" on public.delivery_order_items;
create policy "delivery_order_items_insert_customer" on public.delivery_order_items
  for insert with check (
    public.delivery_order_customer(order_id) = auth.uid()
  );

drop policy if exists "delivery_legs_read" on public.delivery_legs;
create policy "delivery_legs_read" on public.delivery_legs
  for select using (
    courier_id = auth.uid()
    or status = 'pending'
    or exists (select 1 from public.delivery_partners p
               where p.id = partner_id and p.owner_id = auth.uid())
    or public.delivery_order_customer(order_id) = auth.uid()
  );

drop policy if exists "delivery_leg_bids_read" on public.delivery_leg_bids;
create policy "delivery_leg_bids_read" on public.delivery_leg_bids
  for select using (
    courier_id = auth.uid()
    or public.delivery_leg_status(leg_id) = 'pending'
    or public.delivery_leg_courier(leg_id) = auth.uid()
  );
