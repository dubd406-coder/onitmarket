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
import type { AuctionReserve, Bid, Listing, Profile } from "./types";

type Service = NonNullable<ReturnType<typeof getServiceSupabase>>;

/**
 * The reserve row for a listing, or null when there is none — or
 * when migration 017 hasn't run yet (the table doesn't exist, so
 * the query errors and auctions simply have no reserve). Server
 * only: the amount must never reach buyers.
 */
export async function getAuctionReserve(
  listingId: string
): Promise<AuctionReserve | null> {
  const service = getServiceSupabase();
  if (!service) return null;
  const { data, error } = await service
    .from("auction_reserves")
    .select("*")
    .eq("listing_id", listingId)
    .single();
  if (error || !data) return null;
  return data as unknown as AuctionReserve;
}

/**
 * Record bid outcomes (migration 017): the winning bid "won",
 * every other bid on the listing "lost". Best-effort — before the
 * migration the status column doesn't exist and the updates just
 * error, which is fine; the winner fields on the listing are the
 * source of truth either way.
 */
async function markBidOutcomes(
  service: Service,
  listingId: string,
  winningBidId: string
): Promise<void> {
  await service
    .from("bids")
    .update({ status: "lost" })
    .eq("listing_id", listingId)
    .neq("id", winningBidId);
  await service
    .from("bids")
    .update({ status: "won" })
    .eq("id", winningBidId);
}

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
 *
 * Reserve price (Dec 11, 2026): a money-only auction whose top
 * cash bid is below the active reserve ends UNSOLD — no winner,
 * reserve_not_met set, listing archived, seller notified, and
 * they can edit/relist. Mixed auctions still go to seller choice
 * (the reserve applies to the cash portion; the seller's pick is
 * authoritative for item/work value, with a UI warning when the
 * cash part is below the reserve).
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
  if (listing.reserve_not_met) return listing;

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

  // Money-only auction: highest money bid wins — unless a reserve
  // is in force and the top cash bid didn't reach it. Then there
  // is no sale: the listing ends unsold and the seller can relist.
  const winner = topCashBid(auctionBids) ?? topBid(auctionBids);
  if (!winner) return listing;
  const reserve = await getAuctionReserve(listing.id);
  if (
    reserve?.reserve_cents &&
    winner.amount_cents < reserve.reserve_cents
  ) {
    return closeReserveNotMet(service, listing, winner);
  }
  return claimMoneyWinner(service, listing, winner);
}

/**
 * Close a money-only auction that ended below its reserve: no
 * sale, no winner. The listing is archived with reserve_not_met
 * set (the public flag — never the amount) so the seller can
 * edit and relist it. The top bidder is told the reserve wasn't
 * met, without the amount.
 */
