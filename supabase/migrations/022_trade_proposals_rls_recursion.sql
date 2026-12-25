-- 022: Fix infinite recursion in trade_proposals RLS policies.
-- Migration 002's read/update policies query public.trade_proposals
-- from inside a policy on public.trade_proposals, so Postgres raises
-- 42P17 "infinite recursion detected in policy for relation
-- trade_proposals" on every select (verified live Dec 24, 2026).
-- Route the counter-of lookup through a SECURITY DEFINER function,
-- which bypasses RLS for that one existence check.

create or replace function public.trade_counter_proposer(p_counter_of uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select proposer_id from public.trade_proposals where id = p_counter_of;
$$;

revoke all on function public.trade_counter_proposer(uuid) from public;
grant execute on function public.trade_counter_proposer(uuid)
  to anon, authenticated, service_role;

drop policy if exists "trade_proposals_read_participants"
  on public.trade_proposals;
create policy "trade_proposals_read_participants"
  on public.trade_proposals
  for select using (
    proposer_id = auth.uid()
    or exists (select 1 from public.listings l
               where l.id = listing_id and l.seller_id = auth.uid())
    or public.trade_counter_proposer(counter_of) = auth.uid()
  );

drop policy if exists "trade_proposals_update_participants"
  on public.trade_proposals;
create policy "trade_proposals_update_participants"
  on public.trade_proposals
  for update using (
    proposer_id = auth.uid()
    or exists (select 1 from public.listings l
               where l.id = listing_id and l.seller_id = auth.uid())
    or public.trade_counter_proposer(counter_of) = auth.uid()
  );
