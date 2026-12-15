import Link from "next/link";
import WaitlistForm from "@/components/WaitlistForm";

export default function GiveawayPage() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Grand Opening Giveaway</div>
          <h2>Come to the grand opening. Win something real.</h2>
          <p className="muted">
            On It Market is opening the first true online supermarket —
            buy, sell, trade, barter, work, auctions, delivery, food,
            groceries, and everything daily life needs, in one place.
            Join the list and you&apos;re entered for grand opening
            prizes from On It and our partners.
          </p>
        </div>

        <div className="notice" style={{ marginBottom: 20 }}>
          <strong>Coming soon.</strong> Prize list, drawing date, and
          official rules will be posted here before entries open for
          prizes. Joining the list today reserves your spot — no
          purchase necessary, ever.
        </div>

        <WaitlistForm source="giveaway" buttonLabel="Enter Me" />

        <div className="grid" style={{ marginTop: 32 }}>
          <div className="feature">
            <h3>How it will work</h3>
            <p>
              One entry per person. Extra entries for creating a free
              account, listing an item, and inviting friends — details
              in the official rules when posted.
            </p>
          </div>
          <div className="feature">
            <h3>Partner prizes</h3>
            <p>
              We&apos;re lining up partners across bikes, four
              wheelers, dirt bikes, boats, cars, groceries, toys,
              lawn equipment, fishing gear, and daily necessities.
              Prizes are announced only when a partner confirms in
              writing.
            </p>
          </div>
          <div className="feature">
            <h3>Fair and square</h3>
            <p>
              No purchase necessary. Winners drawn at random, notified
              by email, and posted here. Taxes and pickup/shipping
              terms stated in the official rules.
            </p>
          </div>
        </div>

        <p className="muted" style={{ marginTop: 24 }}>
          Partners: want your product in front of grand opening
          crowds?{" "}
          <Link
            href="/delivery/partner/onboard"
            style={{ fontWeight: 800, textDecoration: "underline" }}
          >
            Become a partner
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
