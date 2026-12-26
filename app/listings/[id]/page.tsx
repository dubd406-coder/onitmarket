import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { isStripeConfigured } from "@/lib/stripe";
import { isStablecoinCheckoutEnabled } from "@/lib/stablecoin";
import { getPromotionDays, getPromotionPriceCents, isPromoted } from "@/lib/promotions";
import {
  DEMO_ART,
  DEMO_BIDS,
  DEMO_LISTINGS,
  DEMO_TRADES,
  formatPrice,
  isFreeListing,
  priceLabel,
  typePill,
} from "@/lib/demo-data";
import {
  bidSummary,
  currentBidCents,
  getAuctionState,
  isJobAuction,
  isMixedAuction,
  lowestJobBid,
  minNextBidCents,
  topBid,
  topCashBid,
  tradeStatusLabel,
  tradeTypeLabel,
} from "@/lib/auction";
import { finalizeAuctionIfEnded, getAuctionReserve } from "@/lib/auction-server";
import { getReserveFeeCents, reserveMet } from "@/lib/reserve";
import type { Bid, Listing, Offer, Order, TradeProposal } from "@/lib/types";
import OfferForm from "@/components/OfferForm";
import MessageBox from "@/components/MessageBox";
import Countdown from "@/components/Countdown";
import BidForm from "@/components/BidForm";
import BidHistory from "@/components/BidHistory";
import AcceptedOfferBadges from "@/components/AcceptedOfferBadges";
import AuctionWinnerPicker from "@/components/AuctionWinnerPicker";
import TradeForm from "@/components/TradeForm";
import TradeActions from "@/components/TradeActions";
import PayNowButton from "@/components/PayNowButton";
import PromoteButton from "@/components/PromoteButton";
import ReservePriceForm from "@/components/ReservePriceForm";
import EarlyAcceptBids from "@/components/EarlyAcceptBids";

export const dynamic = "force-dynamic";

