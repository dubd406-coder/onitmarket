/**
 * Auction reserve price (Derrick's rule, Dec 11, 2026).
 *
 * A seller may set a reserve — the lowest cash price they'll
 * accept — on an auctioned item, and pays a flat $1 fee for it.
 * Setting or changing the reserve goes through Stripe Checkout
 * (same pattern as promoted listings); the reserve only becomes
 * active when the payment clears and the webhook promotes the
 * pending amount (see app/api/stripe/webhook/route.ts).
 *
 * The reserve AMOUNT is never shown to buyers. It lives in the
 * owner-only auction_reserves table (migration 017), not on the
 * public listings row. Buyers only ever see "Reserve met" or
 * "Reserve not met", computed server-side from the top cash bid.
 *
 * Close semantics:
 * - Money-only auction: top cash bid below the reserve means no
 *   sale. The listing ends unsold (reserve_not_met, archived) and
 *   the seller can edit/relist it.
 * - Mixed auction (item/work/combo bids accepted): the seller
 *   still picks the winner. The reserve applies to the cash
 *   portion of a bid; for item/work value the seller's choice is
 *   authoritative — they may pick a bid whose cash part is below
 *   the reserve (the UI warns them first).
 * - Early accept: the seller may accept any bid before the clock
 *   runs out, including below the reserve (with an explicit
 *   warning). It's their item.
 * - Job auctions have no reserve; the poster's budget already
 *   caps worker quotes.
 *
 * Environment variables:
 *   RESERVE_PRICE_FEE_CENTS  Flat fee, in cents. Default 100 ($1).
 */

import type { Bid } from "./types";
import { topCashBid } from "./auction";

/** Flat reserve fee, in cents. Default: 100 ($1). */
export function getReserveFeeCents(): number {
  const raw = Number(process.env.RESERVE_PRICE_FEE_CENTS);
  if (Number.isFinite(raw) && raw > 0) return Math.round(raw);
  return 100;
}

/**
 * Is the reserve met by the current bids? Null when there is no
 * active reserve (nothing to show buyers). The cash ladder is
 * what counts: the highest money/combo cash amount must reach
 * the reserve. Item/work value can't be measured against it —
 * that's the seller's call at pick time.
 */
export function reserveMet(
  reserveCents: number | null | undefined,
  bids: Bid[]
): boolean | null {
  if (!reserveCents || reserveCents <= 0) return null;
  const top = topCashBid(bids);
  return !!top && top.amount_cents >= reserveCents;
}

/** True when a bid's cash part falls short of an active reserve. */
export function bidBelowReserve(
  reserveCents: number | null | undefined,
  bid: Pick<Bid, "amount_cents">
): boolean {
  return !!reserveCents && reserveCents > 0 && bid.amount_cents < reserveCents;
}
