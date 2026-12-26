import Link from "next/link";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { DEMO_LISTINGS, formatPrice, isFreeListing } from "@/lib/demo-data";
import { sortPromotedFirst } from "@/lib/promotions";
import {
  EXAMPLE_PRODUCTS,
  getDropShipProvider,
} from "@/lib/dropship";
import type { Listing } from "@/lib/types";
import ListingCard from "@/components/ListingCard";
import WaitlistForm from "@/components/WaitlistForm";

export const dynamic = "force-dynamic";

async function getFeaturedListings(): Promise<Listing[]> {
  if (!isSupabaseConfigured()) return DEMO_LISTINGS;
  try {
    const supabase = await getServerSupabase();
    if (!supabase) return DEMO_LISTINGS;
    // Fetch more than we show, so a promoted listing that isn't
    // among the 6 newest still gets its top spot (Phase 5C).
    const { data, error } = await supabase
      .from("listings")
      .select("*, category:categories(*), seller:profiles!listings_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), photos:listing_photos(*)")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(20);
    if (error || !data || data.length === 0) return [];
    return sortPromotedFirst(data as unknown as Listing[]).slice(0, 6);
  } catch {
    return [];
  }
}

/** Free stuff: fixed-price listings given away for $0. */
async function getFreeListings(): Promise<Listing[]> {
  if (!isSupabaseConfigured())
    return DEMO_LISTINGS.filter(isFreeListing);
  try {
    const supabase = await getServerSupabase();
    if (!supabase) return DEMO_LISTINGS.filter(isFreeListing);
    const { data, error } = await supabase
      .from("listings")
      .select("*, category:categories(*), seller:profiles!listings_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), photos:listing_photos(*)")
      .eq("status", "active")
      .eq("listing_type", "sale")
      .eq("price_cents", 0)
      .order("created_at", { ascending: false })
      .limit(6);
    if (error || !data) return [];
    return sortPromotedFirst(data as unknown as Listing[]);
  } catch {
    return [];
  }
}

