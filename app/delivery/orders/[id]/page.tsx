import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import {
  LEG_STATUS_LABELS,
  ORDER_FLOW,
  ORDER_STATUS_LABELS,
  type DeliveryOrder,
} from "@/lib/delivery-types";
import { formatPrice } from "@/lib/delivery-pricing";
import DeliveryCounterOffers, {
  type CounterOffer,
} from "@/components/DeliveryCounterOffers";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in?next=/delivery/orders");

  const service = getServiceSupabase();
  if (!service) redirect("/delivery");
  const { error: deliveryProbeError } = await service
    .from("delivery_partners")
    .select("id", { count: "exact", head: true })
    .limit(1);
  if (deliveryProbeError) redirect("/delivery");
  const { data, error } = await service!
    .from("delivery_orders")
    .select(
      "*, order_items:delivery_order_items(*, partner:delivery_partners(*)), delivery_legs(*, partner:delivery_partners(*), courier:profiles(id, username, display_name, avatar_url, stripe_onboarding_complete))"
    )
    .eq("id", id)
    .single();
  if (error || !data) notFound();
  const order = data as unknown as DeliveryOrder;
  if (order.customer_id !== user.id) {
    // Partners/couriers see their orders on their own dashboards.
    redirect("/delivery/orders");
  }

  const currentStep = ORDER_FLOW.indexOf(order.status);
  const cancelled = order.status === "cancelled";

  // Courier counter-offers up on still-pending legs: a courier asked
  // for more than the offered fee because nobody bit. The customer
  // accepts (paying only the extra) or declines here. Pre-migration
  // -016 no 'counter_open' rows can exist, so this is simply empty.
  const pendingLegs = (order.delivery_legs ?? []).filter(
    (leg) => leg.status === "pending"
  );
  let counterOffers: CounterOffer[] = [];
  if (pendingLegs.length > 0 && !cancelled) {
    const { data: counterRows } = await service!
      .from("delivery_leg_bids")
      .select("id, leg_id, bid_cents, courier:profiles(username)")
      .in(
        "leg_id",
        pendingLegs.map((leg) => leg.id)
      )
      .eq("status", "counter_open")
      .order("bid_cents", { ascending: true });
    const legById = new Map(pendingLegs.map((leg) => [leg.id, leg]));
    counterOffers = (
      (counterRows as unknown as
        | {
            id: string;
            leg_id: string;
            bid_cents: number;
            courier: { username: string | null } | null;
          }[]
        | null) ?? []
    )
      .map((row) => {
        const leg = legById.get(row.leg_id);
        if (!leg) return null;
        return {
          id: row.id,
          legId: row.leg_id,
          placeName: leg.partner?.name ?? "A place",
          counterCents: row.bid_cents,
          offeredCents: leg.offered_fee_cents ?? leg.fee_cents,
          courierUsername: row.courier?.username ?? null,
        };
      })
      .filter((o): o is CounterOffer => o !== null);
  }

  return (
    <section className="section white">
      <div className="wrap">
        <p>
          <Link href="/delivery/orders" style={{ fontWeight: 800 }}>
            ← My orders
          </Link>
        </p>
        <h2>Order #{order.id.slice(0, 8)}</h2>
        <p className="muted">
          Placed {new Date(order.created_at).toLocaleString()}
          {order.stripe_receipt_url && (
            <>
              {" · "}
              <a
                href={order.stripe_receipt_url}
                target="_blank"
                rel="noreferrer"
                style={{ fontWeight: 800, textDecoration: "underline" }}
              >
                Receipt
              </a>
            </>
          )}
        </p>

        <div className="steps">
          {ORDER_FLOW.map((step, i) => (
            <span
              key={step}
              className={`step${i < currentStep ? " done" : ""}${
                i === currentStep && !cancelled ? " current" : ""
              }`}
            >
              {ORDER_STATUS_LABELS[step].split(" — ")[0]}
            </span>
          ))}
          {cancelled && <span className="step current">Cancelled</span>}
        </div>
        <p>
          <span className="pill">{ORDER_STATUS_LABELS[order.status]}</span>
        </p>

        <div className="detail">
          <div>
            <DeliveryCounterOffers offers={counterOffers} />
            <div className="card" style={{ marginBottom: 16 }}>
              <h3>Items</h3>
              {(order.order_items ?? []).map((item) => (
                <div key={item.id} className="menu-row">
                  <div>
                    <h4>{item.name}</h4>
                    <p>{item.partner?.name ?? ""}</p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div>
                      {item.quantity} × {formatPrice(item.price_cents)}
                    </div>
                    <strong>{formatPrice(item.price_cents * item.quantity)}</strong>
                  </div>
                </div>
              ))}
            </div>

            <div className="card">
              <h3>Deliveries</h3>
              {(order.delivery_legs ?? []).map((leg) => {
                const offered = leg.offered_fee_cents ?? leg.fee_cents;
                const agreed = leg.agreed_fee_cents;
                const refunded = leg.refund_cents ?? 0;
                return (
                <div key={leg.id} className="menu-row">
                  <div>
                    <h4>{leg.partner?.name ?? "A place"}</h4>
                    <p>
                      {LEG_STATUS_LABELS[leg.status]}
                      {leg.courier?.username
                        ? ` · courier @${leg.courier.username}`
                        : ""}
                      {agreed !== null && agreed !== undefined && agreed !== offered
                        ? ` · agreed ${formatPrice(agreed)} (offered ${formatPrice(offered)})`
                        : ""}
                      {refunded > 0 ? ` · refunded ${formatPrice(refunded)}` : ""}
                    </p>
                  </div>
                  <strong>{formatPrice(offered)}</strong>
                </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <h3>Summary</h3>
            <div className="totals">
              <div className="row">
                <span>Items subtotal (menu prices)</span>
                <span>{formatPrice(order.subtotal_cents)}</span>
              </div>
              <div className="row">
                <span>Service fee</span>
                <span>{formatPrice(order.markup_cents)}</span>
              </div>
              <div className="row">
                <span>Delivery fees</span>
                <span>{formatPrice(order.delivery_fees_cents)}</span>
              </div>
              <div className="row total">
                <span>Total paid</span>
                <span>{formatPrice(order.total_cents)}</span>
              </div>
              {(() => {
                const refunded = (order.delivery_legs ?? []).reduce(
                  (sum, leg) => sum + (leg.refund_cents ?? 0),
                  0
                );
                if (refunded <= 0) return null;
                return (
                  <>
                    <div className="row">
                      <span>Delivery refunds (lower winning bid)</span>
                      <span>−{formatPrice(refunded)}</span>
                    </div>
                    <div className="row total">
                      <span>Net paid</span>
                      <span>{formatPrice(order.total_cents - refunded)}</span>
                    </div>
                  </>
                );
              })()}
            </div>
            {order.delivery_address && (
              <>
                <h3 style={{ marginTop: 20 }}>Delivered to</h3>
                <p className="muted" style={{ fontSize: 14 }}>
                  {order.delivery_address.name}
                  <br />
                  {order.delivery_address.line1}
                  {order.delivery_address.line2 ? (
                    <>
                      <br />
                      {order.delivery_address.line2}
                    </>
                  ) : null}
                  <br />
                  {order.delivery_address.city}, {order.delivery_address.state}{" "}
                  {order.delivery_address.postal_code}
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