async function closeReserveNotMet(
  service: Service,
  listing: Listing,
  topBidder: Bid
): Promise<Listing> {
  // Claim the unsold close first — a second finalize touches zero
  // rows and stops (no double notify).
  const { data: claimed, error: claimError } = await service
    .from("listings")
    .update({ status: "archived", reserve_not_met: true })
    .eq("id", listing.id)
    .is("auction_winner_id", null)
    .eq("reserve_not_met", false)
    .select("id")
    .limit(1);
  if (claimError || !claimed || claimed.length === 0) return listing;

  // Every bid lost — there was no sale.
  await service
    .from("bids")
    .update({ status: "lost" })
    .eq("listing_id", listing.id);

  await service.from("notifications").insert([
    {
      user_id: listing.seller_id,
      type: "auction-reserve-not-met",
      title: `Your auction for "${listing.title}" ended below your reserve`,
      body: `The top bid was ${formatPrice(topBidder.amount_cents)}, under your reserve price, so it didn't sell. Edit the listing to relist it — pick a new auction length and it goes live again.`,
      listing_id: listing.id,
      link: `/listings/${listing.id}`,
    },
    {
      user_id: topBidder.bidder_id,
      type: "auction-reserve-not-met",
      title: `The auction for "${listing.title}" ended — reserve not met`,
      body: `Your bid of ${formatPrice(topBidder.amount_cents)} was the highest, but it didn't reach the seller's reserve price, so the item didn't sell.`,
      listing_id: listing.id,
      link: `/listings/${listing.id}`,
    },
  ]);

  return { ...listing, status: "archived", reserve_not_met: true };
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

  await markBidOutcomes(service, listing.id, winner.id);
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
    .select("id, username, display_name, avatar_url, stripe_onboarding_complete")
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
    .select("*, bidder:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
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

  await markBidOutcomes(service, listing.id, bid.id);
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

/**
 * Seller accepts a bid EARLY, before the clock runs out (Derrick,
 * Dec 11, 2026: "Sellers can accept bids at anytime or let the
 * clock run out"). Called by POST /api/auctions/[id]/accept-bid.
 *
 * Ends the auction immediately: auction_ends_at moves to now, the
 * accepted bid becomes the winner, every other bid is marked
 * lost, and the winner is notified/messaged into the same
 * Pay-now / arrange-the-swap flow as a clock-out win.
 *
 * Accepting below an active reserve is allowed — it's the
 * seller's item — but the UI must warn them explicitly first;
 * the response reports belowReserve so the client can confirm
 * the warning was shown. Only the listing owner can do this, and
 * only while the auction is still live with no winner yet.
 */
export async function acceptBidEarly(
  listingId: string,
  bidId: string,
  sellerId: string
): Promise<
  | { ok: true; listing: Listing; belowReserve: boolean }
  | { ok: false; error: string }
> {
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
    return { ok: false, error: "Only the seller can accept a bid." };
  }
  if (listing.listing_type !== "auction") {
    return { ok: false, error: "This isn't an auction." };
  }
  if (listing.auction_winner_id) {
    return { ok: false, error: "This auction already has a winner." };
  }
  if (listing.reserve_not_met) {
    return { ok: false, error: "This auction already ended unsold." };
  }
  if (
    listing.auction_ends_at &&
    new Date(listing.auction_ends_at) <= new Date()
  ) {
    return {
      ok: false,
      error: "The clock already ran out — pick the winner instead.",
    };
  }

  const { data: bidRow, error: bidError } = await service
    .from("bids")
    .select("*, bidder:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("id", bidId)
    .eq("listing_id", listingId)
    .single();
  if (bidError || !bidRow) {
    return { ok: false, error: "That bid doesn't belong to this auction." };
  }
  const bid = bidRow as unknown as Bid;
  const bidType = bidTypeOf(bid);

  const reserve = await getAuctionReserve(listingId);
  const belowReserve =
    !!reserve?.reserve_cents && bid.amount_cents < reserve.reserve_cents;

  const nowIso = new Date().toISOString();
  // Claim the win first — a second accept (or the clock-out
  // finalize racing us) touches zero rows and stops. Retry
  // without the migration 011/017 columns if they aren't there.
  let claimed: { id: string }[] | null = null;
  let claimError: unknown = null;
  const attempt = await service
    .from("listings")
    .update({
      auction_winner_id: bid.bidder_id,
      winning_bid_id: bid.id,
      status: "sold",
      awaiting_seller_choice: false,
      reserve_not_met: false,
      auction_ends_at: nowIso,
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
      .update({
        auction_winner_id: bid.bidder_id,
        status: "sold",
        auction_ends_at: nowIso,
      })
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

  await markBidOutcomes(service, listing.id, bid.id);
  const summary = bidSummary(bid, formatPrice);
  const isJob = isJobAuction(listing);
  const paysByCard = bid.amount_cents > 0;
  const title = isJob
    ? `You were picked to do the job: "${listing.title}"!`
    : `You won the auction for "${listing.title}"!`;
  const body = isJob
    ? `The poster accepted your quote of ${formatPrice(bid.amount_cents)} early. Message them to confirm the details and arrange payment.`
    : paysByCard && bidType === "money"
      ? `The seller accepted your bid of ${summary} early — the auction is over and you won. Pay for it with the Pay now button on the listing page, then message the seller to arrange pickup or shipping.`
      : paysByCard
        ? `The seller accepted your bid early: ${summary}. Pay the cash part with the Pay now button on the listing page, then message the seller to arrange the item or work part.`
        : `The seller accepted your bid early: ${summary}. Message the seller to arrange the swap.`;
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
      ? `You got the job "${listing.title}" — I accepted your quote of ${formatPrice(bid.amount_cents)} early. Let's confirm the details.`
      : `You won the auction for "${listing.title}"! I accepted your bid early: ${summary}. ${paysByCard ? "Pay the cash part with the Pay now button on the listing page, then let's arrange the rest." : "Let's arrange the swap."}`,
  });

  return {
    ok: true,
    belowReserve,
    listing: {
      ...listing,
      auction_winner_id: bid.bidder_id,
      winning_bid_id: bid.id,
      status: "sold",
      awaiting_seller_choice: false,
      reserve_not_met: false,
      auction_ends_at: nowIso,
      winner: (bid.bidder as unknown as Profile) ?? null,
    },
  };
}
