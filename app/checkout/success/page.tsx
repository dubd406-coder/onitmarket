import Link from "next/link";
import { getServiceSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { formatPrice } from "@/lib/demo-data";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * GET /checkout/success?session_id=... — Stripe sends the buyer here
 * after a completed Checkout session. We look the order up by the
 * session id (service role, so it works even before the buyer is
 * fully back in session) and show the confirmation.
 */
export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id } = await searchParams;

  let order: Order | null = null;
  if (session_id && isSupabaseConfigured()) {
    const service = getServiceSupabase();
    if (service) {
      const { data } = await service
        .from("orders")
        .select("*, listing:listings(*), buyer:profiles!orders_buyer_id_fkey(*), seller:profiles!orders_seller_id_fkey(*)")
        .eq("stripe_checkout_session_id", session_id)
        .single();
      order = (data as unknown as Order) ?? null;
    }
  }

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Payment complete</div>
          <h2>Thanks — your order is in! 🎉</h2>
          {order ? (
            <p className="muted">
              You paid {formatPrice(order.amount_cents, order.currency)} for{" "}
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
        </div>
        <div className="row-actions">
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
