import Link from "next/link";
import { getServiceSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { formatPrice } from "@/lib/demo-data";
import type { Order, Promotion } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * GET /checkout/success?session_id=... — Stripe sends the buyer here
 * after a completed Checkout session. We look the order up by the
 * session id (service role, so it works even before the buyer is
 * fully back in session) and show the confirmation. A promotion
 * payment (Phase 5C) has no order — it is looked up in the
 * promotions table instead.
 */
export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id } = await searchParams;

  let order: Order | null = null;
  let promotion: Promotion | null = null;
  if (session_id && isSupabaseConfigured()) {
    const service = getServiceSupabase();
    if (service) {
      const { data } = await service
        .from("orders")
        .select("*, listing:listings(*), buyer:profiles!orders_buyer_id_fkey(*), seller:profiles!orders_seller_id_fkey(*)")
        .eq("stripe_checkout_session_id", session_id)
        .single();
      order = (data as unknown as Order) ?? null;
      if (!order) {
        // Null when migration 006 hasn't run yet — the query just errors.
        const { data: promoData } = await service
          .from("promotions")
          .select("*, listing:listings(*)")
          .eq("stripe_checkout_session_id", session_id)
          .single();
        promotion = (promoData as unknown as Promotion) ?? null;
      }
    }
  }

  // TODO (ONIT Money refund): when the ONIT Money wallet exists, if
  // this order was paid with ONIT Money, refund the $5 detailed
  // appraisal fee for any paid appraisal this buyer made for this
  // listing (appraisals where listing_id = order.listing_id,
  // user_id = order.buyer_id, paid = true). The wallet isn't built
  // yet, so no refund is issued today — the policy is stated on
  // /appraise. Do not invent wallet code here.
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Payment complete</div>
          {promotion ? (
            <>
              <h2>Your listing is promoted! ⭐</h2>
              {promotion.ends_at ? (
                <p className="muted">
                  You paid {formatPrice(promotion.amount_cents)} to promote{" "}
                  <strong>{promotion.listing?.title ?? "your listing"}</strong>{" "}
                  until{" "}
                  <strong>
                    {new Date(promotion.ends_at).toLocaleString()}
                  </strong>
                  . It now shows first in browse, search, and the homepage,
                  labeled &ldquo;Promoted&rdquo;. Promoting again extends the
                  promotion instead of replacing it.
                </p>
              ) : (
                <p className="muted">
                  You paid {formatPrice(promotion.amount_cents)} to promote{" "}
                  <strong>{promotion.listing?.title ?? "your listing"}</strong>
                  . Your promotion is being activated — it will show on your
                  listing in a moment.
                </p>
              )}
            </>
          ) : (
            <>
              <h2>Thanks — your order is in! 🎉</h2>
              {order ? (
                <p className="muted">
                  You paid {formatPrice(order.amount_cents, order.currency)}{" "}
                  for{" "}
                  <strong>{order.listing?.title ?? "your item"}</strong>. The
                  seller has been notified — message them to arrange pickup or
                  shipping.
                </p>
              ) : (
                <p className="muted">
                  Your payment went through. Your order is being confirmed — it
                  should appear on your Orders page in a moment.
                </p>
              )}
            </>
          )}
        </div>
        <div className="row-actions">
          {promotion?.listing && (
            <Link className="btn" href={`/listings/${promotion.listing.id}`}>
              View your listing
            </Link>
          )}
          {order && (
            <Link className="btn" href={`/orders/${order.id}`}>
              View your order
            </Link>
          )}
          <Link className="btn ghost" href="/orders">
            All orders
          </Link>
          <Link className="btn ghost" href="/browse">
            Keep browsing
          </Link>
        </div>
      </div>
    </section>
  );
}
