-- 026: Lock down profile/payout fields (security sprint, Dec 25 2026).
--
-- Hole: profiles RLS read-all + table-level grants let anon read
-- phone / stripe_account_id / role(s), and let a signed-in user
-- update their own trust/payout fields (completed_deals_count,
-- stripe_onboarding_complete, stripe_account_id, role/roles) via
-- the direct Supabase API. Same pattern on orders (participants
-- could update any column incl. status/amounts/payout fields),
-- offers/trade_proposals/messages (participants could rewrite any
-- column, not just status/read_at), and listings (owner could set
-- promoted_until for a free promotion, auction_winner_id,
-- current_bid_cents, winning_bid_id).
--
-- Fix: column-level grants. Code was narrowed first (no
-- profiles(*) selects left; embeds request explicit safe columns),
-- so revoking here does not break pages. All legitimate writes to
-- locked columns already go through service-role API routes
-- (Stripe onboarding, delivery role, payouts, webhooks, auction
-- finalization) or SECURITY DEFINER triggers
-- (handle_new_user, count_completed_deal).
--
-- Public profile columns (anon + authenticated SELECT):
--   id, username, display_name, avatar_url, bio, location,
--   cover_url, show_real_name, profile_public, created_at,
--   stripe_onboarding_complete (boolean only; listing pages need
--   it to show card checkout), completed_deals_count (reputation).
-- Locked from anon/authenticated SELECT and UPDATE:
--   phone, stripe_account_id, role, roles, updated_at.
--   (phone/role have no client read path; service role only.
--   A future profile-settings UI must read/write phone through a
--   service-role route or an own-row policy split, because column
--   grants cannot scope SELECT to the caller's own row.)
-- Own-profile UPDATE (authenticated, RLS own-row still applies):
--   username, display_name, avatar_url, bio, location, cover_url,
--   show_real_name, profile_public.
-- INSERT (authenticated, auth-callback upsert backstop):
--   id, username, display_name, avatar_url.
--
-- Apply AFTER the code narrowing is deployed. Idempotent:
-- revoke/grant/drop-policy-if-exists are safe to re-run.

-- ---------- profiles ----------
revoke all on public.profiles from anon, authenticated;
grant select (
  id, username, display_name, avatar_url, bio, location,
  cover_url, show_real_name, profile_public, created_at,
  stripe_onboarding_complete, completed_deals_count
) on public.profiles to anon, authenticated;
grant insert (id, username, display_name, avatar_url)
  on public.profiles to authenticated;
grant update (
  username, display_name, avatar_url, bio, location,
  cover_url, show_real_name, profile_public
) on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- ---------- orders ----------
-- No client write path exists (ship/status/release-payout are
-- service-role API routes). Participants keep read-only access.
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant all on public.orders to service_role;
drop policy if exists "orders_update_participants" on public.orders;

-- ---------- offers ----------
-- Client: buyer inserts (OfferForm), participants update status
-- only (OfferActions accept/decline). Amount/message/buyer/listing
-- become immutable from the client after insert.
revoke all on public.offers from anon, authenticated;
grant select on public.offers to authenticated;
grant insert (listing_id, buyer_id, amount_cents, message, offer_type)
  on public.offers to authenticated;
grant update (status) on public.offers to authenticated;
grant all on public.offers to service_role;

-- ---------- trade_proposals ----------
-- Client: proposer/counter inserts, participants update status
-- only (TradeActions). Terms become immutable after insert.
revoke all on public.trade_proposals from anon, authenticated;
grant select on public.trade_proposals to authenticated;
grant insert (
  listing_id, proposer_id, trade_type, offer_title,
  offer_description, message, counter_of
) on public.trade_proposals to authenticated;
grant update (status) on public.trade_proposals to authenticated;
grant all on public.trade_proposals to service_role;

-- ---------- messages ----------
-- Client: sender inserts, recipient may only mark read.
-- Body/sender/recipient/listing become immutable from the client.
revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (listing_id, sender_id, recipient_id, body)
  on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant all on public.messages to service_role;

-- ---------- listings ----------
-- Public read stays (active listings; RLS still applies).
-- Owner insert/update limited to ListingForm fields. Locked from
-- client write: promoted_until (paid promotion, webhook only),
-- auction_winner_id, current_bid_cents, winning_bid_id,
-- awaiting_seller_choice (auction server only), seller_id on
-- update, id, created_at/updated_at.
revoke all on public.listings from anon, authenticated;
grant select on public.listings to anon, authenticated;
grant insert (
  seller_id, title, description, price_cents, category_id,
  listing_type, condition, location, delivery_pickup,
  delivery_shipping, trade_wanted, auction_starts_at,
  auction_ends_at, status, accepted_offer_types, listing_kind,
  reserve_not_met
) on public.listings to authenticated;
grant update (
  title, description, price_cents, category_id, listing_type,
  condition, location, delivery_pickup, delivery_shipping,
  trade_wanted, auction_starts_at, auction_ends_at, status,
  accepted_offer_types, listing_kind, reserve_not_met
) on public.listings to authenticated;
grant delete on public.listings to authenticated;
grant all on public.listings to service_role;

notify pgrst, 'reload schema';
