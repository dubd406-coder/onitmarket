import { getServiceSupabase } from "./supabase-server";
import { formatPrice } from "./demo-data";
import {
  bidSummary,
  bidTypeOf,
  isJobAuction,
  isMissingColumnError,
  isMixedAuction,
  topBid,
  topCashBid,
} from "./auction";
import type { Bid, Listing, Profile } from "./types";

/**
 * Server-only auction finalization (Phase 3 + multi-type bidding,
 * migration 011).
 *
 * There is no background worker in this app, so auctions are finalized
 * lazily: the first page view after the clock runs out closes the
 * auction (listing detail page and the seller's dashboard both call
 * this). It is idempotent — once auction_winner_id is set, or once
 * awaiting_seller_choice is set, it does nothing. Without the
 * service-role key it is a no-op and the winner is computed from the
 * bids for display instead.
 *
 * Money-only auctions close the old way: the highest money bid wins
 * automatically, the winner is notified, and they pay by card.
 *
 * Mixed auctions (the seller accepts item/work/combo bids) and job
 * auctions (workers bid to do the work) can't be decided by price —
 * an item, a day of work, and a cash bid don't compare. So at close
 * they go to "awaiting seller choice": the seller is notified and
 * picks the winning bid from the listing page (pickAuctionWinner).
 * With no bids the listing is left alone (the seller can edit/relist).
 */
export async function finalizeAuctionIfEnded(
  listing: Listing,
  bids?: Bid[]
): Promise<Listing> {
  if (listing.listing_type !== "auction") return listing;
  if (!listing.auction_ends_at) return listing;
  if (new Date(listing.auction_ends_at) > new Date()) return listing;
  if (listing.auction_winner_id) return listing;
  if (listing.awaiting_seller_choice) return listing;

  const service = getServiceSupabase();
  if (!service) return listing;

  // Bids may be passed in by the caller (the listing page already loaded
  // them); otherwise load them here.
  let auctionBids = bids;
  if (!auctionBids) {
    const { data } = await service
      .from("bids")
      .select("*")
      .eq("listing_id", listing.id)
      .order("amount_cents", { ascending: false });
    auctionBids = (data ?? []) as unknown as Bid[];
  }
  if (auctionBids.length === 0) return listing;

  // Mixed and job auctions: the seller picks the winner.
  if (isMixedAuction(listing) || isJobAuction(listing)) {
    // Claim the "needs a pick" state first — if another request already
    // marked it, the update touches zero rows and we stop (no double
    // notify). Then re-read so the caller sees the fresh state.
    const { data: claimed, error: claimError } = await service
      .from("listings")
      .update({ awaiting_seller_choice: true })
      .eq("id", listing.id)
      .is("auction_winner_id", null)
      .eq("awaiting_seller_choice", false)
      .select("id")
      .limit(1);
    if (claimError || !claimed || claimed.length === 0) {
      const { data: fresh } = await service
        .from("listings")
        .select("*")
        .eq("id", listing.id)
        .single();
      if (fresh) return { ...listing, ...(fresh as unknown as Listing) };
      return listing;
    }
    const what = isJobAuction(listing)
      ? "workers bid to do the job"
      : "bids came in as money, items, and work";
    await service.from("notifications").insert({
      user_id: listing.seller_id,
      type: "auction-needs-pick",
      title: `Your auction for "${listing.title}" ended — pick the winner`,
      body: `The clock ran out and ${what}, so the winner is your call. Open the listing to compare the bids and pick one.`,
      listing_id: listing.id,
      link: `/listings/${listing.id}`,
    });
    return { ...listing, awaiting_seller_choice: true };
  }

  // Money-only auction: highest money bid wins.
  const winner = topCashBid(auctionBids) ?? topBid(auctionBids);
  if (!winner) return listing;
  return claimMoneyWinner(service, listing, winner);
}

/** Record a money-bid winner: set the winner, notify, and message them. */
async function claimMoneyWinner(
  service: NonNullable<ReturnType<typeof getServiceSupabase>>,
  listing: Listing,
  winner: Bid
): Promise<Listing> {
  // Claim the winner first — if another request already finalized this
  // auction the update touches zero rows and we stop (no double notify).
  // If migration 011 hasn't run yet there is no winning_bid_id column;
  // retry without it so money-only auctions still close.
  let claimed: { id: string }[] | null = null;
  let claimError: unknown = null;
  const attempt = await service
    .from("listings")
    .update({
      auction_winner_id: winner.bidder_id,
      winning_bid_id: winner.id,
      status: "sold",
    })
    .eq("id", listing.id)
    .is("auction_winner_id", null)
    .select("id")
    .limit(1);
  claimed = attempt.data as { id: string }[] | null;
  claimError = attempt.error;
  if (claimError && isMissingColumnError(claimError)) {
    const retry = await service
      .from("listings")
      .update({ auction_winner_id: winner.bidder_id, status: "sold" })
      .eq("id", listing.id)
      .is("auction_winner_id", null)
      .select("id")
      .limit(1);
    claimed = retry.data as { id: string }[] | null;
    claimError = retry.error;
  }
  if (claimError || !claimed || claimed.length === 0) return listing;

  const price = formatPrice(winner.amount_cents);
  await service.from("notifications").insert({
    user_id: winner.bidder_id,
    type: "auction-won",
    title: `You won the auction for "${listing.title}"!`,
    body: `Your bid of ${price} was the highest when the clock ran out. Pay for it with the Pay now button on the listing page, then message the seller to arrange pickup or shipping.`,
    listing_id: listing.id,
    link: `/listings/${listing.id}`,
  });
  await service.from("messages").insert({
    listing_id: listing.id,
    sender_id: listing.seller_id,
    recipient_id: winner.bidder_id,
    body: `You won the auction for "${listing.title}" with a bid of ${price}! Pay for it with the Pay now button on the listing page, then let's arrange pickup or shipping.`,
  });

  const { data: winnerProfile } = await service
    .from("profiles")
    .select("*")
    .eq("id", winner.bidder_id)
    .single();

  return {
    ...listing,
    auction_winner_id: winner.bidder_id,
    winning_bid_id: winner.id,
    status: "sold",
    winner: (winnerProfile as unknown as Profile) ?? null,
  };
}

