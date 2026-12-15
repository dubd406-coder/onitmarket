import Link from "next/link";

export default function PartnersPage() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">For Businesses</div>
          <h2>We sell it. You fulfill it. Everybody gets paid.</h2>
          <p className="muted">
            Hardware, sports, ATV, marine, grocery, restaurant, lawn,
            fishing, toys, daily necessities — any local business can
            put products on On It Market. It&apos;s not your store;
            we&apos;re your salesman. Customers fill one cart across
            town, check out once, and the money splits automatically
            to every business in the cart.
          </p>
        </div>

        <div className="grid">
          <div className="feature">
            <h3>One cart, one receipt</h3>
            <p>
              Every product carries a code: your business, your item,
              your payout account. Checkout reads the codes and pays
              each business its cut — even the same item from two
              different establishments in one order.
            </p>
          </div>
          <div className="feature">
            <h3>Your delivery, your way</h3>
            <p>
              Use your own drivers and policies, our couriers as
              backup or overflow, customer pickup, or carrier
              shipping. We never force our couriers on you.
            </p>
          </div>
          <div className="feature">
            <h3>Your customer, your warranty</h3>
            <p>
              Warranties and service stay with your business, same as
              an in-store sale. Buyer name, email, and mailing
              address are shared with you only to fulfill the order.
              We never sell buyer data.
            </p>
          </div>
          <div className="feature">
            <h3>No upfront cost</h3>
            <p>
              Listing is free. We earn a commission only when you
              sell, shown in your agreement before you sign. No
              lock-in — leave anytime.
            </p>
          </div>
        </div>

        <div style={{ marginTop: 32 }}>
          <h3>Partner agreement, in plain words</h3>
          <p className="muted" style={{ maxWidth: 720 }}>
            You list honest products at your prices and keep them in
            stock or mark them unavailable. We display, sell, process
            payment through Stripe, and split payouts automatically.
            You fulfill on time, honor your warranties and returns
            policy, and handle your taxes. Either side can end the
            agreement; orders already placed are completed. Full
            agreement is shown before signup and accepted by you —
            nothing hidden, no percentages sprung later.
          </p>
          <p>
            <Link href="/delivery/partner/onboard" className="btn">
              Become a Partner
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
