import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { formatPrice } from "@/lib/demo-data";
import { ORDER_FLOW, ORDER_STATUS_LABELS, PAYOUT_STATUS_LABELS } from "@/lib/types";
import type { Order } from "@/lib/types";
import { isTrustedSeller, releasePayout } from "@/lib/payouts";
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
    .select("*, listing:listings(*), buyer:profiles!orders_buyer_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), seller:profiles!orders_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .eq("id", id)
    .single();
  // RLS only lets the buyer or seller read the order — everyone else
  // gets no row, which we show as "not found".
  if (error || !data) notFound();
  let order = data as unknown as Order;

  const isBuyer = order.buyer_id === user.id;
  const isSeller = order.seller_id === user.id;
  const currency = order.currency ?? "USD";
  const sellerTrusted = isTrustedSeller(order.seller ?? null);
  let payoutStatus = order.payout_status ?? "held";
  const hasTracking = Boolean(order.tracking_number);

  // Payouts only move once the card payment has cleared (a first
  // payout takes days to become available), so a due payout may
  // still be waiting. Retry it whenever the seller opens the order
  // — releasePayout is idempotent and no-ops while the funds are
  // still clearing, so this is safe on every view. Best-effort:
  // the Release payout button is the fallback.
  const payoutDue =
    isSeller &&
    (payoutStatus === "held" || payoutStatus === "failed") &&
    (order.status === "completed" ||
      (order.status === "shipped" && hasTracking && sellerTrusted));
  if (payoutDue) {
    try {
      const attempt = await releasePayout(order.id);
      if (
        attempt.ok &&
        (attempt.payoutStatus === "released" ||
          attempt.payoutStatus === "paid")
      ) {
        // The payout was just created at Stripe — show it released
        // right away. Don't rely only on the re-fetch below: it can
        // return the pre-update row and make a released payout
        // look held, which is exactly what happened on Dec 8
        // (payout created, page still showed Held until the
        // Release button was clicked).
        payoutStatus = attempt.payoutStatus;
        order = {
          ...order,
          payout_status: attempt.payoutStatus,
          stripe_payout_id:
            attempt.payoutId ?? order.stripe_payout_id ?? null,
          payout_released_at: new Date().toISOString(),
        };
      } else if (attempt.payoutStatus !== payoutStatus) {
        const { data: fresh } = await supabase
          .from("orders")
          .select("*, listing:listings(*), buyer:profiles!orders_buyer_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), seller:profiles!orders_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete)")
          .eq("id", id)
          .single();
        if (fresh) {
          order = fresh as unknown as Order;
          payoutStatus = order.payout_status ?? "held";
        }
      }
      if (!attempt.ok) {
        console.log(
          "[order page] auto-release held for order",
          id,
          attempt.reason,
          attempt.message
        );
      }
    } catch (err) {
      // Best-effort only; the button below is the fallback. Log
      // it — a silent auto-release failure is invisible otherwise.
      console.error(
        "[order page] auto-release attempt failed for order",
        id,
        err instanceof Error ? err.message : err
      );
    }
  }
  const addr = order.shipping_address?.address;
  const addressLine = addr
    ? [addr.line1, addr.line2, addr.city, addr.state, addr.postal_code, addr.country]
        .filter(Boolean)
        .join(", ")
    : "";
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
                payoutStatus={payoutStatus}
                hasTracking={hasTracking}
                sellerTrusted={sellerTrusted}
              />
            </div>
            {order.status === "paid" && isSeller && (
              <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
                Payment is in — ship the item with tracking to release your
                payout{!sellerTrusted && " once the order is completed"}.
              </p>
            )}
            {order.status === "pending" && (
              <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
                Waiting for the card payment to complete.
              </p>
            )}
          </div>
        </div>

        <div className="detail" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 16 }}>
          <div className="card">
            <h3>Shipment</h3>
            {hasTracking || order.tracking_carrier ? (
              <>
                <p>
                  <strong>{order.tracking_carrier ?? "—"}</strong>
                  {order.tracking_number ? ` · ${order.tracking_number}` : ""}
                </p>
                {order.shipped_at && (
                  <p className="muted" style={{ fontSize: 13 }}>
                    Shipped{" "}
                    {new Date(order.shipped_at).toLocaleString(undefined, {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                    .
                  </p>
                )}
              </>
            ) : (
              <p className="muted">No tracking yet — the seller adds it when the item ships.</p>
            )}
            {isSeller && (
              <>
                <h3 style={{ marginTop: 16 }}>Ship to (buyer&apos;s confirmed address)</h3>
                {addressLine ? (
                  <p>
                    {order.shipping_address?.name ? `${order.shipping_address.name} — ` : ""}
                    {addressLine}
                  </p>
                ) : (
                  <p className="muted">
                    No mailing address was collected at checkout — confirm the
                    address with the buyer in messages before shipping.
                  </p>
                )}
              </>
            )}
            {isBuyer && addressLine && (
              <>
                <h3 style={{ marginTop: 16 }}>Your mailing address</h3>
                <p>
                  {order.shipping_address?.name ? `${order.shipping_address.name} — ` : ""}
                  {addressLine}
                </p>
              </>
            )}
          </div>

          <div className="card">
            <h3>Payout: {PAYOUT_STATUS_LABELS[payoutStatus]}</h3>
            {isSeller ? (
              <>
                {payoutStatus === "held" && (
                  <p className="muted" style={{ fontSize: 13 }}>
                    {order.status === "paid" || order.status === "shipped"
                      ? sellerTrusted
                        ? "Your payout releases as soon as this ships with tracking — trusted sellers are paid on shipment, not on delivery."
                        : "Your payout is held until this order is completed. This is your first deal, so the payout is held as fraud protection — once it's marked delivered and completed, the payout is released and future orders pay out on shipment."
                      : order.status === "completed"
                        ? "This order is completed — use Release payout below if it hasn't gone out yet."
                        : "Your payout is held for now."}
                  </p>
                )}
                {payoutStatus === "released" && (
                  <p className="muted" style={{ fontSize: 13 }}>
                    Payout released
                    {order.payout_released_at
                      ? ` on ${new Date(order.payout_released_at).toLocaleDateString()}`
                      : ""}
                    {" "}— funds on the way to your bank (standard payout,
                    usually about 2 business days). The platform fee was
                    already taken; you receive{" "}
                    {formatPrice(order.seller_amount_cents, currency)}.
                  </p>
                )}
                {payoutStatus === "paid" && (
                  <p className="muted" style={{ fontSize: 13 }}>
                    Payout paid to your bank. You received{" "}
                    {formatPrice(order.seller_amount_cents, currency)} after
                    the platform fee.
                  </p>
                )}
                {payoutStatus === "failed" && (
                  <p className="form-error" style={{ fontSize: 13 }}>
                    The payout didn&apos;t go through. Check your Stripe
                    account, then use Release payout to retry.
                  </p>
                )}
                {order.stripe_payout_id && (
                  <p className="muted" style={{ fontSize: 12 }}>
                    Payout id: {order.stripe_payout_id}
                  </p>
                )}
              </>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>
                {payoutStatus === "held"
                  ? "The seller is paid once the item ships with tracking — or, for a seller's first deal, once the order is completed."
                  : payoutStatus === "released"
                    ? "The seller's payout has been released and is on its way to their bank."
                    : payoutStatus === "paid"
                      ? "The seller has been paid."
                      : "The seller's payout didn't go through — ONIT is sorting it out."}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
