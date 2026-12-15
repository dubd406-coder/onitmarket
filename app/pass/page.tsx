import Link from "next/link";
import WaitlistForm from "@/components/WaitlistForm";

export default function PassPage() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">OnIt Pass + OnIt Money</div>
          <h2>One membership. Everything On It, for less.</h2>
          <p className="muted">
            Food, groceries, marketplace, delivery, and courier — one
            membership that makes every part of On It Market cheaper.
            No card needed to start: your membership lives on your
            account and applies automatically at checkout.
          </p>
        </div>

        <div className="notice" style={{ marginBottom: 20 }}>
          <strong>Coming soon — example only.</strong> OnIt Pass and
          OnIt Money are not live yet. Nothing here can be bought,
          loaded, or spent today. This page shows how it will work.
        </div>

        <div className="grid">
          <div className="feature">
            <span className="pill">EXAMPLE</span>
            <h3>OnIt Pass — $9.99/month</h3>
            <p>
              $0 delivery on orders $35 and up, half-price delivery
              under $35 — food, groceries, marketplace orders, and
              courier jobs, with a monthly savings cap so it stays
              fair for everyone. Member-only deals and early access
              to auctions.
            </p>
            <p className="muted" style={{ fontSize: 13 }}>
              Paid monthly from your account. Cancel anytime.
              Non-members pay full delivery from $4.99 by distance
              plus a small service fee shown at checkout — no hidden
              markups. Pass delivery covers food, groceries, and
              small parcels up to 50 lb. Heavy or oversize items
              (furniture, appliances, equipment) use courier
              bidding at the real cost — members get a discount,
              never free freight.
            </p>
          </div>

          <div className="feature">
            <span className="pill">EXAMPLE</span>
            <h3>OnIt Money — virtual wallet</h3>
            <p>
              Get paid for sales, courier jobs, and work straight
              into your OnIt balance. Send money to other On It
              members, pay for anything on On It Market, and cash
              out to your bank.
            </p>
            <p className="muted" style={{ fontSize: 13 }}>
              Paying with OnIt Money earns member discounts on items
              and services.
            </p>
          </div>

          <div className="feature">
            <span className="pill">COMING LATER</span>
            <h3>Virtual + physical card</h3>
            <p>
              First a virtual card in your phone wallet for online
              and tap-to-pay, then a physical OnIt card for
              everywhere else — spending your OnIt Money balance,
              with member discounts built in.
            </p>
            <p className="muted" style={{ fontSize: 13 }}>
              Cards will be issued through a licensed banking
              partner. Not available yet.
            </p>
          </div>
        </div>

        <div style={{ marginTop: 40 }}>
          <div className="intro">
            <div className="eyebrow">How it works</div>
            <h2>No card? No problem.</h2>
          </div>
          <div className="grid">
            <div className="feature">
              <h3>1. Join on your account</h3>
              <p>
                Membership is tied to your On It Market account, not
                a piece of plastic. Sign in and your benefits are
                just there.
              </p>
            </div>
            <div className="feature">
              <h3>2. Savings apply themselves</h3>
              <p>
                $0 delivery over $35, half-price under $35, and
                member discounts show up at checkout automatically.
                Nothing to clip, scan, or remember.
              </p>
            </div>
            <div className="feature">
              <h3>3. Earn, send, spend</h3>
              <p>
                Sales, deliveries, and jobs pay into OnIt Money.
                Send it to people, spend it on On It, or cash out.
              </p>
            </div>
          </div>
          <p className="muted" style={{ marginTop: 20 }}>
            Want in when it launches?{" "}
            <Link
              href="/auth/sign-up"
              style={{ fontWeight: 800, textDecoration: "underline" }}
            >
              Create your free account
            </Link>{" "}
            so you&apos;re ready on day one.
          </p>
          <WaitlistForm source="pass" buttonLabel="Join Pass Waitlist" />
        </div>
      </div>
    </section>
  );
}