export default async function Home() {
  const listings = await getFeaturedListings();
  const freeListings = await getFreeListings();

  return (
    <>
      {/* Hero — same copy as the original landing page */}
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <div className="eyebrow">The supermarket of the future</div>
            <h1>
              Everything you need.
              <br />
              One stop.
            </h1>
            <p>
              Groceries and food, hardware and four wheelers, auctions,
              trades, work, local businesses and your neighbors — one
              cart, one checkout, delivered your way. Sick of store to
              store, site to site, app to app? This is the first true
              online supermarket.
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
            <div className="eyebrow">Why it works</div>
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

      {/* Photo marquee — the marketplace in motion */}
      <div className="marquee" aria-hidden>
        <div className="marquee-track">
          {[
            "/images/hero-market.webp",
            "/images/trade-swap.webp",
            "/images/trade-work.webp",
            "/images/trade-skills.webp",
            "/images/cash-items.webp",
            "/images/hero-market.webp",
            "/images/trade-swap.webp",
            "/images/trade-work.webp",
            "/images/trade-skills.webp",
            "/images/cash-items.webp",
          ].map((src, i) => (
            <img key={i} src={src} alt="" />
          ))}
        </div>
      </div>

      {/* Meet OnIt — the marketplace mascot */}
      <section className="section" id="mascot">
        <div className="wrap hero-grid">
          <div>
            <div className="eyebrow">Meet the mascot</div>
            <h2>Your super guide.</h2>
            <p>
              Here to help you buy, sell, barter, trade, and bid —
              lowest fees, fastest payouts, deals done your way.
              Everything you need is right here.
            </p>
            <div className="actions">
              <Link className="btn" href="/browse">
                Start exploring ↓
              </Link>
            </div>
          </div>
          <div className="panel" style={{ padding: 12 }}>
            <img
              src="/images/onit-mascot.webp?v=6"
              alt="OnIt, the ONIT Market mascot — a friendly Bigfoot superhero with a green cape"
              style={{
                width: "100%",
                height: "auto",
                display: "block",
                borderRadius: 12,
              }}
            />
          </div>
        </div>
      </section>

      {/* Watch it in action — pitch videos */}
      <section className="section white" id="videos">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Watch it in action</div>
            <h2>One stop, if you want it, get OnIt.</h2>
            <p className="muted">
              Auctions, trades, free appraisals, delivery, partner deals,
              and the money card — everything here does, with a
              superhero doing the jobs.
            </p>
          </div>
          <div className="grid">
            <figure style={{ margin: 0 }}>
              <video
                src="/videos/pitch-o.mp4"
                poster="/videos/poster-o.jpg"
                controls
                preload="metadata"
                playsInline
                style={{ width: "100%", height: "auto", display: "block", borderRadius: 12 }}
              />
              <figcaption style={{ marginTop: 10, fontSize: 14 }}>
                <strong>The Grand Opening</strong> — the grand tour:
                auctions, trades, appraisals, delivery, deals, and the
                card.
              </figcaption>
            </figure>
            <figure style={{ margin: 0 }}>
              <video
                src="/videos/pitch-p.mp4"
                poster="/videos/poster-p.jpg"
                controls
                preload="metadata"
                playsInline
                style={{ width: "100%", height: "auto", display: "block", borderRadius: 12 }}
              />
              <figcaption style={{ marginTop: 10, fontSize: 14 }}>
                <strong>Superhero for Hire</strong> — he does the jobs:
                auctioneer, trader, appraiser, delivery driver, deal
                hunter, and card model.
              </figcaption>
            </figure>
            <figure style={{ margin: 0 }}>
              <video
                src="/videos/pitch-q.mp4"
                poster="/videos/poster-q.jpg"
                controls
                preload="metadata"
                playsInline
                style={{ width: "100%", height: "auto", display: "block", borderRadius: 12 }}
              />
              <figcaption style={{ marginTop: 10, fontSize: 14 }}>
                <strong>The Old Way vs. the Better Way</strong> — the old
                way, side by side with the better way, in every scene.
              </figcaption>
            </figure>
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
          {listings.length > 0 ? (
            <div className="grid">
              {listings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          ) : (
            <p className="muted">
              No listings yet — the marketplace is open and the first
              sellers are signing up. Be the first to list something.
            </p>
          )}
          <p style={{ marginTop: 20 }}>
            <Link className="btn dark" href="/browse">
              Browse all listings →
            </Link>
          </p>
        </div>
      </section>

      {/* Free stuff — neighbors giving things away */}
      <section className="section" id="free-stuff">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Free stuff 🎁</div>
            <h2>Free to a good home.</h2>
            <p className="muted">
              Neighbors giving things away — no payment, no catch. Message
              the seller to arrange pickup.
            </p>
          </div>
          {freeListings.length > 0 ? (
            <div className="grid">
              {freeListings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          ) : (
            <p className="muted">
              Nothing free right now — check back soon. Got something to
              give away? List it for free and it shows up here.
            </p>
          )}
          <p style={{ marginTop: 20, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link className="btn dark" href="/browse?free=1">
              Browse all free stuff →
            </Link>
            <Link className="btn outline" href="/listings/new">
              Give something away
            </Link>
          </p>
        </div>
      </section>

      {/* Delivery — local places that don't deliver, brought to you */}
      <section className="section" id="delivery">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Local delivery</div>
            <h2>Hungry? Need it now? We&apos;ll bring it.</h2>
            <p className="muted">
              Order from local restaurants and stores that don&apos;t offer
              their own delivery — food, groceries, household goods,
              hardware, and auto parts, delivered to your door in
              Columbia Falls. You set the delivery fee for each place;
              local couriers pick it up and bring it to you.
            </p>
          </div>
          <div className="actions">
            <Link className="btn" href="/delivery">
              Order delivery →
            </Link>
            <Link className="btn outline" href="/delivery/partner/onboard">
              List your place
            </Link>
            <Link className="btn outline" href="/delivery/courier">
              Deliver with us
            </Link>
          </div>
        </div>
      </section>

      {/* Shop the Catalog — dropshipping preview, one product per supplier */}
      <section className="section" id="catalog">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Dropshipping Catalog</div>
            <h2>Shop the catalog — anything and everything.</h2>
            <p className="muted">
              Catalog goods shipped straight from our suppliers to your
              door. ONIT holds no inventory and no warehouse — the
              supplier ships it. Every product below is an example until
              a supplier is connected.
            </p>
          </div>
          <div className="grid">
            {[
              "example-cj-earbuds",
              "example-aliexpress-lights",
              "example-zendrop-mug",
              "example-spocket-bottle",
            ].map((id) => {
              const product = EXAMPLE_PRODUCTS.find((p) => p.id === id);
              if (!product) return null;
              const p = getDropShipProvider(product.providerId);
              return (
                <article key={product.id} className="listing">
                  <div className="art" aria-hidden>
                    {product.emoji}
                  </div>
                  <div className="listing-body">
                    <span className="pill">EXAMPLE PRODUCT</span>{" "}
                    <span className="pill">{p.name}</span>
                    <h3>{product.title}</h3>
                    <p className="muted">{product.description}</p>
                    <p className="muted" style={{ fontSize: 13 }}>
                      {product.category} · supplied by {p.name}
                    </p>
                    <div className="listing-bottom">
                      <span className="price">
                        {formatPrice(product.examplePriceCents)}
                      </span>
                      <span className="muted" style={{ fontSize: 13 }}>
                        Example price — not a live price
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <p style={{ marginTop: 20 }}>
            <Link className="btn dark" href="/catalog">
              Browse the full catalog →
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
              <div className="trade-art" aria-hidden>
                <img src="/images/trade-swap.webp" alt="" />
                <span className="trade-name">Item for Item</span>
              </div>
              <p>Swap something you have for something you need.</p>
            </div>
            <div className="trade-card">
              <div className="trade-art" aria-hidden>
                <img src="/images/trade-work.webp" alt="" />
                <span className="trade-name">Item for Work</span>
              </div>
              <p>Offer an item in exchange for labor or a service.</p>
            </div>
            <div className="trade-card">
              <div className="trade-art" aria-hidden>
                <img src="/images/trade-skills.webp" alt="" />
                <span className="trade-name">Work for Work</span>
              </div>
              <p>Exchange skills, time, repairs, or services.</p>
            </div>
            <div className="trade-card">
              <div className="trade-art" aria-hidden>
                <img src="/images/cash-items.webp" alt="" />
                <span className="trade-name">Item for Cash</span>
              </div>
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
          <div className="banner" style={{ marginTop: 16 }}>
            <div>
              <h2>Not sure what it&apos;s worth?</h2>
              <p>
                Get a free instant estimate before you buy or sell.
              </p>
            </div>
            <Link className="btn dark" href="/appraise">
              Get an estimate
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
            <strong>Secure checkout:</strong> card payments through Stripe,
            with fast payouts — verified sellers get paid when their item
            ships with tracking. The ONIT Market Card is still to come.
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
              services, and payments.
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
