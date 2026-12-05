-- ============================================================
-- ONIT Market — paid detailed appraisals (Dec 4, 2026)
-- Run AFTER supabase/schema.sql and migrations 002–008.
-- Safe to re-run: uses IF NOT EXISTS.
--
-- Adds the payment columns to public.appraisals: whether the $5
-- detailed-appraisal fee has been paid, and the Stripe Checkout
-- session id that paid it. The webhook sets paid=true only on
-- checkout.session.completed (metadata type "appraisal") — a
-- failed or expired session never marks an appraisal paid.
-- ============================================================

alter table public.appraisals
  add column if not exists paid boolean not null default false;

alter table public.appraisals
  add column if not exists stripe_session_id text;
