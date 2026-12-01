import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { formatPrice } from "@/lib/demo-data";
import { ORDER_FLOW, ORDER_STATUS_LABELS } from "@/lib/types";
import type { Order } from "@/lib/types";
import OrderStatusActions from "@/components/OrderStatusActions";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isSupabaseConfigured()) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Order</h2>
          <div className="notice">
            Supabase isn&apos;t connected yet. Follow SETUP.md to connect the
            backend.
          </div>
        </div>
      </section>
    );
  }
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in");
  const supabase = (await getServerSupabase())!;

  const { data, error } = await supabase
    .from("orders")
    .select("*, listing:listings(*), buyer:profiles(*), seller:profiles(*)")
    .eq("id", id)
    .single();
  // RLS only lets the buyer or seller read the order — everyone else
  // gets no row, which we show as "not found".
  if (error || !data) notFound();
  const order = data as unknown as Order;

  const isBuyer = order.buyer_id === user.id;
  const isSeller = order.seller_id === user.id;
  const currency = order.currency ?? "USD";
  const currentStep =
    order.status === "cancelled" || order.status === "refunded"
      ? -1
      : ORDER_FLOW.indexOf(order.status);

  return (
    <section className="section white">
      <div className="wrap">
        <p className="muted" style={{ marginBottom: 16 }}>
          <Link href="/orders">← Back to orders</Link>
        </p>
        <div className="intro">
          <div className="eyebrow">
            Order · {isSeller ? "a sale" : "a purchase"}
          </div>
          <h2>{order.listing?.title ?? "Order"}</h2>
          <p className="muted">
            {isBuyer
              ? `You bought this from @${order.seller?.username ?? "seller"}.`
              : `You sold this to @${order.buyer?.username ?? "buyer"}.`}{" "}
            Ordered{" "}
            {new Date(order.created_at).toLocaleString(undefined, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
            .
          </p>
        </div>

        <div className="detail" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div className="card">
            <h3>Amount</h3>
            <table className="table">
              <tbody>
                <tr>
                  <td>Item price</td>
                  <td style={{ textAlign: "right" }}>
                    {formatPrice(order.amount_cents, currency)}
                  </td>
                </tr>
                <tr>
                  <td>ONIT platform fee</td>
                  <td style={{ textAlign: "right" }}>
                    −{formatPrice(order.platform_fee_cents, currency)}
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Seller receives</strong>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <strong>
                      {formatPrice(order.seller_amount_cents, currency)}
                    </strong>
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="muted" style={{ fontSize: 13 }}>
              Paid by card through Stripe. The seller is paid out to their
              connected Stripe account.
            </p>
            {order.stripe_receipt_url && (
              <p>
                <a
                  href={order.stripe_receipt_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontWeight: 800, textDecoration: "underline" }}
                >
                  View Stripe receipt →
                </a>
              </p>
            )}
            <p style={{ marginTop: 12 }}>
              <Link
                className="btn ghost small"
                href={`/listings/${order.listing_id}`}
              >
                View listing
              </Link>{" "}
              <Link className="btn ghost small" href="/messages">
                Messages
              </Link>
            </p>
          </div>

          <div className="card">
            <h3>Status: {ORDER_STATUS_LABELS[order.status]}</h3>
            {currentStep >= 0 ? (
              <ol style={{ paddingLeft: 20, display: "grid", gap: 8 }}>
                {ORDER_FLOW.map((step, i) => (
                  <li
                    key={step}
                    style={{
                      fontWeight: i === currentStep ? 900 : 400,
                      color: i < currentStep ? "#15803d" : undefined,
                    }}
                  >
                    {ORDER_STATUS_LABELS[step]}
                    {i < currentStep ? " ✓" : ""}
                    {i === currentStep ? " ← current" : ""}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">
                This order was {ORDER_STATUS_LABELS[order.status].toLowerCase()}.
              </p>
            )}
            <div style={{ marginTop: 16 }}>
              <OrderStatusActions
                orderId={order.id}
                status={order.status}
                isSeller={isSeller}
                isBuyer={isBuyer}
              />
            </div>
            {order.status === "paid" && isSeller && (
              <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
                Payment is in — ship the item (or arrange pickup), then mark
                it shipped.
              </p>
            )}
            {order.status === "pending" && (
              <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
                Waiting for the card payment to complete.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
