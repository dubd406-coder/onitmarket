import type { Bid, BidType, Listing, ListingKind, OfferKind } from "./types";

/**
 * Phase 3 auction rules (defaults Derrick can change later):
 * - Minimum raise over the current top bid: $1.00.
 * - No auto-extend ("sniping" does not extend the clock).
 * - Winner is the highest bid when the clock runs out.
 * - A bid must be at least the starting bid when no bids exist yet.
 */
export const MIN_BID_INCREMENT_CENTS = 100;

/** Auctions run at most 48 hours (Derrick's rule, Dec 11, 2026). */
export const MAX_AUCTION_HOURS = 48;
export const MAX_AUCTION_MS = MAX_AUCTION_HOURS * 60 * 60 * 1000;

/**
 * Validate an auction window against the 48-hour cap. The clock
 * starts at auction_starts_at, or at creation time when the seller
 * leaves the start blank ("start now"). Returns an error message,
 * or null when the window is allowed. Enforced in the listing form
 * and by the listings_auction_max_48h check constraint
 * (migration 015) so direct database writes can't bypass it.
 */
export function auctionWindowError(
  startsAt: string | null,
  endsAt: string | null,
  now: Date = new Date()
): string | null {
  if (!endsAt) return "Pick when the auction ends.";
  const end = new Date(endsAt).getTime();
  const start = startsAt ? new Date(startsAt).getTime() : now.getTime();
  if (!Number.isFinite(end) || !Number.isFinite(start)) {
    return "Those auction dates don't look right.";
  }
  if (end <= start) return "The auction has to end after it starts.";
  if (end - start > MAX_AUCTION_MS) {
    return `Auctions run ${MAX_AUCTION_HOURS} hours max — pick an end time within ${MAX_AUCTION_HOURS} hours of the start.`;
  }
  return null;
}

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

/** Bid type of a bid; rows written before migration 011 are money bids. */
export function bidTypeOf(bid: Bid): BidType {
  return bid.bid_type ?? "money";
}

/** Bids that carry a cash amount: money bids and combo bids. */
export function cashBids(bids: Bid[]): Bid[] {
  return bids.filter((b) => {
    const t = bidTypeOf(b);
    return t === "money" || t === "combo";
  });
}

/** Highest cash amount among money/combo bids; null when there is none. */
export function topCashBid(bids: Bid[]): Bid | null {
  const cash = cashBids(bids);
  if (cash.length === 0) return null;
  let top = cash[0];
  for (const b of cash) {
    if (b.amount_cents > top.amount_cents) top = b;
  }
  return top;
}

/** Lowest quote on a job auction (workers bid their price to do the
    job); null when there are no quotes. */
export function lowestJobBid(bids: Bid[]): Bid | null {
  const work = bids.filter((b) => bidTypeOf(b) === "work");
  if (work.length === 0) return null;
  let low = work[0];
  for (const b of work) {
    if (b.amount_cents < low.amount_cents) low = b;
  }
  return low;
}

/** Current price of an auction: top bid, or the starting bid when empty. */
export function currentBidCents(listing: Listing, bids: Bid[]): number | null {
  const top = topBid(bids);
  if (top) return top.amount_cents;
  if (listing.current_bid_cents !== null && listing.current_bid_cents !== undefined)
    return listing.current_bid_cents;
  return listing.price_cents;
}

/** Smallest amount a new money bid may be. The cash ladder is
    measured against the highest cash amount seen (money bids and the
    cash part of combo bids); item/work bids don't move the ladder.
    With no cash bids yet, the minimum is the starting bid. */
export function minNextBidCents(listing: Listing, bids: Bid[]): number {
  const topCash = topCashBid(bids);
  if (topCash) return topCash.amount_cents + MIN_BID_INCREMENT_CENTS;
  if (listing.price_cents !== null && listing.price_cents !== undefined)
    return listing.price_cents;
  return MIN_BID_INCREMENT_CENTS;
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

// ============================================================
// Multi-type bidding (migration 011)
// ============================================================

/** Which kinds of bids a listing accepts. A listing stored before
    migration 011 (or while it hasn't run yet) accepts money only. */
export function acceptedOfferTypes(listing: Listing): OfferKind[] {
  const stored = listing.accepted_offer_types;
  if (!stored || stored.length === 0) return ["money"];
  const valid: OfferKind[] = ["money", "item", "work"];
  return stored.filter((t): t is OfferKind => valid.includes(t));
}

export function acceptsOfferType(listing: Listing, kind: OfferKind): boolean {
  return acceptedOfferTypes(listing).includes(kind);
}

/** True when an auction takes item or work bids (not just money),
    so the winner can't be decided by price alone. */
export function isMixedAuction(listing: Listing): boolean {
  if (listing.listing_type !== "auction") return false;
  const accepted = acceptedOfferTypes(listing);
  return accepted.includes("item") || accepted.includes("work");
}

/** True when the auction is for a job — workers bid their price to
    do the work and the poster picks the worker. */
export function isJobAuction(listing: Listing): boolean {
  return (
    listing.listing_type === "auction" &&
    (listing.listing_kind ?? "item") === "job"
  );
}

export function listingKindOf(listing: Listing): ListingKind {
  return listing.listing_kind ?? "item";
}

/** Short label + emoji for an accepted offer kind (used on badges). */
export const OFFER_KIND_LABELS: Record<OfferKind, string> = {
  money: "💵 Money",
  item: "🔄 Item",
  work: "🔨 Work",
};

export function offerKindLabel(kind: OfferKind): string {
  return OFFER_KIND_LABELS[kind] ?? kind;
}

/** Friendly label for a bid type. */
export function bidTypeLabel(bidType: string): string {
  switch (bidType) {
    case "money":
      return "Money bid";
    case "item":
      return "Item bid";
    case "work":
      return "Work bid";
    case "combo":
      return "Combo bid";
    default:
      return bidType;
  }
}

/**
 * One-line human summary of a bid, for history and winner display.
 * Needs formatPrice for cash amounts — pass it in to keep this
 * module free of demo-data imports.
 */
export function bidSummary(
  bid: Bid,
  formatPrice: (cents: number) => string
): string {
  const type = bidTypeOf(bid);
  const cash =
    bid.amount_cents > 0 ? formatPrice(bid.amount_cents) : null;
  const item = bid.item_title?.trim() ? `Item: ${bid.item_title.trim()}` : null;
  const work = bid.work_description?.trim()
    ? `Work: ${bid.work_description.trim()}`
    : null;
  switch (type) {
    case "money":
      return cash ?? "Money bid";
    case "item":
      return item ?? "Item bid";
    case "work":
      // On a job auction the amount is the worker's price.
      return cash ? `${cash} to do the job` : (work ?? "Work bid");
    case "combo": {
      const parts = [cash, item, work].filter(Boolean);
      return parts.length > 0 ? parts.join(" + ") : "Combo bid";
    }
    default:
      return cash ?? "Bid";
  }
}

/**
 * True when a Supabase error means the column doesn't exist yet —
 * i.e. migration 011 hasn't been run. Callers use this to fall back
 * to the pre-migration shape (money-only) instead of crashing.
 * PostgREST reports it as code PGRST204 ("Could not find the
 * 'x' column ... in the schema cache").
 */
export function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; message?: unknown };
  if (e.code === "PGRST204") return true;
  return (
    typeof e.message === "string" &&
    /could not find the .* column/i.test(e.message) &&
    /schema cache/i.test(e.message)
  );
}
