import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { formatPrice } from "@/lib/demo-data";
import { tradeStatusLabel, tradeTypeLabel } from "@/lib/auction";
import type { Offer, TradeProposal } from "@/lib/types";
import OfferActions from "@/components/OfferActions";
import TradeActions from "@/components/TradeActions";

export const dynamic = "force-dynamic";

export default async function OffersPage() {
  if (!isSupabaseConfigured()) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Offers</h2>
          <div className="notice">
            Supabase isn&apos;t connected yet. Follow SETUP.md to connect the
            backend.
          </div>
        </div>
      </section>
    );
  }
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in");
  const supabase = (await getServerSupabase())!;

  const { data: received } = await supabase
    .from("offers")
    .select("*, listing:listings!inner(*), buyer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("listing.seller_id", user.id)
    .order("created_at", { ascending: false });

  const { data: made } = await supabase
    .from("offers")
    .select("*, listing:listings(*), buyer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("buyer_id", user.id)
    .order("created_at", { ascending: false });

  const { data: tradesReceived } = await supabase
    .from("trade_proposals")
    .select("*, listing:listings!inner(*), proposer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("listing.seller_id", user.id)
    .order("created_at", { ascending: false });

  const { data: tradesMade } = await supabase
    .from("trade_proposals")
    .select("*, listing:listings(*), proposer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("proposer_id", user.id)
    .order("created_at", { ascending: false });

  // Counter-offers answering one of my proposals (addressed to me).
  const myProposalIds = ((tradesMade ?? []) as unknown as TradeProposal[]).map(
    (t) => t.id
  );
  const { data: countersToMe } =
    myProposalIds.length > 0
      ? await supabase
          .from("trade_proposals")
          .select("*, listing:listings(*), proposer:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete)")
          .in("counter_of", myProposalIds)
          .order("created_at", { ascending: false })
      : { data: [] };

  const receivedOffers = (received ?? []) as unknown as Offer[];
  const madeOffers = (made ?? []) as unknown as Offer[];
  const receivedTrades = (tradesReceived ?? []) as unknown as TradeProposal[];
  const madeTrades = (tradesMade ?? []) as unknown as TradeProposal[];
  const counters = (countersToMe ?? []) as unknown as TradeProposal[];

  function offerAmount(o: Offer): string {
    if (o.amount_cents !== null) {
      // A combo offer is cash plus an item or work — show the cash
      // part and say so.
      return o.offer_type === "combo"
        ? `${formatPrice(o.amount_cents)} + item/work`
        : formatPrice(o.amount_cents);
    }
    return o.offer_type === "trade" ? "Trade offer" : "Work offer";
  }

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Offers</div>
          <h2>Offers in and out</h2>
        </div>

        <h3>Offers on your listings</h3>
        {receivedOffers.length === 0 ? (
          <p className="muted">No one has made an offer on your listings yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>From</th>
                <th>Offer</th>
                <th>Message</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {receivedOffers.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/listings/${o.listing_id}`} style={{ fontWeight: 700 }}>
                      {o.listing?.title ?? "—"}
                    </Link>
                  </td>
                  <td>@{o.buyer?.username ?? "buyer"}</td>
                  <td>{offerAmount(o)}</td>
                  <td>{o.message ?? "—"}</td>
                  <td>{o.status}</td>
                  <td>
                    {o.status === "pending" && <OfferActions offerId={o.id} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 style={{ marginTop: 32 }}>Offers you made</h3>
        {madeOffers.length === 0 ? (
          <p className="muted">You haven&apos;t made any offers yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Offer</th>
                <th>Status</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {madeOffers.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/listings/${o.listing_id}`} style={{ fontWeight: 700 }}>
                      {o.listing?.title ?? "—"}
                    </Link>
                  </td>
                  <td>{offerAmount(o)}</td>
                  <td>{o.status}</td>
                  <td>{new Date(o.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 style={{ marginTop: 32 }}>Trade proposals on your listings</h3>
        {receivedTrades.length === 0 ? (
          <p className="muted">No one has proposed a trade on your listings yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>From</th>
                <th>Proposal</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {receivedTrades.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/listings/${t.listing_id}`} style={{ fontWeight: 700 }}>
                      {t.listing?.title ?? "—"}
                    </Link>
                  </td>
                  <td>@{t.proposer?.username ?? "trader"}</td>
                  <td>
                    <strong>{tradeTypeLabel(t.trade_type)}</strong> — {t.offer_title}
                    {t.counter_of && <span className="tag" style={{ marginLeft: 6 }}>Counter-offer</span>}
                    {t.message && <span className="muted" style={{ display: "block" }}>{t.message}</span>}
                  </td>
                  <td>{tradeStatusLabel(t.status)}</td>
                  <td>
                    <TradeActions trade={t} canRespond isProposer={false} isParticipant />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {counters.filter((t) => t.status === "proposed").length > 0 && (
          <>
            <h3 style={{ marginTop: 32 }}>Counter-offers to answer</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>Listing</th>
                  <th>From</th>
                  <th>Counter-offer</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {counters
                  .filter((t) => t.status === "proposed")
                  .map((t) => (
                    <tr key={t.id}>
                      <td>
                        <Link href={`/listings/${t.listing_id}`} style={{ fontWeight: 700 }}>
                          {t.listing?.title ?? "—"}
                        </Link>
                      </td>
                      <td>@{t.proposer?.username ?? "trader"}</td>
                      <td>
                        <strong>{tradeTypeLabel(t.trade_type)}</strong> — {t.offer_title}
                        {t.message && <span className="muted" style={{ display: "block" }}>{t.message}</span>}
                      </td>
                      <td>{tradeStatusLabel(t.status)}</td>
                      <td>
                        <TradeActions trade={t} canRespond isProposer={false} isParticipant />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </>
        )}

        <h3 style={{ marginTop: 32 }}>Trade proposals you made</h3>
        {madeTrades.length === 0 ? (
          <p className="muted">You haven&apos;t proposed any trades yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Proposal</th>
                <th>Status</th>
                <th>When</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {madeTrades.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/listings/${t.listing_id}`} style={{ fontWeight: 700 }}>
                      {t.listing?.title ?? "—"}
                    </Link>
                  </td>
                  <td>
                    <strong>{tradeTypeLabel(t.trade_type)}</strong> — {t.offer_title}
                    {t.counter_of && <span className="tag" style={{ marginLeft: 6 }}>Counter-offer</span>}
                  </td>
                  <td>{tradeStatusLabel(t.status)}</td>
                  <td>{new Date(t.created_at).toLocaleDateString()}</td>
                  <td>
                    <TradeActions trade={t} canRespond={false} isProposer isParticipant />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