/**
 * Seller picks the winning bid on an ended mixed or job auction.
 * Called by POST /api/auctions/[id]/pick-winner. Validates that the
 * caller owns the listing, the clock has run out, the bid belongs to
 * this auction, and no winner is set yet. Then records the winner,
 * notifies them, and messages them so the deal can be arranged.
 *
 * Money winners pay by card (Pay now button); combo winners pay the
 * cash part by card and arrange the item/work part with the seller;
 * item/work winners arrange everything with the seller.
 */
export async function pickAuctionWinner(
  listingId: string,
  bidId: string,
  sellerId: string
): Promise<{ ok: true; listing: Listing } | { ok: false; error: string }> {
  const service = getServiceSupabase();
  if (!service) {
    return { ok: false, error: "Supabase isn't configured." };
  }

  const { data: listingRow, error: listingError } = await service
    .from("listings")
    .select("*")
    .eq("id", listingId)
    .single();
  if (listingError || !listingRow) {
    return { ok: false, error: "Listing not found." };
  }
  const listing = listingRow as unknown as Listing;
  if (listing.seller_id !== sellerId) {
    return { ok: false, error: "Only the seller can pick the winner." };
  }
  if (listing.listing_type !== "auction") {
    return { ok: false, error: "This isn't an auction." };
  }
  if (!listing.auction_ends_at || new Date(listing.auction_ends_at) > new Date()) {
    return { ok: false, error: "The auction hasn't ended yet." };
  }
  if (listing.auction_winner_id) {
    return { ok: false, error: "This auction already has a winner." };
  }

  const { data: bidRow, error: bidError } = await service
    .from("bids")
    .select("*, bidder:profiles(*)")
    .eq("id", bidId)
    .eq("listing_id", listingId)
    .single();
  if (bidError || !bidRow) {
    return { ok: false, error: "That bid doesn't belong to this auction." };
  }
  const bid = bidRow as unknown as Bid;
  const bidType = bidTypeOf(bid);

  // Claim the winner first — a second pick attempt touches zero rows.
  // (Retry without the migration 011 columns if they aren't there yet.)
  let claimed: { id: string }[] | null = null;
  let claimError: unknown = null;
  const attempt = await service
    .from("listings")
    .update({
      auction_winner_id: bid.bidder_id,
      winning_bid_id: bid.id,
      status: "sold",
      awaiting_seller_choice: false,
    })
    .eq("id", listingId)
    .is("auction_winner_id", null)
    .select("id")
    .limit(1);
  claimed = attempt.data as { id: string }[] | null;
  claimError = attempt.error;
  if (claimError && isMissingColumnError(claimError)) {
    const retry = await service
      .from("listings")
      .update({ auction_winner_id: bid.bidder_id, status: "sold" })
      .eq("id", listingId)
      .is("auction_winner_id", null)
      .select("id")
      .limit(1);
    claimed = retry.data as { id: string }[] | null;
    claimError = retry.error;
  }
  if (claimError || !claimed || claimed.length === 0) {
    return { ok: false, error: "This auction already has a winner." };
  }

  const summary = bidSummary(bid, formatPrice);
  const isJob = isJobAuction(listing);
  const paysByCard = bid.amount_cents > 0;
  const title = isJob
    ? `You were picked to do the job: "${listing.title}"!`
    : `You won the auction for "${listing.title}"!`;
  const body = isJob
    ? `The poster picked your quote of ${formatPrice(bid.amount_cents)} to do the job. Message them to confirm the details and arrange payment.`
    : paysByCard && bidType === "money"
      ? `The seller picked your bid of ${summary}. Pay for it with the Pay now button on the listing page, then message the seller to arrange pickup or shipping.`
      : paysByCard
        ? `The seller picked your bid: ${summary}. Pay the cash part with the Pay now button on the listing page, then message the seller to arrange the item or work part.`
        : `The seller picked your bid: ${summary}. Message the seller to arrange the swap.`;
  await service.from("notifications").insert({
    user_id: bid.bidder_id,
    type: "auction-won",
    title,
    body,
    listing_id: listing.id,
    link: `/listings/${listing.id}`,
  });
  await service.from("messages").insert({
    listing_id: listing.id,
    sender_id: listing.seller_id,
    recipient_id: bid.bidder_id,
    body: isJob
      ? `You got the job "${listing.title}" — I picked your quote of ${formatPrice(bid.amount_cents)}. Let's confirm the details.`
      : `You won the auction for "${listing.title}"! I picked your bid: ${summary}. ${paysByCard ? "Pay the cash part with the Pay now button on the listing page, then let's arrange the rest." : "Let's arrange the swap."}`,
  });

  return {
    ok: true,
    listing: {
      ...listing,
      auction_winner_id: bid.bidder_id,
      winning_bid_id: bid.id,
      status: "sold",
      awaiting_seller_choice: false,
      winner: (bid.bidder as unknown as Profile) ?? null,
    },
  };
}
