import Link from "next/link";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { DEMO_LISTINGS } from "@/lib/demo-data";
import type { Listing } from "@/lib/types";
import ListingCard from "@/components/ListingCard";
import WaitlistForm from "@/components/WaitlistForm";

export const dynamic = "force-dynamic";

async function getFeaturedListings(): Promise<Listing[]> {
  if (!isSupabaseConfigured()) return DEMO_LISTINGS;
  try {
    const supabase = await getServerSupabase();
    if (!supabase) return DEMO_LISTINGS;
    const { data, error } = await supabase
      .from("listings")
      .select("*, category:categories(*), seller:profiles(*), photos:listing_photos(*)")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(6);
    if (error || !data || data.length === 0) return DEMO_LISTINGS;
    return data as unknown as Listing[];
  } catch {
    return DEMO_LISTINGS;
  }
}

export default async function Home() {
  const listings = await getFeaturedListings();

  return (
    <>
      {/* Hero — same copy as the original landing page */}
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <div className="eyebrow">More ways to make a deal</div>
            <h1>
              One marketplace.
              <br />
              Endless possibilities.
            </h1>
            <p>
              Buy, sell, barter, trade items, exchange work, find local
              services, or bid in timed auctions. On ONIT Market, you choose
              how to make a deal.
            </p>
            <div className="actions">
              <Link className="btn" href="/browse">
                Explore Listings ↓
              </Link>
              <Link className="btn outline" href="/#trade">
                Find a Trade
              </Link>
            </div>
            <p style={{ fontSize: 13 }}>
              Public browsing · Private usernames · Shipping · Local pickup ·
              Trades
            </p>
          </div>

          <div className="panel">
            <div className="eyebrow">The ONIT difference</div>
            <div className="deal">
              <div>
                <span className="icon">🛒</span>
                <strong>Buy Now</strong>
                <small>Shop items directly</small>
              </div>
              <span className="pill">SHOP</span>
            </div>
            <div className="deal">
              <div>
                <span className="icon">🔨</span>
                <strong>Timed Auctions</strong>
                <small>Bid before time runs out</small>
              </div>
              <span className="pill">BID</span>
            </div>
            <div className="deal">
              <div>
                <span className="icon">🔄</span>
                <strong>Barter &amp; Trade</strong>
                <small>Swap items or services</small>
              </div>
              <span className="pill">SWAP</span>
            </div>
            <div className="deal">
              <div>
                <span className="icon">🧰</span>
                <strong>Work for Work</strong>
                <small>Exchange skills and labor</small>
              </div>
              <span className="pill">WORK</span>
            </div>
          </div>
        </div>
      </section>

      {/* Browse */}
      <section className="section white" id="explore">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Browse the marketplace</div>
            <h2>Find it. List it. Make an offer.</h2>
            <p className="muted">
              Browse public listings without joining groups. Search items,
              services, auctions, and trades.
              {!isSupabaseConfigured() &&
                " The listings below are examples until the backend is connected."}
            </p>
          </div>
          <div className="grid">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
          <p style={{ marginTop: 20 }}>
            <Link className="btn dark" href="/browse">
              Browse all listings →
            </Link>
          </p>
        </div>
      </section>

      {/* Trade */}
      <section className="section" id="trade">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Cash isn&apos;t the only way</div>
            <h2>Make the kind of deal that works for you.</h2>
            <p className="muted">
              Trade items, exchange services, or sell for cash.
            </p>
          </div>
          <div className="trade-grid">
            <div className="trade-card">
              <div className="icon">📦</div>
              <h3>Item for Item</h3>
              <p>Swap something you have for something you need.</p>
            </div>
            <div className="trade-card">
              <div className="icon">🧱</div>
              <h3>Item for Work</h3>
              <p>Offer an item in exchange for labor or a service.</p>
            </div>
            <div className="trade-card">
              <div className="icon">🧑‍🔧</div>
              <h3>Work for Work</h3>
              <p>Exchange skills, time, repairs, or services.</p>
            </div>
            <div className="trade-card">
              <div className="icon">💵</div>
              <h3>Item for Cash</h3>
              <p>Sell at a set price or invite offers.</p>
            </div>
          </div>
          <div className="banner">
            <div>
              <h2>Have something to offer?</h2>
              <p>
                List an item, advertise a service, or describe the trade you
                want.
              </p>
            </div>
            <Link className="btn dark" href="/listings/new">
              Get ONit
            </Link>
          </div>
        </div>
      </section>

      {/* Auctions */}
      <section className="section dark-section" id="auctions">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Bid your way</div>
            <h2>Timed auctions are part of ONIT Market.</h2>
            <p>
              Auction listings show starting prices, current bids, closing
              times, and results. Create an auction listing to start the
              countdown.
            </p>
          </div>
          <div className="grid">
            <div className="feature">
              <div className="icon">⏳</div>
              <h3>Countdowns</h3>
              <p>See when each auction opens and closes.</p>
            </div>
            <div className="feature">
              <div className="icon">📈</div>
              <h3>Place Bids</h3>
              <p>Submit and track bids on any auction listing.</p>
            </div>
            <div className="feature">
              <div className="icon">🔔</div>
              <h3>Auction Results</h3>
              <p>Winners are notified when the clock runs out.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Payments & trust */}
      <section className="section white" id="payments">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Payments and trust</div>
            <h2>Know where your deal stands.</h2>
            <p className="muted">
              Our goal is a clearer transaction experience from verification
              through completion and eligible seller payout.
            </p>
          </div>
          <div className="grid">
            <div className="feature">
              <div className="icon">🛡️</div>
              <h3>Account Verification</h3>
              <p>
                Verification may be required before certain marketplace payment
                features can be used.
              </p>
            </div>
            <div className="feature">
              <div className="icon">🤝</div>
              <h3>Transaction Status</h3>
              <p>
                Status tracking for pending orders, completed deals, and payout
                eligibility.
              </p>
            </div>
            <div className="feature">
              <div className="icon">💳</div>
              <h3>ONIT Market Card</h3>
              <p>
                A future card and transaction dashboard for marketplace
                activity.
              </p>
              <span className="pill">COMING SOON</span>
            </div>
          </div>
          <div className="notice">
            <strong>Important:</strong> Payments, identity checks, held funds,
            seller payouts, and ONIT Market Card services are not active yet.
            They require supported providers, approvals, and appropriate
            safeguards. This demo does not accept payments or hold money.
          </div>
        </div>
      </section>

      {/* Join / waitlist */}
      <section className="section" id="join">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Be part of what&apos;s next</div>
            <h2>ONIT Market is being built for real-world deals.</h2>
            <p className="muted">
              Follow launch updates for buying, selling, trades, auctions,
              services, and upcoming payment features.
            </p>
          </div>
          <WaitlistForm />
          {!isSupabaseConfigured() && (
            <p className="muted" style={{ fontSize: 12 }}>
              Demo mode: waitlist signups are saved once Supabase is
              connected (see SETUP.md).
            </p>
          )}
        </div>
      </section>
    </>
  );
}
