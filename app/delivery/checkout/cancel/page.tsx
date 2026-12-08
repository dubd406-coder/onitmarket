import Link from "next/link";

/** Stripe sends the buyer back here when they cancel Checkout. */
export default function CheckoutCancelPage() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="card" style={{ maxWidth: 560, margin: "0 auto" }}>
          <h2>Checkout cancelled.</h2>
          <p className="muted">
            No charge was made. Your cart is still saved — you can pick
            up where you left off.
          </p>
          <Link className="btn" href="/delivery/cart">
            Back to cart →
          </Link>{" "}
          <Link className="btn ghost" href="/delivery">
            Browse places
          </Link>
        </div>
      </div>
    </section>
  );
}
