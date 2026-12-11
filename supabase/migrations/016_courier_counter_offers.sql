-- ============================================================
-- 016_courier_counter_offers.sql
-- Courier counter-offers UP (Derrick's rule, Dec 11, 2026):
-- if no courier bites at the customer's offered fee, a courier
-- can counter-offer MORE than the offered fee. It never wins on
-- its own — the customer must accept and pay only the
-- difference; the leg is assigned at the counter-offer amount
-- after that payment confirms (delivery Stripe webhook).
--
-- Counter-offers live in delivery_leg_bids with their own
-- status, 'counter_open', so every existing down-bid query
-- (status = 'open') automatically ignores them: they can never
-- be picked as the lowest bid or auto-win at ready.
-- stripe_checkout_session_id records the difference-payment
-- Checkout session on the counter-offer row.
-- ============================================================

alter table public.delivery_leg_bids
  drop constraint if exists delivery_leg_bids_status_check;
alter table public.delivery_leg_bids
  add constraint delivery_leg_bids_status_check
  check (status in ('open', 'won', 'lost', 'counter_open'));

alter table public.delivery_leg_bids
  add column if not exists stripe_checkout_session_id text;
