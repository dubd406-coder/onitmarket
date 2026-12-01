import Link from "next/link";

export const dynamic = "force-dynamic";

/**
 * GET /checkout/cancel?listing_id=... — Stripe sends the buyer here
 * when they back out of Checkout. Nothing was charged; the order
 * (if one was started) is cancelled by the webhook.
 */
export default async function CheckoutCancelPage({
  searchParams,
}: {
  searchParams: Promise<{ listing_id?: string }>;
}) {
  const { listing_id } = await searchParams;
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Checkout cancelled</div>
          <h2>No charge was made</h2>
          <p className="muted">
            You left checkout before paying, so nothing was charged and the
            listing is still available.
          </p>
        </div>
        <div className="row-actions">
          {listing_id && (
            <Link className="btn" href={`/listings/${listing_id}`}>
              Back to the listing
            </Link>
          )}
          <Link className="btn ghost" href="/browse">
            Keep browsing
          </Link>
        </div>
      </div>
    </section>
  );
}
