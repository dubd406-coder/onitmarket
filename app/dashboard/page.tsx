import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentProfile, getCurrentUser, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { isStripeConfigured } from "@/lib/stripe";
import {
  getPromotionDays,
  getPromotionPriceCents,
  isPromoted,
} from "@/lib/promotions";
import { formatPrice } from "@/lib/demo-data";
import { tradeStatusLabel, tradeTypeLabel } from "@/lib/auction";
import { finalizeAuctionIfEnded } from "@/lib/auction-server";
import type { Listing, Offer, TradeProposal } from "@/lib/types";
import OnboardingButton from "@/components/OnboardingButton";
import PayNowButton from "@/components/PayNowButton";
import PromoteButton from "@/components/PromoteButton";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const { onboarding } = await searchParams;
  if (!isSupabaseConfigured()) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Dashboard</h2>
          <div className="notice">
            Supabase isn&apos;t connected yet, so there&apos;s nothing to show.
            Follow SETUP.md to connect the backend.
          </div>
        </div>
      </section>
    );
  }
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in");
  const profile = await getCurrentProfile();
  const supabase = (await getServerSupabase())!;

  const { data: myListings } = await supabase
    .from("listings")
    .select("*, category:categories(*), photos:listing_photos(*)")
    .eq("seller_id", user.id)
    .order("created_at", { ascending: false });

  const { data: receivedOffers } = await supabase
    .from("offers")
    .select("*, listing:listings!inner(*), buyer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("listing.seller_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  const { data: wonAuctions } = await supabase
    .from("listings")
    .select("*, category:categories(*), photos:listing_photos(*)")
    .eq("auction_winner_id", user.id)
    .order("updated_at", { ascending: false });

  // Live orders on auctions I won (null when migration 003 hasn't run).
  const { data: wonOrders } = await supabase
    .from("orders")
    .select("id, listing_id, status")
    .eq("buyer_id", user.id)
    .in("status", ["pending", "paid", "shipped", "delivered", "completed"]);
  const orderByListing = new Map(
    ((wonOrders ?? []) as { id: string; listing_id: string; status: string }[]).map(
      (o) => [o.listing_id, o] as const
    )
  );

  const { data: receivedTrades } = await supabase
    .from("trade_proposals")
    .select("*, listing:listings!inner(*), proposer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("listing.seller_id", user.id)
    .order("created_at", { ascending: false })
    .limit(5);

  const { data: madeTrades } = await supabase
    .from("trade_proposals")
    .select("*, listing:listings(*), proposer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("proposer_id", user.id)
    .order("created_at", { ascending: false })
    .limit(5);

  const listings = (myListings ?? []) as unknown as Listing[];
  const offers = (receivedOffers ?? []) as unknown as Offer[];
  const won = (wonAuctions ?? []) as unknown as Listing[];
  const tradesIn = (receivedTrades ?? []) as unknown as TradeProposal[];
  const tradesOut = (madeTrades ?? []) as unknown as TradeProposal[];

  // Close any of my auctions whose clock has run out (winner notified
  // in-app). No-op without a service key; the listing page does the
  // same check, so this is just the seller-side path.
  for (const l of listings) {
    if (
      l.listing_type === "auction" &&
      l.auction_ends_at &&
      new Date(l.auction_ends_at) <= new Date() &&
      !l.auction_winner_id
    ) {
      await finalizeAuctionIfEnded(l);
    }
  }

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Your dashboard</div>
          <h2>Hi, @{profile?.username ?? "there"}</h2>
          <p className="muted">
            Manage your listings, see offers, and keep the conversation going.
          </p>
        </div>

        <div className="row-actions" style={{ marginBottom: 24 }}>
          <Link className="btn" href="/listings/new">
            + List an item
          </Link>
          <Link className="btn ghost" href="/offers">
            All offers
          </Link>
          <Link className="btn ghost" href="/orders">
            Orders
          </Link>
          <Link className="btn ghost" href="/messages">
            Messages
          </Link>
          {/*
            POST form, NOT a link: sign-out must never run on a GET.
            Next.js prefetches visible <Link>s in production, and the
            old GET sign-out handler was prefetched in the background,
            signing the user out seconds after the dashboard rendered.
            A form POST can only run when the user actually clicks it.
          */}
          <form method="post" action="/auth/sign-out" style={{ display: "inline" }}>
            <button className="btn ghost" type="submit">
              Sign out
            </button>
          </form>
        </div>

        {onboarding === "complete" && (
          <div className="notice" style={{ marginBottom: 24 }}>
            🎉 Payments are set up — buyers can now pay you by card.
          </div>
        )}
        {onboarding === "incomplete" && (
          <div className="notice" style={{ marginBottom: 24 }}>
            Your Stripe onboarding isn&apos;t finished yet — open payments
            below to continue where you left off.
          </div>
        )}
        {onboarding === "error" && (
          <div className="notice" style={{ marginBottom: 24 }}>
            Something went wrong checking your Stripe account. Try setting
            up payments again below.
          </div>
        )}

        {!profile?.stripe_onboarding_complete ? (
          <div className="card" style={{ marginBottom: 24 }}>
            <h3 style={{ marginTop: 0 }}>Get paid 💳</h3>
            {isStripeConfigured() ? (
              <>
                <p className="muted">
                  Connect Stripe to receive card payments from buyers. ONIT
                  takes a small platform fee on each sale and the rest goes
                  straight to your connected Stripe account.
                </p>
                <OnboardingButton />
              </>
            ) : (
              <p className="muted">
                Payments aren&apos;t connected yet — add your Stripe keys
                (see SETUP.md) to enable payouts.
              </p>
            )}
          </div>
        ) : (
          <p className="form-ok" style={{ marginBottom: 24 }}>
            ✓ Payments set up — buyers can pay you by card.
          </p>
        )}

        <h3>Your listings ({listings.length})</h3>
        {listings.length === 0 ? (
          <p className="muted">
            You haven&apos;t listed anything yet.{" "}
            <Link href="/listings/new" style={{ fontWeight: 800, textDecoration: "underline" }}>
              Create your first listing
            </Link>
            .
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Type</th>
                <th>Price</th>
                <th>Status</th>
                <th>Promoted</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {listings.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/listings/${l.id}`} style={{ fontWeight: 700 }}>
                      {l.title}
                    </Link>
                  </td>
                  <td>{l.listing_type}</td>
                  <td>
                    {l.price_cents !== null
                      ? l.price_cents === 0 && l.listing_type === "sale"
                        ? "Free"
                        : formatPrice(l.price_cents)
                      : l.listing_type === "trade"
                        ? "Trade"
                        : "Exchange"}
                  </td>
                  <td>{l.status}</td>
                  <td>
                    {isPromoted(l) && l.promoted_until
                      ? `Promoted until ${new Date(l.promoted_until).toLocaleDateString()}`
                      : "—"}
                  </td>
                  <td>
                    {l.awaiting_seller_choice && (
                      <Link
                        className="btn small"
                        href={`/listings/${l.id}`}
                        style={{ marginRight: 8 }}
                      >
                        Pick a winner 🏆
                      </Link>
                    )}
                    <Link className="btn ghost small" href={`/listings/${l.id}/edit`}>
                      Edit
                    </Link>{" "}
                    {l.status === "active" && isStripeConfigured() && (
                      <PromoteButton
                        listingId={l.id}
                        priceCents={getPromotionPriceCents()}
                        days={getPromotionDays()}
                        label="Promote"
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 style={{ marginTop: 32 }}>Recent offers on your listings</h3>
        {offers.length === 0 ? (
          <p className="muted">No offers yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>From</th>
                <th>Offer</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((o) => (
                <tr key={o.id}>
                  <td>{o.listing?.title ?? "—"}</td>
                  <td>@{o.buyer?.username ?? "buyer"}</td>
                  <td>
                    {o.amount_cents !== null
                      ? formatPrice(o.amount_cents)
                      : o.offer_type === "trade"
                        ? "Trade offer"
                        : "Work offer"}
                  </td>
                  <td>{o.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 style={{ marginTop: 32 }}>Auctions you won 🏆</h3>
        {won.length === 0 ? (
          <p className="muted">
            You haven&apos;t won any auctions yet.{" "}
            <Link href="/browse" style={{ fontWeight: 800, textDecoration: "underline" }}>
              Browse auctions
            </Link>
            .
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Winning bid</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {won.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/listings/${l.id}`} style={{ fontWeight: 700 }}>
                      {l.title}
                    </Link>
                  </td>
                  <td>
                    {l.current_bid_cents !== null
                      ? formatPrice(l.current_bid_cents)
                      : "—"}
                  </td>
                  <td>
                    {(() => {
                      const o = orderByListing.get(l.id);
                      if (o) {
                        return (
                          <Link className="btn ghost small" href={`/orders/${o.id}`}>
                            {o.status === "pending" ? "Payment pending" : "View order"}
                          </Link>
                        );
                      }
                      return <PayNowButton listingId={l.id} label="Pay now" />;
                    })()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 style={{ marginTop: 32 }}>Trade proposals</h3>
        {tradesIn.length === 0 && tradesOut.length === 0 ? (
          <p className="muted">
            No trade proposals yet.{" "}
            <Link href="/offers" style={{ fontWeight: 800, textDecoration: "underline" }}>
              See all offers and trades
            </Link>
            .
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Proposal</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {[...tradesIn, ...tradesOut].map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/listings/${t.listing_id}`} style={{ fontWeight: 700 }}>
                      {t.listing?.title ?? "—"}
                    </Link>
                  </td>
                  <td>
                    <strong>{tradeTypeLabel(t.trade_type)}</strong> — {t.offer_title}
                    {t.proposer_id === user.id ? " (you proposed)" : ` (from @${t.proposer?.username ?? "trader"})`}
                  </td>
                  <td>{tradeStatusLabel(t.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