async function getListing(id: string): Promise<Listing | null> {
  if (id.startsWith("demo-")) {
    return DEMO_LISTINGS.find((l) => l.id === id) ?? null;
  }
  if (!isSupabaseConfigured()) return null;
  const supabase = await getServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("listings")
    .select("*, category:categories(*), seller:profiles!listings_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), photos:listing_photos(*), winner:profiles!listings_auction_winner_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("id", id)
    .single();
  if (!error && data) return data as unknown as Listing;
  // Fallback when migration 002 hasn't been applied yet (no winner join).
  const retry = await supabase
    .from("listings")
    .select("*, category:categories(*), seller:profiles!listings_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), photos:listing_photos(*)")
    .eq("id", id)
    .single();
  if (retry.error || !retry.data) return null;
  return retry.data as unknown as Listing;
}

async function getBids(listingId: string, job = false): Promise<Bid[]> {
  if (listingId.startsWith("demo-")) {
    return DEMO_BIDS[listingId] ?? [];
  }
  if (!isSupabaseConfigured()) return [];
  const supabase = await getServerSupabase();
  if (!supabase) return [];
  const { data } = await supabase
    .from("bids")
    .select("*, bidder:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("listing_id", listingId)
    // Job auctions: lowest quote first. Everything else: top cash first.
    .order("amount_cents", { ascending: job })
    .limit(50);
  return (data ?? []) as unknown as Bid[];
}

async function getTrades(listingId: string): Promise<TradeProposal[]> {
  if (listingId.startsWith("demo-")) {
    return DEMO_TRADES[listingId] ?? [];
  }
  if (!isSupabaseConfigured()) return [];
  const supabase = await getServerSupabase();
  if (!supabase) return [];
  const { data } = await supabase
    .from("trade_proposals")
    .select("*, proposer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("listing_id", listingId)
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as TradeProposal[];
}

export default async function ListingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ promote?: string; reserve?: string }>;
}) {
  const { id } = await params;
  const { promote, reserve: reserveParam } = await searchParams;
  let listing = await getListing(id);
  if (!listing) notFound();

  const user = await getCurrentUser();
  const isOwner = user?.id === listing.seller_id;
  const promoted = isPromoted(listing);
  const isDemo = listing.id.startsWith("demo-");

  const bids = await getBids(listing.id, listing.listing_kind === "job");
  const trades = await getTrades(listing.id);

  // First view after the clock runs out closes the auction (winner
  // notified in-app). No-op in demo mode / without a service key.
  if (
    listing.listing_type === "auction" &&
    !isDemo &&
    listing.auction_ends_at &&
    new Date(listing.auction_ends_at) <= new Date() &&
    !listing.auction_winner_id &&
    !listing.reserve_not_met
  ) {
    listing = await finalizeAuctionIfEnded(listing, bids);
  }

  // Reserve price (migration 017). The amount is owner-only and
  // read server-side; buyers only ever get met / not met.
  const reserve =
    listing.listing_type === "auction" && !isDemo
      ? await getAuctionReserve(listing.id)
      : null;
  const activeReserveCents = reserve?.reserve_cents ?? null;
  const isReserveMet = reserveMet(activeReserveCents, bids);

  let myOffer: Offer | null = null;
  if (user && !isOwner && !isDemo && isSupabaseConfigured()) {
    const supabase = (await getServerSupabase())!;
    const { data } = await supabase
      .from("offers")
      .select("*, listing:listings(*), buyer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
      .eq("listing_id", listing.id)
      .eq("buyer_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();
    myOffer = (data as unknown as Offer) ?? null;
  }

  // If I won this auction, is there already a (live) order for it?
  // Null when migration 003 hasn't run yet — the query just errors.
  let myOrder: Order | null = null;
  if (
    user &&
    !isOwner &&
    !isDemo &&
    isSupabaseConfigured() &&
    listing.listing_type === "auction" &&
    listing.auction_winner_id === user.id
  ) {
    const supabase = (await getServerSupabase())!;
    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("listing_id", listing.id)
      .eq("buyer_id", user.id)
      .in("status", ["pending", "paid", "shipped", "delivered", "completed"])
      .order("created_at", { ascending: false })
      .limit(1)
      .single();
    myOrder = (data as unknown as Order) ?? null;
  }

  const photos = (listing.photos ?? []).sort((a, b) => a.position - b.position);
  const mainPhoto = photos[0];

  const isAuction = listing.listing_type === "auction";
  const isFree = isFreeListing(listing);
  const auctionState = isAuction
    ? getAuctionState(listing.auction_starts_at, listing.auction_ends_at)
    : null;
  const isJob = isAuction && isJobAuction(listing);
  const mixed = isAuction && isMixedAuction(listing);
  const currentBid = isAuction ? currentBidCents(listing, bids) : null;
  // Cash ladder for money bids; lowest quote for job auctions.
  const topCash = isAuction ? topCashBid(bids) : null;
  const lowestQuote = isJob ? lowestJobBid(bids) : null;
  // The bid that won (set at finalization / by the seller's pick);
  // fall back to the top bid for auctions finalized before
  // migration 011 recorded the winning bid.
  let winningBid: Bid | null = null;
  if (isAuction) {
    if (listing.winning_bid_id) {
      winningBid =
        bids.find((b) => b.id === listing.winning_bid_id) ?? null;
    }
    if (!winningBid && listing.auction_winner_id) {
      winningBid = topBid(bids);
    }
  }
  const amTopBidder = !!user && !isJob && topCash?.bidder_id === user.id;
  const amLowestQuote = !!user && isJob && lowestQuote?.bidder_id === user.id;
  const myTrade =
    trades.find(
      (t) => user && t.proposer_id === user.id && t.status === "proposed"
    ) ?? null;
  // Ids of proposals I made — a counter-offer answering one of them is
  // addressed to me, so I can accept/decline/counter it.
  const myProposalIds = new Set(
    trades.filter((t) => user && t.proposer_id === user.id).map((t) => t.id)
  );
  function canRespondTo(t: TradeProposal): boolean {
    if (!t.counter_of) return isOwner;
    return myProposalIds.has(t.counter_of);
  }
  function isTradeParticipant(t: TradeProposal): boolean {
    return (
      isOwner ||
      (user !== null && t.proposer_id === user.id) ||
      (!!t.counter_of && myProposalIds.has(t.counter_of))
    );
  }
  const winnerName =
    listing.winner?.username ??
    winningBid?.bidder?.username ??
    topCash?.bidder?.username ??
    "the winner";
  // Does the winning bid involve a card payment? Money wins and combo
  // wins pay the cash part; item/work wins are arranged with the seller.
  const winnerPaysByCard = !!winningBid && winningBid.amount_cents > 0;

  return (
    <section className="section white">
      <div className="wrap">
        <p className="muted" style={{ marginBottom: 16 }}>
          <Link href="/browse">← Back to browse</Link>
        </p>
        {promote === "cancelled" && (
          <div className="notice" style={{ marginBottom: 16 }}>
            Promotion checkout was cancelled — your listing wasn&apos;t
            charged and nothing changed.
          </div>
        )}
        {reserveParam === "cancelled" && (
          <div className="notice" style={{ marginBottom: 16 }}>
            Reserve checkout was cancelled — you weren&apos;t charged and
            your reserve didn&apos;t change.
          </div>
        )}
        {reserveParam === "paid" && (
          <div className="notice" style={{ marginBottom: 16 }}>
            Reserve fee paid — your reserve price takes effect as soon as
            the payment clears, usually within a few seconds. Refresh if
            it doesn&apos;t show yet.
          </div>
        )}
        <div className="detail">
          <div>
            <div className="detail-photo">
              {mainPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mainPhoto.url} alt={listing.title} />
              ) : (
                DEMO_ART[listing.id] ?? "📦"
              )}
            </div>
            {photos.length > 1 && (
              <div className="thumbs">
                {photos.slice(1).map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.id} src={p.url} alt="" />
                ))}
              </div>
            )}

            <div style={{ marginTop: 24 }}>
              <span className="pill">{typePill(listing)}</span>{" "}
              {promoted && <span className="pill promoted">⭐ Promoted</span>}{" "}
              <AcceptedOfferBadges listing={listing} prefix />
              {isJob && (
                <p className="muted" style={{ marginTop: 12 }}>
                  🔨 This is a job auction — workers bid their price to do
                  the work, and the poster picks the worker when it ends.
                </p>
              )}
              <h2 style={{ marginTop: 12 }}>{listing.title}</h2>
              <p className="muted">{listing.description}</p>
              <div className="meta-row">
                {listing.condition && <span className="tag">{listing.condition}</span>}
                {listing.location && <span className="tag">📍 {listing.location}</span>}
                {listing.delivery_pickup && <span className="tag">Local pickup</span>}
                {listing.delivery_shipping && <span className="tag">Shipping</span>}
                {listing.category && <span className="tag">{listing.category.emoji} {listing.category.name}</span>}
              </div>
              {listing.trade_wanted && (
                <p>
                  <strong>Looking for in trade:</strong> {listing.trade_wanted}
                </p>
              )}
              {isAuction && listing.auction_ends_at && (
                <p>
                  <strong>Auction ends:</strong>{" "}
                  {new Date(listing.auction_ends_at).toLocaleString()}
                </p>
              )}
              <p className="muted" style={{ fontSize: 13 }}>
                Listed{" "}
                {new Date(listing.created_at).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>

            {isAuction && bids.length > 0 && (
              <div style={{ marginTop: 24 }}>
                <h3>
                  {isJob ? "Quotes" : "Bid history"} ({bids.length})
                </h3>
                <BidHistory bids={bids} listing={listing} />
              </div>
            )}

            {trades.length > 0 && (
              <div style={{ marginTop: 32 }}>
                <h3>Trade proposals ({trades.length})</h3>
                <div style={{ display: "grid", gap: 12 }}>
                  {trades.map((t) => (
                    <div key={t.id} className="card">
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <span className="pill">{tradeTypeLabel(t.trade_type)}</span>
                        <span className="tag">{tradeStatusLabel(t.status)}</span>
                        {t.counter_of && <span className="tag">Counter-offer</span>}
                      </div>
                      <p style={{ marginTop: 10 }}>
                        <strong>{t.offer_title}</strong> — from @
                        {t.proposer?.username ?? "trader"}
                      </p>
                      {t.offer_description && <p className="muted">{t.offer_description}</p>}
                      {t.message && <p>&ldquo;{t.message}&rdquo;</p>}
                      <p className="muted" style={{ fontSize: 13 }}>
                        {new Date(t.created_at).toLocaleString()}
                      </p>
                      {!isDemo && user && (
                        <TradeActions
                          trade={t}
                          canRespond={canRespondTo(t)}
                          isProposer={t.proposer_id === user.id}
                          isParticipant={isTradeParticipant(t)}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "grid", gap: 16 }}>
            <div className="card">
              <div style={{ fontSize: 28, fontWeight: 900 }}>
                {priceLabel(listing)}
              </div>
              {isAuction && listing.price_cents !== null && (
                <p className="muted" style={{ fontSize: 13 }}>
                  Starting bid {formatPrice(listing.price_cents)}
                  {currentBid !== null && bids.length > 0 && (
                    <> · Current bid {formatPrice(currentBid)}</>
                  )}
                </p>
              )}
              <p style={{ marginTop: 12 }}>
                Sold by{" "}
                <strong>
                  @{listing.seller?.username ?? "onit-seller"}
                </strong>
              </p>
              <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>
                Not sure it&apos;s fairly priced?{" "}
                <Link
                  href={`/appraise?title=${encodeURIComponent(listing.title)}${listing.category ? `&category=${encodeURIComponent(listing.category.slug)}` : ""}&listing=${listing.id}`}
                >
                  Get an estimate
                </Link>
              </p>
              {isOwner && (
                <p style={{ marginTop: 12 }}>
                  <Link className="btn ghost small" href={`/listings/${listing.id}/edit`}>
                    Edit this listing
                  </Link>
                </p>
              )}
              {isOwner && !isDemo && listing.status === "active" && (
                <div style={{ marginTop: 16, borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                  <h3 style={{ marginTop: 0 }}>Promote this listing ⭐</h3>
                  {promoted && listing.promoted_until ? (
                    <p className="form-ok">
                      Promoted until{" "}
                      {new Date(listing.promoted_until).toLocaleString()} — it
                      shows first in browse, search, and the homepage.
                    </p>
                  ) : (
                    <p className="muted">
                      Boost this listing to the top of browse, search, and the
                      homepage for {getPromotionDays()} days. Promoted
                      listings are clearly labeled &ldquo;Promoted&rdquo;.
                    </p>
                  )}
                  {isStripeConfigured() ? (
                    <PromoteButton
                      listingId={listing.id}
                      priceCents={getPromotionPriceCents()}
                      days={getPromotionDays()}
                      label={
                        promoted
                          ? `Extend promotion — $${(getPromotionPriceCents() / 100).toFixed(2)} for ${getPromotionDays()} days`
                          : undefined
                      }
                    />
                  ) : (
                    <p className="muted">
                      Payments aren&apos;t connected yet — promotions will be
                      available once Stripe is set up.
                    </p>
                  )}
                  {promoted && (
                    <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
                      Promoting again extends your current promotion instead
                      of replacing it.
                    </p>
                  )}
                </div>
              )}
            </div>

            {isOwner && isAuction && !isJob && !isDemo && listing.status === "active" && !listing.auction_winner_id && auctionState !== "ended" && (
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Reserve price 🎯</h3>
                {isStripeConfigured() ? (
                  <ReservePriceForm
                    listingId={listing.id}
                    reserveCents={activeReserveCents}
                    pendingReserveCents={reserve?.pending_reserve_cents ?? null}
                    feeCents={getReserveFeeCents()}
                  />
                ) : (
                  <p className="muted">
                    Payments aren&apos;t connected yet — reserve prices will
                    be available once Stripe is set up.
                  </p>
                )}
              </div>
            )}

            {!isAuction && !isOwner && !isDemo && listing.status === "active" && listing.price_cents !== null && (
              <div className="card">
                {isFree ? (
                  <>
                    <h3>🎁 Free — no payment needed</h3>
                    <p>
                      This item is free. Message the seller to arrange
                      pickup — nothing is charged.
                    </p>
                    {user ? (
                      <a className="btn" href="#message-seller">
                        Message the seller to arrange pickup
                      </a>
                    ) : (
                      <p className="muted">
                        <Link href="/auth/sign-in" style={{ fontWeight: 800, textDecoration: "underline" }}>
                          Sign in
                        </Link>{" "}
                        to message the seller about this free item.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h3>Buy now</h3>
                    {user ? (
                      !isStripeConfigured() ? (
                        <p className="muted">
                          Payments aren&apos;t connected yet — card checkout will
                          be available once Stripe is set up.
                        </p>
                      ) : listing.seller?.stripe_onboarding_complete ? (
                        <>
                          <p>
                            Pay {formatPrice(listing.price_cents)} by card —
                            secure checkout with Stripe.
                          </p>
                          <PayNowButton
                            stablecoinEnabled={isStablecoinCheckoutEnabled()}
                            listingId={listing.id}
                            label={`Buy now — ${formatPrice(listing.price_cents)}`}
                          />
                        </>
                      ) : (
                        <p className="muted">
                          The seller hasn&apos;t set up payments yet, so card
                          checkout isn&apos;t available for this listing. Message
                          them to arrange another way to pay.
                        </p>
                      )
                    ) : (
                      <p className="muted">
                        <Link href="/auth/sign-in" style={{ fontWeight: 800, textDecoration: "underline" }}>
                          Sign in
                        </Link>{" "}
                        to buy this item.
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {isAuction && (
              <div className="card">
                <h3>Timed auction</h3>
                {auctionState === "upcoming" && (
                  <>
                    <p className="muted">
                      This auction starts{" "}
                      {listing.auction_starts_at
                        ? new Date(listing.auction_starts_at).toLocaleString()
                        : "soon"}
                      .
                    </p>
                    {listing.price_cents !== null && (
                      <p>Starting bid: <strong>{formatPrice(listing.price_cents)}</strong></p>
                    )}
                    {isReserveMet !== null && (
                      <p className="muted">
                        🎯 This auction has a reserve price — bidding has to
                        reach it for the item to sell.
                      </p>
                    )}
                  </>
                )}
                {auctionState === "live" && listing.auction_ends_at && (
                  <>
                    <Countdown endsAt={listing.auction_ends_at} />
                    {isJob ? (
                      <p style={{ marginTop: 8 }}>
                        Lowest quote:{" "}
                        <strong>
                          {lowestQuote
                            ? formatPrice(lowestQuote.amount_cents)
                            : "No quotes yet"}
                        </strong>{" "}
                        · {bids.length} {bids.length === 1 ? "quote" : "quotes"}
                      </p>
                    ) : (
                      <p style={{ marginTop: 8 }}>
                        Current bid:{" "}
                        <strong>
                          {topCash
                            ? formatPrice(topCash.amount_cents)
                            : currentBid !== null
                              ? formatPrice(currentBid)
                              : "No bids yet"}
                        </strong>{" "}
                        · {bids.length} {bids.length === 1 ? "bid" : "bids"}
                        {mixed && bids.length > 0 && " (cash, items, and work)"}
                      </p>
                    )}
                    {isReserveMet !== null && (
                      <p className={isReserveMet ? "form-ok" : "muted"} style={{ marginTop: 8 }}>
                        {isReserveMet
                          ? "🎯 Reserve met — this item will sell to the winning bid."
                          : "🎯 Reserve not met yet — bidding has to reach the seller's reserve price for this item to sell."}
                      </p>
                    )}
                    {amTopBidder && (
                      <p className="form-ok">🎉 You&apos;re the top bidder right now.</p>
                    )}
                    {amLowestQuote && (
                      <p className="form-ok">🎉 You have the lowest quote right now.</p>
                    )}
                    {isOwner ? (
                      <>
                        <p className="muted">This is your auction.</p>
                        {!isDemo && bids.length > 0 && (
                          <EarlyAcceptBids
                            listingId={listing.id}
                            bids={bids}
                            reserveCents={activeReserveCents}
                          />
                        )}
                      </>
                    ) : user ? (
                      <BidForm listing={listing} minBidCents={minNextBidCents(listing, bids)} />
                    ) : (
                      <p className="muted">
                        <Link href="/auth/sign-in" style={{ fontWeight: 800, textDecoration: "underline" }}>
                          Sign in
                        </Link>{" "}
                        to place a bid.
                      </p>
                    )}
                  </>
                )}
                {auctionState === "ended" && (
                  <>
                    {listing.reserve_not_met ? (
                      <>
                        <p className="muted" style={{ fontSize: 15 }}>
                          🎯 This auction ended below the seller&apos;s
                          reserve price, so the item didn&apos;t sell.
                        </p>
                        {isOwner && (
                          <p className="muted">
                            Want to run it again?{" "}
                            <Link
                              href={`/listings/${listing.id}/edit`}
                              style={{ fontWeight: 800, textDecoration: "underline" }}
                            >
                              Edit this listing
                            </Link>{" "}
                            and pick a new auction length to relist it.
                          </p>
                        )}
                      </>
                    ) : listing.awaiting_seller_choice ? (
                      isOwner ? (
                        <>
                          <p className="form-ok" style={{ fontSize: 15 }}>
                            🏆 Auction ended — pick the winning bid below.
                          </p>
                          {!isDemo && (
                            <AuctionWinnerPicker
                              listing={listing}
                              bids={bids}
                              reserveCents={activeReserveCents}
                            />
                          )}
                        </>
                      ) : (
                        <p className="muted">
                          This auction ended — the seller is choosing the
                          winning bid. You&apos;ll be notified if you win.
                        </p>
                      )
                    ) : winningBid ? (
                      <>
                        <p className="form-ok" style={{ fontSize: 15 }}>
                          🏆 Auction ended — won by @{winnerName} with{" "}
                          {bidSummary(winningBid, formatPrice)}.
                        </p>
                        {user && winningBid.bidder_id === user.id && (
                          <>
                            {winnerPaysByCard ? (
                              <>
                                <p className="form-ok" style={{ fontSize: 15 }}>
                                  You won! Pay for your item below, then message the
                                  seller to arrange pickup or shipping.
                                </p>
                                {myOrder ? (
                                  myOrder.status === "pending" ? (
                                    <p className="muted">
                                      Payment in progress —{" "}
                                      <Link href={`/orders/${myOrder.id}`} style={{ fontWeight: 800, textDecoration: "underline" }}>
                                        view your order
                                      </Link>
                                      .
                                    </p>
                                  ) : (
                                    <p className="form-ok">
                                      Paid ✓ —{" "}
                                      <Link href={`/orders/${myOrder.id}`} style={{ fontWeight: 800, textDecoration: "underline" }}>
                                        view your order
                                      </Link>
                                      .
                                    </p>
                                  )
                                ) : !isStripeConfigured() ? (
                                  <p className="muted">
                                    Payments aren&apos;t connected yet — card checkout
                                    will be available once Stripe is set up.
                                  </p>
                                ) : listing.seller?.stripe_onboarding_complete ? (
                                  <PayNowButton
                                    stablecoinEnabled={isStablecoinCheckoutEnabled()}
                                    listingId={listing.id}
                                    label={`Pay now — ${formatPrice(winningBid.amount_cents)}`}
                                  />
                                ) : (
                                  <p className="muted">
                                    The seller hasn&apos;t set up payments yet, so
                                    card checkout isn&apos;t available. Message them
                                    to arrange another way to pay.
                                  </p>
                                )}
                              </>
                            ) : (
                              <p className="form-ok" style={{ fontSize: 15 }}>
                                You won with {bidSummary(winningBid, formatPrice)}!
                                Message the seller to arrange the swap.
                              </p>
                            )}
                          </>
                        )}
                      </>
                    ) : (
                      <p className="muted">
                        This auction ended with no bids.
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {isDemo && (
              <div className="notice">
                This is a sample listing. Connect Supabase (see SETUP.md) and
                sign in to make real offers, bids, and trade proposals.
              </div>
            )}

            {!isOwner && !isDemo && (
              <>
                {!isAuction && (
                  <div className="card">
                    <h3>Make an offer</h3>
                    {user ? (
                      myOffer ? (
                        <p className="form-ok">
                          You already made an offer on this listing — status:{" "}
                          <strong>{myOffer.status}</strong>.
                        </p>
                      ) : (
                        <OfferForm listing={listing} />
                      )
                    ) : (
                      <p className="muted">
                        <Link href="/auth/sign-in" style={{ fontWeight: 800, textDecoration: "underline" }}>
                          Sign in
                        </Link>{" "}
                        to make an offer.
                      </p>
                    )}
                  </div>
                )}
                <div className="card">
                  <h3>Propose a trade</h3>
                  {user ? (
                    myTrade ? (
                      <p className="form-ok">
                        You already have a trade proposal open on this listing
                        — status: <strong>{tradeStatusLabel(myTrade.status)}</strong>.
                      </p>
                    ) : (
                      <TradeForm listing={listing} />
                    )
                  ) : (
                    <p className="muted">
                      <Link href="/auth/sign-in" style={{ fontWeight: 800, textDecoration: "underline" }}>
                        Sign in
                      </Link>{" "}
                      to propose a trade.
                    </p>
                  )}
                </div>
                {user && (
                  <div className="card" id="message-seller">
                    <MessageBox listingId={listing.id} sellerId={listing.seller_id} />
                  </div>
                )}
              </>
            )}
            {!isOwner && !isDemo && !user && (
              <div className="card">
                <h3>Interested?</h3>
                <p className="muted">
                  Sign in to make an offer, propose a trade, or message the seller.
                </p>
                <Link className="btn" href="/auth/sign-in">
                  Sign in
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
