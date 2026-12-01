import { getServiceSupabase } from "./supabase-server";
import { formatPrice } from "./demo-data";
import { topBid } from "./auction";
import type { Bid, Listing, Profile } from "./types";

/**
 * Server-only auction finalization (Phase 3).
 *
 * There is no background worker in this app, so auctions are finalized
 * lazily: the first page view after the clock runs out closes the
 * auction (listing detail page and the seller's dashboard both call
 * this). It is idempotent — once auction_winner_id is set it does
 * nothing. Without the service-role key it is a no-op and the winner
 * is computed from the bids for display instead.
 *
 * On close with a winning bid it:
 *  - records the winner on the listing and marks it sold,
 *  - sends the winner an in-app notification,
 *  - sends the winner a message from the seller so they can arrange
 *    pickup/shipping and payment.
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

  const winner = topBid(auctionBids);
  if (!winner) return listing;

  // Claim the winner first — if another request already finalized this
  // auction the update touches zero rows and we stop (no double notify).
  const { data: claimed, error: claimError } = await service
    .from("listings")
    .update({ auction_winner_id: winner.bidder_id, status: "sold" })
    .eq("id", listing.id)
    .is("auction_winner_id", null)
    .select("id")
    .limit(1);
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
    status: "sold",
    winner: (winnerProfile as unknown as Profile) ?? null,
  };
}
