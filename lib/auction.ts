import type { Bid, Listing } from "./types";

/**
 * Phase 3 auction rules (defaults Derrick can change later):
 * - Minimum raise over the current top bid: $1.00.
 * - No auto-extend ("sniping" does not extend the clock).
 * - Winner is the highest bid when the clock runs out.
 * - A bid must be at least the starting bid when no bids exist yet.
 */
export const MIN_BID_INCREMENT_CENTS = 100;

export type AuctionState = "upcoming" | "live" | "ended";

export function getAuctionState(
  auctionStartsAt: string | null,
  auctionEndsAt: string | null,
  now: Date = new Date()
): AuctionState {
  if (auctionStartsAt && now < new Date(auctionStartsAt)) return "upcoming";
  if (auctionEndsAt && now >= new Date(auctionEndsAt)) return "ended";
  return "live";
}

/** Highest bid first; null when there are no bids. */
export function topBid(bids: Bid[]): Bid | null {
  if (bids.length === 0) return null;
  let top = bids[0];
  for (const b of bids) {
    if (b.amount_cents > top.amount_cents) top = b;
  }
  return top;
}

/** Current price of an auction: top bid, or the starting bid when empty. */
export function currentBidCents(listing: Listing, bids: Bid[]): number | null {
  const top = topBid(bids);
  if (top) return top.amount_cents;
  if (listing.current_bid_cents !== null && listing.current_bid_cents !== undefined)
    return listing.current_bid_cents;
  return listing.price_cents;
}

/** Smallest amount a new bid may be. */
export function minNextBidCents(listing: Listing, bids: Bid[]): number {
  const current = currentBidCents(listing, bids);
  if (current === null) return MIN_BID_INCREMENT_CENTS;
  return bids.length === 0 ? current : current + MIN_BID_INCREMENT_CENTS;
}

/** "2d 4h 12m" / "3h 05m 09s" / "4m 32s" / "Ended". */
export function formatCountdown(ms: number): string {
  if (ms <= 0) return "Ended";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  return `${minutes}m ${pad(seconds)}s`;
}

/** Friendly label for a trade type. */
export function tradeTypeLabel(tradeType: string): string {
  switch (tradeType) {
    case "item-for-item":
      return "Item for Item";
    case "item-for-work":
      return "Item for Work";
    case "work-for-work":
      return "Work for Work";
    default:
      return tradeType;
  }
}

/** Friendly label for a trade status. */
export function tradeStatusLabel(status: string): string {
  switch (status) {
    case "proposed":
      return "Proposed";
    case "accepted":
      return "Accepted";
    case "declined":
      return "Declined";
    case "countered":
      return "Countered";
    case "completed":
      return "Completed";
    case "withdrawn":
      return "Withdrawn";
    default:
      return status;
  }
}
