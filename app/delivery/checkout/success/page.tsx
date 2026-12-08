import Link from "next/link";

/**
 * Stripe sends the buyer back here after a successful Checkout
 * session. The webhook marks the order paid; this page just
 * confirms it and links to the order history.
 */
export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  await searchParams;
  return (
    <section className="section white">
      <div className="wrap">
        <div className="card" style={{ maxWidth: 560, margin: "0 auto" }}>
          <h2>Order placed! 🎉</h2>
          <p>
            Your payment went through. The place is getting your order
            now, and a courier will be assigned once it&apos;s ready.
          </p>
          <p className="muted" style={{ fontSize: 13 }}>
            You can follow the order — placed → accepted → preparing →
            ready → picked up → delivered — on your orders page.
          </p>
          <Link className="btn" href="/delivery/orders">
            Track my orders →
          </Link>{" "}
          <Link className="btn ghost" href="/delivery">
            Order more
          </Link>
        </div>
      </div>
    </section>
  );
}
