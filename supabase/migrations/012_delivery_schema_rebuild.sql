-- ============================================================
-- ONIT Market — 012_delivery_schema_rebuild.sql
-- Repair: the live Market database still holds the OLD standalone
-- OnIt Express delivery tables (vendor_id, *_kobo amounts,
-- couriers stored as partners). Migration 010's
-- CREATE TABLE IF NOT EXISTS statements silently skipped them
-- because tables with those names already existed, so the live
-- schema never matched the merged Market code — /delivery fell
-- back to demo data and the leg policies recursed infinitely.
--
-- This migration moves the old tables aside (verified EMPTY —
-- 0 rows in all seven, Dec 10, 2026) and then 010 must be run
-- again fresh so the tables are created with the merged schema.
-- Run order: this file first, then 010_delivery.sql.
-- The *_legacy tables are kept until the rebuild is verified live,
-- then they can be dropped.
-- ============================================================

alter table if exists public.delivery_partners rename to delivery_partners_legacy;
alter table if exists public.delivery_menu_items rename to delivery_menu_items_legacy;
alter table if exists public.delivery_orders rename to delivery_orders_legacy;
alter table if exists public.delivery_order_items rename to delivery_order_items_legacy;
alter table if exists public.delivery_legs rename to delivery_legs_legacy;
alter table if exists public.delivery_leg_bids rename to delivery_leg_bids_legacy;
alter table if exists public.delivery_payouts rename to delivery_payouts_legacy;
