/**
 * Promoted listings (Phase 5C) — server + shared helpers.
 *
 * A seller pays a flat fee to boost one of their own listings to
 * the top of browse, search, and the homepage for a set number of
 * days. The fee is a platform payment (ONIT keeps the whole fee);
 * it is NOT a marketplace sale, so the 6% platform fee and the
 * payout rule do not apply. A promotion only becomes active when
 * the Stripe Checkout session completes — the webhook sets
 * listings.promoted_until (see app/api/stripe/webhook/route.ts).
 * A second purchase extends the current promotion instead of
 * replacing it.
 *
 * Environment variables (see .env.local.example):
 *   PROMOTED_LISTING_PRICE_CENTS  Flat fee, in cents. Default 500 ($5).
 *   PROMOTED_LISTING_DAYS         Days one purchase buys. Default 7.
 */

import type { Listing } from "./types";

/** Flat promotion fee, in cents. Default: 500 ($5). */
export function getPromotionPriceCents(): number {
  const raw = Number(process.env.PROMOTED_LISTING_PRICE_CENTS);
  if (Number.isFinite(raw) && raw > 0) return Math.round(raw);
  return 500;
}

/** Days one promotion purchase buys. Default: 7. */
export function getPromotionDays(): number {
  const raw = Number(process.env.PROMOTED_LISTING_DAYS);
  if (Number.isFinite(raw) && raw > 0) return Math.round(raw);
  return 7;
}

/** True when the listing is currently promoted (not yet expired). */
export function isPromoted(listing: Pick<Listing, "promoted_until">): boolean {
  if (!listing.promoted_until) return false;
  return new Date(listing.promoted_until).getTime() > Date.now();
}

/**
 * Sort helper: promoted listings first, then newest first.
 * Used by browse, search, and the homepage so promoted listings
 * sit at the top without breaking category/search filters (those
 * filter first; this only orders what matched).
 */
export function sortPromotedFirst<T extends Listing>(listings: T[]): T[] {
  const now = Date.now();
  return [...listings].sort((a, b) => {
    const aPromoted =
      a.promoted_until && new Date(a.promoted_until).getTime() > now ? 1 : 0;
    const bPromoted =
      b.promoted_until && new Date(b.promoted_until).getTime() > now ? 1 : 0;
    if (aPromoted !== bPromoted) return bPromoted - aPromoted;
    return (
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  });
}

/**
 * Where a new promotion period starts: if the listing is already
 * promoted, the new purchase extends from the current end date;
 * otherwise it starts now. The webhook uses this so a second
 * purchase never cuts a live promotion short.
 */
export function promotionStartFor(
  listing: Pick<Listing, "promoted_until">,
  now: Date = new Date()
): Date {
  if (listing.promoted_until) {
    const currentEnd = new Date(listing.promoted_until);
    if (currentEnd.getTime() > now.getTime()) return currentEnd;
  }
  return now;
}
